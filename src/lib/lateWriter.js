// TASKS.csv #5487 — a write made for a project that is no longer on screen goes into that project, never the shown one. Its tab keeps
// the project as a payload: the fields are built from it once, the same writer runs with its field setters pointed at them
// (lib/lateWrites.js), and the payload is written back, so save, autosave, quit and a crash restart all have it. Closed meanwhile:
// dropped, and said. Loaded just after startup (a late write needs another project to have been shown).
import { publishedLayers } from "./tableFields.js";
import { rowsOf } from "./rowTable.js";

// writers that are not simply run against their own project's fields
export const LATE = {
  reprojectProjectTo: "refuse", reprojectObjectTo: "refuse", // the whole project moves, after questions: only the shown one
  sendLayoutElement: "refuse", // finishes after a load
  // of the screen, not of the project: nothing to keep once it has gone
  markViewerUiBaseline: "drop", addLayoutImage: "drop", consumeLayoutImage: "drop", setSurfaceSampleLegend: "drop",
  setGridBoundViewportId: "drop", setGridMeters: "drop", setVoxelCellBudget: "drop", setSurfaceIds: "drop",
  getProjectToken: "now", // a question: which project is shown now
  startProjectJob: "job", startBatch: "batch", setLastImplicitRequest: "request", // taken for their own project
  setEpsg: "epsg", // the first CRS of a project with maps in their own coordinates converts them, after questions
};

// writers whose { derived: true } call is worked out again from the data when the project is next shown
const DERIVED = new Set(["updateRaster", "updateTerrain", "setLayoutElementsQuietly"]);

// every other writer: run against its own project's fields. A new store writer goes here or in LATE (test/boundWriters5487.test.mjs
// fails until it does); in the release, one on neither is only recorded and runs as it always did
export const INTO = new Set((
  "setProjectTitle setLocalGrid setLocalGridTie setLocalGridDatum setMineGrid setProjectName setProjectDataCredit setProjectCurrency " +
  "setProjectAzimuthNorth setProjectQcLinks setProjectCorePhotos setProjectPlannedHoleWidth setProjectQcByName setProjectDensityRange setProjectQcChecked " +
  "setDrillRates setLogValidRange setDrillPrograms setDisplayUnit setDesurveyMethod setStructureCodeClasses setStructureSymbolByType setCollars setSurvey " +
  "setLayers mergeLayer replaceLayer renameHole deleteHole setAssays setAssayElements setSurfaceSamples setSurfaceElements setGeochemThresholds " +
  "setSurfaceQc setEvidenceOverlay setDbImports setCodeDictionary fillCodeDictionary setCodeDictionaryEntry setElementBasis recordImportLeftOut " +
  "setDesignLines setDesignStrings setCustomLayers setExcludedIntercepts toggleExcludedIntercept setInterceptSets setSoftIntercepts toggleSoftIntercept " +
  "addInterceptSet renameInterceptSet deleteInterceptSet toggleInterceptInSet setInterceptsInSet setSections upsertSection renameSection deleteSection " +
  "setSectionContacts setSectionLabels updateSections renameSectionsBulk addSectionGroup deleteSectionGroup deleteAllSections setBentSections " +
  "setViewerUiState addTheme updateTheme renameTheme deleteTheme addRaster updateRaster removeRaster moveRaster addBoundary updateBoundary removeBoundary " +
  "addMapLayer updateMapLayer removeMapLayer addSectionImage updateSectionImage removeSectionImage addSurfaceStructureSet updateSurfaceStructureSet " +
  "removeSurfaceStructureSet addFieldRef removeFieldRef addLithoGroup updateLithoGroup removeLithoGroup setGeophysSurveys updateGeophysSurvey " +
  "setCrmCertificate saveDcipLine removeDcipLine attachDcipSection setModellingCodes setStructuralTrends setStratStack setInterpretations setModelGuide " +
  "setGuideRoute setGuideSkipped setGuideAt setExplicitSurfaces setAlterationBoxes addOmfObject updateOmfObject removeOmfObject addTerrain updateTerrain " +
  "removeTerrain setGeophysPtsStops setGeophysPtsColorMode setGeophysPtsMin setGeophysPtsMax addVoxelModel updateVoxelModel removeVoxelModel " +
  "addPlannedHole updatePlannedHole updatePlannedHoles removePlannedHole setGeneratedSurfaces setModelDomains addLayerGroup renameLayerGroup " +
  "deleteLayerGroup toggleLayerGroupCollapsed setLayerGroupFor setLayoutElements setLayoutElementsQuietly switchLayoutPage addLayoutPage addLayoutPages " +
  "renameLayoutPage deleteLayoutPage setLayoutPageFormat mapLayoutPagesElements setLastCompositing addLayoutTemplate renameLayoutTemplate " +
  "deleteLayoutTemplate setAssaysWithInverse"
).split(" "));

