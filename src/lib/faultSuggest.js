// TASKS.csv #5262 (study #5256) — likely faults from the holes, before any fault is drawn. Three signs, each tied to a hole pair:
//   a step: between neighbouring holes the tops lie higher on one side than the stack's trend allows, every top alike;
//   missing section (normal): units missing between two units they lie between, or a unit much thinner than in the neighbouring holes;
//   a repeat (reverse): a unit comes back below an older one, the same way up.
// Steps that line up are one fault (a straight trace between the holes); the hole signs near it join it. Where the units repeat as a fold
// (bedding that dips both ways, #5244, or units coming back in mirror order 3, 2, 1 in two holes or more) tops and thicknesses follow the
// folding, so nothing is suggested. Nothing is ever added to the model: this is a list for the person to judge. Pure; the neighbours are
// the Delaunay edges between the holes (d3-delaunay), the long hull edges left out.
// TASKS.csv #5272 (study #5266) — unless the fold's axis is known (a bedding girdle): then holes at nearly the same place across the fold
// (within a quarter of the hole spacing) have their tops at one height in the fold's profile, and a step there, alike in at least 3 shared
// tops, is a fault the fold cannot explain (one that crosses it). Each hole is read down to the first unit that comes back, so the fold's
// repeats are never a fault; no missing-section signs. Where no two holes repeat in mirror order (3, 2, 1: an overturned fold, which can also
// repeat one unit about its core), a fold makes no repeat in a hole, and one the same way up (3, 2, 3) is a thrust: 3 or more such holes in
// a line (in plan) are one reverse fault along it, which finds a thrust along the axis, where no step does. A repeat near a line of steps
// joins it but gives it no sense (on a steep limb a normal fault repeats units too).
import { Delaunay } from "d3-delaunay";
import { beddingBothWays, beddingPlanes } from "./foldedLayers.js";
import { foldAxis as girdleAxis } from "./foldTrend.js";
import { outcropBeddingRows } from "./viewer/outcropBedding.js";

