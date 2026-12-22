// TASKS.csv #5216 (usability phase 5, slice 1; design note Review data\Usability phase 5 5216\design-note.md) — project-aware next-step suggestions. Local, deterministic checks of
// what the project holds name ONE useful next action, with its evidence, what the check assumes and what it cannot know. Pure: no React, no clock, no random, no network, no
// storage, no heavy library. A check is a function of the store's references only, memoized on them (as guideFacts is), so an import, an Undo and a project switch change the
// answer with no event wiring; dismissals live in nextStepsPrefs.js. A suggestion only POINTS at a Tasks row's route: it never changes the project. Loaded with the Tasks list
// (a lazy chunk), so it is not startup JavaScript.
// Counts and flags, with one exception: the model check reads the log's hole column once (distinct holes with a log; a columnar table is read as its codes, never row by row),
// memoized per table, about 7 ms on 300,000 rows; the survey and the assays are never read row by row (a test checks it on a 3,000-hole project). Data QC is never run here: its
// last result is read from qcLast.js, or the check says "Not checked yet" and opens the tool.
import { t as tr } from "./i18n.js";
import { taskRows, surveysOf, geophysGrids } from "./startChecklistTasks.js";
import { rasterMethodOf, methodGroup } from "./rasterMethod.js";
import { isTable, colOf } from "./rowTable.js";
import { qcSummaryFor, qcVersion } from "./qcLast.js";

export const GROUPS = ["prerequisite", "hygiene", "task", "housekeeping"];
// the fixed line for any check about a model or an estimate (none in this slice; a test pins the rule). The why() lines are English keys, not tr() calls here: the Why fold translates them where it draws them (as guideSteps' titles are), so they are text behind More
export const MODEL_LINE = () => "A model is a hypothesis. A resource estimate needs a qualified person and a reporting standard."; // English key: translated where drawn

const n = (a) => Number(a?.length) || 0;
const fin = (v) => v != null && v !== "" && Number.isFinite(Number(v));
const FIGURE = new Set(["image", "viewport", "drillplan", "table", "samplestable"]); // what a Layout page holds when it has a figure on it (the starter page has a title, north arrow, scale bar and credit)

