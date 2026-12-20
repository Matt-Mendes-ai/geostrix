// TASKS.csv #4021 (found by side 2 under #4001) — Model from map, Erosional WITH faults: GemPy's kriging system is singular. Under
// Erosional every top is a series of its own, and by default a fault offsets every series (GemPy's OFFSET_FORMATIONS). An offset adds the
// fault's block to that series' drift; when all of a series' points lie on ONE side of the fault, that drift is the same at every point,
// its column in the system is zero (the drift enters through differences to a reference point) and the matrix is singular. Conformable
// solved only because its one series has points on both sides of every fault.
// So each fault offsets only the tops with points on both of its sides (at least `minEach` beyond `marginM` of it); a top with all its
// points on one side is not offset by that fault (there is nothing to offset it against), and a fault that offsets no top is said.
// Pure; any one frame for faults and tops (the run's api frame). Tested in test/faultSides4021.test.mjs.

const RAD = Math.PI / 180;
// TASKS.csv #4702 — below this dip a fault is taken as flat: its sides are above and below it, not along a dip direction
const FLAT_DIP = 1;

// the signed distance of p (x, y, z) from a fault given by its trace (points on the ground) and its dip / dip direction: positive on the
// hangingwall side (the way it dips). The fault plane at depth: below a trace point by dz it lies dz / tan(dip) further along the dip
// direction. The nearest trace segment in plan stands for the fault there; a fault is extended along strike past its ends, as GemPy's is.
// TASKS.csv #4702 — the dip as given (vertical is exactly vertical: clamped to 89.9 the plane moved 1.7 m per km of depth, and to at
// least 5 a flat one was tilted). Under FLAT_DIP degrees the distance is the height above the fault (positive: hangingwall).
export function faultSide(p, trace, dip, dipDir) {
  const h = [Math.sin(dipDir * RAD), Math.cos(dipDir * RAD)];
  const d = Math.max(0, Math.min(90, dip));
  const cot = d >= 90 ? 0 : 1 / Math.tan(d * RAD);
  let best = null;
  for (let i = 0; i < trace.length; i++) {
    const a = trace[i], b = trace[Math.min(i + 1, trace.length - 1)];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const u = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    const q = { x: a.x + u * dx, y: a.y + u * dy, z: a.z + u * (b.z - a.z) };
    const d2 = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
    if (!best || d2 < best.d2) best = { d2, q };
  }
  if (!best) return NaN;
  const q = best.q;
  if (d < FLAT_DIP) return p.z - q.z;
  return (p.x - q.x) * h[0] + (p.y - q.y) * h[1] - (q.z - p.z) * cot;
}

/**
 * faults: [{ meshName, points: [{x,y,z}] (its trace), orientations: [{ dip, azimuth }] }]; tops: [{ meshName, points: [{x,y,z}] }]
 * -> per fault (by meshName): { offsets: [the tops it offsets], oneSided: [the tops left out, all their points on one side] }
 */
