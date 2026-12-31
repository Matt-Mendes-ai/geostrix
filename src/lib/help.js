// TASKS.csv #1966 — offline help. This file is small and loads at startup: which tool pane opens which help page (so the "?" in a
// pane header only shows where a page exists) and the event that opens the Help panel. The pages themselves (src/help/) load with
// the Help panel, on first use. Nothing here or there touches the network.

// The English pane title (as passed to TaskPaneHeader / paneHeader) -> help page id. test/help1966 checks that every pane title in
// the source has an entry here and that every id has a page.
import { MINE_DESIGN_ENABLED } from "./features.js"; // TASKS.csv #3897

export const PANE_HELP = {
  // Geophysics
  "Mag / gravity inversion (SimPEG)": "mag-grav-inversion",
  "DC resistivity / IP line (2D, SimPEG)": "dcip",
  "Block models": "block-models",
  "Newer holes": "newer-holes", // TASKS.csv #6117
  "Point survey (CSV / XYZ)": "point-survey",
  "Terrain (SRTM / DEM)": "terrain",
  "3D view cell budget": "cell-budget",
  "Downhole logs": "downhole-logs", // TASKS.csv #1425
  "MT / AMT soundings (.edi)": "mt-soundings", // TASKS.csv #1989
  "FDEM 1D (DUALEM, GEM-2)": "fdem-1d", // TASKS.csv #1986
  "Open Mining Format (.omf)": "omf",
  "Magnetic survey (CSV / XYZ)": "magnetics", // TASKS.csv #3400 — the Surveys method buttons
  "Gravity survey (CSV / XYZ)": "gravity",
  "Radiometric survey (CSV / XYZ)": "radiometrics",
  "Electromagnetic surveys (EM)": "em-surveys",
  "TEM line data (multi-channel)": "tem-lines", // TASKS.csv #1986 step 1
  "Borehole EM (downhole)": "borehole-em", // TASKS.csv #4064
  // Maps
  "Boundaries": "boundaries",
  "Mineral claims / tenure": "claims",
  "Web layers (WMS / WFS)": "web-layers",
  "Reproject a layer": "coordinates", // TASKS.csv #4491 — the three coordinate panes open one page, titled by the last key
  "Reproject a file": "coordinates",
  "Project CRS": "coordinates",
  "Coordinates (Project CRS, A layer, A file)": "coordinates",
  "GeoTIFF / GXF": "geotiff-gxf", "Spectral index": "spectral-index", /* #5473 */
  // Mine Design
  "Pit shell": "pit-shell",
  "Pit design": "pit-design",
  "Nested pits": "nested-pits",
  "Stope outlines": "stope-outlines",
  "Drifts and ramps": "drifts-ramps",
  "Dump / stockpile": "dump-stockpile",
  "Design strings": "design-strings",
  // 3D Modelling
  "Side panel": "side-panel", // TASKS.csv #5689
  "Model settings": "model-settings",
  "Guided modelling": "guided-model", // TASKS.csv #4036 - the guide behind the Model button (a card, not a pane; the Help button on its step view opens it)
  "Cover and weathering": "cover-weathering", // TASKS.csv #4611 - the Model menu's guided tool; its Help button opens the page
  "Contact picks": "contact-picks",
  "Domains": "domains", // TASKS.csv #4611 - the fault blocks list, in the side panel's Model tab
  "Lithology groups": "lithology-groups",
  "Modelling codes": "modelling-codes",
  "Implicit surface": "implicit-surface",
  "Stratigraphic stack": "stratigraphic-stack",
  "Explicit surface": "explicit-surface",
  "Structural modelling": "structural-modelling",
  "Faults": "faults", // TASKS.csv #4006 — every fault tool in one pane
  "Stereonet": "stereonet", // TASKS.csv #4506 — a page of its own (manual review)
  "Vein / dyke modelling": "vein-dyke",
  "Alteration modelling": "alteration-modelling",
  "Grade shell": "grade-shell",
  "Grade estimation": "grade-estimation",
  "Estimation exercise": "grade-exercise", // TASKS.csv #5215 B4 — behind Guide me (a card)
  "Variogram": "variogram", // TASKS.csv #4506
  "Grade × thickness": "grade-thickness", // TASKS.csv #3121 — opened from the Grade estimation pane; F1 and the Help search find it
  "geoML models": "geoml",
  "Section correlation": "section-correlation",
  "Model from map": "model-from-map",
  // 3D View and sections
  "3D slice": "slice-3d",
  "Section by coordinates": "section-by-coordinates",
  "Fence series (parallel sections)": "slice-series", // TASKS.csv #4449 — the button's own name (the pane was headed "Slice series (fence sections)")
  "Section window": "section-window",
  "Sections: draw one and read it": "section-window", // TASKS.csv #4346 — last, so it is the page's title; "Section window" stays the old name // TASKS.csv #4003 — the settings every section window offers
  "Interpretation lines": "interpretation-lines",
  "Unit polygons": "unit-polygons", // TASKS.csv #1439
  // Surface Geology
  "Geology map": "geology-map",
  "Outcrop structures": "outcrop-structures",
  // Targeting
  "Evidence overlay": "evidence-overlay",
  "Undrilled zones": "undrilled-zones",
  "Probable grade": "planned-drillholes", // TASKS.csv #5779: a page inside Planned holes; before it, as the page's title is the last one here
  "Planned drillholes": "planned-drillholes",
  "Drill program": "drill-program", // TASKS.csv #3962 (P2) — the suggested program, in Planned drillholes
  "Block model range": "voxel-ranges", // TASKS.csv #5955: no panel of its own any more; the range is on each block model's card
  // Getting started and the data pages (TASKS.csv #3528) — the dialogs' own titles; their "?" opens them
  "First project": "first-project",
  "Your own files": "your-own-files", // TASKS.csv #4336
  "Import drillhole data": "import-drillholes",
  "Import assays": "import-assays",
  "Import density (Specific gravity)": "import-density",
  "Data QC": "data-qc", // TASKS.csv #4441 — the button's own name (the dialog was headed Drillhole data QA/QC)
  "Move around the 3D view": "view-basics", // TASKS.csv #4342 — was "3D view basics"; the page is four now:
  "Colour and filter the holes": "colour-filter-holes", "Identify and Measure": "identify-measure", "Strip log": "strip-log",
  // TASKS.csv #3556 / #3578 — the everyday 3D view and the Geochem report tools
  "Downhole compositing": "downhole-compositing",
  "Best-intercept report": "best-intercepts", "Best intercepts": "best-intercepts", // TASKS.csv #3687 — the dialog and its page are both Best intercepts
  "Grade statistics": "grade-statistics",
  "QAQC": "qaqc",
  "Level surveys": "level-surveys", // TASKS.csv #4088
  "Import surface samples": "import-surface-samples", // TASKS.csv #4466
  "Calculated element": "calc-element", // TASKS.csv #4348
  "Grid an element": "grid-element",
  "Survey planner": "survey-planner", // TASKS.csv #4042 — Plan survey (soil grid, stream sites from the DEM)
  // TASKS.csv #3597 / #3603 / #3622 — the dialogs' own titles; their "?" opens them
  "Grade-tonnage": "grade-tonnage",
  "Block calculator": "block-calculator",
  "Unsampled metres inside a sampled hole": "unsampled-metres",
  "Layout": "layout",
  "Title block and placeholders": "layout-title-block", // TASKS.csv #4498 — the app's word
  "Plan view of the drillholes": "maps-plan-view",
  "Export": "export-formats", // TASKS.csv #4337 — the page title is "Export" now
  "Save and undo": "save-recovery", // TASKS.csv #4436
};

