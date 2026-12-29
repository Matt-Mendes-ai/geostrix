// TASKS.csv #170 / #135 — the planned holes' checks, the sums: the nearest existing hole to each planned trace, and the
// metres of trace inside each narrowed voxel model's target band. Moved out of ViewerModule for TASKS.csv #1039 (review
// #1016, performance #2): every keystroke in a planned hole's Name or Notes re-ran them, at 1-8 s on a large project
// (200 drilled holes x every planned point, and `cells.some` over ~100k in-band blocks per trace segment). Now:
//  - the drilled traces and the in-band blocks are each indexed ONCE (a hash grid), not per planned hole;
//  - the panel keys its memo on the holes' geometry (planGeometryKey), so name / notes edits cost nothing.
// Same answers as before: test/plannedHoleChecks1039.test.mjs compares them with the brute-force version.
import { desurveyHole, holeAttitudeAssumed } from "./desurvey.js"; // holeAttitudeAssumed: #2097
import { drilledCollars } from "./collarStatus.js"; // #2097
import { voxelCellCounted } from "./viewer/geomath.js";
import { plannedTrace } from "./plannedTrace.js"; // TASKS.csv #3159: not holePlanning.js, which put the targeting solvers in startup
import { BAND_MIN_SHARE, hiddenShare, isTargetModel } from "./targetModel.js"; // TASKS.csv #1832, moved: startup size
// (the unit is the model's own params.unit: blockModelExport.js reaches tabular.js and papaparse, which the 3D view must not load at start, #1493)
import { elementOfModel, gradeUnitText, oneHoleBlock } from "./modelSupport.js"; // #3821: and the estimate's support (not pitShell.js: 80 kB in the startup chunk)

// what a check depends on: everything about a planned hole except its name and notes, where it came from and the reason (#6001: typed key by key)
export function planGeometryKey(plannedHoles) {
  return JSON.stringify((plannedHoles || []).map(({ name: _n, notes: _o, origin: _f, reason: _r, ...g }) => g));
}

// TASKS.csv #4900 (Codex audit 27, GS-252) — every separation is measured between the traces' straight segments: two holes that cross passed
// the minimum spacing when only their ~3 m sample points were compared (2.1 m apart, reported)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// the closest points of segments a-b and p-q: { d, s, t }, s and t the fractions along each
export function segClosest(a, b, p, q) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = q.x - p.x, vy = q.y - p.y, vz = q.z - p.z, wx = a.x - p.x, wy = a.y - p.y, wz = a.z - p.z;
  const A = ux * ux + uy * uy + uz * uz, E = vx * vx + vy * vy + vz * vz, F = vx * wx + vy * wy + vz * wz;
  let s = 0, t = 0;
  if (!(A > 1e-12)) t = E > 1e-12 ? clamp01(F / E) : 0;
  else {
    const C = ux * wx + uy * wy + uz * wz;
    if (!(E > 1e-12)) s = clamp01(-C / A);
    else {
      const B = ux * vx + uy * vy + uz * vz, den = A * E - B * B;
      s = den > 1e-12 * A * E ? clamp01((B * F - C * E) / den) : 0;
      t = (B * s + F) / E;
      if (t < 0) { t = 0; s = clamp01(-C / A); } else if (t > 1) { t = 1; s = clamp01((B - C) / A); }
    }
  }
  return { d: Math.hypot(wx + s * ux - t * vx, wy + s * uy - t * vy, wz + s * uz - t * vz), s, t };
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const along = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, md: (a.md ?? 0) + ((b.md ?? 0) - (a.md ?? 0)) * f });
// a trace's segments from `from` metres down the hole: [{ a, b, len }] (a one-point trace is a point)
function segmentsFrom(pts, from = -Infinity) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]; const b = pts[i];
    if ((b.md ?? 0) < from) continue;
    if ((a.md ?? 0) < from) a = along(a, b, (from - (a.md ?? 0)) / ((b.md ?? 0) - (a.md ?? 0)));
    out.push({ a, b, len: apart(a, b) });
  }
  if (pts.length === 1 && (pts[0].md ?? 0) >= from) out.push({ a: pts[0], b: pts[0], len: 0 });
  return out;
}
const distanceTo = (p, segs) => { let best = Infinity; for (const q of segs) { const d = segClosest(p, p, q.a, q.b).d; if (d < best) best = d; } return best; };