export function faultOffsetsBySides(faults, tops, { minEach = 3, marginM = 50 } = {}) {
  const out = {};
  for (const f of faults) {
    const o = f.orientations?.[0];
    const offsets = [], oneSided = [];
    for (const s of tops) {
      if (!o || !(f.points?.length >= 2)) { offsets.push(s.meshName); continue; } // nothing to judge by: GemPy's default
      let pos = 0, neg = 0;
      for (const p of s.points) { const d = faultSide(p, f.points, o.dip, o.azimuth); if (d > marginM) pos++; else if (d < -marginM) neg++; }
      (pos >= minEach && neg >= minEach ? offsets : oneSided).push(s.meshName);
    }
    out[f.meshName] = { offsets, oneSided };
  }
  return out;
}
// TASKS.csv #5261 (study #5256) — the Strat. stack's form of the rule above. groups: the series GemPy solves ([[top], ...] under Erode, the
// tops of each package between marked unconformities): GemPy offsets a series whole, so a series is offset when its picks together lie on
// both sides. A fault's own offsets (#1054: units from one down, faults it also offsets) are kept and only narrowed. -> per fault (by
// meshName): { offsets, oneSided } when a series it would offset is left out, else null (nothing changes: the request stays as it was).
// TASKS.csv #5270 (study #5266) — and only when its blocks add to those of the faults before it. Each fault that offsets a series adds a
// column to that series' system: the fault's block (side) at each pick, as a difference to the pick's own top's reference point (its first).
// Two sheets of one fault, or faults that cut the picks into the same blocks, gave equal or dependent columns and GemPy's matrix was singular
// (Erode on #5266: 19 LST picks in 5 blocks of 4 faults, rank 3), where Conformable's one field had picks enough. Faults in request order;
// a series left out this way is listed in sameBlocks (only when there is one, so a request that solved before is unchanged).
export function stackOffsetsBySides(faults, groups, { minEach = 3, marginM = 50 } = {}) {
  const out = {}, basis = groups.map(() => []);
  for (const f of faults) {
    const o = f.orientations?.[0], oneSided = [], same = [];
    const judged = !!(o && f.points?.length >= 2);
    const wanted = Array.isArray(f.offsets) ? f.offsets : groups.flat().map((s) => s.meshName); // no list: GemPy's default, every unit
    if (judged) groups.forEach((g, k) => {
      if (!g.some((s) => s.points?.length)) return; // no picks at all: nothing to judge by, as before
      let pos = 0, neg = 0;
      for (const s of g) for (const p of s.points || []) { const d = faultSide(p, f.points, o.dip, o.azimuth); if (d > marginM) pos++; else if (d < -marginM) neg++; }
      if (!(pos >= minEach && neg >= minEach)) { oneSided.push(...g.map((s) => s.meshName)); return; }
      if (!g.some((s) => wanted.includes(s.meshName))) return; // not asked to offset this series: no column
      if (addsColumn(basis[k], blockColumn(f, g))) return;
      same.push(...g.map((s) => s.meshName));
    });
    const left = oneSided.filter((n) => wanted.includes(n)), sameLeft = same.filter((n) => wanted.includes(n));
    out[f.meshName] = left.length || sameLeft.length ? { offsets: wanted.filter((n) => !left.includes(n) && !sameLeft.includes(n)), oneSided: left, ...(sameLeft.length ? { sameBlocks: sameLeft } : {}) } : null;
  }
  return out;
}

// #5270 — a fault's column in a series: its block (1 on the side it dips to, 0 on the other) at each pick, less the block at that pick's top's
// first pick (GemPy's reference point per surface); 0 at the picks of a top the fault does not offset (on: the tops it does, all by default)
function blockColumn(f, tops, on = null) {
  const o = f.orientations[0], col = [];
  for (const s of tops) {
    const pts = s.points || [];
    if (!pts.length) continue;
    if (on && !on.has(s.meshName)) { for (let i = 0; i < pts.length; i++) col.push(0); continue; }
    const side = (p) => (faultSide(p, f.points, o.dip, o.azimuth) >= 0 ? 1 : 0), ref = side(pts[0]);
    for (const p of pts) col.push(side(p) - ref);
  }
  return col;
}
// #5270 — whether col is independent of the columns in basis (kept reduced: each with a pivot no later column keeps); adds it if so
function addsColumn(basis, col) {
  const v = col.slice();
  for (const b of basis) { const c = v[b.pivot] / b.v[b.pivot]; if (c) for (let i = 0; i < v.length; i++) v[i] -= c * b.v[i]; }
  let pivot = -1, big = 1e-9;
  for (let i = 0; i < v.length; i++) if (Math.abs(v[i]) > big) { big = Math.abs(v[i]); pivot = i; }
  if (pivot < 0) return false;
  basis.push({ v, pivot });
  return true;
}
// #5270 — the faults that add no column to one field of tops (a shared field: Conformable, or one package), in order; faults with nothing to
// judge by (no dip or under two points) are left out of it. -> [fault meshName]
export function sameBlockFaults(faults, tops) {
  const basis = [], out = [];
  for (const f of faults) {
    if (!(f.orientations?.[0] && f.points?.length >= 2)) continue;
    const on = new Set(tops.filter((s) => !Array.isArray(f.offsets) || f.offsets.includes(s.meshName)).map((s) => s.meshName));
    if (on.size && !addsColumn(basis, blockColumn(f, tops, on))) out.push(f.meshName);
  }
  return out;
}