const med = (a) => { if (!a.length) return NaN; const s = [...a].sort((p, q) => p - q), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const azOf = (dx, dy) => ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;

// holes: [{ id, x, y, runs: [{ k, top: { x, y, z }, base: { x, y, z } }] }] — the stack's runs down each hole, in depth order (k: the unit's
// place in the stack, youngest first; touching runs of one unit merged), where the hole enters (top) and leaves (base) each. n: stack size.
// packageOf (optional): k -> package (a gap across an unconformity is no fault). foldedBedding: #5244's verdict from the bedding.
// -> { faults: [{ kind: "step" | "missing" | "repeat", sign: "normal" | "reverse" | null, downAz, strikeAz, throwM, holes: [a, b], at: { x, y },
//      steps: [{ up, down, throwM }], signs: [{ kind, hole, pair, units, at }] }], folded, foldRepeats, threshold }
// foldAxis (#5272, optional): { trend, plunge } of the bedding girdle's axis (foldAxisOf below)
export function faultSuggestions({ holes, n, packageOf = null, foldedBedding = false, foldAxis = null }, { minThrow = 10, sigmas = 4, missShare = 0.4, maxSteps = 300, minShared = 3 } = {}) {
  let H = (holes || []).filter((h) => Number.isFinite(h.x) && Number.isFinite(h.y) && h.runs?.length);
  const samePkg = (a, b) => !packageOf || packageOf[a] === packageOf[b];
  // ---- repeats first: a fold makes the other signs meaningless
  const repeats = [], sameWay = []; // sameWay: #5272, the repeats a fold cannot make
  let foldRepeats = 0, mirrorHoles = 0;
  H.forEach((h, i) => {
    let mirrored = false, sign = null;
    for (let ri = 1; ri < h.runs.length; ri++) {
      const p = h.runs[ri - 1], r = h.runs[ri], next = h.runs[ri + 1];
      if (r.k >= p.k || !samePkg(p.k, r.k)) continue;
      if (next && next.k < r.k) mirrored = true; // 3, 2, 1: the overturned limb of a fold
      else if (!sign) sign = { i, at: r.top, units: [r.k] }; // 3, 2, 3: the same way up after it
    }
    if (mirrored) mirrorHoles++;
    else if (sign) sameWay.push(sign);
    if (mirrored || sign) { if (foldedBedding || mirrored) foldRepeats++; else repeats.push(sign); }
  });
  const folded = foldedBedding || mirrorHoles >= 2;
  const prof = folded ? profileFrame(foldAxis) : null; // #5272
  if ((folded && !prof) || H.length < 3) return { faults: [], folded, foldRepeats: folded ? foldRepeats + repeats.length : foldRepeats, threshold: null };
  if (prof) { // #5272: each hole down to the first unit that comes back; the repeats are the fold's, but for the same-way-up ones
    const kept = mirrorHoles < 2 ? sameWay : [];
    foldRepeats += repeats.length - kept.length; repeats.length = 0; repeats.push(...kept);
    H = H.map((h) => { const runs = []; for (const r of h.runs) { if (runs.length && r.k < runs[runs.length - 1].k) break; runs.push(r); } return { ...h, runs }; });
  }

  // each hole's place: where it meets the tops (an angled hole's tops lie off its collar), else its collar
  const topAt = H.map((h) => { const m = new Map(); h.runs.forEach((r, i) => { if (i > 0 && h.runs[i - 1].k < r.k && !m.has(r.k)) m.set(r.k, r.top); }); return m; });
  const P = H.map((h, i) => { const t = [...topAt[i].values()]; return t.length ? { x: med(t.map((p) => p.x)), y: med(t.map((p) => p.y)) } : { x: h.x, y: h.y }; });
  const d = Delaunay.from(P, (p) => p.x, (p) => p.y), tri = d.triangles, edges = new Map();
  const ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) { const a = tri[t + e], b = tri[t + ((e + 1) % 3)]; edges.set(ek(a, b), [Math.min(a, b), Math.max(a, b)]); }
  const len = ([a, b]) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y), spacing = med([...edges.values()].map(len));
  for (const [key, e] of edges) if (len(e) > 2.5 * spacing) edges.delete(key);
  const nb = H.map(() => []);
  for (const [a, b] of edges.values()) { nb[a].push(b); nb[b].push(a); }
  const thick = H.map((h) => { const m = new Map(); h.runs.forEach((r, i) => { if (i > 0 && i < h.runs.length - 1 && h.runs[i - 1].k < r.k && h.runs[i + 1].k > r.k && !m.has(r.k)) m.set(r.k, r.top.z - r.base.z); }); return m; });

  // ---- steps. The trend: the median of the triangles' slopes over every top (three holes' tops make a plane). A fault tilts only the
  // triangles it crosses, where one fit over every hole would take a fault that splits the area for a slope; the tops of a stack are near
  // parallel, so a top logged in few holes takes the others' slope
  const gs = [];
  for (let k = 0; k < n; k++) for (let t = 0; t < tri.length; t += 3) {
    const [p, q, r] = [tri[t], tri[t + 1], tri[t + 2]].map((v) => topAt[v].get(k));
    if (!p || !q || !r) continue;
    const ux = q.x - p.x, uy = q.y - p.y, uz = q.z - p.z, vx = r.x - p.x, vy = r.y - p.y, vz = r.z - p.z, det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-6 * (ux * ux + uy * uy + vx * vx + vy * vy)) continue;
    gs.push([(uz * vy - vz * uy) / det, (vz * ux - uz * vx) / det]);
  }
  const gx = gs.length ? med(gs.map((g) => g[0])) : 0, gy = gs.length ? med(gs.map((g) => g[1])) : 0;
  const res = new Map(); // edge key -> each shared top's rise from a to b beyond the trend
  let stepEdges = edges;
  if (prof) { // #5272: pairs at one place across the fold (any distance along it); the rise in the profile, the fold's own shape cancelled
    stepEdges = new Map();
    for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) {
      const rs = [], dus = [];
      for (const [k, p] of topAt[a]) { const q = topAt[b].get(k); if (q) { rs.push(prof.up(q) - prof.up(p)); dus.push(prof.across(q) - prof.across(p)); } }
      if (rs.length < minShared || !(Math.abs(med(dus)) <= 0.25 * spacing)) continue;
      stepEdges.set(ek(a, b), [a, b]); res.set(ek(a, b), rs);
    }
  } else for (const [key, [a, b]] of edges) for (let k = 0; k < n; k++) {
    const p = topAt[a].get(k), q = topAt[b].get(k);
    if (p && q) (res.get(key) || res.set(key, []).get(key)).push(q.z - p.z - gx * (q.x - p.x) - gy * (q.y - p.y));
  }
  // the threshold: at least minThrow, and well above how far the tops scatter about their edge's step (a fault moves every top alike)
  const scatter = [];
  for (const rs of res.values()) if (rs.length > 1) { const m = med(rs); for (const r of rs) scatter.push(Math.abs(r - m)); }
  const sigma = scatter.length ? 1.4826 * med(scatter) : 0, T = Math.max(minThrow, sigmas * sigma);
  let steps = [];
  for (const [key, rs] of res) {
    const s = med(rs);
    if (!(Math.abs(s) >= T)) continue;
    if (rs.filter((r) => Math.sign(r) === Math.sign(s) && Math.abs(r) >= 0.5 * Math.abs(s)).length < Math.ceil(0.6 * rs.length)) continue;
    const [a, b] = stepEdges.get(key), [up, dn] = s > 0 ? [b, a] : [a, b];
    steps.push({ up, dn, throwM: Math.abs(s), mx: (P[up].x + P[dn].x) / 2, my: (P[up].y + P[dn].y) / 2 });
  }
  if (steps.length > maxSteps) steps = steps.sort((p, q) => q.throwM - p.throwM).slice(0, maxSteps); // the largest: the search below is cubic
  // steps that line up are one fault: the straight line through two steps' midpoints that the most steps cross with their down sides on one
  // side of it, kept to a run along it with no gap over twice the hole spacing (a line that runs on would take another fault's steps)
  const groups = [], left = new Set(steps.map((_, i) => i));
  const side = (pt, L) => (pt.x - L.px) * L.nx + (pt.y - L.py) * L.ny;
  const along = (st, L) => (st.mx - L.px) * L.ux + (st.my - L.py) * L.uy;
  const take = (L, seed) => {
    const down = Math.sign(side(P[steps[seed].dn], L)), on = [];
    for (const i of left) { const st = steps[i], su = side(P[st.up], L), sd = side(P[st.dn], L); if (Math.sign(sd) === down && Math.sign(su) === -down) on.push(i); }
    if (!on.includes(seed)) return [];
    on.sort((p, q) => along(steps[p], L) - along(steps[q], L));
    let lo = on.indexOf(seed), hi = lo;
    while (lo > 0 && along(steps[on[lo]], L) - along(steps[on[lo - 1]], L) <= 2 * spacing) lo--;
    while (hi < on.length - 1 && along(steps[on[hi + 1]], L) - along(steps[on[hi]], L) <= 2 * spacing) hi++;
    return on.slice(lo, hi + 1);
  };
  while (left.size) {
    const ids = [...left];
    let best = null;
    for (const i of ids) for (const j of ids) {
      const a = steps[i], b = steps[j];
      let ux, uy;
      if (i === j) { const ex = P[a.dn].x - P[a.up].x, ey = P[a.dn].y - P[a.up].y; ux = -ey; uy = ex; } // one step alone: square to its edge
      else if (j < i) continue; else { ux = b.mx - a.mx; uy = b.my - a.my; if (Math.hypot(ux, uy) > 3 * spacing) continue; } // lines through near steps only
      const l = Math.hypot(ux, uy);
      if (!(l > 0)) continue;
      const L = { px: a.mx, py: a.my, ux: ux / l, uy: uy / l, nx: -uy / l, ny: ux / l }, got = take(L, i);
      if (i !== j && !got.includes(j)) continue;
      const miss = got.reduce((s, g) => s + Math.abs(side({ x: steps[g].mx, y: steps[g].my }, L)), 0);
      if (got.length && (!best || got.length > best.got.length || (got.length === best.got.length && miss < best.miss))) best = { L, got, miss };
    }
    if (!best) break;
    for (const g of best.got) left.delete(g);
    groups.push(best);
  }

  // ---- missing section (normal), at a hole: units the neighbours have that are absent between two runs, or a unit much thinner than theirs;
  // as much section as a step needs
  const missing = [];
  if (!prof) H.forEach((h, i) => {
    const expect = (k) => med(nb[i].map((j) => thick[j].get(k)).filter(Number.isFinite));
    let gone = 0, at = null;
    const units = [];
    h.runs.forEach((r, ri) => {
      if (ri === 0) return;
      const p = h.runs[ri - 1];
      if (r.k > p.k + 1 && samePkg(p.k, r.k)) for (let m = p.k + 1; m < r.k; m++) { const e = expect(m); if (e > 0 && !h.runs.some((q) => q.k === m)) { gone += e; units.push(m); at = at || r.top; } }
      const t = thick[i].get(r.k), e = expect(r.k);
      if (Number.isFinite(t) && e > 0 && e - t >= Math.max(missShare * e, T / 2)) { gone += e - t; units.push(r.k); at = at || r.top; } // T / 2: two contacts' scatter
    });
    if (gone >= T && at) missing.push({ i, units, gone, at, by: nb[i].slice().sort((p, q) => units.reduce((s, m) => s + (thick[q].get(m) || 0) - (thick[p].get(m) || 0), 0))[0] });
  });
  const pairOf = (s) => { const j = s.by ?? nb[s.i].slice().sort((p, q) => Math.hypot(P[p].x - P[s.i].x, P[p].y - P[s.i].y) - Math.hypot(P[q].x - P[s.i].x, P[q].y - P[s.i].y))[0]; return j == null ? null : H[j].id; };
  const signOf = (s, kind) => ({ kind, hole: H[s.i].id, pair: pairOf(s), units: s.units, at: s.at, gone: s.gone ?? null });

  // ---- the faults: each line of steps with the hole signs near it; the signs left over, neighbours together
  const faults = groups.map(({ L, got }) => {
    const st = got.map((g) => steps[g]).sort((p, q) => q.throwM - p.throwM);
    const downSide = Math.sign(side(P[st[0].dn], L));
    return { kind: "step", sign: null, downAz: azOf(L.nx * downSide, L.ny * downSide), strikeAz: azOf(L.ux, L.uy) % 180, throwM: med(st.map((s) => s.throwM)),
      holes: [H[st[0].up].id, H[st[0].dn].id], at: { x: med(st.map((s) => s.mx)), y: med(st.map((s) => s.my)) },
      steps: st.map((s) => ({ up: H[s.up].id, down: H[s.dn].id, throwM: s.throwM })), signs: [], L, got: st };
  });
  // a sign joins the nearest line of 3 steps or more within a hole spacing of it (along the line too), else the nearest line of 2; a line of
  // steps is a fault with 3 steps, or 2 and a hole sign on it (two steps from one odd hole are not a line)
  const loose = [];
  const nearest = (s, few) => {
    let near = null, dist = Infinity;
    for (const f of faults) {
      if ((f.got.length >= 3) === few) continue;
      const dd = Math.abs(side(s.at, f.L)), a = (s.at.x - f.L.px) * f.L.ux + (s.at.y - f.L.py) * f.L.uy;
      let lo = Infinity, hi = -Infinity;
      for (const g of f.got) { const v = (g.mx - f.L.px) * f.L.ux + (g.my - f.L.py) * f.L.uy; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (dd <= spacing && a >= lo - spacing && a <= hi + spacing && dd < dist) { near = f; dist = dd; }
    }
    return near;
  };
  // #5272 — in a fold: the repeats in a line (within a quarter spacing of it), 3 or more, the most first; one thrust along it
  let lined = null;
  if (prof && repeats.length >= 3) {
    for (let a = 0; a < repeats.length; a++) for (let b = a + 1; b < repeats.length; b++) {
      const A = repeats[a].at, B = repeats[b].at, l = Math.hypot(B.x - A.x, B.y - A.y);
      if (!(l > 0)) continue;
      const ux = (B.x - A.x) / l, uy = (B.y - A.y) / l, on = repeats.filter((r) => Math.abs((r.at.x - A.x) * uy - (r.at.y - A.y) * ux) <= 0.25 * spacing);
      if (on.length >= 3 && (!lined || on.length > lined.on.length)) lined = { on: on.sort((p, q) => (p.at.x - q.at.x) * ux + (p.at.y - q.at.y) * uy), ux, uy };
    }
  }
  for (const [list, kind] of [[missing, "missing"], [repeats.filter((r) => !lined?.on.includes(r)), "repeat"]]) for (const s of list) {
    const near = nearest(s, false) || nearest(s, true);
    if (near) near.signs.push(signOf(s, kind)); else loose.push({ s, kind });
  }
  for (let i = faults.length - 1; i >= 0; i--) if (faults[i].got.length < 3 && !(faults[i].got.length === 2 && faults[i].signs.length)) faults.splice(i, 1);
  for (const f of faults) {
    const nN = f.signs.filter((s) => s.kind === "missing").length, nR = f.signs.length - nN;
    f.sign = prof ? null : nN > nR ? "normal" : nR > nN ? "reverse" : null; // #5272: in a fold a repeat gives no sense
    delete f.L; delete f.got;
  }
  if (lined) { // #5272
    const signs = lined.on.map((r) => signOf(r, "repeat"));
    faults.push({ kind: "repeat", sign: "reverse", downAz: null, strikeAz: azOf(lined.ux, lined.uy) % 180, throwM: null, holes: [signs[0].hole, signs[signs.length - 1].hole],
      at: { x: med(signs.map((g) => g.at.x)), y: med(signs.map((g) => g.at.y)) }, steps: [], signs });
  }
  const seen = new Set();
  for (const { s, kind } of loose) {
    if (seen.has(s)) continue;
    const grp = [s], todo = [s];
    seen.add(s);
    while (todo.length) { const c = todo.pop(); for (const o of loose) if (o.kind === kind && !seen.has(o.s) && nb[c.i].includes(o.s.i)) { seen.add(o.s); grp.push(o.s); todo.push(o.s); } }
    const signs = grp.map((g) => signOf(g, kind));
    faults.push({ kind, sign: kind === "missing" ? "normal" : "reverse", downAz: null, strikeAz: null, throwM: kind === "missing" ? med(grp.map((g) => g.gone)) : null,
      holes: [signs[0].hole, signs[0].pair], at: { x: signs[0].at.x, y: signs[0].at.y }, steps: [], signs });
  }
  return { faults, folded: !!prof, foldRepeats, threshold: T };
}