// ---- the facts: one memoized read of the few things the checks need
const KEYS = ["collars", "survey", "sections", "layoutPages", "project", "rasters", "mapLayers", "boundaries", "surfaceSamples", "voxelModels", "layers", "assays", "assayElements", "geochemThresholds", "generatedSurfaces", "explicitSurfaces", "holeVisibility", "geophysSurveys", "plannedHoles"];
// TASKS.csv #5217 (B5) — surveys nothing is gridded from: points at depth, pseudo-depth readings and downhole logs
const NO_GRID = new Set(["magsus_downhole", "lidar", "euler_depth", "worms_height", "tiltdepth_depth", "mt_bostick", "em1d_cond", "tem1d_cond", "structfit_sens", "ip_app", "res_app"]);
const TARGET = /_undrilled$/; // the shells saved by Undrilled zones (ViewerModule's addUndrilledSolid ids); a value shell is often just a look at a block model
// a survey wants a grid until one was made from it, or one of its method is loaded (a published grid, as with Blake River)
const ungridded = (s) => surveysOf(s).filter((k) => {
  const m = s.geophysSurveys?.[k]?.method, g = m && methodGroup(m);
  if (NO_GRID.has(m) || k.endsWith(" (grid)")) return false; // " (grid)": points made from a grid (lib/raster.js gridToSurveyRows)
  return !(s.rasters || []).some((r) => r?.provenance?.survey === k || (g && methodGroup(rasterMethodOf(r, s.geophysSurveys)) === g));
}).length;
const logged = new WeakMap(); // a log table (or array) -> the holes that have a row in it: one pass per table, kept while the table is the same
function holesWithLogs(t) {
  if (!t || typeof t !== "object") return 0;
  let v = logged.get(t);
  if (v !== undefined) return v;
  const seen = new Set();
  if (isTable(t)) { const c = colOf(t, "hole_id"), a = c?.codes || c?.num; if (a) for (let i = 0; i < a.length; i++) { if (c.codes ? a[i] >= 0 : a[i] === a[i]) seen.add(a[i]); } } // codes (or finite numbers): no row is built
  else if (Array.isArray(t)) { let prev; for (let i = 0; i < t.length; i++) { const h = t[i]?.hole_id; if (h !== prev) { prev = h; if (h != null && h !== "") seen.add(h); } } } // logs run hole by hole: a Set add only when the hole changes
  logged.set(t, seen.size);
  return seen.size;
}
const hiddenCount = (collars, vis) => { let k = 0; if (vis) for (let i = 0; i < collars.length; i++) if (vis[collars[i]?.hole_id] === false) k++; return k; };
let memo = null;
export const clearNextFacts = () => { memo = null; }; // tests
export function nextFacts(s = {}) {
  if (memo && memo.qc === qcVersion() && KEYS.every((k) => memo.refs[k] === s[k])) return memo.facts;
  const collars = s.collars || [];
  let attitude = false; // a hole with an azimuth and a dip: holes without are drawn vertical on purpose, so "no survey" asks for nothing then
  for (let i = 0; i < collars.length && !attitude; i++) attitude = fin(collars[i]?.azimuth) && fin(collars[i]?.dip);
  const facts = {
    holes: n(collars), attitude, stations: n(s.survey), sections: n(s.sections),
    figure: (s.layoutPages || []).some((p) => (p?.elements || []).some((e) => FIGURE.has(e?.type))),
    other: n(s.rasters) + n(s.mapLayers) + n(s.boundaries) + n(s.surfaceSamples) + n(s.voxelModels) + surveysOf(s).length,
    ungridded: ungridded(s), grids: geophysGrids(s).length, planned: n(s.plannedHoles), targets: (s.generatedSurfaces || []).filter((x) => TARGET.test(x?.id)).length,
    crsUnset: s.project?.crsSet === false && !s.project?.localGrid,
    hidden: hiddenCount(collars, s.holeVisibility), // the 3D view's unchecked holes (the caller passes lib/holeVisibilityShare's map as holeVisibility)
    logged: Math.min(holesWithLogs(s.layers?.litho), n(collars) || Infinity), built: n(s.generatedSurfaces) + n(s.explicitSurfaces) + n(s.voxelModels),
    elements: n(s.assayElements), cutoffs: (s.geochemThresholds || []).some((r) => r?.source === "drill"), // a drill cut-off was chosen (ThresholdToolkit saves drill rows with source "drill")
    qc: qcSummaryFor(s), // the last Data QC result for these very tables, or null: never run from here
  };
  memo = { refs: Object.fromEntries(KEYS.map((k) => [k, s[k]])), facts, qc: qcVersion() };
  return facts;
}

