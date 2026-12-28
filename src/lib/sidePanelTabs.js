// TASKS.csv #5689 — 3D Modelling's side panel as three tabs (Tool, Model, Holes): the standard one (Matt, 2026-12-27). For one more version Find brings the old one back
// ("Old side panel", then "New side panel"): a personal setting, kept on this computer. The trial's own setting ("geostrix.sidePanelTrial") is no longer read. The tab open and each tab's scroll are kept per project while GeoStrix runs, never in the project file.
// Loaded with the 3D Modelling sidebar, on use: nothing here is in the startup bundle.
export const TABS = ["tool", "model", "holes"];
export const PANEL_ACTION = "side-panel"; // the module action Find sends (lib/startChecklistFind.js)
export const SURFACE_ROW_EVENT = "geostrix-surface-row"; // Properties on a surface clicked in 3D (viewer/MeshSelect.jsx): show its row

const KEY = "geostrix.oldSidePanel";
export function oldSidePanel() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } }
export function setOldSidePanel(old) { try { if (old) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* storage unavailable: the new one */ } }

// 9,999 as it is, 30,412 as 30k: the tab is narrow (the exact number is in its tooltip)
export const shortCount = (n) => (n < 10000 ? String(n) : `${Math.floor(n / 1000)}k`);
// the Holes tab: all of them, or "3/66" when some are unchecked (a model can use only the checked ones)
export function holesCount(collars, visibleHoles) {
  const ids = [...new Set(collars.map((c) => c.hole_id))], total = ids.length, shown = ids.reduce((n, id) => n + (visibleHoles[id] === false ? 0 : 1), 0); // #5800: one entered twice is one hole
  return { total, shown, some: shown < total, text: shown < total ? `${shortCount(shown)}/${shortCount(total)}` : shortCount(total) };
}
// ← → among the tabs, the other way round on a right-to-left page; null for any other key
export function tabByKey(tab, key, rtl = false) {
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  return step ? TABS[(TABS.indexOf(tab) + (rtl ? -step : step) + TABS.length) % TABS.length] : null;
}
// what is kept for one project: the tab, each tab's scroll and the surfaces already looked at (another one is "new" until Model is opened)
const kept = new Map();
export function keptFor(key, surfaceIds) {
  if (!kept.has(key)) kept.set(key, { tab: "model", scroll: {}, seen: new Set(surfaceIds) });
  return kept.get(key);
}
export const newIds = (ids, seen) => ids.filter((id) => !seen.has(id));
