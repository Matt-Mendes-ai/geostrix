// TASKS.csv #1968 — the stope solids in a project, grouped by the run that made them, so they can be managed together (Stope
// outlines pane: show / hide all, remove all, a run, a level) and shown as one row per run in 3D Modelling's surface list. Matt
// (Treaty Creek): "we need a way to delete all stopes at once. Also, I want it to live in the stopes section not at the 3d
// modelling". Found by type "stope" in the generated surfaces, not by what the pane remembers, so it works after a reopen.
// A run made since this change carries params.runId; earlier ones group by what made them (model, cut-off, width, skin, density).

// TASKS.csv #5035 — the block model a run was made from, by its id (names repeat and change); null when it is gone
export const runModel = (models, res) => (res ? (models || []).find((m) => (m.id ?? m.name) === res.inputs?.modelId) || null : null);

export const isStopeString = (s) => typeof s?.id === "string" && s.id.startsWith("string_stope_"); // the outline strings the pane sends
export function stopeRunKey(s) {
  const p = s?.params || {};
  return p.runId || ["earlier", p.blockModel ?? "", p.cutoff ?? "", p.minWidthM ?? "", p.skinM ?? "", p.density ?? ""].join("|");
}
// a level is its floor to the millimetre (#4894: 0 and 0.4 m were one choice, and removing it took both)
const levelOf = (rl) => Math.round(rl * 1000) / 1000;
// -> [{ key, model, cutoff, unit, ids, count, levels [rl...], tonnes, visible (count shown), when (ISO) }] newest first
export function stopeRuns(surfaces) {
  const runs = new Map();
  for (const s of surfaces || []) {
    if (s?.type !== "stope") continue;
    const k = stopeRunKey(s), p = s.params || {};
    let r = runs.get(k);
    if (!r) { r = { key: k, model: p.blockModel || "", cutoff: p.cutoff, unit: p.gradeUnit || "", element: p.element || null, density: Number.isFinite(p.density) ? p.density : null, densityFrom: p.densityFrom || null /* #5762 */, metalU: 0, hasMetal: false, ids: [], levels: new Set(), tonnes: 0, visible: 0, when: p.generatedAt || "" }; runs.set(k, r); }
    r.ids.push(s.id);
    if (Number.isFinite(p.levelRL)) r.levels.add(levelOf(p.levelRL));
    r.tonnes += Number(p.tonnes) || 0;
    if (Number.isFinite(p.metalU)) { r.metalU += p.metalU; r.hasMetal = true; } // TASKS.csv #3795 — a saved run keeps its metal, so the line after a reopen can say it
    if (s.visible !== false) r.visible++;
    if (p.generatedAt && (!r.when || p.generatedAt < r.when)) r.when = p.generatedAt;
  }
  return [...runs.values()].map((r) => ({ ...r, levels: [...r.levels].sort((a, b) => a - b), count: r.ids.length })).sort((a, b) => (a.when < b.when ? 1 : a.when > b.when ? -1 : 0));
}
// the ids of one run's stopes on one level
export function stopeIdsOnLevel(surfaces, key, rl) {
  return (surfaces || []).filter((s) => s?.type === "stope" && stopeRunKey(s) === key && levelOf(s.params?.levelRL) === levelOf(rl)).map((s) => s.id);
}
// the outline strings of a run (tagged since this change), or every stope outline string (run null)
export function stopeStringIds(strings, runKey = null) {
  return (strings || []).filter((s) => isStopeString(s) && (runKey == null || s.stopeRun === runKey)).map((s) => s.id);
}
