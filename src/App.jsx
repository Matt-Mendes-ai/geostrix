import { retryLazy } from "./lib/lazyRetry.js";
import { lazyPart } from "./lib/lazyModal.jsx"; // TASKS.csv #3961
const SaveRecoveredModal = lazyPart(() => import("./components/SaveRecoveredModal.jsx")); // TASKS.csv #3638 — drawn only while the question is open; #3961: loaded then
import { loadModellingSidebar } from "./lib/modellingSidebarLoad.js"; // TASKS.csv #5349
import { prewarmAdaptiveMesh } from "./lib/viewer/sceneBuilders.js"; // TASKS.csv #3588 (8)
import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { openFile, sampleStatus } from "./lib/desktop.js"; // TASKS.csv #3100
import { readyForFile } from "./lib/commitTyping.js"; // TASKS.csv #5399
import { useUnsavedHeld, unsavedHeld, leaveProjectWindows, mayRemount, useUnfinishedDrawings, unfinishedDrawings, unfinishedText, keptFor } from "./lib/leaveGuard.js"; // TASKS.csv #5397 / #5429 / #5435 / #5465 / #5875
import { BC_SAMPLE_INFO } from "./lib/bcSamples.js"; // TASKS.csv #3100
import { markSampleDownloaded } from "./lib/sampleCards.js"; // TASKS.csv #3100
import { onDataTableOpen } from "./lib/dataTableRequests.js"; // TASKS.csv #3563
import { holeCount } from "./lib/collarAttrs.js"; // TASKS.csv #5800
import { openHelp, onHelpOpen, helpOwner, onShortcutsOpen } from "./lib/help.js"; // TASKS.csv #1966; shortcuts from the Help panel: #3534
import { t as tr, LANGUAGES, currentLanguage, setLanguage, fmtNum } from "./lib/i18n.js"; // TASKS.csv #786 — "tr": t is a common local name here
import { TEXT_SIZES, applyTextSize, setTextSize } from "./lib/textSize.js"; // TASKS.csv #3900 — the text size setting
import { useTextSize } from "./lib/useTextSize.js";
applyTextSize(); // before the first paint: --text-bump from this computer's setting (Large when none)
import { oncePerWindow } from "./lib/oncePerWindow.js"; // TASKS.csv #1163
import { requestModuleAction, useModuleAction } from "./lib/menuRequests.js"; // TASKS.csv #565; useModuleAction: #3888
import { useKeptTab, useOnNewRequest } from "./lib/keptTab.js"; // TASKS.csv #5769
import { shouldShowStart, startOptedOut, LAUNCH_SETTLE_MS } from "./lib/startFlow.js"; // TASKS.csv #3888 — whether the start dialogs show (the dialogs load on demand)
import { onProjectCrsRequest, requestProjectCrs } from "./lib/projectCrsRequest.js"; // TASKS.csv #615
import { onTableSubsetRequest } from "./lib/tableSubsetRequest.js"; // TASKS.csv #2177
import { FileDown, Box, FlaskConical, Radio, Layout, Save, FolderOpen, FilePlus2, RotateCcw, X, Undo2, Redo2, Plus, Layers3, Target, FileBarChart2, Map as MapIcon, Compass, Pickaxe, Globe } from "./components/icons.js"; // Compass: #820; Globe: #3068
import { crsName, getProj4DefSync, loadEpsgRegistry, onEpsgRegistry, isMetricProjectedEpsg } from "./lib/crsDefs.js"; // TASKS.csv #485; #834 registry; #1148; #4084 — the definitions, not the proj4 maths
import { reprojectModule, useReprojectReady } from "./lib/reprojectLazy.js"; // TASKS.csv #2808 (the cursor's lat / lon); #4084 — the maths (reproject.js) arrive after the first paint, not in the startup bundle
import { rlOffsetOf, gridRlOf } from "./lib/localGridDatum.js"; // TASKS.csv #2809 — the grid RL beside Z
import { useStore, useCursorValue, useTaskProgressValue, FreezeStore } from "./lib/store.jsx";
import { installerUrl } from "./lib/updateLinks.js"; // TASKS.csv #4099 — a portable (zip) copy is pointed at the installer
import ErrorBoundary from "./components/ErrorBoundary.jsx"; // TASKS.csv #442
import ExportToast from "./components/ExportToast.jsx"; // TASKS.csv #1042 — every export says whether it was saved, and where
const UpdatePrompt = retryLazy(() => import("./components/UpdatePrompt.jsx")); // TASKS.csv #915 — loaded only when an update exists
import { activateOnKey } from "./lib/a11y.js"; // TASKS.csv #296 — keyboard-reachable icon-only controls
import { DESURVEY_METHODS } from "./lib/desurvey.js"; // TASKS.csv #135 — status-bar desurvey-method picker
import { closeSectionWindows, onMcpRequest, mcpStatus, onMcpStatus, saveLazy } from "./lib/desktop.js"; // TASKS.csv #2516; the AI App Access pieces: #3190
import { EXPORT_RESULT_EVENT, onMenu, onSectionSnapshot, onSectionContacts, answerSection, takeLaunchFile, onLaunchFile, pythonHealth, isSidecarRunning, onUpdaterEvent, downloadUpdate, installUpdate, isDesktop, setDirtyState, savedForClose, captureWindow, problemReportInfo } from "./lib/desktop.js";
import ViewerModule from "./modules/ViewerModule.jsx";
// TASKS.csv #438 — memoised so a store write while the viewer is hidden (FreezeStore below) skips it entirely
const MemoViewerModule = React.memo(ViewerModule);
import { RibbonSlotContext } from "./components/Ribbon.jsx"; // TASKS.csv #458
import OverflowRow from "./components/OverflowRow.jsx"; // TASKS.csv #4074 — the top bar's actions, with a ⋯ menu when the row is too wide
import { clearOverflow, fitRowByOverflow, hideLastTool, shownCount, trimSeparators } from "./lib/overflowFit.js";
import ConfirmHost from "./components/ConfirmHost.jsx"; // TASKS.csv #3957 — the app's one confirm / alert dialog
import TitleCards from "./components/TitleCards.jsx"; // TASKS.csv #3940 — the info card for every button that has only a native title
import CollarZGate from "./components/CollarZGate.jsx"; // TASKS.csv #3955 — collar elevations from the terrain: the gate (the dialog, the offer and the planner load on first use)
import { undoMessage, undoTooltip } from "./lib/undoLabels.js"; // TASKS.csv #1087; undoTooltip: #3616
import { UiModeContext, initialUiMode, saveUiMode } from "./lib/uiMode.js"; // TASKS.csv #748 — Simple / Advanced
import { timeAgo } from "./lib/timeAgo.js"; // TASKS.csv #1274
import { openTabLabels } from "./lib/tabLabel.js"; // TASKS.csv #5935
import { recoveryTabNames } from "./lib/recoveryNames.js"; // TASKS.csv #3047
import { HIDDEN_TABS } from "./lib/features.js"; // TASKS.csv #3897 — Mine Design switched off
import { groupModules, TIER_CAPTION, TIER_GROUP_LABEL } from "./lib/moduleTiers.js"; // TASKS.csv #3890
import { noMarks } from "./lib/pageText.js"; // TASKS.csv #5857
import { useImportGate } from "./lib/useImportGate.js"; // TASKS.csv #3931 — every file input waits while a project is coming forward
import { askAlert, onTakeDown } from "./lib/confirmDialog.js"; // TASKS.csv #3957; onTakeDown: #5436
// TASKS.csv #224 (software-design-specialist audit finding: "grep for import()/React.lazy across src/
// returns one hit -- a comment. A fresh launch eagerly fetches ~100 modules including three, geotiff,
// proj4, d3-delaunay, sql.js") — ViewerModule stays a static import (it's the default landing tab and
// shared across View/Modelling/Targeting, so it loads immediately regardless), but the four modules
// that are NOT the landing tab now lazy-load, deferring their own heavy deps (geotiff.js via
// RasterModule, d3-delaunay via GeophysicsModule's Voronoi tool) until a user actually opens that tab.
const GeochemModule = retryLazy(() => import("./modules/GeochemModule.jsx"));
const GeophysicsModule = retryLazy(() => import("./modules/GeophysicsModule.jsx"));
const MapsModule = retryLazy(() => import("./modules/MapsModule.jsx")); // TASKS.csv #749 — Raster + Cartography + map tools
const LayoutModule = retryLazy(() => import("./modules/LayoutModule.jsx"));
// TASKS.csv #138 — project report is opened rarely (not every session), so lazy-load it the same way
// as the tab modules above rather than pulling it (and papaparse's CSV-building path it shares with
// everything else, already loaded regardless) into the eagerly-loaded main bundle for no benefit.
const ShortcutsModal = retryLazy(() => import("./components/ShortcutsModal.jsx")); // TASKS.csv #476
const DrillTableModal = retryLazy(() => import("./components/DrillTableModal.jsx")); // TASKS.csv #3563 — the assays / interval layers as a table
const HelpPane = retryLazy(() => import("./components/HelpPane.jsx")); // TASKS.csv #1966 — offline help, loaded on first use
const ReportProblemModal = retryLazy(() => import("./components/ReportProblemModal.jsx")); // TASKS.csv #598
const LicensesModal = retryLazy(() => import("./components/LicensesModal.jsx")); // TASKS.csv #639
const AiAccessModal = retryLazy(() => import("./components/AiAccessModal.jsx")); // TASKS.csv #3190
const NextDot = lazyPart(() => new Promise((go) => (window.requestIdleCallback || setTimeout)(() => go(import("./components/NextDot.jsx")), { timeout: 10000 }))); // TASKS.csv #5216 — the dot on the Tasks button: its chunk is asked for at idle time after the first render
const StartDialogsHost = retryLazy(() => import("./components/StartDialogsHost.jsx")); // TASKS.csv #5213 / #5214 — the Tasks list and Find a tool, loaded on first use
const StartDialogs = retryLazy(() => import("./components/StartDialogs.jsx")); // TASKS.csv #3888 — "New project", loaded only when it shows
let startLaunchChecked = false; // TASKS.csv #3888 — once per window: <App> re-mounts on a language change
const SampleDownloadModal = retryLazy(() => import("./components/SampleDownloadModal.jsx")); // TASKS.csv #3100
const ProjectCrsModal = retryLazy(() => import("./components/ProjectCrsModal.jsx")); // TASKS.csv #615
const TableColumnsModal = retryLazy(() => import("./components/TableColumnsModal.jsx")); // TASKS.csv #2177
const DegreesProjectBanner = retryLazy(() => import("./components/DegreesProjectBanner.jsx")); // TASKS.csv #1148
const ProjectReportModal = retryLazy(() => import("./components/ProjectReportModal.jsx"));
const MineGridCopyDialog = retryLazy(() => import("./components/MineGridCopyDialog.jsx")); // TASKS.csv #5304
const ProjectKmzDialog = retryLazy(() => import("./components/ProjectKmzDialog.jsx")); // TASKS.csv #3087

