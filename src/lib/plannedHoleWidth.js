// TASKS.csv #4165 — Matt: "we need an option on targeting that will let the user adjust the thickness of the drawn planned drill holes". The planned holes'
// drawn width in screen pixels, kept with the project (project.plannedHoleWidth; an older project has none). 1, the default, is today's look: a 1 px dashed line
// in 3D, the section's and level plan's own strokes. The range is the section window's Hole width (#1131), 1-20. Pure.
export const PLANNED_WIDTH_MIN = 1, PLANNED_WIDTH_MAX = 20, PLANNED_WIDTH_DEFAULT = 1;

// a typed value -> a whole number of pixels in range (blank / not a number: the default)
export function clampPlannedWidth(v) {
  const n = Math.round(Number(v));
  if (v === "" || v == null || !Number.isFinite(n)) return PLANNED_WIDTH_DEFAULT;
  return Math.max(PLANNED_WIDTH_MIN, Math.min(PLANNED_WIDTH_MAX, n));
}
// the project's width (the default when unset or out of range)
export function plannedWidthOf(project) {
  const v = project?.plannedHoleWidth;
  return v == null ? PLANNED_WIDTH_DEFAULT : clampPlannedWidth(v);
}
// a 2D view's planned-hole stroke: its own stroke (today's look), or the chosen width when that is wider; and its dashes scaled with it
export const plannedStroke = (base, width) => Math.max(base, Number(width) || 0);
export const plannedDash = (dash, base, width) => { const k = plannedStroke(base, width) / base; return dash.map((d) => +(d * k).toFixed(2)).join(" "); };
