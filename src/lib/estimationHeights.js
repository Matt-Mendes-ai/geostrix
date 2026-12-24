// TASKS.csv #5543 (Matt, 2026-12-23) — heights for Grade estimation measured from the ground or a modelled surface instead of sea level. One function gives a
// place's height, for the samples and the block columns alike: (x, y) => { z, why, dip }. z is null where the surface has no single height: why "none"
// (it does not reach there, or stands upright) or "many" (it folds over itself). Never the nearest or the highest sheet: that would be a guess. Pure.
import { surfaceSheets } from "./flattenOnSurface.js";
import { gridShape, segmentReach, compositesToSegments, worldReach, verticalReach } from "./blockReach.js";
import { hullOf, hullDistance } from "./thicknessCap.js";
import { surfaceClosure } from "./solidChoices.js";

export const STEEP_DEG = 45; // docs/ideas/estimation-heights-proof.md: a 45 degree sheet already failed one of its two hole patterns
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
export function columnHeights(bounds, { nx, ny, dx, dy }, at, steepDeg = STEEP_DEG) {
  const level = new Float64Array(nx * ny).fill(NaN), n = { none: 0, many: 0, steep: 0 };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const h = at(bounds.xmin + (i + 0.5) * dx, bounds.ymin + (j + 0.5) * dy);
    if (h.z == null) n[h.why]++; else { level[i + nx * j] = h.z; if (h.dip > steepDeg) n.steep++; }
  }
  return { level, ...n };
}

// the ground from the collars, inside their outline only (it is an interpolation: past the outermost holes it would be an extrapolated height)
export function groundInOutline(ground, collars) {
  const H = hullOf((collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y)).map((c) => [c.x, c.y]));
  return H.length < 3 ? () => NaN : (x, y) => (hullDistance(H, x, y) > 0 ? NaN : ground(x, y));
}

// Why a run may not go on: "samples" (over half of them have no height) or "steep" (over half the block columns with a height are over STEEP_DEG); null: it may
export function heightsRefusal(placed, columns) {
  const out = placed.none + placed.many, withOne = columns.level.length - columns.none - columns.many;
  return out * 2 > out + placed.points.length ? "samples" : columns.steep * 2 > withOne ? "steep" : null;
}

// what missing heights cost: of the blocks a sample would reach with the same search at sea level, those in the columns that have none (within 1 %: a hole's
// samples are taken as lines). samples: every one, with a height or not; keep({ x, y, z }): the run's own limits (a solid, an area, the ground);
// pause: awaited every 20,000 blocks -> { lost, reached } (reached: the lost ones too; not counted when none is lost)
export async function blocksWithoutHeight(samples, { bounds, cellSize, searchRadius, trend, level }, keep = () => true, pause = null) {
  const g = gridShape(bounds, cellSize), nxy = g.nx * g.ny, bare = [], rest = [];
  for (let c = 0; c < nxy; c++) (Number.isFinite(level[c]) ? rest : bare).push(c);
  if (!bare.length) return { lost: 0, reached: 0 };
  const { mask } = segmentReach(compositesToSegments(samples, 0), bounds, cellSize, worldReach(searchRadius, trend), { rz: verticalReach(searchRadius, trend) });
  let seen = 0;
  const count = async (cols) => {
    let n = 0;
    for (const c of cols) {
      const x = bounds.xmin + ((c % g.nx) + 0.5) * g.dx, y = bounds.ymin + (Math.floor(c / g.nx) + 0.5) * g.dy;
      for (let k = 0; k < g.nz; k++) {
        if (mask && !mask[c + nxy * k]) continue;
        if (pause && ++seen % 20000 === 0) await pause();
        if (keep({ x, y, z: bounds.zmin + (k + 0.5) * g.dz })) n++;
      }
    }
    return n;
  };
  const lost = await count(bare);
  return { lost, reached: lost ? lost + (await count(rest)) : 0 };
}

// the surfaces heights can be measured from: a closed solid has two heights everywhere
export const heightSurfaces = (surfaces) => (surfaces || []).filter((s) => s?.vertices?.length >= 9 && s.indices?.length >= 3 && surfaceClosure(s) === "open");