// TASKS.csv — Raster split out as its own tab (user request), between Geophysics and Layout so it
// sits near the other data-import modules rather than at the end.
// TASKS.csv #155 — "3D Modelling" promoted to its own top-level module, right after 3D View (user
// request: "I want 3D modelling to have its own module, not within the 3D view" — it used to be a
// "Home | Modelling" pill switcher nested inside the 3D View sidebar). Both tabs render the SAME
// ViewerModule component (see that file's own comment on the `mode` prop for why splitting the
// underlying 3D engine into two components wasn't the right call) — only which sidebar content shows
// differs.
// TASKS.csv #188 — "Targeting" (drillhole planning/targeting module) is a THIRD mode on that same
// shared ViewerModule component, for the same reason #155's split already established: it needs the
// same real 3D view (voxels, terrain, existing holes) as context to plan against, not a separate
// disconnected 3D engine. Placed right after Geophysics — that's the data it's most often planning
// against (voxel value-range isolation), and before Raster/Layout, which are further from "look at
// my targets and plan holes" in the day-to-day workflow.
// TASKS.csv #749 — tabs that were folded into another: a menu item / link naming one opens its new home
const TAB_ALIAS = { raster: "maps", cartography: "maps", predictive: "modelling", modeling: "modelling", ...Object.fromEntries(HIDDEN_TABS.map((id) => [id, "viewer"])) }; // predictive: #750; modeling: the tab id before the British spelling (2026-10-19); a switched-off tab (#3897) opens the 3D View
// TASKS.csv #3890 — in drawing order: the Basic tabs first, then the Advanced ones (src/lib/moduleTiers.js groups them under their
// captions). electron/main.js's View menu and ShortcutsModal.jsx list the same order for Ctrl+1..n. TASKS.csv #3902 (#3901 redesign): each
// tooltip starts with its tier, so the meaning never rests on the colour alone. Matt kept 3D Modelling Advanced (2026-11-17), so the order
// is #3890's.
const MODULES = [
  { id: "viewer", label: "StrixViewer", icon: Box, tip: "Basic: your project in 3D", tier: "basic" }, // TASKS.csv #3894: one word, never translated
  // TASKS.csv #749 — one Maps tab: rasters / satellite / terrain beside each other, map + web layers, boundaries, and the
  // whole former Cartography tab (project CRS, reprojection). Was: Raster, Cartography, and four Geophysics tools.
  { id: "maps", label: "Maps", icon: MapIcon, tip: "Basic: terrain, imagery, map layers and the project's coordinate system", tier: "basic" },
  { id: "layout", label: "Layout", icon: Layout, tip: "Basic: pages and figures to print or share", tier: "basic" },
  // TASKS.csv #820 — Matt: "a new tab named Surface Geology ... the mapping workflow in this new tab. I'm thinking of eventually
  // expanding to soils with anomaly detection". The 3D view in a "surface" mode: geology maps, outcrop structures.
  { id: "surface", label: "Geological Mapping", icon: Compass, tip: "Advanced: geology maps, outcrops and surface structures", tier: "advanced" },
  { id: "modelling", label: "3D Modelling", icon: Layers3, tip: "Advanced: build the 3D model from your drilling", tier: "advanced" },
  { id: "geochem", label: "Geochem", icon: FlaskConical, tip: "Advanced: assays, grade statistics and surface samples", tier: "advanced" },
  { id: "geophysics", label: "Geophysics", icon: Radio, tip: "Advanced: surveys, grids, logs and inversions", tier: "advanced" },
  { id: "targeting", label: "Targeting", icon: Target, tip: "Advanced: targets and planned drillholes", tier: "advanced" },
  { id: "minedesign", label: "Mine Design", icon: Pickaxe, tier: "advanced" }, // TASKS.csv #1341 — the 3D view in a fifth mode
].filter((m) => !HIDDEN_TABS.includes(m.id)); // TASKS.csv #3897 — a switched-off tab is not offered (src/lib/features.js)
// TASKS.csv #225 (software-design-specialist audit finding: switching tabs unmounted/remounted the
// entire three.js scene every time, measured 407-622ms blocking per switch, even between View/
// Modelling/Targeting — literally the same ViewerModule component with a different `mode` prop) — maps
// a tab id to the ViewerModule `mode` it corresponds to, so a single persistent instance can be kept
// mounted (hidden via CSS, not unmounted) across all three instead of three separate conditional JSX
// expressions each occupying their own position in the render tree (which is what forced the
// unmount/remount in the first place).
// TASKS.csv #3900 — the top row's fit steps, in order (App's fitToolbar adds them one by one until the row fits; app.css says what each does)
const TOOLBAR_FIT_STEPS = ["ge-toolbar-snug", "ge-toolbar-compact", "ge-toolbar-smalltabs", "ge-toolbar-noicons", "ge-toolbar-initials"];
const VIEWER_MODES = { viewer: "view", surface: "surface", modelling: "modelling", targeting: "targeting", minedesign: "minedesign" }; // surface: #820 // #750 — Predictive is a Modelling tool now

// TASKS.csv #1163 — one crash-recovery check per window (the store's checkAutosave is bound at mount)
const recoveryCheck = oncePerWindow(() => recoveryCheck.fn());
const uncleanExitCheck = oncePerWindow(() => problemReportInfo());