// the drilled traces, desurveyed as the 3D view draws them (#135): their segments in a hash grid of `cell` metres, plus each
// hole's segments and bounding box for those farther away than the grid search reaches
// TASKS.csv #2097 — collars marked proposed are left out (proposed: their ids); a hole with no survey and no azimuth / dip is in, as the
// assumed vertical hole #2014 draws (assumed: their ids), so the checks can say so
// TASKS.csv #2977 — kept per collars array for its survey, method and cell: opening Planned holes desurveyed the 6,390 holes each time
const indexMemo = new WeakMap();
export function drilledTraceIndex(collars, survey, desurveyMethod, cell = 25) {
  const kept = Array.isArray(collars) ? indexMemo.get(collars) : null;
  if (kept && kept.survey === survey && kept.method === desurveyMethod && kept.cell === cell) return kept.out;
  const out = drilledTraceIndexOf(collars, survey, desurveyMethod, cell);
  if (Array.isArray(collars)) indexMemo.set(collars, { survey, method: desurveyMethod, cell, out });
  return out;
}
function drilledTraceIndexOf(collars, survey, desurveyMethod, cell) {
  const byHole = new Map();
  for (const s of survey || []) if (!isNaN(s.depth)) (byHole.get(s.hole_id) || byHole.set(s.hole_id, []).get(s.hole_id)).push(s);
  const grid = new Map(), holes = [], assumed = new Set();
  const { collars: drilled, proposed } = drilledCollars(collars);
  for (const c of drilled) {
    const hs = byHole.get(c.hole_id) || [];
    const pts = desurveyHole(c, hs, desurveyMethod);
    if (!pts.length) continue;
    if (holeAttitudeAssumed(c, hs)) assumed.add(c.hole_id);
    const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const segs = segmentsFrom(pts);
    for (const g of segs) { // in every grid cell its box touches
      g.hole_id = c.hole_id;
      const { a, b } = g, at = (u, v) => Math.floor(Math.min(u, v) / cell), to = (u, v) => Math.floor(Math.max(u, v) / cell);
      for (let i = at(a.x, b.x); i <= to(a.x, b.x); i++) for (let j = at(a.y, b.y); j <= to(a.y, b.y); j++) for (let k = at(a.z, b.z); k <= to(a.z, b.z); k++) { const key = `${i},${j},${k}`; (grid.get(key) || grid.set(key, []).get(key)).push(g); }
    }
    for (const p of pts) {
      bb[0] = Math.min(bb[0], p.x); bb[1] = Math.min(bb[1], p.y); bb[2] = Math.min(bb[2], p.z); bb[3] = Math.max(bb[3], p.x); bb[4] = Math.max(bb[4], p.y); bb[5] = Math.max(bb[5], p.z);
    }
    holes.push({ hole_id: c.hole_id, pts, segs, bb });
  }
  return { grid, cell, holes, n: holes.length, assumed, proposed };
}
// TASKS.csv #5957 — a daughter hole starts ON its parent, so it was always 0.0 m from it. The rule: from the kick-off the two are not compared until the daughter has first moved
// `min` metres away from the parent's line (carried straight on past its toe: a deepening leaves nothing to compare with). Compared from there, it must not come back inside. One
// that never gets away is compared past the first COLLAR_ZONE_M, as holes of one pad are, wherever the parent still runs beside it. Its own path sets the depth, not a fixed
// one: at 3°/30 m a hole needs 120 m to part by 12.5 m, at 1° 207 m, and 50 m would have kept the warning on every daughter.
// daughter, parent: traces -> { below: the depth down the daughter where it is first clear (null: never), toe: metres apart at its toe, close: the closest it comes where it is
// compared and inside the minimum { distance, md, parentMd } | null }
export function partingOf(daughter, parent, min = 0) {
  if (!daughter?.length || !parent?.length) return null;
  const beside = segmentsFrom(parent), end = parent[parent.length - 1], before = parent[parent.length - 2] || end, step = apart(before, end), start = daughter[0].md ?? 0;
  const on = step > 0 ? (((daughter[daughter.length - 1].md ?? 0) - start) + min + 1) / step : 0;
  const beyond = { a: end, b: { ...along(end, end, 0), x: end.x + (end.x - before.x) * on, y: end.y + (end.y - before.y) * on, z: end.z + (end.z - before.z) * on } };
  const toe = distanceTo(daughter[daughter.length - 1], beside);
  if (!(min > 0)) return { below: null, toe, close: null };
  const clear = daughter.find((p) => distanceTo(p, [...beside, beyond]) >= min), below = clear ? clear.md ?? 0 : null;
  let close = null;
  for (const g of segmentsFrom(daughter, clear ? below : start + COLLAR_ZONE_M)) {
    let best = null;
    for (const h of beside) { const r = segClosest(g.a, g.b, h.a, h.b); if (!best || r.d < best.d) best = { ...r, h }; }
    if (!best || best.d >= min || (close && best.d >= close.distance) || (!clear && segClosest(g.a, g.b, beyond.a, beyond.b).d < best.d)) continue;
    close = { distance: best.d, md: along(g.a, g.b, best.s).md, parentMd: along(best.h.a, best.h.b, best.t).md };
  }
  return { below, toe, close };
}
// the holes a planned hole came from: its parent, that one's parent...
function parentsOf(hole, byId) {
  const out = [];
  for (let h = byId.get(hole?.parentId); h && h !== hole && !out.includes(h); h = byId.get(h.parentId)) out.push(h);
  return out;
}
const RINGS = 3;
// the drilled segment nearest the segment a-b: the grid cells around its box, a ring at a time until nothing outside the searched
// block can be nearer, else every hole whose bounding box could hold something nearer. -> { best, hole, at: the fraction along a-b }
function nearestDrilled(index, a, b, len, skip = null) { // skip: #3336 — a Set of hole ids left out (the pad's own holes)
  const { grid, cell } = index;
  const lo = (u, v) => Math.floor(Math.min(u, v) / cell), hi = (u, v) => Math.floor(Math.max(u, v) / cell);
  const i0 = lo(a.x, b.x), i1 = hi(a.x, b.x), j0 = lo(a.y, b.y), j1 = hi(a.y, b.y), k0 = lo(a.z, b.z), k1 = hi(a.z, b.z);
  let best = Infinity, hole = null, at = 0;
  const take = (q) => { if (apart(a, q.a) - len - q.len >= best) return; const r = segClosest(a, b, q.a, q.b); if (r.d < best) { best = r.d; hole = q.hole_id; at = r.s; } };
  for (let r = 0; r <= RINGS; r++) {
    for (let i = i0 - r; i <= i1 + r; i++) for (let j = j0 - r; j <= j1 + r; j++) {
      const face = r === 0 || i === i0 - r || i === i1 + r || j === j0 - r || j === j1 + r; // inside the ring before: only its two ends are new
      for (let k = k0 - r; k <= k1 + r; k += face ? 1 : k1 - k0 + 2 * r) {
        const list = grid.get(`${i},${j},${k}`);
        if (list) for (const q of list) { if (skip && skip.has(q.hole_id)) continue; take(q); }
      }
    }
    if (best <= r * cell) return { best, hole, at }; // anything outside the searched block is at least r cells away
  }
  const gap = (u, v, min, max) => Math.max(min - Math.max(u, v), 0, Math.min(u, v) - max);
  for (const h of index.holes) {
    if (skip && skip.has(h.hole_id)) continue;
    const [x0, y0, z0, x1, y1, z1] = h.bb;
    if (Math.hypot(gap(a.x, b.x, x0, x1), gap(a.y, b.y, y0, y1), gap(a.z, b.z, z0, z1)) >= best) continue;
    for (const q of h.segs) take(q);
  }
  return { best, hole, at };
}
// the nearest drilled hole to a planned trace's segments -> { hole_id, distance, md (down the planned hole) } | null
function nearestAlong(index, segs, skip = null, each = null) {
  let out = null;
  for (const g of segs) {
    const { best, hole, at } = nearestDrilled(index, g.a, g.b, g.len, skip);
    if (hole == null) continue;
    if (each) each(hole, best);
    if (!out || best < out.distance) out = { hole_id: hole, distance: best, md: (g.a.md ?? 0) + ((g.b.md ?? 0) - (g.a.md ?? 0)) * at };
  }
  return out;
}

