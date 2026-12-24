// TASKS.csv #5543 (Matt, 2026-12-23) — heights for Grade estimation measured from the ground or a modelled surface instead of sea level. One function gives a
// place's height, for the samples and the block columns alike: (x, y) => { z, why, dip }. z is null where the surface has no single height: why "none"
// (it does not reach there, or stands upright) or "many" (it folds over itself). Never the nearest or the highest sheet: that would be a guess. Pure.
import { surfaceSheets } from "./flattenOnSurface.js";

const SAME_M = 0.01; // sheets closer than this are one (a shared edge, a doubled triangle)
const NONE = { z: null, why: "none", dip: null }, MANY = { z: null, why: "many", dip: null };

export function heightsOfSurface(vertices, indices) {
  const sheets = surfaceSheets(vertices, indices), V = vertices;
  if (!sheets) return () => NONE;
  return (x, y) => {
    let lo = Infinity, hi = -Infinity, dip = 0;
    sheets(x, y, (z, a, b, c) => {
      if (z < lo) lo = z;
      if (z > hi) hi = z;
      const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
      dip = Math.max(dip, (Math.atan2(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz), Math.abs(ux * vy - uy * vx)) * 180) / Math.PI);
    });
    return hi < lo ? NONE : hi - lo > SAME_M ? MANY : { z: lo, why: null, dip };
  };
}

// ground: (x, y) => elevation, NaN where there is none (off the terrain, outside the collars' outline)
export const heightsOfGround = (ground) => (x, y) => { const z = ground(x, y); return Number.isFinite(z) ? { z, why: null, dip: null } : NONE; };

// samples -> { points: those with a height, each with it in `level`, none, many: how many were left out and why, holes: the Set of their holes }
export function placeOnHeights(samples, at) {
  const points = [], holes = new Set(), left = { none: 0, many: 0 };
  for (const p of samples || []) {
    const h = at(p.x, p.y);
    if (h.z == null) { left[h.why]++; holes.add(p.hole_id); } else points.push({ ...p, level: h.z });
  }
  return { points, ...left, holes };
}

// the block columns, at their centres (x fastest) -> { level: Float64Array (NaN: no height), none, many: the columns without one, steep: those over steepDeg }
export function columnHeights(bounds, { nx, ny, dx, dy }, at, steepDeg = 60) {
  const level = new Float64Array(nx * ny).fill(NaN), n = { none: 0, many: 0, steep: 0 };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const h = at(bounds.xmin + (i + 0.5) * dx, bounds.ymin + (j + 0.5) * dy);
    if (h.z == null) n[h.why]++; else { level[i + nx * j] = h.z; if (h.dip > steepDeg) n.steep++; }
  }
  return { level, ...n };
}