// The order the contents list shows the areas in
export const HELP_AREAS = ["Getting started", "Geophysics", "Maps", "Mine Design", "3D Modelling", "StrixViewer", "Geochem", "Layout", "Geological Mapping", "Targeting"]
  .filter((a) => a !== "Mine Design" || MINE_DESIGN_ENABLED); // TASKS.csv #3897 — Mine Design switched off

export const helpIdForPane = (title) => PANE_HELP[title] || null;

const EVENT = "geostrix:help";
// open the Help panel at a page (or at the contents with no id); query: what is already typed in its search (#5654)
export function openHelp(id = null, query = "") {
  try { window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, query } })); } catch (_) { /* no window (tests) */ }
}
// TASKS.csv #3534 — the shortcuts / About dialog, opened from inside the Help panel (the status bar's "?" opens Help itself now)
const SHORTCUTS_EVENT = "geostrix:shortcuts";
export function openShortcuts(tab = "shortcuts") {
  try { window.dispatchEvent(new CustomEvent(SHORTCUTS_EVENT, { detail: { tab } })); } catch (_) { /* no window (tests) */ }
}
export function onShortcutsOpen(cb) {
  const h = (e) => cb(e.detail?.tab || "shortcuts");
  window.addEventListener(SHORTCUTS_EVENT, h);
  return () => window.removeEventListener(SHORTCUTS_EVENT, h);
}
// the dialog Help was opened from, which it closes with (#3759). The Find popup is role="dialog" too but goes as Help opens, so it is not one
export function helpOwner(el) {
  const d = el?.closest?.('[role="dialog"]');
  return d && !d.hasAttribute("data-find") ? d : null;
}
export function onHelpOpen(cb) {
  const h = (e) => cb(e.detail?.id ?? null, e.detail?.query || "");
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
