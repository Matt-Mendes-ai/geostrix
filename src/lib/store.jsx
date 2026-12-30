import { printKey } from "./captureScale.js"; // TASKS.csv #4760
import { withGroupCodes } from "./lithoGroups.js"; // TASKS.csv #1685
import { stylingTracker } from "./viewerDirty.js"; // TASKS.csv #1286
import { defaultDrapeElevation } from "./drapeDefault.js"; // TASKS.csv #1823
import { t as tr } from "./i18n.js"; // TASKS.csv #1285
import React, { createContext, useContext, useState, useCallback, useEffect, useLayoutEffect, useRef, useMemo } from "react"; // useMemo: #1679
import { changedKeys } from "./undoLabels.js"; // TASKS.csv #1087
import { pagePx, pageFormatOf, withPagesAdded } from "./pageFormats.js"; // TASKS.csv #2740 — already in startup (desktop.js)
// TASKS.csv #3961 (startup size) — Layout's page helpers (capturedFrameFields #906 / #961, tieStarterFurniture / sendElementWithFurniture #1320 /
// #1634, freeSpot / viewportFrameOnPaper / spotIsFree #1484 / #3418 / #3451) are only needed once a 3D view is sent to a page or an element moved
// between pages: loaded then (~30 kB of startup JavaScript, with collarTable / legendFit / northDiagram behind them), as Layout itself is.
let layoutKit = null;
const loadLayoutKit = () => (layoutKit ? Promise.resolve(layoutKit)
  : Promise.all([import("./layoutGeometry.js"), import("./layoutLinks.js"), import("./layoutPlace.js"), import("./starterPage.js") /* #5934 */]).then(([g, l, p, s]) => (layoutKit = { ...g, ...l, ...p, ...s })));
import { setKnownHoleIds, setQcByName, freshOnQcChange } from "./qaqcCore.js"; // TASKS.csv #400; qaqcCore: #1345
import { compactLayers } from "./compactRows.js"; // TASKS.csv #374
import { readDbProfiles, writeDbProfiles, mergeDbProfiles, profilesFromFile } from "./dbProfiles.js"; // TASKS.csv #1081
import { holeEditNow, loadHoleEdit } from "./holeEditLazy.js"; // TASKS.csv #3681 — lib/holeEdit.js loads when a rename / delete begins, not at startup
import { showScope, moveChoices } from "./keptState.js"; // TASKS.csv #5488
import { createWriterBinding } from "./boundWriters.js"; // TASKS.csv #5487
import { uniqueName } from "./uniqueName.js"; // TASKS.csv #5974
import { createFieldBox, createLateLoader, createRevisions, useBoxField } from "./lateWrites.js"; // TASKS.csv #5487
import { FIELD_KEYS, FIELDS, UNDO_KEYS, DIRTY_KEYS, PROJECT_VERSION, EMPTY_LAYERS, DEFAULT_LAYOUT_ELEMENTS, compactVoxelModels, emptyFields, fieldsFromPayload, expandPayloadSliced /* #3423 */, payloadHasTables /* #3492 */, payloadFromFields, projectPartsSliced /* #3104 (projectParts before) */, partsBuilding /* #5312 */, joinParts, cachedJson /* #1975 */, extraDirtyValues, projectHasContent, withSectionDraft, relinkSection, setAppVersion } from "./projectFields.js"; // TASKS.csv #448
import { version as APP_VERSION } from "../../package.json";
setAppVersion(APP_VERSION); // TASKS.csv #5763
import { datumPatch } from "./localGridDatum.js"; // TASKS.csv #2691 / #2661
import { singularTieOf } from "./tieCheck.js"; // TASKS.csv #4633 — a stored tie with no inverse, said on opening
import { fillFromRows, setEntry } from "./codeDictionary.js"; // TASKS.csv #2163
import { emptyStack } from "./stratStack.js"; // TASKS.csv #4025
import { emptyGuide, guideSetters } from "./modelGuide.js"; // TASKS.csv #4032
import { changeElementBasis, rebaseRows, rebaseThresholds } from "./oxideBasisChange.js"; // TASKS.csv #2627
import { withImportLeftOut } from "./importLeftOut.js"; // TASKS.csv #2493
import { unnamed, tabLabel, openTabLabels, payloadTab, freeTabNo } from "./tabLabel.js"; // TASKS.csv #5935
import { cappedNotice, capRemovedMapLayers, vertexCount, BIG_VERTICES } from "./undoMapLayerCap.js"; // TASKS.csv #2806; vertexCount / BIG_VERTICES: #2814
import { capUndoTables, tableCapNotice } from "./undoTableCap.js"; // TASKS.csv #2894
import { pageAfterUndo, creditIntoSteps, isQuietRefresh, isDerivedRefresh, carryStepMeta, creditBaseline } from "./layoutPageUndo.js"; // TASKS.csv #3935; isQuietRefresh: #3960
import { forgetEstimates, moveEstimates } from "./estimateMemory.js"; // TASKS.csv #4659
const planKeptModule = () => import("./planKept.js"); // TASKS.csv #4670 — the Maps plan's set-up by project key; on demand, not in the startup bundle
import { createProjectJobs, newProjectKey, syncTabKeys } from "./projectJobs.js"; // TASKS.csv #3953 — a long job delivers only into its own project
import { calcUndoToken, applyCalcUndo } from "./calcUndo.js"; // TASKS.csv #3110
import { rowsOf, isTable } from "./rowTable.js"; import { publishedLayers, internalLayers, elementsWithValuesOf } from "./tableFields.js"; // TASKS.csv #3424 — the store adapter
import { noteRemovedLayers, releaseUnheld, noteRemovedItems, releaseUnheldItems, noteClosedTabs, releaseClosedTabs } from "./mapLayerRelease.js"; // TASKS.csv #2824; the others: #3881
import { useLatestCallback } from "./useLatestCallback.js"; // TASKS.csv #2769 follow-up — callbacks that keep only the current render's scope (the file says why)
import { sectionWindowsMayClose, EXPORT_RESULT_EVENT } from "./desktop.js"; // TASKS.csv #2620; EXPORT_RESULT_EVENT: #2806
import { leaveProjectWindows } from "./leaveGuard.js"; // TASKS.csv #5435
import { importBatch } from "./importBatch.js"; // TASKS.csv #5436
import { saveFile, saveFileTo, openFile, projectTaken, autosaveClear, saveLazy, dbConnect as dbConnectIpc, dbDisconnect as dbDisconnectIpc } from "./desktop.js";
import { normalizeDesurveyMethod } from "./desurvey.js";
import { settledPicks } from "./derivedPicks.js"; // TASKS.csv #6012
import { readCellBudget, saveCellBudget } from "./estimationConsts.js"; // TASKS.csv #1970; estimationConsts: #3961
import { nextGroupColour, lithologyNoteRoles, setLithologyNoteRoles, setLithologyMeanings, setFormationMeanings /* #5278 */, setColourProject } from "./layers.js"; // TASKS.csv #1377; note roles: #2046
import { UNTITLED, titleToKeep, withProjectTitle } from "./projectTitle.js"; // TASKS.csv #3611 / #3612 — the project's title, apart from its file's name
import { askConfirm, askChoice, takeDownQuestions } from "./confirmDialog.js"; // TASKS.csv #3957; askChoice: #5429; takeDownQuestions: #5435
import { clampPlannedWidth, PLANNED_WIDTH_DEFAULT } from "./plannedHoleWidth.js"; // TASKS.csv #4165
import { rasterOverlaps } from "./rasterOverlap.js"; // TASKS.csv #4176
import { attachTo, newDcipLineId, mergeSavedLine } from "./dcipBind.js"; // TASKS.csv #4816
import { applyHolePatches } from "./drillPlanner/plannedPatches.js"; // TASKS.csv #5170
import { setUnitsProject } from "./metreUnits.js"; // TASKS.csv #5334
import { isGeographicCrs } from "./crsDefs.js"; // TASKS.csv #5569
import { setPlanInDegrees } from "./planFrame.js"; // TASKS.csv #5569
import { freeProjectName } from "./freeProjectName.js"; // TASKS.csv #5540

const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);
// TASKS.csv #3953 — the store's startProjectJob alone (stable): a pane that starts a long job takes it with no re-render on every store write (#438)
const ProjectJobsContext = createContext(null);
export const useStartProjectJob = () => useContext(ProjectJobsContext);

// TASKS.csv #438 — the always-mounted 3D viewer (#225) is hidden (display:none) whenever another tab is
// showing, yet as a useStore() consumer it re-rendered on EVERY store write: each Layout drag step, each
// Geochem edit (measured 2026-09-28 with Harry loaded and Layout showing: 15 of 15 layout edits re-rendered
// the hidden viewer, 7.3 ms each in the dev build, against 1.3 ms for the Layout tab itself). Children of
// this provider see the store value as it was when `frozen` became true; while frozen, store writes don't
// reach them, and the first render with frozen = false hands them the latest value, so they catch up with
// everything that changed in one render. Pair it with React.memo on the child, or the parent's own
// re-render still re-renders it. Only for a subtree that is not visible and doesn't need to react while
// hidden: anything that needs the viewer (Layout's viewport render requests, #202) first switches to it.
// TASKS.csv #2814 — does `held` (map layers) have a big layer (by its features array, lib/undoMapLayerCap.js) that `now` no longer has?
export function heldBigLayerGone(held, now) {
  if (!held?.length || held === now) return false;
  const live = new Set((now || []).map((l) => l?.features));
  return held.some((l) => l?.features && !live.has(l.features) && vertexCount(l.features) >= BIG_VERTICES);
}
// TASKS.csv #2873 (split from #2814) — the same for rasters and block models: a raster or model the held value has and the project no longer
// has (by id) was held until the view was shown. Any such removal releases (rare, and a removed raster / model is usually a big one: a grid's
// values, a model's cells); edits that keep the id do not.
export function heldItemGone(held, now) {
  if (!held?.length || held === now) return false;
  const live = new Set((now || []).map((x) => x?.id));
  return held.some((x) => x?.id != null && !live.has(x.id));
}
// TASKS.csv #5337 — the 3D view says which load it has read (readFor, once it equals the store's viewerUiStateSeq), and that it is gone
export function useViewSynced(viewSynced, readFor, loadSeq) {
  useEffect(() => { if (readFor === loadSeq) viewSynced?.(loadSeq); }, [readFor, loadSeq]);
  useEffect(() => () => viewSynced?.(null), []);
}
export function FreezeStore({ frozen: asked, children }) {
  const live = useContext(StoreContext);
  const frozen = asked && !live?.viewWanted; // #5337 — a job waits to deliver: the hidden view reads the project now shown first
  // the value is captured once, in the render where `frozen` turns true ("storing information from previous
  // renders" — a render-phase update, only on that transition)
  const [hold, setHold] = useState({ frozen, value: live });
  if (hold.frozen !== frozen) setHold({ frozen, value: live });
  // TASKS.csv #2814 — while frozen, a big map layer the held value still has but the project no longer has (removed in another tab) was
  // kept in memory until the view was shown again (measured: all 20,000 features of a 1 M-vertex layer). The hold then takes the live value:
  // one render of the hidden subtree, which drops the layer from its scene too; every other write still skips it.
  else if (frozen && hold.value !== live && (heldBigLayerGone(hold.value?.mapLayers, live?.mapLayers) || heldItemGone(hold.value?.rasters, live?.rasters) || heldItemGone(hold.value?.voxelModels, live?.voxelModels))) setHold({ frozen, value: live }); // rasters, models: #2873
  return <StoreContext.Provider value={frozen ? (hold.frozen ? hold.value : live) : live}>{children}</StoreContext.Provider>;
}

// TASKS.csv #226/#214 (software-design-specialist audit finding, performance follow-up) — cursor was
// previously plain useState INSIDE StoreProvider, exposed through the same single giant context value
// as everything else. setCursor(worldPt) fires on every pointermove while hovering the 3D view (see
// ViewerModule.jsx's onPointerMove, which drives the live status-bar readout) — since a single Context
// re-renders EVERY consumer of useStore() on any value change regardless of which field actually
// changed, that meant ViewerModule.jsx (the app's single largest, most render-expensive component —
// 78 state hooks per the audit, a huge sidebar JSX tree) was re-rendering on every mouse-move tick
// during ordinary camera interaction — confirmed live (see this row's own commit) that ViewerModule
// destructured `cursor` from the store but never actually READ its value anywhere in its own render
// output, only ever calling the setter — meaning every one of those re-renders was pure waste.
// Splitting cursor into its own pair of tiny contexts fixes this at the root: CursorSetterContext's
// value is the raw useState setter, which React guarantees keeps a stable identity for the lifetime of
// the component that owns it — so a consumer that only ever calls useSetCursor() (ViewerModule) is
// NEVER forced to re-render by a cursor change, no matter how often it fires. CursorValueContext holds
// the actual live value and DOES change identity on every update — consumed only by the one place that
// genuinely needs to re-render on it, the status bar's own small, cheap `<span>` readout in App.jsx.
const CursorValueContext = createContext({ x: null, y: null, z: null });
const CursorSetterContext = createContext(() => {});
export function CursorProvider({ children }) {
  const [cursor, setCursor] = useState({ x: null, y: null, z: null }); // world coords under pointer, for status bar
  return (
    <CursorSetterContext.Provider value={setCursor}>
      <CursorValueContext.Provider value={cursor}>{children}</CursorValueContext.Provider>
    </CursorSetterContext.Provider>
  );
}
export const useCursorValue = () => useContext(CursorValueContext);
export const useSetCursor = () => useContext(CursorSetterContext);

// TASKS.csv #226/#214 follow-up — taskProgress was the other candidate flagged (but not yet fixed)
// when the cursor split above closed the measured case: setTaskProgress fires repeatedly during any
// long-running foreground action (a modelling run's progress-bar tick, once per file in a multi-file
// import queue — see ViewerModule.jsx's callers), and like cursor it lived in the single giant store
// context, so every one of those ticks re-rendered every useStore() consumer including ViewerModule
// itself — which, same as cursor, only ever calls the setter and never reads taskProgress's value in
// its own render output (only App.jsx's status bar does). Identical split, same reasoning.
// TASKS.csv #321 — compact SimPEG voxel storage now lives with the field table (projectFields.js).
export { compactVoxelModels, expandVoxelModels } from "./projectFields.js";

const TaskProgressValueContext = createContext(null);
const TaskProgressSetterContext = createContext(() => {});
export function TaskProgressProvider({ children }) {
  const [taskProgress, setTaskProgress] = useState(null);
  return (
    <TaskProgressSetterContext.Provider value={setTaskProgress}>
      <TaskProgressValueContext.Provider value={taskProgress}>{children}</TaskProgressValueContext.Provider>
    </TaskProgressSetterContext.Provider>
  );
}
export const useTaskProgressValue = () => useContext(TaskProgressValueContext);
export const useSetTaskProgress = () => useContext(TaskProgressSetterContext);


// TASKS.csv #199 — user request: "we need the project name (file name) instead of untitled." The tab
// bar/title previously always showed whatever project.name happened to be (usually still "Untitled
// project" forever, since nothing updated it on save/open — see saveProject/openProject below), never
// the actual file the project was saved to or opened from. This strips GeoStrix's own save extensions
// off a raw file name (e.g. "MyProperty.geostrix.json" -> "MyProperty") so the displayed name matches
// what the user actually sees in their file browser, the same way any other desktop app's title does.
function fileNameToProjectName(fileName) {
  if (!fileName) return null;
  return fileName.replace(/\.(geostrix\.json|geox\.json|json)$/i, "");
}

// the status bar's autosave line (App listens)
const sayAutosave = (detail) => { try { window.dispatchEvent(new CustomEvent("geostrix:autosaved", { detail })); } catch { /* no window */ } };

