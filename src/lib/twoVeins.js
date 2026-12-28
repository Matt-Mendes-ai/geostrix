// TASKS.csv #5587 — do the intercepts of one vein code lie on TWO crossing planes? A warning only: nothing is split and no solid is made
// from it. The rules and their numbers are docs/ideas/two-veins-under-one-code.md, the check scripts/studies/two-veins.mjs.
// Pure: points [{ x, y, z, holeId }] (intercept midpoints, world) in; null, or what the two planes are.
import { fitPlane } from "./faultEvidence.js";
import { sheetedPlanes, foldTest, planeAngle, attitudeOf } from "./sheetedPlanes.js";

export const MIN_INTERCEPTS = 8, PLANE_MIN = 4, PLANE_HOLES = 3, INLIER_SHARE = 0.85, MIN_ANGLE = 20, MISFIT_SHARE = 0.5;
const STARTS = 300, KEPT = 10;

const dist = (pl, p) => Math.abs(pl.normal[0] * (p.x - pl.centroid.x) + pl.normal[1] * (p.y - pl.centroid.y) + pl.normal[2] * (p.z - pl.centroid.z));
const planeOf = (pts) => { const f = pts.length >= 3 ? fitPlane(pts) : null; return f && !f.flat ? f : null; };

// planes through three intercepts: every triple when there are few, else a sample with a fixed seed
function startPlanes(points) {
  const n = points.length, out = [], add = (i, j, k) => { const p = planeOf([points[i], points[j], points[k]]); if (p) out.push(p); };
  if ((n * (n - 1) * (n - 2)) / 6 <= STARTS) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) add(i, j, k); return out; }
  let s = 5587;
  const next = () => { s = (s * 48271) % 2147483647; return s % n; };
  while (out.length < STARTS) { const i = next(), j = next(), k = next(); if (i !== j && j !== k && i !== k) add(i, j, k); }
  return out;
}

// the two planes that lie closest to the intercepts, each given to the nearer one (a distance past tol counts as tol)
function fitTwo(points, tol) {
  const starts = startPlanes(points), m = starts.length;
  if (m < 2) return null;
  const d2 = starts.map((pl) => Float64Array.from(points, (p) => Math.min(dist(pl, p), tol) ** 2));
  const best = [];
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
    let cost = 0;
    const limit = best.length < KEPT ? Infinity : best[KEPT - 1].cost;
    for (let i = 0; i < points.length && cost < limit; i++) cost += Math.min(d2[a][i], d2[b][i]);
    if (cost < limit) { best.push({ cost, a, b }); best.sort((x, y) => x.cost - y.cost); if (best.length > KEPT) best.pop(); }
  }
  let out = null;
  for (const { a, b } of best) {
    let planes = [starts[a], starts[b]], groups = null, key = "";
    for (let it = 0; it < 10; it++) {
      const g = [[], []];
      for (const p of points) g[dist(planes[0], p) <= dist(planes[1], p) ? 0 : 1].push(p);
      const next = g.map(planeOf);
      if (!next[0] || !next[1]) break;
      const k = g[0].map((p) => points.indexOf(p)).join();
      groups = g; planes = next;
      if (k === key) break;
      key = k;
    }
    if (!groups) continue;
    let cost = 0, sq = 0;
    for (const p of points) { const d = Math.min(dist(planes[0], p), dist(planes[1], p)); cost += Math.min(d, tol) ** 2; sq += d * d; }
    if (!out || cost < out.cost) out = { cost, planes, groups, rms: Math.sqrt(sq / points.length) };
  }
  return out;
}

// the misfit of the flat parallel sheets the vein run would make of the same intercepts (modules/viewer/modellingRuns.js)
function sheetMisfit(points, normal, meanThickness) {
  const sh = sheetedPlanes(points, { normal, gapM: Math.max(15, 4 * meanThickness), minPoints: 1, maxSheets: Infinity });
  return sh.ok ? Math.sqrt(sh.sets[0].sheets.reduce((s, x) => s + x.rms * x.rms * x.ids.length, 0) / points.length) : null;
}

/**
 * -> null | { planes: [{ dip, dipDir, intercepts, holes }, …], angle, share, rms, sheetRms }
 * normal: the attitude the vein run takes for the unit (the plane through every midpoint when not given)
 * sheetRms: the misfit of the sheets the run made, when it did not part them by distance alone (#5985)
 */
export function twoVeins(points, { meanThickness = 0, normal = null, sheetRms: made = null } = {}) {
  if (!points || points.length < MIN_INTERCEPTS) return null;
  const setN = normal || planeOf(points)?.normal;
  if (!setN || foldTest(points, setN).folded) return null;
  const tol = Math.max(meanThickness || 0, 2), two = fitTwo(points, tol);
  if (!two) return null;
  const holes = two.groups.map((g) => new Set(g.map((p) => p.holeId)).size);
  if (two.groups.some((g, i) => g.length < PLANE_MIN || holes[i] < PLANE_HOLES)) return null;
  const share = points.filter((p) => two.planes.some((pl) => dist(pl, p) <= tol)).length / points.length;
  const angle = planeAngle(two.planes[0].normal, two.planes[1].normal);
  const sheetRms = made ?? sheetMisfit(points, setN, meanThickness || 0);
  if (share < INLIER_SHARE || angle < MIN_ANGLE || sheetRms == null || !(two.rms < MISFIT_SHARE * sheetRms)) return null;
  return { planes: two.planes.map((pl, i) => ({ ...attitudeOf(pl.normal), intercepts: two.groups[i].length, holes: holes[i] })), angle, share, rms: two.rms, sheetRms };
}
