// TASKS.csv #3986 (Matt, Mount Raymond: Geological Mapping > Model it failed with 'GemPy could not solve this model: Singular matrix' at the end
// of a 10-line notice listing the whole stack) — GemPy's kriging matrix goes singular on inputs it cannot tell apart: the same point twice (or
// two within a few decimetres), points of two surfaces at one place, a surface or fault with fewer than two points, a surface with no
// orientation. Before the solve the run checks each surface and fault and fixes what it can, saying what it did: duplicates and near-duplicates
// removed (within `tol` metres), a later surface's points that sit on an earlier one's removed, a surface or fault with under two points left
// out, a surface with no orientation given the nearest one measured on the map (its dip and direction, placed on the surface's nearest point).
// What it cannot fix (points all on one line with no orientation, two surfaces within a few metres) is kept as the likely cause, said in one
// line if the solve fails. Pure: specs are { label, meshName, fault, points: [{ x, y, z }], orientations: [{ x, y, z, dip, azimuth }] }.

import { sameBlockFaults } from "./faultSides.js"; // TASKS.csv #5270

const keyOf = (p, tol) => `${Math.floor(p.x / tol)}|${Math.floor(p.y / tol)}|${Math.floor(p.z / tol)}`;
function* around(p, tol) {
  const i = Math.floor(p.x / tol), j = Math.floor(p.y / tol), k = Math.floor(p.z / tol);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) yield `${i + a}|${j + b}|${k + c}`;
}
const near = (p, q, tol) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= tol;
// a spatial hash of points (cells of `tol`) -> { add(p), hit(p) }
function grid(tol) {
  const m = new Map();
  return {
    add(p) { const k = keyOf(p, tol); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(p); },
    hit(p) { for (const k of around(p, tol)) for (const q of m.get(k) || []) if (near(p, q, tol)) return q; return null; },
  };
}
// the points with no other within tol (the first of each cluster kept) -> { kept, removed }
export function dedupe(points, tol) {
  const g = grid(tol), kept = [];
  for (const p of points) { if (g.hit(p)) continue; g.add(p); kept.push(p); }
  return { kept, removed: points.length - kept.length };
}
// the eigenvalues of a symmetric 3 x 3 matrix, largest first (the closed form for a real symmetric matrix: three real roots)
export function symEigen3(a, b, c, d, e, f) { // [[a, b, c], [b, d, e], [c, e, f]]
  const off = b * b + c * c + e * e, tr = a + d + f;
  if (off <= 1e-30 * Math.max(1, tr * tr)) return [a, d, f].sort((x, y) => y - x);
  const q = tr / 3, aa = a - q, dd = d - q, ff = f - q;
  const p = Math.sqrt((aa * aa + dd * dd + ff * ff + 2 * off) / 6);
  const det = (aa * (dd * ff - e * e) - b * (b * ff - e * c) + c * (b * e - dd * c)) / (p * p * p);
  const phi = Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3;
  const l1 = q + 2 * p * Math.cos(phi), l3 = q + 2 * p * Math.cos(phi + (2 * Math.PI) / 3);
  return [l1, tr - l1 - l3, l3];
}
// TASKS.csv #4838 (Codex audit 22, GS-196) — orientations at one spot (within tol) were duplicates by position alone: 15° toward 090 and 75°
// toward 270 counted as one repeat, and which survived depended on the order. They are compared as planes: the angle between their poles either
// way up (a vertical plane toward 090 is the one toward 270). Within maxAngle they are one reading, the first kept; further apart they conflict
// and every reading at that spot is left out (GemPy cannot take two at one place), whatever the order. -> { kept, removed, conflicts }
const poleOf = (o) => { const d = (o.dip * Math.PI) / 180, a = (o.azimuth * Math.PI) / 180; return [Math.sin(d) * Math.sin(a), Math.sin(d) * Math.cos(a), Math.cos(d)]; };
export function planeAngle(o1, o2) {
  if (![o1.dip, o1.azimuth, o2.dip, o2.azimuth].every(Number.isFinite)) return 0; // no attitude to compare: a repeat by position, as before
  const p = poleOf(o1), q = poleOf(o2);
  return (Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
}
export function dedupeOrientations(orientations, tol, maxAngle = 10) {
  const g = grid(tol), groups = new Map();
  for (const o of orientations) { const head = g.hit(o); if (head) groups.get(head).push(o); else { g.add(o); groups.set(o, [o]); } }
  const kept = [];
  let removed = 0, conflicts = 0;
  for (const [head, list] of groups) {
    if (list.length === 1) { kept.push(head); continue; }
    const clash = list.some((a, i) => list.slice(i + 1).some((b) => planeAngle(a, b) > maxAngle));
    if (clash) conflicts += list.length; else { kept.push(head); removed += list.length - 1; }
  }
  const order = new Map(orientations.map((o, i) => [o, i]));
  return { kept: kept.sort((a, b) => order.get(a) - order.get(b)), removed, conflicts };
}

// how far the points stray from the straight line through them (the second spread of a principal-axes fit), in metres
// TASKS.csv #4836 (Codex audit 22, GS-194) — the main axis was found by power iteration from (1, 1, 1), which stalls on a line at right angles
// to it: three points along (1, -1, 0) read 81.65 m and passed as a plane. The covariance's eigenvalues: the same in every direction.
export function lineSpread(points) {
  const n = points.length;
  if (n < 3) return 0;
  let mx = 0, my = 0, mz = 0;
  for (const p of points) { mx += p.x; my += p.y; mz += p.z; }
  mx /= n; my /= n; mz /= n;
  let cxx = 0, cxy = 0, cxz = 0, cyy = 0, cyz = 0, czz = 0;
  for (const p of points) { const x = p.x - mx, y = p.y - my, z = p.z - mz; cxx += x * x; cxy += x * y; cxz += x * z; cyy += y * y; cyz += y * z; czz += z * z; }
  const [l1] = symEigen3(cxx, cxy, cxz, cyy, cyz, czz); // the spread along the main axis; what is left of the trace is off it
  return Math.sqrt(Math.max(0, (cxx + cyy + czz - l1) / n));
}

// the check and its fixes -> { specs (a new list; the specs objects copied), fixes: { dupes, orientationDupes, shared, dropped, borrowed }, risks }
//   dupes: [{ label, n }]; shared: [{ label, other, n }]; dropped: [{ label, n }]; borrowed: [{ label }]; risks: [{ kind, label, other?, m? }]
// TASKS.csv #5157 — sameField(a, b): whether two tops are solved in ONE field, where a spot of both makes the matrix singular. Default: every
// top shares one (as before). Erode gives each top its own GemPy group and the layer-cake grids each top alone: there a spot of two tops is a
// pinch-out (#1030) or a seam thinner than tol, and taking it from the lower top left the pinched seam metres thick where the logs had none.
export function sameFieldOf({ cakeRun, relation }) {
  if (cakeRun) return () => false;
  if (relation === "onlap") return () => true;
  return (a, b) => a.package != null && a.package === b.package; // erode: shared only inside one package (#1309), none without packages
}
export function checkStackInputs(specs, { tol = 0.5, needOrientation = true, sameField = () => true } = {}) {
  const fixes = { dupes: [], orientationDupes: 0, orientationConflicts: [], shared: [], dropped: [], borrowed: [] }, risks = []; // orientationConflicts: #4838
  let out = specs.map((s) => ({ ...s, points: [...(s.points || [])], orientations: [...(s.orientations || [])] }));
  // 1. each surface's and fault's own duplicates
  for (const s of out) {
    const d = dedupe(s.points, tol);
    if (d.removed) { fixes.dupes.push({ label: s.label, n: d.removed }); s.points = d.kept; }
    const o = dedupeOrientations(s.orientations, tol); // #4838 — as planes, not by position alone
    if (o.removed) fixes.orientationDupes += o.removed;
    if (o.conflicts) fixes.orientationConflicts.push({ label: s.label, n: o.conflicts });
    s.orientations = o.kept;
  }
  // 2. a later surface's points sitting on an earlier surface's (two contacts at one spot): removed from the later one
  // TASKS.csv #4837 (Codex audit 22, GS-195) — a surface left out in step 3 took points first: A (one point after its own duplicates) claimed B's
  // only shared point, B fell below two, and the run kept nothing (listed B first, B was kept). A surface with under two points claims nothing; a
  // surface brought under two by the claims is left out too and the claims are made again, until none changes. The earlier kept surface still wins.
  const dead = new Set(out.filter((s) => !s.fault && s.points.length < 2));
  for (;;) {
    const seen = [], next = new Map(), shared = [];
    for (const s of out) {
      if (s.fault) continue;
      const byOther = new Map();
      const pts = s.points.filter((p) => { for (const t of seen) if (sameField(t.spec, s) && t.g.hit(p)) { byOther.set(t.label, (byOther.get(t.label) || 0) + 1); return false; } return true; }); // sameField: #5157
      next.set(s, pts);
      for (const [other, n] of byOther) shared.push({ label: s.label, other, n });
      if (dead.has(s)) continue; // left out: claims nothing
      const g = grid(tol); pts.forEach((p) => g.add(p)); seen.push({ label: s.label, spec: s, g });
    }
    const fell = out.filter((s) => !s.fault && !dead.has(s) && next.get(s).length < 2);
    if (fell.length) { fell.forEach((s) => dead.add(s)); continue; }
    for (const [sp, pts] of next) sp.points = pts;
    fixes.shared.push(...shared);
    break;
  }
  // 3. fewer than two points: left out
  out = out.filter((s) => { if (s.points.length >= 2) return true; fixes.dropped.push({ label: s.label, n: s.points.length }); return false; });
  // 4. a surface with no orientation: the nearest one measured anywhere in the run (the map's dip symbols), on the surface's nearest point
  if (needOrientation) {
    const all = out.filter((s) => !s.fault).flatMap((s) => s.orientations);
    for (const s of out) {
      if (s.fault || s.orientations.length || !all.length) continue;
      let best = null, bd = Infinity, at = null;
      for (const o of all) for (const p of s.points) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; best = o; at = p; } }
      if (best) { s.orientations = [{ x: at.x, y: at.y, z: at.z, dip: best.dip, azimuth: best.azimuth, borrowed: true }]; s.orientationBorrowed = true; fixes.borrowed.push({ label: s.label }); }
    }
  }
  // what is left that could still make the matrix singular (said only if the solve fails)
  for (const s of out) {
    if (!s.orientations.length && needOrientation && !s.fault) risks.push({ kind: "noOrientation", label: s.label });
    else if (s.points.length >= 3 && lineSpread(s.points) < Math.max(1, tol * 2) && !s.fault) risks.push({ kind: "onALine", label: s.label });
  }
  const surf = out.filter((s) => !s.fault);
  for (let a = 0; a < surf.length; a++) for (let b = a + 1; b < surf.length; b++) {
    if (!sameField(surf[a], surf[b])) continue; // #5157: tops in their own fields cannot make one matrix singular
    const g = grid(5); surf[a].points.forEach((p) => g.add(p));
    const hit = surf[b].points.find((p) => g.hit(p));
    if (hit) { risks.push({ kind: "close", label: surf[b].label, other: surf[a].label, m: 5 }); break; }
  }
  // TASKS.csv #5270 — a field whose picks lie in too few blocks of the faults that offset it (their columns dependent; lib/faultSides.js).
  // Under Erode the stack has already narrowed each fault's offsets (#5261), so this is left for a shared field (Conformable, a package)
  const faults = out.filter((s) => s.fault);
  if (faults.length) {
    const fields = [];
    for (const s of surf) { const g = fields.find((x) => sameField(x[0], s)); if (g) g.push(s); else fields.push([s]); }
    for (const g of fields) {
      const same = sameBlockFaults(faults, g);
      if (same.length) { risks.push({ kind: "faultBlocks", label: g[0].label, faults: same.map((n) => faults.find((f) => f.meshName === n)?.label || n) }); break; }
    }
  }
  return { specs: out, fixes, risks };
}
export const anyFix = (f) => !!(f && (f.dupes.length || f.orientationDupes || f.orientationConflicts?.length || f.shared.length || f.dropped.length || f.borrowed.length));
export const isSingularError = (e) => /singular matrix|singular/i.test(String(e || ""));
