// TASKS.csv #5213 (usability phase 2, Matt 2026-12-20) — task entry points. Ten goals (#5217 B5 added geophysics and drill planning), one list: each row says what the project holds and its one
// button does a real thing the app already does, through the routes it already has (menu actions and module actions, as First steps' buttons do), so the
// Basic / All tools mode is never touched. A need the project lacks turns the button into the recovery (Add data, the assay import, the coordinate
// system). The goal chosen is the objective, kept across module changes in memory only (not in the project file) and dropped by a project switch.
// Pure: StartDialogsTasks.jsx (a lazy chunk, loaded on first use) draws it.
import { t as tr } from "./i18n.js";
import { requestModuleAction } from "./menuRequests.js";
import { lengthOf, isTable, colOf } from "./rowTable.js"; // a layer is an array or a columnar Table (#3424)
import { surveyKey } from "./geophysSurveys.js";

export const TASKS = [
  { id: "import", label: "Import drilling" }, { id: "view", label: "View holes" }, { id: "sections", label: "Make sections" }, { id: "model", label: "Build a model" },
  { id: "geochem", label: "Analyse geochemistry" }, { id: "grade", label: "Estimate grade" }, { id: "geophys", label: "Work with geophysics" }, { id: "plan", label: "Plan drilling" }, { id: "maps", label: "Make maps" }, { id: "export", label: "Export" },
];

// the four exports the File menu already has (App.jsx handles each action)
export const exportChoices = () => [["PDF", "export-pdf"], ["OMF", "export-omf"], ["KMZ", "export-kmz"], ["geoh5", "export-geoh5"]].map(([label, act]) => ({ label, act }));

const n = (a) => Number(a?.length) || 0;
export const noAssays = () => tr("No assays"), noHoles = () => tr("No holes"); // the words the Tasks list and Find a tool share
export const ADD = [["module", "open-start-dialog"]], ASSAYS = [["menu", "import-assays"]];

// TASKS.csv #5217 (B5) — what the project holds of geophysics, shared by the Tasks row and the Next checks (lib/startChecklistNext.js)
const keysOf = new WeakMap(); // the point layer -> its survey names: one pass per table, kept while the table is the same
function surveyNames(pts) {
  if (!pts || typeof pts !== "object") return [];
  let v = keysOf.get(pts);
  if (v) return v;
  const seen = new Set();
  if (isTable(pts)) { const c = colOf(pts, "_src"); if (c?.codes) for (const i of new Set(c.codes)) seen.add(surveyKey({ _src: c.dict[i] })); else if (pts.length) seen.add(surveyKey({})); } // no row is built
  else { let prev; for (let i = 0; i < pts.length; i++) { const k = surveyKey(pts[i]); if (k !== prev) { prev = k; seen.add(k); } } } // points come file by file
  keysOf.set(pts, (v = [...seen]));
  return v;
}
export const surveysOf = (s) => surveyNames(s.layers?.geophys_pts).filter((k) => !s.geophysSurveys?.[k]?.positionsOnly); // station positions are not readings (#3511)
// a grid of geophysics: made from a survey, told its method, or an imported value grid (no provenance); never a geochemistry or terrain one
export const geophysGrids = (s) => (s.rasters || []).filter((r) => r?.surveyMethod || r?.provenance?.survey || (r?.grid && !r.provenance && !r.geochem && !r.terrainDerivative));

// s: the store (collars, survey, layers, assays, assayElements, project) -> [{ id, label, status, ok, btn, act }]; act: steps for runSteps
export function taskRows(s = {}) {
  const holes = n(s.collars), logs = lengthOf(s.layers?.litho), els = n(s.assayElements);
  const crsUnset = s.project?.crsSet === false && !s.project?.localGrid;
  const hs = holes ? tr(holes === 1 ? "{n} hole" : "{n} holes", { n: holes.toLocaleString() }) : tr("None yet");
  const asy = els ? tr("{n} elements", { n: els }) : noAssays();
  const sv = surveysOf(s).length, gr = geophysGrids(s).length, planned = n(s.plannedHoles);
  const gph = sv ? tr(sv === 1 ? "{n} survey" : "{n} surveys", { n: sv }) : gr ? tr(gr === 1 ? "{n} grid" : "{n} grids", { n: gr }) : tr("No survey");
  const row = (id, ok, status, go, fix, btn = "Open") => ({ id, label: TASKS.find((t) => t.id === id).label, ok, status, btn: ok ? btn : "Add", act: ok ? go : fix });
  return [
    row("import", true, hs, ADD, ADD, "Add"),
    row("view", holes > 0, hs, [["menu", "module-viewer"]], ADD),
    row("sections", holes > 0, hs, [["menu", "section-guide"]], ADD, "Draw"),
    row("model", holes > 0, // the Model guide itself says what a model lacks (it also builds from assays alone); the status only mentions the logs
    holes > 0 && !logs ? tr("No logs") : hs, [["menu", "module-viewer"], ["module", "guided-open", { tool: "start" }]], ADD),
    row("geochem", els > 0, asy, [["menu", "module-geochem"]], ASSAYS),
    row("grade", els > 0, asy, [["menu", "module-modelling"], ["module", "open-pane", { pane: "gradeEst" }]], ASSAYS),
    row("geophys", sv > 0 || gr > 0, gph, [["menu", "module-geophysics"]], [["menu", "module-geophysics"]]),
    row("plan", holes > 0 || planned > 0, planned ? tr("{n} planned", { n: planned.toLocaleString() }) : hs, [["menu", "module-targeting"]], ADD),
    row("maps", !crsUnset, crsUnset ? tr("No CRS") : s.project?.epsg ? `EPSG:${s.project.epsg}` : "", [["menu", "module-maps"]], [["menu", "set-epsg"]]),
    row("export", holes > 0, hs, [], ADD),
  ];
}

// the same window event First steps' buttons use: exactly what the menu item does, with a user gesture
const menu = (action) => { try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: action })); } catch { /* no window */ } };
// a module action after a tab switch waits for the switch to settle (the 3D view resets its open pane when its mode changes, so an action sent in the same
// tick is wiped); the request is remembered for seconds, so a short wait is safe
export const SETTLE_MS = 150;
export function runSteps(steps) {
  let after = false;
  for (const [kind, a, p] of steps) {
    if (kind === "menu") { menu(a); after = true; } else if (after) setTimeout(() => requestModuleAction(a, p ?? null), SETTLE_MS); else requestModuleAction(a, p ?? null);
  }
}
export const runExport = (act) => menu(act);
// a suggestion's route: runSteps' list, or a control inside a tool's pane ({ tool: [tab, tool, label] }, #5217) by Find's own route, loaded on the click
export const runAct = (act, store) => (act.tool ? import("./startChecklistFind.js").then((m) => m.runCommand(m.toolCommand(act.tool), store)) : runSteps(act));

// ---- the objective: the task being worked on, across module changes ----
let current = null; const subs = new Set();
export const objective = () => current;
export function setObjective(id) { const v = TASKS.some((t) => t.id === id) ? id : null; if (v === current) return; current = v; subs.forEach((f) => f(current)); }
export const clearObjective = () => setObjective(null);
export function onObjective(f) { subs.add(f); return () => subs.delete(f); }
export const objectiveRow = (id, s) => taskRows(s).find((r) => r.id === id) || null;