const LAT_LON_FMT = { minimumFractionDigits: 5, maximumFractionDigits: 5, useGrouping: false }; // TASKS.csv #3875
export default function App() {
  const store = useStore();
  const importGate = useImportGate(); // TASKS.csv #3931
  // TASKS.csv #3659 — a project rebuilt from GeoStrix's own exported tables: collars.csv carries the data owner's credit as a data_credit column (one value on every hole); the importer keeps it as a collar field,
  // and here it becomes the project's data credit again (when the project has none) and leaves the collar fields, so the credit prints on the next figure
  useEffect(() => {
    if (store.project?.dataCredit) return;
    const hit = (store.collars || []).find((c) => c?.attrs && typeof c.attrs.data_credit === "string" && c.attrs.data_credit.trim());
    if (!hit) return;
    store.setProjectDataCredit(hit.attrs.data_credit.trim());
    store.setCollars((cs) => cs.map((c) => { if (!c?.attrs || !("data_credit" in c.attrs)) return c; const { data_credit: _d, ...rest } = c.attrs; return { ...c, attrs: rest }; }));
  }, [store.collars, store.project?.dataCredit]);
  useEffect(() => { prewarmAdaptiveMesh(store.terrain); }, [store.terrain]); // TASKS.csv #3588 (8) — the 3D View's adaptive terrain mesh built in a worker from the moment the terrain exists, wherever the user is (the viewer's own effect ran only once it was shown)
  const {
    saveProject, openProject, addLayoutImage, requestedModule, moduleRequestSeq, setSectionContacts, setSectionDraft, setSectionLabels, addPlannedHole,
    workspaceTabs, activeTabId, activeTabDirty, switchToTab, newWorkspaceTab, closeWorkspaceTab, saveAllForClose, project,
    checkAutosave, restoreAutosave, discardAutosave, recoveryStashed, // #465
    jobNotes = [], dismissJobNote, // TASKS.csv #3953 — a long job's word about its project (cancelled, waiting in another tab, added)
    saveChoice, answerSaveChoice, // TASKS.csv #3638 — the 'save over the recovered file?' question
    undo, redo, canUndo, canRedo, peekUndo, peekRedo, requestSampleProject, // requestSampleProject: #1120; peek: #3616
    requestLayoutPrint, // TASKS.csv #908 — Export PDF prints from Layout's print root
  } = store;
  // TASKS.csv #1087 — undo / redo say what they changed (or that there was nothing to undo), in the bottom-right toast
  const say = (message) => { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: true, message } })); } catch { /* no window */ } };
  const undoSay = useCallback(() => say(undoMessage("undo", undo())), [undo]);
  const redoSay = useCallback(() => say(undoMessage("redo", redo())), [redo]);
  const [active, setActive] = useKeptTab(); // TASKS.csv #5769 — kept over a language change
  // TASKS.csv #3100 — a BC sample not shipped and not downloaded yet: the download dialog (from the File menu here, from the empty 3D View's
  // card through lib/desktop.js loadSampleFiles' "geostrix-sample-missing" event)
  const [sampleAsk, setSampleAsk] = useState(null);
  useEffect(() => { const h = (e) => { if (BC_SAMPLE_INFO[e.detail?.id]) setSampleAsk(e.detail.id); }; window.addEventListener("geostrix-sample-missing", h); return () => window.removeEventListener("geostrix-sample-missing", h); }, []);
  const openSample = async (which) => {
    if (BC_SAMPLE_INFO[which] && (await sampleStatus())[which] === "missing") { setSampleAsk(which); return; }
    if ((await requestSampleProject(which)) === false) return; // #5436 — the person is still editing: the tab stays
    setActive(which === "perk" || which === "mount_raymond" ? "surface" : "viewer"); // mount_raymond: #3107
  };
  const [geo3d, setGeo3d] = useState(false); // TASKS.csv #1979 — Geophysics shows the 3D View's viewport beside its sidebar
  const viewerShown = !!VIEWER_MODES[active] || (active === "geophysics" && geo3d);
  const activeRef = useRef(active); activeRef.current = active; // #565 — the menu bridge is subscribed once
  const [ribbonEl, setRibbonEl] = useState(null); // TASKS.csv #458
  const [uiMode, setUiModeState] = useState(initialUiMode); // TASKS.csv #748
  const setUiMode = useCallback((m) => { setUiModeState(m); saveUiMode(m); }, []);
  const uiModeValue = React.useMemo(() => ({ mode: uiMode, setMode: setUiMode }), [uiMode, setUiMode]);
  // TASKS.csv #225 — a stable `mode` to pass ViewerModule while it's hidden behind a non-viewer tab,
  // so hopping to Geochem and back doesn't force a sidebar re-render for a `mode` swap that isn't
  // actually happening. Updated during render (not an effect) whenever the active tab IS a viewer
  // mode, so it's always current by the time it's read for a non-viewer tab.
  const lastViewerModeRef = useRef("view");
  // TASKS.csv #790 — the top toolbar fits itself: compact (file actions icon-only) when its buttons do not fit the
  // window, whatever the language or text scaling. Re-measured on resize and when the labels change, not per render.
  const toolbarRef = useRef(null);
  const actionsRef = useRef(null); // #4074 — the OverflowRow's container
  const toolbarKey = useRef("");
  // TASKS.csv #3900 — larger text needs more steps (plan_fable 2.5, measured: French at Large, 1,280 px, Larger): after the output names (snug, #1293:
  // New, Open and Save keep their names longest) and then every file action's name (compact), the tab names go one step smaller, then the tabs
  // lose their icons, then the Basic / Advanced captions shrink to their first letter (the word stays in the tooltip). Each step only when needed.
  const [textSizeNow] = useTextSize();
  const fitToolbar = useCallback(() => {
    const el = toolbarRef.current;
    if (!el) return;
    el.classList.remove(...TOOLBAR_FIT_STEPS);
    const actions = actionsRef.current;
    if (actions) clearOverflow(actions);
    for (const step of TOOLBAR_FIT_STEPS) { if (el.scrollWidth <= el.clientWidth + 1) break; el.classList.add(step); }
    // TASKS.csv #4074 — still too wide with every step taken (1,366 px: KMZ was cut off): the last actions go into the ⋯ menu, never dropped
    if (actions && el.scrollWidth > el.clientWidth + 1) {
      fitRowByOverflow({ keep: 0, fits: () => el.scrollWidth <= el.clientWidth + 1, visible: () => shownCount(actions), hideLast: () => { hideLastTool(actions); trimSeparators(actions); } });
    }
  }, []);
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fitToolbar(); } });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToolbar]);
  useEffect(() => {
    const el = toolbarRef.current;
    const key = el ? `${el.clientWidth}|${noMarks(el.textContent)}|${textSizeNow}` : ""; // #3900 — a new text size re-fits the row
    if (key !== toolbarKey.current) { toolbarKey.current = key; fitToolbar(); }
  });
  if (VIEWER_MODES[active]) lastViewerModeRef.current = VIEWER_MODES[active];
  const [savedFlash, setSavedFlash] = useState(false);
  const [pyStatus, setPyStatus] = useState("checking"); // "checking" | "connected" | "unavailable" | "standby" (#440: not started yet)
  const [recovery, setRecovery] = useState(null); // { data, projectName, autosavedAt } | null
  const [recoveryNote, setRecoveryNote] = useState(null); // TASKS.csv #465 — where the recovered work went
  // TASKS.csv #615 — one project-CRS dialog for every request (status bar, imports, online fetches); a second request
  // while one is open is answered with the same choice
  const [crsRequest, setCrsRequest] = useState(null); // { reason, resolvers: [] }
  useEffect(() => onProjectCrsRequest(({ reason, points, suggested, noLocalGrid, family, what, resolve }) => setCrsRequest((cur) => (cur ? { ...cur, resolvers: [...cur.resolvers, resolve] } : { reason, points, suggested, noLocalGrid, family, what, resolvers: [resolve] }))), []); // noLocalGrid: #2621; family: #2495
  const finishCrsRequest = (epsg) => setCrsRequest((cur) => { cur?.resolvers.forEach((r) => r(epsg)); return null; });
  // TASKS.csv #2177 — a table too large for memory: its columns chosen before the read (lib/tabular.js asks)
  const [subsetRequest, setSubsetRequest] = useState(null);
  useEffect(() => onTableSubsetRequest((d) => setSubsetRequest(d)), []);
  // TASKS.csv #5436 — both ask about the project on screen: another one shown, they are taken down (the CRS picker answers undefined: do nothing)
  useEffect(() => (crsRequest ? onTakeDown(() => finishCrsRequest(undefined)) : undefined), [crsRequest]);
  useEffect(() => (subsetRequest ? onTakeDown(() => { subsetRequest.resolve(null); setSubsetRequest(null); }) : undefined), [subsetRequest]);
  const [dataTable, setDataTable] = useState(null); // TASKS.csv #3563 — { source, hole, from, to } while the data table is open
  useEffect(() => onDataTableOpen((req) => setDataTable({ ...req, n: Date.now() })), []);
  const [shortcutsTab, setShortcutsTab] = useState(null); // null | "shortcuts" | "python" (#391) | "about"
  const [helpAt, setHelpAt] = useState(null); // TASKS.csv #1966 — { id, n } while the Help panel is open (n re-opens it at a new page)
  // TASKS.csv #3759 (4) — a Help page opened from a dialog's "?" stays beside the NEXT dialog (it covered Best intercepts' close button): it closes with the dialog it was opened from
  const helpDialogRef = useRef(null);
  useEffect(() => onHelpOpen((id, query) => { const d = helpOwner(document.activeElement); if (d) helpDialogRef.current = d; setHelpAt({ id, query, n: Date.now() }); }), []);
  useEffect(() => {
    if (!helpAt) { helpDialogRef.current = null; return undefined; }
    const iv = setInterval(() => { const d = helpDialogRef.current; if (d && !d.isConnected) { helpDialogRef.current = null; setHelpAt(null); } }, 250);
    return () => clearInterval(iv);
  }, [helpAt]);
  useEffect(() => onShortcutsOpen((tab) => setShortcutsTab(tab)), []); // TASKS.csv #3534 — the Help panel's shortcuts and About buttons
  // F1: the open dialog's help, else the open tool pane's page, else the tab's page, else the contents (lib/helpTarget.js, #5214)
  useEffect(() => {
    const onKey = (e) => { if (e.key !== "F1") return; e.preventDefault(); import("./lib/helpTarget.js").then((m) => m.runF1(activeRef.current)); }; // TASKS.csv #5214 — the open dialog, then the pane, then the tab's page, then the contents
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // TASKS.csv #598 — Help > Report a problem: { screenshot, crashed } while open; the window is captured BEFORE the
  // dialog opens, so the picture shows the problem, not the dialog
  const [reportProblem, setReportProblem] = useState(null);
  const [licensesOpen, setLicensesOpen] = useState(false); // #639
  const [aiAccessOpen, setAiAccessOpen] = useState(false); // TASKS.csv #3190
  // TASKS.csv #3190 — an AI app's question about the open project (only ever sent while AI App Access is on) is answered from a snapshot of the store by src/lib/mcpTools.js, loaded on the first one
  const storeNow = useRef(store); storeNow.current = store;
  useEffect(() => onMcpRequest(() => { const s = storeNow.current; return { project: s.project, collars: s.collars, survey: s.survey, layers: s.layers, assays: s.assays, assayElements: s.assayElements, sections: s.sections, codeDictionary: s.codeDictionary, desurveyMethod: s.desurveyMethod, plannedHoles: s.plannedHoles, voxelModels: s.voxelModels /* #3962 P5: the drill planner's reads */, mapLayers: s.mapLayers, terrain: s.terrain, explicitSurfaces: s.explicitSurfaces, generatedSurfaces: s.generatedSurfaces, stratStack: s.stratStack, modellingCodes: s.modellingCodes, lithoGroups: s.lithoGroups, surfaceStructures: s.surfaceStructures, rasters: s.rasters, geophysSurveys: s.geophysSurveys, surfaceSamples: s.surfaceSamples, surfaceElements: s.surfaceElements, geochemThresholds: s.geochemThresholds /* #4093 batch 5: list_rasters_surveys, suggest_thresholds */, modelGuide: s.modelGuide /* #4053 batch 4: guide_status reads the guide card's own tables */ }; }, () => storeNow.current /* #3932 — change tools: the live store */), []);
  const [lastExitUnclean, setLastExitUnclean] = useState(false);
  const openReportProblem = async (crashed = false) => {
    let screenshot = null;
    try { screenshot = await captureWindow(); } catch { /* no capture */ }
    setReportProblem({ screenshot, crashed });
  };
  // #1163 — also once per window: a re-mount (language change) must not bring back a banner the user dismissed
  useEffect(() => { uncleanExitCheck().then((i) => { if (i?.lastExitUnclean) setLastExitUnclean(true); }).catch(() => {}); }, []);
  const [reportOpen, setReportOpen] = useState(false); // TASKS.csv #138
  // TASKS.csv #37 — auto-update status. Only the states worth surfacing to the user get shown in the
  // status bar (below) — "checking"/"not-available" stay silent, since a routine background check
  // finding nothing is not something worth a persistent UI element for.
  const [updater, setUpdater] = useState({ event: "idle" });
  useEffect(() => onUpdaterEvent(setUpdater), []);
  // TASKS.csv #915 — the update dialog in the middle of the app; "Later" hides it for this session (per stage: a later
  // "downloaded" still shows once)
  const [updateLater, setUpdateLater] = useState(() => new Set());
  // the progress events carry no version: keep the last one seen, so the dialog does not read "v?" while downloading
  const lastUpdateVersion = useRef(null);
  if (updater.version) lastUpdateVersion.current = updater.version;
  const upd = { ...updater, version: updater.version || lastUpdateVersion.current };
  const updateStage = upd.event === "available" || upd.event === "downloading" ? "get" : upd.event === "downloaded" ? "install" : null;
  const showUpdatePrompt = !!updateStage && !updateLater.has(`${upd.version || ""}|${updateStage}`);
  // TASKS.csv #834 — the full EPSG registry (~1 MB, its own chunk): right away when the project's CRS needs it, otherwise
  // in idle time a few seconds after start, so every file / layer lookup finds it without slowing the start
  const [, setEpsgReg] = useState(0);
  useEffect(() => onEpsgRegistry(() => setEpsgReg((n) => n + 1)), []);
  useEffect(() => {
    if (project?.epsg && !getProj4DefSync(project.epsg)) { loadEpsgRegistry().catch(() => {}); return undefined; }
    const go = () => loadEpsgRegistry().catch(() => {});
    const id = typeof requestIdleCallback === "function" ? requestIdleCallback(go, { timeout: 8000 }) : setTimeout(go, 4000);
    return () => (typeof cancelIdleCallback === "function" ? cancelIdleCallback(id) : clearTimeout(id));
  }, [project?.epsg]);
  // User report: clicking Help > Check for Updates... looked like it did nothing when already on
  // the latest version — "not-available" is otherwise a silent, no-UI event (correct for the
  // routine automatic startup check, see the status-bar rendering below), so a check the user
  // explicitly asked for needs its own transient confirmation instead of staying silent forever.
  // Self-clears after a few seconds rather than sitting in the status bar permanently.
  useEffect(() => {
    if (updater.event !== "not-available" || !updater.manual) return;
    const t = setTimeout(() => setUpdater((cur) => (cur.event === "not-available" ? { event: "idle" } : cur)), 4000);
    return () => clearTimeout(t);
  }, [updater]);

  // TASKS.csv #33 — crash recovery. Check once, right after mount, whether an autosave snapshot
  // exists from a session that never reached a real Save (crash, force-quit, power loss). Only a
  // check — restoring is the user's call, made from the banner below, never automatic, since
  // silently swapping in different project data on launch would be its own kind of surprise.
  // TASKS.csv #1163 — once per WINDOW: <App> re-mounts on a language change, and running the check again held the autosave
  // and stashed it into another "Recovered: …" tab each time. A re-mount shows the same banner from the same answer.
  useEffect(() => {
    let cancelled = false;
    recoveryCheck.fn = checkAutosave;
    recoveryCheck().then((r) => { if (!cancelled && r) setRecovery(r); });
    return () => { cancelled = true; };
  }, [checkAutosave]);
  // TASKS.csv #3888 — the start dialogs: at launch only with no project (nothing loaded, no recovery copy offered, no project file opened at
  // launch, which arrives a moment after mount) and the personal box not ticked (lib/startFlow.js); New project and the empty view's button too
  const [findSeq, setFindSeq] = useState(0); // TASKS.csv #5214 — how many times Find a tool was asked for
  const [tasksSeq, setTasksSeq] = useState(0); // TASKS.csv #5213 — how many times the Tasks list was asked for; 0: never loaded
  const [startDialog, setStartDialog] = useState(null); // { reason } while it shows
  const startLive = useRef(null);
  startLive.current = { empty: store.projectIsEmpty, tab: (workspaceTabs || []).find((t) => t.id === activeTabId) };
  useEffect(() => {
    if (startLaunchChecked) return undefined;
    startLaunchChecked = true;
    let off = false;
    recoveryCheck().then((r) => new Promise((ok) => setTimeout(() => ok(r), LAUNCH_SETTLE_MS))).then((r) => {
      const l = startLive.current;
      if (!off && shouldShowStart({ reason: "launch", empty: l.empty, optedOut: startOptedOut(), recoveryOffered: !!r, openedFile: !!l.tab?.filePath })) setStartDialog({ reason: "launch" });
    }, () => {});
    return () => { off = true; };
  }, []);
  useModuleAction(["open-start-dialog"], () => setStartDialog({ reason: "button" }));
  const [mineCopy, setMineCopy] = useState(false); useModuleAction(["work-on-mine-grid"], () => setMineCopy(true)); // #5304
  const startTab = useRef(null); // a project opened in another tab while it shows (a file double-clicked at launch) closes it
  useEffect(() => {
    if (!startDialog) { startTab.current = null; return; }
    if (startTab.current == null) startTab.current = activeTabId; else if (startTab.current !== activeTabId) setStartDialog(null);
  }, [startDialog, activeTabId]);

  // Python sidecar (python-sidecar/) is spawned by Electron's main process, which takes a moment
  // to boot — poll a few times close together right after launch, then settle into an occasional
  // background recheck (e.g. the user starts it manually after installing deps, or it crashes).
  // TASKS.csv #440 — the desktop app now starts it on first use, so until then the status is "standby"
  // and nothing polls a port no one is listening on; a first-use start re-checks at once.
  useEffect(() => {
    let cancelled = false;
    const onStarted = () => { pythonHealth().then((res) => { if (!cancelled) setPyStatus(res.ok ? "connected" : "unavailable"); }); };
    window.addEventListener("geostrix-sidecar-started", onStarted);
    let attempts = 0;
    let slowTimer = null;
    // TASKS.csv #236 (software-design-specialist audit finding) — the sidecar is optional and most
    // users (this app's own target audience is budget-constrained geologists, per the standing
    // performance-priority note) will simply never install python-sidecar/'s deps — every failed
    // fetch() to an unreachable host logs a network error to the console regardless of this code's own
    // try/catch (that's Chromium's own behavior, not something JS can suppress), so polling forever at
    // a fixed cadence meant permanent, unavoidable console noise for the common case. Once settled into
    // "unavailable", back off exponentially (20s -> 40s -> ... capped at 5min) instead of a flat 20s
    // forever, resetting back to 20s the moment a check succeeds — still picks the sidecar up
    // reasonably quickly if a user starts it later, just checks far less often once it's clear nothing
    // is there to find.
    const SLOW_BASE_MS = 20000, SLOW_MAX_MS = 300000;
    let slowDelay = SLOW_BASE_MS;
    const scheduleSlow = () => {
      if (cancelled) return;
      slowTimer = setTimeout(async () => {
        if (!(await isSidecarRunning())) { if (!cancelled) setPyStatus("standby"); slowDelay = SLOW_BASE_MS; scheduleSlow(); return; } // #440
        const res = await pythonHealth();
        if (cancelled) return;
        setPyStatus(res.ok ? "connected" : "unavailable");
        slowDelay = res.ok ? SLOW_BASE_MS : Math.min(slowDelay * 2, SLOW_MAX_MS);
        scheduleSlow();
      }, slowDelay);
    };
    const check = async () => {
      if (!(await isSidecarRunning())) { if (!cancelled) { setPyStatus("standby"); scheduleSlow(); } return; } // #440
      const res = await pythonHealth();
      if (cancelled) return;
      if (res.ok) { setPyStatus("connected"); scheduleSlow(); return; }
      attempts += 1;
      if (attempts < 8) setTimeout(check, 1500);
      else { setPyStatus("unavailable"); scheduleSlow(); }
    };
    check();
    return () => { cancelled = true; if (slowTimer) clearTimeout(slowTimer); window.removeEventListener("geostrix-sidecar-started", onStarted); };
  }, []);

  const doSave = useCallback(async (opts) => {
    const res = await saveProject(opts); // #553 — opts.saveAs for Save As
    if (res.ok) { setSavedFlash(true); setTimeout(() => setSavedFlash(false), 1800); }
    // TASKS.csv #467 / #4643 / #4644 — say why it was not saved
    else if (res.error || res.inUse) (await saveLazy()).saveFailed(res, () => doSave({ saveAs: true }));
  }, [saveProject]);
  // TASKS.csv #5429 — Save on the close question: the main process closes only when told all of it is on disk
  const doSaveForClose = useCallback(async () => {
    let ok = false;
    try { ok = (await saveAllForClose()) && !unsavedHeld() && !(unfinishedDrawings() && await keptFor([unfinishedDrawings()])) /* #5875: a save does not keep it */; } finally { savedForClose(ok); }
  }, [saveAllForClose]);
  // TASKS.csv #1262 — a file whose fields had the wrong shape opened with those fields empty: say which, before the user
  // saves it back over the original
  const warnDropped = async (res) => { if (res.loaded) (await saveLazy()).openNotes(res); }; // TASKS.csv #5763 — no loaded: the file was already open
  const doOpen = useCallback(async (preRead) => {
    const res = await openProject(preRead);
    if (res.ok) { setActive("viewer"); warnDropped(res); }
    else if (res.error) askAlert(tr("Couldn't open that file: {error}", { error: res.error })); // TASKS.csv #342 — used to fail silently
    return res;
  }, [openProject]);
  // TASKS.csv #5404 — the saved file, newer than the recovery copy: the file dialog starts on it. The copy stays on offer
  const openSavedFile = async () => {
    const file = recovery.savedNewer[0];
    const picked = await openFile({ filters: [{ name: "GeoStrix Project", extensions: ["json"] }], defaultPath: file });
    if (!picked.ok) { if (picked.error) askAlert(tr("Couldn't open that file: {error}", { error: picked.error })); return; }
    if ((await doOpen(picked)).ok && picked.filePath === file) setRecovery((v) => v && { ...v, savedNewer: v.savedNewer.filter((f) => f !== file) });
  };
  // TASKS.csv #914 — a project file double-clicked in Explorer: taken once on start, and again whenever a running
  // GeoStrix is handed another one
  const openProjectRef = useRef(openProject);
  openProjectRef.current = openProject;
  useEffect(() => {
    // #983 — files are queued in the main process: take them one at a time, letting each opened tab render before the
    // next (openProject reads the tab list of the render it came from)
    let taking = false;
    const take = async () => {
      if (taking) return;
      taking = true;
      try {
        for (;;) {
          const f = await takeLaunchFile();
          if (!f?.ok) { if (f?.error) askAlert(tr("Couldn't open that file: {error}", { error: f.error })); if (!f?.more) return; continue; }
          const res = await openProjectRef.current(f);
          if (res.ok) { setActive("viewer"); warnDropped(res); }
          else if (res.error) askAlert(tr("Couldn't open that file: {error}", { error: res.error }));
          if (!f.more) return;
          await new Promise((r) => setTimeout(r, 100));
        }
      } finally { taking = false; }
    };
    take();
    return onLaunchFile(take);
  }, []);
  // TASKS.csv #34 — "New Project" now opens a fresh workspace tab instead of resetting the only
  // project in place, so nothing is ever discarded by this action and the old "unsaved changes will
  // be lost" confirm isn't needed anymore (see newWorkspaceTab's own comment in store.jsx).
  const doNew = useCallback(async () => {
    if ((await newWorkspaceTab()) === false) return; // TASKS.csv #4000 — a section's unsaved lines were kept: no new project
    setStartDialog({ reason: "new" }); // TASKS.csv #3888
  }, [newWorkspaceTab]);

  // The Layout page is the only thing meant to end up on paper (see the @media print rules in
  // app.css, which hide the toolbar/side-panel/status-bar) — so "Export PDF" always exports the
  // Layout page, switching to it first if some other module is active. The one-frame delay via
  // requestAnimationFrame gives React/print CSS a chance to actually paint the Layout tab before
  // Electron's printToPDF grabs the page.
  const doExportPdf = useCallback(() => {
    setActive("layout");
    requestLayoutPrint(); // TASKS.csv #908 — LayoutModule renders every page at its paper size and exports them
  }, [requestLayoutPrint]);
  // TASKS.csv #3068 — the whole project as one KMZ for Google Earth (lib/projectKmzExport.js, loaded on demand); it reads the store as it is
  // when chosen, so it keeps a ref rather than re-subscribing the menu bridge on every edit
  const storeRef = useRef(store); storeRef.current = store;
  // TASKS.csv #3087 — the dialog first (which parts of the project), then the export
  const [kmzOpen, setKmzOpen] = useState(false);
  const doExportKmz = useCallback(() => setKmzOpen(true), []);
  const runKmzExport = useCallback(async (include, opts = {}) => { // opts.lodPixelM: TASKS.csv #3252 phase 4
    setKmzOpen(false);
    try {
      const m = await import("./lib/projectKmzExport.js");
      await m.exportProjectKmz(storeRef.current, { include, lodPixelM: opts.lodPixelM || null });
    } catch (err) {
      try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, name: "KMZ", error: String(err?.message || err) } })); } catch { /* no window */ }
    }
  }, []);

  // TASKS.csv #1993 (export step) — File > Export Project as Geoscience ANALYST (.geoh5): lib/geoh5Export.js and h5wasm, loaded on use
  const runGeoh5Export = useCallback(async () => {
    try { await (await import("./lib/geoh5Export.js")).exportProjectGeoh5(storeRef.current); }
    catch (err) { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, name: "geoh5", error: String(err?.message || err) } })); } catch { /* no window */ } }
  }, []);

  // TASKS.csv #3617 — File > Export Project as OMF: lib/omfProjectExport.js, loaded on use
  const runOmfExport = useCallback(async () => {
    try { await (await import("./lib/omfProjectExport.js")).exportProjectOmf(storeRef.current); }
    catch (err) { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, name: "OMF", error: String(err?.message || err) } })); } catch { /* no window */ } }
  }, []);

  // TASKS.csv #5723 — a message from a section window of another project (sent just before the switch closed it): refused, and said when it held work
  const takenRef = useRef(new Set()); // the asks already stored
  const foreignSection = useCallback((key, say, ask) => {
    if (key == null || storeRef.current.isSameProject({ key })) return false;
    if (say) import("./lib/sectionRefused.js").then((m) => m.sayRefused(storeRef.current, key, ask)).catch(() => {});
    return true;
  }, []);

  // A "Snapshot to Layout" click in the cross-section pop-out window can't touch this window's
  // React store directly (separate Electron renderer process) — it comes back over IPC instead.
  // See electron/main.js "section-snapshot" and src/components/SectionWindow.jsx.
  useEffect(() => {
    const off = onSectionSnapshot(({ projectKey, ...payload }) => {
      if (foreignSection(projectKey, true)) return;
      addLayoutImage(payload);
      setActive("layout");
    });
    return off;
  }, [addLayoutImage]);

  // TASKS.csv #2516 — a section pop-out belongs to the project it was opened from: a new, opened or switched project (viewerUiStateSeq
  // bumps on every load) closes them, so a closed project's section can never be snapshotted or saved into the next one
  const loadSeqRef = useRef(store.viewerUiStateSeq);
  useEffect(() => {
    if (loadSeqRef.current === store.viewerUiStateSeq) return;
    loadSeqRef.current = store.viewerUiStateSeq;
    closeSectionWindows();
  }, [store.viewerUiStateSeq]);

  // Same cross-process relay pattern as the snapshot listener above, for a cross-section pop-out's
  // drawn contacts (interpreted lithological contacts on the 2D section — see SectionWindow.jsx and
  // store.jsx's sections state). Doesn't switch tabs — the user is drawing in the pop-out, not asking
  // to jump back to the main window.
  useEffect(() => {
    // TASKS.csv #395 — the same relay also carries a planned hole designed on a section.
    const off = onSectionContacts(({ id, contacts, draft, plannedHole, labels, step, refresh, by, corridor, offsetM, extent, numberLabels, projectKey, ask }) => {
      if (ask && takenRef.current.has(ask)) return answerSection(ask); // asked again after a late answer: it is in
      if (draft === undefined && foreignSection(projectKey, !!(plannedHole || contacts || labels), ask)) return; // #5723; a draft finds its own project (#5339)
      if (numberLabels) { window.dispatchEvent(new CustomEvent("geostrix-section-step", { detail: { id, numberLabels } })); return; } // #5356
      if (step || refresh || corridor != null || extent) { window.dispatchEvent(new CustomEvent("geostrix-section-step", { detail: { id, step, refresh, by, corridor, offsetM /* #3977 — dragged on the overview */, extent /* #4315 */ } })); return; } // TASKS.csv #876 — ViewerModule opens / refreshes it; by / corridor: #1131
      if (plannedHole) addPlannedHole(plannedHole); else if (labels) setSectionLabels(id, labels); else if (draft !== undefined) setSectionDraft(id, draft); /* #5339 */ else setSectionContacts(id, contacts);
      if (ask) { takenRef.current.add(ask); answerSection(ask); } // #5723: after the store has it
    }); // labels: #823
    return off;
  }, [setSectionContacts, setSectionDraft, addPlannedHole, setSectionLabels]);

  // ViewerModule's "Snapshot to Layout" button calls store.goToModule("layout") after queuing the
  // image; this is the other half of that hop.
  useOnNewRequest(moduleRequestSeq, () => { // TASKS.csv #5769 — not the request a re-mount finds already made
    if (requestedModule) { setActive(TAB_ALIAS[requestedModule] || requestedModule); if (requestedModule === "predictive") requestModuleAction("open-geoml"); } // #749 / #750 — old tab names
  });

  // menu → action bridge (Electron File/View/Tools menus)
  const menuRef = useRef(null);
  useEffect(() => {
    const run = (action) => {
      if (action.startsWith("module-")) { const m = action.replace("module-", ""); setActive(TAB_ALIAS[m] || m); if (m === "predictive") requestModuleAction("open-geoml"); }
      else if (action === "export-pdf") doExportPdf();
      else if (action === "export-kmz") doExportKmz(); // TASKS.csv #3068
      else if (action === "export-geoh5") runGeoh5Export(); // TASKS.csv #19
      else if (action === "export-omf") runOmfExport(); // TASKS.csv #361793 (export step)
      else if (action === "set-epsg") { setActive("maps"); requestModuleAction("maps-crs"); } // #485 / #749 — the CRS lives in the Maps tab
      // TASKS.csv #565 — these used to do nothing (import-*) or only switch tab (cross-section)
      else if (action === "cross-section") { setActive("viewer"); requestModuleAction("draw-section"); }
      else if (action === "find") setFindSeq((n) => n + 1); // TASKS.csv #5214 — View > Find a tool…
      else if (action === "tasks") setTasksSeq((n) => n + 1); // TASKS.csv #5213 — View > Tasks…
      else if (action === "section-guide") { setActive("viewer"); requestModuleAction("section-guide"); } // TASKS.csv #5209
      else if (action === "import-csv") {
        const target = { viewer: ["viewer", "import-collars"], modelling: ["modelling", "import-collars"], targeting: ["targeting", "import-collars"], geochem: ["geochem", "import-assays"], geophysics: ["geophysics", "import-points"], maps: ["maps", "import-raster"] }[activeRef.current] || ["viewer", "import-collars"];
        setActive(target[0]); requestModuleAction(target[1]);
      }
      else if (action === "import-assays") { setActive("geochem"); requestModuleAction("import-assays"); }
      else if (action === "import-pxrf") { setActive("geochem"); requestModuleAction("import-pxrf"); }
      else if (action === "new-project") doNew();
      else if (action === "open-project") doOpen();
      else if (action === "save-project") doSave();
      else if (action === "save-project-as") doSave({ saveAs: true }); // #553
      else if (action === "save-for-close") doSaveForClose(); // TASKS.csv #5429
      else if (action === "shortcuts") setShortcutsTab("shortcuts");
      else if (action === "help") openHelp(null); // #1966
      else if (action === "about") setShortcutsTab("about");
      else if (action === "report-problem") openReportProblem(); // #598
      else if (action === "licenses") setLicensesOpen(true); // #639
      else if (action === "ai-access") setAiAccessOpen(true); // TASKS.csv #3190
      else if (typeof action === "string" && action.startsWith("text-size:")) setTextSize(action.slice(10)); // TASKS.csv #3900 — View > Text size
      else if (typeof action === "string" && action.startsWith("sample:")) { const which = action.slice(7); openSample(which); } // #1120; a BC sample not on this computer asks to download it first: #3100
      else if (action === "tools-all" || action === "tools-basic") setUiMode(action === "tools-all" ? "advanced" : "simple"); // TASKS.csv #5654 — Find
      else if (action === "samples") (startLive.current.empty ? Promise.resolve() : newWorkspaceTab()).then((ok) => { if (ok !== false) { setActive("viewer"); requestModuleAction("samples"); } }); // #5654: the empty 3D View's card lists them; a project stays in its tab
      else if (action === "undo") undoSay();
      else if (action === "redo") redoSay();
      // TASKS.csv #3966 — Edit > Background colour...: the 3D view on screen, else StrixViewer's
      else if (action === "background-colour") { if (!["viewer", "modelling", "targeting", "minedesign"].includes(activeRef.current)) setActive("viewer"); requestModuleAction("background-colour"); }
    };
    menuRef.current = run;
    // TASKS.csv #5399 / #5428 — what is being typed, and an open data table's edits on Save, are taken before the project is read; the handler of the render after that runs it
    return onMenu((action) => { const ready = readyForFile(action); if (ready) ready.then((go) => { if (go) menuRef.current(action); else if (action === "save-for-close") savedForClose(false); }); else run(action); });
  }, [doNew, doOpen, doSave, doSaveForClose, doExportPdf, doExportKmz, runGeoh5Export, runOmfExport, undoSay, redoSay, requestSampleProject]);

  // TASKS.csv #31 — Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z (also Ctrl+Y for redo, a common Windows habit).
  // Deliberately a plain window keydown listener rather than an Electron menu accelerator (see the
  // Edit menu comment in electron/main.js for why) — this can check what's actually focused and step
  // aside for a text field's own native undo/redo instead of hijacking it, which a menu accelerator
  // has no way to do. Also works identically in the plain-browser dev fallback, unlike a menu
  // accelerator would.
  useEffect(() => {
    const isEditable = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
    };
    const onKeyDown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (!mod || (key !== "z" && key !== "y")) return;
      if (isEditable(document.activeElement)) return; // let the browser handle text-field undo/redo natively
      if (key === "y") { e.preventDefault(); redoSay(); return; }
      if (e.shiftKey) { e.preventDefault(); redoSay(); } else { e.preventDefault(); undoSay(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undoSay, redoSay]);

  // TASKS.csv #34 — warn on quit if any workspace tab (the active one, or a stashed background one)
  // has unsaved changes. Autosave (#33) is the real safety net against a hard crash, but a deliberate
  // quit with an unsaved tab open is worth a native "are you sure" rather than silently trusting
  // autosave's 60s interval to have caught the very latest edit.
  // User-reported bug: in the packaged Electron app this used to just silently block the window from
  // ever closing — no dialog, no feedback, only fixable via Task Manager. beforeunload's
  // preventDefault() pattern relies on the BROWSER to show a "leave site?" prompt; Electron shows
  // nothing for it by default (see electron/main.js's rendererDirty comment for the full explanation).
  // In Electron, push dirty state to the main process instead, which owns a real confirm dialog on the
  // window's close event. The plain browser fallback (Vite-only dev preview, no window.desktop) keeps
  // the original beforeunload handler below, since a real browser DOES show a working native prompt.
  const held = useUnsavedHeld(); // TASKS.csv #5397 — a window with edits of its own (the data table) counts too
  const anyDirty = activeTabDirty || workspaceTabs.some((t) => t.id !== activeTabId && t.dirty) || held;
  const tabNames = openTabLabels(workspaceTabs, activeTabId, project, store.collars); // #5935
  const dirtyNames = workspaceTabs.some((t) => t.id !== activeTabId && t.dirty) ? tabNames.filter((_, i) => (workspaceTabs[i].id === activeTabId ? activeTabDirty : workspaceTabs[i].dirty)) : []; // #5429 — named in the close question
  const unfinished = useUnfinishedDrawings(); // TASKS.csv #5875 — a half-drawn outline is in no save and marks nothing unsaved: named by itself
  useEffect(() => {
    if (!isDesktop) return;
    setDirtyState(anyDirty, dirtyNames, unfinished && unfinishedText(unfinished));
  }, [anyDirty, dirtyNames.join("\n"), unfinished]);
  useEffect(() => {
    if (isDesktop) return;
    const onBeforeUnload = (e) => { if (anyDirty || unfinished) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [anyDirty, unfinished]);

  const doRestore = useCallback(async () => {
    if (!(await leaveProjectWindows())) return; // #5435
    const r = restoreAutosave(recovery.data);
    if (r?.intoNewTab) setRecoveryNote(tr("\"{projectName}\" restored in a new tab.", { projectName: recovery.projectName }));
    setRecovery(null); recoveryCheck.settle(null);
    setActive("viewer");
  }, [recovery, restoreAutosave]);
  // TASKS.csv #465 — the store moved the recovered work into tab(s) because new work started while the
  // banner was unanswered; replace the banner with a note saying where it is.
  useEffect(() => {
    if (!recoveryStashed) return;
    setRecovery((r) => (r && !r.unreadable ? null : r)); recoveryCheck.settle(null);
    setRecoveryNote(tr("Your recovered work (\"{recoveryStashed}\") is in its own tab; autosave covers both.", { recoveryStashed }));
  }, [recoveryStashed]);
  // TASKS.csv #340 — Discard permanently deletes the only copy of the recovered work, so it confirms
  // first (the button also no longer carries an X icon, which read as "close this banner").
  const doDiscardRecovery = useCallback(async () => {
    if (!await (await saveLazy()).confirmDiscard(recovery, timeAgo)) return;
    const r = await discardAutosave();
    if (r?.ok === false) { setRecovery((v) => v && { ...v, note: `${recovery.note || ""} ${tr("Not deleted: {error}", { error: r.error })}` }); return; } // #4814
    setRecovery(null); recoveryCheck.settle(null);
  }, [discardAutosave, recovery]);

  return (
    <UiModeContext.Provider value={uiModeValue}>
    <div className="ge-app">
      {/* TASKS.csv #341 — an autosave that could not be read was moved aside rather than overwritten. */}
      {recovery?.unreadable && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", background: "#2a1616", borderBottom: "1px solid #5a2a2a", fontSize: "var(--font-size-base)", color: "#e8b4b4" }}>
          <RotateCcw size={14} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{tr("The previous session's autosave could not be read. Kept at:")}{" "}{recovery.unreadable}</span>
          <button className="gs-btn gs-btn--sm" onClick={() => { setRecovery(null); recoveryCheck.settle(null); }}>{tr("Dismiss")}</button>
        </div>
      )}
      {saveChoice && <SaveRecoveredModal file={saveChoice.file} changed={saveChoice.changed} onAnswer={answerSaveChoice} />}{/* TASKS.csv #3638 */}
      {recovery && !recovery.unreadable && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", background: "#241f14", borderBottom: "1px solid #4a3d1e", fontSize: "var(--font-size-base)", color: "#d8c080" }}>
          <RotateCcw size={14} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{tr("Recovered unsaved work from a previous session — \"{name}\"", { name: recovery.projectName })}
            {recovery.otherTabs?.length ? tr(" plus {n} other tab(s) ({names})", { n: recovery.otherTabs.length, names: recoveryTabNames(recovery.otherTabs) }) : ""}{/* #3047 */}
            {recovery.autosavedAt ? tr(" (autosaved {when})", { when: timeAgo(recovery.autosavedAt) }) : ""}.
            {recovery.newer ? ` ${tr("Newer GeoStrix (format {newer}): Save asks first.", { newer: recovery.newer })}` : ""}{/* #686, #4848 */}
            {recovery.note}{/* TASKS.csv #4645 */}
            {recovery.savedNewer?.length ? ` ${tr("{file} is newer than this copy.", { file: recovery.savedNewer[0].split(/[\\/]/).pop() })}` : ""}{/* #5404 */}
          </span>
          {recovery.savedNewer?.length > 0 && <button className="gs-btn gs-btn--primary gs-btn--sm" onClick={openSavedFile}>{tr("Open the saved file")}</button>}
          <button className={`gs-btn gs-btn--sm${recovery.savedNewer?.length ? "" : " gs-btn--primary"}`} onClick={doRestore}>{tr("Restore")}</button>{/* gs-primary-alt: #5404 — the saved file takes it when it is newer, never both */}
          <button className="gs-btn gs-btn--sm" onClick={doDiscardRecovery}>{tr("Discard…")}</button>
        </div>
      )}
      {/* TASKS.csv #598 — the last session did not end normally (crash, forced close, power cut): offer a report */}
      {lastExitUnclean && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 14px", background: "var(--color-bg-subtle)", borderBottom: "1px solid var(--color-border)", fontSize: "var(--font-size-base)" }}>
          <span style={{ flex: 1 }}>{tr("GeoStrix didn't close normally last time. If it crashed or froze, a short report helps fix it.")}</span>
          <button className="gs-btn gs-btn--sm" onClick={() => { (uncleanExitCheck.settle(null), setLastExitUnclean(false)); openReportProblem(true); }}>{tr("Report it…")}</button>
          <button className="gs-btn gs-btn--sm" onClick={() => (uncleanExitCheck.settle(null), setLastExitUnclean(false))} aria-label={tr("Dismiss")}>{tr("Dismiss")}</button>
        </div>
      )}
      {project.crsSet && isMetricProjectedEpsg(project.epsg) === false && <Suspense fallback={null}><DegreesProjectBanner btnStyle={recoveryBtn} /></Suspense>}{/* #1148 */}
      {recoveryNote && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 14px", background: "var(--color-bg-subtle)", borderBottom: "1px solid var(--color-border)", fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>
          <RotateCcw size={14} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{recoveryNote}</span>
          <button className="gs-btn gs-btn--sm" onClick={() => setRecoveryNote(null)} aria-label={tr("Dismiss")}>{tr("OK")}</button>
        </div>
      )}
      {jobNotes.map((n) => ( /* TASKS.csv #3953 — on every module: the job's project may not be the one shown */
        <div key={n.id} role="status" data-job-note={n.level} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 14px", background: n.level === "warning" ? "var(--color-warn-bg)" : "var(--color-bg-subtle)", borderBottom: "1px solid var(--color-border)", fontSize: "var(--font-size-base)", color: n.level === "warning" ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>
          <span style={{ flex: 1 }}>{n.text}</span>
          <button className="gs-btn gs-btn--sm" onClick={() => dismissJobNote?.(n.id)} aria-label={tr("Dismiss")}>{tr("OK")}</button>
        </div>
      ))}
      <WorkspaceTabBar
        tabs={workspaceTabs}
        activeTabId={activeTabId}
        activeDirty={activeTabDirty}
        names={tabNames}
        onSwitch={switchToTab}
        onClose={closeWorkspaceTab}
        onNew={doNew}
      />
      <div className="ge-toolbar" ref={toolbarRef}>
        {/* TASKS.csv #3890 — two groups, each with its caption; every tab always shows (no fold in Simple mode) */}
        {groupModules(MODULES, HIDDEN_TABS).map((g, gi) => (
          <React.Fragment key={g.tier}>
          {gi > 0 && <div className="ge-tool-sep ge-tier-sep" />}
          <div className="ge-tier-group" role="group" aria-label={tr(TIER_GROUP_LABEL[g.tier])} data-tier={g.tier}>
          {(() => { const cap = [...tr(TIER_CAPTION[g.tier])]; /* #3900 — the last fit step keeps the first letter; the word stays in the tooltip */ return (
            <span className="ge-tier-cap" aria-hidden="true" title={cap.join("")}><span>{cap[0]}</span><span className="ge-tier-cap-rest">{cap.slice(1).join("")}</span></span>); })()}
        {g.modules.map((m) => {
          const Icon = m.icon;
          return (
            <button data-btn-own=""
              key={m.id}
              data-tier={m.tier}
              className={`ge-tool-btn ${active === m.id ? "active" : ""}`}
              aria-current={active === m.id ? "page" : undefined} // TASKS.csv #388
              onClick={() => !m.disabled && setActive(m.id)}
              onPointerEnter={m.id === "modelling" ? loadModellingSidebar : undefined} onFocus={m.id === "modelling" ? loadModellingSidebar : undefined}
              disabled={m.disabled}
              title={m.disabled ? tr("Coming soon") : m.tip ? tr(m.tip) : undefined}
              style={m.disabled ? { opacity: 0.45, cursor: "default" } : undefined}
            >
              <Icon size={14} /> {tr(m.label)}
            </button>
          );
        })}
          </div>
          </React.Fragment>
        ))}
        <div className="ge-tool-sep" />
        {/* TASKS.csv #4074 — the actions are one OverflowRow: when the row is too wide even without labels (1,366 px), the last ones go into its ⋯ menu (fitToolbar), never cut off */}
        <OverflowRow ref={actionsRef} items={[
          { key: "new", node: <button data-btn-own="" className="ge-tool-btn" onClick={doNew} title={tr("New project")} aria-label={tr("New project")}><FilePlus2 size={14} /> <span className="ge-tool-label-opt">{tr("New")}</span></button> },
          { key: "open", node: <button data-btn-own="" className="ge-tool-btn" onClick={doOpen} title={tr("Open project")} aria-label={tr("Open project")}><FolderOpen size={14} /> <span className="ge-tool-label-opt">{tr("Open")}</span></button> },
          { key: "save", node: <button data-btn-own="" className="ge-tool-btn" onClick={() => doSave()} title={tr("Save project (Ctrl+S — to its own file; Ctrl+Shift+S: Save As)")} aria-label={tr("Save project")}><Save size={14} /> <span className="ge-tool-label-opt">{savedFlash ? tr("Saved ✓") : tr("Save")}</span></button> },
          { sep: true },
          { key: "undo", node: <button data-btn-own="" className="ge-tool-btn" onClick={undoSay} disabled={!canUndo} title={undoTooltip("undo", peekUndo?.(), tr("Undoable: data edits, sections, map layers, interpretation lines, model surfaces and Layout pages. Not undoable: rasters, terrain, block models and view changes."))} aria-label={tr("Undo")} style={{ opacity: canUndo ? 1 : 0.4 }}><Undo2 size={14} /></button> },
          { key: "redo", node: <button data-btn-own="" className="ge-tool-btn" onClick={redoSay} disabled={!canRedo} title={undoTooltip("redo", peekRedo?.(), "")} aria-label={tr("Redo")} style={{ opacity: canRedo ? 1 : 0.4 }}><Redo2 size={14} /></button> },
          { sep: true },
          { key: "pdf", node: <button data-btn-own="" className="ge-tool-btn" onClick={doExportPdf} title={store.layoutPages.length > 1 ? tr("Exports the {n} Layout pages (switches there first if needed)", { n: store.layoutPages.length }) /* #5934 */ : tr("Exports the Layout page (switches to it first if needed)")} aria-label={tr("Export PDF")}><FileDown size={14} /> <span className="ge-tool-label-opt ge-tool-label-first">{tr("Export PDF")}</span></button> },
          { key: "kmz", node: <button data-btn-own="" className="ge-tool-btn" onClick={doExportKmz} title={tr("Export the whole project as one KMZ for Google Earth: every layer with a map position, in folders, with its colours and classes")} aria-label={tr("Export project as KMZ")}><Globe size={14} /> <span className="ge-tool-label-opt ge-tool-label-first">{tr("KMZ")}</span></button> }, /* TASKS.csv #3068 */
          { key: "report", node: <button data-btn-own="" className="ge-tool-btn" onClick={() => setReportOpen(true)} title={tr("Consolidated drillhole/assay project summary (CSV)")} aria-label={tr("Project report")}><FileBarChart2 size={14} /> <span className="ge-tool-label-opt ge-tool-label-first">{tr("Report")}</span></button> },
        ]} />
      </div>

      {/* TASKS.csv #309 — .ge-subtoolbar (the QGIS-style 38px icon row from #155) is rendered by
          ViewerModule's ViewToolbar and ONLY in "view" mode. Every other tab — 3D Modelling,
          Targeting, Geochem, Geophysics, Raster, Layout — had no such row, so switching 3D View ▸ 3D
          Modelling shifted the entire content area UP by 38px and back down on return. That reads as
          a rendering glitch, not as a design. Reserving the row's height here keeps the geometry
          stable across all seven tabs while the real #155 follow-up (actual per-module tools) is
          still outstanding. Deliberately rendered as the same .ge-subtoolbar band rather than a bare
          38px gap: an empty band of the app's own chrome reads as consistent framing, whereas a gap
          of page background reads as a missing element. aria-hidden + role=presentation because it
          is pure layout — a screen reader should not be told there is an empty toolbar here.
          NOTE this sits ABOVE .ge-body, whereas ViewerModule's real one sits inside its own column
          INSIDE .ge-body — different position in the tree, identical resulting geometry, because
          .ge-app is a single vertical flex column either way. */}
      {/* TASKS.csv #458 — the Office-style ribbon band. ONE element for every tab (same height everywhere,
          the #309 reason the placeholder above existed); each module portals its own buttons into it
          (components/Ribbon.jsx). */}
      <div className="ge-ribbon-row">
        <div className="ge-ribbon" ref={setRibbonEl} />
        {/* TASKS.csv #748 — Simple shows each tab's basic tools; Advanced shows every tool. At the ribbon's right end: the
            same place on every tab, and the top bar has no room left at 1,424 px. */}
        {[["find", setFindSeq, tr("Find")], ["tasks", setTasksSeq, tr("Tasks")]].map(([k, set, w]) => <button key={k} data-btn-own="" {...{ [`data-${k}-btn`]: "" }} type="button" className={`ge-tasks-btn ge-${k}-btn`} onClick={() => set((n) => n + 1)}>{w}{k === "tasks" && <NextDot tab={active} />}</button>)}{/* TASKS.csv #5213 / #5214; the dot: #5216 */}
        <div className="ge-ui-mode" role="group" aria-label={tr("Interface mode")} title={tr("Basic tools shows each tab's main tools; All tools shows every tool. Remembered on this computer.")}>
          {/* TASKS.csv #3903 — the words only: the values and the stored key (geostrix.uiMode: simple / advanced) are unchanged */}
          <button data-btn-own="" type="button" aria-pressed={uiMode === "simple"} onClick={() => setUiMode("simple")}>{tr("Basic tools")}</button>
          <button data-btn-own="" type="button" aria-pressed={uiMode === "advanced"} onClick={() => setUiMode("advanced")}>{tr("All tools")}</button>
        </div>
      </div>

      <RibbonSlotContext.Provider value={ribbonEl}>
      <div className="ge-body">
        {/* TASKS.csv #225 — ONE persistent ViewerModule instance instead of three separate conditional
            JSX expressions (each of which used to occupy its own position in the tree, forcing React
            to unmount/remount on every switch even between three modes of the same component). Hidden
            via ViewerModule's own `visible` prop (display:none internally), not unmounted — see that
            file's own comments for the render-loop/pointer-handler/viewport-request guards this
            required. No `key` here — a key would defeat the whole point by forcing a fresh instance. */}
        {/* TASKS.csv #442 — per-module boundaries inside the store: a render error in one tab no longer
            unmounts the project (the outer boundary in main.jsx is now only the last resort). */}
        <ErrorBoundary scope="module" label={tr("3D view")} onSave={saveProject}>
          {/* TASKS.csv #438 — hidden, it sees a frozen store value and skips every store write until shown */}
          <FreezeStore frozen={!viewerShown}>
            <MemoViewerModule mode={VIEWER_MODES[active] || lastViewerModeRef.current} visible={viewerShown} bare={!VIEWER_MODES[active]} />
          </FreezeStore>
        </ErrorBoundary>
        <ErrorBoundary scope="module" key={active} label={active} onSave={saveProject}>
          <Suspense fallback={<div style={{ padding: 20, color: "var(--color-text-muted)", fontSize: "var(--font-size-lg)" }}>{tr("Loading…")}</div>}>
            {active === "geochem" && <GeochemModule />}
            {active === "geophysics" && <GeophysicsModule key={activeTabId} onMain3d={setGeo3d} />}{/* #5363 — keyed: a new or other project starts with none of the last one's messages */}
            {active === "maps" && <MapsModule />}
            {active === "layout" && <LayoutModule key={store.getProjectToken().key} /* #5487 — by project, not tab: one opened into the same tab starts with none of the last one's listeners */ />}
          </Suspense>
        </ErrorBoundary>
      </div>
      </RibbonSlotContext.Provider>

      <StatusBar worldCursor={viewerShown || active === "maps"} /* #3229 — Layout's cursor is in page units */ onEpsg={() => requestProjectCrs()} pyStatus={pyStatus} updater={updater} onHelp={() => openHelp(null) /* TASKS.csv #3534 — the Help button opens Help; shortcuts and About are one click inside it */} onPython={() => setShortcutsTab("python")} onAiAccess={() => setAiAccessOpen(true)} />
      <ExportToast />
      {subsetRequest && <Suspense fallback={null}><TableColumnsModal name={subsetRequest.name} preview={subsetRequest.preview} budget={subsetRequest.budget} onDone={(v) => { subsetRequest.resolve(v); setSubsetRequest(null); }} /></Suspense>}
      {crsRequest && <Suspense fallback={null}><ProjectCrsModal reason={crsRequest.reason} points={crsRequest.points} suggested={crsRequest.suggested} noLocalGrid={!!crsRequest.noLocalGrid} family={crsRequest.family || null} what={crsRequest.what} onDone={finishCrsRequest} /></Suspense>}
      {licensesOpen && <Suspense fallback={null}><LicensesModal onClose={() => setLicensesOpen(false)} /></Suspense>}
      {aiAccessOpen && <Suspense fallback={null}><AiAccessModal onClose={() => setAiAccessOpen(false)} /></Suspense>}{/* TASKS.csv #3190 */}
      {(importGate.held > 0 || importGate.lost > 0) && ( /* TASKS.csv #3931 — the files a pane was given while a project was coming forward */
        <div role="status" style={{ position: "fixed", left: "50%", bottom: 36, transform: "translateX(-50%)", zIndex: 4000, maxWidth: 460, padding: "8px 12px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, boxShadow: "0 2px 10px rgba(0,0,0,0.18)", fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>
          {importGate.held > 0 ? tr("The project is still loading: the files are read when it has loaded.") : <>{tr("The pane the files were chosen in closed while the project loaded: choose them again.")}{" "}<button className="gs-btn gs-btn--sm" style={{ marginLeft: 6 }} type="button" onClick={importGate.clearLost}>{tr("OK")}</button></>}
        </div>
      )}
      <TitleCards />
      <ConfirmHost />{/* TASKS.csv #3957 */}
      <CollarZGate />
      {(tasksSeq > 0 || findSeq > 0) && <Suspense fallback={null}><StartDialogsHost tasks={tasksSeq} find={findSeq} tab={active} /></Suspense>}{/* TASKS.csv #5213 / #5214 */}
      {startDialog && <Suspense fallback={null}><StartDialogs reason={startDialog.reason} onClose={() => setStartDialog(null)} goTo={setActive} /></Suspense>}{/* TASKS.csv #3888 */}
      {sampleAsk && <Suspense fallback={null}><SampleDownloadModal id={sampleAsk} onClose={() => setSampleAsk(null)} onReady={(which) => { setSampleAsk(null); markSampleDownloaded(which); requestSampleProject(which); setActive(which === "perk" ? "surface" : "viewer"); }} /></Suspense>}{/* #3100 */}
      {reportProblem && <Suspense fallback={null}><ReportProblemModal screenshot={reportProblem.screenshot} crashed={reportProblem.crashed} onClose={() => setReportProblem(null)} /></Suspense>}
      {helpAt && <Suspense fallback={null}><HelpPane key={helpAt.n} initialId={helpAt.id} initialQuery={helpAt.query} area={MODULES.find((m) => m.id === active)?.label || null} onClose={() => setHelpAt(null)} /></Suspense>}{/* #1966 */}
      {dataTable && <Suspense fallback={null}><DrillTableModal key={dataTable.n} request={dataTable} onClose={() => setDataTable(null)} /></Suspense>}
      {shortcutsTab && <Suspense fallback={null}><ShortcutsModal initialTab={shortcutsTab} pyStatus={pyStatus} onClose={() => setShortcutsTab(null)} /></Suspense>}
      {showUpdatePrompt && <Suspense fallback={null}><UpdatePrompt updater={upd} onLater={() => setUpdateLater((s) => new Set(s).add(`${upd.version || ""}|${updateStage}`))} /></Suspense>}{/* TASKS.csv #915 */}
      {mineCopy && <Suspense fallback={null}><MineGridCopyDialog onClose={() => setMineCopy(false)} /></Suspense>}
      {kmzOpen && <Suspense fallback={null}><ProjectKmzDialog store={store} onExport={runKmzExport} onClose={() => setKmzOpen(false)} /></Suspense>}{/* TASKS.csv #3087 */}
      {reportOpen && (
        <Suspense fallback={null}>
          <ProjectReportModal store={store} onClose={() => setReportOpen(false)} />
        </Suspense>
      )}
    </div>
    </UiModeContext.Provider>
  );
}

