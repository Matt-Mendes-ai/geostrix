// Where a surface sample (rock chip, soil, stream) or an outcrop measurement without its own elevation is drawn.
// Moved out of ViewerModule.jsx (TASKS.csv #2485) so the 3D View and the Surface Geology tab share one placement and
// one set of notices. Pure: no React, no three.js.
//
// TASKS.csv #606 — a surface sample with no elevation (z null: blank, or an all-zero Z column at import) sits on the
// terrain where the DEM covers it. TASKS.csv #1818 — with NO terrain it is drawn flat at a plan elevation (the median
// collar z, else the samples' own). TASKS.csv #1806 — outside the terrain's footprint it is drawn flat as with no
// terrain; over a DEM's fill (a void with no data) it stays unplaced (#927). TASKS.csv #2406 — a terrain triangulated
// from points (the collars) has no data over its voids, not a DEM hole: those samples are drawn flat too, and since
// #2571 they are marked as lying over a gap of that terrain (zTinGap), not outside it.

import { pathsInDegrees } from "../desurvey.js"; // TASKS.csv #5623
import { median, arrMax } from "../arrayStats.js";
import { collarGround } from "../collarGround.js"; // TASKS.csv #3368

// TASKS.csv #3368 (#3195, Galore Creek) — with no terrain the three things a mapper puts on the map lay on three grounds: unit polygons and
// readings flat at the median collar (867 m, over 29 km and 1,140 m of relief), interpretation lines on the surface through the collars
// (#2768), so a fault traced along a polygon's edge was drawn 168 m below it. One rule now: the surface through the collar elevations
// (collarGround) for everything drawn on the ground; flat at flatZ only on a project drilled from underground (its collars are mine levels)
// or with fewer than 3 collars. -> (x, y) => z, or null
export function noTerrainGround(collars, underground) { return !underground && (collars?.length || 0) >= 3 ? collarGround(collars) : null; }
// The ground the 3D View's outcrop symbols take with no terrain (the scene builder has no collars): set by useSurfacePlacement on each
// render, as the store registers the lithology note roles (layers.js setLithologyNoteRoles). null: flat at flatZ
let outcropGround = null;
export function setOutcropNoTerrainGround(fn) { outcropGround = typeof fn === "function" ? fn : null; }
export function outcropNoTerrainGround() { return outcropGround; }
// #3368 — which rule placed the samples drawn flat: "highest-collar" (underground), "collars" (the median), "samples" (their own median)
export function surfaceFlatRule(collars, underground, samples = null) {
  if ((collars?.length || 0) > 1 && underground) return "highest-collar";
  if ((collars || []).some((c) => Number.isFinite(c?.z))) return "collars";
  // TASKS.csv #3851 (5) - no collar and no sample with an elevation: the median of nothing is 0 m, and the card said 'the median elevation of the samples that have one'
  return samples && !samples.some((s) => Number.isFinite(s?.z)) ? "zero" : "samples";
}

// TASKS.csv #1114 — the one median (the mean of the two middle values for an even count); null when there is no z
const zMedian = (rows) => { const m = median(rows.map((r) => r.z)); return Number.isFinite(m) ? m : null; };

// The plan elevation a sample without a z is drawn flat at. #2264: collars drilled from underground put the median
// 200 m down; the highest collar is then the nearest the surface. `underground` is the caller's verdict on the collars.
export function surfaceFlatElevation(collars, samples, underground) {
  const top = collars.length > 1 && underground ? arrMax(collars.map((c) => c.z).filter(Number.isFinite)) : null;
  return (Number.isFinite(top) ? top : null) ?? zMedian(collars) ?? zMedian(samples) ?? 0;
}

const isTin = (terrain) => terrain?.source?.kind === "tin from points";

