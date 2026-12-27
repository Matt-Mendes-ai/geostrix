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

// the saved structure as Best intercepts reads it: none unless it was on with both numbers typed, the dip from 0 to 90
function savedPlane(project) {
  const { on, dipDir = "", dip = "" } = savedTrueWidth(project), d = Number(dip), towards = ((Number(dipDir) % 360) + 360) % 360;
  return on === true && String(dipDir).trim() && String(dip).trim() && Number.isFinite(towards) && d >= 0 && d <= 90 ? { dipDir: towards, dip: d } : null;
}

// the section Report's rule before Best intercepts was opened: the saved cut-offs, and since #5848 the saved structure (the Report writes the
// plane its true widths come from)
export function savedRule(project, assayElements = []) {
  const cutoffs = savedCutoffs(project, Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit]))), trueWidth = savedPlane(project);
  const rule = { ...(Object.keys(cutoffs).length ? { cutoffs } : {}), ...(trueWidth ? { trueWidth } : {}) };
  return Object.keys(rule).length ? rule : undefined;
}
