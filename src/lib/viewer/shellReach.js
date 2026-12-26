// TASKS.csv #5852 (Matt, two shells built far from any assay) — the reach limit of #3655 needs a plane: an area whose plane is the drilling's own
// (#3782), or with too few composites at the cut-off, kept the pane's 200 m sphere with nothing to stop the shell, and neither did a structural
// trend or the live preview. Matt's yes, 2026-12-26, to four rules:
//  - with no plane, the shell stays within one hole spacing of the composites at the cut-off, never under REACH_MIN_CELLS cells;
//  - a body with no such composite in it is removed (shellBodies.js dropEmptyBodies);
//  - the default cell is no coarser than the hole spacing;
//  - the live preview follows the same rules (shellCutPreview.js).
// Pure; no three.js.
export const REACH_MIN_CELLS = 1.5; // a composite's own node and its neighbours stay
const EAST_NORTH_UP = { major: { x: 0, y: 1, z: 0 }, semiMajor: { x: 1, y: 0, z: 0 }, minor: { x: 0, y: 0, z: 1 } };

// a cell size on the steps people use, rounded down: 5 m from 20 m up, 1 m from 5 m up, else 0.5 m (#3922)
export const cellStep = (v) => (v >= 20 ? Math.floor(v / 5) * 5 : v >= 5 ? Math.floor(v) : Math.max(0.5, Math.floor(v * 2) / 2));

// the untouched default cell against the hole spacing (m; none known: the default)
export const defaultCellFor = (cellM, spacingM) => (spacingM > 0 && spacingM < cellM ? cellStep(spacingM) : cellM);

// the limit in metres (0: no spacing known, no limit); cellM: the longest side of a real cell
export const shellReachM = (spacingM, cellM) => (spacingM > 0 ? Math.max(spacingM, REACH_MIN_CELLS * cellM) : 0);

// what reachCutField (shellPlane.js) takes for that limit round `points` (the grid's frame). warp: { basis, scales } of a structural trend's grid,
// so the limit is the same number of real metres in every direction there too. -> { points, basis, scales, limM } | null
export function sphereReach(points, limM, warp = null) {
  if (!(limM > 0)) return null;
  const s = warp?.scales;
  return { points, basis: warp?.basis || EAST_NORTH_UP, limM: s ? limM * s.major : limM, scales: s ? { major: 1, semiMajor: s.major / s.semiMajor, minor: s.major / s.minor } : { major: 1, semiMajor: 1, minor: 1 } };
}
