// TASKS.csv #5290 — the Grade estimation dialog's Search-step preview: one plan level estimated with the search being set (the estimation
// worker's dense grid), so blank patches (min holes, min samples, a short radius) and smearing (a long one) show before a run. Pure helpers.
import { trendBasis, trendSearchScales } from "./trend.js";

export const PREVIEW_MAX_NODES = 20000; // one level: about 60 ms of IDW (135 ms kriging) on the WA lode gold sample at 10 m (Review data\Live previews 5290)

// The level shown: the cell-thick slab of the grid with the most samples (where the drilling says most), and a plan cell no finer than the
// run's, coarsened so the level has at most maxNodes nodes. -> { bounds (the slab), cell: { dx, dy, dz }, nx, ny, n (samples in it) } | null
export function previewLevel(points, bounds, cell3, maxNodes = PREVIEW_MAX_NODES) {
  if (!points?.length || !bounds || !(cell3?.dz > 0)) return null;
  const nz = Math.max(1, Math.round((bounds.zmax - bounds.zmin) / cell3.dz)), counts = new Uint32Array(nz);
  for (const p of points) { const k = Math.floor((p.z - bounds.zmin) / cell3.dz); if (k >= 0 && k < nz) counts[k]++; }
  let best = -1, n = 0;
  for (let k = 0; k < nz; k++) if (counts[k] > n) { n = counts[k]; best = k; }
  if (best < 0) return null;
  const w = bounds.xmax - bounds.xmin, h = bounds.ymax - bounds.ymin;
  const c = Math.max(cell3.dx, cell3.dy, Math.sqrt((w * h) / maxNodes));
  const nx = Math.max(1, Math.round(w / c)), ny = Math.max(1, Math.round(h / c));
  const zmin = bounds.zmin + best * cell3.dz;
  return { bounds: { xmin: bounds.xmin, xmax: bounds.xmin + nx * c, ymin: bounds.ymin, ymax: bounds.ymin + ny * c, zmin, zmax: zmin + cell3.dz }, cell: { dx: c, dy: c, dz: cell3.dz }, nx, ny, n };
}

// The search's horizontal section through its centre: a circle of the radius, or under a trend the ellipsoid's section (major semi-axis =
// the radius, the others shorter by the trend's ratios, as the estimator searches). -> [{ x, y }] (closed), or null with no radius
export function searchOutline(centre, radius, trend = null, steps = 72) {
  if (!(radius > 0) || !Number.isFinite(radius) || !centre) return null;
  const b = trend ? trendBasis(trend) : null, s = trend ? trendSearchScales(trend) : null;
  const out = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps, ux = Math.cos(a), uy = Math.sin(a);
    // the search distance of the unit direction (ux, uy, 0): sqrt(sum((u . axis_i) * scale_i)^2); the outline is where it equals the radius
    const d = b ? Math.hypot((ux * b.major.x + uy * b.major.y) * s.major, (ux * b.semiMajor.x + uy * b.semiMajor.y) * s.semiMajor, (ux * b.minor.x + uy * b.minor.y) * s.minor) : 1;
    const r = radius / Math.max(d, 1e-9);
    out.push({ x: centre.x + ux * r, y: centre.y + uy * r });
  }
  return out;
}

// The colour stretch of the level's estimates: the 2nd to 98th percentile, logarithmic when the values are positive and span over 20 times
// (gold), linear otherwise. -> { lo, hi, log } | null
export function gradeStretch(values, { log = null } = {}) {
  const v = [];
  for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) v.push(values[i]);
  if (!v.length) return null;
  v.sort((a, b) => a - b);
  const q = (f) => v[Math.min(v.length - 1, Math.max(0, Math.round(f * (v.length - 1))))];
  const lo = q(0.02), hi = q(0.98);
  const useLog = log ?? (lo > 0 && hi / lo > 20);
  return { lo, hi: hi > lo ? hi : lo + 1e-9, log: !!useLog && lo > 0 };
}

// The centre of the samples in the level (where the outline is drawn)
export function levelCentre(points, slab) {
  let x = 0, y = 0, n = 0;
  for (const p of points) if (p.z >= slab.zmin && p.z < slab.zmax) { x += p.x; y += p.y; n++; }
  return n ? { x: x / n, y: y / n } : null;
}