// TASKS.csv #34 — multi-project workspace tabs. Kept intentionally simple: a row of pill buttons, no
// drag-to-reorder or right-click menu — closing/opening/switching are the only operations the
// underlying store functions support (see switchToTab/newWorkspaceTab/closeWorkspaceTab in
// store.jsx), and that's also the whole of what was asked for. A single-tab workspace still renders
// this bar (rather than hiding it until a second tab exists) so the "+" affordance for opening more
// projects is always visible instead of only appearing once you've already discovered it another way.
function WorkspaceTabBar({ tabs, activeTabId, activeDirty, names, onSwitch, onClose, onNew }) {
  return (
    <div className="ge-tabbar" onWheel={(e) => { if (e.deltaY && !e.deltaX) e.currentTarget.scrollLeft += document.documentElement.dir === "rtl" ? -e.deltaY : e.deltaY; }}>
      {tabs.map((t, i) => {
        const isActive = t.id === activeTabId;
        const label = names[i]; // #1448 — translated while the project has no name of its own
        const dirty = isActive ? activeDirty : t.dirty;
        return (
          // TASKS.csv #596 — the switch and the close are SIBLING buttons (the close X used to be a role=button
          // nested inside the tab's role=button: nested interactive controls, announced as one)
          <div key={t.id} className={`ge-tab ${isActive ? "active" : ""}`} title={label}>
            <button data-btn-own="" type="button" className="ge-tab-switch" onClick={() => onSwitch(t.id)}
              aria-current={isActive ? "true" : undefined} // TASKS.csv #388
              aria-label={dirty ? tr("{label} (unsaved changes)", { label }) : label}> {/* tr: the release smoke test (TASKS.csv #2008) */}
              {dirty && <span className="ge-tab-dot" title={tr("Unsaved changes")} />}
              <span className="ge-tab-label" dir="auto">{label}</span>{/* #5847 */}
            </button>
            <button data-btn-own="" type="button" className="ge-tab-close" onClick={() => onClose(t.id)} title={tr("Close project")} aria-label={tr("Close {label}", { label })}>
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <button data-btn-own="" className="ge-tab-add" onClick={onNew} title={tr("New project (opens another tab)")} aria-label={tr("New project (opens another tab)")}>
        <Plus size={14} />
      </button>
    </div>
  );
}

function StatusBar({ onEpsg, pyStatus, updater, onHelp, onPython, onAiAccess, worldCursor = true }) {
  const [textSizeNow, setTextSizeNow] = useTextSize(); // TASKS.csv #3900
  useReprojectReady(); // TASKS.csv #4084 — the cursor's lat / lon below waits for the coordinate maths (a few tens of ms after the first paint), then draws
  // TASKS.csv #3190 — while AI App Access is on, the bar says so (and which AI app is connected); a click opens the window with its Stop button
  const [ai, setAi] = useState(null);
  useEffect(() => { let live = true; mcpStatus().then((s) => { if (live) setAi(s); }); const off = onMcpStatus((s) => live && setAi(s)); return () => { live = false; off(); }; }, []);
  const { project, collars, desurveyMethod, setDesurveyMethod, activeTabId, runningJobs, dropJobs, autosaveHeld /* #5663 */ } = useStore();
  // TASKS.csv #3619 (Fireweed rehearsal) — autosave worked and survived a kill, but nothing on screen said it ran: the time of the last one beside the project name (store.jsx announces it)
  const [autosavedAt, setAutosavedAt] = useState(null);
  const [autosaveError, setAutosaveError] = useState(null); // TASKS.csv #4646 — the last recovery write failed (the OS's words)
  useEffect(() => { setAutosavedAt(null); }, [activeTabId]); // #3719 (b) — the time belongs to the tab it was written for: a new empty tab showed the other one's
  useEffect(() => { const h = (e) => { setAutosaveError(e.detail?.failed ? e.detail.error || "" : null); setAutosavedAt(e.detail && "at" in e.detail ? e.detail.at : Date.now()); }; window.addEventListener("geostrix:autosaved", h); return () => window.removeEventListener("geostrix:autosaved", h); }, []);
  // TASKS.csv #226/#214 — cursor and taskProgress both live in their own tiny contexts now (see
  // store.jsx's own comments on CursorProvider/TaskProgressProvider), not the big shared store,
  // specifically so this component re-renders on every mousemove-driven cursor update / progress tick
  // (as it always needed to, to show a live readout) WITHOUT dragging every other useStore() consumer
  // — most importantly ViewerModule.jsx — along for that same ride.
  const liveCursor = useCursorValue();
  // TASKS.csv #3235 — off the world views (Layout, Geochem…) the shared cursor is stale or a page position: E / N / Z read "—" there
  // TASKS.csv #5354 — a position read before the CRS changed is in the old coordinates: "—" (and no lat / lon) from the same draw as the new EPSG, until the mouse moves
  const [before, setBefore] = useState({ epsg: project.epsg, at: null });
  if (before.epsg !== project.epsg) setBefore({ epsg: project.epsg, at: liveCursor });
  const cursor = worldCursor && liveCursor !== before.at ? liveCursor : { x: null, y: null, z: null };
  const taskProgress = useTaskProgressValue();
  // #5465 — what a change of language would lose besides unfinished forms: the long tasks, and what the status line still shows as running (a grade
  // shell meshes, a sensitivity set solves, after their first result landed)
  const remountTasks = { running: () => [...runningJobs(), ...(taskProgress && !(taskProgress.pct >= 100) ? [taskProgress.label] : [])], drop: () => { dropJobs(); taskProgress?.onCancel?.(); } };
  const fmt = (v) => (v == null ? "—" : fmtNum(v, { maximumFractionDigits: 1 }));
  const pyColor = pyStatus === "connected" ? "#e2a63c" : pyStatus === "checking" || pyStatus === "standby" ? "#55606e" : "#94a1b0";
  // #391 — interpolation no longer uses Python (#406); the README the old text pointed at isn't installed
  const pyLabel = (pyStatus === "connected" ? tr("Python engine: running") : pyStatus === "checking" ? tr("Python engine: checking…") : pyStatus === "standby" ? tr("Python engine: idle — starts when implicit modelling or a geophysics inversion needs it") : tr("Python engine: not available"))
    + tr(" — click for what it does and what to do if it won't start");
  const pyShort = `${tr("Py:")} ${pyStatus === "connected" ? tr("on") : pyStatus === "checking" ? "…" : pyStatus === "standby" ? tr("idle") : tr("off")}`; // #5444: the name starts with the words shown
  const pct = taskProgress ? Math.max(0, Math.min(100, Math.round(taskProgress.pct ?? 0))) : 0;
  return (
    <div className="ge-status">
      <span className="ge-status-name" title={project.name || undefined}>{!project.name || project.name === "Untitled project" ? tr("Untitled project") : project.name}</span>{/* #1448; the class: #3661 */}
      {(autosaveHeld || autosaveError != null) && <span role="status" data-autosave-failed="" title={autosaveHeld?.unread ?? autosaveError} style={{ color: "var(--color-warn-text)" }}>{autosaveHeld ? tr("Autosave paused") : tr("Autosave failed")}</span>}{/* #4646, #5663 */}
      {autosavedAt && <span title={tr("Save the project to keep it: the work was copied for recovery at {time}, offered back after a crash.", { time: new Date(autosavedAt).toLocaleTimeString() })} style={{ color: "var(--color-text-muted)" }}>{tr("Autosaved {time}", { time: new Date(autosavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) })}</span> /* TASKS.csv #3619 */}
      {project.dataCredit && <span className="ge-credit" title={project.dataCredit}>{project.dataCredit}</span> /* TASKS.csv #3527 — the data owner's credit stays on the open project (saved with it), not only in the notice that opens the sample */}
      {/* TASKS.csv #5442 — the readouts share one box, so a narrow window clips them and not the text size and language lists at the end */}
      <span className="ge-status-readout">
      <span>{tr("Holes:")} <span className="val">{holeCount(collars)}</span></span>
      <span>E <span className="val">{fmt(cursor.x)}</span></span>
      <span>N <span className="val">{fmt(cursor.y)}</span></span>
      <span>Z <span className="val">{fmt(cursor.z)}</span></span>
      {cursor.onHole && <span data-cursor-hole="">{tr("on {hole}", { hole: cursor.onHole })}</span>}{/* #4173 — a Z read on a hole's drawing, not the ground */}
      {(() => { const off = rlOffsetOf(project), rl = gridRlOf(cursor.z, off); return rl == null ? null : <span title={tr("Grid RL: the elevation plus the project's RL datum ({off} m, set under Project coordinate system)", { off: fmtNum(off) })}>RL <span className="val">{fmt(rl)}</span></span>; })()}{/* TASKS.csv #2809 */}
      {/* TASKS.csv #2808 (split from #2526) — latitude / longitude (WGS 84) beside E / N when the project has a real CRS (not a local or unset one) */}
      {(() => { const ll = worldCursor /* TASKS.csv #3229 — not on Layout, whose cursor is a page position */ && cursor.x != null && cursor.y != null && project.crsSet !== false && project.epsg && isMetricProjectedEpsg(project.epsg) && getProj4DefSync(project.epsg) ? (reprojectModule()?.reprojectXY(cursor.x, cursor.y, project.epsg, 4326) ?? null) : null;
        return ll && Number.isFinite(ll.x) && Number.isFinite(ll.y) ? <span title={tr("Latitude, longitude (WGS 84) of the cursor")}><span className="val">{fmtNum(ll.y, LAT_LON_FMT)}{fmtNum(0.5).includes(",") ? "; " : ", "}{fmtNum(ll.x, LAT_LON_FMT)}</span></span> : null; })()}{/* TASKS.csv #3875 (#3724 g) - the interface language's decimal mark, as E / N beside them print it (a French view read 'E 441 873,1' and '49.12345'); ; between two decimal-comma numbers */}
      </span>{/* ge-status-readout */}
      {/* TASKS.csv #249 (colorblind-safety review) — state was previously color-only-at-a-glance (the
          dot's hue), with the actual word only in a hover title; now a short suffix is always visible
          so the state doesn't depend on distinguishing the dot's color, matching the pattern the
          updater status block below already uses. */}
      {/* TASKS.csv #295 — the app's only in-window Help entry point. The keyboard-shortcuts/about
          modal (#33) is well-built but until now lived exclusively in Electron's native top menu
          bar, which this audience (first-time, non-technical geologists, often on older hardware)
          is the least likely to go looking in — a full accessibility-tree scan of the rendered UI
          found zero buttons or links mentioning help/shortcuts/guide/about anywhere. This opens the
          exact same modal the Help menu opens, from a spot that's visible on every screen. */}
      <button data-btn-own=""
        onClick={() => onHelp?.()}
        title={tr("Help (F1) — the help pages, keyboard shortcuts and about GeoStrix")}
        aria-label={tr("Help (F1) — the help pages, keyboard shortcuts and about GeoStrix")}
        // TASKS.csv #386 — a 24 px target (WCAG 2.5.8) around the same 16 px circle: the bare circle sat
        // within 12 px of the sidebar's last row and failed the target-spacing rule.
        style={{ background: "none", border: "none", color: "inherit", width: 24, height: 24, padding: 0, margin: "-4px 0", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit", cursor: "pointer", flexShrink: 0 }}
      >
        <span aria-hidden="true" style={{ border: "1px solid var(--color-border-light)", borderRadius: "50%", width: 16, height: 16, lineHeight: "14px", textAlign: "center", fontSize: "var(--font-size-sm)" }}>?</span>
      </button>
      {/* TASKS.csv #391 — a button now: opens Help › Python features (was a hover-only README pointer) */}
      {ai?.enabled && (() => { const names = (ai.clients || []).map((c) => c.name).join(", "), label = ai.changes ? (names ? tr("AI app: {names}, can make changes", { names }) : tr("AI app access: on, can make changes")) : names ? tr("AI app: {names}", { names }) : tr("AI app access: on"); return ( // #3932 — says so while changes are allowed
        <button data-btn-own="" type="button" onClick={() => onAiAccess?.()} title={ai.changes ? tr("An AI app can read this project and make changes in it. Click to see what it asked for, or to stop it.") : tr("An AI app can read this project (read-only). Click to see what it asked for, or to stop it.")} aria-label={label}
          style={{ background: "none", border: "none", color: "var(--color-warn-text)", padding: 0, font: "inherit", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--color-warn-text)", display: "inline-block" }} />{label}
        </button>); })()}
      <button data-btn-own="" type="button" onClick={() => onPython?.()} title={pyLabel} aria-label={`${pyShort}. ${pyLabel}`}
        style={{ background: "none", border: "none", color: "inherit", padding: 0, font: "inherit", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
        <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: pyColor, display: "inline-block" }} />{pyShort}
      </button>
      {taskProgress && (
        <span title={taskProgress.label} style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-success-fg)" }}>
          {/* TASKS.csv #321 — `indeterminate` stages (loading, building sensitivities) have no real fraction
              to show, so they get a moving stripe and no number rather than an invented percentage. */}
          <span role="progressbar" aria-label={taskProgress.label} aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={taskProgress.indeterminate ? undefined : pct} aria-valuetext={taskProgress.indeterminate ? tr("in progress") : `${pct}%`} /* tr: #1117 */
            style={{ width: 80, height: 5, borderRadius: 3, background: "var(--color-bg-subtle)", overflow: "hidden", display: "inline-block", position: "relative" }}>
            {taskProgress.indeterminate
              ? <span className="ge-progress-indeterminate" style={{ position: "absolute", top: 0, bottom: 0, width: "35%", background: "var(--color-accent)" }} />
              : <span style={{ display: "block", height: "100%", width: `${pct}%`, background: "var(--color-accent)", transition: "width 0.3s" }} />}
          </span>
          <span style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{taskProgress.label}</span>
          {!taskProgress.indeterminate && <span className="val">{pct}%</span>}
          {taskProgress.indeterminate && taskProgress.elapsedS != null && <span className="val">{tr("{t} elapsed", { t: `${Math.floor(taskProgress.elapsedS / 60)}:${String(taskProgress.elapsedS % 60).padStart(2, "0")}` })}</span>}{/* #2383 */}
          {/* TASKS.csv #231 — a real GemPy run can take 80s+ with no way to back out short of force-
              quitting the app; onCancel is only set by callers that actually support cancellation
              (currently the implicit-modelling tools), so this button only appears where it works. */}
          {/* TASKS.csv #1117 (review #1016) — a worded button with a 24 px target (#386's minimum), not a 12 px icon */}
          {taskProgress.onCancel && (
            <button className="gs-btn gs-btn--danger gs-btn--sm" onClick={taskProgress.onCancel} title={tr("Cancel this task")} aria-label={tr("Cancel this task")}>
              <X size={12} aria-hidden="true" />{tr("Cancel")}
            </button>
          )}
        </span>
      )}
      {/* TASKS.csv #37 — only rendered for states worth a user action or worth knowing about;
          "checking"/"not-available"/"idle" stay silent, matching taskProgress's own pattern above of
          not cluttering the status bar with routine background activity. */}
      {updater.event === "checking" && updater.manual && (
        <span style={{ color: "var(--color-text-muted)" }}>{tr("Checking for updates…")}</span>
      )}
      {updater.event === "not-available" && updater.manual && (
        <span style={{ color: "var(--color-success-fg)" }}>{tr("You're up to date (v{v})", { v: updater.currentVersion })}</span>
      )}
      {updater.event === "available" && (
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-success-fg)" }}>{tr("Update available (v{v})", { v: updater.version })}
          {updater.portable ? ( /* TASKS.csv #473 — a zip copy cannot update itself; #4099: the zip is no longer published, so it is pointed at the installer */
            <a href={installerUrl(updater.version)} target="_blank" rel="noreferrer" title={tr("The portable zip is no longer published: download the installer and run it")} style={{ color: "var(--color-success-fg)", border: "1px solid var(--color-success-border-soft)", borderRadius: 4, padding: "1px 7px", fontSize: "var(--font-size-sm)", textDecoration: "none" }}>{tr("Get the installer")}</a>
          ) : (
          <button className="gs-btn gs-btn--sm" onClick={() => downloadUpdate()}>{tr("Download")}</button>
          )}
        </span>
      )}
      {updater.event === "downloading" && (
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-success-fg)" }}>{tr("Downloading update…")}<span style={{ width: 60, height: 5, borderRadius: 3, background: "var(--color-bg-subtle)", overflow: "hidden", display: "inline-block" }}>
            <span style={{ display: "block", height: "100%", width: `${updater.percent || 0}%`, background: "var(--color-accent)", transition: "width 0.3s" }} />
          </span>
          <span className="val">{updater.percent || 0}%</span>
        </span>
      )}
      {updater.event === "downloaded" && (
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-success-fg)" }}>{tr("Update v{v} ready", { v: updater.version })}<button className="gs-btn gs-btn--sm" onClick={() => installUpdate()}>{tr("Restart & install")}</button>
        </span>
      )}
      {updater.event === "error" && (
        // TASKS.csv #459 — say WHY when the reason is known. ERR_NETWORK_ACCESS_DENIED / EACCES is the
        // operating system refusing the connection: a firewall or antivirus rule on GeoStrix (seen with
        // Bitdefender's firewall), not GitHub and not the app. The raw message stays in the tooltip.
        (() => {
          const m = String(updater.message || "");
          const blocked = /ERR_NETWORK_ACCESS_DENIED|EACCES/i.test(m);
          const offline = /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ENOTFOUND|ETIMEDOUT|ERR_CONNECTION_TIMED_OUT/i.test(m);
          const text = blocked ? "Update blocked by firewall/antivirus" : offline ? "Update check: offline" : "Update check failed";
          const tip = blocked
            ? `Windows refused GeoStrix's connection (${m}). A firewall or antivirus is blocking GeoStrix: allow it in your security software's firewall (e.g. Bitdefender > Protection > Firewall > Rules), or download the new version from GitHub Releases.`
            : offline ? `No internet connection (${m}). GeoStrix works offline; it will check again next time.` : m;
          return <span title={tip} style={{ color: offline ? "var(--color-text-muted)" : "var(--color-danger-fg)" }}>{text}</span>;
        })()
      )}
      <span className="spacer" />
      {/* TASKS.csv #485 — the old inline box relabelled the project without moving any data; the CRS is now set
          (and data optionally reprojected) in the Cartography tab. */}
      {/* TASKS.csv #615 — until the user chooses it, the CRS is a placeholder and says so */}
      {project.crsSet === false && project.localGrid /* TASKS.csv #2180 — a local mine grid, said as such */
        ? <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onEpsg} className="ge-status-crs" title={tr("Local mine-grid coordinates, no coordinate system: terrain and imagery downloads, basemaps and exports with a CRS are not available. Click to choose a CRS.")} style={{ cursor: "pointer" }}>{tr("Local grid")}{project.localGrid.name ? <>{": "}<span className="val" title={project.localGrid.name}>{project.localGrid.name}</span></> : null}{project.localGrid.tie?.epsg ? <>{" "}{tr("(tied to EPSG:{epsg})", { epsg: project.localGrid.tie.epsg })}</> : null}</span>
        : project.crsSet === false
        ? <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onEpsg} title={tr("The project's coordinate system hasn't been chosen — click to set it (needed for terrain, imagery and any file with its own CRS)")} style={{ cursor: "pointer", color: "var(--color-warn-text-strong)" }}>{tr("CRS:")}{" "}<span className="val">{tr("not set")}</span></span>
        : <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onEpsg} title={tr("{crs} — click to change the project CRS (reprojection tools: Maps tab)", { crs: crsName(project.epsg) || tr("Unrecognized CRS") })} style={{ cursor: "pointer" }}>{tr("EPSG:")}{" "}<span className="val">{project.epsg}</span></span>}
      {/* TASKS.csv #135 — desurvey method. Sits next to EPSG because it's the same kind of thing: a
          project-wide interpretation setting that silently changes every computed coordinate, so it
          belongs somewhere always-visible rather than buried in one module's sidebar. Rendered as a
          plain always-on <select aria-label={tr("Desurvey method")}> (not the click-to-edit pattern EPSG uses) precisely because a hidden
          control for something this consequential is worse than a slightly busier status bar. */}
      <span title={tr(DESURVEY_METHODS.find((m) => m.id === desurveyMethod)?.hint || "")} className="ge-desurvey"><span>{tr("Desurvey:")}</span><select aria-label={tr("Desurvey method")}
          value={desurveyMethod}
          onChange={(e) => setDesurveyMethod(e.target.value)}
          style={{ background: "var(--color-bg)", border: "1px solid var(--color-selected-border)", borderRadius: 4, color: "var(--color-text)", fontSize: "var(--font-size-sm)", padding: "1px 3px", cursor: "pointer" }}
        >
          {DESURVEY_METHODS.map((m) => <option key={m.id} value={m.id} title={tr(m.hint)}>{tr(m.label)}</option>)}
        </select>
      </span>
      {/* TASKS.csv #786 — interface language (a per-computer preference). In the status bar, not the ribbon row: the
          ribbon needs every pixel at 1,024 px, and the language names are written in their own language. */}
      {/* TASKS.csv #3900 — the text size, beside the language and like it a setting on this computer: Normal (the sizes of before), Large (the
          default, +2 px) or Larger (+4 px). Figures, the Layout sheet and exports keep their sizes. */}
      <label className="ge-textsize" title={tr("Text size — remembered on this computer. Figures, the Layout page and exports keep their sizes.")}>
        <span aria-hidden="true">Aa</span>
        <select className="ge-lang" value={textSizeNow} onChange={(e) => setTextSizeNow(e.target.value)} aria-label={tr("Text size")}>
          {TEXT_SIZES.map((s) => <option key={s.id} value={s.id}>{tr(s.label)}</option>)}
        </select>
      </label>
      <select className="ge-lang" value={currentLanguage()} onChange={async (e) => { const code = e.target.value; if (await mayRemount(remountTasks)) setLanguage(code); /* #5465 */ }} aria-label={tr("Language")} title={tr("Language — remembered on this computer")}>
        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </div>
  );
}

const recoveryBtn = { display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 5, background: "transparent", border: "1px solid #4a3d1e", color: "#d8c080", fontSize: "var(--font-size-base)", cursor: "pointer", flexShrink: 0 };