// isTargetModel / hiddenShare / BAND_MIN_SHARE: lib/targetModel.js (the 3D view's startup code needs them, not the sums below); re-exported here for the importers of this file
export { BAND_MIN_SHARE, hiddenShare, isTargetModel };
// the band's range for a check line: "chargeability 10–23.1 mV/V"
export const targetBandText = (m) => {
  const f = (v) => String(+Number(v).toPrecision(3));
  let prop = m.property ? String(m.property).replace(/\s*\(([^)]*)\)\s*$/, "") : null, unit = m.property && /\(([^)]*)\)\s*$/.exec(m.property)?.[1];
  // TASKS.csv #3821 (Scottie Gold review: '3–12.7 band of "Au estimate (idw2, ...)"', no unit) — an estimate has no property text: its element and its unit (g/t for gold in ppm) name the band
  if (!prop && !unit) { const u = m?.params?.unit || null, el = elementOfModel(m); if (u) { unit = gradeUnitText(u, el); return `${el ? `${el} ` : ""}${f(m.threshold)}–${f(m.rangeMax)}${unit ? ` ${unit}` : ""}`; } }
  return `${prop ? `${prop.toLowerCase()} ` : ""}${f(m.threshold)}–${f(m.rangeMax)}${unit ? ` ${unit}` : ""}`;
};
// a narrowed model's in-band cells in a hash grid (bucket = the largest cell side, so a cell touches at most 8 buckets)
export function targetBandIndex(model) {
  const cells = (model.cells || []).filter((c) => c.value >= model.threshold && c.value <= model.rangeMax && voxelCellCounted(model, c));
  let size = 0;
  for (const c of cells) size = Math.max(size, c.dx, c.dy, c.dz);
  const grid = new Map(), b = size || 1;
  for (const c of cells) {
    const i0 = Math.floor((c.x - c.dx / 2) / b), i1 = Math.floor((c.x + c.dx / 2) / b);
    const j0 = Math.floor((c.y - c.dy / 2) / b), j1 = Math.floor((c.y + c.dy / 2) / b);
    const k0 = Math.floor((c.z - c.dz / 2) / b), k1 = Math.floor((c.z + c.dz / 2) / b);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const key = `${i},${j},${k}`; (grid.get(key) || grid.set(key, []).get(key)).push(c); }
  }
  // TASKS.csv #4901 (Codex audit 27, GS-253) — the stretches of the segment p-q inside in-band blocks: [[from, to, block]], fractions along it.
  // Each ~3 m stretch used to count whole or not at all, by its midpoint: a 1 m target read 0 or 3 m
  const hits = (p, q) => {
    const out = [], seen = new Set(), EPS = 1e-6;
    const lo = (k) => Math.floor((Math.min(p[k], q[k]) - EPS) / b), hi = (k) => Math.floor((Math.max(p[k], q[k]) + EPS) / b);
    for (let i = lo("x"); i <= hi("x"); i++) for (let j = lo("y"); j <= hi("y"); j++) for (let k = lo("z"); k <= hi("z"); k++) for (const c of grid.get(`${i},${j},${k}`) || []) {
      if (seen.has(c)) continue;
      seen.add(c);
      let t0 = 0, t1 = 1;
      for (const [axis, size] of [["x", "dx"], ["y", "dy"], ["z", "dz"]]) {
        const d = q[axis] - p[axis], min = c[axis] - c[size] / 2, max = c[axis] + c[size] / 2;
        if (Math.abs(d) < EPS) { if (p[axis] < min - EPS || p[axis] > max + EPS) t1 = -1; continue; } // alongside: in or out all the way
        const u = (min - p[axis]) / d, v = (max - p[axis]) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      if (t1 > t0) out.push([t0, t1, c]);
    }
    return out;
  };
  return { modelId: model.id, modelName: model.name, band: targetBandText(model), hits, estimate: !!model.params?.tool || !!model.params?.element, cells: cells.length, ...(model.unmeasured ? { unmeasured: model.unmeasured } : {}) }; // unmeasured: which blocks were counted (#5863) // band: #1832
}

