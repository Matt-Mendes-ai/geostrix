// TASKS.csv #5826 — Best intercepts' structure (true width) and the cut-offs the user set are kept with the project, as project.intercepts =
// { trueWidth: { on, dipDir, dip } (the two as typed), cutoffs: { [element]: { v, unit } } }. A suggested cut-off (the P90) is never written, so a
// project the user did not set anything in is unchanged. An older GeoStrix keeps the key with the rest of `project`. Pure.
const unitOf = (u) => u || "ppm";

export const savedTrueWidth = (project) => project?.intercepts?.trueWidth || {};

// { [element]: cut-off } for the elements whose unit is still the one the number was typed in
export function savedCutoffs(project, units = {}) {
  return Object.fromEntries(Object.entries(project?.intercepts?.cutoffs || {})
    .filter(([sym, c]) => Number.isFinite(c?.v) && unitOf(c.unit) === unitOf(units[sym])).map(([sym, c]) => [sym, c.v]));
}

// the project with the change in it; the SAME object when nothing changed (the project is not marked unsaved)
export function withIntercepts(project, { trueWidth, sym, unit, cutoff }) {
  const kept = project?.intercepts || {}, next = { ...kept };
  if (trueWidth) next.trueWidth = { ...kept.trueWidth, ...trueWidth };
  if (sym && Number.isFinite(cutoff)) next.cutoffs = { ...kept.cutoffs, [sym]: { v: cutoff, unit: unitOf(unit) } };
  return JSON.stringify(next) === JSON.stringify(kept) ? project : { ...project, intercepts: next };
}

// the section Report's rule before Best intercepts was opened: the saved cut-offs only. Not the structure: the Report writes true widths without
// saying the dip they were taken from, so those start once Best intercepts, which shows it, was opened.
export function savedRule(project, assayElements = []) {
  const cutoffs = savedCutoffs(project, Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])));
  return Object.keys(cutoffs).length ? { cutoffs } : undefined;
}