export function StoreProvider({ children }) {
  // TASKS.csv #5487 — the project fields' setters, which a late write points at its own project's fields; and the change counts
  const lateRef = useRef(null); if (!lateRef.current) lateRef.current = { box: createFieldBox(), late: createLateLoader(), revs: createRevisions(), visit: null };
  const { box } = lateRef.current;
  useEffect(() => { lateRef.current.late.load().catch(() => { /* tried again by the first late write, which says if it cannot */ }); }, []);
  const [project, setProject] = useBoxField(box, "project", { name: "Untitled project", epsg: 3156, crsSet: false }); // 3156 = NAD83 UTM 9N, a placeholder until crsSet (#615)
  // TASKS.csv #462 — baseline for the "saved but not undo-tracked" dirty watcher (see it near the undo
  // watcher below). null = take a fresh baseline on the next render (after a load / new project).
  const extraDirtyBaseline = useRef(null);
  const derivedFrom = useRef(new WeakMap()); // #5342 — a value the app tidied -> what it was made from: not marked unsaved
  // TASKS.csv #478 — same idea for the undo watcher: New / Open replace every tracked field in one go, and the
  // watcher used to read that as an edit and mark a brand-new (or just-opened) project unsaved.
  const undoRebaseline = useRef(true); // true: the first run at startup is a baseline too
  const [collars, setCollars] = useBoxField(box, "collars", []);
  const [survey, setSurvey] = useBoxField(box, "survey", []);
  const [layers, setLayers] = useBoxField(box, "layers", { ...EMPTY_LAYERS });
  // TASKS.csv #2046 — the lithology codes' roles read from their logged notes, registered during render (not in an effect) so the
  // Modelling codes roles computed in this same render already see them
  useMemo(() => setLithologyNoteRoles(lithologyNoteRoles(layers.litho)), [layers.litho]);
  const [assays, setAssays] = useBoxField(box, "assays", []);
  const [assayElements, setAssayElements] = useBoxField(box, "assayElements", []);
  const presentAssayElements = useMemo(() => elementsWithValuesOf(assayElements, assays), [assayElements, assays]); // TASKS.csv #1679; a Table: #3424
  // TASKS.csv #228 — surface geochemistry (soil/rock-chip/stream-sediment/talus-fines samples), the
  // single highest-value gap the mineral-exploration-specialist audit found: early-stage programs
  // very commonly run surface geochem before ever drilling, and until now the app had nowhere to put
  // it (`assays` hard-requires hole_id/from/to). Deliberately a flat {x,y,z,medium,elements:{...}}
  // list rather than shoehorned into `assays` — same reasoning as plannedHoles vs collars/survey: a
  // different real-world concept shouldn't get mixed into a hole-interval table. Small/user-imported-
  // scale (a real surface program is realistically hundreds to low thousands of samples, not the
  // tens-of-thousands voxelModels has to worry about), so — unlike voxelModels — this DOES participate
  // in undo/redo and the tab-dirty indicator, set directly via setSurfaceSamples/setSurfaceElements by
  // GeochemModule's import flow, the same pattern assays/assayElements already use.
  const [surfaceSamples, setSurfaceSamples] = useBoxField(box, "surfaceSamples", []);
  const [surfaceElements, setSurfaceElements] = useBoxField(box, "surfaceElements", []);
  const [geochemThresholds, setGeochemThresholds] = useBoxField(box, "geochemThresholds", []); // TASKS.csv #841 — the threshold rule saved per surface element
  // TASKS.csv #948 — how the 3D view colours the surface samples right now (anomaly classes / one colour / by medium), as
  // a legend group: its style lives in the view, so it publishes the group here for Layout's legend. Session only.
  const [surfaceSampleLegend, setSurfaceSampleLegend] = useState(null);
  const [surfaceQc, setSurfaceQc] = useBoxField(box, "surfaceQc", null); // TASKS.csv #842 — surface-program QC: { records, certificates, settings }
  const [dbImports, setDbImports] = useBoxField(box, "dbImports", []); // TASKS.csv #1963 — the database imports to reload (lib/dbImports.js)
  const [codeDictionary, setCodeDictionary] = useBoxField(box, "codeDictionary", {}); // TASKS.csv #2163 — the project's own meaning of each logging code (lib/codeDictionary.js)
  useMemo(() => { setLithologyMeanings(codeDictionary?.litho); setFormationMeanings(codeDictionary?.formation); }, [codeDictionary]); // formation: TASKS.csv #5278 — the legend names a formation from the dictionary too; // TASKS.csv #3735 — the legend and the unit roles read it
  const [evidenceOverlay, setEvidenceOverlay] = useBoxField(box, "evidenceOverlay", null); // TASKS.csv #1003 — the Evidence overlay pane's recipe
  const [customLayers, setCustomLayers] = useBoxField(box, "customLayers", []); // plain {id,name,rows} mirror for save/load; ViewerModule owns the live three.js groups
  // TASKS.csv #3424 — assays, survey and a custom layer's rows may be held as a Table (lib/rowTable.js): readers get rows on demand (rowsOf, the
  // same array every call), setters take rows or a function of the rows, as before; save / load / undo / tabs keep the value as held (fieldState)
  const setAssaysRows = useCallback((u) => setAssays(typeof u === "function" ? (p) => u(rowsOf(p)) : u), []);
  const setSurveyRows = useCallback((u) => setSurvey(typeof u === "function" ? (p) => u(rowsOf(p)) : u), []);
  const setCustomLayersRows = useCallback((u) => setCustomLayers((p) => internalLayers(typeof u === "function" ? u(publishedLayers(p)) : u)), []);
  setAssaysRows.field = "assays"; setSurveyRows.field = "survey"; setCustomLayersRows.field = "customLayers"; // #5487 — whole values: checked against newer work when late
  // saved (non-secret) connection profiles — TASKS.csv #1081: kept on this computer (lib/dbProfiles.js), not in the project
  const [dbConnections, setDbConnectionsState] = useState(() => readDbProfiles());
  const setDbConnections = useCallback((upd) => setDbConnectionsState((prev) => { const next = typeof upd === "function" ? upd(prev) : upd; writeDbProfiles(next); return next; }), []);
  // TASKS.csv #206 — "the database stays connected and accessible on a database side panel... so I
  // don't have [to] enter the password everytime." keyed by connection NAME (matches dbConnections'
  // profile.name — the same thing the "— saved connections —" dropdown already keys on) so both the
  // Browser panel and DatabaseConnectModal can look up "is this one already connected?" the same way.
  // Session-only by construction: it mirrors electron/main.js's in-memory liveDbConnections Map, which
  // is itself never persisted — nothing here is written to the project file or localStorage, and a
  // fresh app launch always starts with this empty (the whole point being no password survives past
  // the live session it was typed into).
  const [liveDbConnections, setLiveDbConnections] = useState({}); // name -> { id, config, connectedAt }

  const connectDb = useLatestCallback(async (config) => {
    const existing = config.name && liveDbConnections[config.name];
    if (existing) return { ok: true, id: existing.id, info: existing.info, reused: true };
    const res = await dbConnectIpc(config);
    if (res.ok && config.name) {
      setLiveDbConnections((prev) => ({ ...prev, [config.name]: { id: res.id, config: res.config, connectedAt: Date.now(), info: res.info } }));
    }
    return res;
  });

  const disconnectDb = useLatestCallback(async (name) => {
    const entry = liveDbConnections[name];
    if (!entry) return { ok: true };
    const res = await dbDisconnectIpc(entry.id);
    setLiveDbConnections((prev) => { const next = { ...prev }; delete next[name]; return next; });
    return res;
  });
  // TASKS.csv #84 — geological architecture layer 3. Which boundary intercepts (litho/alt interval
  // tops, the same rows the implicit-modelling tools read) the user has explicitly excluded from
  // feeding a modelling run, by id (see ViewerModule's interceptId — `${layerKey}:${hole_id}:${from}:
  // ${value}`). A plain array of ids, not a richer "intercepts" table, since the intercepts themselves
  // are still derived on demand from layers.litho/layers.alt + the current desurveyed traces, not
  // stored as their own data — this is just the user's review/exclude decisions layered on top.
  const [excludedIntercepts, setExcludedIntercepts] = useBoxField(box, "excludedIntercepts", []);
  const toggleExcludedIntercept = useCallback((id) => {
    setExcludedIntercepts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }, []);
  // TASKS.csv #88 — geological architecture layer 7 (surface constraints), the "soft" constraint type
  // from the user's design doc: a control point that should be approximately honoured rather than
  // passed through exactly. Same id/array pattern as excludedIntercepts right above — GemPy natively
  // supports this per-point via SurfacePointsTable's `nugget` field (higher nugget = looser fit,
  // verified directly against the installed gempy package before wiring the sidecar endpoint), so
  // marking an intercept "soft" here sets a real solver-level tolerance, not just a UI label.
  const [softIntercepts, setSoftIntercepts] = useBoxField(box, "softIntercepts", []);
  const toggleSoftIntercept = useCallback((id) => {
    setSoftIntercepts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }, []);
  // TASKS.csv #52 (c) — NAMED INTERCEPT SETS: hand-picked subsets of the boundary intercepts, so one
  // lithology code that repeats in the pile (the #61 repeated-unit case) can be modelled as the two
  // (or more) separate surfaces it actually is, instead of every pick of that unit across the property
  // being forced onto one surface. Each entry is {id, name, ids: [interceptId, ...]}.
  //
  // WHY A THIRD LIST RATHER THAN EXTENDING excludedIntercepts: exclusion is a project-wide statement
  // about a pick ("this log is wrong, never use it"), and it stays that. A set is a per-RUN statement
  // ("these picks are the upper basalt"), and the same pick belongs to exactly one upper/lower reading
  // while remaining perfectly valid data. Collapsing the two would mean re-editing the exclusion list
  // between every run, which is the workflow this row exists to remove.
  // Same plain-array-of-ids shape as the two lists above: the intercepts themselves are still derived
  // on demand from layers.litho/layers.alt, so this stores decisions, never a copy of the data.
  const [interceptSets, setInterceptSets] = useBoxField(box, "interceptSets", []);
  const addInterceptSet = useCallback((name) => {
    const id = `iset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setInterceptSets((p) => [...p, { id, name, ids: [] }]);
    return id;
  }, []);
  const renameInterceptSet = useCallback((id, name) => setInterceptSets((p) => p.map((s) => (s.id === id ? { ...s, name } : s))), []);
  const deleteInterceptSet = useCallback((id) => setInterceptSets((p) => p.filter((s) => s.id !== id)), []);
  const toggleInterceptInSet = useCallback((setId, interceptId) => {
    setInterceptSets((p) => p.map((s) => {
      if (s.id !== setId) return s;
      const ids = s.ids || [];
      return { ...s, ids: ids.includes(interceptId) ? ids.filter((x) => x !== interceptId) : [...ids, interceptId] };
    }));
  }, []);
  // Bulk add/remove for "everything currently filtered in the table" — picking 40 intercepts one click
  // at a time is the difference between a usable feature and one nobody uses.
  const setInterceptsInSet = useCallback((setId, interceptIds, member) => {
    setInterceptSets((p) => p.map((s) => {
      if (s.id !== setId) return s;
      const cur = new Set(s.ids || []);
      interceptIds.forEach((i) => (member ? cur.add(i) : cur.delete(i)));
      return { ...s, ids: Array.from(cur) };
    }));
  }, []);
  // TASKS.csv — cross-section contact drawing. Each entry is
  // {id, name, ax, ay, bx, by, azimuth, corridor, contacts: [{id, unit, color, points: [{l, z, x, y}]}]}
  // — `ax/ay/bx/by/corridor` are the section line/buffer (world coords, same as everywhere else in the
  // project), `contacts` are user-drawn interpreted lithological/other contacts on that section
  // (`l` = distance along the section line in meters, `z` = elevation, both real-world so they redraw
  // correctly regardless of which holes/layers happen to be visible on a later reopen; `x/y` are the
  // corresponding world easting/northing, kept for the eventual "match 3D surfaces to these 2D
  // contacts" follow-up the user asked for, so a contact point is already a usable 3D control point
  // without re-deriving it from `l`/the section line later). A section is auto-registered (via
  // upsertSection) the moment it's launched from ViewerModule's "Draw cross-section" tool, so drawn
  // contacts always have somewhere to persist to — see ViewerModule's launchSection/reopenSection.
  const [sections, setSections] = useBoxField(box, "sections", []);
  // TASKS.csv #240 — user report, real screenshot: a single "slice series (fence)" run against a
  // large voxel model produced 3144 individual sections, flooding the flat Cross-sections list (one
  // DOM row each) and giving no easy way to clear them out again. sectionGroups is a small parallel
  // list (mirroring layerGroups' own shape/reasoning) — a fence-series run creates ONE group entry
  // and tags every section it generates with that group's id, so ViewerModule's sidebar can render
  // one collapsed row per fence run instead of one row per section, and deleteSectionGroup can wipe
  // an entire run in one action instead of hundreds of individual deletes. A manually drawn section
  // (ViewerModule's "Draw cross-section" tool) has no groupId and still renders as its own row, same
  // as before this row existed.
  const [sectionGroups, setSectionGroups] = useBoxField(box, "sectionGroups", []);
  const upsertSection = useCallback((section) => {
    setSections((p) => {
      const i = p.findIndex((s) => s.id === section.id);
      if (i === -1) return [...p, section];
      const next = [...p]; next[i] = relinkSection({ ...next[i], ...section }); /* #5343 */
      return next;
    });
  }, []);
  const renameSection = useCallback((id, name) => setSections((p) => p.map((s) => s.id === id ? { ...s, name } : s)), []);
  const deleteSection = useCallback((id) => setSections((p) => p.filter((s) => s.id !== id)), []);
  // TASKS.csv #240 follow-up — user request: "edit a single section but also bulk edit a bunch of
  // sections and also bulk rename them." A single setSections pass over an id Set (not N individual
  // upsertSection calls looped from the caller) matters once a "bunch" can realistically mean an
  // entire fence-series group — see #240's own note on that scale (3144 sections from one run).
  const updateSections = useCallback((ids, patch) => {
    const idSet = new Set(ids);
    setSections((p) => p.map((s) => idSet.has(s.id) ? { ...s, ...patch } : s));
  }, []);
  // Numbered bulk rename (baseName -> "baseName 1", "baseName 2", ...) rather than assigning every
  // selected section the SAME literal name, which would make them indistinguishable in the list —
  // same numbering convention generateSliceSeries' own "Fence i/n (...)" names already use. `ids`
  // order (as passed by the caller, i.e. the order sections currently render in) decides the
  // numbering order.
  const renameSectionsBulk = useCallback((ids, baseName) => {
    const order = new Map(ids.map((id, i) => [id, i]));
    setSections((p) => p.map((s) => order.has(s.id) ? { ...s, name: `${baseName} ${order.get(s.id) + 1}` } : s));
  }, []);
  // TASKS.csv #3678 — sections along a bent line, their own list (lib/projectFields.js)
  const [bentSections, setBentSections] = useBoxField(box, "bentSections", []);
  const addSectionGroup = useCallback((name) => {
    const id = `sectgrp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSectionGroups((p) => [...p, { id, name }]);
    return id;
  }, []);
  const deleteSectionGroup = useCallback((id) => {
    setSections((p) => p.filter((s) => s.groupId !== id));
    setSectionGroups((p) => p.filter((g) => g.id !== id));
  }, []);
  const deleteAllSections = useCallback(() => { setSections([]); setSectionGroups([]); }, []);
  const setSectionContacts = useCallback((id, contacts) => {
    setSections((p) => p.map((s) => s.id === id ? relinkSection({ ...s, contacts }) : s)); // #5343 — from a window that may still show the line as it was
  }, []);
  // TASKS.csv #823 — a section's hole-label settings and dragged label positions ({ mode, leaders, offsets })
  const setSectionLabels = useCallback((id, labels) => {
    setSections((p) => p.map((s) => s.id === id ? { ...s, labels } : s));
    setBentSections((p) => (p.some((s) => s.id === id) ? p.map((s) => s.id === id ? { ...s, labels } : s) : p)); // #3678
  }, []);
  // Viewer UI state (layerVisible/categoryFilter/numericRange/legendOverride/visibleHoles/customVisible/
  // assayVisible/assayDisplayElement) is owned by ViewerModule but mirrored here (plain JSON, Sets ->
  // arrays) so it round-trips through save/open. `viewerUiStateSeq` bumps on newProject/openProject so
  // ViewerModule knows a fresh load happened and should re-hydrate (or reset to defaults) instead of
  // treating it as just another local edit.
  const [viewerUiState, setViewerUiState] = useBoxField(box, "viewerUiState", null);
  const [viewerUiStateSeq, setViewerUiStateSeq] = useState(0);

  // TASKS.csv #101 — which Viewport element (if any) the Layout page's grid overlay is bound to, plus
  // the desired real-world spacing in metres. Lives here (not as local LayoutModule state, which is
  // where gridMm/showGrid intentionally stay — see LayoutModule's own comment) because the Viewport
  // Enter/Refresh round-trip unmounts LayoutModule entirely (Layout and Viewer are never both
  // mounted), which would otherwise silently drop the binding on every refresh — exactly the
  // "doesn't automatically track a refreshed viewport" gap #101 was filed to close. Session-only
  // (not persisted with the project file), matching gridMm/showGrid.
  const [gridBoundViewportId, setGridBoundViewportId] = useState("");
  const [gridMeters, setGridMeters] = useState(100);

  // TASKS.csv #155 — "3D Modelling" promoted to its own top-level module (a peer of 3D View, not a
  // sub-tab inside it), which means ViewerModule now fully unmounts/remounts when switching between
  // the two (same as switching to Geochem and back already did) — camState (theta/phi/radius/target)
  // lives in a plain useRef inside ViewerModule for performance (updated many times per second while
  // dragging; putting it in React state would re-render on every drag frame), so it was always lost on
  // unmount. Mirrored here on UNMOUNT ONLY (not every drag frame — same "cheap, infrequent write"
  // discipline as viewerUiState above) so the camera survives a View<->Modelling round trip instead of
  // resetting to the default angle every time, which would make switching between them while working
  // genuinely annoying.
  const [lastCamState, setLastCamState] = useState(null);

  // ---- Saved "themes" (TASKS.csv #45) — named bundles of the viewer's full display state
  // (everything already in viewerUiState) PLUS a camera position, since a theme needs to reproduce
  // an exact view, not just layer visibility. Unlike viewerUiState (the viewer's *current* live
  // state, always overwritten), themes are a list the user explicitly saves/names/deletes, and they
  // persist in the project file independent of whatever the viewer happens to be showing right now.
  // Each theme: { id, name, layerVisible, categoryFilter, numericRange, legendOverride, visibleHoles,
  // customVisible, assayVisible, assayDisplayElement, gridConfig, camState: {theta,phi,radius,target:{x,y,z}} }
  const [themes, setThemes] = useBoxField(box, "themes", []);
  const addTheme = useCallback((theme) => {
    const id = `theme_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setThemes((p) => [...p, { ...theme, id }]);
    return id;
  }, []);
  const updateTheme = useCallback((id, patch) => setThemes((p) => p.map((t) => t.id === id ? { ...t, ...patch } : t)), []);
  const renameTheme = useCallback((id, name) => setThemes((p) => p.map((t) => t.id === id ? { ...t, name } : t)), []);
  const deleteTheme = useCallback((id) => setThemes((p) => p.filter((t) => t.id !== id)), []);

  // TASKS.csv #18 — saved layout templates. Same "explicitly saved, named list" pattern as themes
  // just above, but bundling a full snapshot of layoutElements instead of viewer display state — a
  // reusable page starting point (company letterhead + north arrow + scale bar + legend placement,
  // say) that a project can be seeded from without hand-rebuilding it every time.
  const [layoutTemplates, setLayoutTemplates] = useBoxField(box, "layoutTemplates", []);
  const addLayoutTemplate = useCallback((name, elements, format = null) => { // format: TASKS.csv #1868 / #1487 — the paper size and orientation it was made at
    const id = `layouttpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLayoutTemplates((p) => [...p, { id, name, elements, ...(format ? { format } : {}) }]);
    return id;
  }, []);
  const renameLayoutTemplate = useCallback((id, name) => setLayoutTemplates((p) => p.map((t) => t.id === id ? { ...t, name } : t)), []);
  const deleteLayoutTemplate = useCallback((id) => setLayoutTemplates((p) => p.filter((t) => t.id !== id)), []);

  // ---- Raster drapes (TASKS.csv #24) — GeoTIFF (and eventually other grid) imports, drape onto the
  // 3D plan view as a textured plane at a chosen elevation. Parsing happens in the Geophysics module
  // (src/lib/raster.js); the store just holds the result: a PNG data URL (already downsampled/
  // colour-mapped client-side — keeps a big source GeoTIFF from bloating every project save) plus the
  // raster's real-world bounding box, so ViewerModule can position/size the plane without needing to
  // touch the original GeoTIFF again. Each: { id, name, bbox:[xmin,ymin,xmax,ymax], elevation, opacity,
  // visible, dataUrl, drapeMode }. drapeMode (TASKS.csv #81) is "flat" (default — a plane at
  // `elevation`, the original #24 behavior) or "terrain" (conform to the loaded `terrain` surface
  // below instead, ignoring `elevation`; only meaningful once a terrain surface actually exists).
  const [rasters, setRasters] = useBoxField(box, "rasters", []);
  const terrainRef = useRef(null); // #1761 — filled once the terrain state is declared below
  // TASKS.csv #3854 — the data credit on every page added (addLayoutPages below, and a viewport's own new page). Its code (lib/credits.js, lib/creditLine.js)
  // is loaded just after startup, not in the startup bundle (it put 6.7 kB there): a page added before it arrives gets the credit as soon as it does.
  // TASKS.csv #5487 — a write the store makes itself after a load goes into the project it was asked in: another shown by then, it goes late
  const afterLoad = (load, name, write) => {
    const key = projectKeyRef.current, visit = box.into?.visit || (lateRef.current.visit?.key === key ? lateRef.current.visit : { key, left: null, said: new Set() });
    return load().then((m) => (projectKeyRef.current === visit.key ? write(m) : onStaleRef.current(name, visit, write, [m])));
  };
  const onStaleRef = useRef(null);
  const creditModRef = useRef(null), creditStateRef = useRef({ terrain: null, rasters: [], dataCredit: "" }); // the state: filled further down
  const loadCreditMod = () => (creditModRef.current ? Promise.resolve(creditModRef.current)
    : Promise.all([import("./credits.js"), import("./creditLine.js")]).then(([c, l]) => (creditModRef.current = { projectCredits: c.projectCredits, withCreditPages: l.withCreditPages })));
  // the pages, each given the {credits} text when the project has a credit and the page does not print one; null while the code is not here yet
  const creditedNow = (pages) => { const m = creditModRef.current; if (!m) return null; const st = creditStateRef.current; return m.withCreditPages(pages, m.projectCredits(st.terrain, st.rasters, st.dataCredit) || false); };
  // TASKS.csv #3935 — a system refresh, not an undo step: the undo watcher writes the credit into every step holding these pages (creditRefreshIds)
  const creditRefreshIds = useRef(null);
  const creditLater = (ids) => afterLoad(loadCreditMod, "addLayoutPages", () => { if (!box.into) creditRefreshIds.current = ids; setLayoutPages((pgs) => pgs.map((pg) => (ids.includes(pg.id) ? creditedNow([pg])[0] : pg))); }).catch(() => { /* the export still warns of a page with no credit (#3636) */ });
  useEffect(() => { loadCreditMod().catch(() => {}); }, []);
  // TASKS.csv #5974 — a second raster of one name gets " (2)", whichever tool adds it. Only here: a project's own names stay as it was saved. In the updater, so it is counted
  // among the rasters of the project it lands in, after the ones added or removed just before it. freeRasterName: the name it will get, for a tool's message
  const freeRasterName = useCallback((name) => uniqueName(name, creditStateRef.current.rasters.map((r) => r.name)), []);
  const addRaster = useCallback((raster) => {
    const id = `raster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    // TASKS.csv #1761 (review #1645, Copley) — with a terrain loaded a new raster drapes on it unless the caller says otherwise (a
    // depth slice or a grid at its own elevation passes drapeMode: "flat"); it came in flat at the collar elevation, the ground through it
    // TASKS.csv #4176 — flat only because no terrain is loaded yet (the caller chose nothing): drapeAuto, so a terrain added later drapes it (addTerrain)
    setRasters((p) => [...p, { opacity: raster?.scene || /^(Sentinel-2|NAIP)\b/.test(String(raster?.name || "")) ? 0.6 /* #5706: a satellite picture (fetchAreas.isSatelliteRaster) leaves the drilling under it visible */ : 0.85, visible: true, drapeMode: terrainRef.current ? "terrain" : "flat", ...(!terrainRef.current && raster?.drapeMode == null ? { drapeAuto: true } : {}), ...raster, id, ...(raster?.name ? { name: uniqueName(raster.name, p.map((r) => r.name)) } : {}) /* #5974 */ }]);
    return id;
  }, []);
  const updateRaster = useCallback((id, patch, { derived = false } = {}) => setRasters((p) => { const next = p.map((r) => { if (r.id !== id) return r; const n = { ...r, ...patch }; if ("drapeMode" in patch || "elevation" in patch) delete n.drapeAuto; return n; }); if (derived) derivedFrom.current.set(next, p); return next; }), []); // #4176 — a user's own drape / elevation is kept
  const removeRaster = useCallback((id) => setRasters((p) => p.filter((r) => r.id !== id)), []);
  // TASKS.csv #2853 — a raster moved one place in the list (the Maps plan draws them in this order, the last on top)
  const moveRaster = useCallback((id, step) => setRasters((p) => { const i = p.findIndex((r) => r.id === id), j = i + step; if (i < 0 || j < 0 || j >= p.length) return p; const q = [...p]; [q[i], q[j]] = [q[j], q[i]]; return q; }), []);

  // ---- Boundary polylines (Geosoft .ply import, src/lib/geosoft.js) — same list-of-objects shape as
  // `rasters` above, since boundaries are the same kind of thing (an imported overlay with visibility/
  // color/elevation controls, not tied to a drillhole). Each: { id, name, polylines: {x,y}[][] (one
  // or more closed loops — multi-part boundaries are real, see qcbound.ply-style samples), color,
  // elevation, visible, drapeMode }. drapeMode mirrors rasters' "flat"/"terrain" (#81) — a boundary
  // more often wants to sit ON the ground than a raster drape does, but "flat" stays the default for
  // consistency with every other importer in the app.
  const [boundaries, setBoundaries] = useBoxField(box, "boundaries", []);
  const addBoundary = useCallback((boundary) => {
    const id = `boundary_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setBoundaries((p) => [...p, { color: "#e2a63c", opacity: 1, elevation: 0, visible: true, drapeMode: "flat", ...boundary, id }]);
    return id;
  }, []);
  const updateBoundary = useCallback((id, patch) => setBoundaries((p) => p.map((b) => b.id === id ? { ...b, ...patch } : b)), []);
  const removeBoundary = useCallback((id) => setBoundaries((p) => p.filter((b) => b.id !== id)), []);

  // ---- Map layers (TASKS.csv #316) — imported GIS vector layers (GeoPackage/shapefile polygons, lines,
  // points) with an attribute-driven categorical style, draped on the terrain. Unlike `boundaries` (an
  // outline in one colour, attributes thrown away) a map layer keeps every ring/part and every
  // attribute, because the style, the legend and the contact extraction used to project mapped geology
  // underground (#318) all need them. Each: { id, name, sourceName, geomType, features: [{ parts:
  // [[[x,y],...],...], attributes }], fields, bbox, styleField, categories: [{ value, label, color,
  // outline, visible, count }], opacity, visible, drapeMode: "terrain"|"flat", elevation, showOutlines,
  // sourceEpsg, reprojected }. Coordinates are project-CRS, rounded to 1 cm at import (mapLayers.js).
  // Same persistence treatment as rasters: saved/autosaved, NOT in the undo snapshot (a 100-polygon map
  // is thousands of vertices, and undo JSON-compares its tracked fields on every edit).
  const [mapLayers, setMapLayers] = useBoxField(box, "mapLayers", []);
  // TASKS.csv #1438 (review #1352) — with no terrain a map is drawn flat at its elevation, which was 0 m: on Silvertip 1,400 m
  // under the collars. A new map starts at the median collar elevation (else the surface samples'); the card's Elev. changes it.
  // TASKS.csv #1823 (review #1646, Kodiak) — with no collars, the top of the block models under the layer's box (the median rock-chip
  // elevation put Kodiak's test polygons 160-320 m inside the IP block), else the surface samples (lib/drapeElevation.js)
  const groundRef = useRef({}); // filled below, once voxelModels is declared
  const addMapLayer = useCallback((layer) => {
    const id = `maplayer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const ground = Math.round(defaultDrapeElevation({ ...groundRef.current, bbox: layer.bbox || null }).z);
    setMapLayers((p) => [...p, { opacity: 0.6, visible: true, drapeMode: "terrain", elevation: ground, showOutlines: true, ...layer, id }]);
    return id;
  }, []);
  const updateMapLayer = useCallback((id, patch) => setMapLayers((p) => p.map((l) => l.id === id ? { ...l, ...(typeof patch === "function" ? patch(l) : patch) } : l)), []);
  const removeMapLayer = useCallback((id) => setMapLayers((p) => p.filter((l) => l.id !== id)), []);

  // ---- Surface structural measurements (TASKS.csv #317) — outcrop strike/dip picks with real map
  // coordinates. Deliberately NOT the downhole `structure` layer (that is keyed by hole_id + depth and
  // desurveyed onto a trace) and NOT fieldStructuralRefs (#256's location-less reference library). One
  // entry per imported file: { id, name, visible, size, snapToTerrain, rows: [{ x, y, z|null, dip, dipDir,
  // strike, type, cls, comment }] }. z is null where the file had no elevation; the renderer then sits
  // the symbol on the terrain.
  const [surfaceStructures, setSurfaceStructures] = useBoxField(box, "surfaceStructures", []);
  const addSurfaceStructureSet = useCallback((set) => {
    const id = `surfstruct_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSurfaceStructures((p) => [...p, { visible: true, size: 25, snapToTerrain: true, ...set, id }]);
    return id;
  }, []);
  const updateSurfaceStructureSet = useCallback((id, patch) => setSurfaceStructures((p) => p.map((s) => s.id === id ? { ...s, ...patch } : s)), []);
  const removeSurfaceStructureSet = useCallback((id) => setSurfaceStructures((p) => p.filter((s) => s.id !== id)), []);

  // TASKS.csv — "we need to find a way to calculate the beta angle for non-oriented drilling based on
  // field structural measurements." A small reusable library of surface/outcrop structural readings
  // (known true dip/dip-direction), independent of any specific drillhole or core interval — the
  // CoreOrientationCalculator picks from these as the "known" attitude it calibrates a non-oriented
  // core run's rotational offset against. { id, label, dipDirDeg, dipDeg, notes }.
  const [fieldStructuralRefs, setFieldStructuralRefs] = useBoxField(box, "fieldStructuralRefs", []);
  const addFieldRef = useCallback((ref) => {
    const id = `fieldref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setFieldStructuralRefs((p) => [...p, { label: "", dipDirDeg: 0, dipDeg: 0, notes: "", ...ref, id }]);
    return id;
  }, []);
  const removeFieldRef = useCallback((id) => setFieldStructuralRefs((p) => p.filter((r) => r.id !== id)), []);

  // TASKS.csv #176 — lithology groups for implicit modelling. Matt: "sometimes a basalt can be logged
  // as andesite in one hole, or a siltstone can be logged as greywacke ... The user should be able to
  // create groups where they can pull lithologies into them and create surfaces for them." A group
  // maps several raw litho CODE strings to one modelled unit, so ViewerModule's gatherLithoSurfaceSpec
  // can match any interval whose code is IN the group instead of exact-string-equal to one code.
  // { id, name, color, codes: string[] }. Persisted with the project (a grouping decision is project
  // data, not a personal UI preference) but deliberately NOT undo-tracked — same precedent as
  // fieldStructuralRefs just above: rarely-edited reference data, not frequently-edited geometry.
  // `color` is the group's own surface/legend color; raw intervals keep their per-code colors in 3D
  // (grouping is a modelling-input convenience, not a recolor of the raw log).
  const [lithoGroups, setLithoGroups] = useBoxField(box, "lithoGroups", []);
  // TASKS.csv #451 — per-survey metadata for geophys_pts, keyed by the survey's _src: { method, units, zMeaning }
  const [geophysSurveys, setGeophysSurveys] = useBoxField(box, "geophysSurveys", {});
  const updateGeophysSurvey = useCallback((key, patch) => setGeophysSurveys((p) => ({ ...p, [key]: { ...(p[key] || {}), ...patch } })), []);
  // TASKS.csv #400 — certified values per standard (CRM) and element, from its certificate: {[std]: {[symbol]: {mean, sd}}}
  const [crmCertificates, setCrmCertificates] = useBoxField(box, "crmCertificates", {});
  const setCrmCertificate = useCallback((std, symbol, cert) => setCrmCertificates((p) => ({ ...p, [std]: { ...(p[std] || {}), [symbol]: cert } })), []);
  // TASKS.csv #322 — DC/IP survey lines kept in the project: { id, name, readings, rho, ip, line, opts, savedAt, section? }.
  // Upserted by name, so re-importing or re-inverting a line replaces its entry rather than piling up copies.
  const [dcipLines, setDcipLines] = useBoxField(box, "dcipLines", []);
  const saveDcipLine = useCallback((entry) => setDcipLines((p) => {
    const i = p.findIndex((l) => l.name === entry.name);
    if (i < 0) return [...p, { id: newDcipLineId(), ...entry }];
    const next = p.slice(); next[i] = mergeSavedLine(p[i], entry); return next; // #4973
  }), []);
  const removeDcipLine = useCallback((id) => setDcipLines((p) => p.filter((l) => l.id !== id)), []);
  // TASKS.csv #4816 — a finished run's section, to the line it was run on. -> false when that line is gone or holds other readings
  const dcipLinesRef = useRef(dcipLines);
  dcipLinesRef.current = dcipLines;
  const attachDcipSection = useCallback((id, same, section) => {
    if (!attachTo(dcipLinesRef.current, id, same, section)) return false;
    setDcipLines((p) => attachTo(p, id, same, section) || p);
    return true;
  }, []);
  // TASKS.csv #503 — AI / CCPI least-altered boxes + protolith map (null = provisional defaults)
  const [alterationBoxes, setAlterationBoxes] = useBoxField(box, "alterationBoxes", null);
  // TASKS.csv #599 — modelling codes ({ codes, assign, ties }, see lib/modellingCodes.js)
  const [modellingCodes, setModellingCodes] = useBoxField(box, "modellingCodes", { codes: [], assign: {}, ties: [] });
  // TASKS.csv #650 — named structural trends + which one each model uses (see lib/projectFields.js)
  const [structuralTrends, setStructuralTrends] = useBoxField(box, "structuralTrends", { trends: [], use: {} });
  const [modelGuide, setModelGuide] = useBoxField(box, "modelGuide", emptyGuide); // TASKS.csv #4032 — the guide's place (view: saved, no Undo step, no unsaved prompt)
  const guideSet = useMemo(() => guideSetters(setModelGuide), []);
  const [interpretations, setInterpretations] = useBoxField(box, "interpretations", null); // TASKS.csv #5301 — null until the first Duplicate (lib/interpretations.js)
  const [stratStack, setStratStack] = useBoxField(box, "stratStack", emptyStack); // TASKS.csv #4025 — the Strat. stack: { units, breaks } (lib/stratStack.js)
  const [explicitSurfaces, setExplicitSurfaces] = useBoxField(box, "explicitSurfaces", []); // TASKS.csv #811
  const addLithoGroup = useCallback((group) => {
    const id = `lgrp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLithoGroups((p) => [...p, { name: "Group", color: nextGroupColour(p, group?.name), codes: [], ...group, id }]); // #1377
    return id;
  }, []);
  // TASKS.csv #1685 — a code belongs to one group: codes given to this group leave every other group
  const updateLithoGroup = useCallback((id, patch) => setLithoGroups((p) => { const base = patch.codes ? withGroupCodes(p, id, patch.codes) : p; return base.map((g) => (g.id === id ? { ...g, ...patch } : g)); }), []);
  const removeLithoGroup = useCallback((id) => setLithoGroups((p) => p.filter((g) => g.id !== id)), []);

  // ---- OMF objects (TASKS.csv — Open Mining Format import, src/lib/omf.js) — same list-of-objects
  // shape as `boundaries`/`rasters` above (an imported overlay, not tied to a drillhole), covering
  // whatever mix of point/line/surface elements a single .omf project actually contained. Each:
  // { id, name, kind: "points"|"lines"|"surface", description, color, vertices (flat Float64Array-ish
  // [x,y,z,...] in world coords), segments (kind="lines" only, flat [i0,j0,i1,j1,...] vertex-index
  // pairs), triangles (kind="surface" only, flat [i0,j0,k0,...] vertex-index triples), attributes
  // ([{name,location,kind,values,min,max}], see omf.js), visible }. Volume elements (block models) go
  // through the existing voxelModels list instead (addVoxelModel) — no new shape needed there, since
  // an OMF tensor grid + a chosen numeric cell attribute is exactly the same {x,y,z,dx,dy,dz,value}
  // cell shape the UBC/CSV voxel importers already produce.
  const [omfObjects, setOmfObjects] = useBoxField(box, "omfObjects", []);
  const addOmfObject = useCallback((obj) => {
    const id = `omf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setOmfObjects((p) => [...p, { color: "#5a9bd4", visible: true, ...obj, id }]);
    return id;
  }, []);
  const updateOmfObject = useCallback((id, patch) => setOmfObjects((p) => p.map((o) => o.id === id ? { ...o, ...patch } : o)), []);
  const removeOmfObject = useCallback((id) => setOmfObjects((p) => p.filter((o) => o.id !== id)), []);

  // ---- Terrain surface (TASKS.csv #77) — one SRTM/DEM-derived heightfield per project (not a list —
  // draping multiple overlapping DEMs is an edge case not worth the extra UI for a first pass).
  // Parsing (src/lib/raster.js parseDEM) keeps the raw elevation grid rather than baking a texture,
  // since ViewerModule needs real per-vertex heights to build actual terrain geometry, not a flat
  // colour-mapped plane like raster drapes (#24). { id, name, bbox:[xmin,ymin,xmax,ymax], gridW, gridH,
  // elevations: number[] (row-major, row 0 = bbox's north/ymax edge), visible, opacity, color }.
  const [terrain, setTerrain] = useBoxField(box, "terrain", null);
  terrainRef.current = terrain; // TASKS.csv #1761 — read by addRaster
  const addTerrain = useCallback((t) => {
    const id = `terrain_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setTerrain({ visible: true, opacity: 1, ...t, id }); // TASKS.csv #3947 — no colour: drawn in the default (lib/terrainColour.js), which can follow the app
    // TASKS.csv #4176 (Kendal review) — rasters imported before the terrain stayed a flat sheet at one RL through the hills, while a raster imported after it drapes itself (#1761). Those still at that default and overlapping the terrain are draped now, in the same
    // update (one undo step); drapedWith names the terrain so the 3D view can say which were draped.
    setRasters((p) => (p.some((r) => r.drapeAuto && rasterOverlaps(r.bbox, t?.bbox)) ? p.map((r) => { if (!r.drapeAuto || !rasterOverlaps(r.bbox, t?.bbox)) return r; const { drapeAuto: _a, ...rest } = r; return { ...rest, drapeMode: "terrain", drapedWith: id }; }) : p));
    return id;
  }, []);
  const updateTerrain = useCallback((patch, { derived = false } = {}) => setTerrain((p) => { if (!p) return p; const next = { ...p, ...patch }; if (derived) derivedFrom.current.set(next, p); return next; }), []);
  const removeTerrain = useCallback(() => setTerrain(null), []);

  // TASKS.csv #122 — graduated/classed symbology for the geophysics point cloud (layers.geophys_pts),
  // which previously only had a fixed 2-color magColor gradient with no way to pick class breaks
  // (equal interval/quantile) or an adjustable palette — unlike voxel models, which already got this
  // (VoxelLegendEditor in GeophysicsModule.jsx, driven by model.stops/model.colorMode). geophys_pts is
  // a single flat layer (not a list of models each with their own slot), so its classification config
  // lives here as its own small set of fields instead of on a per-item object. min/max default to null
  // (meaning "derive from the live data", same behavior as before this existed) until the user
  // explicitly overrides them via the same Range inputs VoxelLegendEditor already provides.
  const [geophysPtsStops, setGeophysPtsStops] = useBoxField(box, "geophysPtsStops", []);
  const [geophysPtsColorMode, setGeophysPtsColorMode] = useBoxField(box, "geophysPtsColorMode", "continuous");
  const [geophysPtsMin, setGeophysPtsMin] = useBoxField(box, "geophysPtsMin", null);
  const [geophysPtsMax, setGeophysPtsMax] = useBoxField(box, "geophysPtsMax", null);

  // ---- Voxel / block models (TASKS.csv #27/#28) — UBC-GIF mesh+model imports and block-model CSV
  // imports (src/lib/voxel.js) both land here as the same shape: a flat list of world-space cells
  // {x,y,z (center), dx,dy,dz, value}, plus display state. A list (not a single slot like `terrain`)
  // since — unlike terrain, where draping more than one heightfield is a genuine edge case — having
  // both an inversion model and a separate block model loaded at once is a completely ordinary
  // working setup. Deliberately NOT included in the undo-tracked snapshot below or in
  // snapshotCurrentPayload's dirty-detection scope: a real mesh import can be tens of thousands of
  // cells, and undo's change-detection does a JSON.stringify comparison on every tracked field on
  // every relevant edit — including a model that size in that comparison would make routine unrelated
  // edits (moving a Layout element, say) noticeably slower. Voxel models still save/load with the
  // project like everything else; they just don't participate in Ctrl+Z or the tab "unsaved changes"
  // dot, the same documented tradeoff themes/dbConnections/layoutTemplates already accept.
  const [voxelModels, setVoxelModels] = useBoxField(box, "voxelModels", []);
  groundRef.current = { collars, surfaceSamples, voxelModels }; // TASKS.csv #1823 — read by addMapLayer
  // TASKS.csv #400 — collar hole ids are real drillholes: the QAQC classifier must never read one as a QC
  // insert because of its name ("BLK-22-01").
  useMemo(() => setKnownHoleIds(new Set((collars || []).map((c) => c.hole_id))), [collars]); // during render (#4720): the memos of this render read it
  const assaysView = useRef({}); // #4720
  setQcByName(project?.qcByName !== false); // TASKS.csv #4115 — during render, not in an effect: the memos of this render read it (idempotent: a module flag set to the same value)
  // Perf fix (user report: importing a real ~200,000-cell OMF block model froze the 3D view for a long
  // time). A 0.85 default opacity forces THREE's `transparent: true` blending path on the whole
  // InstancedMesh — every semi-transparent instance needs depth-sorted alpha blending instead of the
  // much cheaper opaque/depth-tested path, and with a large real-world block model (tens to low
  // hundreds of thousands of overlapping instances) that's a genuine GPU cost, not just cosmetic.
  // Defaulting new models to fully opaque (1) keeps them on the fast path out of the box; a user who
  // specifically wants to see through the model can still lower the opacity slider themselves and
  // accept that cost intentionally, rather than it being silently on for every import.
  // #466 — the defaults a new voxel model gets, shared by addVoxelModel and addVoxelModelToTab.
  const prepareVoxelModel = (model) => {
    const id = `voxel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const { min, max } = model.cells.length
      ? model.cells.reduce((acc, c) => ({ min: Math.min(acc.min, c.value), max: Math.max(acc.max, c.value) }), { min: Infinity, max: -Infinity })
      : { min: 0, max: 1 };
    return { visible: true, opacity: 1, threshold: min, rangeMax: max, min, max, ...model, id };
  };
  const addVoxelModel = useCallback((model, back) => { // back: its own id, a removed one put back (#5322)
    const id = back || `voxel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const { min, max } = model.cells.length
      ? model.cells.reduce((acc, c) => ({ min: Math.min(acc.min, c.value), max: Math.max(acc.max, c.value) }), { min: Infinity, max: -Infinity })
      : { min: 0, max: 1 };
    // TASKS.csv #188 — rangeMax is the upper-bound counterpart to `threshold` (the pre-existing
    // lower bound), letting the Targeting module isolate a value BAND (e.g. "IP high" or "mag low"),
    // not just cut off everything below one number. Defaults to `max` (i.e. unbounded/no filtering)
    // so every model still shows fully until a user explicitly narrows it — same backward-compatible
    // default the rest of this object's fields already follow.
    // TASKS.csv #1930 — two estimates with the same settings (one clipped to the ground, one not) got one name, and every
    // picker and pit name after them could not tell them apart: a repeated name takes a (2), (3) ... suffix
    setVoxelModels((p) => { const taken = new Set(p.map((v) => v.name)); let name = model.name, k = 2; while (name && taken.has(name)) name = `${model.name} (${k++})`; return [...p, { visible: true, opacity: 1, threshold: min, rangeMax: max, min, max, ...model, id, name }]; });
    return id;
  }, []);
  // TASKS.csv #466 — a finished job's block model goes to the project that STARTED it: live if that project
  // is still open, into its stored payload (marked unsaved) if it is a background tab. Returns where it
  // went: "active" | "tab" | "gone" (that tab was closed or its project replaced — the caller says so).
  const addVoxelModelToTab = useLatestCallback((tok, model) => {
    // refs read at CALL time (declared further down the provider; a deps-array reference would hit the TDZ)
    if (tok?.key) { // TASKS.csv #3953 — by the project's key: the tab holding that project, wherever it is now
      if (tok.key === projectKeyRef.current) { addVoxelModel(model); return "active"; }
      const tabId = [...tabKeysRef.current].find(([id, k]) => k === tok.key && id !== activeTabIdRef.current)?.[0];
      if (!tabId || !autosaveTabsRef.current.workspaceTabs.some((t) => t.id === tabId && t.payload)) return "gone";
      noteEdit(tabId); // #4639 — a save of that tab still running does not hold this model
      setWorkspaceTabs((prev) => prev.map((t) => (t.id === tabId && t.payload ? { ...t, dirty: true, payload: { ...t.payload, voxelModels: [...(t.payload.voxelModels || []), prepareVoxelModel(model)] } } : t)));
      return "tab";
    }
    if (tok && tok.tabId === activeTabIdRef.current && tok.seq === projectSeqRef.current) { addVoxelModel(model); return "active"; }
    const exists = autosaveTabsRef.current.workspaceTabs.some((t) => t.id === tok?.tabId && t.payload);
    if (!exists || tok.tabId === activeTabIdRef.current) return "gone"; // same tab but a different project now
    noteEdit(tok.tabId); // #4639
    setWorkspaceTabs((prev) => prev.map((t) => (t.id === tok.tabId && t.payload ? { ...t, dirty: true, payload: { ...t.payload, voxelModels: [...(t.payload.voxelModels || []), prepareVoxelModel(model)] } } : t)));
    return "tab";
  });
  const updateVoxelModel = useCallback((id, patch) => setVoxelModels((p) => p.map((v) => (v.id === id ? { ...v, ...patch } : v))), []);
  const removeVoxelModel = useCallback((id) => setVoxelModels((p) => p.filter((v) => v.id !== id)), []);

  // ---- Generated implicit surfaces (TASKS.csv #52 — "persist a generated implicit surface (mesh +
  // the params that produced it) in the project file"). Until this existed, EVERY modelling result was
  // session-only: ViewerModule.jsx held `implicitSurfaces` in plain component state and the three.js
  // meshes in a ref, so closing the app threw away every surface, its declared #83 type/relationships,
  // its #89 domain, and the #269/#270 `params` provenance block. That is what made the QP-review
  // finding behind #271/#270 unfixable in principle: a tonnage reported off a grade shell could not be
  // reproduced after a restart because neither the shell nor the parameters that produced it survived.
  //
  // SHAPE: { id, name, visible, type, relationships[], params, density, closure, color, opacity,
  //          vertexCount, faceCount, vertices: [x,y,z, ...], indices: [i,j,k, ...] }
  //
  // COORDINATES ARE WORLD (project CRS easting/northing/elevation), NOT scene space. Scene space is
  // relative to ViewerModule's originRef, which is derived from whatever collars are loaded — a
  // surface saved in scene coordinates would silently shift if the collar set ever changed between
  // save and reload. meshExport.js's sceneVertsToWorld/its documented inverse (already used by the
  // #148 solid importer) is the single conversion both directions go through.
  //
  // SIZE COST OF THE .geostrix.json — the thing that made this worth thinking about rather than just
  // doing. A mesh is by far the largest single object this file has ever carried per item: a typical
  // GemPy contact is ~500-3,000 vertices, but a marching-cubes grade shell or alteration halo at a
  // realistic cell size runs to tens of thousands, and an imported (#148) pit shell can be more. Three
  // decisions keep that in hand, in descending order of how much they save:
  //   1. VERTICES ARE ROUNDED TO 2 DECIMAL PLACES (1 cm). A raw double serialises as up to ~19 chars
  //      ("484512.3999999999"); 1 cm precision is already an order of magnitude finer than the
  //      drillhole survey data any of these surfaces are interpolated from, so this loses nothing real
  //      and roughly halves the mesh's share of the file.
  //   2. NORMALS ARE NOT SAVED — they are recomputed with computeVertexNormals() on load, which is
  //      exact for a triangle soup and costs nothing measurable.
  //   3. NOT INCLUDED IN THE UNDO SNAPSHOT (same exclusion as voxelModels/rasters/terrain, and for the
  //      same measured reason — undo deep-compares its tracked fields by JSON.stringify on every
  //      edit). Surfaces still save/load and autosave exactly like everything else; they just don't
  //      participate in Ctrl+Z or the tab dirty dot.
  // What was deliberately NOT done: compressing the mesh, or spilling it to a sidecar file next to the
  // project. Both break the single-file-project property that makes a .geostrix.json easy to email to
  // a colleague or attach to an assessment report, and the measured cost doesn't justify it — see this
  // row's TASKS.csv notes for the actual byte counts.
  const [generatedSurfaces, setGeneratedSurfaces] = useBoxField(box, "generatedSurfaces", []);
  const [surfaceIds, setSurfaceIds] = useState([]); // TASKS.csv #3494 (#3082) — the ids of the model surfaces, so Undo / Redo can take one away or bring it back (the meshes stay in ViewerModule)
  // TASKS.csv #89's own note deferred domain persistence to #52 ("a domain referencing a fault by id
  // can't outlive a session regardless" while surfaces themselves weren't saved). Now that surfaces
  // persist, their ids are stable across a save/reload, so the domains that reference them can persist
  // too. Small (a handful of named partitions), but kept beside generatedSurfaces because it is
  // meaningless without them.
  const [modelDomains, setModelDomains] = useBoxField(box, "modelDomains", []);

  // TASKS.csv #188 — drillhole planning / targeting module. Planned holes are just a collar + a
  // straight-line design orientation (azimuth/dip/length) — no downhole survey exists yet since
  // they haven't been drilled — kept as its own small list rather than shoehorned into `collars`/
  // `survey` (which represent real, drilled holes with actual survey shots) so the two concepts
  // never get mixed up in an export or a hole count. Small list (planning a program is realistically
  // tens of holes, not the tens-of-thousands scale voxelModels has to worry about), so unlike
  // voxelModels this DOES participate in undo/redo and the tab-dirty indicator — see undoSnapshot/
  // applySnapshot/the undo-tracking effect below, where it's added alongside `sections` (another
  // small user-authored list).
  const [plannedHoles, setPlannedHoles] = useBoxField(box, "plannedHoles", []);
  const [designLines, setDesignLines] = useBoxField(box, "designLines", []); // TASKS.csv #1342
  const [designStrings, setDesignStrings] = useBoxField(box, "designStrings", []); // TASKS.csv #1876
  const addPlannedHole = useCallback((hole) => {
    const id = `plan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setPlannedHoles((p) => [...p, { name: `PLAN-${p.length + 1}`, x: 0, y: 0, z: 0, azimuth: 0, dip: -60, length: 100, notes: "", ...hole, id }]);
    return id;
  }, []);
  const updatePlannedHole = useCallback((id, patch) => setPlannedHoles((p) => p.map((h) => (h.id === id ? { ...h, ...patch } : h))), []);
  const updatePlannedHoles = useCallback((patches) => setPlannedHoles((p) => applyHolePatches(p, patches)), []); // #5170: many holes, one update, one pass
  const removePlannedHole = useCallback((id) => setPlannedHoles((p) => p.filter((h) => h.id !== id)), []);

  // User question after the coarsening budget (voxel.js's MAX_CELLS) was lowered for this sandbox's
  // software-rendered GPU: "do you think we can increase the 100,000 3d budget? Is it gonna make
  // GeoStrix crash?" MAX_CELLS was picked from THIS sandbox's own render-time measurements (no real
  // GPU here — SwiftShader software WebGL), which may not reflect Matt's actual hardware at all, so
  // hand-picking a single new hardcoded number for everyone would just be guessing again. Instead this
  // makes the budget a user setting (defaults to voxel.js's own MAX_CELLS, persisted with the rest of
  // the project) — GeophysicsModule's import panel exposes it with a plain-language explanation of the
  // tradeoff, so Matt can raise it and see for himself how his own machine handles it, and lower it
  // again if a particular import is sluggish, rather than the app enforcing one guess as a hard limit.
  const [voxelCellBudget, setVoxelCellBudget] = useState(() => readCellBudget()); // null = voxel.js's own MAX_CELLS default; remembered on this computer: TASKS.csv #1970
  useEffect(() => { saveCellBudget(voxelCellBudget); }, [voxelCellBudget]);

  // ---- Named layer groups (TASKS.csv #76) — purely organizational: an ordered list of layer keys
  // (litho/alt/vein/.../geophys_pts — the same keys LAYER_META and the sidebar's LayerRow loop use)
  // under a user-given name, so a project with many imported layers can be folded into logical
  // sections (e.g. by drilling campaign or by property) instead of one long flat list. A layer can
  // belong to at most one group; ungrouped layers keep showing in the sidebar's default ungrouped
  // section. Grouping by individual imported CSV (_src) rather than whole layer-type was considered
  // and is more powerful, but a bigger lift (see #76's TASKS.csv note) — this is the v1 scope.
  // Each: { id, name, keys: string[], collapsed }.
  const [layerGroups, setLayerGroups] = useBoxField(box, "layerGroups", []);
  const addLayerGroup = useCallback((name) => {
    const id = `lgroup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLayerGroups((p) => [...p, { id, name: name || "New group", keys: [], collapsed: false }]);
    return id;
  }, []);
  const renameLayerGroup = useCallback((id, name) => setLayerGroups((p) => p.map((g) => g.id === id ? { ...g, name } : g)), []);
  const deleteLayerGroup = useCallback((id) => setLayerGroups((p) => p.filter((g) => g.id !== id)), []);
  const toggleLayerGroupCollapsed = useCallback((id) => setLayerGroups((p) => p.map((g) => g.id === id ? { ...g, collapsed: !g.collapsed } : g)), []);
  // Moves a layer key into group `groupId` (removing it from whichever group it was in, if any) —
  // pass groupId null to just remove it from its current group (back to ungrouped).
  const setLayerGroupFor = useCallback((key, groupId) => {
    setLayerGroups((p) => p.map((g) => {
      const keys = g.keys.filter((k) => k !== key);
      return g.id === groupId ? { ...g, keys: [...keys, key] } : { ...g, keys };
    }));
  }, []);

  // ---- Layout pages (TASKS.csv #68, extended by #69) — see DEFAULT_LAYOUT_ELEMENTS in projectFields.js for
  // why page content lives here instead of in LayoutModule's own state. #69 added multiple named pages
  // per project; `layoutPages` is the real persisted state, `layoutElements`/`setLayoutElements` below
  // are kept as derived accessors bound to whichever page is currently active, so every existing call
  // site (LayoutModule.jsx, the viewport-render-result effect further down, undo, save/load…) that
  // already reads/writes "layoutElements" as a single flat array needed ZERO changes — they're just
  // reading/writing through to the active page's elements now instead of one global array.
  // switchLayoutPage/addLayoutPage/renameLayoutPage/deleteLayoutPage are defined further down (after
  // the undo history, which they use — see that section for why).
  const [layoutPages, setLayoutPages] = useBoxField(box, "layoutPages", [{ id: "page_initial", name: "Page 1", elements: DEFAULT_LAYOUT_ELEMENTS }]);
  const [activeLayoutPageId, setActiveLayoutPageId] = useBoxField(box, "activeLayoutPageId", "page_initial");
  const layoutElements = layoutPages.find((p) => p.id === activeLayoutPageId)?.elements || [];
  const setLayoutElements = useLatestCallback((updater) => {
    const at = liveRef.current.activeLayoutPageId; // #5487 — not the render's: a late write is another project's
    setLayoutPages((pages) => pages.map((p) => (p.id === at
      ? { ...p, elements: typeof updater === "function" ? updater(p.elements) : updater }
      : p)));
  });
  // TASKS.csv #3960 (Matt's first-time test) — 'Ctrl+Z won't undo deleted layout': deleting the page shown brought another forward, and
  // LayoutModule refitted that page's starter credit box (#3657: the credit had grown while it was hidden) as its own undo step, on top of
  // the delete, so Ctrl+Z undid the refit ('Undone: Layout pages.') and the page stayed deleted. A refresh the app makes by itself (the
  // refit, a snapshot's long numbers rounded #2603, a fit's flags cleared #3018) goes through here: the pages list it makes is remembered,
  // and the undo watcher moves its baseline over it instead of recording a step. One that changes nothing changes no state.
  const sysLayoutPagesRef = useRef(null);
  const setLayoutPagesQuietly = useLatestCallback((fn) => setLayoutPages((pages) => { const next = fn(pages); if (next === pages || next.every((p, i) => p === pages[i]) && next.length === pages.length) return pages; sysLayoutPagesRef.current = next; return next; }));
  const setLayoutElementsQuietly = useLatestCallback((updater, { derived = false } = {}) => {
    const at = liveRef.current.activeLayoutPageId;
    setLayoutPages((pages) => {
      let changed = false;
      const next = pages.map((p) => { if (p.id !== at) return p; const els = typeof updater === "function" ? updater(p.elements) : updater; if (els === p.elements) return p; changed = true; return { ...p, elements: els }; });
      if (!changed) return pages;
      sysLayoutPagesRef.current = next;
      if (derived) derivedFrom.current.set(next, pages);
      return next;
    });
  });

  // ---- Layout "Viewport" element (TASKS.csv #46) render round-trip. LayoutModule and ViewerModule
  // are never mounted at the same time (App.jsx only renders the active tab), so a Viewport element
  // asking "re-render this theme for me" can't call into ViewerModule directly — it goes through the
  // store instead, the same way #16/#17's snapshot-to-Layout queue does, but request/response shaped
  // (matched by requestId) since the caller needs the resulting image routed back to a *specific*
  // existing Layout element rather than just appended as a new one. Sequence: LayoutModule calls
  // requestViewportRender(themeId, targetElementId) and goToModule("viewer") switches the active tab
  // so ViewerModule mounts (or is already mounted) and its own effect (keyed on
  // viewportRenderRequestSeq) applies the theme, renders, captures, and calls resolveViewportRender().
  //
  // TASKS.csv #70 (bug report) — the requestId -> targetElementId mapping used to live in a plain ref
  // inside LayoutModule (pendingViewportReqs), plus a lastViewportResultSeq ref to dedupe. But the
  // whole point of this round-trip is that LayoutModule *unmounts* while ViewerModule renders (App.jsx
  // only renders the active tab) — so by the time ViewerModule calls resolveViewportRender() and hops
  // back to "layout", LayoutModule remounts as a brand-new instance with those refs reset to empty,
  // and the result effect's `pendingViewportReqs.current[res.requestId]` lookup always missed ->
  // "Add viewport" silently did nothing. Fixed by moving the pending-request bookkeeping AND the
  // result-application logic here into the store (which never unmounts), so it survives the
  // LayoutModule unmount/remount the round-trip itself causes.
  const [viewportPendingRequest, setViewportPendingRequest] = useState(null); // {requestId, targetElementId, themeId} | null
  const [viewportRenderRequest, setViewportRenderRequest] = useState(null);
  const [viewportRenderRequestSeq, setViewportRenderRequestSeq] = useState(0);
  // TASKS.csv #69 — trueScale (orthographic capture) rides along in both the pending-request and
  // render-request objects: the pending one so the result-application effect below can stamp it back
  // onto the element, the render-request one so ViewerModule's capture effect knows which camera to
  // use.
  // TASKS.csv #198 (part 3) — `interactive` rides along the same request/pending shape as
  // trueScale above: true means ViewerModule should apply the theme and then let the user freely
  // orbit/pan/zoom (no auto-capture timer, no auto-restore) until they explicitly exit, instead of
  // the normal "apply, wait 400ms, capture, restore" one-shot round trip.
  // TASKS.csv #398 — opts.fixedScale (N of 1:N) + opts.elementW (the frame's width in page px) make the
  // orthographic capture frame exactly N x the printed width of world.
  const requestViewportRender = useCallback((themeId, targetElementId, trueScale, interactive, opts = {}) => {
    const requestId = `vprend_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const fixedScale = trueScale && Number(opts.fixedScale) > 0 ? Number(opts.fixedScale) : null;
    const elementW = Number(opts.elementW) > 0 ? Number(opts.elementW) : null;
    // TASKS.csv #906 — and the frame's height: the capture is rendered at the frame's own aspect, so the image fills
    // whatever shape the user dragged the frame to (ViewerModule's doCaptureViewportRender).
    const elementH = Number(opts.elementH) > 0 ? Number(opts.elementH) : null;
    // TASKS.csv #907 — "Fit the holes": the capture is centred on this world E / N instead of where the camera looked
    const centreWorld = opts.centreWorld && Number.isFinite(opts.centreWorld.x) && Number.isFinite(opts.centreWorld.y) ? { x: opts.centreWorld.x, y: opts.centreWorld.y } : null;
    // TASKS.csv #1644 — an atlas batch: the element lives on another page (pageId), the template's own view settings are applied
    // for a theme-less viewport (viewState: the camera it was captured with), and the 3D View shows the batch's progress
    const targetPageId = opts.pageId || null, viewState = opts.viewState || null, batch = opts.batch || null;
    // TASKS.csv #2303 — dpi (200 on the page, 300 for an export's print pass) and printPass (the image goes to printSrcs, not the element)
    const dpi = Number(opts.dpi) > 0 ? Number(opts.dpi) : null, printPass = !!opts.printPass;
    // TASKS.csv #3965 — a resized frame (or its print pass) keeps the metres per page px it showed: the capture's extent follows the frame's size
    const mPerPx = Number(opts.mPerPx) > 0 ? Number(opts.mPerPx) : null;
    setViewportPendingRequest({ requestId, targetElementId, themeId, trueScale, interactive, fixedScale, elementW, elementH, targetPageId, printPass, withLegend: !!opts.withLegend /* #4227 (12b) */ });
    setViewportRenderRequest({ requestId, themeId, trueScale, interactive, fixedScale, elementW, elementH, centreWorld, viewState, batch, dpi, mPerPx });
    setViewportRenderRequestSeq((s) => s + 1);
    return requestId;
  }, []);
  const [viewportRenderResult, setViewportRenderResult] = useState(null);
  const [viewportRenderResultSeq, setViewportRenderResultSeq] = useState(0);
  const resolveViewportRender = useCallback((result) => {
    setViewportRenderResult(result);
    setViewportRenderResultSeq((s) => s + 1);
  }, []);
  // Selecting the newly-created viewport element (or re-selecting a refreshed one) also used to be
  // LayoutModule's job in that same result effect — same unmount problem, so it's routed through this
  // one-shot "please select this id next time you mount" slot instead.
  const [layoutSelectRequest, setLayoutSelectRequest] = useState(null);
  // TASKS.csv #3873 (a) — Layout asks the 3D View to reopen a strip log with the choices it was sent with, at a new px per metre: { elementId, spec }; its 'Add to Layout' replaces that element. One-shot, session only.
  const [stripLogRequest, setStripLogRequest] = useState(null);
  // TASKS.csv #908 — "Export PDF" (ribbon, menu, Ctrl+P) asks LayoutModule to print: it renders every page at its paper
  // size in a print root and calls the exporter itself, so the PDF is never the live screen (that printed the rulers,
  // the Simple / Advanced toggle and two near-empty pages, with the sheet off its corner and scaled 0.3 %).
  const [layoutPrintRequest, setLayoutPrintRequest] = useState(null);
  const requestLayoutPrint = useCallback((opts = {}) => setLayoutPrintRequest({ seq: Date.now() + Math.random(), ...opts }), []);

  const addViewportToPage = (els, view) => layoutKit.tieStarterFurniture([...els, view], view); // #3961 — loaded by the effect below before it is called
  const [layoutKitLoads, setLayoutKitLoads] = useState(0); // #3961 — the effect below runs again once Layout's helpers have loaded
  // TASKS.csv #1644 (review #1497) — an atlas's maps re-captured one page at a time, each centred on its hole at the template's scale:
  // a queue of { pageId, elementId, themeId, viewState, fixedScale, elementW, elementH, centreWorld }; each result is written to its
  // own page and the next request goes out from the 3D View (no hop back to Layout in between); Layout is shown once at the end
  const viewportBatchRef = useRef(null);
  const [viewportBatchDone, setViewportBatchDone] = useState(null);
  const issueBatchItem = (it, b) => requestViewportRender(it.themeId || null, it.elementId, it.trueScale ?? true /* #2303: a print pass keeps the element's own */, false, { fixedScale: it.fixedScale, elementW: it.elementW, elementH: it.elementH, centreWorld: it.centreWorld, mPerPx: it.mPerPx, pageId: it.pageId, viewState: it.viewState || null, dpi: it.dpi, printPass: it.printPass, batch: { index: b.done + 1, total: b.total, ...(b.label ? { label: b.label } : {}) } });
  // TASKS.csv #2303 — an export's print pass: each viewport's 300 dpi image, session only (never in the project file or Undo), by page and element (#4760)
  const [printSrcs, setPrintSrcs] = useState({});
  const requestViewportBatch = useCallback((items) => {
    if (!items?.length) return;
    const b = { queue: items.slice(1), done: 0, total: items.length, failed: 0, cancelled: false, printPass: !!items[0].printPass /* #2303 */, label: items[0].batchLabel || null };
    viewportBatchRef.current = b;
    issueBatchItem(items[0], b);
    goToModule("viewer");
  }, []);
  const cancelViewportBatch = useCallback(() => { if (viewportBatchRef.current) viewportBatchRef.current.cancelled = true; }, []);
  // -> true when the next capture of the batch went out (the caller stays on the 3D View)
  const continueViewportBatch = (failed) => {
    const b = viewportBatchRef.current;
    if (!b) return false;
    b.done++; if (failed) b.failed++;
    if (!b.cancelled && b.queue.length) { issueBatchItem(b.queue.shift(), b); return true; }
    viewportBatchRef.current = null;
    setViewportBatchDone({ done: b.done, total: b.total, failed: b.failed, cancelled: b.cancelled, printPass: b.printPass /* #2303 */, seq: Date.now() });
    return false;
  };
  // Applies a viewport render result to layoutElements as soon as it matches the outstanding pending
  // request, regardless of whether LayoutModule happens to be mounted right now, then hops back to
  // the Layout tab. Runs in StoreProvider, which is mounted for the whole app lifetime.
  useEffect(() => {
    if (!viewportRenderResult || !viewportPendingRequest) return;
    if (viewportRenderResult.requestId !== viewportPendingRequest.requestId) return;
    // TASKS.csv #3961 — Layout's helpers come in with the first result (nothing has been changed yet: this run stops, the next one applies it)
    if (!layoutKit) { loadLayoutKit().then(() => setLayoutKitLoads((n) => n + 1)); return; }
    const { capturedFrameFields, freeSpot, viewportFrameOnPaper, spotIsFree } = layoutKit;
    const res = viewportRenderResult;
    const { targetElementId, elementW: reqW, elementH: reqH, targetPageId, printPass } = viewportPendingRequest;
    setViewportPendingRequest(null);
    // TASKS.csv #2303 — a print-pass image goes to printSrcs only: the element's src, frame, capture time and the selection stay as they are
    if (printPass) {
      if (!res.error && res.src) setPrintSrcs((m) => ({ ...m, [printKey(targetPageId, targetElementId)]: res.src })); // #4760
      if (continueViewportBatch(!!res.error)) return;
      goToModule("layout");
      return;
    }
    // #1644 — an atlas page's element is written on its own page, not the active one
    // TASKS.csv #3960 — a frame's new picture (or its error) arrives by itself, maybe seconds after the user's last step (a page deleted): it is no undo
    // step of its own (it sat on top of the delete, so Ctrl+Z undid it and the page stayed deleted). A new frame (targetElementId 'new', below) stays a step.
    const applyEls = targetPageId ? (fn) => setLayoutPagesQuietly((pages) => pages.map((p) => (p.id === targetPageId ? { ...p, elements: fn(p.elements) } : p))) : setLayoutElementsQuietly;

    if (res.error) {
      if (targetElementId !== "new") {
        applyEls((els) => els.map((el) => el.id === targetElementId ? { ...el, refreshing: false } : el));
      }
      if (continueViewportBatch(true)) return; // #1644
      goToModule("layout");
      return;
    }
    const aspect = res.naturalW && res.naturalH ? res.naturalW / res.naturalH : 16 / 9;
    if (targetElementId === "new") {
      // TASKS.csv #3418 — the frame is sized to, and placed on, the ACTIVE page's own paper (a portrait or A3 page took an A4-landscape
      // frame and spot: 1123 x 794 px): at most 700 px wide, within the paper's margins both ways
      const paper = pagePx(pageFormatOf(layoutPages.find((p) => p.id === activeLayoutPageId)));
      const { w, h } = viewportFrameOnPaper(paper, aspect);
      const id = `viewport_${Date.now()}`;
      const mkView = (spot) => ({
        id, type: "viewport", themeId: viewportPendingRequest.themeId,
        ...spot /* #1484 — the page's free space, not (90, 90); #3418 — on its paper */, w, h, capW: w, capH: h, aspect, src: res.src, worldHeightAtTarget: res.worldHeightAtTarget, cameraAzimuthDeg: res.cameraAzimuthDeg, ve: res.ve > 1 ? res.ve : 1 /* #2628 */, // capW / capH: #906
        trueScale: !!res.trueScale, capturedTrueScale: !!res.trueScale /* #4761 */, targetWorld: res.targetWorld || null, planView: !!res.planView, // #399
        viewState: res.viewState || null, // #948 — a theme-less capture's own view settings, for its legend
        capturedAt: Date.now(), // TASKS.csv #2471 — when; a bound legend loaded from an older capture is out of step
        samplesUnplaced: res.samplesUnplaced || 0, // TASKS.csv #1864
        ...(Array.isArray(res.shownRasters) ? { shownRasters: res.shownRasters } : {}), // TASKS.csv #4304 — the rasters it drew
        ...(viewportPendingRequest.withLegend ? { wantLegend: true } : {}), // TASKS.csv #4227 (12b) — the 3D view's Snapshot: Layout adds the legend of what it shows
        rotation: 0, frameWidth: 1, frameColor: "#1a2028" /* #966: the page ink, colors.text */, frameStyle: "solid", refreshing: false,
      });
      // TASKS.csv #3451 — with nothing free on this page's paper the frame goes on a new page of the same paper, clear of everything, instead of over what is there
      const here = freeSpot(layoutElements, w, h, paper);
      if (layoutElements.length > 0 && !spotIsFree(layoutElements, here, w, h)) {
        const pageId = `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, open = layoutPages.find((p) => p.id === activeLayoutPageId), fmt = open?.format;
        const st = creditStateRef.current, over = layoutKit.untouchedStarter(open, creditModRef.current?.projectCredits(st.terrain, st.rasters, st.dataCredit) || "") ? open.id : null; // #5934
        const bare = { name: "", elements: addViewportToPage([], mkView(freeSpot([], w, h, paper))), ...(fmt ? { format: fmt } : {}) }, pg = creditedNow([bare])?.[0]; // #3854 — with the data credit
        setLayoutPages((pages) => withPagesAdded(pages, [{ ...(pg || bare), id: pageId, name: over ? open.name : `Page ${pages.length + 1}` }], over));
        if (!pg) creditLater([pageId]);
        setActiveLayoutPageId(pageId);
      } else setLayoutElements((els) => addViewportToPage(els, mkView(freeSpot(els, w, h, paper))));
      setLayoutSelectRequest(id);
    } else {
      applyEls((els) => els.map((el) => el.id === targetElementId
        ? { ...el, capturedAt: Date.now() /* #2471 */, src: res.src, aspect, worldHeightAtTarget: res.worldHeightAtTarget, cameraAzimuthDeg: res.cameraAzimuthDeg, ve: res.ve > 1 ? res.ve : 1 /* #2628 */, trueScale: !!res.trueScale, capturedTrueScale: !!res.trueScale /* #4761 */, targetWorld: res.targetWorld || null, planView: !!res.planView, refreshing: false, viewState: res.viewState || null, samplesUnplaced: res.samplesUnplaced || 0, shownRasters: Array.isArray(res.shownRasters) ? res.shownRasters : undefined /* #4304 */, // viewState: #948; samplesUnplaced: #1864
            // TASKS.csv #906 — the capture was rendered at the frame's own aspect (reqW x reqH page px), so the frame keeps
            // the size the user gave it and the image fills it; capW / capH remember that size, and a later resize shows
            // the image at ITS size until the next refresh, so the scale on the page never changes under the user's feet.
            // (Before: the frame's height was rewritten to the 3D canvas's aspect on every refresh - #398 kept it unrounded
            // so 1:1000 did not become 1:998.) A request without a height (none left) falls back to that.
            ...capturedFrameFields(el, reqW, reqH, aspect, res.fixedScale), // #961 — tested in layoutGeometry
            capturedFixedScale: res.fixedScale || null, adjustZoomScale: res.zoomScale || null /* #1486 — 'Use the zoom' in the sidebar */ }
        : el));
      if (!targetPageId) setLayoutSelectRequest(targetElementId);
    }
    if (continueViewportBatch(false)) return; // #1644 — the next atlas page
    goToModule("layout");
  }, [viewportRenderResultSeq, layoutKitLoads]);

  // ---- Layout snapshots (TASKS.csv #16/#17): a small queue of images (3D viewport PNGs, or
  // cross-section SVGs) waiting to be dropped onto the Layout page. LayoutModule drains this queue
  // in a useEffect whenever it's mounted; producers (ViewerModule, or the section pop-out relayed
  // via IPC) just push and don't need to know whether Layout happens to be mounted right now. ----
  const [pendingLayoutImages, setPendingLayoutImages] = useState([]);
  const addLayoutImage = useCallback((img) => {
    setPendingLayoutImages((p) => [...p, { id: `snap_${Math.random().toString(36).slice(2)}`, ...img }]);
  }, []);
  const consumeLayoutImage = useCallback((id) => {
    setPendingLayoutImages((p) => p.filter((i) => i.id !== id));
  }, []);

  // ---- Cross-module navigation: lets a module (e.g. "snapshot this view to Layout") ask App.jsx
  // to switch the active tab. moduleRequestSeq bumps on every call so App's effect fires even if
  // the target module name repeats (e.g. two snapshots to Layout in a row). ----
  const [requestedModule, setRequestedModule] = useState(null);
  const [moduleRequestSeq, setModuleRequestSeq] = useState(0);
  const goToModule = useCallback((name) => {
    setRequestedModule(name);
    setModuleRequestSeq((s) => s + 1);
  }, []);
  const requestStripLogRedraw = useLatestCallback((req) => { setStripLogRequest(req); goToModule("viewer"); }); // TASKS.csv #3873 (a)
  const clearStripLogRequest = useCallback(() => setStripLogRequest(null), []);

  // TASKS.csv #630 — georeferenced vertical images (scanned / exported cross-sections) standing in the 3D view. Each:
  // { id, name, dataUrl (JPEG/PNG, longest side <= 4096 px), width, height, corners: [[x,y,z] TL, TR, BR, BL] in the
  // project CRS, line: { a: {x,y}, b: {x,y} }, opacity, visible, rmse }. Saved like map layers, not in Undo (images).
  const [sectionImages, setSectionImages] = useBoxField(box, "sectionImages", []);
  const addSectionImage = useCallback((img) => {
    const id = `secimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSectionImages((p) => [...p, { opacity: 1, visible: true, ...img, id }]);
    return id;
  }, []);
  const updateSectionImage = useCallback((id, patch) => setSectionImages((p) => p.map((l) => l.id === id ? { ...l, ...(typeof patch === "function" ? patch(l) : patch) } : l)), []);
  const removeSectionImage = useCallback((id) => setSectionImages((p) => p.filter((l) => l.id !== id)), []);

  // Global task progress (status-bar "what's happening right now" indicator) moved to its own
  // TaskProgressProvider/useTaskProgressValue/useSetTaskProgress pair above (TASKS.csv #226 follow-up)
  // — see that context's own comment for why it's split out of this giant one.

  // TASKS.csv #448 — every project-file field's [value, setter], keyed as in FIELDS (projectFields.js). This and
  // the useState calls are the only hand-written lists; save / load / New / autosave / undo / the unsaved-change
  // watcher are all generated from FIELDS (test/projectFields.test.mjs checks this object against it).
  const fieldState = {
    project: [project, setProject], collars: [collars, setCollars], survey: [survey, setSurvey], layers: [layers, setLayers],
    assays: [assays, setAssays], assayElements: [assayElements, setAssayElements], customLayers: [customLayers, setCustomLayers],
    viewerUiState: [viewerUiState, setViewerUiState], themes: [themes, setThemes], rasters: [rasters, setRasters],
    boundaries: [boundaries, setBoundaries], mapLayers: [mapLayers, setMapLayers], sectionImages: [sectionImages, setSectionImages], surfaceStructures: [surfaceStructures, setSurfaceStructures],
    fieldStructuralRefs: [fieldStructuralRefs, setFieldStructuralRefs], lithoGroups: [lithoGroups, setLithoGroups],
    geophysSurveys: [geophysSurveys, setGeophysSurveys], crmCertificates: [crmCertificates, setCrmCertificates],
    dcipLines: [dcipLines, setDcipLines], modellingCodes: [modellingCodes, setModellingCodes], structuralTrends: [structuralTrends, setStructuralTrends], modelGuide: [modelGuide, setModelGuide] /* #4032 */, stratStack: [stratStack, setStratStack] /* #4025 */, interpretations: [interpretations, setInterpretations] /* #5301 */, explicitSurfaces: [explicitSurfaces, setExplicitSurfaces], alterationBoxes: [alterationBoxes, setAlterationBoxes],
    omfObjects: [omfObjects, setOmfObjects], terrain: [terrain, setTerrain],
    geophysPtsStops: [geophysPtsStops, setGeophysPtsStops], geophysPtsColorMode: [geophysPtsColorMode, setGeophysPtsColorMode],
    geophysPtsMin: [geophysPtsMin, setGeophysPtsMin], geophysPtsMax: [geophysPtsMax, setGeophysPtsMax],
    voxelModels: [voxelModels, setVoxelModels], layerGroups: [layerGroups, setLayerGroups],
    layoutPages: [layoutPages, setLayoutPages], activeLayoutPageId: [activeLayoutPageId, setActiveLayoutPageId],
    excludedIntercepts: [excludedIntercepts, setExcludedIntercepts],
    softIntercepts: [softIntercepts, setSoftIntercepts], interceptSets: [interceptSets, setInterceptSets],
    sections: [sections, setSections], sectionGroups: [sectionGroups, setSectionGroups], bentSections: [bentSections, setBentSections], layoutTemplates: [layoutTemplates, setLayoutTemplates],
    plannedHoles: [plannedHoles, setPlannedHoles], designLines: [designLines, setDesignLines], designStrings: [designStrings, setDesignStrings], surfaceSamples: [surfaceSamples, setSurfaceSamples], surfaceElements: [surfaceElements, setSurfaceElements], geochemThresholds: [geochemThresholds, setGeochemThresholds], surfaceQc: [surfaceQc, setSurfaceQc],
    evidenceOverlay: [evidenceOverlay, setEvidenceOverlay], // TASKS.csv #1003
    dbImports: [dbImports, setDbImports], // TASKS.csv #1963
    codeDictionary: [codeDictionary, setCodeDictionary], // TASKS.csv #2163
    generatedSurfaces: [generatedSurfaces, setGeneratedSurfaces], modelDomains: [modelDomains, setModelDomains],
  };
  const live = {};
  for (const k of FIELD_KEYS) live[k] = fieldState[k][0];
  // Read by the save / tab / autosave callbacks, so they no longer need every field in their dependency arrays
  // (they were re-created on every edit of anything). Assigned during render: current by the time a handler runs.
  const liveRef = useRef(live);
  liveRef.current = live;
  box.unrendered = false; // #5476 — what has been written is in `live` now
  // Setters never change identity, so the first render's table is safe inside []-dependency callbacks.
  setUnitsProject(project); // TASKS.csv #5334 — what notices and exports ask before they give a volume or a tonnage
  const setFields = (vals) => { for (const k of FIELD_KEYS) fieldState[k][1](vals[k]); setSurfaceIds((vals.generatedSurfaces || []).map((x) => x?.id).filter((id) => id != null)); /* TASKS.csv #3494 — a load / New starts the model surfaces' undo ids over */ };

  const firstCrsRunning = useRef(false);
  const setEpsg = useCallback((epsg) => { // #615 — any explicit choice sets it (and ends a local grid, #2180)
    const before = liveRef.current.project;
    setProject((p) => ({ ...p, epsg, crsSet: true, localGrid: null }));
    // TASKS.csv #5461 — the FIRST CRS: maps kept in their own coordinates until now are converted, as one Undo step that takes the CRS back too
    if (before?.crsSet !== false || firstCrsRunning.current || !liveRef.current.mapLayers?.some((l) => l.sourceEpsg)) return;
    const tok = getProjectToken(), say = (ok, message) => message && window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok, message } }));
    const now = (set) => new Promise((res) => set((v) => (res(v), v))); // the state as React has it, with what is still queued
    const read = async () => { const project = await now(setProject), mapLayers = await now(setMapLayers); return isSameProject(tok) ? { project, mapLayers } : null; };
    firstCrsRunning.current = true;
    import("./firstCrsMapImport.js").then(async (m) => {
      const r = await m.convertOnFirstCrs(read, (was, out) => {
        commitUndoBurst(); undoOwnStep.current = true; // a step of its own: not part of the import before it or the edit after it
        undoPrevSnapshot.current = { ...undoPrevSnapshot.current, crs: { epsg: before.epsg, crsSet: false, localGrid: before.localGrid || null } };
        setMapLayers((cur) => m.applyConverted(cur, was, out));
      });
      say(r.ok, r.message);
    }).catch(() => say(false, tr("Not converted: {names}.", { names: liveRef.current.mapLayers.filter((l) => l.sourceEpsg).map((l) => l.name).join(", ") })))
      .finally(() => { firstCrsRunning.current = false; });
  }, []);
  // TASKS.csv #2180 (review #2174, WA gold) — a local mine grid with no CRS is a project state of its own: coordinates kept as they are, no
  // placeholder CRS used for anything that needs the real world, and no CRS question on each later file. name: the grid's own name, or ""
  const setLocalGrid = useCallback((name) => setProject((p) => ({ ...p, crsSet: false, localGrid: { ...(p.localGrid || {}), name: String(name ?? "").trim() } })), []);
  // TASKS.csv #2288 — the local grid's tie to a real CRS (lib/localGridTie.js), or null to remove it
  const setLocalGridTie = useCallback((tie) => setProject((p) => ({ ...p, crsSet: false, localGrid: { name: "", ...(p.localGrid || {}), tie: tie || null } })), []);
  // TASKS.csv #2691 / #2661 — the grid's RL datum offset (grid RL = elevation + rlOffset) and, untied, its typed north (lib/localGridDatum.js)
  const setLocalGridDatum = useCallback((patch) => setProject((p) => (p.localGrid ? { ...p, localGrid: { ...p.localGrid, ...datumPatch(patch) } } : p)), []);
  // TASKS.csv #2493 — what an import left out of a built-in layer, kept in the project for Data QC (lib/importLeftOut.js)
  const recordImportLeftOut = useCallback((layerKey, file, dropped, total) => setProject((p) => withImportLeftOut(p, layerKey, file, dropped, total)), []);
  // TASKS.csv #2627 — an element's grades reported as another basis (Li "%" <-> "% Li2O"): every stored number of that element converted with
  // its unit, in one undoable step — the drill assays (with their QC rows and per-method values) or, with { surface: true }, the surface
  // samples and their QC records; the threshold rules decided for it follow. -> the lib's result ({ changed, factor, from, to } or { error })
  const setElementBasis = useCallback((symbol, toUnit, { surface = false } = {}) => {
    const l = liveRef.current;
    const r = changeElementBasis(surface ? l.surfaceElements : l.assayElements, surface ? l.surfaceSamples : rowsOf(l.assays) /* #3424 */, symbol, toUnit);
    if (r.error) return r;
    if (surface) {
      setSurfaceElements(r.elements); setSurfaceSamples(r.rows);
      const qc = l.surfaceQc?.records?.length ? rebaseRows(l.surfaceQc.records, symbol, r.factor) : null;
      if (qc?.changed) setSurfaceQc({ ...l.surfaceQc, records: qc.rows });
      r.qcChanged = qc?.changed || 0;
    } else { setAssayElements(r.elements); setAssays(r.rows); }
    const th = rebaseThresholds(l.geochemThresholds, symbol, r.from, r.to, r.factor, !surface);
    if (th.changed) setGeochemThresholds(th.list);
    r.thresholdsChanged = th.changed;
    return r;
  }, []);
  // TASKS.csv #2163 — the code dictionary of one layer: filled from a file's logged descriptions (codes with no entry only), or one entry typed
  const fillCodeDictionary = useCallback((layerKey, rows) => { setCodeDictionary((d) => { const r = fillFromRows(d?.[layerKey], rows); return r.added ? { ...d, [layerKey]: r.dict } : d; }); return fillFromRows(liveRef.current.codeDictionary?.[layerKey], rows).added; }, []); // -> the codes added (counted on the dictionary as it is now)
  const setCodeDictionaryEntry = useCallback((layerKey, code, desc) => setCodeDictionary((d) => { const next = setEntry(d?.[layerKey], code, desc); return next === d?.[layerKey] ? d : { ...d, [layerKey]: next }; }), []);
  // TASKS.csv #2586 — a mine grid BESIDE a real CRS ({ name, tie } or null); the CRS stays set (lib/mineGrid.js)
  const setMineGrid = useCallback((mg) => setProject((p) => ({ ...p, mineGrid: mg || null })), []);
  // TASKS.csv #485 — Cartography: move EVERYTHING in the open project into another CRS (projectReproject.js for
  // the coordinates, rasterImagesReproject.js for the drape pictures), then reload it through the normal load
  // path so the 3D view rebuilds every object (generated surfaces are only re-read from the store on a load).
  // Marked unsaved; undo history cleared (an undo step would put old-CRS coordinates back under the new label).
  // Returns the report ({ counts, notes, maxRotationDeg }). setEpsg alone = "relabel only".
  const reprojectProjectTo = useCallback(async (toEpsg, opts = {}) => {
    const tok = getProjectToken(); // TASKS.csv #5416 — the project that asked, noted before the question below
    if (!(await leaveProjectWindows())) return { cancelled: true }; // #5435 — an open table is in the old coordinates
    if (!(await sectionWindowsMayClose())) return { cancelled: true }; // #2620 — the reload closes the section windows: their unsaved lines first
    const { reprojectProject, assertFreshRun, movePlan } = await import("./projectReproject.js"); // movePlan: #4670
    await rendered(); // #5577 — a write still waiting to render is read with the rest
    const live = liveRef.current; // TASKS.csv #4687 — checked again just before applying (assertFreshRun); read after the question, whose answer may save lines
    assertFreshRun(isSameProject(tok), live, live, {}); // #5416 — another project shown meanwhile is not the one to move
    const fromEpsg = live.project?.epsg;
    const { fields, report } = reprojectProject(live, fromEpsg, toEpsg, opts);
    const view = fields.viewerUiState || live.viewerUiState; // TASKS.csv #5623 — a camera saved in degrees would be restored over metres: drop it, the view frames the holes
    if (view?.camera && isGeographicCrs(fromEpsg)) fields.viewerUiState = { ...view, camera: null };
    if (live.rasters?.some((r) => r.dataUrl)) {
      const { reprojectRasterImages } = await import("./rasterImagesReproject.js");
      fields.rasters = await reprojectRasterImages(fields.rasters || live.rasters, fromEpsg, toEpsg, opts.onProgress);
      report.counts.rasters = fields.rasters.length;
    }
    await rendered(); // #5577 — one made meanwhile is seen by the check
    assertFreshRun(isSameProject(tok), live, liveRef.current, fields); // #4687: after the last await
    const keyBefore = projectKeyRef.current;
    applyLoadedFields({ ...liveRef.current, ...fields }); // TASKS.csv #3493 — the moved fields as they are (was a write to columns and a read back of the whole project)
    setColourProject(projectKeyRef.current, keyBefore); // #5538 — the same data: the same colours
    moveEstimates(keyBefore, projectKeyRef.current, { newCoordinates: true }); // #4659
    moveChoices(keyBefore, projectKeyRef.current); // #5488
    movePlan(keyBefore, projectKeyRef.current, { newCoordinates: true }); // #4670: without the view; loaded with projectReproject.js, so not raced by the close of the old key
    noteEdit(); setActiveTabDirty(true); // after the load (which marks a loaded project clean): this one has changed
    clearUndoHistory();
    return report;
  }, []);
  // TASKS.csv #486 — one object was imported in the wrong CRS: "its coordinates are really in fromEpsg" -> moved
  // into the project CRS with the same code as a whole-project change, applied to just that object. target:
  // { kind: "drillholes" | "plannedHoles" | "surfaceSamples" | "terrain" | "survey" (id = source file) |
  //   "voxelModels" | "generatedSurfaces" | "rasters" | "boundaries" | "mapLayers" | "surfaceStructures" |
  //   "omfObjects" (id = object id) }.
  const reprojectObjectTo = useCallback(async (target, fromEpsg, opts = {}) => {
    const tok = getProjectToken();
    await rendered(); // #5577
    const live = liveRef.current; // TASKS.csv #4687 — as reprojectProjectTo
    const toEpsg = live.project?.epsg;
    const { reprojectProject, assertFreshRun, movePlan } = await import("./projectReproject.js"); // movePlan: #4670
    // TASKS.csv #2826 (Main's OK, 2026-11-14) — Maps > A layer 'Its coordinates are really in: Local mine grid': the layer moves through the project's
    // mine grid tie (mineToProject) instead of a CRS; the bearings turn with it (reprojectProject builds each from two transformed points)
    if (String(fromEpsg).toLowerCase() === "mine") {
      const { mineGridOf, mineToProject } = await import("./mineGrid.js"), mg = mineGridOf(live.project);
      if (!mg) throw new Error(tr("This project has no mine grid."));
      if (target.kind === "rasters" || target.kind === "terrain") throw new Error(tr("A raster or terrain needs Maps > Georeference, or reproject the file first."));
      opts = { ...opts, transform: mineToProject(mg, toEpsg) }; fromEpsg = Number(mg.tie.epsg);
    }
    let sub, merge;
    const k = target.kind;
    if (k === "drillholes") {
      sub = { collars: live.collars, survey: rowsOf(live.survey) /* #3424 */, layers: { structure: live.layers.structure || [] }, interpretations: live.interpretations /* #5311 */ };
      merge = (f) => ({ collars: f.collars || live.collars, survey: f.survey || live.survey, layers: f.layers?.structure ? { ...live.layers, structure: f.layers.structure } : live.layers, ...(f.interpretations ? { interpretations: f.interpretations } : {}) });
    } else if (k === "plannedHoles" || k === "surfaceSamples") {
      sub = { [k]: live[k] }; merge = (f) => ({ [k]: f[k] || live[k] });
    } else if (k === "terrain") {
      sub = { terrain: live.terrain }; merge = (f) => ({ terrain: f.terrain || live.terrain });
    } else if (k === "survey") {
      const rows = live.layers.geophys_pts || [], at = [];
      const mine = rows.filter((r, i) => (r._src === target.id ? at.push(i) : false));
      sub = { layers: { geophys_pts: mine } };
      merge = (f) => { const out = rows.slice(); at.forEach((i, n) => { out[i] = f.layers.geophys_pts[n]; }); return { layers: { ...live.layers, geophys_pts: out } }; };
    } else {
      const item = (live[k] || []).find((x) => x.id === target.id);
      if (!item) throw new Error(tr("That object was removed."));
      sub = { [k]: [item] };
      merge = (f) => ({ [k]: live[k].map((x) => (x.id === target.id ? (f[k] ? f[k][0] : x) : x)) });
    }
    const { fields, report } = reprojectProject({ project: live.project, ...sub }, fromEpsg, toEpsg, opts);
    const changed = merge(fields);
    if (k === "rasters") {
      const { reprojectRasterImages } = await import("./rasterImagesReproject.js");
      const r = changed.rasters.find((x) => x.id === target.id);
      const [moved] = await reprojectRasterImages([r], fromEpsg, toEpsg);
      changed.rasters = changed.rasters.map((x) => (x.id === target.id ? moved : x));
    }
    await rendered(); // #5577
    assertFreshRun(isSameProject(tok), live, liveRef.current, changed); // #4687
    const keyBefore = projectKeyRef.current;
    applyLoadedFields({ ...liveRef.current, ...changed }); // TASKS.csv #3493 — as reprojectProjectTo
    setColourProject(projectKeyRef.current, keyBefore); // #5538
    moveEstimates(keyBefore, projectKeyRef.current); // #4659
    moveChoices(keyBefore, projectKeyRef.current); // #5488
    movePlan(keyBefore, projectKeyRef.current); // #4670
    noteEdit(); setActiveTabDirty(true);
    clearUndoHistory();
    return report;
  }, []);
  const setProjectName = useCallback((name) => setProject((p) => ({ ...p, name })), []);
  // TASKS.csv #5935 — the first file of a project not yet named, for its label (lib/tabLabel.js). into empty: the project had nothing when it was read
  const noteFirstFile = useCallback((file, intoEmpty) => setProject((p) => (file && unnamed(p.name) && (intoEmpty || !p.firstFile) && p.firstFile !== file ? { ...p, firstFile: file } : p)), []);
  // #4681 — a changed title is an edit (a save also sets one, so extraDirtyValues leaves it out)
  const setProjectTitle = useCallback((title) => { if (!box.into && withProjectTitle(liveRef.current.project, title) !== liveRef.current.project) { noteEdit(); setActiveTabDirty(true); } setProject((p) => withProjectTitle(p, title)); }, []);
  // TASKS.csv #3496 — a sample's data owner's credit, kept with the project (saved in the project file; Layout's {credits} prints it); "" removes it
  // TASKS.csv #3409 — the QC links a link table gave (sample id -> parent sample id / QC category), kept with the project so assays imported later pair up; null / empty removes them
  const setProjectQcLinks = useCallback((qcLinks) => setProject((p) => { const { qcLinks: _old, ...rest } = p; return qcLinks && (Array.isArray(qcLinks) ? qcLinks.length : qcLinks.ids?.length) ? { ...rest, qcLinks } : rest; }), []); // the packed shape of lib/qcLinks.js packLinks: parallel arrays
  // TASKS.csv #3588 (6) — the north a file's azimuths were measured from, kept with the project ({ ref, date } per target; lib/azimuthNorthText.js)
  // TASKS.csv #4115 — the QC-by-name rule (qaqcCore.js): on unless the project says project.qcByName === false. The assay list gets a new identity so
  // every result cached or memoized per list (Geochem's QC counts, the grade tools' exclusions) is worked out again under the new rule.
  const setProjectQcByName = useCallback((on) => { setQcByName(on); setProject((p) => { const { qcByName: _old, ...rest } = p; return on === false ? { ...rest, qcByName: false } : rest; }); setAssays((a) => a.slice()); }, []);
  const setProjectAzimuthNorth = useCallback((target, ref, date) => setProject((p) => ({ ...p, azimuthNorth: { ...(p.azimuthNorth || {}), [target]: { ref, ...(date ? { date } : {}) } } })), []);
  // TASKS.csv #3587 (store grant, Main 2026-11-15) — the plausible density range in t/m³ { min, max } a user can raise (default 1-6, lib/densityRange.js), kept with the project: Data QC flags by it
  // and the tonnage tools leave a value outside it out of the density mean; null / the default removes it
  const setProjectDensityRange = useCallback((range) => setProject((p) => { const { densityRange: _old, ...rest } = p; const min = Number(range?.min), max = Number(range?.max); return range && Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max > min && !(min === 1 && max === 6) ? { ...rest, densityRange: { min, max } } : rest; }), []);
  const setForwardValues = useCallback((next) => setProject((p) => ({ ...p, forwardValues: next(p.forwardValues) })), []); // TASKS.csv #5516: lib/geologyForward.js
  const setVeinCodes = useCallback((next) => setProject((p) => ({ ...p, veinCodes: next(p.veinCodes) })), []); // TASKS.csv #6014: lib/veinCodes.js
  // TASKS.csv #3569 / #3587 (store grant) — the Data QC rows a user marked as checked and kept: project.qcChecked = [key, ...] (lib/qcActions.js qcKey), so the marks travel with the project file; [] removes it
  const setProjectQcChecked = useCallback((list) => setProject((p) => { const { qcChecked: _old, ...rest } = p; const keys = [...new Set((list || []).filter((k) => typeof k === "string"))]; return keys.length ? { ...rest, qcChecked: keys } : rest; }), []);
  // TASKS.csv #3797 (b) — the currency the mine-design panes print (blank: '$'): a label for the figures typed, nothing converted
  const setProjectCurrency = useCallback((currency) => setProject((p) => { const { currency: _old, ...rest } = p; const c = String(currency ?? "").trim().slice(0, 8); return c ? { ...rest, currency: c } : rest; }), []);
  // TASKS.csv #4165 (store grant: Main's row) — the planned holes' drawn width in px (lib/plannedHoleWidth.js), kept with the project; the default (1) removes it
  const setProjectPlannedHoleWidth = useCallback((w) => setProject((p) => { const { plannedHoleWidth: _old, ...rest } = p; const n = clampPlannedWidth(w); return n === PLANNED_WIDTH_DEFAULT ? rest : { ...rest, plannedHoleWidth: n }; }), []);
  const setProjectCorePhotos = useCallback((fn) => setProject((p) => ({ ...p, corePhotos: fn(p.corePhotos) })), []); // TASKS.csv #5296 — { roots, items } of the core photos; only the photo screens call it
  const setProjectSpectra = useCallback((spectra) => setProject((p) => ({ ...p, spectra })), []); // TASKS.csv #5634 — by hole and depth (lib/spectra/sets.js); Undo carries it, as it does the CRS
  const setProjectDataCredit = useCallback((dataCredit) => setProject((p) => { const { dataCredit: _old, ...rest } = p; return dataCredit && String(dataCredit).trim() ? { ...rest, dataCredit: String(dataCredit) } : rest; /* #4155: a blank field removes it */ }), []);
  const setDrillRates = useCallback((rates) => setProject((p) => ({ ...p, drillRates: (typeof rates === "function" ? rates(p.drillRates || {}) : rates) || null })), []); // TASKS.csv #2581 — $/m per hole type, kept with the project (a function: from the latest rates)
  // TASKS.csv #3962 (P3) — the drill programs (inputs and versions), kept with the project like the drill rates: project.drillPrograms = [...] (an older project has none: read as [])
  const setDrillPrograms = useCallback((progs) => setProject((p) => ({ ...p, drillPrograms: (typeof progs === "function" ? progs(p.drillPrograms || []) : progs) || [] })), []);
  // TASKS.csv #3116 — a built-in log's valid range and despike ({ range: [lo, hi], despikeM }), kept with the project like the drill rates:
  // project.logValidRange = { [layerKey]: ... } (an older project has none: read as {}). null / {} removes the log's entry.
  const setLogValidRange = useCallback((key, entry) => setProject((p) => { const next = { ...(p.logValidRange || {}) }; if (entry && (entry.range || entry.despikeM > 0 || entry.unit)) next[key] = entry; /* TASKS.csv #3448 — entry.unit: a built-in log's unit, kept beside its range */ else delete next[key]; return { ...p, logValidRange: next }; }), []);
  const keepIntercepts = useCallback((update) => setProject(update), []); // TASKS.csv #5826 — update: lib/interceptSaved.js, out of the startup bundle
  // TASKS.csv #3236 — a per-element display unit kept with the project: project.displayUnits = { [symbol]: "ppm" | "g/t" | "ppb" | "%" }
  // (display only; stored values, calculations and saved thresholds keep their unit; an older project has none: read as {}). null removes the entry.
  const setDisplayUnit = useCallback((symbol, unit) => setProject((p) => { const next = { ...(p.displayUnits || {}) }; if (unit) next[symbol] = unit; else delete next[symbol]; return { ...p, displayUnits: next }; }), []);

  // TASKS.csv #135 — desurvey method is a PROJECT setting, not a UI preference: it changes every
  // hole's computed geometry (and therefore every intercept, section, estimation sample and export
  // derived from it), so it has to travel with the project file rather than live in localStorage like
  // sidebar widths do. It rides inside `project` alongside `epsg` — which means it round-trips through
  // snapshotCurrentPayload/loadProjectPayload for free (both spread the whole `project` object) and a
  // pre-#135 project file simply has no `desurveyMethod` key, so normalizeDesurveyMethod() below hands
  // back "minimumCurvature" and nothing about an existing project changes.
  const desurveyMethod = normalizeDesurveyMethod(project.desurveyMethod);
  // TASKS.csv #6012 — alpha / beta picks after an edit of the collars, the stations or the method, in the same step as the edit. next: what it changed.
  // -> { held: how many picks lost their dip, says }
  const settlePicks = useCallback((next) => {
    const l = liveRef.current, v = { collars: l.collars, survey: rowsOf(l.survey), method: l.project.desurveyMethod, ...next };
    const was = l.layers?.structure, now = settledPicks(was, v);
    if (now.rows !== was) setLayers((p) => ({ ...p, structure: settledPicks(p.structure, v).rows }));
    return now;
  }, []);
  const setDesurveyMethod = useCallback((m) => { const method = normalizeDesurveyMethod(m); setProject((p) => ({ ...p, desurveyMethod: method })); settlePicks({ method }); }, []);
  // TASKS.csv #2266 — the class a structure type code no rule knows was given (code -> class), kept with the project like desurveyMethod
  const setStructureCodeClasses = useCallback((m) => setProject((p) => ({ ...p, structureCodeClasses: { ...(p.structureCodeClasses || {}), ...m } })), []);
  // TASKS.csv #3094 — a structure type's USGS symbol, project-wide: project.structureSymbolByType = { [type]: symbol id } (an older project has
  // none: the per-set symbolByType choices still apply, #3066). null removes the entry.
  const setStructureSymbolByType = useCallback((type, symbol) => setProject((p) => { const next = { ...(p.structureSymbolByType || {}) }; if (symbol) next[type] = symbol; else delete next[type]; return { ...p, structureSymbolByType: next }; }), []);

  const mergeLayer = useCallback((key, rows) => setLayers((p) => ({ ...p, [key]: [...(p[key] || []), ...rows] })), []);
  const replaceLayer = useCallback((key, rows) => setLayers((p) => ({ ...p, [key]: rows })), []);
  // TASKS.csv #3681 — one hole renamed or deleted in every table that keys rows by it (lib/holeEdit.js), as one step: all the setters run in this one
  // handler, so React batches them into one commit and one Undo restores them together. A rename to an id a collar already has is refused by the caller.
  const collarsLive = useRef(collars); collarsLive.current = collars; // TASKS.csv #5182 — the ids the text of a rename must not cut ('BH-1-S' stays when BH-1 is renamed)
  const renameHole = useCallback((from, to) => { const H = holeEditNow(); if (H) renameWith(H, from, to); else afterLoad(loadHoleEdit, "renameHole", (m) => renameWith(m, from, to)); }, []); // the callers have loaded it already: one batch
  const renameWith = (H, from, to) => {
    const text = { known: new Set((collarsLive.current || []).map((c) => String(c?.hole_id)).filter((x) => x !== String(from))) };
    setCollars((p) => H.renameInRows(p, from, to)); setSurvey((p) => H.renameInRows(p, from, to));
    setLayers((p) => H.mapLayers(p, (v) => H.renameInRows(v, from, to)));
    setAssays((p) => H.renameInRows(p, from, to));
    setCustomLayers((p) => internalLayers(H.mapCustomLayers(publishedLayers(p), (rows) => H.renameInRows(rows, from, to))));
    setExcludedIntercepts((p) => H.renameInInterceptIds(p, from, to)); setSoftIntercepts((p) => H.renameInInterceptIds(p, from, to));
    setInterceptSets((p) => H.renameInInterceptSets(p, from, to));
    setProject((p) => (p.spectra ? { ...p, spectra: H.renameInSpectra(p.spectra, from, to) } : p)); // #5634
    setSections((p) => H.renameInSections(p, from, to, text)); setPlannedHoles((p) => H.renameInPlanned(p, from, to, text)); setLayoutPages((p) => H.renameInLayoutPages(p, from, to, text)); // #3705; text: #5182
    setBentSections((p) => H.renameInSections(p, from, to, text)); // #5693 — a bent line's dragged boxes too
  };
  const deleteHole = useCallback((id) => { const H = holeEditNow(); if (H) deleteWith(H, id); else afterLoad(loadHoleEdit, "deleteHole", (m) => deleteWith(m, id)); }, []);
  const deleteWith = (H, id) => {
    setCollars((p) => H.deleteInRows(p, id)); setSurvey((p) => H.deleteInRows(p, id));
    setLayers((p) => H.mapLayers(p, (v) => H.deleteInRows(v, id)));
    setAssays((p) => H.deleteInRows(p, id));
    setCustomLayers((p) => internalLayers(H.mapCustomLayers(publishedLayers(p), (rows) => H.deleteInRows(rows, id))));
    setExcludedIntercepts((p) => H.deleteInInterceptIds(p, id)); setSoftIntercepts((p) => H.deleteInInterceptIds(p, id));
    setInterceptSets((p) => H.deleteInInterceptSets(p, id));
    setSections((p) => H.deleteInSections(p, id)); // #3705
    setProject((p) => (p.spectra ? { ...p, spectra: H.deleteInSpectra(p.spectra, id) } : p)); // #5634
    setPlannedHoles((p) => H.deleteInPlanned(p, id)); // #5175 — a plan linked to this hole is open again
  };

  const newProject = useCallback(() => {
    takeDownQuestions(); // #5435
    setFields(emptyFields()); // TASKS.csv #448 — every saved field (#343: seven used to keep the old project's values)
    setViewerUiStateSeq((s) => s + 1);
    setLastCamState(null);
    setPendingLayoutImages([]);
    // Historically doNew() in App.jsx confirmed with the user before calling this ("Unsaved changes
    // will be lost"), since it reset the only project in place. TASKS.csv #34 (workspace tabs, below)
    // now calls this only from newWorkspaceTab() / closeWorkspaceTab()'s "last tab closed" branch,
    // both of which have already stashed or discarded-with-confirmation whatever was live — so this
    // reset itself never has to reprompt.
    // TASKS.csv #340 — no autosaveClear() here any more: a new tab must not delete the crash-recovery
    // copy of the OTHER tabs' unsaved work. The autosave tick below rewrites (or clears) it from the
    // current tabs within a minute.
    // TASKS.csv #31 — undoing "back into" a project that no longer exists would be nonsensical, so a
    // fresh project starts with a clean undo history rather than one that could restore the old one.
    clearUndoHistory();
    extraDirtyBaseline.current = null; // #462
    undoRebaseline.current = true; setTimeout(() => { undoRebaseline.current = false; }, 0); // #478 (never left armed: it must not swallow a real edit)
    projectSeqRef.current++; // #466 — a different project now lives in this tab
    projectKeyRef.current = restoreKeyRef.current || newProjectKey(); restoreKeyRef.current = null; // #3953 — a tab shown again keeps its key
    setColourProject(projectKeyRef.current); // #5538
    setActiveTabDirty(false);
  }, []);

  // dbConnections (saved, password-stripped connection profiles) were in the project file from a bug-hunt pass until
  // TASKS.csv #1081: they persist on this computer now (lib/dbProfiles.js), so a shared project carries no host / login.
  // Shared field list for save / tab-stash / dirty-comparison, so these can't drift apart the way
  // three separate hand-written object literals eventually would.
  const snapshotCurrentPayload = () => payloadFromFields(liveRef.current); // TASKS.csv #448

  // TASKS.csv #34 — multi-project workspace tabs. Declared here (ahead of saveProject/loadProjectPayload
  // below, which both reference activeTabId) rather than after them — several of those callbacks close
  // over activeTabId in their dependency arrays, which are evaluated during render, so the state needs
  // to already be initialized by the time those useCallback calls run or React throws a temporal-dead-
  // zone ReferenceError. See each function's own comment further down for what these are for.
  const [workspaceTabs, setWorkspaceTabs] = useState([{ id: "tab_initial", no: 1, name: UNTITLED, payload: null, dirty: false }]); // no: #5935
  useEffect(() => { if (typeof window !== "undefined" && window.desktop?.crashContext) import("./crashContext.js").then((m) => m.setCrashContext({ tabs: workspaceTabs.length })); }, [workspaceTabs.length]); // #5277 — the open tabs, said to the main process for the crash log; loaded on use, off the startup chunk
  const [activeTabId, setActiveTabId] = useState("tab_initial");
  // TASKS.csv #466 — which project a long job (GemPy 80-120 s, SimPEG minutes) belongs to. The tab id alone
  // is not enough: File > Open / New replace the project INSIDE the same tab, so a counter bumps too.
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const projectSeqRef = useRef(0);
  // TASKS.csv #3953 — and its own key (lib/projectJobs.js), given when a project is created, opened or restored and carried by its tab across
  // switches: the counter above moves on every switch too, so a result whose tab was left and shown again was dropped as if its project had gone
  const projectKeyRef = useRef(null);
  if (!projectKeyRef.current) { projectKeyRef.current = newProjectKey(); setColourProject(projectKeyRef.current); } // #5538
  setPlanInDegrees(!!project.epsg && project.crsSet !== false && !project.localGrid && isGeographicCrs(project.epsg)); // TASKS.csv #5569 — before anything below renders
  const tabKeysRef = useRef(new Map()); // tab id -> its project's key (the shown tab's is set after each render, below)
  const bindRef = useRef(null); // TASKS.csv #5487 — the writers of the shown project (lib/boundWriters.js)
  const restoreKeyRef = useRef(null); // a tab coming forward keeps its key: set just before its payload is loaded
  // TASKS.csv #3963 — the tab that holds a project (null once it is closed): where a job's early notices go, whichever tab is shown now
  const tabIdOfProjectKey = useCallback((key) => (key == null ? null : key === projectKeyRef.current ? activeTabIdRef.current : [...tabKeysRef.current].find(([, k]) => k === key)?.[0] || null), []);
  const getProjectToken = useCallback(() => ({ tabId: activeTabIdRef.current, seq: projectSeqRef.current, key: projectKeyRef.current }), []);
  const isSameProject = useCallback((tok) => !!tok && (tok.key ? tok.key === projectKeyRef.current : tok.tabId === activeTabIdRef.current && tok.seq === projectSeqRef.current), []);
  // TASKS.csv #2640 (side 2's Stage 1) — the last GemPy request as sent (modellingRuns.js): session only, not in FIELDS (never saved, never in
  // undo); tagged with the project it was made in, and read as null once another project is showing
  const [lastImplicitRequest, setLastImplicitRequestRaw] = useState(null);
  const setLastImplicitRequest = useCallback((r) => setLastImplicitRequestRaw(r ? { ...r, projectToken: getProjectToken() } : null), []); // getProjectToken is stable (#2769: no deps here)
  const newerFormatTabsRef = useRef(new Map()); // TASKS.csv #342 — tab id -> the newer file format it came from; the autosave keeps it (#4804)
  // TASKS.csv #4639-#4641 — a save takes the text when it is asked and lands later. Each tab counts the changes made to it, so a finished save
  // marks it saved only if there were none meanwhile; the writes of one tab go one after the other, so an older text never lands on a newer one
  const editsRef = useRef(new Map()); // tab id -> changes made to it
  const noteEdit = (id = activeTabIdRef.current) => editsRef.current.set(id, (editsRef.current.get(id) || 0) + 1);
  // TASKS.csv #5339 — a section window's unsaved lines go to the project that has the section: the shown one, else its stashed tab (marked unsaved), else
  // they are held until a project that has it is shown (a message can arrive while another project is loading)
  const heldDraftsRef = useRef(new Map());
  const setSectionDraft = useCallback((id, draft) => {
    const has = (list) => !!list?.some((s) => s.id === id), shown = activeTabIdRef.current;
    const loading = projectLoadingRef.current || tabKeysRef.current.get(shown) !== projectKeyRef.current;
    heldDraftsRef.current.delete(id);
    lateRef.current.late.writer?.flush(); // #5487
    if (!loading && has(liveRef.current.sections)) { setProject((p) => withSectionDraft(p, id, draft)); return; }
    const tab = autosaveTabsRef.current.workspaceTabs.find((t) => t.id !== shown && t.payload && has(t.payload.sections));
    if (!tab) { heldDraftsRef.current.set(id, draft); return; }
    if (withSectionDraft(tab.payload.project, id, draft) === tab.payload.project) return;
    noteEdit(tab.id);
    setWorkspaceTabs((prev) => prev.map((t) => (t.id === tab.id && t.payload ? { ...t, dirty: true, payload: { ...t.payload, project: withSectionDraft(t.payload.project, id, draft) } } : t)));
  }, []);
  useEffect(() => {
    for (const [id, draft] of heldDraftsRef.current) {
      if (!sections.some((s) => s.id === id)) continue;
      heldDraftsRef.current.delete(id);
      setProject((p) => withSectionDraft(p, id, draft));
    }
  }, [sections]);
  const replacedRef = useRef(new Map()); // tab id -> times another project was put into the same tab (restoreAutosave)
  const saveTurnsRef = useRef(new Map()); // tab id -> the latest save's turn: resolves with the path written
  // Whether the active tab has changed since it was last loaded/created/saved. Piggybacks on the
  // undo-tracking effect further down (which already detects "a real tracked change happened" on
  // every meaningful edit) rather than a separate deep-diff against a saved snapshot — cheap, and
  // reuses an already-correct detector instead of adding a second one that could disagree with it.
  // Shares that effect's tracked-field scope, so edits to project name/EPSG, themes, saved layout
  // templates, or db connection profiles don't flip this — a known gap (those fields DO still save/
  // load correctly, only this indicator can miss them), not worth widening undo's own tracked-field
  // set just to fix.
  const [activeTabDirty, setActiveTabDirty] = useState(false);

  // TASKS.csv #553 — Save writes straight back to the project's own file (the path it was opened from or last saved
  // to, kept per workspace tab); only a new project, Save As, or a path the main process won't allow asks where.
  // TASKS.csv #3638 — a tab restored from the crash-recovery copy is tied to the file it was working on (`filePath`, `recovered: true`). Its first Save asks, in the app's own dialog (App draws it from
  // saveChoice: components/SaveRecoveredModal.jsx): 'over' writes over the original, 'new' goes to Save As, 'cancel' leaves everything. The answer comes back through answerSaveChoice.
  const [saveChoice, setSaveChoice] = useState(null); // { file } | null
  const saveChoiceResolveRef = useRef(null);
  const askSaveChoice = (file, changed) => new Promise((resolve) => { saveChoiceResolveRef.current?.("cancel"); saveChoiceResolveRef.current = resolve; setSaveChoice(changed ? { file, changed } : { file }); });
  const answerSaveChoice = useCallback((choice) => { const r = saveChoiceResolveRef.current; saveChoiceResolveRef.current = null; setSaveChoice(null); r?.(choice); }, []);
  const saveProject = useLatestCallback(async ({ saveAs = false } = {}) => {
    const tabId = activeTabId; // #4640 — the tab this save belongs to, whichever is shown when it lands
    // TASKS.csv #342 — last chance before an older build overwrites fields it can't see.
    if (newerFormatTabsRef.current.has(tabId) && !await askConfirm(tr("This is from a newer GeoStrix: saving here permanently drops what it added. Save anyway?"))) return { ok: false, cancelled: true };
    // TASKS.csv #467 — a failed save (disk full, no permission, OneDrive lock, a project too big to
    // serialise) used to be an unhandled rejection whose only sign was a missing "Saved". It now returns
    // {ok:false, error} for the caller to show; nothing about the open project changes.
    // TASKS.csv #3638 — before anything is built: a recovered tab asks once whether to write over the original file
    let saveAsNew = saveAs;
    const recoveredTab = workspaceTabs.find((t) => t.id === tabId), reducedFrom = recoveredTab?.reducedFrom;
    if (!saveAs && recoveredTab?.recovered && recoveredTab.filePath) {
      const answer = await askSaveChoice(recoveredTab.filePath.split(/[\\/]/).pop());
      if (answer !== "over" && answer !== "new") return { ok: false, cancelled: true };
      if (answer === "new") saveAsNew = true;
    }
    // #4640 — a question was up and another tab is shown now: what is live is not this project, and must not be written to its file
    if (activeTabIdRef.current !== tabId) return { ok: false, cancelled: true };
    const taken = { edits: editsRef.current.get(tabId) || 0, replaced: replacedRef.current.get(tabId) || 0 }; // #4639 — as the text is taken
    const before = saveTurnsRef.current.get(tabId) || Promise.resolve(null); // #4641 — the save of this tab asked before this one
    let done, earlier = null, wrote = null;
    saveTurnsRef.current.set(tabId, new Promise((r) => { done = r; }));
    let res, keptTitle = null; // keptTitle: TASKS.csv #3611 / #3612 — the title this save keeps (set inside the try, used after it)
    try {
    try {
    // TASKS.csv #3140 — the file's text from the per-field JSON the autosave caches (projectPartsSliced: the same characters as JSON.stringify of
    // snapshotCurrentPayload(), which is payloadFromFields(liveRef.current); test/forgetCompact3140): a big Table layer is not encoded a second time,
    // and the autosave can forget its compact copy. liveRef.current is this render's own object: an edit made while the build awaits is a new one.
    // TASKS.csv #3611 / #3612 — the first save of a project that already has a name (a sample's, one typed) keeps it as its title, in the file written now: the file's name replaces project.name below, and a sheet must not change its title
    keptTitle = titleToKeep(liveRef.current.project, { hadFile: !!workspaceTabs.find((t) => t.id === tabId)?.filePath });
    const content = joinParts(await projectPartsSliced(keptTitle ? { ...liveRef.current, project: withProjectTitle(liveRef.current.project, keptTitle) } : liveRef.current));
    earlier = await before; // #4641 — the older text is on disk (or has failed) before this one is written
    // the file the earlier save just chose, or the tab's own (saveAsNew: #3638)
    const knownPath = !saveAsNew ? earlier || autosaveTabsRef.current.workspaceTabs.find((t) => t.id === tabId)?.filePath : null;
    if (knownPath) res = tabOfFile(knownPath, tabId) ? { ok: false, inUse: true, filePath: knownPath } : await saveFileTo({ filePath: knownPath, content, project: true }); // #4752
    // TASKS.csv #5319 — changed by another computer since this project was opened or saved: overwrite it, or keep both
    let copy = false;
    if (res?.changed) {
      const answer = await askSaveChoice(knownPath.split(/[\\/]/).pop(), true);
      if (answer === "over") res = await saveFileTo({ filePath: knownPath, content, project: true, overwrite: true });
      else if (answer === "new") { res = null; copy = true; } else return { ok: false, cancelled: true };
    }
    if (!res || res.notAllowed) res = await saveFile({ quiet: true,
      // TASKS.csv #186 — project format renamed from .geox(.json) to .geostrix(.json). "json" stays
      // in the filter list so old .geox.json project files the user already has on disk still show up
      // and open fine (JSON.parse doesn't care about the filename, and both extensions end in "json").
      // #5540; #6056 — nor the name of the file this project was read from without the parts it could not read: the damaged original, or the good one a recovery belongs to
      suggestedName: freeProjectName(`${(project.name || "project").replace(/[^\w\- ]/g, "")}${copy ? " copy" : ""}`, [...autosaveTabsRef.current.workspaceTabs.filter((t) => t.id !== tabId).map((t) => t.filePath), reducedFrom && `${fileNameToProjectName(String(reducedFrom).split(/[\\/]/).pop())}.geostrix.json`]),
      filters: [{ name: "GeoStrix Project", extensions: ["geostrix.json", "geox.json", "json"] }],
      content, project: true, reduced: !!reducedFrom,
      avoid: autosaveTabsRef.current.workspaceTabs.filter((t) => t.id !== tabId && t.filePath).map((t) => t.filePath), // #4643
    });
    } catch (err) {
      // strip Electron's IPC wrapper ("Error invoking remote method 'save-file': Error: ...") so the user sees the OS message
      return { ok: false, error: String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, "") };
    }
    if (res.ok) { wrote = res.filePath || null; savedInto(tabId, taken, res.filePath, keptTitle); }
    return res;
    } finally { before.then((path) => done(wrote || path)); } // #5662 — never before the save ahead of this one has ended, also when this one failed early
  });
  // TASKS.csv #4639 / #4640 — what a finished save does: to the tab it was taken from, marked saved only if nothing changed in it since
  const savedInto = (tabId, taken, filePath, keptTitle) => {
    const { workspaceTabs: tabs, activeTabDirty: shownDirty } = autosaveTabsRef.current, shown = activeTabIdRef.current;
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab || (replacedRef.current.get(tabId) || 0) !== taken.replaced) return; // closed, or the tab holds another project now
    const unchanged = (editsRef.current.get(tabId) || 0) === taken.edits;
    // TASKS.csv #199 — derive the display name from the actual saved file path (a "Save As" can
    // rename the file), not from whatever project.name happened to be before this save — that field
    // was never being kept in sync with the real on-disk file name, which is the actual bug behind
    // the tab/title bar always reading "Untitled project" even for a saved, named file.
    const savedFileName = filePath ? filePath.split(/[\\/]/).pop() : null;
    const displayName = fileNameToProjectName(savedFileName) || (tabId === shown ? liveRef.current.project.name : tab.name);
    const titled = (p) => ({ ...withProjectTitle(p, p.title || keptTitle), name: displayName }); // #3611 — the file's kept title is the project's too, unless one was typed meanwhile (#5384)
    if (tabId === shown) {
      if (unchanged) setActiveTabDirty(false);
      setProject(titled);
    }
    // TASKS.csv #34 — keep the workspace tab bar's label in sync with whatever the project was
    // just saved as, and clear its own dirty flag now that this tab's on-disk copy matches what it
    // holds. Undo history deliberately still survives a save (you can undo past a save point, same
    // as most editors) — only the tab-dirty *indicator* resets here, tracked separately from undo
    // for exactly this reason. A tab left meanwhile gets the name in its stored payload too.
    setWorkspaceTabs((list) => list.map((t) => (t.id === tabId ? { ...t, name: displayName, recovered: false /* #3638 */, ...(unchanged ? { dirty: false } : {}), ...(filePath ? { filePath } : {}),
      ...(t.payload ? { payload: { ...t.payload, project: titled(t.payload.project || {}) } } : {}) } : t)));
    // A real save just happened — the crash-recovery snapshot's whole job was to protect work that
    // hadn't reached a real save yet. TASKS.csv #340 / #4640 — it goes only when no tab, as they are now, has unsaved work
    if (unchanged && !tabs.some((t) => t.id !== tabId && (t.id === shown ? shownDirty : t.dirty))) dropRecoveryCopy();
  };

  // Shared by openProject (loading a user-picked file), restoreAutosave (loading the silent
  // crash-recovery snapshot), and workspace-tab switching (TASKS.csv #34) — same payload shape, same
  // fallbacks for older-version fields.
  const lastDroppedFieldsRef = useRef([]); // TASKS.csv #1262 — fields of the wrong shape the last load replaced
  const loadProjectPayload = useCallback((data, fallbackName) => {
    // TASKS.csv #199 — `fallbackName` (when given) is the real on-disk/tab display name, and takes
    // priority over whatever project.name happens to be saved INSIDE the file's own JSON payload —
    // that stored value could be stale (e.g. the file was renamed on disk since GeoStrix last wrote
    // it, or it simply predates this fix and was never anything but "Untitled project"). Falls back to
    // the payload's own name, then "Untitled project", only when no real file name is available at all
    // (e.g. restoring the silent crash-recovery autosave, which isn't a named file on disk).
    // Every field from the table (projectFields.js): older files just lack newer keys and get that field's empty
    // value; layers / voxel models are expanded from their compact form; pre-#69 flat layouts become "Page 1".
    const dropped = [];
    const vals = fieldsFromPayload(data, fallbackName, dropped);
    lastDroppedFieldsRef.current = dropped; // #1262 — openProject reports them
    // TASKS.csv #1081 — a file from before version 20 may carry connection profiles: moved to this computer's list
    { const fromFile = profilesFromFile(data); if (fromFile.length) setDbConnections((prev) => mergeDbProfiles(prev, fromFile)); } // #1263
    applyLoadedFields(vals);
    return vals;
  }, []);
  // TASKS.csv #3493 — what every load does with a complete set of field values: set them, and treat it as a loaded project (the 3D View re-reads
  // everything, the camera and the clean state reset). loadProjectPayload builds the values from a file's payload; a reprojection has them
  // already (the live fields with the moved ones) and gives them here, without writing the whole project to columns and reading it back.
  const applyLoadedFields = useCallback((vals) => {
    takeDownQuestions(); // #5435 — what was being asked was about the project that is leaving
    setFields(vals);
    setViewerUiStateSeq((s) => s + 1);
    setLastCamState(null); // a different project's saved camera has no meaning here — fall back to the default view
    setPendingLayoutImages([]);
    extraDirtyBaseline.current = null; // #462 — a freshly loaded project is not "changed"
    undoRebaseline.current = true; setTimeout(() => { undoRebaseline.current = false; }, 0); // #478 (never left armed: it must not swallow a real edit)
    projectSeqRef.current++; // #466 — a different project now lives in this tab
    projectKeyRef.current = restoreKeyRef.current || newProjectKey(); restoreKeyRef.current = null; // #3953 — a tab shown again keeps its key
    setColourProject(projectKeyRef.current); // #5538
    setActiveTabDirty(false);
  }, []);

  // TASKS.csv #34 — multi-project workspace tabs. Deliberately NOT a rewrite of the ~20 individual
  // useState calls above into a keyed-by-project-id structure (every module calls useStore() assuming
  // one live project, and touching all of that would be a much bigger, much riskier change) — instead
  // each background tab just holds a full stashed payload (same shape as saveProject's, built via
  // snapshotCurrentPayload above) that gets swapped into the single live state on switch, the same
  // machinery openProject already used. The one tab that IS currently showing never carries its own
  // stashed payload (would just be a second, instantly-stale copy of the same data) — its payload is
  // always derived on demand from live state instead; see the `payload: null` used everywhere a tab
  // becomes active below, and dirty-checked via activeTabDirty instead of a payload diff. (workspaceTabs/
  // activeTabId/activeTabDirty themselves are declared earlier, just above saveProject — see that
  // comment for why.)
  // TASKS.csv #3492 (side 5) — a tab whose stashed payload holds column tables is expanded into rows a slice at a time first (the switch was one
  // main-thread task of the whole decode), then switched with the LATEST state (switchNow is a latest-callback). The switch is dropped if another
  // click, a close or an open came meanwhile (the sequence number, the tab that was active at the click, and the stashed payload being the one
  // that was expanded). The stashed payload itself stays compact; a small one switches at once, as before.
  const switchSeqRef = useRef(0);
  // TASKS.csv #3931 (side 1: the dev app hung on an MT import while the WA uranium sample's stored project was coming forward) — while a tab switch
  // expands its tables in slices, the OLD tab is still the active one: an import then saw an empty project, asked the blocking 'this project is
  // empty' CRS question (a native confirm: the window, and the expansion, stopped until it was answered) and put its data in the tab being left.
  // projectLoading says a project is coming forward; whenProjectLoaded() resolves once it has (at once when none is), so an import can wait.
  const [projectLoading, setProjectLoading] = useState(false);
  const projectLoadingRef = useRef(false), loadWaitersRef = useRef([]);
  const startProjectLoad = () => { projectLoadingRef.current = true; setProjectLoading(true); };
  const endProjectLoad = () => { if (!projectLoadingRef.current) return; projectLoadingRef.current = false; setProjectLoading(false); const w = loadWaitersRef.current; loadWaitersRef.current = []; for (const f of w) f(); };
  const whenProjectLoaded = useLatestCallback(() => (projectLoadingRef.current ? new Promise((ok) => { loadWaitersRef.current.push(ok); }) : Promise.resolve()));
  // TASKS.csv #5476 — a tab switch, New tab and Open snapshot the RENDERED fields and then replace them: a write still waiting to render (a run that
  // ended in the same turn as the click) was in neither project. When a field is written and not yet rendered (box.unrendered) rendered() waits for that
  // render (with nothing waiting they go on at once, #3492); the timer is for a caller inside React's act(). A reprojection too (#5577)
  const [renderTick, setRenderTick] = useState(0), renderWaitersRef = useRef([]);
  useLayoutEffect(() => { const w = renderWaitersRef.current; renderWaitersRef.current = []; for (const f of w) setTimeout(f, 0); }, [renderTick]); // a task of its own: inside this commit, a load's setTimeout below could run before its render
  const rendered = useCallback(() => box.unrendered && new Promise((ok) => { renderWaitersRef.current.push(ok); setRenderTick((n) => n + 1); setTimeout(ok, 100); }), []);
  const switchToTab = useLatestCallback(async (tabId) => {
    const seq = ++switchSeqRef.current; // first: a click back on the active tab also cancels a switch still expanding
    if (tabId === activeTabId) { endProjectLoad(); return; } // #3931: a click back on the active tab cancels a switch still expanding
    if (!workspaceTabs.some((t) => t.id === tabId)) { endProjectLoad(); return; }
    if (!(await leaveProjectWindows())) { endProjectLoad(); return; } // #5435
    const ok = await sectionWindowsMayClose(); // #2620 — asked in the app's own dialog since #4000, so this waits for the answer
    if (seq !== switchSeqRef.current) return; // a newer click came while the question was up: that one decides
    if (!ok) { endProjectLoad(); return; }
    return switchChecked(tabId, seq);
  });
  const switchChecked = useLatestCallback(async (tabId, seq) => { // the rest of the switch, on the state as it is now (the question may have taken a while)
    if (tabId === activeTabId) { endProjectLoad(); return; }
    const target = workspaceTabs.find((t) => t.id === tabId);
    if (!target) { endProjectLoad(); return; }
    const from = activeTabIdRef.current, stashed = target.payload, still = () => seq === switchSeqRef.current && activeTabIdRef.current === from;
    if (!payloadHasTables(target.payload)) { await rendered(); if (seq === switchSeqRef.current) { switchNow(tabId, null, null); endProjectLoad(); } return; }
    startProjectLoad(); // #3931
    expandPayloadSliced(stashed).then(async (expanded) => { await rendered(); if (still()) switchNow(tabId, stashed, expanded); })
      .finally(() => { if (seq === switchSeqRef.current) setTimeout(endProjectLoad, 0); }); // #3931 — the latest switch ends it (after its state lands); a newer one ends its own
  });
  // #4745 — loadProjectPayload builds every field before it sets any, so it goes first: one that cannot be built is said and changes nothing
  const loadTabOrSay = (tabId, payload, name) => {
    restoreKeyRef.current = tabKeysRef.current.get(tabId) || null; // #3953 — the same project as before, by its key
    try { loadProjectPayload(payload, name); return true; }
    catch (err) {
      restoreKeyRef.current = null;
      try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, message: tr("Unreadable tab: {error}", { error: err.message }) } })); } catch { /* no window */ }
      return false;
    }
  };
  const switchNow = useLatestCallback((tabId, stashed, expanded) => {
    const target = workspaceTabs.find((t) => t.id === tabId);
    if (!target || tabId === activeTabId) return;
    lateRef.current.late.writer?.flush(); // #5487 — a late write not yet in the payload goes in first
    const current = snapshotCurrentPayload();
    if (!loadTabOrSay(tabId, expanded && target.payload === stashed ? expanded : target.payload, target.name)) return;
    // TASKS.csv #3885 — the tab coming forward drops its stored payload (payload: null, as every active tab: its data is live now). It kept it, so the tab list
    // itself held the snapshot it was loaded from, and anything removed or replaced in that tab afterwards stayed alive through it (and counted as 'held by a tab')
    setWorkspaceTabs(workspaceTabs.map((t) => (t.id === activeTabId ? { ...t, name: project?.name || t.name, payload: current, dirty: activeTabDirty } : t.id === tabId ? { ...t, payload: null } : t)));
    // TASKS.csv #479 — loadProjectPayload marks a project clean (right for Open), but a tab you switch to keeps
    // ITS OWN unsaved state: switching used to clear it, so an unsaved tab could be closed with no prompt and
    // dropped out of autosave. (Called after loadProjectPayload: the later setState in the batch wins.)
    setActiveTabDirty(!!target.dirty);
    setActiveTabId(tabId);
    // TASKS.csv #340 — switching tabs used to autosaveClear() here, deleting the only crash-recovery copy
    // of the tab being left (its unsaved work now lives only in memory, as a stashed payload). The
    // autosave now carries every dirty background tab, so nothing is cleared on a switch.
    clearUndoHistory();
  }); // project name: #1218 — a tab left behind keeps the name it has now

  const newWorkspaceTab = useLatestCallback(async () => { // #4000: false when the person kept a section's unsaved lines (the question is in the app's own dialog, so this waits)
    if (!(await leaveProjectWindows())) return false; // #5435
    if (!(await sectionWindowsMayClose())) return false; // #2620
    await rendered(); // #5476
    return newTabNow();
  });
  const newTabNow = useLatestCallback(() => {
    const current = snapshotCurrentPayload();
    const id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setWorkspaceTabs([
      ...workspaceTabs.map((t) => (t.id === activeTabId ? { ...t, name: project?.name || t.name, payload: current, dirty: activeTabDirty } : t)),
      { id, no: freeTabNo(workspaceTabs), name: UNTITLED, payload: null, dirty: false },
    ]);
    setActiveTabId(id);
    newProject();
  });

  // TASKS.csv #1120 (review #1016, onboarding) — File > Open sample project: a new tab unless this one is still empty, then
  // the 3D View (the one ViewerModule instance) picks the request up and loads the sample once the fresh project renders
  const [sampleRequest, setSampleRequest] = useState(null);
  const hasWorkRef = useRef(false); // set below, where hasWork is computed
  const requestSampleProject = useLatestCallback(async (which) => {
    if (!(await leaveProjectWindows())) return false; // #5435 — an empty tab takes the sample itself; false: #5436
    if (hasWorkRef.current && (await newWorkspaceTab()) === false) return; // #2620 — the new tab was cancelled: never load the sample over this project
    setSampleRequest({ which, seq: Date.now() });
  });
  const clearSampleRequest = useCallback(() => setSampleRequest(null), []);

  // Opens a project file into a brand-new tab (never disturbs whatever's already open in other tabs —
  // this replaces the old single-project openProject, which used to overwrite the only project in
  // place; File > Open / Ctrl+O now always means "open into a new tab").
  // TASKS.csv #914 — `preRead`: a file already read (one Windows opened GeoStrix with), instead of the open dialog
  const tabOfFile = (filePath, except) => {
    const key = (p) => String(p || "").replace(/\//g, "\\").toLowerCase(); // Windows paths: case and slash insensitive
    return filePath ? autosaveTabsRef.current.workspaceTabs.find((t) => t.id !== except && t.filePath && key(t.filePath) === key(filePath)) : undefined;
  };
  const openTurnRef = useRef(Promise.resolve());
  // TASKS.csv #5304 — a changed COPY of the shown project, in its own file and its own tab ("Work on the mine grid", lib/mineGridCopy.js). make(live) -> { fields,
  // name } from the project as it is now, which is only read; step(n) before the text is made and before the file is asked for. Until then a stop leaves nothing.
  const saveCopy = useLatestCallback(async (make, step = async () => {}) => {
    const tok = getProjectToken(), stopped = { ok: false, cancelled: true };
    if (newerFormatTabsRef.current.has(activeTabId) && !await askConfirm(tr("This is from a newer GeoStrix: saving here permanently drops what it added. Save anyway?"))) return stopped; // #342
    if (!(await leaveProjectWindows()) || !(await sectionWindowsMayClose())) return stopped; // asked first: no file that is then not opened
    await rendered(); // #5577
    if (!isSameProject(tok)) return stopped;
    const live = liveRef.current, { fields, name } = await make(live), all = { ...live, ...fields, project: { ...(fields.project || live.project), name } };
    await step(3);
    const content = joinParts(await projectPartsSliced({ ...all, project: withProjectTitle(all.project, titleToKeep(live.project) || all.project.title) })); // #3611 — the sheets keep their title
    await step(3);
    const paths = autosaveTabsRef.current.workspaceTabs.map((t) => t.filePath).filter(Boolean);
    const res = await saveFile({ quiet: true, suggestedName: freeProjectName(name.replace(/[\\/:*?"<>|]/g, "-"), paths), filters: [{ name: "GeoStrix Project", extensions: ["geostrix.json", "geox.json", "json"] }], content, project: true, reduced: !!autosaveTabsRef.current.workspaceTabs.find((t) => t.id === activeTabId)?.reducedFrom /* #6056 */, avoid: paths });
    if (!res.ok) return res;
    const opened = await openProject({ ...res, content });
    return opened.ok ? opened : { ...opened, savedTo: res.filePath };
  });
  // TASKS.csv #4742 — the rest of an open, on the tabs as they are NOW: the picker, the question and the decode all wait, and a tab changed
  // or opened meanwhile must keep its work and its unsaved mark
  const openNow = useLatestCallback((res, data, newer) => {
    const open = tabOfFile(res.filePath);
    if (open) { switchToTab(open.id); return { ok: true, alreadyOpen: true }; }
    const current = snapshotCurrentPayload();
    const id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    // TASKS.csv #199 — the tab/title should show the actual opened file's name, not whatever
    // project.name happens to be stored inside that file's own JSON (see loadProjectPayload's
    // comment for why that field can be stale/wrong). res.filePath (Electron) or res.name (browser
    // fallback, already just a bare file name) both still carry GeoStrix's own save extension.
    const openedFileName = res.filePath ? res.filePath.split(/[\\/]/).pop() : res.name;
    const displayName = fileNameToProjectName(openedFileName) || data.project?.name || UNTITLED;
    // #914 — the one empty, untouched tab a fresh start shows is replaced rather than left beside the project
    // #983 — and never a tab that is itself an opened file, even an empty one (a second launch file replaced the first)
    const replaceEmpty = workspaceTabs.length === 1 && !activeTabDirty && !autosaveRef.current?.hasWork && !workspaceTabs.find((t) => t.id === activeTabId)?.filePath;
    const tLoad = performance.now();
    const loaded = loadProjectPayload(data, displayName); // first (#4745): a file it cannot build changes nothing
    performance.measure?.("GeoStrix: loadProjectPayload", { start: tLoad }); // #1657
    switchSeqRef.current++; endProjectLoad(); // a tab switch still expanding is dropped
    setWorkspaceTabs([
      ...(replaceEmpty ? [] : workspaceTabs.map((t) => (t.id === activeTabId ? { ...t, name: project?.name || t.name, payload: current, dirty: activeTabDirty } : t))),
      { id, no: replaceEmpty ? 1 : freeTabNo(workspaceTabs), name: displayName, payload: null, dirty: false, filePath: (!lastDroppedFieldsRef.current.length && res.filePath) || null, ...(lastDroppedFieldsRef.current.length ? { reducedFrom: res.filePath || true } : {}) /* #6056 */ }, // #553; #5630
    ]);
    setActiveTabId(id);
    if (newer) newerFormatTabsRef.current.set(id, newer);
    // TASKS.csv #340 — opening a project into a new tab no longer deletes the crash-recovery copy:
    // the tab it was opened beside may hold hours of unsaved work (Ctrl+O to glance at an old project,
    // then a crash, used to lose it). The autosave tick rewrites it from the current tabs.
    clearUndoHistory();
    return { ok: true, dropped: lastDroppedFieldsRef.current, repeated: lastDroppedFieldsRef.current.repeated /* #5766 */, tieSingular: !!singularTieOf(data.project), file: res.filePath, data, loaded }; // #1262; tieSingular: #4633; the last three: #5763
  });
  const openProject = useLatestCallback(async (preRead = null) => {
    // Generic "json" filter (not "geostrix.json" specifically) so both new .geostrix.json files and
    // pre-rename .geox.json files a user already has saved are still selectable/openable here.
    const res = preRead?.content != null ? preRead : await openFile({ filters: [{ name: "GeoStrix Project", extensions: ["json"] }] });
    if (!res.ok) return res;
    if (!(await sectionWindowsMayClose())) return { ok: false, canceled: true }; // #2620
    // TASKS.csv #955 — a file already open in a tab (double-clicked again in Explorer, or picked again in File > Open)
    // switches to that tab: a second tab on the same file let two copies be saved over each other
    const open = tabOfFile(res.filePath);
    if (open) { switchToTab(open.id); return { ok: true, alreadyOpen: true }; }
    try {
      // TASKS.csv #1657 — the open's two costs as performance measures (DevTools > Performance, or performance.getEntriesByType("measure")),
      // so a slow open can say which: the file's JSON.parse, then loadProjectPayload (expanding the compact tables, every collection set)
      const tParse = performance.now();
      let data = JSON.parse(res.content);
      performance.measure?.("GeoStrix: project JSON.parse", { start: tParse, detail: { bytes: res.content.length } });
      const lazy = await saveLazy(), check = lazy.checkProjectFile(data); // TASKS.csv #342
      if (!check.ok) return { ok: false, error: check.error };
      if (check.newer && !await askConfirm(tr("This project was saved by a newer GeoStrix (file format {newer}; this version reads up to {reads}). What that version added will not be shown, and saving it here would remove it from the file for good.\n\nOpen it anyway? (Update GeoStrix to keep everything.)", { newer: check.newer, reads: PROJECT_VERSION }))) return { ok: false, cancelled: true };
      data = await lazy.oldSampleCredit(await expandPayloadSliced(lazy.holeNamesAsText(lazy.withoutBadCounts(data)))); // #5796; #4686; #5644; TASKS.csv #3423 — the column tables built into rows a slice at a time (one 1.4-1.9 s task before), before anything changes
      // #4742 — opens go one at a time, each on the tabs the one before has rendered
      const turn = openTurnRef.current.then(async () => {
        if (!tabOfFile(res.filePath) && !(await leaveProjectWindows())) return { ok: false, cancelled: true }; // #5435 (a file already open: switchToTab asks)
        await rendered(); // #5476
        const shown = new Promise((ok) => tabSyncWaitersRef.current.push(ok)); // asked before the commit: it may render at once
        const r = openNow(res, data, check.newer);
        if (!r.alreadyOpen) { await projectTaken(res.version, !!r.dropped.length); await shown; } // #6002 — only now is what was read this tab's version
        return r;
      });
      openTurnRef.current = turn.catch(() => {});
      return await turn;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Closes a tab, confirming first if it (or its stashed copy) has unsaved changes. Closing the last
  // remaining tab is equivalent to New Project rather than leaving zero tabs, which the tab bar isn't
  // built to represent.
  const closeWorkspaceTab = useLatestCallback(async (tabId) => {
    if (!workspaceTabs.some((t) => t.id === tabId)) return;
    if (tabId === activeTabId && !(await leaveProjectWindows())) return; // #5435
    if (tabId === activeTabId && !(await sectionWindowsMayClose())) return; // #2620 — closing the shown project closes its section windows
    await closeNow(tabId, null);
  });
  // TASKS.csv #5429 — saves one tab for a close: shown first, so a Save As dialog is about the project on screen. -> true: it is on disk, unchanged since
  const saveTab = useLatestCallback(async (tabId) => {
    const settle = () => new Promise((r) => setTimeout(r, 0));
    if (autosaveTabsRef.current.activeTabId !== tabId) {
      await switchToTab(tabId); await whenProjectLoaded(); await settle();
      if (autosaveTabsRef.current.activeTabId !== tabId) return false;
    }
    const save = async (opts) => { const r = await saveProject(opts); return !r.ok && (r.error || r.inUse) ? (await saveLazy()).saveFailed(r, () => save({ saveAs: true })) : r; };
    const res = await save(); // #5664 — with the Save As offered after a failure: saveFailed hands back what it gave, and a second failure is said too
    await settle();
    return !!res?.ok && autosaveTabsRef.current.activeTabId === tabId && !autosaveTabsRef.current.activeTabDirty;
  });
  // Save on the app's close question: every tab with unsaved changes, one at a time. -> true: none is left unsaved
  const saveAllForClose = useLatestCallback(async () => {
    const tried = new Set();
    for (;;) {
      const { workspaceTabs: tabs, activeTabId: shown, activeTabDirty: dirty } = autosaveTabsRef.current;
      const id = dirty ? shown : tabs.find((t) => t.id !== shown && t.dirty)?.id;
      if (!id) return true;
      if (tried.has(id) || !(await saveTab(id))) return false;
      tried.add(id);
    }
  });
  // TASKS.csv #4743 — on the tabs as they are NOW (a question waits: a job can finish, a project can be opened meanwhile). `agreed`: the
  // tab's change count the person said to discard; changed since, they are asked again
  const closeNow = useLatestCallback(async (tabId, agreed) => {
    const tab = workspaceTabs.find((t) => t.id === tabId);
    if (!tab) return;
    const dirty = tabId === activeTabId ? activeTabDirty : tab.dirty, edits = editsRef.current.get(tabId) || 0;
    if (dirty && agreed !== edits) {
      // TASKS.csv #5429 — Save is offered here as on the app's close
      const answer = await askChoice(tr("\"{name}\" has unsaved changes.", { name: openTabLabels(workspaceTabs, activeTabId, project, liveRef.current.collars)[workspaceTabs.indexOf(tab)] /* #5935 */ }),
        [{ label: tr("Cancel"), value: "cancel" }, { label: tr("Don't save"), value: "discard" }, { label: tr("Save"), value: "save", primary: true }]);
      if (answer === "discard") await closeNow(tabId, edits);
      else if (answer === "save" && await saveTab(tabId)) await closeNow(tabId, null);
      return;
    }
    const remaining = workspaceTabs.filter((t) => t.id !== tabId);
    if (tabId !== activeTabId) { setWorkspaceTabs(remaining); return; }
    if (!remaining.length) {
      const id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      dropRecoveryCopy(); // the only tab, closed after a confirm
      newProject();
      setWorkspaceTabs([{ id, no: 1, name: UNTITLED, payload: null, dirty: false }]);
      setActiveTabId(id);
      return;
    }
    const next = remaining[0];
    if (!loadTabOrSay(next.id, next.payload, next.name)) return;
    setActiveTabDirty(!!next.dirty); // #479 — see switchToTab
    setActiveTabId(next.id);
    clearUndoHistory(); // #340 — no autosaveClear(): other tabs may still hold unsaved work
    setWorkspaceTabs(remaining);
  });

  // TASKS.csv #33 — autosave / crash recovery. Periodically (and silently — no save dialog) writes
  // the full project payload to a fixed location, refreshed on an interval while there's actually
  // something to lose. This is a safety net for a crash/power-loss before the user hits the real
  // "Save", not a replacement for it — real saves and explicit discards both clear it (see
  // saveProject, openProject, newProject, discardAutosave above/below) so a stale snapshot never
  // outlives its usefulness or gets offered up after the user has already moved on.
  // TASKS.csv #4680 — what may not be replaced or left out of the recovery copy: data, unsaved edits of any kind (a layout page, a setting) or a
  // file of its own. A pristine new project is none of these. hasData alone is "nothing loaded yet" (an import may adopt its CRS, #607)
  const hasData = projectHasContent(live), hasWork = hasData || activeTabDirty || !!workspaceTabs.find((t) => t.id === activeTabId)?.filePath;
  hasWorkRef.current = hasWork; // hasWorkRef: #1120 // #513 — every project field, not a hand-kept list (#316/#317 had to add map layers by hand)
  const autosaveRef = useRef({ ...live, hasWork });
  autosaveRef.current = { ...live, hasWork };
  // TASKS.csv #340 — the tabs themselves ride along so the autosave can include every DIRTY background
  // tab (a stashed payload lives only in memory otherwise).
  const autosaveTabsRef = useRef({ workspaceTabs, activeTabId, activeTabDirty });
  autosaveTabsRef.current = { workspaceTabs, activeTabId, activeTabDirty };
  // TASKS.csv #3953 (Matt's first-time test, data integrity) — a grade shell finished into another project after its own was closed. Every long job
  // starts here (startProjectJob), and delivers through job.landing(): into its own project only (lib/projectJobs.js says how). The messages go to
  // App's banner (jobNotes), seen on every module.
  const [jobNotes, setJobNotes] = useState([]);
  const tabSyncWaitersRef = useRef([]); // a job landing while the shown tab's key is not set yet (the render after a switch) waits for it
  const jobsRef = useRef(null);
  const backgroundTabOfKey = (key) => [...tabKeysRef.current].find(([id, k]) => k === key && id !== activeTabIdRef.current)?.[0] || null;
  // TASKS.csv #5337 — a job delivers only once the 3D view has read the project now shown: woken before that, what it added to the view's own
  // lists was written over by the view's restore, or, with the view hidden behind another module (frozen), went into the other project's lists.
  // viewRef: the load counter (viewerUiStateSeq) the view has read, null while no view is mounted. viewWanted unfreezes it while a job waits.
  const viewRef = useRef(null), viewWaitersRef = useRef([]), loadSeqRef = useRef(viewerUiStateSeq);
  loadSeqRef.current = viewerUiStateSeq;
  const [viewWanted, setViewWanted] = useState(false);
  const viewBehind = () => viewRef.current !== null && viewRef.current !== loadSeqRef.current;
  const viewSynced = useCallback((seq) => {
    viewRef.current = seq;
    if (viewBehind()) return;
    setViewWanted(false);
    const w = viewWaitersRef.current; viewWaitersRef.current = []; for (const f of w) f();
  }, []);
  if (!jobsRef.current) jobsRef.current = createProjectJobs({
    activeKey: () => projectKeyRef.current,
    tabOfKey: (key) => { const id = backgroundTabOfKey(key), t = id && autosaveTabsRef.current.workspaceTabs.find((x) => x.id === id); return t ? { name: tabLabel(payloadTab(t)) } : null; },
    loading: () => projectLoadingRef.current || tabKeysRef.current.get(activeTabIdRef.current) !== projectKeyRef.current || viewBehind(),
    whenLoaded: () => new Promise((ok) => {
      if (projectLoadingRef.current) loadWaitersRef.current.push(ok);
      else if (tabKeysRef.current.get(activeTabIdRef.current) !== projectKeyRef.current) tabSyncWaitersRef.current.push(ok);
      else { viewWaitersRef.current.push(ok); setViewWanted(true); }
    }),
    markUnsaved: (key) => { const id = backgroundTabOfKey(key); if (id) { noteEdit(id); setWorkspaceTabs((prev) => prev.map((t) => (t.id === id ? { ...t, dirty: true } : t))); } },
    // #5337 — a note never says a result was added: the job itself says what it added, or why not. "delivered" only takes the waiting note away
    notify: (e) => setJobNotes((p) => {
      const waits = `${e.label}\n${e.project}`;
      if (e.kind === "delivered") return p.filter((n) => n.waits !== waits);
      return [...p.slice(-2), { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, level: e.kind === "held" ? "info" : "warning", ...(e.kind === "held" ? { waits } : {}),
        text: e.kind === "held" ? tr("{label} finished for \"{project}\", which is open in another tab: show that tab for the result.", { label: e.label, project: e.project })
        : e.kind === "cancelled" ? (e.reason === "replaced" ? tr("{label} cancelled: another project was opened in its tab.", { label: e.label }) : tr("{label} cancelled: its project was closed.", { label: e.label }))
        : e.kind === "cutoff" ? tr("{label} was cut off: its project closed before the rest was added.", { label: e.label }) // TASKS.csv #3963
        : tr("{label} was not added: its project is no longer open.", { label: e.label }) }];
    }),
  });
  const startProjectJob = useCallback((o) => jobsRef.current.start(o), []);
  const dismissJobNote = useCallback((id) => setJobNotes((p) => p.filter((n) => n.id !== id)), []);
  const runningJobs = useCallback(() => jobsRef.current.running().map((j) => j.label), []), dropJobs = useCallback(() => jobsRef.current.drop(), []); // #5465
  // TASKS.csv #5436 — several files or records imported one after another belong to the project they started in. const gone = startBatch(); then
  // gone() before each next one (and after an await, before anything is added): true once another project is shown, said once unless quiet.
  const batchFor = useCallback((tok) => importBatch(() => isSameProject(tok), (text) => setJobNotes((p) => [...p.slice(-2), { id: `batch_${Date.now()}`, level: "warning", text }])), []);
  const startBatch = useCallback(() => batchFor(getProjectToken()), []); // all stable
  // After each render: the shown tab holds the live key; a key no tab holds any more is a project closed (its tab gone) or replaced (its tab holds
  // another now: File > Open into the empty tab, a reprojection): its jobs are cancelled. Then the jobs waiting for the shown project land.
  useLayoutEffect(() => {
    for (const { key, reason } of syncTabKeys(tabKeysRef.current, workspaceTabs.map((t) => t.id), activeTabId, projectKeyRef.current)) { jobsRef.current.projectClosed(key, reason); forgetEstimates(key); planKeptModule().then((m) => m.forgetPlan(key)); lateRef.current.late.writer?.closed(key); } // #4659: its remembered estimation settings go too; #4670: its Maps plan set-up
    const w = tabSyncWaitersRef.current; tabSyncWaitersRef.current = []; for (const f of w) f();
    jobsRef.current.projectShown(projectKeyRef.current);
  });
  // TASKS.csv #340 — while a recovery banner is waiting for Restore/Discard, autosave must not run: the
  // first tick after the user started working would otherwise overwrite the very file being offered.
  const autosaveHoldRef = useRef(false);
  // TASKS.csv #465 — the crash-recovery data being held (see checkAutosave), and a notice for App when it
  // was moved into tabs automatically.
  const heldAutosaveRef = useRef(null);
  const [recoveryStashed, setRecoveryStashed] = useState(null);
  const [autosaveHeld, setAutosaveHeld] = useState(null); // TASKS.csv #5663 — why autosave is off for the session: kept here, over the remount of <App> a language change makes
  const recoveryRef = useRef(null); // lib/saveLazy.js: there once checkAutosave has a copy to offer (lib/recoveryRestore.js)
  // TASKS.csv #341 — references of what was last written; an unchanged project is not re-serialised
  // every 60 s (the old tick stringified rasters/terrain/surfaces every minute regardless).
  const lastAutosaveSigRef = useRef(null);
  const autosaveSentRef = useRef(new Map()); // #1975 — the parts the main process holds (key -> the JSON text sent)
  const autosaveBgRef = useRef(null); // #1975 — { key: [payload, name, ...], text } of the background tabs last written
  const autosaveBuildingRef = useRef(false); // TASKS.csv #3104 — a write is being built a piece at a time: the next tick waits
  const autosaveTickRef = useRef(null), autosaveNowRef = useRef(false); // #4811 — a write wanted as soon as the tabs are in
  // TASKS.csv #4642 / #4646 — drop the recovery copy (a save, or the last tab closed): never while its question is waiting (it is another
  // session's work). The main process forgets its parts with it, so the next write sends every part
  const dropRecoveryCopy = () => {
    if (autosaveHoldRef.current) return;
    autosaveClear();
    autosaveSentRef.current = new Map();
    lastAutosaveSigRef.current = lastAutosaveSigRef.current && []; // still set: with nothing unsaved the next tick takes the status line down
  };
  useEffect(() => {
    const AUTOSAVE_INTERVAL_MS = 60000; // frequent enough to matter after a crash, infrequent enough not to be a perf/disk concern for a JSON payload this size
    const tick = () => {
      // TASKS.csv #465 — while the recovery banner is unanswered, the old autosave is kept intact (#340). But
      // the banner does not block work, and skipping every tick meant hours of NEW work had no crash copy.
      // As soon as there is new unsaved work, the recovered project moves into its own tab(s) — marked
      // unsaved, so the normal autosave below carries it too — and saving resumes. Nothing is lost either way.
      if (autosaveBuildingRef.current) return; // #3104 — the last write is still being built
      if (autosaveHoldRef.current) {
        const t = autosaveTabsRef.current;
        const held = heldAutosaveRef.current;
        const newWork = (autosaveRef.current.hasWork && t.activeTabDirty) || t.workspaceTabs.some((x) => x.id !== t.activeTabId && x.dirty && x.payload);
        if (!held || !newWork) return;
        autosaveHoldRef.current = false; heldAutosaveRef.current = null;
        const back = recoveryRef.current.recoveredTabs(held, recoveryRef.current.checkProjectFile(held).newer, newerFormatTabsRef.current, t.workspaceTabs);
        setWorkspaceTabs((prev) => [...prev, ...back]);
        setRecoveryStashed(tabLabel(payloadTab(back[0])));
        autosaveNowRef.current = true; // #4811 — both are written as soon as the recovered tab is in, not an interval later
        return;
      }
      const snap = autosaveRef.current;
      const { workspaceTabs: tabs, activeTabId: activeId, activeTabDirty: activeDirty } = autosaveTabsRef.current;
      const background = tabs.filter((t) => t.id !== activeId && t.dirty && t.payload);
      const activeWorth = snap.hasWork && activeDirty;
      if (!activeWorth && !background.length) {
        // Nothing unsaved anywhere: a leftover recovery file would only offer already-saved work later.
        if (lastAutosaveSigRef.current) { // #3619 — nothing unsaved: the line goes
          const there = lastAutosaveSigRef.current = []; autosaveSentRef.current = new Map(); sayAutosave({ at: null });
          autosaveClear().then((r) => { if (r?.ok !== false && lastAutosaveSigRef.current === there) lastAutosaveSigRef.current = null; }, () => {}); // #5385 — forgotten only once it is gone
        }
        return;
      }
      const { hasWork: _drop, ...payload } = snap;
      const sig = [...Object.values(payload), activeWorth, ...background.map((t) => t.payload)];
      const last = lastAutosaveSigRef.current;
      if (last && last.length === sig.length && last.every((v, i) => v === sig[i])) return; // unchanged since the last write
      lastAutosaveSigRef.current = sig;
      // TASKS.csv #1975 — only the fields (and background tabs) that changed are compacted and stringified again; the text is the same
      // as JSON.stringify of the same payload (#448: layers #374 / voxel models #321 compact)
      // the background tabs' text is kept while the same tabs (same payload objects and names) are unsaved: a list of recovered
      // projects ran to 330 MB and was joined again every minute
      const activeFile = tabs.find((t) => t.id === activeId)?.filePath || null; // TASKS.csv #3638 — the file the recovered work belongs to
      const activeFrom = tabs.find((t) => t.id === activeId)?.reducedFrom; // #6057
      const bgKey = background.flatMap((t) => [t.payload, t.name, t.filePath, t.no, t.reducedFrom]), bgLast = autosaveBgRef.current;
      const bgText = bgLast && bgLast.key.length === bgKey.length && bgLast.key.every((v, i) => v === bgKey[i]) ? bgLast.text
        : `[${background.map((t) => `{"name":${JSON.stringify(t.name)},"no":${t.no || 0},"filePath":${JSON.stringify(t.filePath || null)},${t.reducedFrom ? `"reducedFrom":${JSON.stringify(t.reducedFrom)},` : ""}"newerFormat":${newerFormatTabsRef.current.get(t.id) || 0},"payload":${cachedJson(t.payload, (pl) => ({ ...pl, layers: compactLayers(pl.layers), voxelModels: compactVoxelModels(pl.voxelModels) }))}}`).join(",")}]`;
      autosaveBgRef.current = { key: bgKey, text: bgText };
      // TASKS.csv #3104 — built a piece at a time (projectPartsSliced: the same text as projectParts), not in one main-thread task; the payload
      // is the snapshot taken above, so a change meanwhile is simply the next tick's
      autosaveBuildingRef.current = true;
      const sent = autosaveSentRef.current; // #4683 — every drop of the copy puts a new map here
      projectPartsSliced(payload, { activeDirty: activeWorth }).then(async (parts) => {
        parts.push(["backgroundTabs", bgText], ["autosavedAt", String(Date.now())], ["activeFilePath", JSON.stringify(activeFile)], ...(activeFrom ? [["activeReducedFrom", JSON.stringify(activeFrom)]] : []), ["tabNo", String(tabs.find((t) => t.id === activeId)?.no || 0)] /* #5935 */, ["newerFormat", String(newerFormatTabsRef.current.get(activeId) || 0)]); // #3638; #4804
        await (await saveLazy()).sendAutosave(parts, autosaveSentRef, lastAutosaveSigRef, sent); // #1975 / #4646
      }).catch(async (err) => (await saveLazy()).autosaveFailed(err?.message || err, autosaveSentRef, lastAutosaveSigRef))
        .finally(() => { autosaveBuildingRef.current = false; });
    };
    autosaveTickRef.current = tick;
    const id = setInterval(tick, AUTOSAVE_INTERVAL_MS);
    const off = globalThis.window?.desktop?.onSessionEnding?.(() => autosaveTickRef.current?.()); // #5328 — Windows is signing out: the recovery copy now
    return () => { clearInterval(id); off?.(); };
  }, []);
  useEffect(() => { if (autosaveNowRef.current) { autosaveNowRef.current = false; autosaveTickRef.current(); } }, [workspaceTabs]); // #4811

  // Called once on app startup (see App.jsx) to check whether a crash-recovery snapshot exists.
  // Returns metadata only — doesn't touch current state — so App.jsx can show a banner and let the
  // user choose restore vs. discard rather than silently overwriting whatever's already open.
  const checkAutosave = useCallback(async () => {
    autosaveHoldRef.current = true; // #340 / #4642 — from the first read until the user answers, nothing writes over or removes the copy
    let found; // lib/recoveryRead.js, loaded on use (#476). A copy that was not read is not written over: the hold stays, and it is said
    try { found = await (recoveryRef.current = await saveLazy()).readRecovery(); } catch (err) { found = { unread: err.message }; }
    if (found?.unread) { sayAutosave({ at: null, failed: true, error: found.unread }); setAutosaveHeld(found); return null; }
    if (found?.data) heldAutosaveRef.current = found.data; // #465
    else autosaveHoldRef.current = false;
    return found;
  }, []);
  const restoreAutosave = useLatestCallback((data) => {
    autosaveHoldRef.current = false; heldAutosaveRef.current = null;
    const restored = recoveryRef.current.restoreRecovered(data, recoveryRef.current.checkProjectFile(data).newer, {
      hasWork: autosaveRef.current.hasWork, activeId: activeTabIdRef.current, open: autosaveTabsRef.current.workspaceTabs, newerTabs: newerFormatTabsRef.current,
      load: loadProjectPayload, setTabs: setWorkspaceTabs, setDirty: setActiveTabDirty, clearUndo: clearUndoHistory,
      replaced: (id) => { replacedRef.current.set(id, (replacedRef.current.get(id) || 0) + 1); noteEdit(id); }, // #4640 — a save still running was of what the tab held before
    });
    lastAutosaveSigRef.current = []; // #4810 — the copy on disk is this session's now: the next tick rewrites it, or drops it when nothing is unsaved
    return restored;
  });
  // #4814 — answers what the delete did. Failed: the copy is still held (nothing writes over it) and can be discarded again
  const discardAutosave = useCallback(async () => {
    const held = heldAutosaveRef.current;
    heldAutosaveRef.current = null; // no tick moves it into tabs while it is being deleted
    let r;
    try { r = await autosaveClear(); } catch (err) { r = { ok: false, error: err.message }; }
    if (r?.ok === false) { heldAutosaveRef.current = held; return r; }
    autosaveHoldRef.current = false; lastAutosaveSigRef.current = null; autosaveSentRef.current = new Map();
    return { ok: true };
  }, []);

  // TASKS.csv #31 — undo/redo. Snapshot-based rather than instrumenting every individual setter call
  // site across every module (collars/survey/layers/assays/customLayers/layoutElements/sections/
  // rasters/terrain/layerGroups are each mutated from several different components) — a snapshot diff
  // is far less invasive to wire up correctly and, since every one of these fields is already plain
  // JSON (they all round-trip through project save/load), cheap enough to clone wholesale on every
  // settled change rather than needing per-field patches.
  //
  // Debounced: a drag gesture (moving a Layout element, say) fires its setter on every mousemove —
  // without coalescing, undo would only ever step back one pixel at a time, and the history array
  // would balloon. Instead, a change starts (or extends) a quiet-period timer; only once nothing
  // tracked has changed for UNDO_DEBOUNCE_MS does the state from BEFORE that whole burst get pushed
  // as a single undo step. This means undo works at the granularity of "a drag", "an import", "a
  // delete" — not "one mousemove tick" — which is what a user actually wants to step back through.
  const UNDO_MAX = 60;
  const UNDO_DEBOUNCE_MS = 500;
  // TASKS.csv #220 — rasters/terrain excluded here (and from applySnapshot/the tracking effect's
  // dependency array below), same treatment voxelModels/themes/dbConnections/layoutTemplates already
  // get and for the same reason: this snapshot is deep-JSON.stringify-compared on every tracked change
  // (see the useLayoutEffect below), and a real GeoTIFF/DEM-derived raster or terrain grid is large
  // enough (measured: ~49ms per compare with just a 4MB raster loaded) that re-serializing it on every
  // unrelated edit (typing in a litho interval, say) added real, avoidable cost. Trade-off, same as the
  // existing exclusions: importing/removing/editing a raster or terrain surface is no longer undoable
  // and no longer flips the tab's unsaved-changes indicator — it IS still fully included in save/open
  // and autosave (autosaveRef below), so nothing is lost on disk, only from the in-session undo stack.
  // TASKS.csv #463 — layoutPages, not the active page's layoutElements: applySnapshot (a [] useCallback) used
  // the first render's setLayoutElements bound to "page_initial", so undo did nothing on other pages or wrote
  // one page's elements over another's; and a page SWITCH changed layoutElements' identity and recorded a
  // spurious undo step. The pages list is unchanged by switching and restores exactly.
  const undoSnapshot = () => { const snap = {}; for (const k of UNDO_KEYS) snap[k] = live[k]; snap.spectra = live.project.spectra; /* #5634 */ snap.surfaceIds = surfaceIds; /* TASKS.csv #3494 — not a project field: the ids of the model surfaces, so Undo can take one away or bring it back */ return snap; }; // #448: fields with track "undo"
  // Bug fix (found while adding plannedHoles to undo-tracking for #188 and testing redo end-to-end —
  // NOT a new bug, this affected every undo-tracked field, not just plannedHoles): `undo`/`redo` below
  // were `useCallback(fn, [applySnapshot])` (useLatestCallback since #2769's heap check, which runs the latest render's body), and `applySnapshot` never changes identity, so `undo`/
  // `redo` are created exactly ONCE, at mount — their function bodies permanently close over THAT
  // render's `undoSnapshot` identifier, which itself closed over whatever collars/survey/.../
  // plannedHoles were at mount (typically all empty, for a fresh project). Every later call to
  // `undo()`'s `undoFuture.current.push(undoSnapshot())` and `redo()`'s `undoPast.current.push(
  // undoSnapshot())` was therefore pushing that same frozen MOUNT-TIME snapshot, not "the state being
  // moved away from right now" — confirmed live: after loading data, undo-ing a change and then
  // redo-ing it restored an empty/initial project instead of the change, i.e. redo after undo could
  // silently discard real work back to launch-time state. The auto-tracking useLayoutEffect right
  // below (which populates undoPast/undoFuture during NORMAL editing, not via undo()/redo()
  // themselves) was unaffected — it re-declares its own `undoSnapshot` closure fresh on every render,
  // so first-level undo already worked correctly; only the SECOND direction (redo, and undo-after-
  // redo) was broken. Fixed with the standard "ref that's kept fresh every render, read from inside a
  // stable callback" pattern: undoSnapshotRef.current is reassigned to the current render's
  // undoSnapshot on every render (a plain reassignment, not a hook, so it's always up to date by the
  // time any event handler runs), and undo/redo call undoSnapshotRef.current() instead of the
  // module-level identifier — same stable function identity for undo/redo (nothing that depends on
  // their reference, e.g. App.jsx's keydown effect, needs to change), but no longer stale data.
  const undoSnapshotRef = useRef(undoSnapshot);
  undoSnapshotRef.current = undoSnapshot;
  const [undoCount, setUndoCount] = useState(0); // just for UI enable/disable — the stacks themselves live in refs so pushing to them doesn't itself trigger renders
  const [redoCount, setRedoCount] = useState(0);
  const [historySeq, setHistorySeq] = useState(0); // TASKS.csv #5347 — one more for every Undo / Redo: open section windows follow
  const undoPast = useRef([]);
  // TASKS.csv #2806 — a big map layer dropped from the older undo steps is said once (the window's message line, as Undo's own)
  const sayUndoCap = (names) => { const message = cappedNotice(names); if (message) try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: true, message } })); } catch { /* no window */ } };
  // TASKS.csv #2894 — big removed custom layers and replaced assay tables, as #2806 does for map layers (lib/undoTableCap.js)
  const capTables = (held) => { const r = capUndoTables(undoPast.current, held); if (r.steps !== undoPast.current) { carryStepMeta(undoPast.current, r.steps, [undoPageOf.current, undoStepLabels.current]); /* #5184 */ undoPast.current = r.steps; const message = tableCapNotice(r); if (message) try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: true, message } })); } catch { /* no window */ } } };
  const undoFuture = useRef([]);
  const undoIntent = useRef(null); // TASKS.csv #3110 — { next, token }: the change setAssaysWithInverse is about to make
  const undoBeforeBurst = useRef(null); // snapshot from the moment the CURRENT quiet-period burst started
  const undoDebounceTimer = useRef(null);
  const undoApplying = useRef(null); // the snapshot undo()/redo() is writing, until the watcher sees it land (#4748) — that write is not a new user change
  const undoPrevSnapshot = useRef(undoSnapshot());
  // TASKS.csv #1888 — the dirty-only fields (generated surfaces, block models, rasters ...) are outside the undo history. When
  // one changed AFTER the step being undone began, undo() names it so the window can say it stays: Undo after 'Stopes to the
  // view' removed the strings drawn before it while the 64 stope solids stayed, and said only 'Undone: design strings.'
  const lastOutsideUndo = useRef(null); // { at, keys }
  const [, setViewSeq] = useState(0); // a view change / its notice re-renders the window, so the Undo tooltip (peekUndo) reads the new state
  const lastViewChangeAt = useRef(0), viewNoticeFor = useRef(0); // TASKS.csv #3616 — when the last view change (colours, checked holes, layers shown) was, and the one the first Ctrl+Z already told about
  const undoPastAt = useRef([]); // when each step of undoPast began (parallel to it)
  // TASKS.csv #3935 — the Layout page each step was made on (step -> page id), so Undo / Redo show the page they change; a page add / delete is a
  // step of its own (undoOwnStep: commit as soon as it lands; lastOwnStep: an AI app's label, given after it settled, still names it)
  const undoPageOf = useRef(new WeakMap()), activePageSeen = useRef(activeLayoutPageId), undoOwnStep = useRef(false), lastOwnStep = useRef(null);
  const undoBurstAt = useRef(0);

  // useLayoutEffect (not useEffect) deliberately: it runs synchronously with the commit, so the replay is recognized (#4748) before anything
  // that commit sets off can change the project again.
  // TASKS.csv #462 (engineering review) — the dirty flag came ONLY from the undo watcher below, which
  // deliberately skips large / expensive fields; so a GemPy model, a SimPEG inversion, a terrain fetch or a
  // map import after the last save left the project "clean": no quit prompt, and the autosave tick
  // (activeWorth = hasWork && activeDirty) did not save it — the result was lost on close. These fields are
  // not undoable (still true) but they ARE changes: reference-compared here, cheaply (setters replace them
  // immutably). View-only state (camera / viewerUiState) is deliberately left out so orbiting never prompts.
  const extraDirtyFields = extraDirtyValues(live); // #448: fields with track "dirty", plus EPSG / desurvey method
  // TASKS.csv #1286 — a recoloured legend or layer style is work: unsaved, autosaved, asked about on quit. Orbiting still is not.
  const stylingChanged = useRef(stylingTracker());
  const markViewerUiBaseline = useCallback((s, seq) => stylingChanged.current.rebase(s, seq), []); // #1656
  useEffect(() => { if (stylingChanged.current(viewerUiState, viewerUiStateSeq)) { lastViewChangeAt.current = Date.now(); setViewSeq((n) => n + 1); noteEdit(); setActiveTabDirty(true); } }, [viewerUiState, viewerUiStateSeq]);
  useEffect(() => {
    const prev = extraDirtyBaseline.current;
    extraDirtyBaseline.current = extraDirtyFields;
    if (!prev) return; // just loaded / new project: this is the baseline
    const edited = extraDirtyFields.map((v, i) => v !== prev[i] && !isDerivedRefresh(v, prev[i], derivedFrom.current)); // #5342
    if (edited.some(Boolean)) {
      noteEdit(); setActiveTabDirty(true);
      const keys = DIRTY_KEYS.filter((k, i) => edited[i]); // the first DIRTY_KEYS.length entries are the dirty fields
      if (keys.length) lastOutsideUndo.current = { at: Date.now(), keys }; // #1888
    }
  }, extraDirtyFields);

  // The burst under way becomes one undo step: when the quiet period ends, or (undoCheckpoint) before a discrete action.
  // TASKS.csv #3184 (from #3028 (9)) — four Layout inserts and a duplicate made half a second apart were one burst, so one
  // Ctrl+Z took back all five. An insert / duplicate / paste now calls undoCheckpoint first, so each is its own step; a drag
  // still coalesces into one.
  // TASKS.csv #3932 — a label (a string: what an AI app did, "Claude Desktop: added section 'A-A'") names the step for the Undo button's tooltip (peekUndo)
  const undoStepLabels = useRef(new WeakMap()); // #3932 — step (its before-snapshot) -> label
  const commitUndoBurst = useLatestCallback((label) => {
    if (box.into) return; // #5487 — a late write is another project's
    if (undoDebounceTimer.current) { clearTimeout(undoDebounceTimer.current); undoDebounceTimer.current = null; }
    if (!undoBeforeBurst.current) { if (typeof label === "string" && label && lastOwnStep.current) undoStepLabels.current.set(lastOwnStep.current, label.slice(0, 160)); lastOwnStep.current = null; return; } // #3935
    lastOwnStep.current = null;
    if (typeof label === "string" && label) undoStepLabels.current.set(undoBeforeBurst.current, label.slice(0, 160));
    undoPast.current.push(undoBeforeBurst.current); undoPastAt.current.push(undoBurstAt.current);
    if (undoPast.current.length > UNDO_MAX) { undoPast.current.shift(); undoPastAt.current.shift(); }
    undoBeforeBurst.current = null;
    undoFuture.current = [];
    // TASKS.csv #2806 — at most KEEP_REMOVED big map layers no longer in the project stay in the history (lib/undoMapLayerCap.js)
    const capped = capRemovedMapLayers(undoPast.current, [undoPrevSnapshot.current?.mapLayers]);
    if (capped.dropped) { carryStepMeta(undoPast.current, capped.steps, [undoPageOf.current, undoStepLabels.current]); /* #5184 */ undoPast.current = capped.steps; sayUndoCap(capped.names); }
    capTables([undoPrevSnapshot.current]); // #2894
    releaseRemovedLayers(); // #2824 — a big layer the cap dropped (or the oldest step took) and the project no longer has is let go
    setUndoCount(undoPast.current.length);
    setRedoCount(0);
  });

  // TASKS.csv #4266 (Kendal review) — Layout crashed the window ('Maximum update depth', React #185) when a viewport's scale was changed while its
  // capture was coming back. A function update of the pages still queued behind a lower-priority one is run again on every render of this provider,
  // so each render held a NEW pages array; this watcher read that as a change and set the tab dirty again, and React cannot drop a same-value set
  // while an update is pending: a synchronous render, a new array, the watcher again, 50 times. The watcher sets the flag only when it is not set.
  const markTabDirty = () => { noteEdit(); if (!activeTabDirty) setActiveTabDirty(true); }; // noteEdit: #4639
  useLayoutEffect(() => {
    // TASKS.csv #3935 (Main) — the data credit added late to a page is not a step (Ctrl+Z must never take it off): it goes into every step that holds the page
    if (creditRefreshIds.current) {
      const ids = creditRefreshIds.current; creditRefreshIds.current = null;
      creditIntoSteps([...undoPast.current, ...undoFuture.current, undoBeforeBurst.current, undoPrevSnapshot.current], ids, (pg) => creditedNow([pg])?.[0]);
      if (!undoApplying.current) { // #5185 — the credit is no step, but another field changed in the same commit still is: only the pages' baseline moves
        const r = creditBaseline(undoPrevSnapshot.current, undoSnapshot());
        undoPrevSnapshot.current = r.baseline;
        if (r.creditOnly) return;
      }
    }
    const current = undoSnapshot(), replay = undoApplying.current;
    if (replay) { // #4748 — this commit is the replay; anything else that came in with it is an edit made on top of what was replayed
      undoApplying.current = null; undoPrevSnapshot.current = replay;
      if (Object.keys(current).every((k) => current[k] === replay[k])) { undoPrevSnapshot.current = current; markTabDirty(); return; }
    }
    if (undoRebaseline.current) { undoRebaseline.current = false; undoPrevSnapshot.current = current; return; } // #478 — a load / new is not an edit
    // TASKS.csv #432 — per-field REFERENCE comparison instead of JSON.stringify of the whole snapshot twice.
    // Every tracked collection is replaced immutably by its setter, and this effect only fires when one
    // of them changed identity, so a reference check finds the same "did anything change" answer without
    // serialising the project: the stringify pair measured 67 ms per change on the Harry sample and
    // 540-975 ms (plus ~33 MB of garbage) on large projects, inside a layout effect, and Layout drags set
    // layoutElements on every mousemove. Only difference: a setter that writes a NEW but identical copy
    // now counts as a change (marks the tab dirty / records an identical undo step) — harmless, and rare.
    const prevSnap = undoPrevSnapshot.current;
    if (Object.keys(current).every((k) => current[k] === prevSnap[k])) return; // no real change
    // TASKS.csv #3960 — the app's own Layout refresh (setLayoutElementsQuietly) and nothing else: no step (a page added / deleted, a burst under way: as before)
    if (isQuietRefresh(current, prevSnap, sysLayoutPagesRef.current, { burst: !!undoBeforeBurst.current, ownStep: undoOwnStep.current })) {
      if (!isDerivedRefresh(current.layoutPages, prevSnap.layoutPages, derivedFrom.current)) markTabDirty();
      sysLayoutPagesRef.current = null; undoPrevSnapshot.current = current; return;
    }
    markTabDirty(); // TASKS.csv #34 — see activeTabDirty's own comment above for scope/limits; #4266: only when not already set
    if (!undoBeforeBurst.current) { undoBeforeBurst.current = undoPrevSnapshot.current; undoBurstAt.current = Date.now(); undoPageOf.current.set(undoBeforeBurst.current, activePageSeen.current); setUndoCount(undoPast.current.length + 1); if (undoFuture.current.length) { undoFuture.current = []; setRedoCount(0); } } // page: #3935; #4747: a new edit ends the Redo branch at once; #4749: and can be undone at once
    undoPrevSnapshot.current = current;
    if (undoOwnStep.current) { undoOwnStep.current = false; const step = undoBeforeBurst.current; commitUndoBurst(); lastOwnStep.current = step; return; } // #3935 — a page added / deleted
    // TASKS.csv #3110 — a calculated element's Add: its step keeps a token ('remove the element'), not the old assay table, and is its own step
    if (undoIntent.current && current.assays === undoIntent.current.next) { undoBeforeBurst.current = { ...undoBeforeBurst.current, assays: undoIntent.current.token }; undoIntent.current = null; commitUndoBurst(); return; }
    if (undoDebounceTimer.current) clearTimeout(undoDebounceTimer.current);
    undoDebounceTimer.current = setTimeout(commitUndoBurst, UNDO_DEBOUNCE_MS);
  }, [...UNDO_KEYS.map((k) => live[k]), surfaceIds, live.project.spectra]); // #448 (always the same length); #463: layoutPages; surfaceIds: #3494
  // TASKS.csv #5487 — a project shown again with late writes in it: one undo step for each job's, after the load above has been taken as the start
  useLayoutEffect(() => {
    const snaps = lateRef.current.late.writer?.taken(activeTabId, undoSnapshot);
    if (!snaps?.length) return;
    for (const snap of snaps) { undoPast.current.push(snap); undoPastAt.current.push(Date.now()); }
    setUndoCount(undoPast.current.length);
  }, [activeTabId]);
  useLayoutEffect(() => { activePageSeen.current = activeLayoutPageId; }, [activeLayoutPageId]); // #3935 — after the watcher above: a step starts with the page it was made on

  const applySnapshot = useCallback((snap, showPage) => { // showPage: #3935
    const replay = { ...undoSnapshotRef.current() };
    if (snap.assays?.__inverse) { // TASKS.csv #3110 — the token of a calculated element's Add; a table that no longer matches it is left as it is
      const live = undoSnapshotRef.current(), r = applyCalcUndo(snap.assays, rowsOf(live.assays) /* #3424 */), symbol = snap.assays.__inverse.removeElement;
      if (r.failed) { snap = { ...snap, assays: live.assays, assayElements: live.assayElements }; try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, message: tr("Undo could not remove {symbol}: the assay table changed.", { symbol }) } })); } catch { /* no window */ } }
      else snap = { ...snap, assays: r.assays };
    }
    for (const f of FIELDS) if (f.track === "undo" && f.key !== "layoutPages") fieldState[f.key][1]((replay[f.key] = snap[f.key] ?? f.empty()));
    if (snap.layoutPages) replay.layoutPages = snap.layoutPages;
    if (snap.surfaceIds) replay.surfaceIds = snap.surfaceIds;
    if (snap.crs) setProject((p) => ({ ...p, ...snap.crs })); // #5461 — the CRS goes back (or forward) with the maps converted into it
    if (snap.spectra !== replay.spectra) setProjectSpectra((replay.spectra = snap.spectra)); // #5634
    undoApplying.current = replay;
    if (snap.surfaceIds) setSurfaceIds(snap.surfaceIds); // TASKS.csv #3494 — ViewerModule takes the surfaces away / back to match
    // #463 — whole pages list; keep the active page if it still exists, else the first one.
    if (snap.layoutPages) { setLayoutPages(snap.layoutPages); setActiveLayoutPageId((id) => (showPage && snap.layoutPages.some((p) => p.id === showPage) ? showPage : snap.layoutPages.some((p) => p.id === id) ? id : snap.layoutPages[0]?.id || id)); } // showPage: #3935
  }, []);

  const crsNow = () => { const { epsg, crsSet, localGrid } = liveRef.current.project; return { epsg, crsSet, localGrid: localGrid || null }; }; // #5461
  const undo = useLatestCallback(() => {
    if (undoDebounceTimer.current) { clearTimeout(undoDebounceTimer.current); undoDebounceTimer.current = null; }
    // A burst still "in flight" (mid-drag, say) counts as the thing to undo first — commit it as a
    // step rather than silently discarding it.
    if (undoBeforeBurst.current) {
      undoPast.current.push(undoBeforeBurst.current); undoPastAt.current.push(undoBurstAt.current); undoBeforeBurst.current = null;
      const capped = capRemovedMapLayers(undoPast.current, [undoSnapshotRef.current()?.mapLayers, ...undoFuture.current.map((s) => s?.mapLayers)]); // #2806
      if (capped.dropped) { carryStepMeta(undoPast.current, capped.steps, [undoPageOf.current, undoStepLabels.current]); /* #5184 */ undoPast.current = capped.steps; sayUndoCap(capped.names); }
      capTables([undoSnapshotRef.current(), ...undoFuture.current]); // #2894
      releaseRemovedLayers(); // #2824
    }
    if (!undoPast.current.length) return null;
    // TASKS.csv #3616 — the last thing done was a view change (not in this history): the first Ctrl+Z says so (the window shows it: undoMessage's viewOnly),
    // the next one takes the data step. 2 s of grace: an import's own auto-styling is not "the last thing done".
    const topAt = undoPastAt.current[undoPastAt.current.length - 1] ?? 0;
    if (lastViewChangeAt.current > topAt + 2000 && viewNoticeFor.current !== lastViewChangeAt.current) { viewNoticeFor.current = lastViewChangeAt.current; setViewSeq((n) => n + 1); return { viewOnly: true, keys: changedKeys(undoSnapshotRef.current(), undoPast.current[undoPast.current.length - 1]), later: [] }; }
    const prev = undoPast.current.pop(), at = undoPastAt.current.pop() ?? 0, cur = undoSnapshotRef.current();
    if (prev.crs) cur.crs = crsNow(); // #5461 — for Redo
    undoFuture.current.push(cur); lastOwnStep.current = null;
    const show = pageAfterUndo(cur.layoutPages, prev.layoutPages, activeLayoutPageId, undoPageOf.current.get(prev)); // #3935 — the page this step changes
    undoPageOf.current.set(cur, show); // a Redo comes back to it
    applySnapshot(prev, show);
    setHistorySeq((n) => n + 1);
    setUndoCount(undoPast.current.length);
    setRedoCount(undoFuture.current.length);
    const later = lastOutsideUndo.current && lastOutsideUndo.current.at >= at ? lastOutsideUndo.current.keys : []; // #1888
    return { keys: changedKeys(cur, prev), later }; // TASKS.csv #1087 — what changed, for the window to say (null: nothing to undo)
  });

  const redo = useLatestCallback(() => {
    if (!undoFuture.current.length) return null;
    const next = undoFuture.current.pop(), cur = undoSnapshotRef.current();
    if (next.crs) cur.crs = crsNow();
    undoPast.current.push(cur); undoPastAt.current.push(Date.now()); lastOwnStep.current = null;
    const show = pageAfterUndo(cur.layoutPages, next.layoutPages, activeLayoutPageId, undoPageOf.current.get(next)); // #3935
    undoPageOf.current.set(cur, show);
    applySnapshot(next, show);
    setHistorySeq((n) => n + 1);
    setUndoCount(undoPast.current.length);
    setRedoCount(undoFuture.current.length);
    return { keys: changedKeys(cur, next), later: [] }; // #1087
  });

  // TASKS.csv #3616 — what the next Undo / Redo will take, for the buttons' tooltips: { keys, viewFirst } (null: nothing)
  const peekUndo = useLatestCallback(() => {
    const top = undoBeforeBurst.current || undoPast.current[undoPast.current.length - 1];
    if (!top) return null;
    const at = undoBeforeBurst.current ? undoBurstAt.current : undoPastAt.current[undoPast.current.length - 1] ?? 0;
    return { keys: changedKeys(undoSnapshotRef.current(), top), viewFirst: lastViewChangeAt.current > at + 2000 && viewNoticeFor.current !== lastViewChangeAt.current, label: undoStepLabels.current.get(top) || null }; // label: #3932
  });
  const peekRedo = useLatestCallback(() => { const top = undoFuture.current[undoFuture.current.length - 1]; return top ? { keys: changedKeys(undoSnapshotRef.current(), top) } : null; });

  // TASKS.csv #2824 — a big map layer that has left the project and every undo / redo step (and every other workspace tab) is emptied in place
  // (lib/mapLayerRelease.js: an older render's closure context of the 3D View kept the list holding it alive, whatever the history did)
  const RELEASE_ITEM_KEYS = ["rasters", "voxelModels", "omfObjects"];
  const prevMapLayersRef = useRef(mapLayers);
  const releaseRemovedLayers = useLatestCallback(() => {
    if (partsBuilding()) { setTimeout(() => releaseRemovedLayers(), 500); return undefined; } // #5312 — a save's snapshot still holds it: after the save
    const steps = [...undoPast.current, ...undoFuture.current, undoBeforeBurst.current, undoPrevSnapshot.current];
    const tabs = (autosaveTabsRef.current?.workspaceTabs || []).map((t) => t?.payload?.mapLayers);
    // TASKS.csv #3881 — rasters, block models and point clouds that left the project the same way (their own big fields are emptied), and a closed tab's payload (detached)
    for (const key of RELEASE_ITEM_KEYS) releaseUnheldItems(key, [live[key], ...steps.map((st) => st?.[key]), ...(autosaveTabsRef.current?.workspaceTabs || []).map((t) => t?.payload?.[key])]);
    releaseClosedTabs(autosaveTabsRef.current?.workspaceTabs);
    return releaseUnheld([mapLayers, ...steps.map((st) => st?.mapLayers), ...tabs]);
  });
  const prevItemsRef = useRef({ rasters, voxelModels, omfObjects, tabs: workspaceTabs });
  useEffect(() => { // #3881 — after the change's undo bookkeeping, as for the map layers
    const prev = prevItemsRef.current, now = { rasters, voxelModels, omfObjects, tabs: workspaceTabs };
    prevItemsRef.current = now;
    let n = noteClosedTabs(prev.tabs, now.tabs);
    for (const key of RELEASE_ITEM_KEYS) n += noteRemovedItems(key, prev[key], now[key]);
    if (n) setTimeout(() => releaseRemovedLayers(), 0);
  }, [rasters, voxelModels, omfObjects, workspaceTabs, releaseRemovedLayers]);
  useEffect(() => {
    const prev = prevMapLayersRef.current;
    prevMapLayersRef.current = mapLayers;
    if (noteRemovedLayers(prev, mapLayers)) setTimeout(() => releaseRemovedLayers(), 0); // after this change's undo step and tab bookkeeping
  }, [mapLayers, releaseRemovedLayers]);
  const clearUndoHistory = useLatestCallback(() => { // #2824: useLatestCallback (it now calls releaseRemovedLayers; #2769's rule)
    undoPast.current = []; undoPastAt.current = []; undoFuture.current = []; undoBeforeBurst.current = null; undoApplying.current = null; lastOutsideUndo.current = null; undoOwnStep.current = false; lastOwnStep.current = null; // own step: #3935
    if (undoDebounceTimer.current) { clearTimeout(undoDebounceTimer.current); undoDebounceTimer.current = null; }
    setUndoCount(0); setRedoCount(0);
    setTimeout(() => releaseRemovedLayers(), 0); // #2824 — a layer only the history held
  });

  // TASKS.csv #69 — layout page management (add/switch/rename/delete). Defined here rather than
  // alongside layoutPages/layoutElements above because they use the undo history, which needs to
  // already exist — see that state's own comment further up for why.
  // TASKS.csv #3935 — none of them clears the history any more (a switch, an add and a delete each did, so Ctrl+Z after a one-click sheet
  // could not take back the work before it). The history holds the whole pages list (#463), so a switch needs no step: an Undo shows the
  // page it changes (lib/layoutPageUndo.js). An add or a delete is a step of its own: the edit before it is closed first.
  const pageStep = () => { if (box.into) return; commitUndoBurst(); undoOwnStep.current = true; }; // box.into: #5487
  const switchLayoutPage = useLatestCallback((pageId) => {
    setActiveLayoutPageId(pageId);
  });
  const addLayoutPage = useLatestCallback((name) => {
    const id = `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    pageStep();
    setLayoutPages((p) => [...p, { id, name: name || `Page ${p.length + 1}`, elements: DEFAULT_LAYOUT_ELEMENTS }]);
    setActiveLayoutPageId(id);
    return id;
  });
  // TASKS.csv #6091 — several pages changed, added and taken away at once, as one undo step. fn(pages) -> { pages, show: the page to open when the open one is gone }
  const changeLayoutPages = useLatestCallback((fn) => { const r = fn(liveRef.current.layoutPages); if (!r?.show) return; pageStep(); setLayoutPages(r.pages); setActiveLayoutPageId((id) => (r.pages.some((p) => p.id === id) ? id : r.show)); });
  const renameLayoutPage = useCallback((id, name) => setLayoutPages((p) => p.map((pg) => (pg.id === id ? { ...pg, name } : pg))), []);
  // TASKS.csv #1484 (review #1352) — an element copied or moved from the active page to another (a section snapshot landed on the
  // plan's page with nowhere else to go); a copy gets a new id, a move keeps its own
  // #1634 — with what is bound to it (scale bar, legend, overview, north arrow); the destination's starter bar / arrow tie to it
  // #3961 — Layout's helpers are loaded first (already in memory when Layout is open, as it is when this is called)
  const sendLayoutElement = useLatestCallback((elementId, toPageId, move = false) => afterLoad(loadLayoutKit, "sendLayoutElement", ({ sendElementWithFurniture }) => setLayoutPages((pages) => {
    const src = pages.find((p) => p.id === activeLayoutPageId), dst = pages.find((p) => p.id === toPageId);
    if (!src || !dst || toPageId === activeLayoutPageId) return pages;
    const r = sendElementWithFurniture(src.elements || [], dst.elements || [], elementId, move, undefined, pagePx(pageFormatOf(dst))); // page: #2740 — kept on the target's paper
    if (!r) return pages;
    return pages.map((p) => (p.id === toPageId ? { ...p, elements: r.to } : p.id === activeLayoutPageId ? { ...p, elements: r.from } : p));
  })));
  // TASKS.csv #398 — per-page paper size / orientation ({size, orientation}, see lib/pageFormats.js). Saved
  // with the page; a page without one is A4 landscape, exactly as before.
  const setLayoutPageFormat = useCallback((id, format) => setLayoutPages((p) => p.map((pg) => (pg.id === id ? { ...pg, format } : pg))), []);
  // TASKS.csv #3331 — one change to the elements of EVERY page (Layout's "Clear the set order" on all pages in one click); one undo step
  // TASKS.csv #2883 — Geochem > Compositing's last settings, kept in the project file (project.lastCompositing; no token), unchanged = no new state
  const setLastCompositing = useCallback((s) => setProject((p) => (JSON.stringify(p.lastCompositing ?? null) === JSON.stringify(s ?? null) ? p : { ...p, lastCompositing: s || undefined })), []);
  const mapLayoutPagesElements = useCallback((fn) => setLayoutPages((p) => p.map((pg) => ({ ...pg, elements: fn(pg.elements || []) }))), []);
  // TASKS.csv #130 — Atlas (batch page generation, one page per drillhole/section). Deliberately a
  // separate bulk method rather than N calls to addLayoutPage(): that always seeds DEFAULT_LAYOUT_
  // ELEMENTS (wrong — atlas pages carry their own generated `elements`) and switches the active page +
  // clears undo history on every single call, which for N pages would mean N wasted undo-history
  // clears and end with an arbitrary LAST generated page active rather than a deliberate choice.
  // Switches to the FIRST newly-created page once; the whole batch is one undo step (#3935: it cleared the history).
  // TASKS.csv #3854 — the data credit goes on HERE, so every route that adds pages (Layout's own, Best intercepts from the 3D View, an Atlas, a split, a
  // table's continuation) gives each page the {credits} line when the project has a credit and the page does not print one; it was only Layout's own wrapper (#3591)
  creditStateRef.current = { terrain, rasters, dataCredit: project?.dataCredit || "" };
  const addLayoutPages = useLatestCallback((rawPages, inPlaceOf = null) => { // inPlaceOf: #5934 — the untouched starter page they stand in for
    if (!rawPages || !rawPages.length) return [];
    const credited = creditedNow(rawPages), pages = credited || rawPages;
    // TASKS.csv #1636 — batch: the run that generated the page (an atlas, a collar table's continuation), removable in one action
    const withIds = pages.map((pg, i) => ({ id: `page_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`, name: pg.name, elements: pg.elements, ...(pg.sheet ? { sheet: pg.sheet } : {}) /* TASKS.csv #4305 — a one-click sheet's kind and stamp, for a refit to new paper */, ...(pg.batch ? { batch: pg.batch } : {}), ...(pg.format ? { format: pg.format } : {}) /* #3404 — its paper, so callers need not set it afterwards */ }));
    pageStep(); // #3935
    setLayoutPages((p) => withPagesAdded(p, withIds, inPlaceOf));
    setActiveLayoutPageId(withIds[0].id);
    if (!credited) creditLater(withIds.map((p) => p.id)); // #3854 — added before the credit's code arrived
    return withIds.map((p) => p.id);
  });
  // Closing the last page is treated as resetting to one fresh blank page rather than leaving zero —
  // same reasoning as closeWorkspaceTab's "last tab closed" branch above.
  const deleteLayoutPage = useLatestCallback((id) => { // TASKS.csv #1636 — or a list of ids (a generated batch)
    const gone = new Set(Array.isArray(id) ? id : [id]);
    const at = liveRef.current.activeLayoutPageId;
    if (!liveRef.current.layoutPages.some((p) => gone.has(p.id))) return; // #3935 — nothing to delete: no step
    pageStep(); // #3935 — the page bar says 'Ctrl+Z undoes this', and now it does
    setLayoutPages((pages) => {
      const remaining = pages.filter((p) => !gone.has(p.id));
      if (!remaining.length) {
        const freshId = `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        if (gone.has(at)) setActiveLayoutPageId(freshId);
        return [{ id: freshId, name: "Page 1", elements: DEFAULT_LAYOUT_ELEMENTS }];
      }
      if (gone.has(at)) setActiveLayoutPageId(remaining[0].id);
      return remaining;
    });
  });

  const value = {
    project, setForwardValues, setVeinCodes, setProjectTitle /* #3611 / #3612 */, setEpsg, setLocalGrid /* #2180 */, setLocalGridTie /* #2288 */, setLocalGridDatum /* #2691 / #2661 */, setMineGrid /* #2586 */, setProjectName, setProjectDataCredit /* #3496 */, setProjectCurrency /* #3797 */, setProjectAzimuthNorth /* #3588 (6) */, setProjectQcLinks /* #3409 */, setProjectCorePhotos /* #5296 */, setProjectSpectra /* #5634 */, setProjectPlannedHoleWidth /* #4165 */, setProjectQcByName /* #4115 */, setProjectDensityRange /* #3587 */, setProjectQcChecked /* #3569 */, setDrillRates /* #2581 */, setLogValidRange /* #3116 */, setDrillPrograms /* #3962 */, setDisplayUnit /* #3236 */, keepIntercepts /* #5826 */, reprojectProjectTo, reprojectObjectTo, // #485 / #486
    sampleRequest, requestSampleProject, clearSampleRequest, // TASKS.csv #1120
    projectIsEmpty: !hasData, // TASKS.csv #607 — nothing loaded yet (same test as autosave): an import may adopt its CRS
    desurveyMethod, setDesurveyMethod, settlePicks /* #6012 */, // TASKS.csv #135
    setStructureCodeClasses, setStructureSymbolByType /* #3094 */, // #2266
    collars, setCollars,
    get survey() { return rowsOf(survey); }, get surveyTable() { return isTable(survey) ? survey : null; }, setSurvey: setSurveyRows, // TASKS.csv #3424
    layers, setLayers, mergeLayer, replaceLayer, renameHole, deleteHole /* #3681 */,
    get assays() { return freshOnQcChange(rowsOf(assays), assaysView.current); }, get assaysTable() { return isTable(assays) ? assays : null; }, setAssays: setAssaysRows, // TASKS.csv #3424
    assayElements: presentAssayElements, setAssayElements, // #1679 — only the elements some assay row has a value for
    surfaceSamples, setSurfaceSamples,
    surfaceElements, setSurfaceElements,
    geochemThresholds, setGeochemThresholds, // TASKS.csv #841
    surfaceSampleLegend, setSurfaceSampleLegend, // TASKS.csv #948
    surfaceQc, setSurfaceQc, // TASKS.csv #842
    evidenceOverlay, setEvidenceOverlay, // TASKS.csv #1003
    dbImports, setDbImports, // TASKS.csv #1963
    codeDictionary, setCodeDictionary, fillCodeDictionary, setCodeDictionaryEntry, // TASKS.csv #2163
    setElementBasis, // TASKS.csv #2627
    recordImportLeftOut, noteFirstFile /* #5935 */, // TASKS.csv #2493
    designLines, setDesignLines, // TASKS.csv #1342
    designStrings, setDesignStrings, // TASKS.csv #1876
    get customLayers() { return publishedLayers(customLayers); }, setCustomLayers: setCustomLayersRows, // TASKS.csv #3424
    lastImplicitRequest: lastImplicitRequest && isSameProject(lastImplicitRequest.projectToken) ? lastImplicitRequest : null, setLastImplicitRequest, // TASKS.csv #2640
    dbConnections, setDbConnections,
    getProjectPayload: snapshotCurrentPayload, // TASKS.csv #598 — the project, as Save would write it, for an opt-in problem report
    liveDbConnections, connectDb, disconnectDb,
    excludedIntercepts, setExcludedIntercepts, toggleExcludedIntercept, setInterceptSets, // #5324
    softIntercepts, setSoftIntercepts, toggleSoftIntercept,
    interceptSets, addInterceptSet, renameInterceptSet, deleteInterceptSet, toggleInterceptInSet, setInterceptsInSet, // TASKS.csv #52 (c)
    sections, setSections, upsertSection, renameSection, deleteSection, setSectionContacts, setSectionDraft, setSectionLabels, updateSections, renameSectionsBulk,
    sectionGroups, addSectionGroup, deleteSectionGroup, deleteAllSections,
    bentSections, setBentSections,
    viewerUiState, setViewerUiState, viewerUiStateSeq, markViewerUiBaseline, // markViewerUiBaseline: #1656
    gridBoundViewportId, setGridBoundViewportId, gridMeters, setGridMeters,
    lastCamState, setLastCamState,
    pendingLayoutImages, addLayoutImage, consumeLayoutImage,
    requestedModule, moduleRequestSeq, goToModule,
    themes, addTheme, updateTheme, renameTheme, deleteTheme,
    rasters, addRaster, freeRasterName, updateRaster, removeRaster, moveRaster /* #2853 */,
    boundaries, addBoundary, updateBoundary, removeBoundary,
    mapLayers, addMapLayer, updateMapLayer, removeMapLayer, // TASKS.csv #316
    sectionImages, addSectionImage, updateSectionImage, removeSectionImage, // TASKS.csv #630
    surfaceStructures, addSurfaceStructureSet, updateSurfaceStructureSet, removeSurfaceStructureSet, // TASKS.csv #317
    fieldStructuralRefs, addFieldRef, removeFieldRef,
    lithoGroups, addLithoGroup, updateLithoGroup, removeLithoGroup,
    geophysSurveys, setGeophysSurveys, updateGeophysSurvey, // TASKS.csv #451
    crmCertificates, setCrmCertificate, // TASKS.csv #400
    dcipLines, saveDcipLine, removeDcipLine, attachDcipSection, // TASKS.csv #322
    modellingCodes, setModellingCodes, // TASKS.csv #599
    structuralTrends, setStructuralTrends, // TASKS.csv #650
    stratStack, setStratStack, // TASKS.csv #4025
    interpretations, setInterpretations, // TASKS.csv #5301
    modelGuide, setModelGuide, ...guideSet, // TASKS.csv #4032 — setGuideRoute, setGuideSkipped, setGuideAt
    explicitSurfaces, setExplicitSurfaces, // TASKS.csv #811
    alterationBoxes, setAlterationBoxes, // TASKS.csv #503
    omfObjects, addOmfObject, updateOmfObject, removeOmfObject,
    terrain, addTerrain, updateTerrain, removeTerrain,
    geophysPtsStops, setGeophysPtsStops, geophysPtsColorMode, setGeophysPtsColorMode,
    geophysPtsMin, setGeophysPtsMin, geophysPtsMax, setGeophysPtsMax,
    voxelModels, addVoxelModel, updateVoxelModel, removeVoxelModel,
    voxelCellBudget, setVoxelCellBudget,
    plannedHoles, addPlannedHole, updatePlannedHole, updatePlannedHoles, removePlannedHole,
    generatedSurfaces, setGeneratedSurfaces, surfaceIds, setSurfaceIds /* #3494 */, modelDomains, setModelDomains, // TASKS.csv #52
    layerGroups, addLayerGroup, renameLayerGroup, deleteLayerGroup, toggleLayerGroupCollapsed, setLayerGroupFor,
    layoutElements, setLayoutElements, setLayoutElementsQuietly /* #3960 */,
    layoutPages, activeLayoutPageId, switchLayoutPage, addLayoutPage, addLayoutPages, changeLayoutPages, renameLayoutPage, deleteLayoutPage, setLayoutPageFormat, mapLayoutPagesElements /* #3331 */, setLastCompositing /* #2883 */, sendLayoutElement, // sendLayoutElement: #1484
    layoutTemplates, addLayoutTemplate, renameLayoutTemplate, deleteLayoutTemplate,
    viewportRenderRequest, viewportRenderRequestSeq, requestViewportRender, viewportPendingRequest,
    requestViewportBatch, cancelViewportBatch, viewportBatchDone, setViewportBatchDone, // TASKS.csv #1644
    printSrcs, setPrintSrcs, // TASKS.csv #2303 — session only
    viewportRenderResult, viewportRenderResultSeq, resolveViewportRender,
    layoutSelectRequest, setLayoutSelectRequest,
    stripLogRequest, requestStripLogRedraw, clearStripLogRequest, // TASKS.csv #3873 (a)
    layoutPrintRequest, requestLayoutPrint, // TASKS.csv #908
    newProject, saveProject, saveCopy, openProject,
    workspaceTabs, activeTabId, activeTabDirty, switchToTab, newWorkspaceTab, closeWorkspaceTab, saveAllForClose, projectLoading, whenProjectLoaded /* #3931 */,
    checkAutosave, restoreAutosave, discardAutosave, recoveryStashed, autosaveHeld, // #465, #5663
    saveChoice, answerSaveChoice, // #3638 — the 'save over the recovered file?' question App draws
    getProjectToken, isSameProject, addVoxelModelToTab, // #466
    startBatch, // #5436
    startProjectJob, jobNotes, dismissJobNote, tabIdOfProjectKey, // #3953; tabIdOfProjectKey: #3963
    runningJobs, dropJobs, // #5465
    viewSynced, viewWanted, // #5337
    undo, redo, peekUndo, peekRedo, canUndo: undoCount > 0, canRedo: redoCount > 0, historySeq, undoCheckpoint: commitUndoBurst, // #3184
    // TASKS.csv #3110 — a NEW calculated element's Add (GeochemModule): its own undo step, holding a token instead of the old assay table
    setAssaysWithInverse: (next, symbol) => { commitUndoBurst(); undoIntent.current = { next, token: calcUndoToken(next, symbol) }; setAssays(next); },
  };
  // TASKS.csv #5487 — a writer taken for a project no longer shown: its write goes into that project (lib/lateWriter.js)
  const onStale = useLatestCallback((name, visit, fn, args) => {
    const note = (text, level = "warning") => setJobNotes((p) => [...p.slice(-2), { id: `late_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, level, text }]);
    const own = (how, key, write, a) => (how === "job" ? write({ ...a[0], key }) : batchFor({ key }));
    // what the late writer needs of the store; `refs` are the ones that mirror project fields
    const ports = { revs: lateRef.current.revs, box, own, note, refs: { live: liveRef, terrain: terrainRef, ground: groundRef, dcip: dcipLinesRef, collars: collarsLive, credit: creditStateRef },
      key: projectKeyRef, tabs: autosaveTabsRef, tabKeys: tabKeysRef, activeId: activeTabIdRef, waiters: tabSyncWaitersRef, tabOfKey: backgroundTabOfKey, setTabs: setWorkspaceTabs, edited: noteEdit, request: setLastImplicitRequestRaw };
    const { late } = lateRef.current, write = (w) => w.stale(ports, name, visit, fn, args);
    if (late.writer) return write(late.writer);
    // not loaded yet: what must answer at once does; a write waits for it
    if (name === "startBatch") return own("batch", visit.key);
    if (name === "startProjectJob") return own("job", visit.key, fn, args);
    if (name === "getProjectToken" || name === "freeRasterName") return fn(...args);
    late.load().then(write, () => {
      if (visit.said.has("unloaded")) return;
      visit.said.add("unloaded");
      const id = backgroundTabOfKey(visit.key), tab = autosaveTabsRef.current.workspaceTabs.find((t) => t.id === id), shown = projectKeyRef.current === visit.key;
      note(tab || shown ? tr("Not added to \"{project}\": a part of GeoStrix could not be loaded.", { project: tab ? tabLabel(payloadTab(tab)) : liveRef.current.project.name }) : tr("Not added: its project is no longer open."));
    });
    return undefined;
  });
  onStaleRef.current = onStale;
  if (!bindRef.current) bindRef.current = createWriterBinding(projectKeyRef, onStale);
  lateRef.current.visit = lateRef.current.revs.see(projectKeyRef.current, live);
  bindRef.current(value, lateRef.current.visit);
  showScope(projectKeyRef.current); // #5488 — before the screen below renders
  return <StoreContext.Provider value={value}><ProjectJobsContext.Provider value={startProjectJob}>{children}</ProjectJobsContext.Provider></StoreContext.Provider>; // #3953
}