// #5244's verdict for foldedBedding: logged and outcrop bedding that dips both ways, or two beds marked overturned
export function foldedBeddingOf(structure, outcropSets, isOverturned) {
  const b = beddingBothWays(beddingPlanes(structure, outcropBeddingRows(outcropSets), isOverturned));
  return b.both || b.overturned >= 2;
}
// #5272 — the fold's axis from the same bedding (the girdle's, lib/foldTrend.js), or null
export const foldAxisOf = (structure, outcropSets, isOverturned) => girdleAxis(beddingPlanes(structure, outcropBeddingRows(outcropSets), isOverturned));
// #5272 — a point's place across the fold (horizontal, square to the axis) and up in its profile (square to the axis, upward), metres
function profileFrame(axis) {
  const t = Number(axis?.trend), p = Number(axis?.plunge);
  if (!Number.isFinite(t) || !Number.isFinite(p)) return null;
  const r = Math.PI / 180, a = [Math.cos(p * r) * Math.sin(t * r), Math.cos(p * r) * Math.cos(t * r), -Math.sin(p * r)], u = [Math.cos(t * r), -Math.sin(t * r), 0];
  const v = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]]; // u x a: its z is cos(plunge), up
  return { across: (q) => q.x * u[0] + q.y * u[1], up: (q) => q.x * v[0] + q.y * v[1] + q.z * v[2] };
}