// ---- the checks. id; group (the order of choosing); row: the Tasks row whose label, verb and route it shares (act overrides the route); tasks: the chosen tasks that pull it
// forward inside its group; fires(facts); evidence(facts, rows) = the line you see (the Tasks words); sig(facts) = what the dismissal remembers (it changes when the evidence does);
// why() = the three short lines behind "Why": what it read, what it assumes, what it does not cover.
const qcLook = (q) => (Number(q.error) || 0) + (Number(q.warning) || 0);
const holesWords = (rows) => rows.view.status; // "559 holes": the Tasks words
export const CHECKS = [
  { id: "empty", group: "prerequisite", row: "import", tasks: ["import"], fires: (f) => f.holes === 0 && f.other === 0, evidence: (f, r) => r.view.status, sig: (f) => `${f.holes}|${f.other}`,
    why: () => ({ based: "Whether any holes, maps or samples are loaded.", assumes: "You want drilling data; a project of maps alone is fine.", doesnt: "It stops as soon as anything is loaded." }) },
  { id: "crs", group: "prerequisite", row: "maps", tasks: ["maps"], fires: (f) => f.holes > 0 && f.crsUnset, evidence: (f, r) => `${holesWords(r)} · ${r.maps.status}`, sig: (f) => `${f.holes}|${f.crsUnset}`,
    why: () => ({ based: "The project's coordinate system and its holes.", assumes: "The placeholder EPSG:3156 is not a choice.", doesnt: "It can't tell your zone from the numbers. Choosing one only labels them." }) },
  { id: "survey", group: "prerequisite", row: "import", tasks: ["import", "view"], fires: (f) => f.holes > 0 && f.attitude && f.stations === 0, evidence: (f, r) => `${holesWords(r)} · ${tr("No survey")}`, sig: (f) => `${f.holes}|${f.stations}`,
    why: () => ({ based: "The holes' azimuth and dip, and the survey stations.", assumes: "Holes are drawn straight from the collar's azimuth and dip.", doesnt: "That is right for short holes, wrong for long deviated ones." }) },
  { id: "gridCrs", group: "prerequisite", row: "maps", label: "Project CRS", act: [["menu", "set-epsg"]], btn: "Open", tasks: ["maps", "geophys"], fires: (f) => f.holes === 0 && f.grids > 0 && f.crsUnset,
    evidence: (f) => `${tr(f.grids === 1 ? "{n} grid" : "{n} grids", { n: f.grids })} · ${tr("No CRS")}`, sig: (f) => `${f.grids}|${f.crsUnset}`,
    why: () => ({ based: "The project's coordinate system and its grids.", assumes: "The grid is in the CRS you choose.", doesnt: "Choosing one only labels the numbers." }) },
  { id: "qc", group: "hygiene", row: "view", label: "Data QC", act: [["menu", "module-viewer"], ["module", "open-data-qc"]], btn: "Open", tasks: [], fires: (f) => f.holes > 0 && (!f.qc || (Number(f.qc.error) || 0) + (Number(f.qc.warning) || 0) > 0),
    evidence: (f) => (f.qc ? tr(qcLook(f.qc) === 1 ? "{n} issue" : "{n} issues", { n: qcLook(f.qc) }) : tr("Unchecked")), sig: (f) => `${f.holes}|${f.qc ? qcLook(f.qc) : "no"}`,
    why: () => ({ based: "The result of the last Data QC run on these tables.", assumes: "A result describes the tables as they were: any import clears it.", doesnt: "It never runs the check itself: that reads every table." }) },
  { id: "hidden", group: "hygiene", row: "view", tasks: [], fires: (f, ctx) => f.holes > 0 && f.hidden > 0 && (ctx.tab === "maps" || ctx.tab === "layout"),
    evidence: (f) => tr("{n} of {m} hidden", { n: f.hidden.toLocaleString(), m: f.holes.toLocaleString() }), sig: (f) => `${f.hidden}|${f.holes}`,
    why: () => ({ based: "The holes checked in the 3D view.", assumes: "Maps and Layout draw only the checked holes.", doesnt: "It can't tell whether you hid them on purpose." }) },
  { id: "sections", group: "task", row: "sections", tasks: ["sections"], fires: (f) => f.holes > 0 && f.sections === 0, evidence: (f, r) => `${holesWords(r)} · ${tr("No section")}`, sig: (f) => `${f.holes}|${f.sections}`,
    why: () => ({ based: "The holes and the sections drawn.", assumes: "A section needs no logs or assays.", doesnt: "It doesn't know where you want one." }) },
  { id: "layout", group: "task", row: "maps", act: [["menu", "module-layout"]], btn: "Open", tasks: ["maps", "export"], fires: (f) => f.sections > 0 && !f.figure,
    evidence: (f) => `${tr(f.sections === 1 ? "{n} section" : "{n} sections", { n: f.sections })} · ${tr("No page")}`, sig: (f) => `${f.sections}|${f.figure}`,
    why: () => ({ based: "The sections drawn and what the Layout pages hold.", assumes: "You want to share a section as a page.", doesnt: "A page is a copy at a scale; the section stays editable." }) },
  { id: "model", group: "task", row: "model", model: true, tasks: ["model"], fires: (f) => f.logged >= 3 && f.built === 0, evidence: (f) => tr("{n} of {m} logged", { n: f.logged.toLocaleString(), m: f.holes.toLocaleString() }), sig: (f) => `${f.holes}|${f.logged}`,
    why: () => ({ based: "The lithology logs and the models built so far.", assumes: "A model can start from three logged holes; the guide checks the rest.", doesnt: MODEL_LINE() }) },
  { id: "geochem", group: "task", row: "geochem", tasks: ["geochem"], fires: (f) => f.elements > 0 && !f.cutoffs, evidence: (f, r) => `${r.geochem.status} · ${tr("Default cut-offs")}`, sig: (f) => `${f.elements}|${f.cutoffs}`,
    why: () => ({ based: "The assay elements loaded and the cut-offs you chose.", assumes: "Until you choose one, the cut-offs are GeoStrix's defaults.", doesnt: "Detection limits and units are Data QC's job." }) },
  { id: "grade", group: "task", row: "grade", model: true, tasks: ["grade"], fires: (f) => f.elements > 0 && f.built === 0, evidence: (f, r) => `${r.grade.status} · ${tr("No model")}`, sig: (f) => `${f.elements}|${f.built}`,
    why: () => ({ based: "The assays loaded and the block models in the project.", assumes: "Any block model counts as a grade model.", doesnt: MODEL_LINE() }) },
  // TASKS.csv #5217 (B5) — geophysics and targeting: silent on a project with no survey and no target
  { id: "surveyGrid", group: "task", row: "geophys", label: "Grid a survey", act: { tool: ["geophysics", "Point survey", "Grid"] }, btn: "Open", tasks: ["geophys"], fires: (f) => f.ungridded > 0,
    evidence: (f) => `${tr(f.ungridded === 1 ? "{n} survey" : "{n} surveys", { n: f.ungridded })} · ${tr("No grid")}`, sig: (f) => `${f.ungridded}`,
    why: () => ({ based: "The point surveys and grids in the project.", assumes: "A grid of the same method counts.", doesnt: "Some surveys are for inversion and need no grid." }) },
  { id: "targets", group: "task", row: "plan", tasks: ["plan"], fires: (f) => f.targets > 0 && f.planned === 0,
    evidence: (f) => `${tr(f.targets === 1 ? "{n} target" : "{n} targets", { n: f.targets })} · ${tr("No planned hole")}`, sig: (f) => `${f.targets}`,
    why: () => ({ based: "Shells from Undrilled zones, and planned holes.", assumes: "You mean to drill those shells.", doesnt: "It doesn't check that a hole reaches them." }) },
];

