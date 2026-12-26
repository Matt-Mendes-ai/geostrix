// Moved out of localGrid.js, which re-exports it: the check of a stored mine-grid tie, all the project store needs at the start.
// TASKS.csv #4633 — the smallest scale a tie may have (CRS metres per local unit): below it the similarity has no usable inverse. Real
// grids are near 1 (metres) or 0.3048 (feet); 1e-9 only refuses a collapse.
export const MIN_TIE_SCALE = 1e-9;
// TASKS.csv #4633 (audit GS-13) — a tie can be used only when it has an inverse: finite terms and a scale above MIN_TIE_SCALE. A tie fitted
// from control points that coincide in the CRS had scale 0 (every local point on one place) and was saved, read back and used on import.
export const tieInvertible = (t) => !!t && Number(t.epsg) > 0 && [t.a, t.b, t.tx, t.ty].every(Number.isFinite) && Math.hypot(t.a, t.b) > MIN_TIE_SCALE;
// TASKS.csv #4633 — a stored tie that cannot be used (saved before the check, or edited): said on opening and in the panel, which keeps its
// control points for the user to fix; null when there is none or it is fine
export function singularTieOf(project) {
  const t = project?.crsSet === false ? project?.localGrid?.tie : null;
  return t && !tieInvertible(t) ? t : null;
}