// The samples as drawn: own z kept, draped (zDraped), flat (zFlat, with zOutside off the terrain's box or zTinGap over a
// void of a TIN), or left out (over a DEM's fill). `groundAt(terrain, x, y)` is NaN where the terrain has no data.
// `srcOf` (a WeakMap) records each placed copy's source row. Returns the SAME array when every sample has its own z.
// collarAt (#3368): with no terrain, the surface through the collar elevations (noTerrainGround); a sample it reaches is zCollars, not zFlat
// TASKS.csv #4235 (Kendal review) — a sample with its own elevation more than BURIED_TOL_M under the terrain's ground (a GPS or an older DEM rarely matches the
// terrain in use: 134 of 199 rock chips were hidden at a 50 m scale) is drawn ON the ground (zBuried), its recorded elevation kept as zOwn: the notices count them.
// `underground` (collars drilled from underground): a surface sample is not assumed to lie on the terrain, so none is moved.
export const BURIED_TOL_M = 2;
export function placeSurfaceSamples(samples, terrain, flatZ, groundAt, srcOf, collarAt = null, underground = false) {
  const b = terrain?.bbox;
  const bury = !!b && !underground;
  if (!bury && samples.every((r) => Number.isFinite(r.z))) return samples;
  const tin = isTin(terrain);
  let moved = false;
  const out0 = samples.map((r) => {
    if (Number.isFinite(r.z)) {
      if (!bury) return r;
      const g = groundAt(terrain, r.x, r.y);
      if (!(Number.isFinite(g) && r.z < g - BURIED_TOL_M)) return r;
      moved = true;
      const o = { ...r, z: g, zBuried: true, zOwn: r.z };
      if (srcOf) srcOf.set(o, r);
      return o;
    }
    const z = b ? groundAt(terrain, r.x, r.y) : NaN;
    const inside = !!b && r.x >= b[0] && r.x <= b[2] && r.y >= b[1] && r.y <= b[3];
    let out = null;
    if (Number.isFinite(z)) out = { ...r, z, zDraped: true };
    else if (!b) { const c = collarAt ? collarAt(r.x, r.y) : NaN; out = Number.isFinite(c) ? { ...r, z: c, zCollars: true } : { ...r, z: flatZ, zFlat: true }; } // zCollars: #3368
    else if (!inside) out = { ...r, z: flatZ, zFlat: true, zOutside: true };
    else if (tin) out = { ...r, z: flatZ, zFlat: true, zTinGap: true };
    if (out && srcOf) srcOf.set(out, r);
    return out;
  });
  return !moved && samples.every((r) => Number.isFinite(r.z)) ? samples : out0.filter(Boolean);
}

// TASKS.csv #1618 — two placed lists put the same samples at the same heights (a draped copy is new each time), so a
// terrain edit that moves no sample (its colour, its opacity) hands back the same array and the scene is not rebuilt.
export function samePlacement(a, b) {
  return a.length === b.length && a.every((r, i) => {
    const s = b[i];
    if (r === s) return true;
    return (r.zDraped || r.zFlat || r.zCollars || r.zBuried) && (s.zDraped || s.zFlat || s.zCollars || s.zBuried) && !r.zBuried === !s.zBuried && r.zOwn === s.zOwn && r.zFlat === s.zFlat && !r.zCollars === !s.zCollars && !r.zOutside === !s.zOutside && !r.zTinGap === !s.zTinGap
      && r.z === s.z && r.x === s.x && r.y === s.y && r.sample_id === s.sample_id;
  });
}

// TASKS.csv #3392 (#3368) — with no terrain, samples placed on the collar surface that lie far from every collar sit on a guess (the surface through the
// collars is only drilled ground): how many lie more than FAR_FROM_COLLAR_M from the nearest collar, and the farthest. Samples are sampled evenly (at most
// 2,000) so a big file stays quick. -> { far, of, maxM } or null when none is placed on the collars
export const FAR_FROM_COLLAR_M = 500;
export function collarGapStats(placed, collars) {
  if (pathsInDegrees()) return null; // TASKS.csv #5623 — a gap in degrees is not metres
  const pts = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y));
  const on = (placed || []).filter((r) => r.zCollars);
  if (!pts.length || !on.length) return null;
  const step = Math.max(1, Math.ceil(on.length / 2000));
  let far = 0, maxM = 0;
  for (let i = 0; i < on.length; i += step) {
    let best = Infinity;
    for (const c of pts) { const d = Math.hypot(on[i].x - c.x, on[i].y - c.y); if (d < best) best = d; }
    if (best > FAR_FROM_COLLAR_M) far++; if (best > maxM) maxM = best;
  }
  return { far: far * step > on.length ? on.length : far * step, of: on.length, maxM };
}

// What the notices say: drawn flat with no terrain, flat outside the terrain, flat over a TIN's gap, not drawn.
export function surfacePlacementCounts(samples, placed) {
  let noTerrain = 0, outside = 0, tinGap = 0, collars = 0, buried = 0, buriedMaxM = 0;
  for (const r of placed) {
    if (r.zBuried) { buried++; buriedMaxM = Math.max(buriedMaxM, r.z - r.zOwn); continue; } // #4235
    if (r.zCollars) { collars++; continue; } // #3368
    if (!r.zFlat) continue;
    if (r.zOutside) outside++;
    else if (r.zTinGap) tinGap++;
    else noTerrain++;
  }
  return { noTerrain, outside, tinGap, collars, buried, buriedMaxM, unplaced: samples.length - placed.length };
}

// TASKS.csv #2485 (2) — outcrop measurements without an elevation: how many find the terrain's ground and how many lie
// outside it or over its gaps (syncSurfaceStructures then reads the terrain's edge or filled level there, not ground).
export function structureGroundCounts(rows, terrain, groundAt) {
  let ground = 0, off = 0;
  if (!terrain?.bbox) return { ground, off };
  for (const r of rows) {
    if (r.z != null) continue;
    if (Number.isFinite(groundAt(terrain, r.x, r.y))) ground++; else off++;
  }
  return { ground, off };
}