// store, { objective: the chosen task id, hidden: (id, sig) => bool, off: Set of switched-off ids, guideOpen } ->
//   { step: the ONE suggestion or null, pending: every check that fires (in order), hidden: ids set aside by Not now / Don't suggest }
// step: { id, group, row, tasks, label, evidence, sig, why (a function), act, btn }
export function nextSteps(store = {}, { objective = null, hidden = null, off = null, guideOpen = false, tab = null, checks = CHECKS } = {}) { // checks: a test passes its own list; tab: "maps" | "layout" | null (where the user is)
  const f = nextFacts(store), ctx = { tab }, live = checks.filter((c) => c.fires(f, ctx));
  const rank = (c) => GROUPS.indexOf(c.group) * 10 + (c.group === "task" && objective && c.tasks.includes(objective) ? 0 : 5);
  const order = live.map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const rows = Object.fromEntries(taskRows(store).map((r) => [r.id, r]));
  const make = (c) => {
    const r = rows[c.row], sig = c.sig(f);
    return { id: c.id, group: c.group, row: c.row, tasks: c.tasks, label: c.label || r.label, evidence: c.evidence(f, rows), sig, why: c.why, model: !!c.model, act: c.act || r.act, btn: c.btn || r.btn };
  };
  const pending = order.map(make);
  const gone = pending.filter((p) => off?.has?.(p.id) || hidden?.(p.id, p.sig));
  const goneIds = new Set(gone.map((p) => p.id));
  return { step: guideOpen ? null : pending.find((p) => !goneIds.has(p.id)) || null, pending, hidden: gone.map((p) => p.id) };
}
export const nextStep = (store, opts) => nextSteps(store, opts).step;