// TASKS.csv #1454 (review #1352, Silvertip) — a hole drilled from an existing pad was always "0.0 m from" its neighbour: the
// collars are metres apart by design. Drilled collars within PAD_M of the planned collar are reported as the same pad, and the
// first COLLAR_ZONE_M of the planned hole are then left out of the nearest-hole search; the depth where it comes closest is said.
export const PAD_M = 10, COLLAR_ZONE_M = 50;
// TASKS.csv #2976 — the checks' default minimum spacing: a quarter of the drilled holes' site spacing, to 0.1 m (none without one)
// TASKS.csv #3824 (3) (Scottie Gold review) — a neighbouring pad 14.5 m away was not 'the same pad' (10 m) but was inside the default minimum (15.9 m), so a hole from the next pad's
// pad printed in red 'Nearest existing hole: DH-23-010 — 14.5 m (within the 15.9 m minimum)' at the collar: the same-pad distance is the larger of 10 m and the minimum spacing
export const padRadius = (minSpacing) => Math.max(PAD_M, Number(minSpacing) > 0 ? Number(minSpacing) : 0);
export const minSpacingFrom = (siteM) => (siteM > 0 ? Math.round((siteM / 4) * 10) / 10 : null);
// -> [{ hole, nearestReal: { hole_id, distance, md } | null, samePad: [hole_id], targetHits: [{ modelId, modelName, metres }] }]
// TASKS.csv #2977 — the nearest-hole part (the search of every drilled trace) kept per drilled index and planned-hole geometry: 1.4-2.1 s to
// open Planned holes with 19 planned holes, and again for every hole when one was added
const nearMemo = new WeakMap();
const holeGeomKey = (hole) => { const { name: _n, notes: _o, id: _i, ...g } = hole || {}; return JSON.stringify(g); };
export function planChecks(plannedHoles, drilled, targets, traceOf = plannedTrace, { padM = PAD_M, minSpacing = 0 } = {}) { // minSpacing: only a daughter and its parent need it here (#5957)
  let near = drilled && typeof drilled === "object" ? nearMemo.get(drilled) : null;
  if (drilled && typeof drilled === "object" && !near) { near = new Map(); nearMemo.set(drilled, near); }
  const traces = (plannedHoles || []).map((hole) => traceOf(hole)); // dense (~3 m) desurveyed points, once per hole
  const amongPlanned = nearestPlannedOf(plannedHoles || [], traces, MAX_PLANNED_REACH, padM, minSpacing); // #3343
  const byId = new Map((plannedHoles || []).map((h) => [h.id, h])), drilledPts = (id) => (id == null || id === "" ? null : (drilled?.holes || []).find((h) => h.hole_id === id)?.pts || null);
  return (plannedHoles || []).map((hole, i) => {
    const pts = traces[i];
    if (!pts.length) return { hole, nearestReal: null, samePad: [], targetHits: [] };
    // #5957 — a drilled parent: the daughter leaves the drilled hole, which is judged by the same rule
    const parents = parentsOf(hole, byId), kin = parents.map((h) => h.asDrilledHoleId).filter(drilledPts), own = parents[0] && (drilledPts(parents[0].asDrilledHoleId) || traces[plannedHoles.indexOf(parents[0])]);
    const parted = own?.length ? partingOf(pts, own, minSpacing) : null;
    const gk = traceOf === plannedTrace && near ? `${holeGeomKey(hole)}|${padM}${kin.length ? `|${kin.join("|")}|${minSpacing}` : ""}` : null, hit = gk != null ? near.get(gk) : null;
    const { nearestReal, samePad, padProfile, nearestOff } = hit || nearestOf(pts, drilled, hole?.target, padM, kin, minSpacing); // padProfile / nearestOff: #3336; target: #3426
    if (gk != null && !hit) near.set(gk, { nearestReal, samePad, padProfile, nearestOff });
    const targetHits = targetHitsOf(pts, targets);
    return { hole, nearestReal, samePad, targetHits, ...(padProfile ? { padProfile, nearestOff } : {}), ...(amongPlanned[i] ? { nearestPlanned: amongPlanned[i] } : {}),
      ...(parted ? { parting: { id: parents[0].id, name: drilledPts(parents[0].asDrilledHoleId) ? parents[0].asDrilledHoleId : parents[0].name, drilled: !!drilledPts(parents[0].asDrilledHoleId), below: parted.below, toe: parted.toe } } : {}) };
  });
}
// TASKS.csv #3343 (review #3195, Galore Creek) — the planned holes were never checked against each other: ten planned holes listed only the
// nearest EXISTING hole, so two planned holes that cross or double up passed every check. Each planned hole's nearest other planned hole:
// { id, name, distance, md (down this hole), samePad }, with #1454's pad rule (collars within PAD_M: the first COLLAR_ZONE_M of both left
// out). A box test skips a pair whose traces cannot come within `reach` (MAX_PLANNED_REACH: farther is not worth saying). -> [entry | null]
export const MAX_PLANNED_REACH = 500;
export function nearestPlannedOf(holes, traces, reach = MAX_PLANNED_REACH, padM = PAD_M, minSpacing = 0) {
  const n = holes.length, out = new Array(n).fill(null), byId = new Map(holes.map((h) => [h.id, h])), above = holes.map((h) => (h.parentId ? parentsOf(h, byId) : []));
  const box = traces.map((pts) => { let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; for (const p of pts) { if (p.x < a[0]) a[0] = p.x; if (p.y < a[1]) a[1] = p.y; if (p.z < a[2]) a[2] = p.z; if (p.x > b[0]) b[0] = p.x; if (p.y > b[1]) b[1] = p.y; if (p.z > b[2]) b[2] = p.z; } return [a, b]; });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const P = traces[i], Q = traces[j];
    if (!P?.length || !Q?.length) continue;
    // #5957 — a daughter and a hole it came from: only where the rule compares them, and only inside the minimum
    const down = above[j].includes(holes[i]) ? j : above[i].includes(holes[j]) ? i : -1;
    if (down >= 0) {
      const up = down === j ? i : j, c = partingOf(traces[down], traces[up], minSpacing)?.close;
      if (c && (!out[down] || c.distance < out[down].distance)) out[down] = { id: holes[up].id, name: holes[up].name, distance: c.distance, md: c.md, samePad: false };
      if (c && (!out[up] || c.distance < out[up].distance)) out[up] = { id: holes[down].id, name: holes[down].name, distance: c.distance, md: c.parentMd, samePad: false };
      continue;
    }
    const [a1, b1] = box[i], [a2, b2] = box[j];
    if (Math.hypot(Math.max(a2[0] - b1[0], 0, a1[0] - b2[0]), Math.max(a2[1] - b1[1], 0, a1[1] - b2[1]), Math.max(a2[2] - b1[2], 0, a1[2] - b2[2])) > reach) continue;
    const pad = apart(P[0], Q[0]) <= padM, from = pad ? COLLAR_ZONE_M : -Infinity, A = segmentsFrom(P, from), B = segmentsFrom(Q, from);
    let best = Infinity, mi = 0, mj = 0;
    for (const g of A) for (const h of B) {
      if (apart(g.a, h.a) - g.len - h.len >= best) continue;
      const r = segClosest(g.a, g.b, h.a, h.b); // #4900
      if (r.d < best) { best = r.d; mi = (g.a.md ?? 0) + ((g.b.md ?? 0) - (g.a.md ?? 0)) * r.s; mj = (h.a.md ?? 0) + ((h.b.md ?? 0) - (h.a.md ?? 0)) * r.t; }
    }
    if (!(best <= reach)) continue;
    if (!out[i] || best < out[i].distance) out[i] = { id: holes[j].id, name: holes[j].name, distance: best, md: mi, samePad: pad };
    if (!out[j] || best < out[j].distance) out[j] = { id: holes[i].id, name: holes[i].name, distance: best, md: mj, samePad: pad };
  }
  return out;
}
// TASKS.csv #4912 (Codex audit 27, GS-264) — the checks are kept while only names and notes change, so every name they show is looked up as they are
// drawn: the hole's own, and its neighbour's (which kept the old one)
export function withCurrentHoles(checked, plannedHoles) {
  const now = new Map((plannedHoles || []).map((h) => [h.id, h]));
  return checked.map((r) => ({ ...r, hole: now.get(r.hole.id) || r.hole, ...(r.nearestPlanned && now.has(r.nearestPlanned.id) ? { nearestPlanned: { ...r.nearestPlanned, name: now.get(r.nearestPlanned.id).name } } : {}),
    ...(r.parting && !r.parting.drilled && now.has(r.parting.id) ? { parting: { ...r.parting, name: now.get(r.parting.id).name } } : {}) }));
}
function nearestOf(pts, drilled, target = null, padM = PAD_M, kin = [], minSpacing = 0) { // kin: the drilled holes it leaves from (#5957)
    let nearestReal = null;
    const family = new Set(kin), withKin = (near) => { // the drilled hole it leaves from counts where the rule compares the two
      for (const h of kin) { const c = partingOf(pts, drilled.holes.find((x) => x.hole_id === h).pts, minSpacing)?.close; if (c && (!near || c.distance < near.distance)) near = { hole_id: h, distance: c.distance, md: c.md, assumed: false, steady: false, ...(near?.also ? { also: near.also } : {}) }; }
      return near;
    };
    const c0 = pts[0], samePad = (drilled?.holes || []).filter((h) => !family.has(h.hole_id) && h.pts[0] && Math.hypot(h.pts[0].x - c0.x, h.pts[0].y - c0.y, h.pts[0].z - c0.z) <= padM).map((h) => h.hole_id);
    const skipMd = samePad.length ? COLLAR_ZONE_M : -Infinity, segs = segmentsFrom(pts, skipMd);
    // TASKS.csv #2457 (5) — beside parallel holes the separation is the same all the way down, and "at 48 m down this hole" read as a closest
    // point: the spread of the distance to that hole along the trace says so (steady)
    const spread = new Map();
    if (drilled?.n) {
      nearestReal = nearestAlong(drilled, segs, family, (h, d) => { const r = spread.get(h) || { lo: Infinity, hi: -Infinity, n: 0 }; r.lo = Math.min(r.lo, d); r.hi = Math.max(r.hi, d); r.n++; spread.set(h, r); });
      if (nearestReal) nearestReal.assumed = !!drilled.assumed?.has(nearestReal.hole_id); // #2097
    }
    if (nearestReal) { const r = spread.get(nearestReal.hole_id); nearestReal.steady = !!r && r.n >= 0.8 * segs.length && r.hi - r.lo < 1; }
    // TASKS.csv #3612 (8) — the check named one nearest hole; a planned hole beside a pad's own hole did not say that the second (34 m away, the pad's own) was there. The next two nearest HOLES, each at its
    // own closest point (the search again with the holes already named left out), are kept with the first as `also`
    if (nearestReal && drilled?.n) {
      const skip = new Set([nearestReal.hole_id, ...kin]), also = [];
      for (let k = 0; k < 2; k++) {
        const best = nearestAlong(drilled, segs, skip);
        if (!best) break;
        also.push(best); skip.add(best.hole_id);
      }
      if (also.length) nearestReal.also = also;
    }
    // TASKS.csv #3336 (review #3195, Galore Creek) — a hole fanned from a shared pad always failed the spacing check: its nearest point was, by
    // construction, one metre past the 50 m left out ('PD23-013 — 12.8 m … at 51 m down this hole' for a hole 123 m from it at the toe). The
    // pad's own holes are now followed down the whole hole (padProfile: the separation at every point of this one), so the pane can say from
    // which depth the hole clears the minimum and how far apart the toes are; the spacing check proper is against the holes OFF the pad
    // (nearestOff, from the collar down).
    nearestReal = withKin(nearestReal);
    if (!samePad.length) return { nearestReal, samePad };
    const pad = new Set([...samePad, ...kin]);
    // TASKS.csv #3426 (split from #3336) — a hole with a target (a hole planned to a point): the point of this hole nearest it, where the
    // separation to each pad hole is also judged
    let tIdx = -1;
    if (target && [target.x, target.y, target.z].every(Number.isFinite)) { let best = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z); if (d < best) { best = d; tIdx = i; } }); }
    const padProfile = (drilled.holes || []).filter((h) => pad.has(h.hole_id) && !family.has(h.hole_id)).map((h) => {
      const md = [], d = [], gap = [];
      pts.forEach((p, i) => {
        md.push(p.md ?? 0); d.push(distanceTo(p, h.segs));
        const next = pts[i + 1]; // #4900: the closest the two come between this point and the next
        if (next) { let best = Infinity; const len = apart(p, next); for (const q of h.segs) { if (apart(p, q.a) - len - q.len >= best) continue; const r = segClosest(p, next, q.a, q.b).d; if (r < best) best = r; } gap.push(best); }
      });
      return { hole_id: h.hole_id, md, d, gap, ...(tIdx >= 0 ? { target: { md: md[tIdx], d: d[tIdx] } } : {}) };
    });
    const nearestOff = withKin(nearestAlong(drilled, segs, pad));
    return { nearestReal, samePad, padProfile, nearestOff };
}
// TASKS.csv #3336 — a pad hole's profile read against the minimum: { below (the depth down this hole from which it stays outside the minimum,
// 0 when never inside, null when inside at the toe), toe (the separation at the toe) }
export function padClearance(profile, minSpacing) {
  const n = profile?.d?.length || 0;
  if (!n) return null;
  const toe = profile.d[n - 1], tg = profile.target ? { target: { md: profile.target.md, d: profile.target.d, inside: minSpacing > 0 && profile.target.d < minSpacing } } : {}; // target: #3426
  if (!(minSpacing > 0)) return { below: null, toe, inside: false, ...tg };
  let last = -1; for (let i = 0; i < n; i++) if (profile.d[i] < minSpacing || profile.gap?.[i] < minSpacing) last = i; // gap: #4900
  return { below: last < 0 ? 0 : last === n - 1 ? null : profile.md[last + 1], toe, inside: last === n - 1, ...tg };
}
// TASKS.csv #3821 — every band gets its line (0 m included: a hole that misses the band is not a hole that was not checked), with the metres in blocks the estimate
// informed by one hole or classed extrapolated / unsupported (the cell's own flags): the band is a model, not an intercept
function covered(sorted) { // the length of the union of [from, to] stretches, in `from` order
  let total = 0, end = 0;
  for (const [a, b] of sorted) if (b > end) { total += b - Math.max(a, end); end = b; }
  return total;
}
function targetHitsOf(pts, targets) {
    return (targets || []).map((t) => {
      let metres = 0, oneHole = 0, extrap = 0;
      for (let i = 1; i < pts.length; i++) {
        const found = t.hits(pts[i - 1], pts[i]);
        if (!found.length) continue;
        const m = pts[i].md - pts[i - 1].md, unsupported = (c) => c.support === "extrapolated" || c.support === "unsupported";
        found.sort((a, b) => a[0] - b[0]);
        // each stretch counted once however many blocks share it (a trace along a face), and one-hole / extrapolated over the metres inside only
        metres += covered(found) * m; oneHole += covered(found.filter(([, , c]) => oneHoleBlock(c))) * m; extrap += covered(found.filter(([, , c]) => unsupported(c))) * m;
      }
      return { modelId: t.modelId, modelName: t.modelName, band: t.band, metres, estimate: !!t.estimate, ...(t.included && metres > 0 ? { included: true } : {}), ...(t.estimate && metres > 0 ? { oneHoleM: oneHole, extrapM: extrap } : {}) };
    });
}
