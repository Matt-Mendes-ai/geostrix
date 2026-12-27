// TASKS.csv #5852 (Matt, two shells built far from any assay) — the reach limit of #3655 needs a plane: an area whose plane is the drilling's own
// (#3782), or with too few composites at the cut-off, kept the pane's 200 m sphere with nothing to stop the shell, and neither did a structural
// trend or the live preview. Matt's yes, 2026-12-26, to four rules:
//  - with no plane, the shell stays within one hole spacing of the composites at the cut-off, never under REACH_MIN_CELLS cells;
//  - a body with no such composite in it is removed (shellBodies.js dropEmptyBodies);
//  - the default cell is no coarser than the hole spacing;
//  - the live preview follows the same rules (shellCutPreview.js).
// Matt's yes to a fifth, the same day: with no other hole inside the search (one hole, or holes farther apart) no spacing says how far the grade
// goes, and the shell ran on to the search radius (13 Mm³ round one 25 m intercept). It stays within the holes' usual run at the cut-off instead.
// Pure; no three.js.
import { sampleSpacing } from "../sampleSpacing.js";
import { holeRuns } from "./shellBodies.js";
export const REACH_MIN_CELLS = 1.5; // a composite's own node and its neighbours stay
const EAST_NORTH_UP = { major: { x: 0, y: 1, z: 0 }, semiMajor: { x: 1, y: 0, z: 0 }, minor: { x: 0, y: 0, z: 1 } };

// a cell size on the steps people use, rounded down: 5 m from 20 m up, 1 m from 5 m up, else 0.5 m (#3922)
export const cellStep = (v) => (v >= 20 ? Math.floor(v / 5) * 5 : v >= 5 ? Math.floor(v) : Math.max(0.5, Math.floor(v * 2) / 2));

// the untouched default cell against the hole spacing (m; none known: the default)
export const defaultCellFor = (cellM, spacingM) => (spacingM > 0 && spacingM < cellM ? cellStep(spacingM) : cellM);

export const RUN_REACH_MAX_M = 250; // sampleSpacing's farthest neighbour: runs never carry a shell farther than a measured spacing can
// The usual run at the cut-off (m): the mean of the runs of consecutive composites at or above it, each weighted by its own length, so many 1 m runs
// do not hide a thick one and one thick run does not set the size alone (25 m with twenty of 1 m: 14.3 m). A composite below the cut-off, or a gap,
// ends a run; one composite alone gives its own length. The holes' own length: down the dip a run is longer than the zone is thick.
export function usualRunM(points, cutoff) {
  let s = 0, s2 = 0;
  for (const L of holeRuns(points, NO_GRID, null, 0, cutoff).atRuns) { s += L; s2 += L * L; }
  return s > 0 ? Math.min(RUN_REACH_MAX_M, s2 / s) : 0;
}

// what the limit is measured by: the hole spacing, or the usual run at the cut-off down a hole when no other hole is inside the search
// (searchM; 0: no search limit). points: the placed composites, real metres, with hole_id, from, to; spacingM: sampleSpacing's median (none: 0)
// -> { spacingM } | { runM }
export function reachMeasure(points, cutoff, { spacingM = 0, searchM = 0 } = {}) {
  if (spacingM > 0 && (!(searchM > 0) || spacingM <= searchM || sampleSpacing(points, { maxM: searchM }))) return { spacingM };
  return { runM: usualRunM(points, cutoff) };
}
const NO_GRID = { origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 1, dy: 1, dz: 1 }, nx: 0, ny: 0, nz: 0 }; // the runs at the cut-off need no field

// the limit in metres (0: no length known, no limit); cellM: the longest side of a real cell
export const shellReachM = (lengthM, cellM) => (lengthM > 0 ? Math.max(lengthM, REACH_MIN_CELLS * cellM) : 0);

// with no spacing, an area with a plane keeps no more than that length either: a sphere inside both (the plane's thinnest reach, never under 1.5 cells)
export const runReachM = (reachM, plane, cellM) => (plane?.reachM ? Math.min(reachM, Math.max(plane.reachM[2], REACH_MIN_CELLS * cellM)) : reachM);

// what reachCutField (shellPlane.js) takes for that limit round `points` (the grid's frame). warp: { basis, scales } of a structural trend's grid,
// so the limit is the same number of real metres in every direction there too. -> { points, basis, scales, limM } | null
export function sphereReach(points, limM, warp = null) {
  if (!(limM > 0)) return null;
  const s = warp?.scales;
  return { points, basis: warp?.basis || EAST_NORTH_UP, limM: s ? limM * s.major : limM, scales: s ? { major: 1, semiMajor: s.major / s.semiMajor, minor: s.major / s.minor } : { major: 1, semiMajor: 1, minor: 1 } };
}