// The input above from a lithology log: each hole's stack runs down the hole (rows of other units passed over, touching runs of one unit
// merged), placed on its trace. rows: { hole_id, from, to, value }; kOf: Map(logged value -> stack index); traceOf(hole_id) -> the
// desurveyed trace, pointOnTrace(trace, md) -> { x, y, z } (lib/desurvey.js, passed in to keep this pure).
export function stackHoleRuns(rows, kOf, collars, traceOf, pointOnTrace) {
  const byHole = new Map();
  for (const r of rows || []) {
    const k = kOf.get(r.value), f = Number(r.from), t = Number(r.to);
    if (k === undefined || !Number.isFinite(f) || !(t > f)) continue;
    (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push([f, t, k]);
  }
  const out = [];
  for (const c of collars || []) {
    const list = byHole.get(c.hole_id);
    if (!list || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    list.sort((a, b) => a[0] - b[0]);
    const spans = [];
    for (const [f, t, k] of list) { const l = spans[spans.length - 1]; if (l && l.k === k) l.to = Math.max(l.to, t); else spans.push({ k, from: f, to: t }); }
    const trace = traceOf(c.hole_id);
    if (!trace?.length) continue;
    out.push({ id: c.hole_id, x: c.x, y: c.y, runs: spans.map((s) => ({ k: s.k, top: pointOnTrace(trace, s.from), base: pointOnTrace(trace, s.to) })) });
  }
  return out;
}
