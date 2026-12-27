// TASKS.csv #5852 (Matt, two shells built far from any assay) — the reach limit of #3655 needs a plane: an area whose plane is the drilling's own
// (#3782), or with too few composites at the cut-off, kept the pane's 200 m sphere with nothing to stop the shell, and neither did a structural
// trend or the live preview. Matt's yes, 2026-12-26, to four rules:
//  - with no plane, the shell stays within one hole spacing of the composites at the cut-off, never under REACH_MIN_CELLS cells;
//  - a body with no such composite in it is removed (shellBodies.js dropEmptyBodies);
//  - the default cell is no coarser than the hole spacing;
//  - the live preview follows the same rules (shellCutPreview.js).
// Matt's yes to a fifth, the same day: with no other hole inside the search (one hole, or holes farther apart) no spacing says how far the grade
// goes, and the shell ran on to the search radius (13 Mm³ round one 25 m intercept). It stays within the holes' usual run at the cut-off instead.
// And to a sixth ("Build both"): the limit jumped where the holes stopped finding each other (two made-up holes with 25 m at the cut-off, search 200 m:
// 34 Mm³ at 199 m apart, 0.2 at 201 m). From half the search radius to the whole of it, it falls evenly to that run.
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

// what the limit is measured by (limM, metres), and why. points: the placed composites, real metres, with hole_id, from, to; spacingM: sampleSpacing's
// median (none: 0); searchM: the pane's radius (0: no search limit). share: how far the spacing is from half the search (0) to the whole of it (1).
//  - share 0: the hole spacing;
//  - to 1: from half the search down evenly to the usual run at the cut-off (endM), or level where the run is the longer: the limit never rises with distance;
//  - 1 (or no other hole found): that run, and no spacing given.
// A spacing never carries a shell past RUN_REACH_MAX_M, so a search over twice that counts as that. warped: { points, searchM, shortest } with a trend or a
// flat search: the composites and the radius in the frame the search is round in, so "half the search" is the ellipsoid's own half in the holes' direction;
// shortest: its shortest semi-axis as a share of the radius (1: not told apart). -> { spacingM? , runM?, endM?, share, limM }
export function reachMeasure(points, cutoff, { spacingM = 0, searchM = 0, warped = null } = {}) {
  const half = searchM > 0 ? Math.min(searchM / 2, RUN_REACH_MAX_M) : RUN_REACH_MAX_M;
  const s = spacingM > 0 ? spacingM : 2 * half > RUN_REACH_MAX_M ? sampleSpacing(points, { maxM: 2 * half })?.medianM || 0 : 0; // measured to RUN_REACH_MAX_M only: a wider search looks on
  const k = warped && searchM > 0 ? warped.searchM / searchM : 0, sw = k ? sampleSpacing(warped.points, { maxM: 2 * half * k })?.medianM || 0 : s;
  const q = s > 0 && sw > 0 ? sw / (2 * half * (k || 1)) : Infinity; // the spacing as a share of the search
  if (q <= 0.5) return { spacingM: s, share: 0, limM: s };
  const runM = usualRunM(points, cutoff), from = Number.isFinite(q) ? s / (2 * q) : half;
  const endM = Math.min(runM, from, half * (warped?.shortest || 1)), share = Math.min(1, 2 * q - 1);
  return { ...(share < 1 ? { spacingM: s } : {}), runM, endM, share, limM: runM > 0 ? from + (endM - from) * share : 0 };
}
const NO_GRID = { origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 1, dy: 1, dz: 1 }, nx: 0, ny: 0, nz: 0 }; // the runs at the cut-off need no field

// the limit in metres (0: no length known, no limit); cellM: the longest side of a real cell
export const shellReachM = (lengthM, cellM) => (lengthM > 0 ? Math.max(lengthM, REACH_MIN_CELLS * cellM) : 0);

// an area with a plane has its own reach (shellPlane.js: three semi-axes), and it shrinks by the same share to a sphere no wider than that run nor than the
// plane's thinnest reach (never under 1.5 cells). by: reachMeasure's -> its three semi-axes, metres
export function planeReachM(plane, by, cellM) {
  if (!by.share || !(by.runM > 0)) return plane.reachM;
  const r = Math.min(shellReachM(by.endM, cellM), Math.max(plane.reachM[2], REACH_MIN_CELLS * cellM));
  return plane.reachM.map((a) => +(a + (r - a) * by.share).toFixed(1));
}
// that reach round `points`, for reachCutField
export const planeReach = (points, plane, [a, b, c]) => ({ points, basis: plane.basis, limM: a, scales: { major: 1, semiMajor: a / b, minor: a / c } });

// what reachCutField (shellPlane.js) takes for that limit round `points` (the grid's frame). warp: { basis, scales } of a structural trend's grid,
// so the limit is the same number of real metres in every direction there too. -> { points, basis, scales, limM } | null
export function sphereReach(points, limM, warp = null) {
  if (!(limM > 0)) return null;
  const s = warp?.scales;
  return { points, basis: warp?.basis || EAST_NORTH_UP, limM: s ? limM * s.major : limM, scales: s ? { major: 1, semiMajor: s.major / s.semiMajor, minor: s.major / s.minor } : { major: 1, semiMajor: 1, minor: 1 } };
}