// would putting `next` in place of `now` drop something `now` holds?
export function losesNewer(now, next) {
  if (now === next) return false;
  if (Array.isArray(now)) {
    if (!Array.isArray(next)) return now.length > 0;
    const have = new Map();
    for (const x of next) { const k = JSON.stringify(x); have.set(k, (have.get(k) || 0) + 1); }
    return now.some((x) => { const k = JSON.stringify(x), n = have.get(k); if (!n) return true; have.set(k, n - 1); return false; });
  }
  if (now && typeof now === "object") return Object.keys(now).some((k) => losesNewer(now[k], next?.[k]));
  return now !== undefined && now !== null && now !== "" && now !== next;
}

export function createInto(fields) {
  const before = {}; // field -> its value before this write
  return {
    fields, before,
    set(key, u) {
      const was = fields[key], next = typeof u === "function" ? u(was) : u;
      if (next === was) return;
      if (!(key in before)) before[key] = was;
      fields[key] = next;
    },
  };
}

// env (the store's, fresh on every call): tabOf(key) -> the background tab holding it, or null; tabById(id); expand(tab) -> fields;
// pack(fields) -> payload; put(tab, payload, fields); run(into, fn, args) -> fn's result, its setters pointed at `into`; edited(tab);
// own(how, key, fn, args); say(kind, tab) with kind "added" | "gone" | "newer" | "refused"; pending() -> a switch is not rendered yet;
// later(f) -> once it is; revs
export function createLateWriter() {
  // tab id -> { key, steps, and between a write and its flush: fields, written (the payload they were built from), env }. Once flushed only the
  // undo steps are kept (users' computers are small): another late write builds the fields from the payload again
  const tabs = new Map();
  let queued = false;
  const flush = () => {
    queued = false;
    for (const [id, e] of tabs) {
      if (!e.dirty) continue;
      e.dirty = false;
      const tab = e.env.tabById(id);
      if (tab && tab.payload === e.written) e.env.put(tab, e.env.pack(e.fields), e.fields);
      e.fields = e.written = e.env = null;
    }
  };
  const entryOf = (tab, key, env) => {
    let e = tabs.get(tab.id);
    if (!e || e.key !== key) tabs.set(tab.id, (e = { key, steps: [], dirty: false }));
    if (!e.dirty || e.written !== tab.payload) { e.fields = env.expand(tab); e.written = tab.payload; }
    e.env = env;
    return e;
  };
  const once = (visit, kind, tab, env) => { if (!visit.said.has(kind)) { visit.said.add(kind); env.say(kind, tab); } };

  function write(name, visit, fn, args, env) {
    const how = LATE[name] || (INTO.has(name) ? "into" : null);
    if (how === null || how === "now") return fn(...args);
    if (how === "job" || how === "batch" || how === "request") return env.own(how, visit.key, fn, args);
    if (how === "drop" || (DERIVED.has(name) && args[args.length - 1]?.derived)) return undefined;
    const nothing = how === "refuse" ? Promise.resolve({ cancelled: true }) : undefined;
    if (env.shown?.(visit.key)) return fn(...args); // shown again while this waited: its writer as it is
    // between a switch and its render the tab just left does not hold its project yet
    if (env.pending()) { env.later(() => write(name, visit, fn, args, env)); return nothing; }
    const tab = env.tabOf(visit.key);
    if (!tab) { once(visit, "gone", null, env); return nothing; }
    if (how === "refuse") { once(visit, "refused", tab, env); return nothing; }
    const e = entryOf(tab, visit.key, env), f = e.fields;
    if (how === "epsg" && f.project?.crsSet === false && (f.mapLayers || []).some((l) => l.sourceEpsg)) { once(visit, "refused", tab, env); return undefined; }
    // a whole value (not an updater) was worked out before whatever changed the field since: it must not drop that
    const key = fn.field;
    if (key && typeof args[0] !== "function" && env.revs.changedSince(visit, key) && losesNewer(key === "customLayers" ? publishedLayers(f[key]) : rowsOf(f[key]), rowsOf(args[0]))) { once(visit, "newer", tab, env); return undefined; } // rowsOf: assays and survey may be a Table (#3424)
    const into = createInto(f);
    into.visit = visit; // for a write the writer itself makes after a load
    const result = env.run(into, fn, args);
    const keys = Object.keys(into.before);
    if (!keys.length) { if (!e.dirty) e.fields = e.written = e.env = null; return result; }
    env.revs.wrote(visit, keys);
    let step = e.steps[e.steps.length - 1]; // one undo step for each visit's late writes: what one job did
    if (step?.visit !== visit) e.steps.push((step = { visit, before: {} }));
    for (const k of keys) if (!(k in step.before)) step.before[k] = into.before[k];
    e.dirty = true;
    env.edited(tab);
    if (!queued) { queued = true; queueMicrotask(flush); }
    once(visit, "added", tab, env);
    return result;
  }

  // the tab is being shown (its fields are live from now) -> its undo steps, oldest first
  const taken = (tabId) => { const e = tabs.get(tabId); tabs.delete(tabId); return e?.steps || []; };
  const closed = (key) => { for (const [id, e] of tabs) if (e.key === key) tabs.delete(id); };
  const holds = (tabId) => { const e = tabs.get(tabId); return e && { fields: !!e.fields, steps: e.steps.length }; }; // for the tests
  return { write, flush, taken, closed, holds };
}
