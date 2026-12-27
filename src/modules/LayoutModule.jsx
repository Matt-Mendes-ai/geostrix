import { rampWhileSingle } from "../lib/gradeRamp.js"; // TASKS.csv #5706
import React, { useState, useRef, useEffect, useMemo } from "react";
import { customLegendGroups } from "../lib/customColour.js"; // TASKS.csv #2472
import { customBarLegendGroups } from "../lib/customBars.js"; // TASKS.csv #4298
import RibbonMenu from "../components/RibbonMenu.jsx"; // TASKS.csv #3928
import { Ribbon, RibbonGroup, RibbonButton } from "../components/Ribbon.jsx"; // TASKS.csv #458
import { confirmDestructive } from "../lib/confirmDestructive.js"; // TASKS.csv #386
import { MapPinned, Sheet, Rows3, Scissors, Plus, X, Maximize2, Image as ImageIcon, Compass, Ruler, FileDown, MonitorPlay, RefreshCw, Grid3x3, Trash2, Square, ArrowUpRight, Pencil, MessageSquare, Save, FolderOpen, LogIn, Bold, Italic, AlignLeft, AlignCenter, AlignRight, Camera, LayoutGrid, Lock, Download, Upload, HardDrive } from "../components/icons.js";
import { projectTitleOf } from "../lib/projectTitle.js"; // TASKS.csv #3611 / #3612
import { newTitleBlock, STOCK_TEMPLATES, stockTemplateElements, templateFile, parseTemplateFile, templateElements, furnitureOfOnePictureReset /* #3709 */, sharedTitleRows /* #3714 */, titleBlockHeight /* #3868 */, refitStockTemplate, documentTitle /* #3612 */, titleBlockSpot } from "../lib/layoutTitleBlock.js"; // refitStockTemplate: #2312; // TASKS.csv #1868; templateElements: #1487
import ComputerTemplates from "../components/ComputerTemplates.jsx"; // TASKS.csv #1487
import { keepTemplateOnComputer } from "../lib/computerTemplates.js"; // TASKS.csv #1487
import { hasComputerTemplates } from "../lib/desktop.js"; // TASKS.csv #1487
import GenerateAtlasModal from "../components/GenerateAtlasModal.jsx";
import { HOLE_TOKENS, SECTION_TOKENS } from "../lib/atlas.js"; // TASKS.csv #1777 — listed with the page's placeholders
import { scaleBarLabel, scaleBarMidLabel } from "../lib/scaleBarLabel.js"; import { mapUnit } from "../lib/metreUnits.js"; // TASKS.csv #2140, #5366
import { offSheetPages, rectSidesPast, rectsWhollyOff, whollyOffSheet, elementCaption, elementKind } from "../lib/layoutEdges.js"; // elementKind: #3028
import { creditsElement /* #3856 */, pagesWithoutCredit, pagesWithHiddenCredit, starterLayout, refitStarterOf } from "../lib/layoutCredits.js"; // TASKS.csv #3591; pagesWithHiddenCredit: #3707
import { DEFAULT_LAYOUT_ELEMENTS } from "../lib/projectFields.js"; // TASKS.csv #3028 (5)
import { groupOrdersFromItems, applyCodeOrder, projectCodeOrders, clearCodeOrders, pagesHoldingOrder, orderedGroupsOf } from "../lib/legendCodeOrder.js"; // TASKS.csv #3130 — a code order set once; clear*: #3199 // TASKS.csv #2482 / #2309; named elements: #2700
import { fillPlaceholders, northName, pageConvergence, formatConvergence } from "../lib/layoutText.js";
import { samplesTableRows, holesWithoutCollars } from "../lib/samplesTable.js"; // TASKS.csv #1869 // TASKS.csv #2139; north / convergence: #2712
import { mergeCaseTwins } from "../lib/legendCaseTwins.js"; // TASKS.csv #2609
import { collarGridName } from "../lib/gridName.js"; // TASKS.csv #2306
import PatternSwatch from "../components/PatternSwatch.jsx"; // TASKS.csv #1995
import SectionFigure from "../components/SectionFigure.jsx"; // TASKS.csv #5705
import { sheetDate } from "../lib/sheetFrame.js"; // #5705
import { savePDF, saveFile, exportPDFData, canvasPngBytes, sendSectionResnap, showSection } from "../lib/desktop.js"; // saveFile / exportPDFData: TASKS.csv #909 Export PNG; canvasPngBytes: #1040; sendSectionResnap: #1485
import { pdfOptions } from "../lib/pageFormats.js"; // TASKS.csv #511
import { useStore, useSetTaskProgress } from "../lib/store.jsx"; // useSetTaskProgress: #1644
import PromptModal from "../components/PromptModal.jsx";
import { minMax, LAYER_META } from "../lib/layers.js";
import { colourByOnly, categoryLegendGroups, assayLegendGroups, voxelLegendGroups, rasterLegendGroups, legendGroupsToItems, LEGEND_CATEGORY_KEYS, mapLayerLegendGroups, boundaryLegendGroups, swatchShape, capLegendGroups, outcropLegendGroup } from "../lib/legendGroups.js"; // TASKS.csv #725; #948; #1633; outcropLegendGroup: #1437
import { niceScaleNumber } from "../lib/figureScale.js"; // TASKS.csv #311 — shared with the 3D viewport's scale bar
import { planKeyItems } from "../lib/planKeyLegend.js"; // TASKS.csv #3419
import { planSectionSource } from "../lib/planSections.js"; // #5705
import { planLayerLegend, planWorldRect, visibleMapLayers, visibleBoundaries } from "../lib/planLayers.js"; // TASKS.csv #5247 — the Plan map sheet draws the visible map layers and boundaries
import { PLAIN_PLAN_KEY, planSheet, sheetSources, sectionSheet, sectionFactsText, redrawnFigure /* #5705 */, logSheet, interceptsSheet, fillFrame, northInBand, refitSheet } from "../lib/layoutSheets.js"; // TASKS.csv #3912 — one-click sheets
import { useModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #3932 — an AI app's make_sheet
import { landedSection } from "../lib/sectionGuide.js"; // TASKS.csv #5212
import { useUiMode } from "../lib/uiMode.js"; // TASKS.csv #3912 — the Add menu's All-tools items
import { tableTextFit, collarTableCells, splitHalvesFit, measureTableText, collarWholeFit, isTailRow } from "../lib/collarTable.js"; // collarWholeFit / isTailRow: #4302 // TASKS.csv #3374; collarTableCells / splitHalvesFit: #3411; measureTableText: #4283
import { rampTickLabels, endLabelsFit } from "../lib/legendScale.js"; // TASKS.csv #4280 — a colour bar's tick labels that fit
import { collarTableSlice, continuationTables, collarsWithSurveyAttitude, continuationPageIndex, collarTableFieldChoices, defaultCollarTableFields, splitTableRows, suspectIdsOf, elevationCell, elevationNotes } from "../lib/collarTable.js"; // elevation*: #3023 // splitTableRows: #2770; // field columns: #2717; // continuationPageIndex: #2718 // TASKS.csv #1638; collarsWithSurveyAttitude: #2133
import { fitDrillPlan, filterSuggestion, allHolesSteep, turnedFrameFit, labelBackdrop, plannedAsCollars, holesToFit, showsPlanned, planTraces, colourByKind /* #3858 */ } from "../lib/drillPlan.js"; // planTraces: #3367; // planned: #2259; // labelBackdrop: #2738; // TASKS.csv #1639; allHolesSteep: #2473; turnedFrameFit: #2305
import { useHoleVisibility, holeVisibilityNow, hiddenIn, checkedOnly } from "../lib/holeVisibilityShare.js"; // TASKS.csv #3605
import DrillPlanColourControls from "../components/DrillPlanColourControls.jsx"; // TASKS.csv #2473
import DrillPlanElement, { drillPlanDrawing, planNotesFor, planResultsChoice, planSheetItems /* #5705 */ } from "../components/DrillPlanElement.jsx"; // TASKS.csv #1639
import { withLiveScaleBars, relinkCopies, tieStarterFurniture, dropIdleStarterMapFurniture /* #3863 */, northRotationOf, insertScaleBar, scaleBarTargets, bindScaleBar } from "../lib/layoutLinks.js"; // TASKS.csv #909 / #920 / #924 / #1632
import { legibleGridStep, keepLabelsApart, printedScale, scaleFromPrinted } from "../lib/layoutGeometry.js"; // TASKS.csv #1488
import { frameResized, coverScale, resizeRecaptureOpts /* #3965 */, worldToVp, capturedSize, metresPerPagePx, groundFrameSize, obliqueCapture, viewportScaleText, pageScaleText, utmGridReady, niceGridStep, clipLineToFrame /* #4763 */, gridLabel, gridValues /* #4764 */, overviewPolygon, holesInFrame, snapToGuides, sectionScaleDenom, sectionWidthForScale, sectionScaleText, sectionTextPt, sectionTextRequest, sectionTextFactor, isDepthImage, depthScaleDenom, depthHeightForScale } from "../lib/layoutGeometry.js"; // TASKS.csv #961 / #946; sectionTextPt: #1485; section scale: #944
import SidebarResizeHandle from "../components/SidebarResizeHandle.jsx";
import { useSidebarWidth } from "../lib/useSidebarWidth.js";
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements

// A simple drag-and-drop page-layout canvas. Elements are absolutely positioned on an A4-landscape
// page; "Export PDF" prints the page via the Electron main process (or the browser print dialog).

import { viewportHoleVisibility, fitHoleSet } from "../lib/viewportHoles.js"; // TASKS.csv #3371
import { cropStripLogSlices, patternsAsVectors } from "../lib/svgCrop.js"; // TASKS.csv #3867; patternsAsVectors: #3875
import { splitStripLog, stripLogSliceElements, wholeStripLog, pageWidthDenom, sliceLabelPt, CAPTION_CLEAR_PX /* #3856 */, redrawAdvice /* #3861 */ } from "../lib/stripLogPages.js"; // TASKS.csv #3372
import { PAGE_FORMATS, pageFormatOf, pagePx, pageMm, pageCssName, addPagesOnPaper, snapshotPagePaper } from "../lib/pageFormats.js"; // TASKS.csv #398; mm / named pages: #908; on their paper: #3370
import { azimuthToGridOffset, setIgrfModule } from "../lib/azimuthRef.js"; // TASKS.csv #399 — GN/TN/MN diagram
import { localDate, collarDrillDate, schematicAngles, rayTip, yearLater, keepOnSheet, DIAGRAM_W, DIAGRAM_H, ORIGIN } from "../lib/northDiagram.js"; // TASKS.csv #1773 / #2137 / #2310 / #2478 / #2613
import * as igrfModule from "../lib/igrf.js"; // #552 — Layout is a lazy chunk: it brings IGRF with it
setIgrfModule(igrfModule);
import { printPt, printPx, colors } from "../lib/theme.js"; // TASKS.csv #585 — page text on the PRINT scale (was #385 screen sizes)
// TASKS.csv #966 — one ink for page text and frames (was #222, #1a1a1a and #1a2028 side by side), and page text sizes in
// points on the #585 print scale: legend items / headings / ramp labels and callouts 8 pt, the legend title and a new
// text box 10 pt, a table 8 pt by default (was 7, the caption step). Title / text boxes store px (as before, so saved
// pages keep their look) and the sidebar edits them in pt.
const INK = colors.text;
const PX_PER_PT = 96 / 72;
import { collarAzimuthLabels } from "../lib/azimuthNorthText.js"; // TASKS.csv #4299
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786 — messages in the interface language
import LayoutStartCard from "../components/LayoutStartCard.jsx"; // TASKS.csv #3939 — the first screen, pictures first
import MoreFold from "../components/MoreFold.jsx"; // TASKS.csv #3939
import AdvancedFold, { changedOf } from "../components/AdvancedFold.jsx"; // TASKS.csv #5286
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5286 (its own file: lazy flows only)
import DataCreditField from "../components/DataCreditField.jsx"; // TASKS.csv #4155
import StepPane, { StepNumbers } from "../components/StepPane.jsx"; // TASKS.csv #4070 part 4 — the viewport's side panel as steps
import { crsName } from "../lib/reproject.js"; // TASKS.csv #947
import { projectCredits } from "../lib/credits.js"; // TASKS.csv #949
import { groupSectionLegend } from "../lib/sectionLegend.js"; // TASKS.csv #1127 / #1128
import { firstLegendGroups, rankLegendGroups, legendGroupCount } from "../lib/legendGroups.js"; // rank / count: #1482 // TASKS.csv #1224
import { numericLayerLegendGroups } from "../lib/legendGroups.js"; // TASKS.csv #1482 — the RQD / recovery / SG / mag susc ramps
import { geophysLegendGroups } from "../lib/legendGroups.js"; // TASKS.csv #2878
import { rastersOfView } from "../lib/shownRasters.js"; // TASKS.csv #4304 — the rasters a viewport drew
import { frameTest, samplesInFrame, mapLayersInFrame } from "../lib/legendFrame.js"; // TASKS.csv #2134
import { LAYOUT_FONTS, LAYOUT_FONT_TYPES, LAYOUT_DEFAULT_FONT, layoutFontStack, pageFont, withPageFont } from "../lib/layoutFonts.js"; // TASKS.csv #2144
import { useDismiss } from "../lib/useDismiss.js"; // TASKS.csv #3969
import { toggleColumnBreak, clearColumnBreaks, hasColumnBreaks, startsColumn, carryColumnBreaks, legendGroupsOf, keepGroups, splitLegendByGroup, joinLegends, moveLegendRow } from "../lib/legendColumns.js"; // TASKS.csv #3959 (split / join: part B)
import { legendFit, legendRowH, legendLabelW, legendBoxSize, legendBoxFit, isLegendBox, rowChunks } from "../lib/legendFit.js"; // rowChunks: #4303; // TASKS.csv #2134; row rules and box: #2869; a sized box: #3395
import { scoreRasterLegendGroups, isScoreRaster } from "../lib/viewer/scoreRasterLegend.js"; // TASKS.csv #2794
import { holeAttitudeAssumed } from "../lib/desurvey.js"; // TASKS.csv #2134 — the notice counts the assumed-vertical holes
import { turnsPortrait /* #5228 */, freeSpot, spotIsFree, growInPlace /* #3865 */, starterBand, spotInBand /* #3857 */, placeCollarTable, elementBox, copyOffset, followResize /* #2483 */ } from "../lib/layoutPlace.js"; // copyOffset: #2715 // elementBox: #1870 // TASKS.csv #1484 — new items into free space; #2135 the collar table
import { roundScale, roundScaleSize, FIT_SCALES, readableTextFactor, refitDrawnAgain /* #5228 */, sectionFitsPage /* #3874 */ } from "../lib/layoutGeometry.js"; // TASKS.csv #1486
import { numericClips, numericLayerColorFn } from "../lib/numericClip.js"; // TASKS.csv #1482
import { categoryColor, categoryLabel } from "../lib/layers.js"; // TASKS.csv #1289
import { legendSyncState, staleBoundLegends, legendMiscoloured } from "../lib/layoutLegendSync.js"; // TASKS.csv #2471, #5778
import { layerWith, rowsRefOf } from "../lib/tableFields.js"; import { rowsWhere } from "../lib/layerColumns.js"; // TASKS.csv #5778
import { roundLongNumbersInSnapshot } from "../lib/svgNumbers.js"; // TASKS.csv #2603
import { openHelp } from "../lib/help.js"; // TASKS.csv #3603
// (The page size used to be a fixed `const A4 = { w: 1123, h: 794 }` here; it is now per page — see
// `A4` inside the component, kept under that name so every existing use follows the chosen format.)
const SCALE_BAR_PX = 180; // default/initial bar length (px) for a freshly-added, never-synced scale bar
const PX_PER_MM = 96 / 25.4; // matches the ~96dpi assumption used throughout Layout (scale bar, viewport scale estimate)
const DEFAULT_PX_PER_METER = SCALE_BAR_PX / 100; // a plain "Add scale bar" starts at 100 m / 180 px, same as before this element gained a real px-per-metre ratio
let keptLanded = null; // TASKS.csv #5229 — the section bar survives the app's remount on a language change
// TASKS.csv #907 — the plot scales exploration figures are drawn at (Matt: "set a scale eg 1:5000, 1:10000")
const SCALE_PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000, 150000, 200000, 250000, 500000, 1000000]; // 1,500 / 15,000 / 150,000 / 200,000: #2484 (Fit's round scales) // 250k-1M: #2132 (a district fit read 'custom') // 7,500: #3858 (a fan that 1:6,000 holds went from 1:5,000 to 1:10,000)

// "Customize the scale bar by changing the number, but without changing the scale — if I change 200
// to 300 the SIZE of the bar has to change." A scale element now carries pxPerMeter: how many on-page
// pixels one real-world metre occupies, fixed at whatever the last sync established (or the default
// above for a freeform bar that's never been synced to a view). The bar's rendered length is always
// `meters * pxPerMeter` (see the "scale" branch of LayoutElement below) — so typing a new distance
// into the "Scale length (m)" field grows/shrinks the bar to match, instead of silently relabeling a
// fixed-width bar with a number that no longer matches its own printed length.
// TASKS.csv #311 — niceScaleNumber used to be defined right here. It moved to src/lib/figureScale.js
// (imported above, unchanged in behaviour) when #311 put a scale bar in the 3D viewport itself: the
// viewport bar and this page's bar now round and derive metres-per-pixel through the SAME module, so
// the two can never quietly disagree about what a metre is.

// TASKS.csv #923 — the seq of the last print request carried out; module scope, so it outlives a remount
import { printPassItems, pagesWithPrintSrcs, decodePrintImages, PAGE_DPI, exportPageSet } from "../lib/layoutPrintPass.js"; // TASKS.csv #2303; exportPageSet: #4769
import MapRedrawControl from "../components/MapRedrawControl.jsx"; // TASKS.csv #3491
import { dipPrinted } from "../lib/dipText.js"; // TASKS.csv #3878
import NumberInput from "../components/NumberInput.jsx"; // TASKS.csv #3926
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { acrossLabel, acrossFilled } from "../lib/metreUnits.js"; // TASKS.csv #5340, #5592
import { figureWarning } from "../lib/metresBlock.js"; // TASKS.csv #5393
// TASKS.csv #3926 — NumberInput hands back a number (null when emptied); the handlers here read e.target.value, so it goes back to them as text
const azimuthHeading = (grid) => (grid ? tr("Azimuth (grid)") : tr("Azimuth")); // TASKS.csv #4299 — the collar table's heading says grid only when a north was recorded
const asEvent = (fn) => (v) => fn({ target: { value: v == null ? "" : String(v) } });
let handledPrintSeq = null;
// TASKS.csv #2303 — an export waiting for its print pass (this module unmounts while the 3D View renders the viewports at 300 dpi)
let pendingPrint = null;
// the export note's tail when some viewport could not be rendered at 300 dpi
const printFailedText = (p) => (p?.printFailed ? " " + tr(p.printFailed === 1 ? "1 viewport could not be rendered at print resolution and was printed from its page image." : "{n} viewports could not be rendered at print resolution and were printed from their page images.", { n: p.printFailed }) : "");
// TASKS.csv #956 — the collar table re-rendered on every mousemove of any drag and re-sorted every collar with
// localeCompare(…, { numeric: true }), which builds a collator per comparison (5,000 collars: ~410 ms a render). One
// shared collator, and the sorted copy is cached per collars array (a new array only when the collars change).
const holeCollator = new Intl.Collator(undefined, { numeric: true });
const sortedCollarsCache = new WeakMap();
function sortedCollars(collars) {
  let cs = sortedCollarsCache.get(collars);
  if (!cs) { cs = [...collars].sort((a, b) => holeCollator.compare(String(a.hole_id), String(b.hole_id))); sortedCollarsCache.set(collars, cs); }
  return cs;
}

// TASKS.csv #1484 — Layout's own copy / paste buffer (elements as JSON), kept for the app session across pages and tabs
let layoutClipboard = null;

// TASKS.csv #2700 — an element kind as the ribbon names it (the export's 'past the edge' confirm)
// TASKS.csv #3028 (5) — a new page's starter (the project's title, a north arrow, a scale bar) placed for its paper: north and scale keep the
// A4-landscape starter's distance from the right and bottom edges (1123 x 794 px: x 1000, y 720)
const starterFor = (format, creditText = "") => { // TASKS.csv #3657 — the credit and the scale bar follow the paper (lib/layoutCredits.js starterLayout), inside a 10 mm margin
  const L = starterLayout(format, creditText);
  return DEFAULT_LAYOUT_ELEMENTS.map((el) => (el.id === "north" ? { ...el, ...L.north } : el.id === "scale" ? { ...el, ...L.scale } : el.id === "credits" ? { ...el, ...L.credits } : el));
};
const ELEMENT_KIND_NAMES = { title: "Title" /* #3374 */, text: "Text", rect: "Rectangle", north: "North arrow", scale: "Scale bar", legend: "Legend", viewport: "Viewport", image: "Image", table: "Collar table", statictable: "Table" /* #3028 (3) */, titleblock: "Title block", drillplan: "Drill plan", logo: "Logo", arrow: "Arrow", callout: "Callout" };

// TASKS.csv #3939 — a page holding only these (a new page's starter elements, lib/projectFields.js) shows the sheets card
const LAYOUT_STARTER_IDS = new Set(["title", "north", "scale", "credits"]);

export default function LayoutModule() {
  const {
    pendingLayoutImages, consumeLayoutImage,
    themes, requestViewportRender, goToModule, requestStripLogRedraw, // requestStripLogRedraw: TASKS.csv #3873 (a)
    layoutSelectRequest, setLayoutSelectRequest,
    // TASKS.csv #68 — page contents now live in the store (layoutElements/setLayoutElements),
    // renamed locally to `elements`/`setElements` so the rest of this file — written against a plain
    // local useState — didn't need to change. Previously this was `useState([...4 starter
    // elements])` right here, which reset to that same starter set every time LayoutModule
    // unmounted (i.e. every trip to another tab, including the Viewer round-trip that "Add
    // viewport"/"Refresh" themselves force) — a real layout could be wiped out just by using its own
    // core feature. Now it survives tab switches and round-trips through project save/load.
    layoutElements: elements, setLayoutElements: setElements, setLayoutElementsQuietly: setElementsQuietly, // #3960 — the app's own refreshes: no undo step
    layoutTemplates, addLayoutTemplate, deleteLayoutTemplate,
    // TASKS.csv #69 — multiple layout pages per project (see store.jsx's own comment on
    // layoutPages/layoutElements for how these two coexist: `elements`/`setElements` above already
    // transparently follow whichever page is active).
    layoutPages, activeLayoutPageId, switchLayoutPage, addLayoutPage, addLayoutPages /* #3854 — it adds the credit itself now */, renameLayoutPage, deleteLayoutPage, setLayoutPageFormat, mapLayoutPagesElements /* #3331 */, sendLayoutElement, // #1484
    // Legend "load lithologies from the bound view" (below) needs the actual litho rows — a theme
    // only records which units were filtered/hidden at capture time, not the vocabulary itself.
    // TASKS.csv #130 — collars/sections needed for the Atlas batch-page-generation feature below.
    layers, collars, sections, bentSections /* #5705 */, project, survey, // survey: #1476
    plannedHoles = [], // TASKS.csv #2259 — on the drill plan
    surfaceSamples, boundaries, // TASKS.csv #907 — what "Fit the holes" fits when there are no holes
    surfaceElements = [], // TASKS.csv #1869 — the samples table's element list
    mapLayers, surfaceSampleLegend, // TASKS.csv #948 — the Surface Geology map's legend groups
    surfaceStructures, // TASKS.csv #1437 — the outcrop sets' legend group
    assays, assayElements, voxelModels, // TASKS.csv #725 — the legend loads assay classes and block-model keys too
    // TASKS.csv #101 — same "must survive the Viewer round-trip unmount" reasoning as elements/
    // layoutSelectRequest above: local state here would silently drop the grid's viewport binding
    // every time Enter/Refresh switches away to the 3D View tab and back.
    gridBoundViewportId, setGridBoundViewportId, gridMeters, setGridMeters,
    layoutPrintRequest, requestLayoutPrint, // TASKS.csv #908
    terrain, rasters, // TASKS.csv #949 — {credits}
    viewerUiState, // TASKS.csv #1092 — legendOverride for the Atlas strip logs
    customLayers = [], // TASKS.csv #2472 — the custom layers' legend groups
    geophysSurveys, geophysPtsStops, geophysPtsColorMode, geophysPtsMin, geophysPtsMax, // TASKS.csv #2878 — the survey points' ramps
    viewportBatchDone, setViewportBatchDone, // TASKS.csv #1644 — an atlas's maps centred on their holes
    requestViewportBatch, printSrcs, setPrintSrcs, // TASKS.csv #2303 — the export's 300 dpi print pass
    viewportPendingRequest, // TASKS.csv #3965 — a resized frame is not captured again while another capture is out
    undoCheckpoint, // TASKS.csv #3184 — each insert / duplicate / paste its own undo step
    setProjectTitle, // TASKS.csv #3611 / #3612 — the title the sheets print
    startProjectJob, // #5483
  } = useStore();
  // TASKS.csv #3591 — every page the app makes itself (a snapshot's own page, a split's, an Atlas page, a table's continuation) prints the data credit when the project has one: the {credits}
  // text is added to a page that does not print it (lib/layoutCredits.js). Since #3854 the store's addLayoutPages adds it, for every caller (Best intercepts from the 3D View too);
  // this ref is the credit line for the starter pages made here (it is computed further down)
  const creditsRef = useRef("");
  const frameTraces = () => planTraces(collars, survey, project?.desurveyMethod); // TASKS.csv #4765 — the holes a frame shows follow their surveyed paths (kept per collars / survey / method)
  const setTaskProgress = useSetTaskProgress();
  useEffect(() => { if (viewportBatchDone) setTaskProgress?.(null); }, [viewportBatchDone, setTaskProgress]);
  const [selected, setSelected] = useState(null);
  const [startCardClosed, setStartCardClosed] = useState(false); // TASKS.csv #3939 — the sheets card, closed for this session
  // TASKS.csv #398 — the active page's paper size in screen px (96 dpi); named A4 for the existing uses.
  const activePage = layoutPages.find((pg) => pg.id === activeLayoutPageId);
  const pageFormat = pageFormatOf(activePage);
  const A4 = pagePx(pageFormat);
  const [atlasModalOpen, setAtlasModalOpen] = useState(false); // TASKS.csv #130
  // TASKS.csv #909 — zoom of the layout canvas (QGIS: the sheet scaled to the window; an A3 did not fit a laptop and
  // scrolled). "fit" shows the whole sheet (never above 100 %); the sheet itself stays 96-dpi px, scaled with a CSS
  // transform, and every mouse coordinate on it divides by the zoom (zoomRef, read inside the drag / resize / freehand
  // handlers). Remembered on this computer, not in the project.
  const [zoomChoice, setZoomChoice] = useState(() => { try { return localStorage.getItem("geostrix.layoutZoom") || "fit"; } catch { return "fit"; } });
  const setZoom = (v) => { setZoomChoice(v); try { localStorage.setItem("geostrix.layoutZoom", v); } catch { /* storage unavailable */ } };
  const areaRef = useRef(null);
  const [areaSize, setAreaSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setAreaSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setAreaSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const fitZoom = areaSize.w ? Math.max(0.1, Math.min(1, (areaSize.w - 78) / A4.w, (areaSize.h - 78) / A4.h)) : 1;
  const zoom = zoomChoice === "fit" ? fitZoom : Number(zoomChoice) || 1;
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  // TASKS.csv #909 — "Export PNG" resolution (dpi), remembered on this computer
  const [pngDpi, setPngDpi] = useState(() => { try { return Number(localStorage.getItem("geostrix.layoutPngDpi")) || 300; } catch { return 300; } });
  // TASKS.csv #908 — Export PDF prints a PRINT ROOT, not the live screen. The old path printed the window through the
  // @media print stylesheet: the rulers, the Simple / Advanced toggle and a tab button survived (3 pages, the first two
  // near-empty), the sheet sat 12 mm off the paper's corner, and Chromium shrank the overflowing content by 0.3 % to
  // fit - so a 1:5,000 plot was not 1:5,000. Now every page is rendered at exactly its paper size in mm with its own
  // @page size (preferCSSPageSize), the chrome is hidden by class, and the file is named after the project.
  const [printing, setPrinting] = useState(null);
  const [exportNote, setExportNote] = useState(null); // { text, error } shown in the page bar (notices are per module, not in the store)
  const printRootRef = useRef(null);
  // TASKS.csv #5483 — an export under way is a task of its project, so a change of language asks before it drops it
  useEffect(() => { if (!printing) return undefined; const job = startProjectJob?.({ label: tr("Layout export") }); return () => job?.end(); }, [printing]);
  useEffect(() => { if (!exportNote || exportNote.error) return undefined; const t = setTimeout(() => setExportNote(null), 12000); return () => clearTimeout(t); }, [exportNote]);
  // TASKS.csv #923 — one export per request: the store keeps the last request, and this module remounts on every visit
  // to the Layout tab, so "if (layoutPrintRequest)" re-ran the last PDF / PNG export (save dialog and all) each time
  useEffect(() => { (async () => { // TASKS.csv #3957 — the export questions are in-app dialogs now: awaited
    if (!layoutPrintRequest || layoutPrintRequest.seq === handledPrintSeq) return;
    handledPrintSeq = layoutPrintRequest.seq;
    // TASKS.csv #1481 (review #1352) — anything past the paper's edge was cut from the PDF / PNG in silence (a 73-row legend, an
    // arrow left outside after a switch to portrait): the page on screen is measured first, and the export asks
    // TASKS.csv #2309 — an element's text counts too (the GN / TN / MN captions ran past the element's box); #1773 — the confirm names the
    // kinds of element; #2482 — the other pages of a PDF are checked as well, from the elements' own boxes (only the open page is drawn)
    const pg = pageRef.current;
    const past = [];
    const exportPages = exportPageSet(layoutPages, activeLayoutPageId, layoutPrintRequest.kind); // TASKS.csv #4769 — what this export prints: every check below and the print pass
    // TASKS.csv #2700 — each element by its kind and caption, with the side(s) it crosses: 'Legend past the right edge'
    const kindName = (t) => tr(ELEMENT_KIND_NAMES[t] || "Element");
    const sideName = (sd) => ({ left: tr("left edge"), top: tr("top edge"), right: tr("right edge"), bottom: tr("bottom edge") })[sd];
    // TASKS.csv #3703 — and what the export does with it: an element wholly outside the sheet is not printed, one across the edge is cut there
    const namePast = (it) => tr(it.out ? "{what} wholly outside the sheet (past the {sides}): not printed" : "{what} past the {sides}: the part outside is cut off", { what: it.caption ? `${kindName(it.type)} "${it.caption}"` : kindName(it.type), sides: it.sides.map(sideName).join(" / ") });
    if (pg) {
      const r = pg.getBoundingClientRect();
      const offEls = [...pg.querySelectorAll("[data-el-id]")].map((e) => { const el = elements.find((x) => x.id === e.getAttribute("data-el-id")); const rects = [e, ...e.querySelectorAll("text, td, th") /* td / th: #3374 — a table's cells */].map((n) => n.getBoundingClientRect()); return { type: elementKind(el) /* #3028 (3) */, caption: elementCaption(el), sides: rectSidesPast(rects, r), out: rectsWhollyOff(rects, r) /* #3703 */ }; }).filter((it) => it.sides.length);
      if (offEls.length) past.push(tr("on this page: {list}", { list: offEls.map(namePast).join(", ") }));
    }
    // TASKS.csv #3395 — a legend that leaves rows out (its box too small, or the sheet's foot), this page and the others printed
    for (const pp of exportPages) {
      const els = pp.id === activeLayoutPageId ? elements : pp.elements || [], P = pagePx(pageFormatOf(pp));
      const cut = els.filter((e) => e.type === "legend" && (e.items || []).length).map((e) => legendLayout(e, P.w, P.h)).filter((f) => f.left > 0);
      if (cut.length) past.push(tr("on {page}: {list}", { page: pp.id === activeLayoutPageId ? tr("this page") : pp.name, list: cut.map((f) => (f.box ? tr("Legend: {n} row(s) left out, its box is too small", { n: f.left }) : tr("Legend: {n} row(s) left out, no room on the sheet", { n: f.left }))).join(", ") }));
    }
    if (layoutPrintRequest.kind !== "png") for (const o of offSheetPages(layoutPages, activeLayoutPageId, (pp) => pagePx(pageFormatOf(pp)))) past.push(tr("on {page}: {list}", { page: o.name, list: o.items.map(namePast).join(", ") }));
    if (past.length && !(await askConfirm(tr("Some elements reach past the sheet's edge ({list}): what lies outside is left out, and pages print at true size. Export anyway?", { list: past.join("; ") }) /* #3703 — says plainly what is left out */))) return;
    // TASKS.csv #2471 — a legend whose viewport was refreshed after it was loaded, and whose rows were edited, still lists the old view
    const staleLegends = staleBoundLegends(exportPages).length;
    if (staleLegends && !(await askConfirm(tr(staleLegends === 1 ? "{n} legend is out of step with its viewport, which was refreshed after its edited rows were loaded; they were kept. Export anyway?" : "{n} legends are out of step with their viewports, refreshed after their edited rows were loaded; they were kept. Export anyway?", { n: staleLegends })))) return;
    // TASKS.csv #3636 — the project has a data credit and a page that is about to print does not carry it: say which, and let the user add it or export anyway
    if (creditsRef.current) {
      const bare = pagesWithoutCredit(exportPages, activeLayoutPageId, elements);
      // TASKS.csv #3707 — the credit is on the page but under an opaque element (a drill plan over the whole sheet): it prints without it
      const hidden = pagesWithHiddenCredit(exportPages, activeLayoutPageId, elements);
      if (hidden.length && !(await askConfirm(hidden.length === 1
        ? tr("Send the element over \"{page}\"'s data credit to the back (or move it) so the data owner is credited. Export without the credit?", { page: hidden[0] })
        : tr("Send the elements over the data credit of {n} pages ({list}) to the back (or move them) so the data owner is credited. Export without the credit?", { n: hidden.length, list: hidden.slice(0, 5).join(", ") + (hidden.length > 5 ? ", …" : "") })))) return;
      if (bare.length && !(await askConfirm(bare.length === 1
        ? tr("Add a text with {credits} (or a title block, which has a Data row) to \"{page}\" so the data owner is credited. Export without it?", { page: bare[0] })
        : tr("Add a text with {credits} (or a title block, which has a Data row) to {n} pages ({list}) so the data owner is credited. Export without it?", { n: bare.length, list: bare.slice(0, 5).join(", ") + (bare.length > 5 ? ", …" : "") })))) return;
    }
    // TASKS.csv #2303 — the page's viewports are 200 dpi captures: the export renders each again at 300 dpi first (in the 3D View, as an
    // atlas batch), then prints from those images; the page keeps its own
    const items = printPassItems(exportPages);
    if (items.length) {
      pendingPrint = layoutPrintRequest;
      setPrintSrcs({});
      items[0].batchLabel = tr("Rendering the viewports at print resolution (300 dpi) for the export");
      requestViewportBatch(items);
      return;
    }
    setPrinting(layoutPrintRequest);
  })(); }, [layoutPrintRequest]);
  // #2303 — the print pass is done: print (a viewport whose pass failed prints its page image)
  useEffect(() => {
    if (!viewportBatchDone?.printPass || !pendingPrint) return;
    const req = pendingPrint;
    pendingPrint = null;
    setViewportBatchDone(null);
    if (viewportBatchDone.cancelled) { setPrintSrcs({}); setExportNote({ text: tr("Export cancelled while the viewports were rendered at print resolution."), error: false }); return; }
    setPrinting({ ...req, printFailed: viewportBatchDone.failed || 0 });
  }, [viewportBatchDone]);
  useEffect(() => {
    if (!printing) return;
    let cancelled = false;
    (async () => {
      try {
        if (printing.kind !== "png") setExportNote({ text: tr("Preparing the PDF: {n} page(s)…", { n: layoutPages.length }), error: false }); // TASKS.csv #3875 - the pictures are decoded and the pages printed before the file dialog: say so
        // TASKS.csv #4766 — a picture that cannot be read is named and asked about before either kind of file is made
        const { missing, fromPage } = await decodePrintImages(printRootRef.current, exportPageSet(layoutPages, activeLayoutPageId, printing.kind));
        if (cancelled) return;
        if (missing.length) {
          const what = (el) => `${tr(ELEMENT_KIND_NAMES[elementKind(el)] || "Element")}${elementCaption(el) ? ` "${elementCaption(el)}"` : ""}`;
          const list = missing.map(({ page, el }) => tr("on {page}: {list}", { page: page?.name, list: what(el) })).join("; ");
          if (!(await askConfirm(tr("Unreadable pictures: {list}. Export without them?", { list })))) { setExportNote(null); return; }
        }
        const done = { ...printing, printFailed: (printing.printFailed || 0) + fromPage };
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (cancelled) return;
        const base = String(project?.name || "layout").replace(/[^\w.-]+/g, "_");
        if (printing.kind === "png") {
          // TASKS.csv #909 — the current page as a PNG at pngDpi: the same print as the PDF, rendered by pdfjs (the
          // #633 reader), so the image is the printed page pixel for pixel - text, grid lines and all
          const pageNo = Math.max(1, layoutPages.findIndex((pg) => pg.id === activeLayoutPageId) + 1);
          const r = await exportPDFData({ preferCSSPageSize: true });
          if (!r?.ok) throw new Error(r?.message || tr("The image export needs the desktop app."));
          const bytes = r.bytes; // #922 — a Uint8Array from the main process, no base64
          const { openPdf, renderPdfPage } = await import("../lib/pdfPages.js");
          const doc = await openPdf(bytes, { disableFontFace: true /* TASKS.csv #3708 — whole glyphs at 150 dpi */ });
          const [wmm, hmm] = pageMm(layoutPages[pageNo - 1]?.format);
          const dpi = printing.dpi || 300;
          const canvas = await renderPdfPage(doc, 1, (Math.max(wmm, hmm) / 25.4) * dpi); // #2614 — the print holds this page only (it printed all 103 to keep one)
          const png = await canvasPngBytes(canvas); // #1040 — an A3 page at 300 dpi is ~17 Mpx
          const name = `${base}_p${pageNo}_${dpi}dpi.png`;
          const res = await saveFile({ quiet: "success", suggestedName: name, filters: [{ name: "PNG", extensions: ["png"] }], content: png });
          if (res?.ok) setExportNote({ text: tr("Exported page {n} as a {w} × {h} px PNG ({dpi} dpi) to {path}.", { n: pageNo, w: canvas.width, h: canvas.height, dpi, path: res.filePath || name }) + printFailedText(done), error: false });
          return;
        }
        const name = `${base}.pdf`;
        const oldTitle = document.title; document.title = documentTitle(layoutPages, project); // #3612 (1) — the PDF's document title
        let res; try { res = await savePDF(name, { ...pdfOptions(layoutPages[0]?.format), preferCSSPageSize: true }); } finally { document.title = oldTitle; }
        if (res?.ok) setExportNote({ text: tr("Exported {n} page(s) to {path}.", { n: layoutPages.length, path: res.filePath || name }) + printFailedText(done), error: false });
        else setExportNote(null); // TASKS.csv #5227: nothing left 'Preparing' after a cancel or a failure (the save notice says why)
      } catch (e) { const n = failure(tr("Couldn't export the layout."), e); setExportNote({ text: n.text, message: e?.message || String(e), error: true }); }
      finally { if (!cancelled) { setPrinting(null); setPrintSrcs({}); /* #2303 — the print images are for this export only */ } }
    })();
    return () => { cancelled = true; };
  }, [printing]);
  // User request: "let's make some keyboard shortcuts. Like on layout we could have delete key to
  // delete the selected item, and ctrl + click to select multiple items." `selected` stays the single
  // "active" element (the one the properties sidebar edits — multi-selection doesn't get its own bulk-
  // edit panel, out of scope here). `multiSelected` is a separate id set for bulk delete/move only;
  // it's empty/single-member in the normal case and only becomes meaningful once the user starts
  // Ctrl+clicking a second element.
  const [multiSelected, setMultiSelected] = useState(() => new Set());
  // User-facing feedback for the scale-bar/legend sync actions — these used to fail silently (a
  // missing theme, a hidden layer, no captured scale yet), which reads as "the button just doesn't do
  // anything." Now every path — success or a specific reason it can't — sets a short message shown
  // right under the button; cleared when selection changes so a stale message from a different element
  // doesn't linger.
  const [syncNotice, setSyncNotice] = useState("");
  const [landed, setLandedState] = useState(keptLanded); // TASKS.csv #5212: { id (the section), page (its name), closed }
  const setLanded = (v) => { keptLanded = v; setLandedState(v); };
  // TASKS.csv #5229 — shown only where the section's picture is: not in another project, nor after its page or picture is removed
  const landedHere = landed && layoutPages.some((pg) => ((pg.id === activeLayoutPageId ? elements : pg.elements) || []).some((e) => e.sectionTabId === landed.id));
  // TASKS.csv #2312 — a new paper size or orientation lays a starter template out again (its frame, title, title block and north arrow),
  // and says so; other elements stay where they were (the export's past-the-edge check names any left outside)
  const [formatNote, setFormatNote] = useState("");
  const changePageFormat = (f) => {
    const r = refitStockTemplate(elements, f);
    const oldFormat = pageFormatOf(activePage), credit = creditsRef.current; // #3657 — the starter's north arrow, scale bar and credit follow the paper
    setLayoutPageFormat(activeLayoutPageId, f);
    // TASKS.csv #4305 — a one-click sheet lays its own elements out again for the new paper (lib/layoutSheets.js refitSheet); the plan needs the holes it was fitted to
    const sheet = activePage?.sheet || null;
    const sheetName = projectTitleOf(project), sheetCtx = sheet?.kind === "plan" ? { projectName: sheetName, collars: [...checkedOnly(collars, holeVisibilityNow()), ...plannedAsCollars(plannedHoles)], traces: planTraces(collars, survey, project?.desurveyMethod), presets: SCALE_PRESETS } : { projectName: sheetName, presets: SCALE_PRESETS };
    const sr = sheet ? refitSheet(elements, sheet, oldFormat, f, { credit, ...sheetCtx }) : { refitted: 0 };
    setElements((prev) => { const t = refitStockTemplate(prev || [], f), s = sheet ? refitSheet(t.refitted ? t.elements : prev || [], sheet, oldFormat, f, { credit, ...sheetCtx }) : null, base = s?.refitted ? s.elements : t.refitted ? t.elements : prev || []; const out = refitStarterOf(base, oldFormat, f, credit); return out === (prev || []) ? prev : out; }); // #3702 — functional, on the elements as they are
    setFormatNote(r.refitted || sr.refitted ? tr("Refitted to the new paper.") : "");
  };
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const dragState = useRef(null);
  const pageRef = useRef(null);
  const logoInput = useRef(null);
  const templateInput = useRef(null); // TASKS.csv #1868 — Import template

  // TASKS.csv #19 — more shapes/annotation tools. Rect/arrow/callout are click-to-place-then-adjust
  // (like every other element here); freehand is the odd one out — it needs to capture a drag
  // gesture rather than being placed then resized, so it gets its own "drawing mode" toggle and
  // window-level mousemove/mouseup listeners (same pattern SectionWindow.jsx's contact-drawing tool
  // uses, just single-shot instead of multi-point-click).
  const [freehandTool, setFreehandTool] = useState(false);
  // TASKS.csv #910 — smart guides: the lines a drag is snapping to right now ([{ axis: "x" | "y", at }], page px)
  const [guides, setGuides] = useState([]);
  const [freehandPoints, setFreehandPoints] = useState([]);
  const freehandDrawing = useRef(false);
  // Bug fix (user report: "free hand tool in layout is creating numerous lines"). Points were tracked
  // ONLY in the freehandPoints state and read back out via a setFreehandPoints functional updater in
  // onUp — which also called setElements/setSelected *inside* that updater. Calling other components'
  // setState from inside a setState updater function runs during React's render phase (confirmed via
  // React's own "Cannot update a component while rendering a different component" console warning,
  // reproduced with Playwright), which is undefined-behavior territory — React is allowed to invoke a
  // functional updater more than once, and each invocation was pushing a fresh freehand element onto
  // the page, so a single stroke could commit itself multiple times. Fixed by tracking the in-progress
  // stroke in a plain ref (read directly in onUp, no functional-updater trick) and only ever calling
  // setElements/setSelected/setFreehandPoints from the actual event handler body, never from inside
  // another setState's updater.
  const freehandPointsRef = useRef([]);

  // TASKS.csv #18 — saved layout templates.
  const [templatesOpen, setTemplatesOpen] = useState(false);

  // TASKS.csv #78 — drag-and-drop image import onto the page (see onPageDrop below).
  const [dragOverPage, setDragOverPage] = useState(false);

  // TASKS.csv #67 — QGIS-style alignment grid + rulers. Local view-state only (like `selected`
  // below), not persisted with the project — a display aid, not page content. gridMm is the grid
  // spacing AND the snap increment when dragging (real print-composer tools tie these together too).
  const [showGrid, setShowGrid] = useState(false);
  const [gridMm, setGridMm] = useState(10);
  // TASKS.csv #101 — the page's own grid was always paper-space (mm), with no way to lay a
  // real-world-scaled grid (e.g. "100m grid") directly over a bound Viewport the way a printed topo
  // sheet would. Binding to a viewport switches the grid's unit from mm to metres and derives its
  // pixel spacing from that viewport's OWN captured scale (worldHeightAtTarget / its pixel height —
  // the same FOV/target-distance math #46/#69 already compute) instead of a fixed mm value — since
  // this is a plain derived read of that element's current state (not copied/cached anywhere), it
  // automatically follows the viewport's scale whenever it's refreshed/rebound. gridBoundViewportId
  // and gridMeters themselves come from the store (destructured above), NOT local useState — see
  // that destructure's own comment for why local state doesn't survive the Enter/Refresh round trip.

  // ---- Viewport element (TASKS.csv #46): bound to a theme (#45), re-rendered on demand via the
  // request/result round-trip in store.jsx (LayoutModule and ViewerModule are never both mounted).
  // TASKS.csv #70 — the pending-request bookkeeping and the "apply the result to layoutElements"
  // logic used to live here as local refs/state, which broke because LayoutModule itself unmounts
  // during the round-trip (see the long comment in store.jsx next to viewportPendingRequest). Both
  // now live in the store, which never unmounts; this component just kicks off the request and
  // consumes `layoutSelectRequest` to select whatever the store just created/refreshed.
  const [themePickerFor, setThemePickerFor] = useState(null); // null | "new" | elementId — which viewport is choosing/rebinding a theme

  // TASKS.csv #16/#17: drain any 3D-viewport / cross-section snapshots that were queued while this
  // module wasn't mounted (ViewerModule and the section pop-out both push onto the store's queue and
  // don't care whether Layout happens to be open). Each becomes an "image" element sized to fit the
  // page while preserving its captured aspect ratio, staggered slightly so several in a row don't
  // land exactly on top of each other.
  useEffect(() => {
    if (!pendingLayoutImages.length) return;
    // TASKS.csv #5228 — turn first, then place (this effect runs again with the new paper)
    if (turnsPortrait(elements, activePage?.format, pendingLayoutImages)) { changePageFormat({ ...pageFormatOf(activePage), orientation: "portrait" }); return; }
    const maxW = A4.w - 160;
    // TASKS.csv #1485 — a snapshot taken again for an element already on the page replaces its picture (its place and width stay)
    const replacing = pendingLayoutImages.filter((img) => img.replaceElementId && elements.some((el) => el.id === img.replaceElementId));
    if (replacing.length) {
      // Larger text grows the figure's margins, so the new picture spans more metres across: its width is set again for the plot
      // scale the element had, and if the text then prints off 7 pt the section is asked once more (at most 3 rounds; it converges).
      let depthNote = "";
      const next = new Map();
      for (const img of replacing) {
        const el = elements.find((e) => e.id === img.replaceElementId);
        const aspect = img.naturalW && img.naturalH ? img.naturalW / img.naturalH : el.aspect;
        if (img.depthHeightAtCaptureM > 0 && el.depthHeightAtCaptureM > 0) { // TASKS.csv #3873 (a) — a strip log drawn again: its place and its depth scale (1 : N on paper) stay, the picture is the new one
          const denom = depthScaleDenom(el), upd0 = { ...el, src: patternsAsVectors(img.src, img.naturalH), naturalW: img.naturalW, naturalH: img.naturalH, aspect, depthHeightAtCaptureM: img.depthHeightAtCaptureM, legendItems: img.legendItems || el.legendItems, stripSpec: img.stripSpec || el.stripSpec, ...(img.stripFootPx > 0 ? { stripFootPx: img.stripFootPx } : {}) /* #4291 */, ...(img.keyDrawn ? { keyDrawn: true } : {}) };
          const h = denom > 0 ? depthHeightForScale(upd0, denom) : el.h;
          next.set(el.id, { ...upd0, h, w: h * aspect });
          depthNote = tr("The strip log was drawn again at {ppm} px per metre; it stays at 1 : {d} on this page.", { ppm: +(img.naturalH / img.depthHeightAtCaptureM).toPrecision(3), d: Math.round(denom || 0).toLocaleString() });
          continue;
        }
        const world = img.worldWidthAtCaptureM ?? el.worldWidthAtCaptureM, denom = sectionScaleDenom(el);
        // TASKS.csv #3022 (review #2876) — not rounded to whole pixels: the scale is read back from the width, and a rounded width turned a
        // picked 1 : 5,000 into '1 : 5,002 along the section'
        const w = denom && world ? sectionWidthForScale({ worldWidthAtCaptureM: world }, denom) : el.w;
        const again5228 = refitDrawnAgain(el, world, aspect); // TASKS.csv #5228
        const upd = { ...el, src: img.src, naturalW: img.naturalW, naturalH: img.naturalH, aspect, w, h: w / aspect, textFactor: img.textFactor || 1, barDrawn: img.barDrawn, legendItems: img.legendItems || el.legendItems, worldWidthAtCaptureM: world, plotW: img.plotW, stripWorldWidthM: img.stripWorldWidthM ?? el.stripWorldWidthM /* #4612 */, ...again5228 };
        next.set(el.id, upd); // TASKS.csv #5710: asked once (lib/sectionTextSize.js); the picture that comes back is never asked for again
      }
      // TASKS.csv #3373 (review #3195) — the re-drawn picture grew from 60.8 x 167.6 to 77.7 x 184.4 mm in place, under its bound legend and with
      // its bound scale bar over the section's own distance axis: its furniture below / right of it moves with its new edge, as when a scale is
      // picked (#2483 followResize)
      setElements((els) => [...next.values()].reduce((acc, upd) => followResize(acc, upd.id, upd, A4 /* #4279 */), els));
      replacing.forEach((img) => consumeLayoutImage(img.id));
      setSyncNotice(depthNote || tr("Redrawn at print size, same scale."));
    }
    const fits = new Map(); // TASKS.csv #5228 — the room each section picture was fitted to
    const noRoom = new Set(); // #3608 — the ids of the pictures that found no free space on this page
    const placedSoFar = [...elements]; // #1484 — each snapshot into the page's free space, not stacked at (90, 90)
    const additions = pendingLayoutImages.filter((img) => !replacing.includes(img)).map((img) => {
      const aspect = img.naturalW && img.naturalH ? img.naturalW / img.naturalH : 16 / 9;
      // TASKS.csv #1480 — a tall image (a strip log) fits the sheet's height too; it ran off the page at 700 px wide
      const maxH = A4.h - 160;
      let w = Math.round(Math.min(maxW, 700, maxH * aspect)), h = Math.round(w / aspect);
      let spot = freeSpot(placedSoFar, w, h, A4), free = spotIsFree(placedSoFar, spot, w, h);
      // TASKS.csv #3874 (#3716 (6)) — a section snapshot: the largest ROUND scale whose picture fits the page's free band, at the left margin below the title (it arrived 176 mm wide on a
      // 432 mm sheet, right of the title, at no round scale)
      if (img.worldWidthAtCaptureM > 0 && !img.keyDrawn) {
        const band = starterBand(placedSoFar, A4), maxFitW = A4.w - 80 - (img.legendItems?.length ? 186 : 0) /* its legend goes right of it */, fit = roundScaleSize({ worldWidthAtCaptureM: img.worldWidthAtCaptureM, aspect }, FIT_SCALES, maxFitW, band.bottom - band.top);
        if (fit) fits.set(img.id, { w: fit.w, maxW: maxFitW, maxH: band.bottom - band.top });
        if (fit) { const w3 = fit.w, h3 = fit.h /* not rounded to whole pixels: the scale is read back from the width (#3022) */, spot3 = spotInBand(placedSoFar, Math.ceil(w3), Math.ceil(h3), A4, band); if (spot3) { w = w3; h = h3; spot = spot3; free = true; } }
      }
      if (!free) { // TASKS.csv #3857 — the starter page's free band (between the title and the scale bar / credit): the picture fitted to it before the page is said to have no room
        const band = starterBand(placedSoFar, A4), bandH = band.bottom - band.top;
        if (bandH >= 120 && bandH < h) {
          const w2 = Math.round(Math.min(maxW, 700, bandH * aspect)), h2 = Math.round(w2 / aspect), spot2 = spotInBand(placedSoFar, w2, h2, A4, band);
          if (spot2) { w = w2; h = h2; spot = spot2; free = true; }
        }
      }
      if (!free) noRoom.add(img.id); /* #3608 — nothing free: it would sit over the title block / legend / scale bar */ placedSoFar.push({ ...spot, w, h });
      // worldWidthAtCaptureM (cross-section snapshots only — see SectionWindow.jsx's
      // snapshotToLayout) is the real-world horizontal span the image represented at its native
      // naturalW pixel width; carried through so a scale bar can be assigned to it below, the same
      // way viewport snapshots already carry worldHeightAtTarget.
      // legendItems (cross-section snapshots only — see SectionWindow.jsx's snapshotToLayout and
      // ViewerModule's buildSectionPayload): the exact {label,color} pairs actually drawn in this
      // section, so a legend bound to this image (see syncLegendFromView below) can match it
      // without needing a live theme, which a flattened snapshot doesn't have.
      return { id: img.id, type: "image", label: img.label || "Snapshot", src: img.depthHeightAtCaptureM > 0 ? patternsAsVectors(img.src, img.naturalH) /* TASKS.csv #3875 - a strip log's pattern fills as vector tiles, not bitmaps */ : img.src, aspect, x: spot.x, y: spot.y, w, h, worldWidthAtCaptureM: img.worldWidthAtCaptureM, plotW: img.plotW ?? null, barDrawn: img.barDrawn, verticalExaggeration: img.verticalExaggeration ?? null /* #944 */, sectionAzimuth: Number.isFinite(img.sectionAzimuth) ? img.sectionAzimuth : null /* #1489 */, ...(img.sheetData ? { sheetData: img.sheetData } : {}), /* #5705 */ depthHeightAtCaptureM: img.depthHeightAtCaptureM ?? null /* #1480 */, planMap: !!img.planMap /* #1864 */, ...(img.planView && img.targetWorld && img.worldHeightAtTarget ? { mapsView: !!img.mapsView, planView: true, trueScale: true, targetWorld: img.targetWorld, worldHeightAtTarget: img.worldHeightAtTarget, cameraAzimuthDeg: 0, utmGrid: !!img.utmGrid, ...(img.mapsCapture ? { mapsCapture: img.mapsCapture } : {}) /* #3491 */ } : {}) /* #3194 — a Maps snapshot: north up at a known scale, for the coordinate grid */, naturalW: img.naturalW, naturalH: img.naturalH, legendItems: img.legendItems || null, sectionTabId: img.sectionTabId || null, textFactor: img.textFactor || 1 /* #1485 */, ...(img.keyDrawn ? { keyDrawn: true } : {}) /* #2739 — the image draws its own key */, ...(img.stripSpec ? { stripSpec: img.stripSpec } : {}) /* TASKS.csv #3873 (a) — the choices the strip log window reopens with */, ...(img.stripFootPx > 0 ? { stripFootPx: img.stripFootPx } : {}) /* #4291 */ };
    });
    for (const a of additions) { const f = fits.get(a.id); if (f && Math.abs(a.w - f.w) < 0.5) a.autoFit = f; } // TASKS.csv #5228
    // TASKS.csv #1128 — a cross-section snapshot comes with its legend as a Layout element (movable, editable, bound to
    // the snapshot so "Sync" refreshes it), right of the image when it fits on the sheet, else below it
    // TASKS.csv #2739 (side session 6) — a strip log draws its own key (keyDrawn): no second legend beside it
    const legends = additions.filter((a) => a.legendItems?.length && !a.keyDrawn).map((a) => {
      const items = groupSectionLegend(a.legendItems);
      // TASKS.csv #2612 (review #2486) — a strip log's legend went below a 958 px tall log, off the bottom of the sheet: right of the image when it
      // fits there, else below it when that fits, else the page's free spot (its height from its rows, as the legend draws them)
      const lh = Math.round(items.length * 14 + 24), right = a.x + a.w + 16;
      const spot = right + 170 <= A4.w ? { x: right, y: a.y } : a.y + a.h + 16 + lh <= A4.h ? { x: a.x, y: a.y + a.h + 16 } : freeSpot(placedSoFar, 170, lh, A4);
      placedSoFar.push({ ...spot, w: 170, h: lh });
      return { id: `legend_${a.id}`, type: "legend", ...spot, items, boundViewportId: a.id };
    });
    // TASKS.csv #5228 — a section picture that would print unreadably small text is asked for again at print size (the window has just sent it)
    const drawReadable = (a) => { const textFactor = readableTextFactor(a); if (textFactor) sendSectionResnap({ tabId: a.sectionTabId, elementId: a.id, textFactor, round: 1 }); };
    if (!additions.length) return;
    // TASKS.csv #1870 (review #1646, Kodiak) — a section snapshot landed over the page's plan frame and its legend over the plan's legend when
    // the page had no free room: a snapshot that would overlap another frame goes onto a new page of its own, and the notice says which
    const frames = elements.filter((e) => e.type === "viewport" || e.type === "drillplan" || (e.type === "image" && e.worldWidthAtCaptureM != null)).map(elementBox);
    const overlapsFrame = (a) => frames.some((f) => Math.min(a.x + a.w, f.x + f.w) - Math.max(a.x, f.x) > 4 && Math.min(a.y + a.h, f.y + f.h) - Math.max(a.y, f.y) > 4);
    if ((frames.length && additions.some(overlapsFrame)) || additions.some((a) => noRoom.has(a.id))) { // #3608 — also when the page's furniture (title block, legend, scale bar, table, text) leaves it no room
      // TASKS.csv #3370 (review #3195) — the new page was A4 landscape whatever this page's paper: a section fitted to an A3 portrait page
      // ran 378 mm down a 210 mm sheet. It takes this page's paper (portrait when the pictures are taller than wide), fitted to it.
      const paper = snapshotPagePaper(activePage?.format, additions.map((a) => a.aspect)), P = pagePx(paper);
      // TASKS.csv #4279 (Kendal review) — a map or section picture on a page of its own had no scale bar and no north arrow, at 1 : 61,950: it is
      // fitted at the largest round scale under the starter's title band, and the starter's arrow (or 'looking' label) and bar are tied to it
      const S = starterLayout(paper, creditsRef.current || ""), bandH = S.scale.y - 12 - 90;
      const atTop = additions.map((a, i) => {
        const maxFitW = P.w - 80 - (legends.some((g) => g.boundViewportId === a.id) ? 186 : 0), fit = a.worldWidthAtCaptureM > 0 && !a.keyDrawn ? roundScaleSize({ worldWidthAtCaptureM: a.worldWidthAtCaptureM, aspect: a.aspect }, FIT_SCALES, maxFitW, bandH) : null;
        if (fit && i === 0) return { ...a, x: 40, y: 90, w: fit.w, h: fit.h, autoFit: { w: fit.w, maxW: maxFitW, maxH: bandH } };
        const w = Math.round(Math.min(P.w - 160, 700, (P.h - 160) * a.aspect)); return { ...a, x: 40, y: 40 + i * 20, w, h: Math.round(w / a.aspect) };
      });
      const moved = atTop.map((a) => { const l = legends.find((g) => g.boundViewportId === a.id); if (!l) return null; const right = a.x + a.w + 16; return { ...l, x: right + 170 <= P.w ? right : a.x, y: right + 170 <= P.w ? a.y : a.y + a.h + 16 }; }).filter(Boolean);
      const name = tr("Snapshot {n}", { n: layoutPages.length + 1 });
      const map0 = atTop[0]?.y === 90 ? atTop[0] : null; // the fitted map: the furniture goes with it
      const furniture = map0 ? [{ id: "north", type: "north", x: S.north.x, y: S.north.y }, { id: "scale", type: "scale", x: 40, y: S.scale.y, meters: 100 }] : [];
      addPagesOnPaper(addLayoutPages, setLayoutPageFormat, [{ name, elements: map0 ? tieStarterFurniture([...atTop, ...moved, ...furniture], map0) : [...atTop, ...moved] }], paper);
      const whereNote = frames.length && additions.some(overlapsFrame) ? tr("The snapshot would have covered a frame on this page, so it is on a new page, \"{name}\".", { name }) : tr("The picture is on a new page, \"{name}\": on this one it would cover the title block, legend, scale bar or text.", { name }); setSyncNotice(whereNote); setExportNote({ text: whereNote, error: false }); // #3608; TASKS.csv #3857 — also in the page bar: nothing is selected on the open page, and the notice in an element's panel was never seen
      setLanded(landedSection(additions, name)); // #5212
      atTop.forEach(drawReadable);
      additions.forEach((img) => consumeLayoutImage(img.id));
      return;
    }
    {
      const tied = additions.reduce((page, a) => tieStarterFurniture(page, a), [...elements, ...additions, ...legends]), idle = dropIdleStarterMapFurniture(tied); // #1320; #3863 — a strip log is not a map: the starter's bar and arrow go
      setElements((els) => dropIdleStarterMapFurniture(additions.reduce((page, a) => tieStarterFurniture(page, a), [...els, ...additions, ...legends])).els);
      if (idle.dropped.length) setExportNote({ text: tr("No map here: the starter scale bar and north arrow were removed (Undo restores them).") /* #4292 (9) — shorter: it ran past the window's edge */, error: false });
    }
    setSelected(additions[additions.length - 1]?.id ?? null);
    setLanded(landedSection(additions, activePage?.name)); // #5212
    additions.forEach(drawReadable);
    additions.forEach((img) => consumeLayoutImage(img.id));
  }, [pendingLayoutImages, consumeLayoutImage, activePage?.format?.orientation]);

  useEffect(() => { setSyncNotice(""); }, [selected]);

  // TASKS.csv #2603 — a section snapshot already on a sheet keeps the labels it was drawn with: one from before #2515 prints grades as
  // '2.2915408556696244 % Li'. Each snapshot's text is checked once (numbersChecked) and its long numbers rounded as a grade is now.
  useEffect(() => {
    const todo = elements.filter((el) => el.type === "image" && !el.numbersChecked && /^data:image\/svg\+xml;base64,/.test(el.src || ""));
    if (!todo.length) return;
    const fixed = new Map(todo.map((el) => { const r = roundLongNumbersInSnapshot(el.src); return [el.id, r]; }));
    setElementsQuietly((els) => els.map((el) => (fixed.has(el.id) ? { ...el, numbersChecked: true, ...(fixed.get(el.id).n ? { src: fixed.get(el.id).src, numbersRounded: (el.numbersRounded || 0) + fixed.get(el.id).n } : {}) } : el)), { derived: true });
  }, [elements]);

  // Kick off a (re-)render of a theme for a Viewport element. targetElementId is "new" to create a
  // fresh element once the render comes back, or an existing element's id to refresh it in place.
  // TASKS.csv #69 — trueScale threads through to ViewerModule's capture effect (see store.jsx's
  // requestViewportRender and ViewerModule's viewportRenderRequestSeq effect): when set, the capture
  // uses an orthographic camera instead of the live perspective one, which makes the computed
  // world-scale exact everywhere in the image rather than only approximately right at the camera's
  // target distance (see ViewportControls' scale readout below for the user-facing explanation).
  const startViewportRender = (themeId, targetElementId, trueScale, opts = {}) => {
    // A falsy themeId means "just capture the current live view, no theme involved" — see the new
    // "Add viewport from current view" button and ViewportControls' "— current view (no theme) —"
    // option above. Only a genuinely non-falsy-but-unresolvable themeId (a stale/deleted theme id) is
    // treated as an error here.
    const theme = themeId ? themes.find((t) => t.id === themeId) : null;
    if (themeId && !theme) return;
    if (targetElementId !== "new") {
      setElements((els) => els.map((el) => el.id === targetElementId ? { ...el, themeId, refreshing: true } : el));
    }
    // TASKS.csv #3138 (#3018 part a; side 6 stores the camera set in 'Enter & adjust view' as viewState.adjusted) — a themeless viewport whose
    // view was adjusted keeps it: Refresh, Fit and a scale change capture that camera, not the live 3D View (ViewerModule applies req.viewState
    // and puts the live view back, the #1644 path)
    const target = targetElementId !== "new" && !themeId ? elements.find((el) => el.id === targetElementId) : null;
    const keptView = target?.viewState?.adjusted && !opts.viewState && !opts.liveView ? { viewState: target.viewState } : {}; // liveView: #3145 — back to the live 3D View
    requestViewportRender(themeId, targetElementId, trueScale, false, { dpi: PAGE_DPI, ...keptView, ...opts }); // #2303 — 200 dpi on the page
    setThemePickerFor(null);
    goToModule("viewer");
  };

  // TASKS.csv #198 (part 3) — "Enter" an existing Viewport for live orbit/pan/zoom instead of an
  // instant re-render. Only makes sense for an EXISTING element (never "new" — you can't enter a
  // viewport that doesn't exist yet), so this only gets wired up from ViewportControls, not the
  // "Add viewport" theme picker. Same shape as startViewportRender, just with interactive:true —
  // ViewerModule's render effect (see its own long comment) does the rest: apply the theme, then
  // wait for the user to exit instead of auto-capturing after 400ms.
  const startInteractiveViewportEdit = (themeId, targetElementId, trueScale, opts = {}) => {
    // TASKS.csv #1006 — Matt: "the enter and adjust view button doesn't work". It returned here for every viewport made
    // from the current view (no theme), which is what Current view and the 3D View's Snapshot create; ViewerModule's
    // session handles no theme (it adjusts the live view). Only a theme that no longer exists stops it, as in
    // startViewportRender.
    const theme = themeId ? themes.find((t) => t.id === themeId) : null;
    if (themeId && !theme) return;
    setElements((els) => els.map((el) => el.id === targetElementId ? { ...el, themeId, refreshing: true } : el));
    requestViewportRender(themeId, targetElementId, trueScale, true, { dpi: PAGE_DPI, ...opts }); // #2303
    setThemePickerFor(null);
    goToModule("viewer");
  };

  // Store applies the render result to layoutElements itself (it survives the unmount this round-trip
  // causes) and drops the target element's id into layoutSelectRequest as a one-shot "select this
  // when you're next mounted" signal — pick it up and clear it so it doesn't re-fire.
  useEffect(() => {
    if (!layoutSelectRequest) return;
    setSelected(layoutSelectRequest);
    setLayoutSelectRequest(null);
  }, [layoutSelectRequest, setLayoutSelectRequest]);

  const onDown = (e, el) => {
    // Ctrl/Cmd+click toggles this element in/out of the multi-selection instead of starting a drag or
    // replacing the current selection — the standard "add to selection" gesture (Illustrator, Figma,
    // QGIS's own print composer). Seeds the group from whatever was singly-selected before the first
    // Ctrl+click, so "select A, then Ctrl+click B" ends up with {A,B} selected, not just {B}.
    if (e.ctrlKey || e.metaKey) {
      e.stopPropagation();
      setMultiSelected((prev) => {
        const base = prev.size > 1 ? prev : new Set(selected ? [selected] : []);
        const next = new Set(base);
        if (next.has(el.id)) next.delete(el.id); else next.add(el.id);
        return next;
      });
      setSelected(el.id);
      return;
    }
    const isGroupDrag = multiSelected.has(el.id) && multiSelected.size > 1;
    if (!isGroupDrag) setMultiSelected(new Set());
    setSelected(el.id);
    if (el.locked) return; // TASKS.csv #909 — selectable and editable, not movable
    const rect = pageRef.current.getBoundingClientRect();
    dragState.current = isGroupDrag
      ? {
          id: el.id, offX: (e.clientX - rect.left) / zoomRef.current - el.x, offY: (e.clientY - rect.top) / zoomRef.current - el.y, // / zoom: #909
          groupOrigin: new Map(elements.filter((e2) => multiSelected.has(e2.id) && !e2.locked).map((e2) => [e2.id, { x: e2.x, y: e2.y }])), // locked members stay: #909
        }
      : { id: el.id, offX: (e.clientX - rect.left) / zoomRef.current - el.x, offY: (e.clientY - rect.top) / zoomRef.current - el.y, groupOrigin: null, guide: dragGuide(el) };
  };
  // TASKS.csv #910 — what a single drag can snap to: the other elements' edges and centres (as drawn), the page's edges,
  // centre and 10 mm margins; plus where the dragged element's drawn box sits relative to its x / y
  const dragGuide = (el) => {
    const b = boxOf(el.id);
    if (!b) return null;
    const m = 10 * PX_PER_MM;
    const xs = [0, m, A4.w / 2, A4.w - m, A4.w], ys = [0, m, A4.h / 2, A4.h - m, A4.h];
    for (const o of elements) {
      if (o.id === el.id) continue;
      const ob = boxOf(o.id);
      if (!ob) continue;
      xs.push(ob.x, ob.x + ob.w / 2, ob.x + ob.w); ys.push(ob.y, ob.y + ob.h / 2, ob.y + ob.h);
    }
    return { bx: b.x - el.x, by: b.y - el.y, bw: b.w, bh: b.h, xs, ys };
  };
  // TASKS.csv #3372 (review #3195) — a strip log taller than the page at its depth scale, laid out over new pages (lib/stripLogPages.js):
  // this page keeps the first slice (the title, caption and key), each new page (this page's paper, one batch) the next depths with the
  // track headers and axis captions again, and every slice a line saying its depths and 'page i of n'.
  // Offered when the log runs off the page at its depth scale, or prints its labels under 6 pt: at that scale when it fits the page's
  // width, else at the page's width (the picture keeps its shape, so the width sets how large its labels can print: wanted = the scale asked).
  const stripLogSplitFor = (el) => {
    if (!isDepthImage(el) || el.slice || !(el.naturalH > 0)) return null;
    const d = depthScaleDenom(el);
    if (!(d > 0)) return null;
    const tall = el.y + el.h > A4.h - 40, small = sliceLabelPt(el.h / el.naturalH) < 6;
    if (!tall && !small) return null;
    // TASKS.csv #3856 — the slice's caption sat 8 px under the slice, which a full continuation page ran through the credit line at the foot (10 pt over 8 pt, neither readable):
    // with a credit on the sheet, the room under each slice runs to the credit's top
    const credTop = creditsRef.current ? creditsElement(activePage?.format, creditsRef.current).y : null, bottom = credTop != null ? Math.max(64, Math.ceil(A4.h - credTop + CAPTION_CLEAR_PX)) : 64;
    const at = (denom, x) => ({ ...splitStripLog(el, { pageW: A4.w, pageH: A4.h, denom, x, y: el.y, bottom }), x, denom });
    const widthD = pageWidthDenom(el, A4.w - 80);
    if (tall) {
      let r = at(d, el.x);
      if (r.error === "too-wide" && el.x > 40) r = at(d, 40);
      if (r.error !== "too-wide" || !widthD) return r;
      const w = at(widthD, 40);
      return { ...w, wanted: d, wantedW: r.w };
    }
    if (!widthD || widthD > d * 0.85) return null; // the page's width gives it little more
    const w = at(widthD, 40);
    return w.pages?.length > 1 ? { ...w, small: true } : null;
  };
  const splitStripLogOverPages = async (el) => {
    const r = stripLogSplitFor(el);
    if (!r || r.error || !(r.pages?.length > 1)) return;
    const batch = `striplog_${el.id}_${Date.now()}`;
    const hole = String(el.label || "Strip log").replace(/^Strip log — /, "").replace(/,\s*-?[\d.]+--?[\d.]+ m\s*$/, "");
    const holeLabel = `Strip log ${hole}`; // printed on the sheet: English, as the log's own title
    // TASKS.csv #3867 — each page's picture holds only the drawing its ranges show (the whole 0.6 MB drawing in every slice made a 3-page split 10 MB of PDF and 5-8 s)
    let crops = null; try { crops = cropStripLogSlices(el.src, r.pages.map((p) => p.parts)); } catch { crops = null; }
    const [first, cap] = stripLogSliceElements(el, r, 0, { x: r.x, y: el.y, holeLabel, batchId: batch, src: crops?.[0] || null });
    setElements((els) => [...els.map((e) => (e.id === el.id ? first : e)), cap]);
    const rest = r.pages.slice(1).map((_, j) => ({ name: `${hole} (${j + 2})` /* #4291 — named for the hole, not 'Page 7 (2)' */, batch, elements: stripLogSliceElements(el, r, j + 1, { x: r.x, y: 40, holeLabel, batchId: batch, src: crops?.[j + 1] || null }) }));
    addPagesOnPaper(addLayoutPages, setLayoutPageFormat, rest, activePage?.format);
    switchLayoutPage(activeLayoutPageId); // back to the page the log starts on
    setSelected(el.id);
    // after the page switch's re-render, whose selection change clears the notice line
    const said = tr("The strip log is split over {n} pages at 1 : {d}; the other pages follow this one.", { n: r.pages.length, d: Math.round(r.denom).toLocaleString() });
    setTimeout(() => setSyncNotice(said), 0);
  };
  // TASKS.csv #907 — "Fit the holes": the smallest round scale (1 / 1.5 / 2 / 2.5 / 3 / 4 / 5 / 6 / 8 x 10^n - finer than
  // the presets, since a wide landscape frame over N-S data jumped from a needed 1:25,934 straight to 1:50,000) at which
  // the project's located data - collars, else surface samples, else boundaries - fits this frame with a 10 % margin, seen
  // the way the viewport's last capture looked (its azimuth), centred on that data, then a refresh at that scale and
  // centre. The check is in plan: for an oblique view the vertical extent is not a map distance, so it is approximate
  // there and exact for a top-down view.
  // TASKS.csv #3018 (review #2876, WA iron) — Fit rotates the holes by the LAST capture's camera azimuth, but the capture it starts is taken with
  // the current camera: after a turn to Top the first press said '1:500,000, they run the other way' and the second '1:250,000'. Fit now
  // records the azimuth it used (fitAzimuth, fitFrom: the capture it follows); when the capture comes back at another azimuth, the effect
  // below fits once more with that one, so a single press gives the answer two presses gave. pass: 2 on that second fit.
  // TASKS.csv #3371 (review #3195) — the holes this frame's view shows (its theme's or captured view's hole visibility), not every collar:
  // 16 checked of 70 were specks at 1:200,000. allHoles: 'Fit all'. keepScale: 'Centre on the holes' at the frame's own scale.
  const fitViewport = async (sel, { pass = 1, allHoles = false, keepScale = false } = {}) => {
    const pts = [];
    const holeSet = fitHoleSet(collars, viewportHoleVisibility(sel, themes, viewerUiState)), only = allHoles ? null : holeSet.ids;
    const fitCollars = only ? (collars || []).filter((c) => only.has(c.hole_id)) : collars;
    // TASKS.csv #2304 (review #2174) — the points of the holes drawn as assumed verticals (no survey, no azimuth / dip) kept apart too, so
    // the note blames them only when they do widen the frame (on the WA project they sit inside the fans)
    const surveyedIds = new Set((survey || []).map((s) => s.hole_id));
    const isAssumed = (c) => !surveyedIds.has(c.hole_id) && (!Number.isFinite(c.azimuth) || !Number.isFinite(c.dip));
    const assumedIds = new Set((fitCollars || []).filter(isAssumed).map((c) => c.hole_id)), ptsDrilled = [];
    for (const c of fitCollars || []) if (Number.isFinite(c.x) && Number.isFinite(c.y)) { pts.push([c.x, c.y]); if (!assumedIds.has(c.hole_id)) ptsDrilled.push([c.x, c.y]); }
    // #1476 — the holes, not only their collars: Silvertip's 1,300 m fans ran off the frame. Each desurveyed trace point counts.
    const { holeTraces } = await import("../lib/evidenceSources.js"); // loaded on use: not on the startup path
    for (const [hid, t] of holeTraces(fitCollars, survey, project?.desurveyMethod)) for (const p of t) if (Number.isFinite(p.x) && Number.isFinite(p.y)) { pts.push([p.x, p.y]); if (!assumedIds.has(hid)) ptsDrilled.push([p.x, p.y]); }
    // #1866 (review #1646, Kodiak) — no holes: the visible block models' ground footprint first (the 2 km IP model was a speck at
    // 1:300,000 when the 19 x 31 km soil program decided the fit), then the samples, the map layers, the boundaries
    if (!pts.length) { const { modelFootprint } = await import("../lib/surfacePlan.js"); for (const m of voxelModels || []) { if (m.visible === false) continue; const b = modelFootprint(m); if (b) pts.push([b[0], b[1]], [b[2], b[3]]); } }
    if (!pts.length) for (const s of surfaceSamples || []) if (Number.isFinite(s.x) && Number.isFinite(s.y)) pts.push([s.x, s.y]);
    if (!pts.length) for (const l of mapLayers || []) if (l.visible !== false && Array.isArray(l.bbox)) pts.push([l.bbox[0], l.bbox[1]], [l.bbox[2], l.bbox[3]]);
    if (!pts.length) for (const b of boundaries || []) for (const pl of b.polylines || []) for (const p of pl) if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) pts.push([p.x, p.y]);
    if (!pts.length) { setSyncNotice(tr("Nothing to fit: the project has no located data yet.")); return; }
    const beta = (-(sel.cameraAzimuthDeg || 0) * Math.PI) / 180, cb = Math.cos(beta), sb = Math.sin(beta);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [E, N] of pts) { const u = E * cb - N * sb, v = -(E * sb + N * cb); if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; // the box's middle, back to world (the inverse of the rotation above)
    const centreWorld = { x: um * cb - vm * sb, y: -(um * sb + vm * cb) };
    if (keepScale && sel.fixedScale > 0) { startViewportRender(sel.themeId, sel.id, true, { fixedScale: sel.fixedScale, elementW: sel.w, elementH: sel.h, centreWorld }); return; } // #3371
    const frameWm = (sel.w / 96) * 0.0254, frameHm = (sel.h / 96) * 0.0254;
    const roundScaleFor = (U0, U1, V0, V1, fw = frameWm, fh = frameHm) => { const nd = Math.max(((U1 - U0) * 1.1) / fw, ((V1 - V0) * 1.1) / fh, 1); const mg = 10 ** Math.floor(Math.log10(nd)); return [1, 1.5, 2, 2.5, 5, 10].map((m) => Math.round(m * mg)) /* #2484 — the Scale list's steps, so a fitted scale can be picked again by name */.find((n) => n >= nd); };
    const scale = roundScaleFor(u0, u1, v0, v1);
    // TASKS.csv #2737 (split from #2305) — the holes run across the frame's long side the other way (north-south in a landscape frame): the
    // scale the frame would take turned (its width and height swapped), offered under the button when it is finer
    const turnedScale = roundScaleFor(u0, u1, v0, v1, frameHm, frameWm);
    // #2304 — the scale the drilled holes alone would take: the assumed ones widen the frame only when it is smaller
    let scaleDrilled = scale;
    if (assumedIds.size && ptsDrilled.length && ptsDrilled.length < pts.length) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [E, N] of ptsDrilled) { const u = E * cb - N * sb, v = -(E * sb + N * cb); if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; }
      scaleDrilled = roundScaleFor(a0, a1, b0, b1);
    }
    // TASKS.csv #2132 (review #2013, Woodjam) — what was fitted, kept on the viewport and shown under the Fit button while the scale is the
    // fitted one: 534 district collars with no survey and no azimuth / dip (drawn as assumed vertical holes since #2014) took the fit to
    // 1:500,000 with the 10 drilled holes as specks, and nothing said why. (A notice would be cleared by the refresh re-selecting the frame.)
    const nHoles = (fitCollars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y)).length;
    const assumed = (fitCollars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y) && assumedIds.has(c.hole_id)).length;
    const patch = { fixedScale: scale, trueScale: true, fitInfo: nHoles ? { scale, holes: nHoles, assumed, ...(only ? { of: holeSet.all } : {}), ...(allHoles && holeSet.ids ? { allHoles: true, hidden: holeSet.all - holeSet.shown } : {}) /* #3371 */, ...(assumed && scaleDrilled < scale ? { drilledScale: scaleDrilled } : {}), ...(turnedScale < scale ? { turnedScale } : {}) } : null, fitAzimuth: sel.cameraAzimuthDeg || 0, fitFrom: sel.capturedAt || 0, fitPass: pass }; // drilledScale: #2304; turnedScale: #2737; fit*: #3018
    setElements((els) => els.map((el) => (el.id === sel.id ? { ...el, ...patch } : el))); // by id: a second fit may run while another element is selected (#3018)
    startViewportRender(sel.themeId, sel.id, true, { fixedScale: scale, elementW: sel.w, elementH: sel.h, centreWorld });
  };
  // #3018 — a fitted capture came back: at the azimuth Fit assumed, the fit stands; at another one (the camera was turned since the last
  // capture), fit once more with the azimuth the capture was taken at. Once only: the flags are cleared either way.
  useEffect(() => {
    const due = elements.filter((el) => el.type === "viewport" && el.fitAzimuth != null && (el.capturedAt || 0) !== el.fitFrom);
    if (!due.length) return;
    const turn = (a, b) => { const d = Math.abs(((((a || 0) - (b || 0)) % 360) + 540) % 360 - 180); return d; };
    setElementsQuietly((els) => els.map((el) => (due.some((d) => d.id === el.id) ? { ...el, fitAzimuth: undefined, fitFrom: undefined, fitPass: undefined } : el))); // #3960
    for (const el of due) if ((el.fitPass || 1) < 2 && turn(el.cameraAzimuthDeg, el.fitAzimuth) > 0.5) fitViewport({ ...el, fitAzimuth: undefined }, { pass: 2, allHoles: !!el.fitInfo?.allHoles /* #3371 */ });
  }, [elements]); // fitViewport reads the project data of this render
  // TASKS.csv #906 — a resize handle was pressed (see Handles / the resize branch of the drag effect above)
  const onResizeStart = (e, el, handle) => {
    setSelected(el.id);
    setMultiSelected(new Set());
    const rect = pageRef.current.getBoundingClientRect();
    const z = zoomRef.current; // #909
    const px = (e.clientX - rect.left) / z, py = (e.clientY - rect.top) / z;
    const box = e.currentTarget.parentElement?.getBoundingClientRect();
    const w0 = el.w ?? (box ? box.width / z : 100), h0 = el.h ?? (box ? box.height / z : 0);
    let arrow = null;
    if (el.type === "arrow") { // the tail's page position: it stays put while the tip is dragged
      const rad = (el.angle * Math.PI) / 180, ax = Math.cos(rad) * el.length, ay = Math.sin(rad) * el.length, pad = 12;
      arrow = { x: el.x + (ax < 0 ? Math.abs(ax) + pad : pad), y: el.y + (ay < 0 ? Math.abs(ay) + pad : pad) };
    }
    const g = dragGuide(el); // #910 — the edges snap to the same lines (x / y of the box itself are the element's)
    dragState.current = { resize: handle, id: el.id, startX: px, startY: py, x0: el.x, y0: el.y, w0, h0, lockAspect: ASPECT_LOCKED.has(el.type) || e.shiftKey, widthOnly: WIDTH_ONLY.has(el.type) && !(el.type === "legend" && handle.includes("s")) /* #3395 — a legend's height */, arrow, guide: g };
  };
  // TASKS.csv #3965 (Matt: "when I resize the view it creates a white frame around the previous view") — a 3D view frame resized with its
  // handles (Shift too) or by typing W / H is captured again at its new size, at its scale and centre (resizeRecaptureOpts), once the size
  // settles: when the handle is let go, or a moment after the typed size (the arrow keys step it). Undo puts back the size and the picture
  // together, so nothing is asked then; a project saved with a resized frame is not captured on opening (its picture covers the frame).
  const [recaptureAsk, setRecaptureAsk] = useState(null); // { id, delay, seq }
  const askRecapture = (id, delay) => setRecaptureAsk({ id, delay, seq: Math.random() });
  const now = useRef(null); now.current = { elements, pending: viewportPendingRequest }; // read when the timer fires, not when it was set
  useEffect(() => {
    if (!recaptureAsk) return undefined;
    const t = setTimeout(() => {
      const el = now.current.elements.find((e) => e.id === recaptureAsk.id);
      if (dragState.current || now.current.pending || !frameResized(el) || el.refreshing) return;
      startViewportRender(el.themeId || null, el.id, el.trueScale, resizeRecaptureOpts(el));
    }, recaptureAsk.delay);
    return () => clearTimeout(t);
  }, [recaptureAsk]);
  // TASKS.csv #101 — derived (not stored) so it always reflects the bound viewport's LATEST scale.
  // Falls back to null (and the grid behaves exactly as before, mm-based) if nothing's bound, the
  // bound element was deleted, or that viewport hasn't been rendered yet (no worldHeightAtTarget/h
  // to compute a scale from).
  const boundViewportEl = gridBoundViewportId ? elements.find((el) => el.id === gridBoundViewportId && el.type === "viewport") : null;
  const metersPerPx = boundViewportEl ? metresPerPagePx(boundViewportEl) : null; // capH: #906
  const gridSnapPx = metersPerPx ? gridMeters / metersPerPx : gridMm * PX_PER_MM;
  // A bound viewport that gets deleted (or was never a viewport to begin with) shouldn't leave a
  // stale, silently-ignored id sitting in the picker — snap back to "None" so the UI stays truthful.
  useEffect(() => {
    if (gridBoundViewportId && !boundViewportEl) setGridBoundViewportId("");
  }, [gridBoundViewportId, boundViewportEl]);

  // Bound at the window level (not just on the page div) so a fast drag that outruns the cursor past
  // the page edge — or into the sidebar — doesn't leave dragState "stuck": mousemove/mouseup only
  // fired while the cursor stayed over .ge-main before, so releasing the button anywhere else left
  // the element following the cursor indefinitely until the next click landed back inside .ge-main.
  useEffect(() => {
    const snapPx = gridSnapPx;
    const onMove = (e) => {
      if (!dragState.current || !pageRef.current) return;
      const rect = pageRef.current.getBoundingClientRect();
      const z = zoomRef.current; // #909
      let x = (e.clientX - rect.left) / z - dragState.current.offX;
      let y = (e.clientY - rect.top) / z - dragState.current.offY;
      if (showGrid) { x = Math.round(x / snapPx) * snapPx; y = Math.round(y / snapPx) * snapPx; }
      // TASKS.csv #910 — smart guides (grid off; Alt drags freely): the dragged box's left / centre / right and top /
      // middle / bottom snap to the other elements' and the page's lines within 5 screen px
      const g = dragState.current.guide;
      if (g && !showGrid && !dragState.current.resize && !e.altKey) {
        const thr = 5 / z;
        const sx = snapToGuides([x + g.bx, x + g.bx + g.bw / 2, x + g.bx + g.bw], g.xs, thr);
        const sy = snapToGuides([y + g.by, y + g.by + g.bh / 2, y + g.by + g.bh], g.ys, thr);
        x += sx.delta; y += sy.delta;
        const next = [...(sx.at != null ? [{ axis: "x", at: sx.at }] : []), ...(sy.at != null ? [{ axis: "y", at: sy.at }] : [])];
        setGuides((p) => (p.length === next.length && p.every((q, i) => q.axis === next[i].axis && q.at === next[i].at) ? p : next));
      }
      x = Math.round(x); y = Math.round(y);
      // TASKS.csv #906 — a handle drag: the moving edge(s) follow the cursor (snapped to the grid when it is on); Shift,
      // or a type whose aspect is locked (an image, a logo), keeps the shape; an arrow's tip drag re-aims and re-lengthens
      // it around its tail. x / y / w are whole px; the height of an aspect-locked box is kept exact (#398: rounding it
      // would shift 1:1000 to 1:998).
      if (dragState.current.resize) {
        const d = dragState.current, hnd = d.resize;
        const px = (e.clientX - rect.left) / zoomRef.current, py = (e.clientY - rect.top) / zoomRef.current; // #909
        if (d.arrow) {
          const vx = px - d.arrow.x, vy = py - d.arrow.y;
          const length = Math.max(10, Math.hypot(vx, vy)), angle = (Math.atan2(vy, vx) * 180) / Math.PI;
          const ax = Math.cos((angle * Math.PI) / 180) * length, ay = Math.sin((angle * Math.PI) / 180) * length, pad = 12;
          const x1 = ax < 0 ? Math.abs(ax) + pad : pad, y1 = ay < 0 ? Math.abs(ay) + pad : pad;
          setElements((els) => els.map((el) => el.id === d.id ? { ...el, length: Math.round(length), angle: Math.round(angle * 10) / 10, x: Math.round(d.arrow.x - x1), y: Math.round(d.arrow.y - y1) } : el));
          return;
        }
        const dx = px - d.startX, dy = py - d.startY, minW = 20, minH = 20;
        // #910 — with the grid off a moving edge snaps to the smart guides instead (Alt: freely)
        const hits = [];
        const guideSnap = (v, axis) => {
          if (!d.guide || e.altKey) return v;
          const r = snapToGuides([v], axis === "x" ? d.guide.xs : d.guide.ys, 5 / zoomRef.current);
          if (r.at != null) hits.push({ axis, at: r.at });
          return v + r.delta;
        };
        const snapX = (v) => (showGrid ? Math.round(v / snapPx) * snapPx : guideSnap(v, "x"));
        const snapY = (v) => (showGrid ? Math.round(v / snapPx) * snapPx : guideSnap(v, "y"));
        let x = d.x0, y = d.y0, w = d.w0, h = d.h0;
        if (hnd.includes("e")) w = Math.max(minW, snapX(d.x0 + d.w0 + dx) - d.x0);
        if (hnd.includes("w")) { const nx = Math.min(snapX(d.x0 + dx), d.x0 + d.w0 - minW); w = d.x0 + d.w0 - nx; x = nx; }
        if (!d.widthOnly) {
          if (hnd.includes("s")) h = Math.max(minH, snapY(d.y0 + d.h0 + dy) - d.y0);
          if (hnd.includes("n")) { const ny = Math.min(snapY(d.y0 + dy), d.y0 + d.h0 - minH); h = d.y0 + d.h0 - ny; y = ny; }
          if (d.lockAspect && d.h0 > 0) {
            const a = d.w0 / d.h0;
            const byW = hnd === "e" || hnd === "w" || (hnd !== "n" && hnd !== "s" && Math.abs(dx) >= Math.abs(dy)); // the dominant delta wins on a corner
            if (byW) h = w / a; else w = h * a;
            if (hnd.includes("w")) x = d.x0 + d.w0 - w;
            if (hnd.includes("n")) y = d.y0 + d.h0 - h;
          }
        }
        if (!showGrid) setGuides(d.lockAspect ? [] : hits); // an aspect-locked box moves the other edge too: no line to show
        const hOut = d.widthOnly ? {} : { h: d.lockAspect ? Math.round(h * 100) / 100 : Math.round(h) };
        setElements((els) => els.map((el) => el.id === d.id ? { ...el, x: Math.round(x), y: Math.round(y), w: Math.round(w), ...hOut } : el));
        return;
      }
      const { id, groupOrigin } = dragState.current;
      if (groupOrigin) {
        // Multi-element drag (started on a member of a >1 Ctrl+click selection): move every selected
        // element by the same delta the primary (grabbed) element moved, so the group's relative
        // layout is preserved rather than everything collapsing onto the cursor.
        const origin = groupOrigin.get(id);
        const dx = x - origin.x, dy = y - origin.y;
        setElements((els) => els.map((el) => groupOrigin.has(el.id) ? { ...el, x: groupOrigin.get(el.id).x + dx, y: groupOrigin.get(el.id).y + dy } : el));
      } else {
        setElements((els) => els.map((el) => el.id === id ? { ...el, x, y } : el));
      }
    };
    const onUp = () => { const d = dragState.current; dragState.current = null; setGuides([]); if (d?.resize) askRecapture(d.id, 120); }; // #3965
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    // TASKS.csv #207 — same "OS steals input mid-drag" safety net as SidebarResizeHandle.jsx (a
    // screenshot tool/Alt-Tab/notification stealing window focus mid-drag could otherwise leave an
    // element following the cursor indefinitely, same failure mode the comment above already fixed
    // for "released outside .ge-main" — this covers "released outside the window/app entirely").
    window.addEventListener("blur", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); window.removeEventListener("blur", onUp); };
  }, [showGrid, gridSnapPx]);

  const addElement = (type) => {
    undoCheckpoint?.(); // #3184
    const id = `${type}_${Date.now()}`;
    const base = { id, type, x: 100, y: 100 };
    if (type === "text") base.text = "Text", base.w = 200;
    if (type === "titleblock") { const tbSpot = titleBlockSpot(pageFormatOf(activePage), { credit: !!credits, creditText: credits }); Object.assign(base, newTitleBlock(id, tbSpot.x, tbSpot.y, { credit: !!credits, creditText: credits, shared: sharedTitleRows(layoutPages.map((pg) => (pg.id === activeLayoutPageId ? { ...pg, elements } : pg))) /* TASKS.csv #3714 */ }));
      // TASKS.csv #3868 (1) - the corner is the default; with something already there (a plan's key and captions) it takes the page's free spot like the other inserts
      const tbH = titleBlockHeight({ credit: !!credits, creditText: credits, w: base.w }); if (!spotIsFree(elements, base, base.w, tbH)) { const fs = freeSpot(elements, base.w, tbH, A4); if (spotIsFree(elements, fs, base.w, tbH)) Object.assign(base, fs); } } // #3658 — above the credit, inside the page margin, as tall as its wrapped Data row // #3591 — a Data row when the project has a credit // TASKS.csv #1868 — bottom right
    if (type === "logo") logoInput.current.click();
    if (type === "scale") { base.meters = 100; base.pxPerMeter = DEFAULT_PX_PER_METER; Object.assign(base, insertScaleBar(base, elements, selected)); if (!base.boundTo) Object.assign(base, freeSpot(elements, 260, 50, A4)); /* #2135 */ base.y = Math.min(base.y, A4.h - 50); } // #1635 — bound to the selected / only view
    if (type === "north") { // TASKS.csv #1632 — tied to the selected view, else the page's only view with a camera azimuth
      const views = elements.filter((el) => el.type === "viewport" && el.cameraAzimuthDeg != null);
      const vp = views.find((v) => v.id === selected) || (views.length === 1 ? views[0] : null);
      if (vp) { base.boundTo = vp.id; base.rotation = northRotationOf(vp); }
    }
    if (type === "text" || type === "north") Object.assign(base, freeSpot(elements, type === "text" ? 200 : 60, type === "text" ? 40 : 80, A4)); // #1484
    if (type === "legend") {
      // TASKS.csv #1224 — what the 3D view shows now, bound to the page's viewport if there is just one: a stock row on a printed figure says nothing true
      const only = elements.filter((el) => el.type === "viewport");
      const { groups: newGroups, items } = legendFromView(viewerUiState || {}, { frameHoles: only.length === 1 ? holesInFrame(only[0], collars, frameTraces()) : null, frame: only.length === 1 ? frameTest(only[0]) : null, orders: projectCodeOrders(layoutPages, activeLayoutPageId, elements, null) /* #3130 */ }); // #1633; frame: #2134
      // the whole view can run off the page: Load from view brings the rest. #1482 — samples and grades first, and a line says what was left out
      const ranked = rankLegendGroups(items), kept = firstLegendGroups(ranked), left = legendGroupCount(ranked) - legendGroupCount(kept);
      if (newGroups.length) base.loadedGroups = newGroups.map((g) => g.label); // #3130 — its arrows record the order it is given
      base.items = items.length ? (left > 0 ? [...kept, [tr("+ {n} more group(s): Load from view adds them", { n: left }), null, { heading: true }]] : kept) : [["Item", "#55606e"]];
      // TASKS.csv #3419 — a page whose only map is one drill plan: the rows are the plan's own key, not the 3D View's (a copy, as a loaded legend is)
      const plans = elements.filter((el) => el.type === "drillplan");
      if (!only.length && plans.length === 1) {
        const pk = planKeyItems(drillPlanDrawing(plans[0], tableCollars || [], assays, assayElements, plannedHoles, planTraces(tableCollars || [], survey, project?.desurveyMethod), project?.desurveyMethod, project?.displayUnits));
        if (pk.length) { base.items = pk; delete base.loadedGroups; }
      }
      const viewports = elements.filter((el) => el.type === "viewport");
      if (viewports.length === 1) Object.assign(base, { boundViewportId: viewports[0].id, loadedItems: base.items, loadedCapturedAt: viewports[0].capturedAt || null }); // stamp: #2471
      const box = legendBoxSize(base.items); // #2869 — the size it draws at: a 220 px guess grew over the north arrow beside it
      Object.assign(base, freeSpot(elements, box.w, Math.min(A4.h - 80, box.h), A4)); // #1484
    }
    // TASKS.csv #19 — shapes/annotation
    if (type === "rect") { base.w = 180; base.h = 110; base.stroke = "#1a2028"; base.strokeWidth = 2; base.fill = "#ffffff"; base.fillOpacity = 0; }
    if (type === "arrow") { base.length = 140; base.angle = 0; base.stroke = "#1a2028"; base.strokeWidth = 2.5; }
    if (type === "callout") { base.text = "Note"; base.w = 180; base.fill = "#fff9e0"; base.stroke = "#c9a227"; }
    // TASKS.csv #1640 (review #1497, Lawyers) — the shapes too go into the page's free space (#1484 placed the views, text, north arrow and
    // legend): a rectangle, an arrow and a callout all landed at (100, 100), on each other and on the plan
    if (type === "rect" || type === "arrow" || type === "callout") Object.assign(base, freeSpot(elements, type === "arrow" ? base.length : base.w, type === "rect" ? base.h : type === "arrow" ? 30 : 60, A4));
    // TASKS.csv #911 — a drillhole collar table, live from the project's collars (static tables come from Best intercepts)
    if (type === "drillplan") { // TASKS.csv #1639 — every hole at a round scale
      Object.assign(base, { x: 60, y: 80, w: Math.min(760, A4.w - 120), h: Math.min(480, A4.h - 180), labels: "all", fontPt: 7, frameWidth: 1 });
      Object.assign(base, freeSpot(elements, base.w, base.h, A4)); // #2135 — it landed at (60, 80) over the views
      // TASKS.csv #3605 — with holes unchecked in the 3D View the new plan is of the checked ones (a switch in its pane shows them all)
      const vis = holeVisibilityNow(), chk = hiddenIn(collars, vis) > 0; if (chk) base.onlyChecked = true;
      Object.assign(base, fitDrillPlan([...checkedOnly(collars, vis), ...plannedAsCollars(plannedHoles)] /* #2259 */, base.w, base.h, SCALE_PRESETS, planTraces(collars, survey, project?.desurveyMethod) /* #3367 */) || { scale: 10000, centre: { x: 0, y: 0 } });
    }
    if (type === "samplestable") { type = "table"; base.type = "table"; base.source = "samples"; base.title = "Surface samples"; base.w = 460; base.fontPt = 7; base.maxRows = 25; base.frameWidth = 1; base.symbol = (assayElements || []).map((a) => a.symbol).find((sy) => (surfaceElements || []).some((e) => e.symbol === sy)) || surfaceElements[0]?.symbol || ""; /* TASKS.csv #3868 (6) — the project's own assayed element first (Au on a gold project), not the first by alphabet */ Object.assign(base, freeSpot(elements, 460, 25 * 16 + 60, A4)); } // TASKS.csv #1869
    else if (type === "table") { base.source = "collars"; base.title = "Drillhole collars"; base.w = 520; base.fontPt = 7; Object.assign(base, placeCollarTable(elements, A4, { w: 520, fontPt: 7, total: collars.length })); /* #1638 fits the sheet; #2135 free space */ base.frameWidth = 1; const f = defaultCollarTableFields(collars); if (f.length) base.extraCols = f; /* #2717 — the hole type, when there is one */ }
    // TASKS.csv #2302 (review #2174) — a drill plan ties the page's starter scale bar as a snapshot does (#1320): a '100 m' bar at 1:2,380 stood
    // beside a 1:20,000 plan
    // TASKS.csv #2144 — a new text-bearing element takes the page's typeface (the one most of its elements use)
    if (LAYOUT_FONT_TYPES.has(base.type)) { const pf = pageFont(elements); if (pf && pf !== LAYOUT_DEFAULT_FONT) base.fontFamily = pf; }
    if (type !== "logo") setElements((els) => (type === "drillplan" ? tieStarterFurniture([...els, base], base) : base.type === "table" ? dropIdleStarterMapFurniture([...els, base]).els /* #3863 */ : [...els, base]));
    if (base.type === "table" && dropIdleStarterMapFurniture([...elements, base]).dropped.length) setExportNote({ text: tr("No map here: the starter scale bar and north arrow were removed (Undo restores them).") /* #4292 (9) — shorter: it ran past the window's edge */, error: false });
    setSelected(type !== "logo" ? id : null);
  };
  // TASKS.csv #3912 (redesign P9) — a one-click sheet: a new page, on the open page's paper, laid out by lib/layoutSheets.js from what the
  // project holds (the store's addLayoutPages adds the data credit and opens it). The plan's key is read from the plan it lays out, then the
  // plan is laid out again beside a legend that wide.
  const sheetSrc = useMemo(() => sheetSources(layoutPages), [layoutPages]);
  // #3932 — what each sheet needs, said to an AI app (English: it goes to the app, not on screen)
  const SHEET_NEEDS = { plan: "There is no hole to show on a plan map.", section: "No section picture is in Layout yet: open a section in GeoStrix and press Snapshot in its window first.", log: "No strip log is in Layout yet: open a hole's strip log in GeoStrix and press Add to Layout first.", intercepts: "No Best intercepts table is in Layout yet: add_best_intercepts makes one." };
  const makeSheet = (kind) => {
    const fmt = activePage?.format || null, stamp = Date.now();
    let res = null, name = "";
    const logo = [elements, ...layoutPages.map((p) => p.elements || [])].flat().find((e) => e.type === "logo" && e.src)?.src || null; // #5705: one the user has set
    if (kind === "plan") {
      const vis = holeVisibilityNow(), onlyChecked = hiddenIn(collars, vis) > 0, traces = planTraces(collars, survey, project?.desurveyMethod);
      const args = { format: fmt, credit: credits, collars: [...checkedOnly(collars, vis), ...plannedAsCollars(plannedHoles)], traces, presets: SCALE_PRESETS, stamp, onlyChecked, framed: 2 /* #5705 */, results: planResultsChoice(viewerUiState), logo, projectName: projectTitleOf(project) };
      const first = planSheet(args), plan = first?.elements.find((e) => e.type === "drillplan");
      // #5705 — the key needs no names placed: without them the plan is drawn once, on the page
      const drawing = plan ? drillPlanDrawing({ ...plan, labels: "none" }, tableCollars || [], assays, assayElements, plannedHoles, planTraces(tableCollars || [], survey, project?.desurveyMethod), project?.desurveyMethod, project?.displayUnits, sectionSource) : null;
      const key = drawing ? planKeyItems(drawing) : [];
      // #5705 — the holes' own key, then the classes of the results the plan marks
      const holeKey = [...(key.length ? key : PLAIN_PLAN_KEY), ...(drawing ? planSheetItems(plan, drawing, assays, assayElements, project?.displayUnits) : [])];
      res = (plan && planSheet({ ...args, legendItems: holeKey })) || first;
      // TASKS.csv #5247 — the visible map layers and boundaries under the holes, each with its legend entries ahead of the holes' key; the legend's width sets the frame, so the layers the frame holds are listed again
      // for the frame it ends up with (twice at most: a key that narrows or widens it moves the edge a little)
      if (res && (visibleMapLayers(mapLayers).length || visibleBoundaries(boundaries).length)) {
        const sig = (L) => JSON.stringify([L.mapIds, L.boundaryIds, L.groups]);
        let cur = res, last = null;
        for (let pass = 0; pass < 3; pass++) {
          const pl = cur.elements.find((e) => e.type === "drillplan"), L = planLayerLegend({ mapLayers, boundaries, rect: planWorldRect(pl) });
          if (!L.groups.length) break;
          if (last && sig(last) === sig(L)) break;
          last = L;
          cur = planSheet({ ...args, legendItems: legendGroupsToItems(capLegendGroups([...L.groups, { label: "Drillholes", items: holeKey }], 12)), layers: { mapIds: L.mapIds, boundaryIds: L.boundaryIds } }) || cur;
        }
        if (last) res = cur;
      }
      name = tr("Plan map");
    }
    if (kind === "section") { res = sectionSheet({ format: fmt, credit: credits, source: sheetSrc.section, presets: SCALE_PRESETS, stamp, framed: 2, logo, projectName: projectTitleOf(project) }); name = tr("Cross-section"); }
    if (kind === "log") { res = logSheet({ format: { ...pageFormatOf(activePage), orientation: "portrait" }, credit: credits, source: sheetSrc.log, stamp, end: sheetSrc.logEnd /* #4268 — the first page and what it leaves out */ }); name = tr("Hole log"); if (res) res.format = { ...pageFormatOf(activePage), orientation: "portrait" }; }
    if (kind === "intercepts") { res = interceptsSheet({ format: fmt, credit: credits, source: sheetSrc.intercepts, stamp, more: sheetSrc.interceptsMore /* #4268 */, moreText: (n) => tr("… and {n} more intercept(s), not shown on this sheet", { n }) }); name = tr("Intercepts table"); }
    if (!res) { setExportNote({ text: tr("Nothing to lay out for this sheet yet."), error: true }); return { ok: false, error: SHEET_NEEDS[kind] || "Nothing to lay out for this sheet yet." }; }
    undoCheckpoint?.();
    // TASKS.csv #4281 — a cross-section copy whose text would print under 6.5 pt is taken again at the sheet's width by its section window (as the
    // pane's button does; its new picture replaces the copy on the page added just below); the window being closed leaves the pane's advice
    const pic = kind === "section" ? res.elements.find((e) => e.type === "image" && !e.figure /* #5705: a sheet's own drawing asks nothing of the window */) : null, pt = pic ? sectionTextPt(pic) : null;
    // TASKS.csv #4612 — a tall section left the frame's width half empty: its window draws the wider strip that fills it at the same round scale (and
    // the text for that width); with the window closed the sheet stays as it was laid out
    if (pic?.sectionTabId && res.widen) sendSectionResnap({ tabId: pic.sectionTabId, elementId: pic.id, textFactor: sectionTextFactor({ w: res.widen.w }), stripWorldWidthM: res.widen.worldWidthM });
    else if (pic?.sectionTabId && pt != null && pt < 6.5) sendSectionResnap({ tabId: pic.sectionTabId, elementId: pic.id, textFactor: sectionTextRequest(pic) });
    const ids = addPagesOnPaper(addLayoutPages, setLayoutPageFormat, [{ name, elements: res.elements, sheet: { kind, stamp, ...(kind === "plan" || kind === "section" ? { frame: 2 } : {}), ...(kind === "log" && sheetSrc.logEnd != null ? { end: sheetSrc.logEnd } : {}) } /* #4305 — for a refit to new paper */ }], res.format || fmt); // a hole log: portrait
    return { ok: true, name, ids }; // #3932 — for an AI app's make_sheet
  };
  // TASKS.csv #3932 — an AI app's make_sheet (lib/mcpActions.js, only while 'Allow AI apps to make changes' is on): the same sheet as the button, its result handed back
  useModuleAction(["mcp-make-sheet"], (_a, p) => { let r; try { r = ["plan", "section", "log", "intercepts"].includes(p?.kind) ? makeSheet(p.kind) : { ok: false, error: "Unknown sheet." }; } catch { r = { ok: false, error: "The sheet could not be made." }; } p?.reply?.(r); });
  // TASKS.csv #3912 — Text, North arrow, Scale bar, Legend, Title block and Collar table under one Add button (the Basic ribbon's nine); Logo and
  // Samples table in its menu with All tools
  const basicToolsOn = useUiMode()?.mode === "simple";
  const [addMenu, setAddMenu] = useState(null); // the Add button's box while its menu is open
  // TASKS.csv #3969 — the Add menu closes on a press elsewhere, on Escape and when a dialog opens (it closed on the first two only); its own
  // button counts as inside, so pressing it again closes it
  useDismiss(!!addMenu, (n) => !!n?.closest?.('[data-add-menu], [aria-expanded="true"]'), () => setAddMenu(null));
  const addItems = [["text", "Text"], ["north", "North arrow"], ["scale", "Scale bar"], ["legend", "Legend"], ["titleblock", "Title block"], ["table", "Collar table"], ...(basicToolsOn ? [] : [["logo", "Logo"], ...((surfaceSamples || []).length ? [["samplestable", "Samples table"]] : [])])];

  // TASKS.csv #19 — freehand pen. Toggled on from the palette; the next mousedown-drag on the page
  // captures points (in page-relative px, same coordinate space as every other element's x/y — the
  // page is CSS-scaled by the zoom since #909, so clientX/Y minus the page's origin is divided by it)
  // until mouseup, then commits a single "freehand" element and turns the tool back off — a one-shot
  // draw, not a persistent mode, so it can't be left on by accident.
  const startFreehand = (e) => {
    if (!freehandTool) return;
    freehandDrawing.current = true;
    const rect = pageRef.current.getBoundingClientRect();
    const first = [(e.clientX - rect.left) / zoomRef.current, (e.clientY - rect.top) / zoomRef.current]; // / zoom: #909
    freehandPointsRef.current = [first];
    setFreehandPoints([first]);
  };
  useEffect(() => {
    if (!freehandTool) return;
    const onMove = (e) => {
      if (!freehandDrawing.current || !pageRef.current) return;
      const rect = pageRef.current.getBoundingClientRect();
      freehandPointsRef.current = [...freehandPointsRef.current, [(e.clientX - rect.left) / zoomRef.current, (e.clientY - rect.top) / zoomRef.current]]; // / zoom: #909
      setFreehandPoints(freehandPointsRef.current);
    };
    const onUp = () => {
      if (!freehandDrawing.current) return;
      freehandDrawing.current = false;
      const pts = freehandPointsRef.current;
      freehandPointsRef.current = [];
      if (pts.length >= 2) {
        const { min: minX } = minMax(pts.map((p) => p[0]));
        const { min: minY } = minMax(pts.map((p) => p[1]));
        const id = `freehand_${Date.now()}`;
        const rel = pts.map(([x, y]) => [x - minX, y - minY]);
        setElements((els) => [...els, { id, type: "freehand", x: minX, y: minY, points: rel, stroke: "#1a2028", strokeWidth: 2 }]);
        setSelected(id);
      }
      setFreehandPoints([]);
      setFreehandTool(false);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    // TASKS.csv #207 — same "OS steals input mid-drag" safety net as the element-drag effect above:
    // without this, losing window focus mid-stroke (screenshot tool, Alt-Tab) would leave
    // freehandDrawing/freehandTool stuck true forever with nothing left to commit or cancel it.
    // Treated the same as a real mouseup (commit whatever's been drawn so far) rather than discarding
    // it, since that's the existing onUp behavior for an early release too.
    window.addEventListener("blur", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); window.removeEventListener("blur", onUp); };
  }, [freehandTool]);

  // Bug fix (user report — see PromptModal.jsx's header comment): window.prompt() doesn't reliably
  // work in Electron's renderer, so both "name this" flows below used it silently failed to appear.
  const [promptState, setPromptState] = useState(null); // { title, defaultValue, onSubmit } | null
  const askPrompt = (title, defaultValue, onSubmit) => setPromptState({ title, defaultValue: defaultValue || "", onSubmit });

  const saveAsTemplate = () => {
    askPrompt(tr("Template name?"), "", (name) => { // #1868 — the prompt's title was not translated
      if (!name || !name.trim()) return;
      // #1868 / #1487 — with its paper size and orientation, and without this project's snapshots (templateElements)
      const t = templateElements(elements);
      addLayoutTemplate(name.trim(), t.elements, pageFormat);
      setTemplatesOpen(true);
      setTemplateMsg(t.dropped || t.cleared ? tr("Saved the template \"{name}\" in this project: the page's layout without this project's pictures ({d} snapshot(s) left out, {v} viewport(s) kept as empty frames to refresh).", { name: name.trim(), d: t.dropped, v: t.cleared }) : tr("Saved the template \"{name}\" in this project.", { name: name.trim() }));
    });
  };
  // TASKS.csv #1487 — a project template kept on this computer, for every project
  const [computerTplKey, setComputerTplKey] = useState(0);
  const keepOnComputer = async (tpl) => {
    const r = await keepTemplateOnComputer(tpl);
    if (!r.ok) { setTemplateMsg(r.error); return; }
    setTemplateMsg(r.replaced ? tr("Replaced the template \"{name}\" on this computer: every project now offers this version.", { name: tpl.name }) : tr("Kept the template \"{name}\" on this computer: every project offers it now.", { name: tpl.name }));
    setComputerTplKey((k) => k + 1);
  };
  const loadTemplate = async (tpl) => {
    if (elements.length && !await askConfirm(tr("Replace the current page with \"{name}\"? (Ctrl+Z undoes this.)", { name: tr(tpl.name) }))) return; // #1487 — layoutPages are in the undo history
    if (tpl.format) setLayoutPageFormat(activeLayoutPageId, tpl.format); // #1868 — a template keeps its paper size and orientation
    if (tpl.stock) { setElements(stockTemplateElements(tpl, Date.now(), { credit: !!credits, creditText: credits, shared: sharedTitleRows(layoutPages) /* #3714 */ })); setSelected(null); setTemplatesOpen(false); return; } // #1868 — a starter template
    const idMap = new Map(tpl.elements.map((el) => [el.id, `${el.type}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`]));
    setElements(relinkCopies(furnitureOfOnePictureReset(tpl.elements).map((el) => ({ ...el, id: idMap.get(el.id) || el.id })), idMap, true)); // #924; #3709 — a template saved before keeps no picture's bar, label or legend
    setSelected(null);
    setTemplatesOpen(false);
  };

  // TASKS.csv #1868 — a template as a small file, so next year's report starts from it in another project
  const [templateMsg, setTemplateMsg] = useState(null);
  const exportTemplate = (tpl) => saveFile({ suggestedName: `${String(tpl.name).replace(/[^\w.-]+/g, "_").slice(0, 60) || "template"}.geostrix-layout.json`, filters: [{ name: "GeoStrix layout template", extensions: ["json"] }], content: templateFile(tpl) });
  const onTemplateFile = (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    if (f.size > 25 * 1024 * 1024) { setTemplateMsg(tr("That file is too large for a layout template.")); return; }
    f.text().then((text) => {
      try {
        const t = parseTemplateFile(text, f.name.replace(/\.(geostrix-layout\.)?json$/i, ""));
        addLayoutTemplate(t.name, t.elements, t.format);
        setTemplateMsg(t.dropped ? tr("Imported the template \"{name}\" ({n} element(s)); {d} element(s) it could not use were left out.", { name: t.name, n: t.elements.length, d: t.dropped }) : tr("Imported the template \"{name}\" ({n} element(s)).", { name: t.name, n: t.elements.length }));
      } catch (err) { setTemplateMsg(failure(tr("Couldn't import the template."), err, f.name)); }
    });
  };
  const onLogoFile = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    // TASKS.csv #2143 — the new logo is selected, like every other insert (the sidebar kept editing the previous element)
    reader.onload = () => { const id = `logo_${Date.now()}`; setElements((els) => [...els, { id, type: "logo", ...freeSpot(els, 160, 80, A4) /* #1484 */, src: reader.result, w: 160 }]); setSelected(id); setMultiSelected(new Set()); };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const updateSelected = (patch) => setElements((els) => els.map((el) => el.id === selected ? { ...el, ...patch } : el));
  // TASKS.csv #3130 — a legend loaded from a view (it knows its groups) records the order its rows were moved into, for every legend of
  // the project to take on its next 'Load from view'; a hand-made legend records nothing
  // TASKS.csv #3959 — a legend's column count (undefined: Auto), from the sidebar's buttons or the bar on the sheet; as the select did (#3395),
  // turning the box on with a bound 3D view loads that view's codes in full, so the box decides what shows
  const setLegendColsFor = (el, v) => {
    const was = isLegendBox(el);
    setElements((els) => els.map((x) => (x.id === el.id ? { ...x, legendCols: v } : x)));
    if (!was && v && el.codesPerLayer == null && elements.some((e) => e.id === el.boundViewportId && e.type === "viewport")) syncLegendFromView(el.id, { perGroup: "all" });
  };
  // TASKS.csv #3959 part B — 'Split into one legend per group': each group its own legend, bound to the same view, side by side (one undo step);
  // 'Join legends': the legends bound to the same view on this page become one again, in reading order
  const splitSelectedLegend = () => {
    const el = elements.find((e) => e.id === selected);
    const obstacles = elements.filter((e) => e.id !== el?.id).map(elementBox); // part C: the parts go clear of the section, the title block ...
    const parts = el && splitLegendByGroup(el, { pageW: pagePx(pageFormat).w, pageH: pagePx(pageFormat).h, size: legendBoxSize, newId: (i) => `legend_${Date.now()}_${i}`, obstacles });
    if (!parts) return;
    setElements((els) => els.flatMap((x) => (x.id === el.id ? parts : [x])));
    setSyncNotice(tr("Split into {n} legends, one per group: each one is moved, sized and loaded from its view on its own.", { n: parts.length }));
  };
  // TASKS.csv #3959 part C — drag and drop of a legend's rows (a heading takes its whole group), in the sidebar list and on the sheet;
  // one element edit, so one undo step; the set code order (#3130) follows the new order as the arrows' did
  const legendDrag = useRef(null);
  const [legendDropAt, setLegendDropAt] = useState(null);
  const moveLegendRowOf = (el, from, to) => {
    setLegendDropAt(null);
    if (!el || from == null) return;
    const items = moveLegendRow(el.items, from, to);
    if (items === el.items) return;
    setElements((els) => els.map((x) => (x.id === el.id ? { ...x, items, ...keptOrder(x, items) } : x)));
  };
  const joinSelectedLegend = () => {
    const el = elements.find((e) => e.id === selected);
    const kin = el?.boundViewportId ? elements.filter((e) => e.type === "legend" && e.boundViewportId === el.boundViewportId) : [];
    const r = joinLegends(kin);
    if (!r) return;
    const gone = new Set(r.removed);
    setElements((els) => els.filter((x) => !gone.has(x.id)).map((x) => (x.id === r.joined.id ? r.joined : x)));
    setSelected(r.joined.id);
    setSyncNotice(tr("Joined {n} legends into one.", { n: kin.length }));
  };
  const keptOrder = (legend, items) => (legend?.loadedGroups?.length ? { codeOrder: { ...(legend.codeOrder || {}), ...groupOrdersFromItems(items, legend.loadedGroups.length === 1 ? legend.loadedGroups[0] : null) } } : {});
  // Deleting a viewport/section also drops any scale bar bound to it (an orphaned bar with no view to
  // describe would just be confusing) and un-binds any legend that was reading lithologies from it
  // (the legend itself stays — just reverts to a plain manually-editable one). Generalized to a set of
  // ids (not just the single `selected`) so the Delete-key shortcut can remove an entire Ctrl+click
  // multi-selection in one go, with the same bound-element cleanup applied per deleted id.
  const removeElementsByIds = (ids) => {
    const idSet = ids instanceof Set ? ids : new Set(ids);
    if (!idSet.size) return;
    setElements((els) => els
      .filter((el) => !idSet.has(el.id) && !idSet.has(el.boundTo))
      .map((el) => idSet.has(el.boundViewportId) ? { ...el, boundViewportId: null } : el));
    setSelected(null);
    setMultiSelected(new Set());
  };
  const removeSelected = () => removeElementsByIds(multiSelected.size > 1 ? multiSelected : (selected ? [selected] : []));

  // User request: "delete key to delete the selected item[s]". Deletes the whole Ctrl+click
  // multi-selection when there is one, else the single selected element — same target resolution
  // removeSelected() above uses, so this is just wiring a key to the existing action. Skipped while
  // focus is in a text input/textarea/contentEditable (a page-title or callout text field, an element's
  // sidebar name field, etc.) so Backspace still edits text as expected instead of deleting the element.
  // TASKS.csv #909 — QGIS's item tools: z-order, duplicate (Ctrl+D), nudge with the arrow keys (1 mm, Shift 10 mm),
  // lock, align / distribute a multi-selection. Boxes for aligning are measured on the page (data-el-id), so a text
  // whose height is its content's, or a rotated viewport, aligns by what is drawn.
  const selectionIds = () => (multiSelected.size > 1 ? [...multiSelected] : selected ? [selected] : []);
  const reorderSelected = (where) => setElements((els) => {
    const i = els.findIndex((e) => e.id === selected);
    if (i < 0) return els;
    const copy = els.slice(); const [el] = copy.splice(i, 1);
    return where === "front" ? [...copy, el] : [el, ...copy];
  });
  const duplicateSelected = () => {
    const ids = selectionIds();
    if (!ids.length) return;
    undoCheckpoint?.(); // #3184
    const src = elements.filter((e) => ids.includes(e.id));
    const { dx, dy } = copyOffset(src, A4, Math.round(5 * PX_PER_MM)); // #2715 — back onto the sheet at its right / bottom edge
    const idMap = new Map(ids.map((id) => [id, `${(elements.find((e) => e.id === id) || {}).type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`]));
    const copies = relinkCopies(src.map((e) => ({ ...e, id: idMap.get(e.id), x: e.x + dx, y: e.y + dy, locked: false })), idMap, false); // #924
    setElements((els) => [...els, ...copies]);
    setSelected(copies[copies.length - 1].id);
    setMultiSelected(new Set(copies.length > 1 ? copies.map((c) => c.id) : []));
  };
  // TASKS.csv #1484 — Ctrl+C / Ctrl+V, also between pages (the clipboard is module-level: it outlives a page switch or a trip to
  // another tab). Pasted onto another page an element keeps its place; on the same page it lands 5 mm along, as Duplicate does.
  const copySelected = () => {
    const ids = selectionIds();
    if (!ids.length) return false;
    layoutClipboard = { pageId: activeLayoutPageId, els: JSON.parse(JSON.stringify(elements.filter((e) => ids.includes(e.id)))) };
    setSyncNotice(tr(ids.length === 1 ? "Copied 1 element: Ctrl+V pastes it on any page." : "Copied {n} elements: Ctrl+V pastes them on any page.", { n: ids.length }));
    return true;
  };
  const pasteClipboard = () => {
    if (!layoutClipboard?.els?.length) return false;
    undoCheckpoint?.(); // #3184
    const { dx, dy } = layoutClipboard.pageId === activeLayoutPageId ? copyOffset(layoutClipboard.els, A4, Math.round(5 * PX_PER_MM)) /* #2715 */ : { dx: 0, dy: 0 };
    const idMap = new Map(layoutClipboard.els.map((e) => [e.id, `${e.type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`]));
    const copies = relinkCopies(layoutClipboard.els.map((e) => ({ ...e, id: idMap.get(e.id), x: e.x + dx, y: e.y + dy, locked: false })), idMap, false); // #924
    setElements((els) => [...els, ...copies]);
    setSelected(copies[copies.length - 1].id);
    setMultiSelected(new Set(copies.length > 1 ? copies.map((c) => c.id) : []));
    return true;
  };
  const nudgeSelected = (dx, dy) => {
    const ids = new Set(selectionIds());
    if (!ids.size) return;
    // TASKS.csv #980 — to the nearest 0.1 mm, not the whole px: 1 mm is 3.78 px, and rounding to 4 px made ten 1 mm presses 10.58 mm
    const r = (v) => (Math.round((v * 10) / PX_PER_MM) / 10) * PX_PER_MM;
    setElements((els) => els.map((e) => (ids.has(e.id) && !e.locked ? { ...e, x: r(e.x + dx), y: r(e.y + dy) } : e)));
  };
  const boxOf = (id) => {
    const d = pageRef.current?.querySelector(`[data-el-id="${id}"]`);
    if (!d) return null;
    const pr = pageRef.current.getBoundingClientRect(), z = zoomRef.current;
    let r = d.getBoundingClientRect();
    // TASKS.csv #998 — a viewport's frame is drawn outside its box (#906): guides, margins and alignment measure the
    // drawn edge, so two framed views line up by their frames and a frame snapped to a margin sits on it
    const f = d.querySelector(":scope > [data-frame]");
    if (f) { const fr = f.getBoundingClientRect(); const L = Math.min(r.left, fr.left), T = Math.min(r.top, fr.top); r = { left: L, top: T, width: Math.max(r.right, fr.right) - L, height: Math.max(r.bottom, fr.bottom) - T }; }
    return { x: (r.left - pr.left) / z, y: (r.top - pr.top) / z, w: r.width / z, h: r.height / z };
  };
  const alignSelected = (how) => {
    const boxes = [...multiSelected].map((id) => ({ id, b: boxOf(id) })).filter((x) => x.b);
    if (boxes.length < 2) return;
    const L = Math.min(...boxes.map((x) => x.b.x)), R = Math.max(...boxes.map((x) => x.b.x + x.b.w)), T = Math.min(...boxes.map((x) => x.b.y)), B = Math.max(...boxes.map((x) => x.b.y + x.b.h));
    const moves = new Map(boxes.map((x) => [x.id, {
      dx: how === "left" ? L - x.b.x : how === "right" ? R - x.b.w - x.b.x : how === "hcentre" ? (L + R) / 2 - x.b.w / 2 - x.b.x : 0,
      dy: how === "top" ? T - x.b.y : how === "bottom" ? B - x.b.h - x.b.y : how === "vcentre" ? (T + B) / 2 - x.b.h / 2 - x.b.y : 0,
    }]));
    setElements((els) => els.map((e) => { const m = moves.get(e.id); return m && !e.locked ? { ...e, x: Math.round(e.x + m.dx), y: Math.round(e.y + m.dy) } : e; }));
  };
  const distributeSelected = (axis) => {
    const boxes = [...multiSelected].map((id) => ({ id, b: boxOf(id) })).filter((x) => x.b);
    if (boxes.length < 3) return;
    const k = axis === "h" ? "x" : "y", s = axis === "h" ? "w" : "h";
    boxes.sort((p, q) => p.b[k] - q.b[k]);
    const first = boxes[0].b[k], last = boxes[boxes.length - 1].b[k] + boxes[boxes.length - 1].b[s];
    const gap = (last - first - boxes.reduce((t, x) => t + x.b[s], 0)) / (boxes.length - 1);
    const moves = new Map(); let at = first;
    for (const x of boxes) { moves.set(x.id, at - x.b[k]); at += x.b[s] + gap; }
    setElements((els) => els.map((e) => { const d = moves.get(e.id); return d != null && !e.locked ? { ...e, [k]: Math.round(e[k] + d) } : e; }));
  };
  useEffect(() => {
    const onKeyDown = (e) => {
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) { if (selected) { e.preventDefault(); duplicateSelected(); } return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === "c" || e.key === "C")) { if (copySelected()) e.preventDefault(); return; } // #1484
      if ((e.ctrlKey || e.metaKey) && (e.key === "v" || e.key === "V")) { if (pasteClipboard()) e.preventDefault(); return; }
      if (e.key.startsWith("Arrow")) {
        if (!selected) return;
        e.preventDefault();
        const step = (e.shiftKey ? 10 : 1) * PX_PER_MM;
        nudgeSelected(e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0, e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0);
        return;
      }
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (multiSelected.size > 1) { e.preventDefault(); removeElementsByIds(multiSelected); }
      else if (selected) { e.preventDefault(); removeElementsByIds([selected]); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, multiSelected, elements, activeLayoutPageId]); // activeLayoutPageId: #1484
  // TASKS.csv #909 — dynamic text: {project} {date} {page} {pages} {pagename} {scale} in a title or text (QGIS's
  // expressions, the few a figure's title block needs); {scale} is the page's first fixed-scale viewport, else its
  // first true-scale one, else the approximate scale of the first viewport
  const activePageIndex = Math.max(0, layoutPages.findIndex((pg) => pg.id === activeLayoutPageId));
  const credits = useMemo(() => projectCredits(terrain, rasters, project?.dataCredit), [terrain, rasters, project?.dataCredit]); creditsRef.current = credits; // #3591 // TASKS.csv #949; dataCredit: #3496
  // TASKS.csv #3657 — a data credit that arrives after the page (a sample project sets it as it opens) lengthens the credit's box: the starter's scale bar and credit, still where a credit-less layout put them, move up to fit it
  useEffect(() => {
    if (!credits) return;
    const f = pageFormatOf(activePage);
    // TASKS.csv #3702 — a FUNCTIONAL update on the page's elements as they are when it runs: writing back this render's `elements` (and refitStarter's new objects for an unmoved north arrow made that every time)
    // dropped a strip log, section or Maps plan that the picture-adding effect had just put on the page
    setElementsQuietly((prev) => refitStarterOf(prev || [], f, f, credits, ""), { derived: true }); // TASKS.csv #3960 — not an undo step: it sat on top of a page delete, so Ctrl+Z undid it and not the delete
  }, [credits, activeLayoutPageId]);
  // TASKS.csv #1483 — a collar with no azimuth / dip of its own (Silvertip's) takes its shallowest survey station's, marked so
  useHoleVisibility(); // TASKS.csv #3605 — a plan that follows the checked holes redraws when they change
  const tableCollars = useMemo(() => collarsWithSurveyAttitude(collars, survey), [collars, survey]); // #1483 / #1771 / #2133 (lib/collarTable.js)
  const sectionSource = useMemo(() => planSectionSource(sections, bentSections), [sections, bentSections]); // #5705 — the section lines a framed plan shows
  const textCtx = useMemo(() => withPlanNotes({ ...textContextFor(elements, project, activePage, activePageIndex, layoutPages.length, tableCollars, credits), mapLayers, boundaries /* #5247 */, assays, assayElements /* #2473 — a drill plan coloured by grade */, surfaceSamples, surfaceElements, layers /* #1869 — the samples table; the holes without a collar */, plannedHoles /* #2259 */, survey, desurveyMethod: project?.desurveyMethod /* #3367 */, displayUnits: project?.displayUnits /* #3382 */, azimuthNorth: project?.azimuthNorth /* #4299 */, sectionSource /* #5705 */ }), [sectionSource, elements, project, activePage, activePageIndex, layoutPages.length, tableCollars, credits, assays, assayElements, surfaceSamples, surfaceElements, layers, plannedHoles, survey, mapLayers, boundaries]);

  // "Each viewport and cross section need an option to assign a scale bar to it" — previously there
  // was only ever ONE scale-bar element on a page (onSyncScaleBar found-or-created the single
  // `type === "scale"` element, full stop), so a page with two viewports/sections at different scales
  // had no way to give each its own correct bar. Now every scale element carries a `boundTo: elId`
  // back-reference; syncing a given viewport/section finds-or-creates the ONE scale element bound to
  // THAT element specifically, dropped just under it so it's obviously "this bar belongs to this
  // view". Legacy free-floating scale bars (no boundTo, added via the toolbar's plain "Add scale bar")
  // are left alone by this — they're a different, still-supported use case (a bar that isn't tied to
  // any one view, e.g. a page-wide reference scale).
  const syncScaleBarForElement = (sel, worldSizeM, pxSizeOnPage) => {
    if (!worldSizeM || !pxSizeOnPage) {
      setSyncNotice(tr("No scale data available yet for this element — for a viewport, click \"Refresh from theme\" first; for a cross-section, re-snapshot it from the section pop-out."));
      return;
    }
    // pxPerMeter is the TRUE on-page pixel-per-metre ratio implied by this element's own captured
    // geometry (worldSizeM real metres shown across pxSizeOnPage on-page pixels) — not tied to the
    // arbitrary SCALE_BAR_PX constant. The bar is rendered at meters*pxPerMeter (see LayoutElement's
    // "scale" branch), so once this ratio is set it stays fixed even as `meters` is hand-edited
    // afterward — exactly what makes editing the number resize the bar instead of just relabeling it.
    const pxPerMeter = pxSizeOnPage / worldSizeM;
    // Suggest a "nice" round distance close to the old default 180px-wide bar's span, purely as a
    // sensible starting number — the user can retype it to anything and the bar will resize to match.
    const meters = niceScaleNumber(SCALE_BAR_PX / pxPerMeter);
    setElements((els) => {
      const existing = els.find((el) => el.type === "scale" && el.boundTo === sel.id);
      if (existing) return els.map((el) => el === existing ? { ...el, meters, pxPerMeter } : el);
      return [...els, { id: `scale_${Date.now()}`, type: "scale", boundTo: sel.id, x: sel.x, y: sel.y + (sel.h || 0) + 14, meters, pxPerMeter }];
    });
    setSyncNotice(tr("Scale bar assigned ({length}): it follows this view's scale.", { length: scaleBarLabel(meters) /* #5366 */ }));
  };

  // "The legend should be able to load the lithologies present in the view attached to it" — a legend
  // element gains an optional `boundViewportId` (set from the dropdown in its property panel below);
  // this reads that viewport's saved theme (layerVisible.litho + categoryFilter.litho, the same fields
  // ViewerModule itself uses to decide what's on screen — see captureCurrentTheme there) against the
  // ACTUAL litho vocabulary in `layers.litho` (a theme only stores which units are hidden, not the
  // full unit list, since that list can grow after the theme was saved) to build the item list.
  // TASKS.csv #1633 — frameHoles (holesInFrame of the bound frame, or null): only the holes the frame shows give categories
  // perGroup (TASKS.csv #3021): the codes listed per layer, a number or "all" (the legend's codesPerLayer; 12 by default, as before)
  const legendFromView = (theme, { frameHoles = null, frame = null, perGroup = 12, orders = null, shown = null, byData = null } = {}) => { // byData: #5778, "now" or "before" (as the fault gave them); orders: #3130; shown: #4304 (the viewport's shownRasters)
    const viewRasters = rastersOfView(rasters, shown); // TASKS.csv #4304 — the rasters the capture drew (an older viewport: those shown now, as before)
    // TASKS.csv #2134 — the frame filters the surface samples and the map layers too: none inside drops the group, and the media /
    // classes are those found inside
    const sampleGroup = (() => {
      if (!surfaceSampleLegend || !frame) return surfaceSampleLegend;
      const inside = samplesInFrame(frame, surfaceSamples);
      if (!inside.length) return null;
      if (surfaceSampleLegend.key !== "surface_samples" || surfaceSampleLegend.items.length === 1) return surfaceSampleLegend;
      const media = new Set(inside.map((s) => s.medium || "(no medium)"));
      return { ...surfaceSampleLegend, items: surfaceSampleLegend.items.filter(([l]) => media.has(l)) };
    })();
    const shownMapLayers = mapLayersInFrame(frame, (mapLayers || []).map((l) => ({ ...l, allCategories: l.categories })));
    // #2134 — the assay classes and numeric logs (RQD, SG, mag susc…) from the holes the frame shows: they were listed from every hole
    const inFrame = (rows) => (frameHoles && Array.isArray(rows) ? rows.filter((r) => frameHoles.has(r.hole_id)) : rows);
    const frameLayers = frameHoles ? Object.fromEntries(Object.entries(layers || {}).map(([k, v]) => [k, inFrame(v)])) : layers;
    // TASKS.csv #725 — everything the bound view draws, not only lithology: every categorical layer the theme shows
    // (minus its hidden categories and holes, with its label / colour overrides), its assay grade classes, and the
    // visible block models (classes, or a ramp) — the same builders as the 3D view's figure overlay.
    const ov = theme.legendOverride || {};
    const labelFor = (k, v) => categoryLabel(ov[k]?.[v], LAYER_META[k], v); // #1289
    const colorFor = (k, v) => categoryColor(ov[k]?.[v], LAYER_META[k], v);
    const layerVisible = { litho: true, ...(theme.layerVisible || {}) }; // a theme saved before a layer existed: lithology on, the rest off
    // the layers whose legend goes by the data, each on its own: legendMiscoloured asks only for these (#5778)
    const look = theme.layerStyles || viewerUiState?.layerStyles;
    const categories = (keys) => categoryLegendGroups({ keys, layers, layerVisible, placed: new Set((collars || []).map((c) => String(c.hole_id))) /* #1867 */, hidden: theme.categoryFilter || {}, visibleHoles: frameHoles ? { ...(theme.visibleHoles || {}), ...Object.fromEntries(collars.filter((c) => !frameHoles.has(c.hole_id)).map((c) => [c.hole_id, false])) } : theme.visibleHoles || {}, singleColor: Object.fromEntries(LEGEND_CATEGORY_KEYS.filter((k) => theme.layerStyles?.[k]?.color).map((k) => [k, theme.layerStyles[k].color])), labelFor, colorFor, styles: byData === "before" ? {} : byData ? colourByOnly(look) : look }) /* #5781: widths and bars are keyed; #5778: an old legend is compared by colour */;
    const customs = () => [...customLegendGroups(frameHoles ? customLayers.filter((l) => (theme.customVisible || viewerUiState?.customVisible || {})[l.id] !== false).map((l) => layerWith(l, { rows: rowsWhere(rowsRefOf(l), "hole_id", (h) => frameHoles.has(h)), ...(byData === "before" ? null : { colourRows: rowsRefOf(l) }) /* #5778 — in the colours the view draws, whichever holes are in the frame */ })) : customLayers, theme.customVisible || viewerUiState?.customVisible || {}, theme.layerStyles || viewerUiState?.layerStyles || {})];
    const numerics = () => { const sym = theme.numericSymbology || viewerUiState?.numericSymbology || {}, clips = numericClips(layers); return numericLayerLegendGroups({ layers: frameLayers, layerVisible, colorOf: numericLayerColorFn(sym, clips), symbology: sym, clips, colourLayers: (byData !== "before" && layers) || undefined /* #5778 */ }); };
    if (byData) return { groups: [...(colourByOnly(look).mnlgy ? categories(["mnlgy"]) : []), ...(frameHoles && frameHoles.size < collars.length ? [...customs(), ...numerics()] : [])] }; // every hole in the frame: nothing to go wrong
    const groups = [
      ...categories(LEGEND_CATEGORY_KEYS), // #1288
      ...assayLegendGroups({ withNote: true /* #3588 (2) */, assays: inFrame(assays), bars: !!look?.assay?.bars, barsFrom: assays /* #5791: the bars' scale key, of every sample as in the view */, widthNote: true, assayElements, assayVisible: theme.assayVisible !== false, assayDisplayElements: theme.assayDisplayElements || (theme.assayDisplayElement ? [theme.assayDisplayElement] : []), assayStyle: rampWhileSingle(theme.assayStyle || {}, theme.assayDisplayElements) /* #5706: as the view draws */, displayUnits: project?.displayUnits /* #3236 */ }),
      // #2794 — score maps (Targeting's overlays sent to the map) as their ramp, as the 3D legend has them (#2670); #2860 — a picture raster
      // (colours, no values, no colour bar attached) by name, where it was left out and a view of pictures only gave a grey 'Item' row
      ...voxelLegendGroups(voxelModels), ...rasterLegendGroups(viewRasters.filter((r) => !isScoreRaster(r)), { pictureNote: tr("picture: colours only, no values") }), ...scoreRasterLegendGroups(viewRasters), // #1236; viewRasters: #4304
      // TASKS.csv #2472 (review #2325) — the custom layers the view draws (a stratigraphic unit, a gamma log): the 3D legend lists them and
      // the sheet's did not; the same builder, its rows narrowed to the frame's holes
      ...customs(),
      // TASKS.csv #4298 — the custom layers' bar lanes (#4196), after the Mineralization layer's own bars, as the 3D legend lists them
      ...(() => { const st = theme.layerStyles || viewerUiState?.layerStyles || {}, mb = layerVisible.mnlgy && Array.isArray(st.mnlgy?.bars) ? st.mnlgy.bars.length : 0; return customBarLegendGroups(customLayers, theme.customVisible || viewerUiState?.customVisible || {}, st, mb); })(),
      // TASKS.csv #1482 — the numeric logs the view colours its holes by (RQD, recovery, SG, mag susc), as the 3D legend shows them
      ...numerics(), // frameLayers: #2134 (the clips stay the whole project's, as the 3D view colours)
      // TASKS.csv #948 — the Surface Geology map: surface samples as the 3D view colours them, map layers, boundaries
      // TASKS.csv #2878 — the point surveys the view draws, one ramp per survey, as the 3D legend shows them
      ...geophysLegendGroups({ rows: layers?.geophys_pts, visible: layerVisible.geophys_pts !== false, surveys: geophysSurveys, stops: geophysPtsStops, colorMode: geophysPtsColorMode, min: geophysPtsMin, max: geophysPtsMax, label: tr("Geophysics points") }),
      ...(sampleGroup ? [sampleGroup] : []), ...(outcropLegendGroup({ surfaceStructures, symbolByType: project?.structureSymbolByType }) ? [outcropLegendGroup({ surfaceStructures, symbolByType: project?.structureSymbolByType })] : []) /* #1437; symbolByType: #3094 */, ...mapLayerLegendGroups(shownMapLayers), ...boundaryLegendGroups(boundaries),
    ];
    // #1633 — a long group keeps its most frequent entries and says how many it left out
    // TASKS.csv #2609 — case-only twins of one colour are one row, and the left-out line is for the sheet's reader (the sidebar explains editing)
    // TASKS.csv #3021 (review #2876, WA iron) — the strand key printed 12 of 34 codes ('+ 22 more codes, not listed', the footwall JER among them):
    // the legend's own 'Codes per layer' (12 / 24 / all); a long key flows into columns to fit the sheet (legendFit, #1480)
    const items = legendGroupsToItems(capLegendGroups(applyCodeOrder(mergeCaseTwins(groups), orders) /* #3130 */, perGroup === "all" ? Infinity : Number(perGroup) || 12, (n) => tr("+ {n} more codes, not listed", { n })));
    return { groups, items };
  };
  // TASKS.csv #2471 — auto: the bound viewport was refreshed and the legend's rows were the loaded ones (legendSyncState "reload");
  // each load records the rows and the capture it came from (loadedItems / loadedCapturedAt), so a later refresh can tell
  const themeOfViewport = (vp) => themes.find((t) => t.id === vp.themeId) || (!vp.themeId && vp.viewState ? { ...vp.viewState, name: tr("the current view") } : null);
  const syncLegendFromView = (legendId, { auto = false, perGroup = null } = {}) => { // perGroup: #3021 — a new 'Codes per layer' before it is stored
    const legend = elements.find((el) => el.id === legendId);
    if (!legend) return;
    const say = auto ? () => {} : setSyncNotice;
    if (!legend.boundViewportId) { say(tr("Pick a bound viewport or cross-section first.")); return; }
    const vp = elements.find((el) => el.id === legend.boundViewportId);
    if (!vp) { say(tr("That viewport/section no longer exists on this page — pick a different one.")); return; }
    // #3959 — the column breaks stay; a legend split from another (part B) is refilled with its own group(s) only
    const stamp = (all) => { const items = keepGroups(all, legend?.groupsShown); return { items: carryColumnBreaks(legend?.items, items), loadedItems: items, loadedCapturedAt: vp.capturedAt || null, autoReloaded: auto, wholeLayer: true /* #5778 */ }; }; // autoReloaded: said in the viewport's sidebar

    // Cross-section snapshots (type "image") carry their own pre-computed legendItems — the exact
    // {label,color} pairs drawn in that section (litho/alt/vein/structure), built once in
    // ViewerModule's buildSectionPayload and threaded through snapshotToLayout. No live theme to
    // look up here (a flattened image has none), so this is a direct copy rather than a rebuild —
    // "sync" just means "refresh from whatever this snapshot was captured with".
    if (vp.type === "image") {
      const items = groupSectionLegend(vp.legendItems); // #1127 — a snapshot taken before grouping is grouped here
      if (!items.length) { say(tr("This cross-section snapshot has no litho/alteration/vein/structure data to show — nothing to load.")); return; }
      setElements((els) => els.map((el) => el.id === legendId ? { ...el, ...stamp(items) } : el));
      setSyncNotice(tr(items.length === 1 ? "Loaded {items} category from \"{v2}\"." : "Loaded {items} categories from \"{v2}\".", { items: items.length, v2: vp.label || vp.id }));
      return;
    }

    // TASKS.csv #948 — a viewport captured from the current view (no theme) carries that view's own settings
    const theme = themeOfViewport(vp);
    if (!theme) { say(tr("Rebind this viewport to a theme in its panel, or resave the theme, then sync again: its saved theme is gone (renamed or deleted).")); return; }
    const frameHoles = holesInFrame(vp, collars, frameTraces()); // #1633 — a top-down true-scale frame: what it shows; else the whole view
    const { groups, items } = legendFromView(theme, { frameHoles, frame: frameTest(vp), perGroup: perGroup ?? legend.codesPerLayer ?? (isLegendBox(legend) ? "all" : 12) /* #3395 — a sized box shows what fits */, orders: projectCodeOrders(layoutPages, activeLayoutPageId, elements, legendId) /* #3130 */, shown: vp.shownRasters /* #4304 */ }); // frame: #2134; perGroup: #3021
    if (!items.length && auto && legend.autoLoad) { setElementsQuietly((els) => els.filter((el) => el.id !== legendId)); return; } // #4227 (12b) — nothing in the view has a legend: no empty box
    if (!items.length) { setElements((els) => els.map((el) => el.id === legendId ? { ...el, ...stamp([]) } : el)); setSyncNotice(tr("Nothing that view shows has a legend: no category layer, assay classes, block model, surface samples, map layer, raster or boundary.") /* #4304: rasters too */); return; }
    setElements((els) => els.map((el) => el.id === legendId ? { ...el, ...stamp(items), loadedGroups: groups.map((g) => g.label) /* #3130 */ } : el));
    setSyncNotice(tr(groups.length === 1 ? "Loaded {n} legend group from \"{name}\"." : "Loaded {n} legend groups from \"{name}\".", { n: groups.length, name: theme.name })
      + (frameHoles ? tr(" Categories from the {h} of {all} holes inside the frame.", { h: frameHoles.size, all: collars.length }) : "")
      + (() => { // #2134 — the collars with no survey or attitude are drawn as assumed vertical holes (#2014): say how many of those counted
        if (!frameHoles?.size) return "";
        const surveyed = new Set((survey || []).map((s) => s.hole_id));
        const a = collars.filter((c) => frameHoles.has(c.hole_id) && holeAttitudeAssumed(c, surveyed.has(c.hole_id) ? [{}] : [])).length;
        return a ? tr(a === 1 ? " {a} of them has no survey or attitude and is drawn as an assumed vertical hole." : " {a} of them have no survey or attitude and are drawn as assumed vertical holes.", { a }) : "";
      })());
  };

  // TASKS.csv #5778 — a sheet keeps its legend's rows, so one made before the colours were mended is still wrong. Looked for once a
  // page is shown and when a legend, a map's frame or the data changes, and said at the legend (not on the exported copy). Never changed unasked.
  // The answer is kept per legend until it, its map or the data changes (flipping through pages asks once); a legend loaded since carries wholeLayer and is not asked.
  const [oldLegends, setOldLegends] = useState([]), legendAnswers = useRef({ data: [], by: new Map() });
  const legendSig = JSON.stringify(elements.filter((e) => e.type === "legend" && e.boundViewportId && e.items?.length && !e.wholeLayer).map((l) => { const v = elements.find((e) => e.id === l.boundViewportId); return v?.type === "viewport" && [l.id, l.items, v.themeId, v.capturedAt, v.targetWorld, v.worldHeightAtTarget, v.w, v.h]; }).filter(Boolean));
  useEffect(() => {
    if (legendSig === "[]") { setOldLegends((o) => (o.length ? [] : o)); return undefined; }
    const t = setTimeout(() => { const data = [customLayers, layers, themes, collars, survey], kept = legendAnswers.current; if (data.some((d, i) => d !== kept.data[i])) { kept.data = data; kept.by.clear(); } const wrong = (id, items) => {
      const vp = elements.find((e) => e.id === elements.find((l) => l.id === id)?.boundViewportId), theme = vp && themeOfViewport(vp);
      if (!theme) return false;
      const frameHoles = holesInFrame(vp, collars, frameTraces()), by = (byData) => legendFromView(theme, { frameHoles, byData }).groups;
      return legendMiscoloured(items, by("before"), by("now"));
    }; setOldLegends(JSON.parse(legendSig).filter((l) => { const k = JSON.stringify(l); if (!kept.by.has(k)) kept.by.set(k, wrong(l[0], l[1])); return kept.by.get(k); }).map(([id]) => id)); }, 300);
    return () => clearTimeout(t);
  }, [legendSig, customLayers, layers, themes]);

  // TASKS.csv #2471 — a refreshed viewport reloads the legends bound to it whose rows are still the loaded ones
  useEffect(() => {
    const byId = new Map(elements.map((e) => [e.id, e]));
    elements.filter((e) => e.type === "legend" && (legendSyncState(e, byId.get(e.boundViewportId)) === "reload" || (e.autoLoad && !e.loadedCapturedAt && byId.get(e.boundViewportId)?.capturedAt))).forEach((l) => syncLegendFromView(l.id, { auto: true })); // autoLoad: #4227 (12b)
    // TASKS.csv #4227 (12b) — a viewport from the 3D view's Snapshot came without the legend of what it shows: one bound to it, beside it (or under it), loaded from its view
    const wanting = elements.filter((e) => e.type === "viewport" && e.wantLegend && e.capturedAt && !e.refreshing);
    if (wanting.length) setElementsQuietly((els) => [...els.map((e) => (wanting.some((w) => w.id === e.id) ? { ...e, wantLegend: undefined } : e)),
      ...wanting.map((v) => ({ id: `legend_${v.id}`, type: "legend", items: [], boundViewportId: v.id, autoLoad: true, ...(v.x + v.w + 16 + 170 <= A4.w ? { x: Math.round(v.x + v.w + 16), y: v.y } : { x: v.x, y: Math.round(v.y + v.h + 12) }) }))]);
  }, [elements]);

  // TASKS.csv #78 — drag-and-drop as a consistent import method. Layout's own "asset" is an image
  // (logo aside, which stays its own small fixed-size button flow since it's meant to be one
  // consistent letterhead mark, not a general photo drop) — dropping any image file onto the page adds
  // it as a normal "image" element (same type/behavior as a 3D View/section snapshot) sized to fit,
  // placed at the drop point rather than always the same fixed corner so multiple drops don't stack.
  const onPageDrop = (e) => {
    e.preventDefault(); setDragOverPage(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    const rect = pageRef.current.getBoundingClientRect();
    // TASKS.csv #990 — the sheet is CSS-scaled by the zoom (#909): screen px / zoom = page px, kept on the page
    const z = zoomRef.current || 1;
    const dropX = Math.min(Math.max(0, (e.clientX - rect.left) / z), Math.max(0, rect.width / z - 40)), dropY = Math.min(Math.max(0, (e.clientY - rect.top) / z), Math.max(0, rect.height / z - 40));
    files.forEach((f, i) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 16 / 9;
          const w = Math.min(A4.w - 160, 400);
          const h = Math.round(w / aspect);
          const id = `image_${Date.now()}_${i}`;
          setElements((els) => [...els, { id, type: "image", label: f.name, src: reader.result, aspect, x: dropX + i * 20, y: dropY + i * 20, w, h }]);
          setSelected(id);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(f);
    });
  };

  // TASKS.csv #3612 (7) — a title block that grows (a row added, a long value wrapping to four lines) ran past the bottom of the sheet with no word on the page; the export had its own check.
  // The selected element is measured after it is drawn, and the sidebar says which edge(s) it passes.
  const [selPast, setSelPast] = useState([]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const pg = pageRef.current, node = pg && selected ? pg.querySelector(`[data-el-id="${selected}"]`) : null;
      if (!node) { setSelPast((p) => (p.length ? [] : p)); return; }
      const rects = [node, ...node.querySelectorAll("text, td, th")].map((n) => n.getBoundingClientRect()), sheet = pg.getBoundingClientRect();
      const sd = rectSidesPast(rects, sheet);
      if (sd.length && rectsWhollyOff(rects, sheet)) sd.push("out"); // TASKS.csv #3703 — none of it is on the sheet: none of it prints
      setSelPast((p) => (p.join() === sd.join() ? p : sd));
    });
    return () => cancelAnimationFrame(id);
  }, [elements, selected, activeLayoutPageId]);
  const sel = elements.find((el) => el.id === selected);

  return (
    <div className="ge-body" style={{ width: "100%" }}>
      {printing && <LayoutPrintRoot ref={printRootRef} plannedHoles={plannedHoles} /* #2259 */ survey={survey} /* #3367 */ mapLayers={mapLayers} boundaries={boundaries} /* #5247 */ sectionSource={sectionSource} pages={pagesWithPrintSrcs(printing.kind === "png" ? layoutPages.filter((pg) => pg.id === activeLayoutPageId) : layoutPages, printSrcs) /* #2303 — the 300 dpi images */} pageOffset={printing.kind === "png" ? Math.max(0, layoutPages.findIndex((pg) => pg.id === activeLayoutPageId)) : 0} pageTotal={layoutPages.length} /* #2614 — a PNG prints its one page, not the whole document */ project={project} collars={tableCollars} credits={credits} assays={assays} assayElements={assayElements} surfaceSamples={surfaceSamples} surfaceElements={surfaceElements} layers={layers} /* #1869 */ />}{/* TASKS.csv #908 */}
      <div className="ge-panel" style={{ padding: "16px 14px", width: sidebarWidth }}>
        {/* TASKS.csv #458 — Layout ribbon (replaces the #65 icon palette and the Templates / Output buttons). */}
        <Ribbon label="Layout tools">
          {/* TASKS.csv #3912 (redesign P9) — one-click sheets: each a new page laid out from what the project holds (lib/layoutSheets.js) */}
          <RibbonGroup label="Sheets">
            <RibbonButton icon={MapPinned} label="Plan map" tone="output" disabled={!collars.length && !(plannedHoles || []).length} disabledReason="Import collars or plan a hole first" title="A new page with a drill plan of every hole at a round scale, plus key, north arrow, scale bar, title and data credit." onClick={() => makeSheet("plan")} />
            <RibbonButton icon={Scissors} label="Cross-section" tone="output" disabled={!sheetSrc.section} disabledReason="Send a section to Layout first (Snapshot in the section window)" title="A new page with the newest section sent to Layout at a round scale, plus legend, north arrow, scale bar, title and data credit." onClick={() => makeSheet("section")} />
            <RibbonButton icon={Rows3} label="Hole log" tone="output" disabled={!sheetSrc.log} disabledReason="Send a strip log to Layout first (Add to Layout in the strip log)" title="A new portrait page: the newest strip log sent to Layout at the page's height, with its legend, a title and the data credit" onClick={() => makeSheet("log")} />
            <RibbonButton icon={Sheet} label="Intercepts table" tone="output" disabled={!sheetSrc.intercepts} disabledReason="Put a Best intercepts table on a page first (Best intercepts in StrixViewer)" title="A new page: the newest Best intercepts table, with a title and the data credit" onClick={() => makeSheet("intercepts")} />
          </RibbonGroup>
          <RibbonGroup label="Insert">
            <RibbonButton icon={Plus} label="Add" tone="output" expanded={!!addMenu} title="Add to this page: text, a north arrow, a scale bar, a legend, a title block or a collar table" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAddMenu((m) => (m ? null : { x: r.left, y: r.bottom + 2 })); }} />
          </RibbonGroup>
          <RibbonGroup label="Views">
            <RibbonButton icon={Camera} label="Current view" tone="view" title="Add a viewport snapshot of the current 3D view (no theme needed)" onClick={() => startViewportRender(null, "new")} />
            <RibbonButton advanced /* #3912: Plan map is the Basic way to it */ icon={MapPinned} label="Drill plan" tone="view" disabled={!collars.length && !(plannedHoles || []).length /* #3358 — planned holes alone make a plan */} disabledReason="Import collars or plan a hole first" /* #5660 */ title="A drill-hole location plan: collar symbols, traces and labels at a true scale, drawn from the collars and any planned holes (not a 3D capture)" onClick={() => addElement("drillplan")} />{/* TASKS.csv #1639 */}
            <RibbonButton advanced icon={MonitorPlay} label="Theme view" tone="view" disabled={!themes.length} disabledReason={themes.length ? undefined : "Save a theme in StrixViewer first (Themes on its ribbon)"} active={themePickerFor === "new"} title={themes.length ? "Add a live-bound viewport of a saved StrixViewer theme (pick it in the sidebar)" : "Save a theme in StrixViewer first (Themes on its ribbon)"} onClick={() => setThemePickerFor(themePickerFor === "new" ? null : "new")} />
          </RibbonGroup>
          <RibbonGroup advanced label="Draw">
            <RibbonButton icon={Square} label="Rectangle" tone="neutral" title="Add rectangle" onClick={() => addElement("rect")} />
            <RibbonButton icon={ArrowUpRight} label="Arrow" tone="neutral" title="Add arrow" onClick={() => addElement("arrow")} />
            <RibbonButton icon={MessageSquare} label="Callout" tone="neutral" title="Add callout" onClick={() => addElement("callout")} />
            <RibbonButton icon={Pencil} label="Freehand" tone="neutral" active={freehandTool} title={freehandTool ? "Click and drag on the page to draw — click again to cancel" : "Freehand pen — click, then drag on the page"} onClick={() => setFreehandTool((v) => !v)} />
          </RibbonGroup>
          <RibbonGroup advanced label="Page">
            <RibbonButton icon={Grid3x3} label="Grid + snap" tone="view" active={showGrid} title="Show the alignment grid and snap elements to it (spacing in the sidebar)" onClick={() => setShowGrid((v) => !v)} />
            <RibbonButton icon={Save} label="Save template" tone="data" title="Save this page as a reusable template" onClick={saveAsTemplate} />
            <RibbonButton icon={FolderOpen} label={tr("Templates ({n})", { n: layoutTemplates.length + STOCK_TEMPLATES.length })} tone="data" active={templatesOpen} title="Starter templates, the ones saved in this project, and Import (list in the sidebar)" onClick={() => setTemplatesOpen((v) => !v)} />
          </RibbonGroup>
          <RibbonGroup label="Output">
            <RibbonButton icon={FileDown} label="Export PDF" tone="output" title="Export every page as a PDF, each at its own paper size and orientation" onClick={() => requestLayoutPrint()} />
            <RibbonButton icon={ImageIcon} label="Export PNG" tone="output" title="Export the current page as a PNG image, at the resolution chosen in the page bar" onClick={() => requestLayoutPrint({ kind: "png", dpi: pngDpi })} />{/* TASKS.csv #909 */}{/* #511 — the page's own size / orientation, as Ctrl+P does (#398) */}
          </RibbonGroup>
        </Ribbon>
        {addMenu && ( /* TASKS.csv #3912 — the Add button's menu (outside the ribbon, so the ribbon's buttons stay one tag each) */
          <RibbonMenu data-add-menu="" label={tr("Add")} onClose={() => setAddMenu(null)} style={{ position: "fixed", left: addMenu.x, top: addMenu.y, zIndex: 50, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.15)", padding: 4, display: "flex", flexDirection: "column", minWidth: 160 }}>
            {addItems.map(([type, label]) => <button data-btn-own="" key={type} type="button" role="menuitem" className="ge-menu-item" style={{ textAlign: "start", padding: "6px 10px", background: "none", border: "none", cursor: "pointer", fontSize: "var(--font-size-base)", color: "var(--color-text)" }} onClick={() => { setAddMenu(null); addElement(type); }}>{tr(label)}</button>)}
            {/* #3928: focus in, arrows, Escape back to Add */}
          </RibbonMenu>
        )}
        {viewportBatchDone && ( /* TASKS.csv #1644 */
          <div role="status" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8, padding: "7px 10px", background: viewportBatchDone.failed ? "var(--color-warn-bg)" : "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", lineHeight: 1.45 }}>
            <span style={{ flex: 1 }}>{[
              tr("Centred the map on its hole on {n} of {t} atlas page(s), at the template's scale.", { n: viewportBatchDone.done - viewportBatchDone.failed, t: viewportBatchDone.total }),
              viewportBatchDone.cancelled ? tr("Cancelled: the other pages keep the template's map, with their hole marked.") : "",
              viewportBatchDone.failed ? tr("{n} page(s) could not be captured and keep the template's map.", { n: viewportBatchDone.failed }) : "",
            ].filter(Boolean).join(" ")}</span>
            <button data-btn-own="" type="button" onClick={() => setViewportBatchDone(null)} aria-label={tr("Close")} style={{ background: "none", border: "none", cursor: "pointer", color: "inherit" }}><X size={14} /></button>
          </div>
        )}
        <input ref={logoInput} type="file" accept="image/*" style={{ display: "none" }} onChange={onLogoFile} />
        <input ref={templateInput} type="file" accept=".json" style={{ display: "none" }} onChange={onTemplateFile} aria-label={tr("Import a layout template")} />{/* #1868 */}
        {themePickerFor === "new" && (
          <div style={{ marginBottom: 8, padding: 8, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6 }}>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6 }}>{tr("Pick a theme:")}</div>
            {themes.map((t) => (
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} key={t.id} onClick={() => startViewportRender(t.id, "new")} style={{ padding: "5px 7px", fontSize: "var(--font-size-base)", color: "var(--color-text)", cursor: "pointer", borderRadius: 4 }}
                onMouseEnter={(e) => e.currentTarget.style.background = "var(--color-hover-bg)"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                {t.name}
              </div>
            ))}
          </div>
        )}

        <label style={{ display: "block", marginTop: 14, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }} title={tr("Printed as {project} on every sheet (title and title block) and as the PDF's title. Blank: the file's name; saving or renaming the file does not change it.")}>{/* TASKS.csv #3611 / #3612 */}
          {tr("Project title")}<input type="text" value={project?.title ?? ""} placeholder={project?.name || ""} onChange={(e) => setProjectTitle(e.target.value)} style={{ ...inp, marginTop: 4 }} aria-label={tr("Project title")} />
        </label>
        <DataCreditField style={{ marginTop: 10, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }} inputStyle={{ ...inp, marginTop: 4 }} />{/* TASKS.csv #4155 — printed by {credits}; the same field as Maps > Project CRS */}
        {!sel && multiSelected.size <= 1 && ( /* TASKS.csv #993 — the page's interactions, said once where they are used */
          <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45, marginTop: 14 }}>
            {elements.length ? (<>{tr("Click an element to edit it, Ctrl+click for several.")}<MoreFold style={{ marginTop: 2, marginBottom: 0 }}>{tr("Drag handles to resize (Shift keeps the shape, Alt ignores guides); arrows nudge 1 mm, Shift+arrow 10 mm.")}</MoreFold></>) : tr("The sheet is empty: pick a sheet on the page.")}{/* #3939 */}
          </div>
        )}
        {multiSelected.size > 1 && ( /* TASKS.csv #909 — align / distribute the multi-selection */
          <div style={{ marginTop: 18 }}>
            <div className="ge-section-label">{tr("{n} selected", { n: multiSelected.size })}</div>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
              {[["left", tr("Align left")], ["hcentre", tr("Align centre")], ["right", tr("Align right")], ["top", tr("Align top")], ["vcentre", tr("Align middle")], ["bottom", tr("Align bottom")]].map(([k, l]) => (
                <button key={k} onClick={() => alignSelected(k)} className="gs-btn gs-btn--sm">{l}</button>
              ))}
              <button onClick={() => distributeSelected("h")} className="gs-btn gs-btn--sm" title={tr("Equal gaps left to right (3 or more elements)")}>{tr("Spread across")}</button>
              <button onClick={() => distributeSelected("v")} className="gs-btn gs-btn--sm" title={tr("Equal gaps top to bottom (3 or more elements)")}>{tr("Spread down")}</button>
              <button onClick={duplicateSelected} className="gs-btn gs-btn--sm">{tr("Duplicate")}</button>
            </div>
          </div>
        )}
        {sel && (
          <>
            <div className="ge-section-label" style={{ marginTop: 18 }}>{tr("Selected: {type}", { type: sel.type })}</div>
            <PlaceControls sel={sel} updateSelected={(patch) => { updateSelected(patch); if (sel.type === "viewport" && ("w" in patch || "h" in patch)) askRecapture(sel.id, 700); }} />{/* TASKS.csv #906 — position and size in mm; #3965 */}
            {selPast.length > 0 && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.4 }}>{tr(selPast.includes("out") ? "This element lies wholly outside the sheet (past its {sides}): it is left out of the export. Move it back onto the sheet, or delete it." : "Part of this element reaches past the sheet's {sides}: that part is left out of the export, the rest prints. Move it, or make it smaller.", { sides: selPast.filter((sd) => sd !== "out").map((sd) => ({ left: tr("left edge"), top: tr("top edge"), right: tr("right edge"), bottom: tr("bottom edge") })[sd]).join(" / ") })}{/* #3703 — what is left out, plainly */}</div>}{/* #3612 (7) */}
            <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>{/* TASKS.csv #909 */}
              <button onClick={() => reorderSelected("front")} title={tr("Bring to front")} className="gs-btn gs-btn--sm">{tr("To front")}</button>
              <button onClick={() => reorderSelected("back")} title={tr("Send to back")} className="gs-btn gs-btn--sm">{tr("To back")}</button>
              <button onClick={duplicateSelected} title={tr("Duplicate (Ctrl+D). Arrow keys move the selection 1 mm, with Shift 10 mm.")} className="gs-btn gs-btn--sm">{tr("Duplicate")}</button>
              {layoutPages.length > 1 && ( /* TASKS.csv #1484 — to another page */
                <select value="" onChange={(e) => { const [how, id] = e.target.value.split(":"); if (!id) return; sendLayoutElement(sel.id, id, how === "move"); if (how === "move") setSelected(null); }} style={{ ...smallBtn, cursor: "pointer" }} aria-label={tr("Copy or move to another page")}>
                  <option value="">{tr("To another page…")}</option>
                  {layoutPages.filter((p) => p.id !== activeLayoutPageId).flatMap((p) => [<option key={`c${p.id}`} value={`copy:${p.id}`}>{tr("Copy to {page}", { page: p.name })}</option>, <option key={`m${p.id}`} value={`move:${p.id}`}>{tr("Move to {page}", { page: p.name })}</option>])}
                </select>
              )}
              <label style={{ ...smallBtn, cursor: "pointer" }} title={tr("A locked element cannot be moved or resized (it can still be edited and deleted)")}><input type="checkbox" checked={!!sel.locked} onChange={(e) => updateSelected({ locked: e.target.checked })} />{tr("Lock")}</label>
            </div>
            {LAYOUT_FONT_TYPES.has(sel.type) && ( /* TASKS.csv #2144 — the typeface, this element's or the whole page's */
              <div style={{ display: "flex", flexWrap: "wrap" /* #4292 (10) — at a larger text size the button goes under the box ('Exo' for 'Exo 2') */, gap: 6, alignItems: "flex-end", marginBottom: 8 }}>
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: "1 1 9em" }}>{tr("Typeface")}
                  <select value={LAYOUT_FONTS.some((f) => f.label === sel.fontFamily) ? sel.fontFamily : LAYOUT_DEFAULT_FONT} onChange={(e) => updateSelected({ fontFamily: e.target.value === LAYOUT_DEFAULT_FONT ? undefined : e.target.value })} style={inp} title={tr("Exo 2 is the app's own font. The others are drawn and printed with the fonts this computer has.")}>
                    {LAYOUT_FONTS.map((f) => <option key={f.label} value={f.label} style={{ fontFamily: f.stack }}>{f.label}</option>)}
                  </select>
                </label>
                <button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} onClick={() => setElements((els) => withPageFont(els, LAYOUT_FONTS.some((f) => f.label === sel.fontFamily) ? sel.fontFamily : LAYOUT_DEFAULT_FONT))} title={tr("Every title, text, legend, table, title block, scale bar, north arrow and drill plan on this page takes this typeface.")}>{tr("Use on the whole page")}</button>
              </div>
            )}
            {"text" in sel && (sel.type === "text" /* #1868 — several lines (a title block, a note) */
              ? <textarea value={sel.text} onChange={(e) => updateSelected({ text: e.target.value })} rows={Math.min(8, Math.max(2, String(sel.text || "").split("\n").length))} style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} aria-label={tr("Text")} />
              : <input value={sel.text} onChange={(e) => updateSelected({ text: e.target.value })} style={inp} />
            )}
            {sel.type === "titleblock" && <TitleBlockControls sel={sel} updateSelected={updateSelected} />}{/* TASKS.csv #1868 */}
            {(sel.type === "title" || sel.type === "text") && (
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: -4, marginBottom: 8, lineHeight: 1.4 }} title={tr("Filled in on show and print: project name, date, page number and name, page count, viewport scale, CRS, data credits, the maps' north and the grid-to-true angle.")}>{tr("Placeholders: {project} {date} {page} {pages} {pagename} {scale} {crs} {credits} {north} {convergence}")}
                {/* TASKS.csv #1777 — the atlas's tokens, same single-brace syntax, listed here too */}
                <div title={tr("Left as written on this page; Atlas… fills them on each page it generates, from that page's hole or section.")}>{tr("On atlas pages also: {list}", { list: [...new Set([...HOLE_TOKENS, ...SECTION_TOKENS])].map((k) => `{${k}}`).join(" ") })}</div></div>
            )}{/* TASKS.csv #909 */}
            {/* TASKS.csv #102 — font controls for text elements (title/text). Not callout, which
                already has its own distinct sticky-note styling (fill/border) and fixed text look —
                adding font controls there wasn't asked for and risks changing an established look. */}
            {(sel.type === "text" || sel.type === "title") && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                  <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("Size (pt)")}<NumberInput min="5" step="0.5" value={Math.round(((sel.fontSize ?? (sel.type === "title" ? 26 : printPx(printPt.body))) / PX_PER_PT) * 2) / 2} onChange={asEvent((e) => updateSelected({ fontSize: printPx(Math.max(5, Number(e.target.value) || printPt.body)) }))} style={{ ...inp, marginTop: 4, marginBottom: 0 }} />
                  </label>
                  <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Colour")}<input type="color" value={sel.color || INK} onChange={(e) => updateSelected({ color: e.target.value })} style={{ display: "block", marginTop: 4, width: 34, height: 30, padding: 0, border: "1px solid var(--color-border)", borderRadius: 5, background: "none", cursor: "pointer" }} />
                  </label>
                </div>
                <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                  <ToolIconBtn icon={<Bold size={14} />} title={tr("Bold")} onClick={() => updateSelected({ bold: !(sel.bold ?? sel.type === "title") })} active={sel.bold ?? sel.type === "title"} />
                  <ToolIconBtn icon={<Italic size={14} />} title={tr("Italic")} onClick={() => updateSelected({ italic: !sel.italic })} active={!!sel.italic} />
                  <ToolIconBtn icon={<AlignLeft size={14} />} title={tr("Align left")} onClick={() => updateSelected({ align: "left" })} active={(sel.align || "left") === "left"} />
                  <ToolIconBtn icon={<AlignCenter size={14} />} title={tr("Align centre")} onClick={() => updateSelected({ align: "center" })} active={sel.align === "center"} />
                  <ToolIconBtn icon={<AlignRight size={14} />} title={tr("Align right")} onClick={() => updateSelected({ align: "right" })} active={sel.align === "right"} />
                </div>
              </div>
            )}
            {/* TASKS.csv #102 — frame/border customization (already built for viewport, see
                ViewportControls below) extended to text/title/legend elements, reusing the exact same
                frameWidth/frameColor/frameStyle fields and control shape rather than a second UI. */}
            {(sel.type === "text" || sel.type === "title" || sel.type === "legend") && (
              <FrameControls sel={sel} updateSelected={updateSelected} />
            )}
            {sel.type === "table" && (() => { // TASKS.csv #911; #4070 follow-up — the table's panel as steps (Rows, Columns, Text), the frame in Fine-tune
              const lab = { fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 };
              const collarsSrc = sel.source === "collars", samplesSrc = sel.source === "samples";
              const keptText = tr("A copy from {from}: send it again to update it.", { from: sel.from || tr("Best intercepts") }); // the collar and sample tables follow the project: Help, Layout > Tables
              const lookStep = (<>
                <label style={{ ...lab, flex: "none" }}>{tr("Table title")}<input value={sel.title || ""} onChange={(e) => updateSelected({ title: e.target.value })} style={inp} /></label>
                <label style={{ ...lab, flex: "none" }}>{tr("Note under the table")}<textarea rows={3} value={sel.note || ""} onChange={(e) => updateSelected({ note: e.target.value })} style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} /></label>{/* TASKS.csv #936 */}
                <label style={{ ...lab, flex: "none" }}>{tr("Text size (pt)")}<NumberInput min="5" max="14" step="0.5" value={sel.fontPt || printPt.small} onChange={asEvent((e) => updateSelected({ fontPt: Math.max(5, Math.min(14, Number(e.target.value) || printPt.small)), fitPt: undefined, wrapHead: undefined, fitFails: undefined /* #4302 — a size chosen by hand is not capped by the one the send worked out */ }))} style={inp} /></label>
                {!collarsSrc && !samplesSrc && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{keptText}</div>}
                {sel.fitFails && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("Too wide: drop a column.")}</div>}{/* TASKS.csv #4302 */}
              </>);
              const fine = (<AdvancedFold data-fine-tune="table" changes={changedOf([[tr("Frame"), frameChanged(sel, 0), false]])}><FrameControls sel={sel} updateSelected={updateSelected} /></AdvancedFold>);
              const samplesStep = samplesSrc && ( /* TASKS.csv #1869 — the element, a threshold, the rows */
                <div style={{ display: "flex", gap: 6 }}>
                  <label style={lab}>{tr("Element")}<select value={sel.symbol || ""} onChange={(e) => updateSelected({ symbol: e.target.value })} style={inp}>{(surfaceElements || []).map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol}</option>)}</select></label>
                  <label style={lab}>{tr("At or above")}<NumberInput allowEmpty value={sel.threshold ?? ""} placeholder={tr("all")} onChange={asEvent((e) => updateSelected({ threshold: e.target.value === "" ? null : Number(e.target.value) }))} style={inp} /></label>
                  <label style={lab}>{tr("Rows at most")}<NumberInput min="1" step="1" value={sel.maxRows || 25} onChange={asEvent((e) => updateSelected({ maxRows: Math.max(1, Math.round(Number(e.target.value) || 25)) }))} style={inp} /></label>
                </div>
              );
              if (!collarsSrc) return (
                <StepPane key={sel.id} id="layout-table" helpPage="layout" label={tr("Table")} fineTune={fine}
                  steps={[...(samplesSrc ? [{ key: "rows", label: tr("Rows"), question: tr("Which rows?"), body: samplesStep }] : []), { key: "text", label: tr("Text"), question: tr("What does it say?"), body: lookStep }]} />
              );
              // TASKS.csv #1638 — an appendix of every hole: a first row, a filter, continuation pages
              const sl = collarTableSlice(sortedCollars(tableCollars || []), { firstRow: sel.firstRow, maxRows: sel.maxRows, filter: sel.holeFilter });
              const conts = sl.after > 0 ? continuationTables(sel, sl.total) : [];
              // TASKS.csv #3411 — not offered when its two halves cannot fit the doubled frame even at 5 pt: said here, not under the frame afterwards
              const extraCols = (sel.extraCols || []).filter(Boolean), tableCols = [tr("Hole"), tr("Easting"), tr("Northing"), tr("Elev. (m)"), azimuthHeading(collarAzimuthLabels(project?.azimuthNorth).grid) /* #4299 */, tr("Dip"), tr("Depth (m)"), ...extraCols];
              const noSplit = sel.split !== 2 && !splitHalvesFit({ columns: tableCols, rows: collarTableCells(collarTableSlice(sortedCollars(tableCollars || []), { firstRow: sel.firstRow, maxRows: (Number(sel.maxRows) || 40) * 2, filter: sel.holeFilter }).rows, extraCols), fontPt: sel.fontPt || printPt.small, widthPx: Math.min(A4.w - 80, (Number(sel.w) || 520) * 2) - 12 - 2 * (Number(sel.frameWidth) || 0), measure: measureTableText(layoutFontStack(sel.fontFamily)) }).fits;
              const choices = collarTableFieldChoices(tableCollars);
              const rowsStep = (<>
                <div style={{ display: "flex", gap: 6 }}>
                  <label style={lab}>{tr("First row")}<NumberInput min="1" step="1" value={sel.firstRow || 1} onChange={asEvent((e) => updateSelected({ firstRow: Math.max(1, Math.round(Number(e.target.value) || 1)) }))} style={inp} /></label>
                  <label style={lab}>{tr("Rows at most")}<NumberInput min="1" step="1" value={sel.maxRows || 40} onChange={asEvent((e) => updateSelected({ maxRows: Math.max(1, Math.round(Number(e.target.value) || 40)) }))} style={inp} /></label>
                </div>
                <label style={{ ...lab, flex: "none" }}>{tr("Holes containing")}<input type="text" value={sel.holeFilter || ""} placeholder={tr("all")} onChange={(e) => updateSelected({ holeFilter: e.target.value, firstRow: 1 })} style={inp} /></label>
                {(() => { const sg = sel.holeFilter ? filterSuggestion(tableCollars, sel.holeFilter) : null; return sg ? <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("A space ends a term: did you mean {term}? (_ stands for a space in a value.)", { term: sg })}</div> : null; })()}{/* TASKS.csv #3716 (3) — the collar table's box says it as the drill plan's does */}
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Rows {a}–{b} of {n}.", { a: sl.total ? sl.start + 1 : 0, b: sl.end, n: sl.total })}</div>
              </>);
              const columnsStep = (<>
                {choices.length > 0 && ( /* TASKS.csv #2717 — collar fields as extra columns */
                  <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Also as columns:")}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 10px", marginTop: 2 }}>{choices.map((k) => (
                      <label key={k} style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}><input type="checkbox" checked={(sel.extraCols || []).includes(k)} onChange={(e) => updateSelected({ extraCols: e.target.checked ? [...(sel.extraCols || []), k] : (sel.extraCols || []).filter((x) => x !== k) })} />{k}</label>
                    ))}</div>
                  </div>
                )}
                {/* TASKS.csv #2770 — two table columns per page: twice the rows at the same height, twice the width (up to the sheet's) */}
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: noSplit ? "var(--color-text-muted)" : "var(--color-text-secondary)", cursor: noSplit ? "default" : "pointer" }} title={tr("Rows read down the left column, then the right; the row limit doubles at the same height, so a long list takes half the pages.")}>
                  <input type="checkbox" disabled={noSplit} checked={sel.split === 2} onChange={(e) => { const on = e.target.checked, lim = Math.max(1, Math.round(Number(sel.maxRows) || 40)), w = Number(sel.w) || 520; updateSelected(on ? { split: 2, maxRows: lim * 2, w: Math.min(A4.w - 80, w * 2), ...growInPlace(elements.filter((x) => x.id !== sel.id), elementBox(sel), Math.min(A4.w - 80, w * 2), A4) /* TASKS.csv #3865 — kept on the sheet */ } : { split: 1, maxRows: Math.max(1, Math.ceil(lim / 2)), w: Math.max(260, Math.round(w / 2)) }); }} />
                  {tr("Two table columns side by side")}
                </label>
                {noSplit && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Drop a column, or keep one and let the rest carry on to the next page: two halves with these columns do not fit even at 5 pt.")}</div>}
              </>);
              return (
                <StepPane key={sel.id} id="layout-table" helpPage="layout" label={tr("Table")} fineTune={fine}
                  steps={[
                    { key: "rows", label: tr("Rows"), question: tr("Which rows?"), body: rowsStep },
                    { key: "columns", label: tr("Columns"), question: tr("Which columns?"), body: columnsStep },
                    { key: "text", label: tr("Text"), question: tr("What does it say?"), body: lookStep },
                  ]}
                  action={conts.length > 0 ? { label: tr("Continue on {n} new page(s)", { n: conts.length }), step: 2, attrs: { "data-table-continue": "" },
                    onClick: () => addPagesOnPaper(addLayoutPages, setLayoutPageFormat, conts.map((t, i) => ({ name: `${activePage?.name || tr("Collars")} (${i + 2})`, elements: [{ ...t, wholeFit: true /* #4302 */ }], batch: `collars_${sel.id}` })), activePage?.format /* #3370 — the table's own paper */) } : undefined} />
              );
            })()}
            {sel.type === "scale" && (() => { // TASKS.csv #1635 — what the bar measures
              const ts = scaleBarTargets(elements);
              return (<>
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>{tr("Bound to")}<select value={sel.boundTo || ""} onChange={(e) => { const v = ts.find((t) => t.id === e.target.value); updateSelected(v ? bindScaleBar(sel, v) : { boundTo: null }); }} style={{ ...inp, marginTop: 4 }}>
                    <option value="">{tr("Nothing (a free bar)")}</option>
                    {ts.map((v) => <option key={v.id} value={v.id}>{v.type === "drillplan" ? tr("Drill plan") : v.type === "viewport" ? viewportName(v, elements.filter((e) => e.type === "viewport").findIndex((e) => e.id === v.id), themes) /* #1489 */ : tr("{v} (cross-section)", { v: v.label || v.id })}</option>)}
                  </select>
                </label>
                {!sel.boundTo && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 8, lineHeight: 1.4 }}>{tr("Bind it to a view above to follow that view's scale: not tied to one, its length is no distance on this page's maps.")}</div>}
              </>);
            })()}
            {"meters" in sel && (
              <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Scale length")}{mapUnit() && ` (${mapUnit()})`}<NumberInput value={sel.meters} onChange={asEvent((e) => updateSelected({ meters: Number(e.target.value) }))} style={inp} />
              </label>
            )}
            {/* Manual rotation for elements other than "viewport" (which has its own Rotation field
                inside ViewportControls below) — mainly for the north arrow (TASKS.csv #67), whether
                set by hand or nudged after "Sync north arrow". */}
            {sel.type === "north" && (() => {
              // TASKS.csv #1632 — a tied arrow shows its view's live angle; typing an angle unties it
              const live = sel.boundTo ? northRotationOf(elements.find((v) => v.id === sel.boundTo)) : null;
              return (<>
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Rotation (°)")}<NumberInput value={Math.round((live ?? sel.rotation ?? 0) * 10) / 10} onChange={asEvent((e) => updateSelected({ rotation: Number(e.target.value) || 0, boundTo: null }))} style={inp} />
                </label>
                {live != null && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: -4, marginBottom: 6 }}>{tr("Follows its view's grid north (GN). Typing an angle frees it.") /* #2138 */}</div>}
              </>);
            })()}
            {/* TASKS.csv #399 — grid / true / magnetic north diagram. Assessment-report maps are expected to
                declare which north they show; the plain arrow is GRID north. Convergence and IGRF-14
                declination are computed for a date at the centre of the first top-down viewport capture on
                this page (or the collars' centroid), and printed with the diagram. */}
            {sel.type === "north" && (() => {
              const vp = elements.find((e) => e.type === "viewport" && e.targetWorld);
              const at = vp ? vp.targetWorld : collars.length ? { x: collars.reduce((t, c) => t + c.x, 0) / collars.length, y: collars.reduce((t, c) => t + c.y, 0) / collars.length } : null;
              // TASKS.csv #2310 — the local calendar date, not UTC; #1773 — the collars' drilling date first (the latest program), else today
              const drill = collarDrillDate(collars);
              const date = sel.declDate || drill?.date || localDate();
              const compute = () => {
                // TASKS.csv #2299 — not from the placeholder CRS: true and magnetic north need the map's real location
                if (project?.crsSet === false) { updateSelected({ decl: null, declError: tr("Set the CRS in the status bar to compute true and magnetic north; until then the plain arrow shows grid north.") }); return; }
                const o = at && project?.epsg ? azimuthToGridOffset("magnetic", at.x, at.y, project.epsg, date) : null;
                if (!o) { updateSelected({ decl: null, declError: at ? "Couldn't compute it for this project's coordinate system or date." : "Needs a viewport capture or collars to know where the map is." }); return; }
                // TASKS.csv #2478 — the yearly change at this place, from IGRF a year later (the caption printed a fixed 0.1-0.2°/yr)
                const o2 = azimuthToGridOffset("magnetic", at.x, at.y, project.epsg, yearLater(date));
                const rate = o2 && Number.isFinite(o2.declination) ? o2.declination - o.declination : null;
                // #1773 / #2137 — the diagram grows from the 54 px arrow to its own box: kept on the sheet
                // TASKS.csv #3383 (1) — kept on the sheet it grew down over the map frame, hiding half its own caption: where its 48 x 36 mm box in
                // place covers another element, it takes the page's free spot at that size instead (as a new legend does, #2869)
                const kept = keepOnSheet(sel.x, sel.y, A4.w, A4.h), others = elements.filter((e) => e.id !== sel.id);
                const covers = others.some((e) => { const b = elementBox(e); return Math.min(kept.x + DIAGRAM_W, b.x + b.w) - Math.max(kept.x, b.x) > 4 && Math.min(kept.y + DIAGRAM_H, b.y + b.h) - Math.max(kept.y, b.y) > 4; });
                updateSelected({ decl: { convergence: o.convergence, declination: o.declination, date, at, rate }, declError: null, ...(covers ? freeSpot(others, DIAGRAM_W, DIAGRAM_H, A4) : kept) });
              };
              return (
                <div style={{ marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="date" value={date} onChange={(e) => updateSelected({ declDate: e.target.value })} aria-label={tr("Declination date")} style={{ ...inp, width: 130 }} />
                    <button onClick={compute} className="gs-btn gs-btn--block" style={{ marginBottom: 0 }}>{sel.decl ? tr("Update GN/TN/MN") : tr("Show grid / true / magnetic north")}</button>
                  </div>
                  {sel.decl && <button onClick={() => updateSelected({ decl: null })} className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0 }}>{tr("Back to a plain north arrow")}</button>}
                  {!sel.declDate && drill && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4 }}>{tr("Date from the collars' {field} (the latest drilling). Change it for another date.", { field: drill.field })}</div>}{/* #1773 */}
                  {sel.declError && <div style={{ color: "var(--color-danger-fg)", marginTop: 4 }}>{sel.declError}</div>}
                </div>
              );
            })()}
            {/* Legend editing (TASKS.csv — "edit all elements", per the Castilla example the user
                referenced: add/rename/recolor/remove/reorder rows). Previously el.items was a fixed
                array set at creation with no way to touch it afterward. */}
            {"items" in sel && (() => { // TASKS.csv #4070 part 4 — a legend / key as steps: Source (bind + Load), Size, Rows
              // "The legend should be able to load the lithologies present in the view attached to it." Bind this legend to one of the page's viewport elements, then pull the
              // lithology units actually visible in that viewport's saved theme (colour + name via the same colorForLithology/lithoLabel the 3D viewer itself uses).
                const sizeStep = sel.type === "legend" ? (() => { /* TASKS.csv #3395 — the legend's height and its columns, as its width */
                  const fit = legendLayout(sel, A4.w, A4.h), mm = (px) => Math.round((px / PX_PER_MM) * 10) / 10;
                  // turning the box on with a bound 3D view: its codes are loaded in full, the box decides what shows
                  const allCodes = () => { if (sel.codesPerLayer == null && elements.some((e) => e.id === sel.boundViewportId && e.type === "viewport")) syncLegendFromView(sel.id, { perGroup: "all" }); };
                  return (
                    <div style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "flex-end", flexWrap: "wrap" /* #3959: the Columns buttons on a line of their own */ }}>
                        <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("W (mm)")}{/* TASKS.csv #3874 (#3716 (1)) — a width box: the legend's long lines ('cut-off 5 %, at most 2 m internal dilution; classes: ...') made it 136 mm wide with no way to say less */}
                          <NumberInput allowEmpty min="20" step="1" placeholder={tr("auto")} value={Number(sel.w) > 0 ? mm(sel.w) : ""} aria-label={tr("Legend width (mm)")}
                            onChange={asEvent((e) => { const v = Number(e.target.value); updateSelected({ w: e.target.value === "" || !(v > 0) ? undefined : Math.max(20, v) * PX_PER_MM }); })}
                            style={{ ...inp, marginTop: 4, marginBottom: 0, padding: "5px 6px" }} /></label>
                        <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("H (mm)")}
                          <NumberInput allowEmpty min="10" step="1" placeholder={tr("auto")} value={Number(sel.h) > 0 ? mm(sel.h) : ""} aria-label={tr("Legend height (mm)")}
                            onChange={asEvent((e) => { const v = Number(e.target.value); if (e.target.value === "" || !(v > 0)) { updateSelected({ h: undefined }); return; } const was = isLegendBox(sel); updateSelected({ h: Math.max(10, v) * PX_PER_MM }); if (!was) allCodes(); })}
                            style={{ ...inp, marginTop: 4, marginBottom: 0, padding: "5px 6px" }} /></label>
                        <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: "1 1 100%" }}>{tr("Columns")}
                          <div role="group" aria-label={tr("Legend columns")} data-legend-cols-side="" style={{ display: "flex", gap: 2, marginTop: 4 }}>{/* TASKS.csv #3959 — 1 / 2 / 3 / 4 in view (was a select) */}
                            {[["auto", tr("Auto")], ...[1, 2, 3, 4].map((n) => [String(n), String(n)])].map(([v, lab]) => { const on = String(sel.legendCols ?? "auto") === v; return (
                              <button data-btn-own="" key={v} type="button" aria-pressed={on} onClick={() => setLegendColsFor(sel, v === "auto" ? undefined : Number(v))} style={{ ...smallBtn, flex: v === "auto" ? 1.6 : 1, padding: "4px 0", textAlign: "center", justifyContent: "center", fontWeight: on ? 700 : 400, background: on ? "var(--color-selected-bg)" : undefined, borderColor: on ? "var(--color-selected-border)" : undefined }}>{lab}</button>); })}
                          </div></label>
                      </div>
                      <div style={{ fontSize: "var(--font-size-xs)", color: fit.box && fit.left ? "var(--color-warn-text)" : "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>
                        {fit.box && fit.left > 0 ? tr("{n} row(s) do not fit: make it taller, add a column or widen it.", { n: fit.left })
                          : fit.box ? tr("The rows fill {c} column(s).", { c: fit.cols })
                          : tr("Blank: it grows with its rows.")}
                        {Number(sel.h) > 0 && <>{" "}<button type="button" onClick={() => updateSelected({ h: undefined })} className="gs-btn gs-btn--sm" style={{ fontSize: "var(--font-size-xs)", padding: "1px 6px" }}>{tr("Fit to its rows")}</button></>}
                      </div>
                    </div>
                  );
              })() : null;
              const sourceStep = (<>
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>{tr("Bound viewport / cross-section")}<select value={sel.boundViewportId || ""} onChange={(e) => updateSelected({ boundViewportId: e.target.value || null })} style={{ ...inp, marginTop: 4 }}>
                    <option value="">{tr("— none —")}</option>
                    {elements.filter((el) => el.type === "viewport").map((el, i) => (
                      <option key={el.id} value={el.id}>{viewportName(el, i, themes)}</option>
                    ))}
                    {/* Cross-section snapshots (type "image") carry their own legendItems, computed
                        from exactly what was drawn in that section — see snapshotToLayout/
                        buildSectionPayload. Only images that actually have legend data are listed;
                        a plain photo/logo dropped onto the page has nothing to sync from. */}
                    {elements.filter((el) => el.type === "image" && el.legendItems && el.legendItems.length).map((el) => (
                      <option key={el.id} value={el.id}>{tr("{v} (cross-section)", { v: el.label || el.id })}</option>
                    ))}
                  </select>
                </label>
                <button onClick={() => syncLegendFromView(sel.id)} disabled={!sel.boundViewportId} className="gs-btn gs-btn--block" style={{ opacity: sel.boundViewportId ? 1 : 0.5 }}>
                  <RefreshCw size={12} />{" "}{tr("Load from view / section")}</button>
                {/* TASKS.csv #3021 — how many codes of each layer a view's legend lists (a section's legend carries its own rows) */}
                {elements.some((e) => e.id === sel.boundViewportId && e.type !== "image") && (
                  <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, margin: "4px 0 6px" }} title={tr("The commonest codes of each layer are listed; the rest are counted on one line. A long key flows into columns to fit the sheet.")}>{tr("Codes per layer")}
                    <select value={String(sel.codesPerLayer ?? (isLegendBox(sel) ? "all" : 12))} onChange={(e) => { const v = e.target.value === "all" ? "all" : Number(e.target.value); updateSelected({ codesPerLayer: v }); syncLegendFromView(sel.id, { perGroup: v }); }} style={{ fontSize: "var(--font-size-base)" }} aria-label={tr("Codes per layer")}>
                      <option value="12">12</option><option value="24">24</option><option value="all">{tr("all")}</option>
                    </select></label>
                )}
                {legendSyncState(sel, elements.find((el) => el.id === sel.boundViewportId)) === "stale" && ( /* TASKS.csv #2471 */
                  <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text-strong)", margin: "4px 0 8px", lineHeight: 1.4 }}>
                    {tr("The view was refreshed since these rows were edited: Load from view to update them.")}</div>
                )}
                {syncNotice && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-accent-dark)", margin: "4px 0 8px", lineHeight: 1.4 }}>{syncNotice}</div>}
              </>);
              const rowsStep = (<>
                {!!(sel.codeOrder || sel.loadedGroups?.length) && (() => { /* TASKS.csv #3199 — a recorded code order can be forgotten */
                  // the groups this legend orders: its own record, or one of its loaded groups that a legend of the project records
                  const groups = orderedGroupsOf(sel, projectCodeOrders(layoutPages, activeLayoutPageId, elements, sel.id));
                  if (!groups.length) return null;
                  const clear = () => {
                    const others = pagesHoldingOrder(layoutPages, activeLayoutPageId, groups);
                    // this page's legends are reachable here; another page's are cleared from that page (the line names them)
                    setElements((els) => clearCodeOrders(els, groups));
                    setSyncNotice(others.length
                      ? tr("Cleared on this page's legends. Legends on {pages} still hold an order for these layers and would bring it back: clear it there too.", { pages: others.join(", ") })
                      : tr("Cleared. Load from view lists the codes in their default order again."));
                  };
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", margin: "4px 0 8px", lineHeight: 1.4 }}>
                      <span title={tr("Every legend loaded from a view takes it.")}>{tr("Code order set for {groups}.", { groups: groups.join(", ") })}</span>
                      <button type="button" onClick={clear} className="gs-btn gs-btn--sm" title={tr("Forget the order on this page's legends; the rows stay as they are until the next Load from view")}>{tr("Clear the set order")}</button>
                      {pagesHoldingOrder(layoutPages, activeLayoutPageId, groups).length > 0 && <button type="button" onClick={() => { undoCheckpoint?.(); mapLayoutPagesElements((els) => clearCodeOrders(els, groups)); setSyncNotice(tr("Cleared on every page's legends. Load from view lists the codes in their default order again.")); }} className="gs-btn gs-btn--sm" title={tr("Forget the order on the legends of every page of this project")}>{tr("Clear it on every page")}</button> /* #3331 */}
                    </div>
                  );
                })()}
                {sel.items.map(([name, color, opt], i) => (
                  <div key={i} data-legend-row={i} style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 5, ...(opt?.colBreak ? { borderTop: "2px dashed var(--color-selected-border)", paddingTop: 4 } : {}) /* #3959 */, ...(legendDropAt === i ? { boxShadow: "0 -2px 0 var(--color-primary)" } : {}) /* part C: where it lands */ }}
                    onDragOver={(e) => { if (legendDrag.current == null) return; e.preventDefault(); if (legendDropAt !== i) setLegendDropAt(i); }}
                    onDrop={(e) => { e.preventDefault(); const from = legendDrag.current; legendDrag.current = null; moveLegendRowOf(sel, from, i); }}>
                    {sel.type === "legend" && <span draggable data-legend-grip={i} onDragStart={(e) => { legendDrag.current = i; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => { legendDrag.current = null; setLegendDropAt(null); }}
                      title={tr("Drag to move this row; a group heading moves its whole group")} aria-hidden="true" style={{ cursor: "grab", color: "var(--color-text-muted)", fontSize: "var(--font-size-base)", lineHeight: 1, userSelect: "none", flexShrink: 0 }}>{"\u283F"}</span>}{/* #3959 part C */}
                    {opt?.heading || opt?.ramp || opt?.note || opt?.image /* TASKS.csv #725 — a group heading or a ramp has no single colour; #1633 a note; #2747 an image */
                      ? <span title={opt.ramp || opt.image ? tr("Colour scale") : opt.note ? tr("Note") : tr("Group heading")} style={{ width: 24, height: 24, flexShrink: 0, borderRadius: 4, border: "1px solid var(--color-border)", background: opt.ramp ? `linear-gradient(to right, ${opt.ramp.colors.join(", ")})` : "transparent" }} />
                      : <input type="color" value={color} onChange={(e) => {
                        const items = sel.items.map((it, j) => j === i ? [it[0], e.target.value, ...it.slice(2)] : it);
                        updateSelected({ items });
                      }} style={{ width: 24, height: 24, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent", flexShrink: 0 }} />}
                    <input value={name} onChange={(e) => {
                      const items = sel.items.map((it, j) => j === i ? [e.target.value, ...it.slice(1)] : it);
                      updateSelected({ items });
                    }} style={{ ...inp, marginBottom: 0, flex: 1 }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                      <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => { if (i === 0) return; const items = sel.items.slice(); [items[i - 1], items[i]] = [items[i], items[i - 1]]; updateSelected({ items, ...keptOrder(sel, items) }); }}
                        style={{ cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "var(--color-border-light)" : "var(--color-text-secondary)", fontSize: "var(--font-size-xs)", lineHeight: 1 }} title={tr("Move up")}>▲</div>
                      <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => { if (i === sel.items.length - 1) return; const items = sel.items.slice(); [items[i + 1], items[i]] = [items[i], items[i + 1]]; updateSelected({ items, ...keptOrder(sel, items) }); }}
                        style={{ cursor: i === sel.items.length - 1 ? "default" : "pointer", color: i === sel.items.length - 1 ? "var(--color-border-light)" : "var(--color-text-secondary)", fontSize: "var(--font-size-xs)", lineHeight: 1 }} title={tr("Move down")}>▼</div>
                    </div>
                    {i > 0 && sel.type === "legend" && ( /* TASKS.csv #3959 — this row starts a new column of the legend (or joins the one before again) */
                      <div role="button" tabIndex={0} onKeyDown={activateOnKey} data-col-break={opt?.colBreak ? "on" : "off"} aria-pressed={!!opt?.colBreak} onClick={() => updateSelected({ items: toggleColumnBreak(sel.items, i) })}
                        title={opt?.colBreak ? tr("Join this row to the column before") : tr("Start a new column here")} aria-label={opt?.colBreak ? tr("Join this row to the column before") : tr("Start a new column here")}
                        style={{ cursor: "pointer", fontSize: "var(--font-size-sm)", lineHeight: 1, padding: "2px 3px", borderRadius: 3, color: opt?.colBreak ? "var(--color-primary)" : "var(--color-text-muted)", background: opt?.colBreak ? "var(--color-selected-bg)" : "transparent", flexShrink: 0 }}>{"\u2AF4"}</div>
                    )}
                    <Trash2 aria-label={tr("Remove this item")} title={tr("Remove this item")} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: sel.items.length > 1 ? "pointer" : "default", color: sel.items.length > 1 ? "var(--color-text-secondary)" : "var(--color-border-light)", flexShrink: 0 }}
                      onClick={() => { if (sel.items.length <= 1) return; updateSelected({ items: sel.items.filter((_, j) => j !== i) }); }} />
                  </div>
                ))}
                {sel.type === "legend" && <div data-legend-drop-end="" onDragOver={(e) => { if (legendDrag.current == null) return; e.preventDefault(); if (legendDropAt !== sel.items.length) setLegendDropAt(sel.items.length); }} onDrop={(e) => { e.preventDefault(); const from = legendDrag.current; legendDrag.current = null; moveLegendRowOf(sel, from, sel.items.length); }}
                  style={{ height: 8, marginBottom: 4, ...(legendDropAt === sel.items.length ? { boxShadow: "0 -2px 0 var(--color-primary)" } : {}) }} />}{/* #3959 part C: drop here for the end */}
                {sel.type === "legend" && hasColumnBreaks(sel.items) && <button type="button" onClick={() => updateSelected({ items: clearColumnBreaks(sel.items) })} className="gs-btn gs-btn--sm" style={{ marginBottom: 4 }}>{tr("Clear column breaks")}</button>}{/* #3959 */}
                {sel.type === "legend" && (() => { /* TASKS.csv #3959 part B — split into one legend per group, and join them again */
                  const canSplit = legendGroupsOf(sel.items).length >= 2;
                  const kin = sel.boundViewportId ? elements.filter((e) => e.type === "legend" && e.boundViewportId === sel.boundViewportId).length : 0;
                  if (!canSplit && kin < 2) return null;
                  return (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      {canSplit && <button type="button" data-legend-split="" onClick={splitSelectedLegend} className="gs-btn gs-btn--sm" title={tr("Each group (Lithology, Alteration, ...) becomes a legend of its own, bound to the same view")}>{tr("Split into one legend per group")}</button>}
                      {kin >= 2 && <button type="button" data-legend-join="" onClick={joinSelectedLegend} className="gs-btn gs-btn--sm" title={tr("The legends bound to this view on this page become one again")}>{tr("Join legends")}</button>}
                    </div>
                  );
                })()}
                <button onClick={() => updateSelected({ items: [...sel.items, ["Item", "#55606e"]] })} className="gs-btn gs-btn--block" style={{ marginTop: 2 }}>
                  <Plus size={12} />{" "}{tr("Add row")}</button>
              </>);
              return (
                <StepPane key={sel.id} id="layout-legend" helpPage="layout" label={tr("Legend")} top={<div style={{ marginTop: 4 }} />}
                  steps={[
                    { key: "source", label: tr("Source"), question: tr("Where from?"), body: sourceStep },
                    ...(sizeStep ? [{ key: "size", label: tr("Size"), question: tr("How big?"), body: sizeStep }] : []),
                    { key: "rows", label: tr("Rows"), question: tr("Which rows?"), body: rowsStep },
                  ]} />
              );
            })()}
            {sel.type === "viewport" && (
              <ViewportControls crsUnset={project?.crsSet === false} steepHoles={!!(sel.planView && sel.trueScale && allHolesSteep(tableCollars, holesInFrame(sel, tableCollars, frameTraces())))} /* #2473 */
                legendReloaded={elements.some((el) => el.type === "legend" && el.boundViewportId === sel.id && el.autoReloaded && el.loadedCapturedAt === sel.capturedAt)} /* #2471 */
                sel={sel} themes={themes} updateSelected={updateSelected} syncNotice={syncNotice}
                onRefresh={() => startViewportRender(sel.themeId, sel.id, sel.trueScale, { fixedScale: sel.fixedScale, elementW: sel.w, elementH: sel.h })}
                onLiveView={() => { updateSelected({ viewState: { ...(sel.viewState || {}), adjusted: false } }); startViewportRender(sel.themeId, sel.id, sel.trueScale, { fixedScale: sel.fixedScale, elementW: sel.w, elementH: sel.h, liveView: true }); }} /* #3145 */
                onRebind={(themeId) => startViewportRender(themeId, sel.id, sel.trueScale, { fixedScale: sel.fixedScale, elementW: sel.w, elementH: sel.h })}
                onEnter={() => startInteractiveViewportEdit(sel.themeId, sel.id, sel.trueScale, { fixedScale: sel.fixedScale, elementW: sel.w, elementH: sel.h })}
                onFit={() => fitViewport(sel)} hasHoles={(collars || []).length > 0} /* #1866 — the button's label */
                onFitAll={() => fitViewport(sel, { allHoles: true })} onCentre={() => fitViewport(sel, { keepScale: true })} /* #3371 */
                noHoleInFrame={(() => { // #3371 — a fixed scale that leaves none of the holes the view shows inside the frame
                  if (!(sel.fixedScale > 0) || sel.capturedFixedScale !== sel.fixedScale) return false;
                  const hs = fitHoleSet(collars, viewportHoleVisibility(sel, themes, viewerUiState)), cs = hs.ids ? (collars || []).filter((c) => hs.ids.has(c.hole_id)) : (collars || []);
                  const f = holesInFrame(sel, cs, frameTraces());
                  return !!f && cs.length > 0 && f.size === 0;
                })()}
                // TASKS.csv #1007 — Matt: "when I select the scale, it won't change. it only changes when I click on fit all
                // holes". Choosing a scale only stored it and waited for a Refresh; it now re-captures at once, centred where
                // the last capture was (as Fit does), so the frame shows that scale straight away. 0 = free (as framed).
                onRescale={(scale) => {
                  updateSelected(scale > 0 ? { fixedScale: scale, trueScale: true } : { fixedScale: 0 });
                  startViewportRender(sel.themeId, sel.id, scale > 0 ? true : sel.trueScale, { fixedScale: scale > 0 ? scale : 0, elementW: sel.w, elementH: sel.h, ...(sel.targetWorld ? { centreWorld: sel.targetWorld } : {}) });
                }}
                others={elements.filter((o) => o.type === "viewport" && o.id !== sel.id)} allViewports={elements.filter((o) => o.type === "viewport")} /* #1489 — numbered by page order */
                onSyncScaleBar={() => syncScaleBarForElement(sel, sel.worldHeightAtTarget, capturedSize(sel).h)}
                onSyncNorth={() => {
                  // TASKS.csv #67 — same pattern as onSyncScaleBar just above: apply this viewport's
                  // captured camera azimuth to the nearest existing north-arrow element, or add one if
                  // there isn't one yet. See the cameraAzimuthDeg comment in ViewerModule.jsx for how
                  // that angle is derived (reuses the compass rose's own -theta formula).
                  if (sel.cameraAzimuthDeg == null) return;
                  // #1477 — a frame turned on the sheet turns its north with it: the arrow is the camera azimuth plus the frame's rotation
                  // #1632 — and the arrow is tied to this view from now on (it follows refreshes, fits and rescales)
                  const deg = northRotationOf(sel);
                  setElements((els) => {
                    const hasNorth = els.some((el) => el.type === "north");
                    if (hasNorth) return els.map((el) => el.type === "north" ? { ...el, rotation: deg, boundTo: sel.id } : el);
                    return [...els, { id: `north_${Date.now()}`, type: "north", x: 1000, y: 40, rotation: deg, boundTo: sel.id }];
                  });
                }}
              />
            )}
            {/* "Each viewport and cross section need an option to assign a scale bar to it." Cross-
                section snapshots carry worldWidthAtCaptureM (see SectionWindow.jsx's snapshotToLayout)
                only when they came from the pop-out's "Snapshot to Layout" button — a plain imported
                photo or logo has no known real-world scale, so this stays hidden for those. */}
            {isDepthImage(sel) && <DepthScaleControls sel={sel} pageH={A4.h} updateSelected={updateSelected} onRedraw={sel.stripSpec && !sel.slice ? (ppm) => requestStripLogRedraw({ elementId: sel.id, spec: { ...sel.stripSpec, pxPerMeter: +ppm.toFixed(3) } }) : null} split={stripLogSplitFor(sel)} onSplit={() => splitStripLogOverPages(sel)} onWhole={() => setElements((els) => els.filter((e) => e.sliceCaptionOf !== sel.id).map((e) => (e.id === sel.id ? wholeStripLog(e) : e)))} /> /* TASKS.csv #1480; split: #3372 */}
            {isDepthImage(sel) && syncNotice && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-accent-dark)", margin: "4px 0 8px", lineHeight: 1.4 }}>{syncNotice}</div> /* #3372 — the split's line */}
            {sel.type === "image" && sel.worldWidthAtCaptureM != null && (
              <>
                <SectionScaleControls sel={sel} pageW={A4.w} pageH={A4.h} updateSelected={updateSelected} onResize={(next) => setElements((els) => followResize(els, sel.id, next, A4 /* #4279 — tied furniture stays on the sheet */))} onFigure={(patch) => { undoCheckpoint?.(); setElements((els) => redrawnFigure(els, sel.id, patch, SCALE_PRESETS)); }} />
                <button onClick={() => syncScaleBarForElement(sel, sel.worldWidthAtCaptureM, sel.w)} className="gs-btn gs-btn--block" style={{ marginTop: 4 }}>
                  <Ruler size={12} />{" "}{sel.planMap ? tr("Assign scale bar to this map") : tr("Assign scale bar to this section")}</button>
                {sel.planView && ( /* TASKS.csv #3194 — a Maps snapshot is north up at a known scale: the viewports' labelled grid */
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", margin: "6px 0" }}>
                    <input type="checkbox" disabled={!utmGridReady(sel)} checked={!!sel.utmGrid && utmGridReady(sel)} onChange={(e) => updateSelected({ utmGrid: e.target.checked })} />{tr("Coordinate grid (labelled)")}
                  </label>
                )}
                {syncNotice && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-accent-dark)", margin: "4px 0 8px", lineHeight: 1.4 }}>{syncNotice}</div>}
              </>
            )}
            {/* A plain imported photo/logo ("image" with no worldWidthAtCaptureM) has no known
                real-world scale — nothing to assign here, silently (no button shown at all), same as
                before. */}
            {/* TASKS.csv #19 — shape/annotation property editors */}
            {sel.type === "drillplan" && (() => { // TASKS.csv #1639 — the drill plan's scale, extent, labels and colours; #4070 part 4 — as steps (Frame, Holes, Colour), the rest in Fine-tune
              const traces = planTraces(tableCollars || [], survey, project?.desurveyMethod); // #3367 — kept per collars / survey / method
              const dd = drillPlanDrawing(sel, tableCollars || [], assays, assayElements, plannedHoles, traces, project?.desurveyMethod, project?.displayUnits /* #3382 */, sectionSource /* #5705 */); // assays: #2473; plannedHoles: #2259
              const lab = { fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "block", marginBottom: 6 };
              const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 8, lineHeight: 1.4 };
              const frameStep = (<>
                {dd.keyBox?.under > 0 && ( /* TASKS.csv #3376 — every corner of the frame holds a hole: the key covers some */
                  <div role="status" style={{ ...note, color: "var(--color-warn-text)" }}>{tr("The key covers {n} hole(s): enlarge the frame or move the centre.", { n: dd.keyBox.under })}</div>
                )}
                <label style={lab} title={tr("Any scale: type 1 : 6,000 or 1 : 7,500, which the list lacks.")}>{tr("Scale 1 :")}{/* TASKS.csv #3611 — a typed scale, as the section picture has */}
                  <select value={String(sel.scale)} onChange={(e) => updateSelected({ scale: Number(e.target.value) })} style={{ ...inp, marginTop: 4 }}>
                    {[...new Set([...SCALE_PRESETS, sel.scale])].sort((a, b) => a - b).map((s) => <option key={s} value={String(s)}>{printedScale(Number(s)).toLocaleString()}</option>)}
                  </select></label>
                <button onClick={() => { const fit = fitDrillPlan(holesToFit(sel, tableCollars || [], plannedHoles) /* #2259 */, sel.w, sel.h, SCALE_PRESETS, traces /* #3367 */); if (fit) updateSelected(fit); }} className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 8 }}><Maximize2 size={14} />{" "}{tr("Fit the holes")}</button>
                {(() => { const t = turnedFrameFit(holesToFit(sel, tableCollars || [], plannedHoles) /* #5129 — the same holes as Fit the holes, the planned ones along their trace */, sel.w, sel.h, SCALE_PRESETS, traces /* #3367 */); return t && sel.scale >= t.from ? ( /* TASKS.csv #2305 — the holes run the other way: offer the turned frame */
                  <div style={note}>{tr("Turned ({w} × {h} mm) the frame fits them at 1 : {scale}.", { w: Math.round(t.w / PX_PER_MM), h: Math.round(t.h / PX_PER_MM), scale: printedScale(t.scale).toLocaleString() })}{" "}
                    <button type="button" onClick={() => updateSelected({ w: t.w, h: t.h, scale: t.scale, centre: t.centre })} className="gs-btn gs-btn--block" style={{ display: "inline-flex", marginBottom: 0, padding: "1px 6px" }}>{tr("Turn the frame")}</button>
                    {(sel.x + t.w > A4.w - 10 || sel.y + t.h > A4.h - 10) && (A4.w > A4.h) === (t.w < t.h) && <>{" "}{/* TASKS.csv #3383 (2) — a 127 x 201 mm frame hung 28 mm off an A4 landscape sheet */}
                      {tr("Turned, it runs off this page: turn the page as well.")}{" "}
                      <button type="button" onClick={() => { const P = { w: A4.h, h: A4.w }; changePageFormat({ ...pageFormat, orientation: pageFormat.orientation === "landscape" ? "portrait" : "landscape" }); updateSelected({ w: t.w, h: t.h, scale: t.scale, centre: t.centre, ...(sel.x + t.w > P.w - 10 || sel.y + t.h > P.h - 10 ? { x: 40, y: 60 } : {}) }); }} className="gs-btn gs-btn--block" style={{ display: "inline-flex", marginBottom: 0, padding: "1px 6px" }}>{tr("Turn the frame and the page")}</button></>}
                  </div>) : null; })()}
                <button type="button" onClick={() => { const fit = fillFrame({ format: pageFormat, credit: creditsRef.current, elements, selectedId: sel.id }); /* TASKS.csv #4301 — the room the title, scale bar and credit leave (none: 10 mm margins) */ updateSelected(fit ? fit.frame : { x: 10 * PX_PER_MM, y: 10 * PX_PER_MM, w: A4.w - 20 * PX_PER_MM, h: A4.h - 20 * PX_PER_MM }); if (fit) setElements((els) => els.map((e) => (northInBand(e, fit.frame) ? { ...e, ...fit.north } : e))); reorderSelected("back"); /* TASKS.csv #3707 — behind the page's title, north arrow, scale bar, title block and credit, which it covered */ }} title={tr("The frame fills the room the title, scale bar and credit leave, behind them.")} className="gs-btn gs-btn--block" style={{ width: "100%", justifyContent: "center", marginBottom: 6 }}>{tr("Fill the page")}</button>{/* TASKS.csv #3611 */}
              </>);
              const holesStep = (<>
                {(sel.onlyChecked || hiddenIn(tableCollars, holeVisibilityNow()) > 0) && ( /* TASKS.csv #3605 */
                  <label style={{ ...lab, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!!sel.onlyChecked} onChange={(e) => updateSelected({ onlyChecked: e.target.checked })} />{tr("Only the {shown} of {total} holes checked in StrixViewer", { shown: ((tableCollars || []).length - hiddenIn(tableCollars, holeVisibilityNow())).toLocaleString(), total: (tableCollars || []).length.toLocaleString() })}</label>
                )}
                <label style={lab}>{tr("Holes containing")}<input type="text" value={sel.holeFilter || ""} placeholder={tr("all")} title={tr("Text in the hole id, or a collar field such as year=2024 (every field term must match)")} /* #2141 */ onChange={(e) => updateSelected({ holeFilter: e.target.value })} style={{ ...inp, marginTop: 4 }} /></label>
                {(() => { const sg = sel.holeFilter ? filterSuggestion(tableCollars, sel.holeFilter) : null; return sg ? <div role="note" style={{ ...note, color: "var(--color-warn-text)" }}>{tr("A space ends a term: did you mean {term}?", { term: sg })}</div> : null; })()}{/* TASKS.csv #3601 */}
                <label style={lab}>{tr("Labels")}<select value={sel.labels || "all"} onChange={(e) => updateSelected({ labels: e.target.value })} style={{ ...inp, marginTop: 4 }}>
                  <option value="all">{tr("Every hole")}</option>{/* TASKS.csv #3858 — with a leader where there is no room beside it */}
                  <option value="room">{tr("Only where there is room")}</option>
                  <option value="none">{tr("None")}</option>
                </select></label>
                {plannedHoles.length > 0 && <label style={{ ...lab, display: "flex", alignItems: "center", gap: 6 }} title={tr("The program's planned holes, dashed in the planned colour and labelled '(planned)', as in the 3D view and on sections")}>
                  <input type="checkbox" checked={showsPlanned(sel)} onChange={(e) => updateSelected({ showPlanned: e.target.checked })} />{tr("Show the planned holes ({n} in the frame)", { n: dd.planned.length })}</label>}{/* TASKS.csv #2259 */}
                <StepNumbers rows={[
                  { label: tr("Holes in the frame"), value: dd.holes.length.toLocaleString() },
                  { label: tr("Labelled"), value: `${dd.labels.placed.length.toLocaleString()} / ${dd.labelled.toLocaleString()}`, title: tr("Drawn from the collars and surveys, not the 3D view; the sheet says how the traces were drawn.") /* #3367 */ },
                  dd.labels.placed.some((l) => l.leader) && { label: tr("With a leader"), value: dd.labels.placed.filter((l) => l.leader).length.toLocaleString() },
                  dd.labels.skipped > 0 && { label: tr("No room for a label"), value: dd.labels.skipped.toLocaleString(), level: "some", title: tr("Named on the sheet.") },
                ]} />
              </>);
              const keyEdited = !!(sel.keyEdits && (sel.keyEdits.title || sel.keyEdits.note || Object.values(sel.keyEdits.rows || {}).some(Boolean)));
              const fine = (
                <AdvancedFold data-fine-tune="drillplan" changes={changedOf([[tr("Grid"), sel.gridM != null, false], [tr("Labels"), (sel.labelWith || "id") !== "id" || !!sel.labelFilter, false], [tr("Text size"), sel.fontPt || 7, 7], [tr("Key lines"), keyEdited, false]])}>
                  <label style={{ ...lab, display: "flex", alignItems: "center", gap: 6 }}>{tr("Typed scale 1 :")}<NumberInput min="1" step="100" value={Math.round(printedScale(sel.scale)) || ""} onChange={asEvent((e) => { const v = Number(e.target.value); if (v >= 1 && v !== Math.round(printedScale(sel.scale))) updateSelected({ scale: scaleFromPrinted(v) }); })} style={{ ...inp, marginBottom: 0, flex: 1, minWidth: 0 }} /></label>
                  <label style={{ ...lab, display: "flex", alignItems: "center", gap: 6 }} title={tr("The coordinate grid's spacing. Blank: about five lines across the frame; 0: no grid.")}>{acrossLabel(tr("Grid (m)"))}<NumberInput allowEmpty min="0" value={sel.gridM ?? ""} placeholder={tr("auto")} onChange={asEvent((e) => updateSelected({ gridM: e.target.value === "" ? undefined : Number(e.target.value) }))} style={{ width: 80 }} aria-label={acrossLabel(tr("Grid spacing (m)"))} /></label>{/* #2301 */}
                  <div style={{ display: "flex", gap: 6 }}>
                    <label style={{ ...lab, flex: 1 }}>{tr("Centre E")}<NumberInput value={Math.round(sel.centre?.x || 0)} onChange={asEvent((e) => updateSelected({ centre: { ...sel.centre, x: Number(e.target.value) } }))} style={inp} /></label>
                    <label style={{ ...lab, flex: 1 }}>{tr("Centre N")}<NumberInput value={Math.round(sel.centre?.y || 0)} onChange={asEvent((e) => updateSelected({ centre: { ...sel.centre, y: Number(e.target.value) } }))} style={inp} /></label>
                  </div>
                  {sel.labels !== "none" && colourByKind(sel.colourBy).kind === "bi" && <label style={lab}>{tr("Label with")}<select value={sel.labelWith || "id"} onChange={(e) => updateSelected({ labelWith: e.target.value })} style={{ ...inp, marginTop: 4 }}>
                    <option value="id">{tr("The hole id")}</option>
                    <option value="bi">{tr("The id and its best intercept (m @ grade), marked on the trace")}</option>
                  </select></label>}{/* TASKS.csv #3858 — the rule is the colour key's (cut-off, dilution, minimum) */}
                  {sel.labels !== "none" && <label style={lab}>{tr("Label only holes containing")}<input type="text" value={sel.labelFilter || ""} placeholder={tr("all")} onChange={(e) => updateSelected({ labelFilter: e.target.value })} style={{ ...inp, marginTop: 4 }} /></label>}
                  <label style={lab}>{tr("Text size (pt)")}<NumberInput min="5" max="12" step="0.5" value={sel.fontPt || 7} onChange={asEvent((e) => updateSelected({ fontPt: Math.max(5, Math.min(12, Number(e.target.value) || 7)) }))} style={{ ...inp, marginTop: 4 }} /></label>
                  {(dd.keyOriginal.title || dd.keyOriginal.rows.length > 0) && (() => { /* TASKS.csv #3415 — the key's lines, editable like a legend's rows; a blank box is the plan's own wording */
                    const ke = sel.keyEdits || {}, edited = !!(ke.title || ke.note || Object.values(ke.rows || {}).some(Boolean));
                    const setEdit = (k, v) => updateSelected({ keyEdits: { ...ke, [k]: v } }), setRow = (orig, v) => updateSelected({ keyEdits: { ...ke, rows: { ...(ke.rows || {}), [orig]: v } } });
                    const box = { ...inp, marginTop: 2, marginBottom: 4 };
                    return (
                      <details style={{ marginBottom: 8 }} open={edited || undefined}>
                        <summary style={{ cursor: "pointer", fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Edit the key's lines")}{edited ? " •" : ""}</summary>
                        <div style={{ ...note, margin: "4px 0" }}>{tr("A typed line replaces the plan's wording; clear it to go back.")}</div>
                        {dd.keyOriginal.title && <input type="text" aria-label={tr("Key title")} value={ke.title || ""} placeholder={dd.keyOriginal.title} onChange={(e) => setEdit("title", e.target.value)} style={box} />}
                        {dd.keyOriginal.note && <input type="text" aria-label={tr("Key note")} value={ke.note || ""} placeholder={dd.keyOriginal.note} onChange={(e) => setEdit("note", e.target.value)} style={box} />}
                        {dd.keyOriginal.rows.slice(0, 14).map((orig) => <input key={orig} type="text" aria-label={orig} value={(ke.rows || {})[orig] || ""} placeholder={orig} onChange={(e) => setRow(orig, e.target.value)} style={box} />)}
                        {dd.keyOriginal.rows.length > 14 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("({n} more not listed)", { n: dd.keyOriginal.rows.length - 14 })}</div>}
                        {edited && <button type="button" onClick={() => updateSelected({ keyEdits: null })} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "2px 7px" }}>{tr("Back to the plan's own wording")}</button>}
                      </details>
                    );
                  })()}
                  <FrameControls sel={sel} updateSelected={updateSelected} />
                </AdvancedFold>
              );
              return (
                <StepPane key={sel.id} id="layout-drillplan" helpPage="layout" label={tr("Drill plan")} fineTune={fine}
                  steps={[
                    { key: "frame", label: tr("Frame"), question: tr("What does it show?"), body: frameStep },
                    { key: "holes", label: tr("Holes"), question: tr("Which holes?"), body: holesStep },
                    { key: "colour", label: tr("Colour"), question: tr("Coloured by?"), body: <DrillPlanColourControls sel={sel} updateSelected={updateSelected} collars={tableCollars || []} assayElements={assayElements} colouring={dd.colouring} inp={inp} /> /* TASKS.csv #2473 — replaces the series tick */ },
                  ]} />
              );
            })()}
            {sel.type === "rect" && (
              <>
                <ColorRow label={tr("Stroke")} value={sel.stroke} onChange={(v) => updateSelected({ stroke: v })} />
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Stroke width")}<NumberInput min="0" value={sel.strokeWidth} onChange={asEvent((e) => updateSelected({ strokeWidth: Math.max(0, Number(e.target.value) || 0) }))} style={inp} />
                </label>
                <ColorRow label={tr("Fill")} value={sel.fill} onChange={(v) => updateSelected({ fill: v })} />
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <input type="checkbox" checked={sel.fillOpacity > 0} onChange={(e) => updateSelected({ fillOpacity: e.target.checked ? 1 : 0 })} />{" "}{tr("Filled")}</label>
              </>
            )}
            {sel.type === "arrow" && (
              <>
                <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                  <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("Length")}<NumberInput min="10" value={sel.length} onChange={asEvent((e) => updateSelected({ length: Math.max(10, Number(e.target.value) || sel.length) }))} style={{ ...inp, marginTop: 4, marginBottom: 0 }} />
                  </label>
                  <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("Angle (°)")}<NumberInput value={sel.angle} onChange={asEvent((e) => updateSelected({ angle: Number(e.target.value) || 0 }))} style={{ ...inp, marginTop: 4, marginBottom: 0 }} />
                  </label>
                </div>
                <ColorRow label={tr("Colour")} value={sel.stroke} onChange={(v) => updateSelected({ stroke: v })} />
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Stroke width")}<NumberInput min="0.5" value={sel.strokeWidth} onChange={asEvent((e) => updateSelected({ strokeWidth: Math.max(0.5, Number(e.target.value) || 1) }))} style={inp} />
                </label>
              </>
            )}
            {sel.type === "callout" && (
              <>
                <ColorRow label={tr("Fill")} value={sel.fill} onChange={(v) => updateSelected({ fill: v })} />
                <ColorRow label={tr("Border")} value={sel.stroke} onChange={(v) => updateSelected({ stroke: v })} />
              </>
            )}
            {sel.type === "freehand" && (
              <>
                <ColorRow label={tr("Colour")} value={sel.stroke} onChange={(v) => updateSelected({ stroke: v })} />
                <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Stroke width")}<NumberInput min="0.5" value={sel.strokeWidth} onChange={asEvent((e) => updateSelected({ strokeWidth: Math.max(0.5, Number(e.target.value) || 1) }))} style={inp} />
                </label>
              </>
            )}
            <button onClick={removeSelected} className="gs-btn gs-btn--block" style={{ background: "#2a1a1a", border: "1px solid var(--color-danger-border-strong)", color: "var(--color-danger-text)", marginTop: 10 }}>{tr("Remove element")}</button>
          </>
        )}

        {/* TASKS.csv #18 — saved layout templates */}
        {templatesOpen && <div className="ge-section-label" style={{ marginTop: 20 }}>{tr("Templates")}</div>}
        {templatesOpen && ( /* TASKS.csv #1868 — starter templates first, then this project's, then Import */
          <div style={{ marginBottom: 8, padding: 6, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6 }}>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", padding: "2px 7px" }}>{tr("Starter templates: a neatline, title and title block.")}</div>
            {STOCK_TEMPLATES.map((t) => <div key={t.id} role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => loadTemplate({ ...t, stock: true })} style={{ padding: "5px 7px", fontSize: "var(--font-size-base)", color: "var(--color-text)", cursor: "pointer", borderRadius: 4 }} onMouseEnter={(e) => e.currentTarget.style.background = "var(--color-hover-bg)"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>{tr(t.name)}</div>)}
            {layoutTemplates.length > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", padding: "6px 7px 2px", borderTop: "1px solid var(--color-border)", marginTop: 4 }}>{tr("Saved in this project")}</div>}
          <div style={{ maxHeight: 180, overflowY: "auto" }}>
            {layoutTemplates.map((t) => (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 7px", borderRadius: 4 }}
                onMouseEnter={(e) => e.currentTarget.style.background = "var(--color-hover-bg)"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => loadTemplate(t)} style={{ flex: 1, fontSize: "var(--font-size-base)", color: "var(--color-text)", cursor: "pointer" }}>{t.name}</span>
                <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("{elements} el.", { elements: t.elements.length })}</span>
                <Download role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} aria-label={tr("Export the template \"{name}\" as a file", { name: t.name })} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={() => exportTemplate(t)} />{/* #1868 */}
                {hasComputerTemplates() && <HardDrive role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} aria-label={tr("Keep the template \"{name}\" on this computer, for every project", { name: t.name })} title={tr("Keep the template \"{name}\" on this computer, for every project", { name: t.name })} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={() => keepOnComputer(t)} />}{/* #1487 */}
                <Trash2 role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} onClick={async () => { if (await confirmDestructive(tr("Delete template \"{name}\"?", { name: t.name }))) deleteLayoutTemplate(t.id); }} aria-label={tr("Delete template \"{name}\"", { name: t.name })} title={tr("Delete template \"{name}\"", { name: t.name })} />
              </div>
            ))}
          </div>
            <ComputerTemplates onLoad={loadTemplate} refreshKey={computerTplKey} onMessage={setTemplateMsg} />{/* #1487 */}
            <div style={{ display: "flex", gap: 6, alignItems: "center", borderTop: "1px solid var(--color-border)", marginTop: 4, paddingTop: 6 }}>
              <button type="button" onClick={() => templateInput.current?.click()} className="gs-btn gs-btn--sm"><Upload size={12} /> {tr("Import template…")}</button>
            </div>
            {templateMsg && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", padding: "4px 7px", lineHeight: 1.4 }}>{typeof templateMsg === "string" ? templateMsg : templateMsg.text}{templateMsg.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{templateMsg.more}</div></MoreFold>}</div>}
          </div>
        )}

        {/* TASKS.csv #67 — QGIS-style alignment grid + rulers. */}
        <div className="ge-section-label" style={{ marginTop: 20 }}>{tr("View")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
          <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setShowGrid((v) => !v)} style={{ cursor: "pointer", color: showGrid ? "var(--color-accent)" : "var(--color-text-disabled)" }} title={showGrid ? tr("Hide grid") : tr("Show grid")}>
            <Grid3x3 size={14} />
          </div>
          <div style={{ flex: 1, fontSize: "var(--font-size-base)", color: showGrid ? "var(--color-text)" : "var(--color-text-faint)" }}>{tr("Grid + snap")}</div>
          {metersPerPx ? (
            <>
              <NumberInput min={1} value={gridMeters} onChange={asEvent((e) => setGridMeters(Math.max(1, Number(e.target.value) || 100)))} style={{ width: 46, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, color: "var(--color-text)", fontSize: "var(--font-size-sm)", padding: "3px 5px" }} />
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{mapUnit()}</span>
            </>
          ) : (
            <>
              <NumberInput min={1} value={gridMm} onChange={asEvent((e) => setGridMm(Math.max(1, Number(e.target.value) || 10)))} style={{ width: 46, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, color: "var(--color-text)", fontSize: "var(--font-size-sm)", padding: "3px 5px" }} />
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("mm")}</span>
            </>
          )}
        </div>
        {/* TASKS.csv #101 — bind the grid's real-world spacing to a Viewport's own captured scale
            instead of a fixed paper-space mm value, so a "100m grid" can sit directly over the map
            the way a printed topo sheet's grid would, staying correct across refreshes/rebinds. */}
        <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>{tr("Bind grid to viewport")}<select value={gridBoundViewportId} onChange={(e) => setGridBoundViewportId(e.target.value)} style={inp}>
            <option value="">{tr("None — free {gridMm}mm grid", { gridMm })}</option>
            {elements.filter((el) => el.type === "viewport").map((el, i) => (
              <option key={el.id} value={el.id}>
                {viewportName(el, i, themes)}{el.worldHeightAtTarget ? "" : tr(" (not rendered yet)")}
              </option>
            ))}
          </select>
        </label>
        {gridBoundViewportId && !metersPerPx && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 10, lineHeight: 1.4 }}>{tr("Refresh that viewport once to get a scale to bind to.")}</div>
        )}
        {metersPerPx && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 10, lineHeight: 1.4 }}>{acrossFilled(tr("Grid spacing is {gridMeters} m on the ground, following that viewport."), { gridMeters })}</div>
        )}

      </div>

      <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      <div className="ge-main" style={{ overflow: "auto", background: "#0a0d11", padding: 0, display: "flex", flexDirection: "column" }}>
        {/* TASKS.csv #69 — multiple layout pages. Own row above the page canvas rather than folded
            into the sidebar, so it reads as "which page am I looking at" the same way browser/editor
            tabs do, right next to the thing it switches. Hidden on print (see app.css) — only the
            active page's canvas below should ever end up on paper. */}
        <div className="ge-layout-pagebar" style={{ display: "flex", alignItems: "center", gap: 4, padding: "10px 30px 0", flexShrink: 0, minWidth: 0 }}>
          {/* TASKS.csv #1636 — the tabs scroll in their own strip; the page controls after it stay on screen (44 atlas pages pushed them off) */}
          <div className="ge-layout-pagetabs" style={{ display: "flex", alignItems: "center", gap: 4, flex: "1 1 auto", minWidth: 60, overflowX: "auto", overflowY: "hidden", scrollbarWidth: "thin" }}>
          {layoutPages.map((p) => {
            const isActive = p.id === activeLayoutPageId;
            return (
              <div role="button" tabIndex={0} onKeyDown={activateOnKey}
                key={p.id}
                onClick={() => switchLayoutPage(p.id)}
                title={p.name}
                style={{
                  display: "flex", alignItems: "center", gap: 6, maxWidth: 160, padding: "5px 9px",
                  background: isActive ? "var(--color-bg-subtle)" : "var(--color-bg)", border: `1px solid ${isActive ? "var(--color-selected-border)" : "#f0f1f3"}`,
                  borderBottom: isActive ? "1px solid var(--color-bg-subtle)" : "1px solid #f0f1f3", borderRadius: "6px 6px 0 0",
                  color: isActive ? "var(--color-text)" : "var(--color-text-faint)", fontSize: "var(--font-size-base)", cursor: "pointer", position: "relative", top: 1,
                }}
              >
                <span
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  onDoubleClick={(e) => { e.stopPropagation(); askPrompt("Rename page", p.name, (name) => { if (name) renameLayoutPage(p.id, name); }); }}
                >
                  {p.name}
                </span>
                <Trash2 role="button" tabIndex={0} onKeyDown={activateOnKey}
                  aria-label={tr("Delete page \"{name}\"", { name: p.name })} title={tr("Delete page \"{name}\"", { name: p.name })} /* TASKS.csv #238 — was keyboard-reachable but nameless */
                  size={12}
                  style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
                  onClick={async (e) => { e.stopPropagation(); if (await askConfirm(tr("Delete page \"{name}\"? (Ctrl+Z undoes this.)", { name: p.name }))) deleteLayoutPage(p.id); }}
                />
              </div>
            );
          })}
          <button data-btn-own=""
            onClick={() => { // TASKS.csv #3028 (5) — the current page's paper (an A3 project's second page was A4 landscape), its starter laid out for it
              const fmt = activePage?.format;
              if (!fmt) { addLayoutPage(); return; }
              const [id] = addLayoutPages([{ name: `Page ${layoutPages.length + 1}`, elements: starterFor(fmt, creditsRef.current) }]);
              if (id) setLayoutPageFormat(id, fmt);
            }}
            title={tr("Add page")}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, marginBottom: 2, background: "transparent", border: "1px solid transparent", borderRadius: 5, color: "var(--color-text-muted)", cursor: "pointer" }}
          >
            <Plus size={14} />
          </button>
          </div>
          {layoutPages.length > 8 && ( /* #1636 — a picker for many pages */
            <select value={activeLayoutPageId} onChange={(e) => switchLayoutPage(e.target.value)} aria-label={tr("Go to page")} title={tr("Go to page")}
              style={{ height: 22, marginBottom: 2, marginLeft: 4, maxWidth: 170, flexShrink: 0, fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
              {layoutPages.map((p, i) => <option key={p.id} value={p.id}>{`${i + 1}. ${p.name}`}</option>)}
            </select>
          )}
          {activePage?.batch && (() => { // #1636 — the generated pages of this one's run, in one action
            const ids = layoutPages.filter((p) => p.batch === activePage.batch).map((p) => p.id);
            return ids.length > 1 ? <button data-btn-own="" onClick={async () => { if (await askConfirm(tr("Delete the {n} pages generated with this one? (Ctrl+Z undoes this.)", { n: ids.length }))) deleteLayoutPage(ids); }}
              style={{ height: 22, marginBottom: 2, marginLeft: 4, padding: "0 8px", flexShrink: 0, background: "transparent", border: "1px solid var(--color-border)", borderRadius: 5, color: "var(--color-text-faint)", fontSize: "var(--font-size-sm)", cursor: "pointer" }}>
              {tr("Remove these {n} generated pages", { n: ids.length })}</button> : null;
          })()}
          {/* TASKS.csv #398 — paper size / orientation of this page (also used for its PDF export). */}
          <select
            value={pageFormat.size}
            onChange={(e) => changePageFormat({ ...pageFormat, size: e.target.value }) /* #2312 */}
            aria-label={tr("Paper size")} title={tr("Paper size of this page (also used for its PDF export)")}
            style={{ height: 22, marginBottom: 2, marginLeft: 8, fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}
          >
            {Object.entries(PAGE_FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
          </select>
          <select
            value={pageFormat.orientation}
            onChange={(e) => changePageFormat({ ...pageFormat, orientation: e.target.value }) /* #2312 */}
            aria-label={tr("Orientation")} title={tr("Page orientation")}
            style={{ height: 22, marginBottom: 2, marginLeft: 4, fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}
          >
            <option value="landscape">{tr("Landscape")}</option>
            <option value="portrait">{tr("Portrait")}</option>
          </select>
          {formatNote && <span role="status" style={{ marginLeft: 8, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", maxWidth: 360, lineHeight: 1.3 }}>{formatNote} <button data-btn-own="" type="button" onClick={() => setFormatNote("")} aria-label={tr("Dismiss")} style={{ border: "none", background: "none", cursor: "pointer", color: "inherit", padding: 0 }}>×</button></span>}{/* #2312 */}
          {/* TASKS.csv #3603 — the Layout help page (F1 opens it too) */}
          <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" style={{ marginInlineStart: 8 }} onClick={() => openHelp("layout")} aria-label={tr("Help: {name}", { name: tr("Layout") })} title={tr("Help for this tool (F1, works offline)")}>?</button>
          {/* TASKS.csv #909 — canvas zoom and the PNG export's resolution */}
          <select value={zoomChoice} onChange={(e) => setZoom(e.target.value)} aria-label={tr("Zoom")} title={tr("Zoom of the sheet on screen (the paper size does not change)")}
            style={{ height: 22, marginBottom: 2, marginLeft: 8, fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
            <option value="fit">{tr("Fit page ({pct} %)", { pct: Math.round(fitZoom * 100) })}</option>
            {[0.5, 0.75, 1, 1.5, 2].map((z) => <option key={z} value={String(z)}>{Math.round(z * 100)} %</option>)}
          </select>
          <select value={String(pngDpi)} onChange={(e) => { const v = Number(e.target.value) || 300; setPngDpi(v); try { localStorage.setItem("geostrix.layoutPngDpi", String(v)); } catch { /* storage unavailable */ } }} aria-label={tr("PNG resolution")} title={tr("Resolution of Export PNG")}
            style={{ height: 22, marginBottom: 2, marginLeft: 4, fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
            {[150, 200, 300].map((d) => <option key={d} value={String(d)}>{tr("PNG {dpi} dpi", { dpi: d })}</option>)}
          </select>
          <button data-btn-own=""
            onClick={() => setAtlasModalOpen(true)}
            title={tr("One page per hole or section, from this page")}
            style={{ display: "flex", alignItems: "center", gap: 4, height: 22, marginBottom: 2, marginLeft: 4, padding: "0 8px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, color: "var(--color-text)", fontSize: "var(--font-size-sm)", cursor: "pointer" }} /* TASKS.csv #1776 — drawn like the page bar's selects beside it: grey on the dark bar read as disabled */
          >
            <LayoutGrid size={12} />{" "}{tr("Atlas…")}</button>
          {exportNote && ( /* TASKS.csv #908 */
            <span role={exportNote.error ? "alert" : "status"} style={{ marginLeft: 10, marginBottom: 2, fontSize: "var(--font-size-sm)", color: exportNote.error ? "var(--color-danger-fg)" : "var(--color-accent-dark)", display: "flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={[exportNote.text, exportNote.message].filter(Boolean).join("\n")}>
              {exportNote.text}
              <X size={12} role="button" tabIndex={0} aria-label={tr("Dismiss message")} style={{ cursor: "pointer", flexShrink: 0 }} onClick={() => setExportNote(null)} onKeyDown={activateOnKey} />
            </span>
          )}
        </div>
        {landedHere && ( /* TASKS.csv #5212 */
            <span data-section-landed="" role="status" style={{ padding: "6px 30px 0", fontSize: "var(--font-size-sm)", color: "var(--color-accent-dark)", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            {landed.closed ? tr("Closed.") : tr("On {page}", { page: landed.page })}
              {!landed.closed && <button type="button" className="gs-btn gs-btn--sm" onClick={async () => { const r = await showSection(landed.id); if (!r?.ok) setLanded({ ...landed, closed: true }); }}>{tr("Back to section")}</button>}
              <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" onClick={() => requestLayoutPrint()}>{tr("Export PDF")}</button>
              <X size={12} role="button" tabIndex={0} aria-label={tr("Close")} style={{ cursor: "pointer", flexShrink: 0 }} onClick={() => setLanded(null)} onKeyDown={activateOnKey} />
            </span>
          )}
        {atlasModalOpen && (
          <GenerateAtlasModal
            onClose={() => setAtlasModalOpen(false)}
            templateElements={elements}
            collars={tableCollars} /* #1772 — the same survey fallback as the collar table */
            layers={layers}
            legendOverride={viewerUiState?.legendOverride} // TASKS.csv #1092 — the 3D legend's colours / names
            sections={sections}
            addLayoutPages={(pgs) => addPagesOnPaper(addLayoutPages, setLayoutPageFormat, pgs, activePage?.format) /* #3370 — laid out for this page's paper, so made on it */}
            page={A4}
            assays={assays} assayElements={assayElements} /* #1480 — assay tracks on the strip logs */
          />
        )}
        {/* TASKS.csv #788 — the sheet is physical paper (rulers from the left, x in mm): it stays left-to-right in Arabic, or an RTL scroll would open on the page's right edge */}
        <div dir="ltr" ref={areaRef} style={{ overflow: "auto", padding: 30, flex: 1 }}>
        {!startCardClosed && elements.every((el) => LAYOUT_STARTER_IDS.has(el.id)) && ( /* TASKS.csv #3939 — the first screen: a sheet in one click, over the page */
          <div style={{ position: "sticky", top: 0, left: 0, height: 0, zIndex: 6, display: "flex", justifyContent: "center", alignItems: "flex-start", pointerEvents: "none" }}>{/* flex-start: a zero-height row must not squash the card */}
            <div dir="auto" style={{ marginTop: 110, display: "flex", justifyContent: "center", alignItems: "flex-start", width: "100%" }}>
              <LayoutStartCard onClose={() => setStartCardClosed(true)} onMake={(k) => makeSheet(k)} onCurrentView={() => startViewportRender(null, "new")} sheets={[ // the ribbon's Sheets group, same conditions and words
                { kind: "plan", label: "Plan map", disabled: !collars.length && !(plannedHoles || []).length, reason: "Import collars or plan a hole first", title: "A new page with a drill plan of every hole at a round scale, plus key, north arrow, scale bar, title and data credit.", need: "Needs collars" /* #4292 (11) — said under a disabled tile */ },
                { kind: "section", label: "Cross-section", disabled: !sheetSrc.section, reason: "Send a section to Layout first (Snapshot in the section window)", title: "A new page with the newest section sent to Layout at a round scale, plus legend, north arrow, scale bar, title and data credit.", need: "Needs a section" },
                { kind: "log", label: "Hole log", disabled: !sheetSrc.log, reason: "Send a strip log to Layout first (Add to Layout in the strip log)", title: "A new portrait page: the newest strip log sent to Layout at the page's height, with its legend, a title and the data credit", need: "Needs a strip log" },
                { kind: "intercepts", label: "Intercepts table", disabled: !sheetSrc.intercepts, reason: "Put a Best intercepts table on a page first (Best intercepts in StrixViewer)", title: "A new page: the newest Best intercepts table, with a title and the data credit", need: "Needs a table" },
              ]} />
            </div>
          </div>
        )}
        <div style={{ width: (18 + A4.w) * zoom, height: (18 + A4.h) * zoom, margin: "0 auto" }}>{/* TASKS.csv #909 — the scaled sheet's footprint, so the area scrolls to it */}
        <div style={{ display: "inline-grid", gridTemplateColumns: "18px auto", gridTemplateRows: "18px auto", transform: `scale(${zoom})`, transformOrigin: "top left", "--lz": zoom }}>{/* --lz: TASKS.csv #965 — the editing chrome divides by it to keep its screen size */}
          <div />
          <Ruler2D axis="x" length={A4.w} mmStep={gridMm} />
          <Ruler2D axis="y" length={A4.h} mmStep={gridMm} />
          <div
            ref={pageRef}
            className="ge-layout-page"
            style={{
              width: A4.w, height: A4.h, background: "var(--color-paper)" /* #3966: white, as printed (was #fbfbf8) */, position: "relative", boxShadow: "0 4px 30px rgba(0,0,0,0.5)",
              cursor: freehandTool ? "crosshair" : "default",
              outline: dragOverPage ? "2px dashed var(--color-info)" : "none", outlineOffset: 2,
              backgroundImage: showGrid
                ? `linear-gradient(to right, rgba(74,155,224,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(74,155,224,0.18) 1px, transparent 1px)`
                : "none",
              backgroundSize: showGrid ? `${gridSnapPx}px ${gridSnapPx}px` : "auto",
            }}
            // Bug fix, part of the "creating numerous lines" report: starting a freehand stroke on top
            // of an existing element (the default title/legend/north-arrow/scale-bar all sit on a
            // fresh page) used to hit that ELEMENT's own onMouseDown first (which calls
            // e.stopPropagation()), so the click selected/dragged that element instead of drawing —
            // the freehand tool stayed "on" the whole time since startFreehand() was never reached to
            // turn it off, so the very next click ANYWHERE (even an unrelated selection click) would
            // also try to draw, compounding into stray strokes. Capturing mousedown here, before it
            // reaches any child element, means a freehand stroke always starts exactly where the user
            // pressed down, regardless of what's underneath — and reliably turns the tool back off on
            // mouseup every time.
            onMouseDownCapture={(e) => { if (freehandTool) { e.stopPropagation(); startFreehand(e); } }}
            onMouseDown={(e) => { if (freehandTool) return; setSelected(null); setMultiSelected(new Set()); }}
            onDragOver={(e) => { e.preventDefault(); setDragOverPage(true); }}
            onDragLeave={() => setDragOverPage(false)}
            onDrop={onPageDrop}
          >
          {/* TASKS.csv #993 — a locked element is marked on the sheet (not in print): it ignored drags with no sign why */}
          {elements.filter((el) => el.locked).map((el) => (
            <Lock key={`lock_${el.id}`} size={11} aria-hidden="true" style={{ position: "absolute", left: el.x - 13, top: el.y - 13, color: "var(--color-text-muted)", pointerEvents: "none", zIndex: 4 }} />
          ))}
          {withLiveScaleBars(elements).map((el) => (
            <LayoutElement key={el.id} el={el} selected={selected === el.id} multiSelected={multiSelected.size > 1 && multiSelected.has(el.id)} onDown={(e) => { e.stopPropagation(); onDown(e, el); }} onSelect={(id) => { if (selected !== id) { setSelected(id); setMultiSelected(new Set()); } }} onResizeStart={onResizeStart} ctx={textCtx} onTextEdit={(id, text) => setElements((els) => els.map((x) => (x.id === id ? { ...x, text } : x)))} /* #2944 */ onLegendCols={setLegendColsFor} /* #3959 */ onLegendMove={moveLegendRowOf} onFigureLabels={(id, key, off) => { undoCheckpoint?.(); setElements((els) => els.map((x) => (x.id === id ? { ...x, figureOpts: { ...x.figureOpts, offsets: { ...x.figureOpts.offsets, [key]: off } } } : x))); }} /* #3959 part C */ />
          ))}
          {elements.filter((el) => oldLegends.includes(el.id)).map((el) => ( /* TASKS.csv #5778 */
            <div key={`old_${el.id}`} role="status" data-old-legend={el.id} onMouseDown={(e) => e.stopPropagation()} style={{ position: "absolute", left: el.x, top: el.y, transform: "translateY(calc(-100% - 4px)) scale(calc(1 / var(--lz, 1)))", transformOrigin: "left bottom", width: 230, zIndex: 6, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 4, padding: "4px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text-strong)", lineHeight: 1.35 }}>
              {tr("This legend no longer matches its map: load it again.")}{" "}
              <button type="button" className="gs-btn gs-btn--sm" onClick={() => syncLegendFromView(el.id)}><RefreshCw size={11} /> {tr("Load from view / section")}</button>
            </div>
          ))}
          {guides.map((g, i) => ( /* TASKS.csv #910 */
            <div key={`guide${i}`} style={g.axis === "x"
              ? { position: "absolute", left: g.at, top: 0, width: 0, height: A4.h, borderLeft: "calc(1px / var(--lz, 1)) dashed var(--color-guide)", pointerEvents: "none", zIndex: 5 }
              : { position: "absolute", top: g.at, left: 0, height: 0, width: A4.w, borderTop: "calc(1px / var(--lz, 1)) dashed var(--color-guide)", pointerEvents: "none", zIndex: 5 }} />
          ))}
          {freehandPoints.length > 1 && (
            <svg style={{ position: "absolute", inset: 0, pointerEvents: "none" }} width={A4.w} height={A4.h}>
              <polyline points={freehandPoints.map((p) => p.join(",")).join(" ")} fill="none" stroke="#4a9be0" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          )}
          </div>
        </div>
        </div>
        </div>
      </div>
      {promptState && (
        <PromptModal
          title={promptState.title}
          defaultValue={promptState.defaultValue}
          onCancel={() => setPromptState(null)}
          onConfirm={(value) => { promptState.onSubmit(value); setPromptState(null); }}
        />
      )}
    </div>
  );
}

// TASKS.csv #67 — a plain CSS/SVG ruler bar (top: horizontal, left: vertical) with tick marks every
// mmStep and a numbered label every 5th tick, matching the page's own ~96dpi assumption (PX_PER_MM).
// Purely a visual reference alongside the grid overlay — not interactive (no drag-to-place guides).
function Ruler2D({ axis, length, mmStep }) {
  const ticks = [];
  for (let mm = 0, i = 0; mm * PX_PER_MM <= length; mm += mmStep, i++) {
    ticks.push({ px: mm * PX_PER_MM, major: i % 5 === 0, mm });
  }
  const isX = axis === "x";
  return (
    <div style={{ position: "relative", width: isX ? length : 18, height: isX ? 18 : length, background: "var(--color-bg)", overflow: "hidden", flexShrink: 0 }}>
      {ticks.map((t, i) => (
        <div key={i} style={isX
          ? { position: "absolute", left: t.px, top: 0, width: 1, height: t.major ? 10 : 5, background: "#eef1f4" }
          : { position: "absolute", top: t.px, left: 0, height: 1, width: t.major ? 10 : 5, background: "#eef1f4" }
        } />
      ))}
      {ticks.filter((t) => t.major).map((t, i) => (
        <div key={`l${i}`} style={isX
          ? { position: "absolute", left: t.px + 2, top: 9, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", fontFamily: "'Exo 2', system-ui, sans-serif" }
          : { position: "absolute", top: t.px + 2, left: 9, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", fontFamily: "'Exo 2', system-ui, sans-serif", writingMode: "vertical-rl" }
        }>{t.mm}</div>
      ))}
    </div>
  );
}

// Sidebar controls for a selected "viewport" element (TASKS.csv #46): rebind to a different theme,
// refresh (re-render the same theme — picks up any data/view changes made since it was last
// captured), rotate, customize the frame (QGIS-style border), and see/apply the approximate scale.
// TASKS.csv #399 — labelled UTM coordinate grid over a viewport. Only offered for a TOP-DOWN, TRUE-SCALE
// (orthographic) capture: then every pixel is the same size on the ground, so easting/northing lines
// can be placed exactly. A perspective or oblique capture has no single metres-per-pixel, and a grid on
// it would be a confident-looking fiction. Lines follow the capture's camera azimuth (a rotated map gets
// rotated grid lines); labels sit where each line meets the frame.
// TASKS.csv #1489 — one name for a viewport in every list (the legend binding showed 'viewport_1793684369148', the grid binding
// two identical 'Viewport' entries, the overview list 'Viewport 1 (1 : 25,000)'): its theme's name or 'Viewport n' by its order
// on the page, and the scale it was set to
function viewportName(el, i, themes) {
  const theme = (themes || []).find((t) => t.id === el.themeId)?.name;
  return `${theme || tr("Viewport {n}", { n: i + 1 })}${el.fixedScale > 0 ? ` (1 : ${printedScale(el.fixedScale).toLocaleString()})` : ""}`;
}
function UtmGridOverlay({ el, crs = "" }) {
  const W = el.w, H = el.h, m = el.worldHeightAtTarget / H; // metres per page px
  // screen-up points at bearing beta = -azimuth (see ViewerModule's cameraAzimuthDeg comment)
  const beta = (-(el.cameraAzimuthDeg || 0) * Math.PI) / 180, cb = Math.cos(beta), sb = Math.sin(beta);
  const E0 = el.targetWorld.x, N0 = el.targetWorld.y;
  // world of a page point (u right, v down, from the centre): E = E0 + m(u cb - v sb), N = N0 - m(u sb + v cb)
  const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map(([u, v]) => [E0 + m * (u * cb - v * sb), N0 - m * (u * sb + v * cb)]);
  const eMin = Math.min(...corners.map((c) => c[0])), eMax = Math.max(...corners.map((c) => c[0]));
  const nMin = Math.min(...corners.map((c) => c[1])), nMax = Math.max(...corners.map((c) => c[1]));
  const step = legibleGridStep(el.utmGridStep > 0 ? el.utmGridStep : niceGridStep(Math.max(eMax - eMin, nMax - nMin)), m).step; // #1488 — never closer than 10 mm on paper
  const clip = (nx, ny, c) => clipLineToFrame(nx, ny, c, W, H); // #4763 — a line clipped to the frame (page px, centred)
  const lines = [];
  for (const e of gridValues(eMin, eMax, step)) { // #4764 — k·step, labelled to the step's decimals
    const seg = clip(cb, -sb, (e - E0) / m); // E = e  <=>  u cb - v sb = (e - E0)/m
    if (seg) lines.push({ key: `e${e}`, seg, label: `${gridLabel(e, step)} E` });
  }
  for (const n of gridValues(nMin, nMax, step)) {
    const seg = clip(-sb, -cb, (n - N0) / m); // N = n  <=>  -(u sb + v cb) = (n - N0)/m
    if (seg) lines.push({ key: `n${n}`, seg, label: `${gridLabel(n, step)} N` });
  }
  const toPx = ([u, v]) => [u + W / 2, v + H / 2];
  // #1488 — a label that would print over another (or over the grid's own note, bottom left) is left off; its line stays
  const fpx = printPx(printPt.caption), estW = (s) => s.length * fpx * 0.56;
  const gridNote = crs ? acrossFilled(tr("Grid: {crs}, {step} m"), { crs, step: step.toLocaleString() }) : acrossFilled(tr("Grid: {step} m"), { step: step.toLocaleString() });
  const placed = lines.map((l) => {
    const [a, b] = l.seg.map(toPx);
    const lab = a[1] <= b[1] ? a : b; // label at the end nearer the top (or left) edge
    return { a, b, x: Math.min(W - 2 - estW(l.label), Math.max(2, lab[0] + 2)) /* #2615 — inside the frame ('416,00' was cut) */, y: Math.min(H - 3, Math.max(9, lab[1] + 9)) };
  });
  const show = keepLabelsApart([{ x: 3, y: H - 3 - fpx, w: estW(gridNote), h: fpx }, ...placed.map((p, i) => ({ x: p.x, y: p.y - fpx, w: estW(lines[i].label), h: fpx }))]).slice(1);
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {lines.map((l, i) => {
        const { a, b, x, y } = placed[i];
        return (
          <g key={l.key}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#1a2028" strokeOpacity="0.45" strokeWidth="0.6" />
            {show[i] && <><rect x={x - 1} y={y - fpx + 1} width={estW(l.label) + 2} height={fpx + 1} fill="#ffffff" fillOpacity="0.85" /><text x={x} y={y} fontSize={fpx} fill="#1a2028" fontFamily="'Exo 2', system-ui, sans-serif">{l.label}</text></>}{/* #1871 — a box behind, not a stroked copy: printToPDF wrote the halo as a second text run ('668833,,000000 EE') */}
          </g>
        );
      })}
      {/* TASKS.csv #947 — which grid this is, once, in the corner */}
      <rect x={2} y={H - 3 - printPx(printPt.caption)} width={estW(gridNote) + 2} height={printPx(printPt.caption) + 2} fill="#ffffff" fillOpacity="0.85" />{/* #1871 */}
      <text x={3} y={H - 3} fontSize={printPx(printPt.caption)} fill="#1a2028" fontFamily="'Exo 2', system-ui, sans-serif">
        {gridNote}</text>
    </svg>
  );
}

// TASKS.csv #944 / Matt (2026-10-27): "still don't see the same viewport options as current view" on a cross-section
// snapshot. A section snapshot is a drawing, not a 3D camera, so theme / refresh / enter / UTM grid do not apply; what a
// printed section needs is its plot scale. Its full width shows worldWidthAtCaptureM metres, so the scale is known: shown
// here, and the #907 preset picker sets the width that gives 1 : N (the height follows the snapshot's aspect).
// TASKS.csv #1868 — the title block's rows: a label and a value each (placeholders allowed), added, removed and reordered
function TitleBlockControls({ sel, updateSelected }) {
  const rows = sel.rows || [];
  const setRow = (i, k, v) => updateSelected({ rows: rows.map((r, j) => (j === i ? (k === 0 ? [v, r[1]] : [r[0], v]) : r)) });
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= rows.length) return; const n = rows.slice(); [n[i], n[j]] = [n[j], n[i]]; updateSelected({ rows: n }); };
  const small = { fontSize: "var(--font-size-sm)", padding: "2px 4px", border: "1px solid var(--color-border)", borderRadius: 4, background: "var(--color-bg)", color: "var(--color-text)", minWidth: 0 };
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("Label and value of each row. Values can use {project}, {date}, {page}, {pages}, {pagename}, {scale}, {crs}, {credits}, {north} and {convergence}; the first row prints bold.") /* #3383 (4) — the title's list */}</div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 3, marginBottom: 3 }}>
          <input value={r[0]} onChange={(e) => setRow(i, 0, e.target.value)} style={{ ...small, width: "36%" }} aria-label={tr("Label of row {n}", { n: i + 1 })} />
          <input value={r[1]} onChange={(e) => setRow(i, 1, e.target.value)} style={{ ...small, flex: 1 }} aria-label={tr("Value of row {n}", { n: i + 1 })} />
          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="gs-btn gs-btn--sm" style={{ padding: "0 5px", flexShrink: 0 }} aria-label={tr("Move row {n} up", { n: i + 1 })}>↑</button>
          <button type="button" onClick={() => updateSelected({ rows: rows.filter((_, j) => j !== i) })} className="gs-btn gs-btn--sm" style={{ padding: "0 5px", flexShrink: 0 }} aria-label={tr("Remove row {n}", { n: i + 1 })}>×</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
        <button type="button" onClick={() => updateSelected({ rows: [...rows, ["Label", ""]] })} className="gs-btn gs-btn--sm" style={{ flexShrink: 0, padding: "2px 8px" }}>{tr("Add row")}</button>
        <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 4 }}>{tr("Size (pt)")}<NumberInput min="5" max="16" step="0.5" value={sel.fontPt || 8} onChange={asEvent((e) => updateSelected({ fontPt: Math.max(5, Math.min(16, Number(e.target.value) || 8)) }))} style={{ ...small, width: 52 }} /></label>
      </div>
    </div>
  );
}
// TASKS.csv #1480 (review #1352) — a strip log at an exact depth scale: its height sized so a metre of hole is 1/N m of paper (the width
// follows), and what that is in millimetres per 10 m, the way a printed log is read
const DEPTH_PRESETS = [200, 500, 1000, 2000, 2500, 5000, 10000];
function DepthScaleControls({ sel, pageH, updateSelected, split = null, onSplit = null, onWhole = null, onRedraw = null }) { // split / onSplit / onWhole: #3372; onRedraw: #3873 (a); #4070 part 4 — the numbers first, one short line per warning
  const [custom, setCustom] = useState(false);
  const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 };
  const warn = { ...note, color: "var(--color-warn-text)" };
  if (sel.slice) { // TASKS.csv #3372 — one page of a split log: its depths, and the whole log again
    const s = sel.slice, f = (v) => Number(Number(v).toFixed(1)).toLocaleString();
    return (
      <div style={{ marginTop: 4, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }}>
        {tr("Page {i} of {n}, {from}-{to} m, at 1 : {d}.", { i: s.page, n: s.of, from: f(s.from), to: f(s.to), d: Math.round(depthScaleDenom(sel) || 0).toLocaleString() })}
        {s.page === 1 && onWhole && <> {" "}<button type="button" onClick={onWhole} title={tr("Put the whole log back on this page as one picture. The other pages stay: delete them from one of them, in one action.")} className="gs-btn gs-btn--sm" style={{ fontSize: "var(--font-size-xs)", padding: "1px 6px" }}>{tr("Whole log again")}</button></>}
      </div>
    );
  }
  const d = depthScaleDenom(sel), n = d ? Math.round(d) : 0;
  const preset = DEPTH_PRESETS.find((p) => Math.abs(d - p) < 0.5);
  const choice = custom ? "custom" : preset ? String(preset) : "";
  const aspect = sel.aspect || (sel.naturalW && sel.naturalH ? sel.naturalW / sel.naturalH : 1);
  const setScale = (k) => { if (!(k > 0)) return; const h = depthHeightForScale(sel, k); updateSelected({ h, w: h * aspect }); };
  const pt = sel.naturalH > 0 && sel.h > 0 ? (9.5 * (sel.h / sel.naturalH) * 72) / 96 : null; // TASKS.csv #1641 — the size its 9.5 px labels print at here
  const adv = d > 0 ? redrawAdvice(sel, d) : null; // TASKS.csv #3861 — a scale that enlarges the picture past what it was drawn at cannot be split: it has to be sent again at that scale
  const enlarged = !!(adv && adv.enlarge > 1.15);
  const splitOk = !!(split && !split.error && split.pages?.length > 1);
  return (
    <div style={{ marginTop: 4, marginBottom: 6 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", marginBottom: 4 }}
        title={tr("An exact depth scale: its height is set so a metre of hole is 1/N of a metre on paper.")}>{tr("Depth 1 :")}
        <select value={choice} aria-label={tr("Strip log depth scale")} onChange={(e) => {
          const v = e.target.value;
          if (v === "custom") { setCustom(true); return; }
          setCustom(false);
          if (v) setScale(Number(v));
        }} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
          <option value="">{tr("as sized (1 : {n})", { n: n.toLocaleString() })}</option>
          {DEPTH_PRESETS.map((p) => <option key={p} value={String(p)}>{p.toLocaleString()}</option>)}
          <option value="custom">{tr("custom…")}</option>
        </select>
        {choice === "custom" && (
          <NumberInput min={1} value={n || ""} aria-label={tr("Strip log depth scale denominator")} /* #3926 — taken on leaving or Enter, as before; '0,5' reads too */
            onChange={(v) => setScale(v)} style={{ width: 72, fontSize: "var(--font-size-sm)" }} />
        )}
      </label>
      {d > 0 && <StepNumbers rows={[
        { label: tr("Paper per 10 m"), value: tr("{mm} mm", { mm: +(10000 / d).toPrecision(3) }) },
        pt != null && { label: tr("Labels print at"), value: tr("{pt} pt", { pt: pt.toFixed(1) }), level: pt < 6 ? "some" : undefined, title: pt < 6 ? tr("Too small: make it taller, or send a shorter depth range.") : undefined },
      ]} />}
      {enlarged && !splitOk && <div style={warn}>{tr("Drawn at {now} px/m, enlarged {x} times at this scale.", { now: +adv.ppmNow.toPrecision(3), x: +adv.enlarge.toFixed(1) })}</div>}
      {!enlarged && sel.h > pageH && <div style={warn}>{tr("Taller than the page: use a larger scale number or a taller page.")}</div>}
      {enlarged && onRedraw && ( /* TASKS.csv #3873 (a) — also when a split is offered: the enlarged picture prints its labels far over size */
        <button type="button" onClick={() => onRedraw(adv.ppmNeeded)} title={tr("Open this strip log in StrixViewer as it was sent, at the px per metre this depth scale needs; its 'Add to Layout' replaces this picture.")} className="gs-btn gs-btn--block">{tr("Draw it again at {need} px/m", { need: +adv.ppmNeeded.toPrecision(3) })}</button>
      )}
      {splitOk && (split.wanted || split.small) && ( /* TASKS.csv #3372 — at the page's width */
        <div style={note}>{split.wanted
          ? tr("At 1 : {want} the log is {mm} mm wide; at 1 : {d} it fits the page.", { want: Math.round(split.wanted).toLocaleString(), mm: Math.round((split.wantedW * 25.4) / 96), d: split.denom.toLocaleString() })
          : tr("At 1 : {d}, the page's width, labels print at about {pt} pt.", { d: split.denom.toLocaleString(), pt: sliceLabelPt(split.k).toFixed(1) })}</div>
      )}
      {splitOk && onSplit && ( /* TASKS.csv #3372 */
        <button type="button" onClick={onSplit} title={tr("Lay the log out over new pages at this depth scale, each repeating the track headers and axis captions; the key stays on this page.")} className="gs-btn gs-btn--primary gs-btn--block" style={{ marginTop: 6 }}>
          {tr("Split over {n} pages at 1 : {d}", { n: split.pages.length, d: Math.round(split.denom).toLocaleString() })}</button>
      )}
      {split?.error === "too-many-pages" && <div style={warn}>{tr("Over 500 pages.")}</div>}
      {split?.error === "too-wide" && !split.wanted && <div style={warn}>{tr("At 1 : {d} the log is {mm} mm wide, wider than the page.", { d: Math.round(split.denom).toLocaleString(), mm: Math.round((split.w * 25.4) / 96) })}</div>}
    </div>
  );
}
function SectionScaleControls({ sel, pageW, pageH, updateSelected, onResize = null, onFigure = null }) { // #4070 part 4 — the numbers first, one short line per warning
  const [custom, setCustom] = useState(false);
  const [resnapNote, setResnapNote] = useState(""); // #1485
  const d = sectionScaleDenom(sel), n = d ? Math.round(printedScale(d)) : 0; // n: as printed, #5608
  const preset = SCALE_PRESETS.find((p) => Math.abs(d - p) < 0.5);
  const choice = custom ? "custom" : preset ? String(preset) : "";
  // #2483 (3) — onResize: its bound scale bar and legend below / right of it move with its new edge (layoutPlace followResize)
  const setScale = (k) => { if (!(k > 0)) return; const w = sectionWidthForScale(sel, k); (onResize || updateSelected)({ w, h: w / (sel.aspect || (sel.naturalW && sel.naturalH ? sel.naturalW / sel.naturalH : 1)) }); };
  const tooBig = sel.w > pageW || sel.h > pageH;
  const pt = sectionTextPt(sel), showPt = pt != null && !sel.planMap; // TASKS.csv #1485 — the plot scale changes the geometry, not the type: say what the text prints at
  const off = showPt && Math.abs(pt - 7) > 1;
  const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 };
  return (
    <div style={{ marginTop: 4, marginBottom: 6 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", marginBottom: 4 }}
        title={tr("An exact horizontal scale: the snapshot is sized so its length along the section is at 1 : N.")}>{tr("Scale 1 :")}
        <select value={choice} aria-label={tr("Section plot scale")} onChange={(e) => {
          const v = e.target.value;
          if (v === "custom") { setCustom(true); return; }
          setCustom(false);
          if (v) setScale(Number(v));
        }} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
          <option value="">{tr("as sized (1 : {n})", { n: n.toLocaleString() })}</option>
          {SCALE_PRESETS.map((p) => { const fits = sectionFitsPage(sel, p, pageW, pageH) || String(p) === choice, shown = printedScale(p).toLocaleString(); /* TASKS.csv #3874 — a scale that makes the picture larger than the page is greyed (it moved the legend and 'Looking N' off the sheet) */ return <option key={p} value={String(p)} disabled={!fits} title={fits ? undefined : tr("Larger than the page at this scale")}>{fits ? shown : tr("{scale} (larger than the page)", { scale: shown })}</option>; })}
          <option value="custom">{tr("custom…")}</option>
        </select>
        {choice === "custom" && (
          <NumberInput min={1} value={n || ""} aria-label={tr("Section plot scale denominator")} /* #3926 — taken on leaving or Enter, as before; '0,5' reads too */
            onChange={(v) => { if (v !== n) setScale(scaleFromPrinted(v)); }} style={{ width: 72, fontSize: "var(--font-size-sm)" }} />
        )}
      </label>
      <StepNumbers rows={[
        { label: tr("Scale"), value: sectionScaleText(sel), title: sel.mapsView ? tr("A Maps view as it was when sent, north up: send it again from Maps to change it.") /* #3194 */ : sel.planMap ? tr("A Geochem plan map as it was when sent: make a new one from Geochem > Plan map to change it.") : tr("A drawing of the section as it was when taken: take a new snapshot from the cross-section window to change it.") },
        showPt && { label: tr("Smallest text prints at"), value: tr("{pt} pt", { pt }), level: off ? "some" : undefined, title: off ? tr("The snapshot was drawn for about 7 pt at its own width.") : undefined },
      ]} />
      {showPt && !sel.figure && !sel.barDrawn /* #5668: a Report picture is drawn for print already */ && (off || sel.sectionTabId) && ( // TASKS.csv #1485 / #2603 — take the snapshot again for this width (offered on every section snapshot, not only when the text size is off)
        sel.sectionTabId
          ? <button type="button" onClick={() => { const ok = sendSectionResnap({ tabId: sel.sectionTabId, elementId: sel.id, textFactor: sectionTextRequest(sel), stripWorldWidthM: sel.stripWorldWidthM /* #4612 */ }); setResnapNote(ok ? tr("Asked the section window to snapshot again. If it is closed, open it and snapshot from there.") : tr("Could not reach the section window.")); }} className="gs-btn gs-btn--block">{tr("Re-snapshot with the text at print size")}</button>
          : <div style={note}>{tr("Open the section again and snapshot it from there to get the text at print size.")}</div>
      )}
      {resnapNote && <div style={note}>{resnapNote}</div>}
      {sel.figure && onFigure && ( // TASKS.csv #5705 — the sheet's own section: what colours its holes, and the side it is seen from
        <>
          {sel.sheetData.classes?.length > 0 && sel.sheetData.rocks?.length > 0 && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{tr("Colour holes by")}
              <select value={sel.figureOpts.colour} onChange={(e) => onFigure({ colour: e.target.value })} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
                <option value="grade">{tr("Grade classes")}</option>
                <option value="rocks">{tr("Lithology")}</option>
              </select>
            </label>
          )}
          {sel.sheetData.results?.rows.length > 0 && ( // TASKS.csv #5790
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{tr("Results")}
              <select value={sel.figureOpts.results || "boxes"} onChange={(e) => onFigure({ results: e.target.value })} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
                <option value="boxes">{tr("Call-outs")}</option>
                <option value="table">{tr("Table")}</option>
              </select>
            </label>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{tr("Hole labels")}{/* TASKS.csv #5858 */}
            <select value={sel.figureOpts.names || sel.sheetData.names || "collar"} onChange={(e) => onFigure({ names: e.target.value })} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
              <option value="along">{tr("along the hole")}</option><option value="collar">{tr("at the collar")}</option><option value="end">{tr("at the end of the hole")}</option><option value="both">{tr("at both ends")}</option><option value="off">{tr("off")}</option>
            </select>
          </label>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => onFigure({ flip: !sel.figureOpts.flip })}>{tr("Look the other way")}</button>
        </>
      )}
      {sel.numbersRounded > 0 && <div style={note}>{tr(sel.numbersRounded === 1 ? "1 long number in its labels was rounded to 4 significant figures." : "{n} long numbers in its labels were rounded to 4 significant figures.", { n: sel.numbersRounded })}</div>}{/* #2603 */}
      {tooBig && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("Larger than the page at this scale: choose a larger scale number, a larger page, or the other orientation.")}</div>}
      {sel.mapsView && <MapRedrawControl sel={sel} /> /* #3491 */}
    </div>
  );
}

// TASKS.csv #4070 part 4 (Matt's layout C, 2026-11-24) — a viewport's side panel as steps: View, Scale -> Refresh -> the Result in numbers; the frame, the printed scale,
// the grid and the two "assign to this view" buttons are the Fine-tune fold. The explanations are in Help (Layout > Viewport); each warning keeps one short line.
function ViewportControls({ steepHoles = false, legendReloaded = false, sel, themes, updateSelected, onRefresh, onLiveView = null, onRebind, onEnter, onFit, onFitAll = null, onCentre = null, noHoleInFrame = false, onRescale, onSyncScaleBar, onSyncNorth, syncNotice, others = [], allViewports = [], hasHoles = true, crsUnset = false }) {
  // TASKS.csv #907 — the scale picker: a preset, "custom" (a typed 1:N), or free (whatever the 3D view frames)
  const [customScale, setCustomScale] = useState(false);
  const scaleChoice = customScale || (sel.fixedScale > 0 && !SCALE_PRESETS.includes(sel.fixedScale)) ? "custom" : sel.fixedScale > 0 ? String(sel.fixedScale) : "";
  // TASKS.csv #69 — sel.trueScale: the LAST capture used an orthographic camera, so the scale is exact, not an estimate at one distance
  const scaleText = viewportScaleText(sel); // #906 / #961
  const oblique = obliqueCapture(sel); // TASKS.csv #946
  const resized = !!(sel.capW && sel.capH && (Math.round(sel.w) !== Math.round(sel.capW) || Math.round(sel.h) !== Math.round(sel.capH))); // #906
  const gridOk = utmGridReady(sel); // TASKS.csv #399
  const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6, lineHeight: 1.4 };
  const warn = { ...note, color: "var(--color-warn-text)" };
  const small = { fontSize: "var(--font-size-xs)", padding: "1px 6px" };
  const lab = { fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" };
  const ground = sel.fixedScale > 0 && sel.capturedFixedScale === sel.fixedScale && !oblique ? groundFrameSize(sel.fixedScale, sel) : null;
  const viewStep = (
    <div>
      <label style={lab}>{tr("Theme")}<select value={sel.themeId || ""} onChange={(e) => onRebind(e.target.value || null)} style={inp}>
          {/* TASKS.csv — "add a viewport with the current view, not only when saving a theme": a viewport can have no bound theme (themeId: null) */}
          <option value="">{tr("— current view (no theme) —")}</option>
          {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      {/* TASKS.csv #198 (part 3) — QGIS-style "enter" a viewport: the 3D View tab with this viewport's theme / camera live, then bring the new angle back here */}
      <button onClick={onEnter} disabled={sel.refreshing} title={tr("Orbit, pan and zoom this viewport's camera in StrixViewer, then bring the new angle back here.")} className="gs-btn gs-btn--block" style={{ opacity: sel.refreshing ? 0.6 : 1 }}>
        <LogIn size={14} />{" "}{tr("Adjust the view…")}</button>
      {/* TASKS.csv #3145 — a view set here is kept by Refresh, Fit and a scale change; this goes back to the live 3D View */}
      {!sel.themeId && sel.viewState?.adjusted && onLiveView && (
        <div style={note}>{tr("Keeping the view you set.")}{" "}
          <button className="gs-btn gs-btn--sm" style={{ marginTop: 4 }} onClick={onLiveView} disabled={sel.refreshing}>{tr("Use the live 3D view again")}</button>
        </div>
      )}
    </div>
  );
  const scaleStep = (
    <div>
      {/* TASKS.csv #398 / #907 — the plot scale. The frame's size on the paper is the ground it shows at 1:N (#906: the capture is drawn at the frame's own aspect), centred where the camera looks or, with Fit, on the data. */}
      <label style={{ display: "flex", alignItems: "center", gap: 6, ...lab, marginBottom: 4 }}
        title={tr("An exact scale: resize the frame for more or less ground. Free uses the 3D view's own zoom.")}>{tr("Scale 1 :")}
        <select value={scaleChoice} aria-label={tr("Plot scale")} onChange={(e) => {
          const v = e.target.value;
          if (v === "") { setCustomScale(false); onRescale(0); } // #1007 — applied at once
          else if (v === "custom") { setCustomScale(true); if (!(sel.fixedScale > 0)) updateSelected({ fixedScale: 1000, trueScale: true }); }
          else { setCustomScale(false); onRescale(Number(v)); }
        }} style={{ ...inp, flex: 1, marginTop: 0, marginBottom: 0, padding: "4px 6px", fontSize: "var(--font-size-sm)" }}>
          <option value="">{tr("free (as framed)")}</option>
          {SCALE_PRESETS.map((n) => <option key={n} value={String(n)}>{printedScale(n).toLocaleString()}</option>)}
          <option value="custom">{tr("custom…")}</option>
        </select>
        {scaleChoice === "custom" && (
          <NumberInput allowEmpty min={1} value={sel.fixedScale ? printedScale(sel.fixedScale) : ""} aria-label={tr("Fixed plot scale denominator")}
            // #1007 — a typed scale applies on leaving the box or Enter (#3926: NumberInput commits there, so the rescale goes with it); blank: free
            onChange={(v) => { if (v && sel.fixedScale && v === printedScale(sel.fixedScale) && sel.capturedFixedScale === sel.fixedScale) return; const n = v || 0, s = n && scaleFromPrinted(n); if (s > 0 && sel.capturedFixedScale !== s) onRescale(s); else updateSelected(s > 0 ? { fixedScale: s, trueScale: true } : { fixedScale: 0 }); }}
            style={{ width: 72, fontSize: "var(--font-size-sm)" }} />
        )}
      </label>
      <button onClick={onFit} disabled={sel.refreshing} title={hasHoles ? tr("Fit this view's drillholes (or surface samples / boundaries) to the frame at a round scale, centred, and refresh") : tr("Fit the visible block models (else surface samples, map layers or boundaries) to the frame at a round scale, centred, and refresh")} className="gs-btn gs-btn--block" style={{ opacity: sel.refreshing ? 0.6 : 1 }}>
        <Maximize2 size={14} />{" "}{hasHoles ? tr("Fit the holes") : tr("Fit the data")}</button>
      {sel.fitInfo && sel.fitInfo.scale === sel.fixedScale && ( /* TASKS.csv #2132 — what the fit framed */
        <div style={sel.fitInfo.drilledScale ? warn : note}>
          {sel.fitInfo.of > 0 /* #3371 — the holes the view shows */
            ? tr("Fitted the {n} hole(s) this view shows, of {all}, at 1:{scale}.", { n: sel.fitInfo.holes.toLocaleString(), all: sel.fitInfo.of.toLocaleString(), scale: printedScale(sel.fitInfo.scale).toLocaleString() })
            : tr("Fitted {n} hole(s) at 1:{scale}.", { n: sel.fitInfo.holes.toLocaleString(), scale: printedScale(sel.fitInfo.scale).toLocaleString() })}
          {sel.fitInfo.of > 0 && onFitAll && <> <button type="button" onClick={onFitAll} disabled={sel.refreshing} className="gs-btn gs-btn--sm" style={small}>{tr("Fit all {n}", { n: sel.fitInfo.of.toLocaleString() })}</button></>}
          {sel.fitInfo.allHoles && sel.fitInfo.hidden > 0 && <> {tr("{k} of them are hidden in this view.", { k: sel.fitInfo.hidden.toLocaleString() })}{" "}
            <button type="button" onClick={onFit} disabled={sel.refreshing} className="gs-btn gs-btn--sm" style={small}>{tr("Fit the {n} shown", { n: (sel.fitInfo.holes - sel.fitInfo.hidden).toLocaleString() })}</button></>}
          {sel.fitInfo.drilledScale > 0 && " " + tr("{k} are assumed vertical (no survey) and widen the frame; the rest fit at 1:{s}.", { k: sel.fitInfo.assumed.toLocaleString(), s: printedScale(sel.fitInfo.drilledScale).toLocaleString() })}{/* #2304 — only when they do */}
          {sel.fitInfo.turnedScale > 0 && sel.w !== sel.h && <> {tr("Turned ({w} × {h} mm) they would fit at 1:{s}.", { w: Math.round(sel.h / PX_PER_MM), h: Math.round(sel.w / PX_PER_MM), s: printedScale(sel.fitInfo.turnedScale).toLocaleString() })}{" "}
            <button type="button" onClick={() => updateSelected({ w: sel.h, h: sel.w, fitInfo: null })} className="gs-btn gs-btn--sm" style={small}>{tr("Turn the frame")}</button></>}{/* #2737 — then Fit again */}
        </div>
      )}
      {others.length > 0 && ( /* TASKS.csv #912 — an overview (inset) map */
        <label style={lab} title={tr("Draw another viewport's ground extent on this one, as on an inset location map. Both need a top-down, true-scale capture.")}>{tr("Show the extent of")}
          <select value={sel.overviewOf || ""} onChange={(e) => updateSelected({ overviewOf: e.target.value || null })} style={inp}>
            <option value="">{tr("— none —")}</option>
            {others.map((o) => <option key={o.id} value={o.id}>{viewportName(o, allViewports.findIndex((v) => v.id === o.id), themes)}</option>)}
          </select>
        </label>
      )}
      {sel.overviewOf && !overviewPolygon(sel, others.find((o) => o.id === sel.overviewOf)) && <div style={warn}>{tr("Both viewports need a top-down, true-scale capture.")}</div>}
      {steepHoles && <div style={note}>{tr("Every hole is steep: use Insert > Drill plan for a collar map.")}</div>}{/* TASKS.csv #2473 */}
      {/* TASKS.csv #1486 — what the zoom in 'Adjust the view' framed, when it was far from the fixed scale: one click uses it */}
      {sel.fixedScale > 0 && sel.adjustZoomScale > 0 && Math.abs(sel.adjustZoomScale / sel.fixedScale - 1) > 0.05 && (() => { const z = roundScale(sel.adjustZoomScale); return (
        <div style={{ ...note, fontSize: "var(--font-size-sm)" }}>{tr("Your zoom framed about 1:{z}; the frame kept 1:{s}.", { z: z.toLocaleString(), s: Number(sel.fixedScale).toLocaleString() })}{" "}
          <button className="gs-btn gs-btn--sm" style={{ marginTop: 4 }} onClick={() => { updateSelected({ adjustZoomScale: null }); onRescale(z); }}>{tr("Use 1:{z}", { z: z.toLocaleString() })}</button>
        </div>); })()}
      {noHoleInFrame && onCentre && ( /* TASKS.csv #3371 — 1:15,000 kept the centre of every collar: blank ground, and nothing said so */
        <div style={warn}>
          {tr("None of the holes this view shows is inside the frame at this scale.")}{" "}
          <button type="button" onClick={onCentre} disabled={sel.refreshing} className="gs-btn gs-btn--sm" style={small}>{tr("Centre on the holes")}</button>
        </div>
      )}
      {sel.samplesUnplaced > 0 && ( // TASKS.csv #1864 — the 3D view could not place these, so no capture holds them
        <div style={warn}>{tr(sel.samplesUnplaced === 1 ? "{n} surface sample is over a terrain void, so not in this frame." : "{n} surface samples are over a terrain void, so not in this frame.", { n: sel.samplesUnplaced.toLocaleString() })}</div>
      )}
      {sel.fixedScale > 0 && sel.capturedFixedScale !== sel.fixedScale && <div style={warn}>{tr("Refresh to capture at this scale.")}</div>}
      {oblique && sel.fixedScale > 0 && sel.capturedFixedScale === sel.fixedScale && <div style={warn}>{tr("Set the 3D view to Top and refresh for a map at this scale.")}</div>}
      {resized && <div style={warn}>{tr("The frame was resized: refresh to capture it at this size.")}</div>}
      {/* TASKS.csv #69 — true-scale (orthographic) capture: takes effect on the NEXT refresh, not on the image already captured */}
      <label style={{ display: "flex", alignItems: "center", gap: 6, ...lab, marginBottom: 4, cursor: "pointer" }} title={tr("Orthographic: the scale is exact across the whole image, not just at the camera's focus. Refresh to apply.")}>
        <input type="checkbox" checked={!!sel.trueScale} onChange={(e) => updateSelected({ trueScale: e.target.checked })} />{tr("True scale")}</label>
    </div>
  );
  const resultBody = (
    <div>
      <StepNumbers rows={[
        { label: oblique ? tr("Scale in the view plane") : sel.trueScale ? tr("Scale") : tr("Approx. scale"), value: scaleText || "—", title: oblique ? tr("Set the 3D view to Top for a map scale: in an oblique view distances are foreshortened.") : sel.trueScale ? undefined : tr("Tick True scale and refresh for an exact figure: this one is estimated at the camera target.") },
        ground && { label: tr("Frame shows"), value: acrossFilled(tr("{w} × {h} m"), { w: Math.round(ground.w).toLocaleString(), h: Math.round(ground.h).toLocaleString() }) },
        sel.capturedAt > 0 && { label: tr("Captured"), value: new Date(sel.capturedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) },
      ]} />
      {legendReloaded && <div style={note}>{tr("The bound legend reloaded with the refreshed viewport.")}</div>}
    </div>
  );
  const fine = (
    <AdvancedFold data-fine-tune="viewport" changes={changedOf([[tr("Scale text"), !!sel.scaleCaption, false], [tr("Grid"), !!sel.utmGrid, false], [tr("Rotation"), sel.rotation || 0, 0], [tr("Frame"), frameChanged(sel, 1), false]])}>
      <label style={{ display: "flex", alignItems: "center", gap: 6, ...lab, fontSize: "var(--font-size-sm)", color: scaleText ? "var(--color-text)" : "var(--color-text-muted)", marginBottom: 6, cursor: "pointer" }}
        title={scaleText ? tr("Print this frame's scale ({s}) in its lower-right corner: for a page with maps at several scales, where one {scale} cannot name them all.", { s: scaleText }) : tr("Capture the view first: the scale comes from the capture.")}>
        <input type="checkbox" disabled={!scaleText} checked={!!sel.scaleCaption && !!scaleText} onChange={(e) => updateSelected({ scaleCaption: e.target.checked })} />{tr("Print its scale in the frame")}
      </label>
      {/* TASKS.csv #2760 — the page's maps are at several scales and this one does not print its own: say so (one {scale} cannot name them all) */}
      {scaleText && !sel.scaleCaption && others.some((o) => { const t = viewportScaleText(o); return t && t !== scaleText; }) && (
        <div style={{ ...warn, marginTop: -4 }}>
          {tr("This page's maps are at different scales ({list}).", { list: [...new Set([scaleText, ...others.map(viewportScaleText).filter(Boolean)])].join(", ") })}{" "}
          <button type="button" onClick={() => updateSelected({ scaleCaption: true })} className="gs-btn gs-btn--sm" style={small}>{tr("Print it")}</button>
        </div>
      )}
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: gridOk ? "var(--color-text)" : "var(--color-text-muted)", marginBottom: 6, cursor: gridOk ? "pointer" : "default" }}
        title={gridOk ? tr("Draw labelled easting/northing lines over this view") : tr("A coordinate grid needs a top-down, true-scale capture.") /* #2484 */}>
        <input type="checkbox" disabled={!gridOk} checked={!!sel.utmGrid && gridOk} onChange={(e) => updateSelected({ utmGrid: e.target.checked })} />{tr("Coordinate grid (labelled)") /* #2300: local metres are not UTM; #2484: nor is MGA / any other projection: the caption names the grid */}{gridOk && sel.utmGrid && (
          <NumberInput min="1" placeholder={tr("auto")} value={sel.utmGridStep || ""} onChange={asEvent((e) => updateSelected({ utmGridStep: Number(e.target.value) || 0 }))}
            aria-label={acrossLabel(tr("Grid spacing (m)"))} title={tr("Grid spacing (blank = automatic)")} style={{ width: 60, marginLeft: "auto", fontSize: "var(--font-size-sm)" }} />
        )}
      </label>
      {gridOk && sel.utmGrid && sel.utmGridStep > 0 && (() => { // TASKS.csv #1488 — a spacing too tight to read is drawn wider, and said so
        const g = legibleGridStep(sel.utmGridStep, metresPerPagePx(sel));
        return g.bumped ? <div role="status" style={{ ...warn, marginTop: -4 }}>{acrossFilled(tr("{typed} m is too close to read at this scale: drawn every {step} m."), { typed: sel.utmGridStep.toLocaleString(), step: g.step.toLocaleString() })}</div> : null;
      })()}
      <label style={lab}>{tr("Rotation (°)")}<NumberInput value={sel.rotation || 0} onChange={asEvent((e) => updateSelected({ rotation: Number(e.target.value) || 0 }))} style={inp} />
      </label>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <label style={{ ...lab, flex: 1 }}>{tr("Frame width")}<NumberInput min="0" value={sel.frameWidth ?? 1} onChange={asEvent((e) => updateSelected({ frameWidth: Math.max(0, Number(e.target.value) || 0) }))} style={{ ...inp, marginTop: 4 }} />
        </label>
        <label style={lab}>{tr("Colour")}<input type="color" value={sel.frameColor || INK} onChange={(e) => updateSelected({ frameColor: e.target.value })} style={{ display: "block", marginTop: 4, width: 34, height: 30, padding: 0, border: "1px solid var(--color-border)", borderRadius: 5, background: "none", cursor: "pointer" }} />
        </label>
      </div>
      <label style={lab}>{tr("Frame style")}<select value={sel.frameStyle || "solid"} onChange={(e) => updateSelected({ frameStyle: e.target.value })} style={inp}>
          <option value="solid">{tr("Solid")}</option>
          <option value="dashed">{tr("Dashed")}</option>
          <option value="double">{tr("Double")}</option>
        </select>
      </label>
      <button onClick={onSyncScaleBar} disabled={!scaleText} title={tr("The page's scale bar takes this view's scale.")} className="gs-btn gs-btn--block" style={{ opacity: scaleText ? 1 : 0.5 }}>
        <Ruler size={14} />{" "}{tr("Assign scale bar to this view")}</button>
      {syncNotice && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-accent-dark)", margin: "4px 0 8px", lineHeight: 1.4 }}>{syncNotice}</div>}
      {/* TASKS.csv #67 — cameraAzimuthDeg is computed in ViewerModule.jsx (see that comment for the worked-through, numerically-checked derivation of the CSS rotation angle). */}
      <button onClick={onSyncNorth} disabled={sel.cameraAzimuthDeg == null} title={tr("The page's north arrow takes this view's direction.")} className="gs-btn gs-btn--block" style={{ opacity: sel.cameraAzimuthDeg == null ? 0.5 : 1 }}>
        <Compass size={14} />{" "}{tr("Sync north arrow")}</button>
    </AdvancedFold>
  );
  return (
    <div style={{ marginTop: 4 }}>
      <StepPane key={sel.id} id="layout-viewport" helpPage="layout" label={tr("Viewport")}
        steps={[{ key: "view", label: tr("View"), question: tr("Which view?"), body: viewStep }, { key: "scale", label: tr("Scale"), question: tr("What scale?"), body: scaleStep }]}
        action={{ label: sel.refreshing ? tr("Rendering…") : tr("Refresh"), onClick: onRefresh, disabled: sel.refreshing, icon: <RefreshCw size={14} />, title: tr("Capture again from the theme, the scale and the frame."), attrs: { "data-viewport-refresh": "" } }}
        result={{ key: sel.capturedAt || null, body: resultBody }} fineTune={fine} />
    </div>
  );
}

// TASKS.csv #906 — where the selected element sits and how big it is, in millimetres on the paper (the rulers' and the
// grid's unit, as in QGIS); an aspect-locked image keeps its shape when its width is typed.
function PlaceControls({ sel, updateSelected }) {
  const mm = (px) => Math.round((px / PX_PER_MM) * 10) / 10;
  const toPx = (v) => Number(v) * PX_PER_MM;
  const field = (label, key, min) => (
    <label key={key} style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1, minWidth: 0 }}>{label}
      <NumberInput step="0.1" value={mm(sel[key] || 0)} onChange={asEvent((e) => {
        const v = Number(e.target.value);
        if (!Number.isFinite(v)) return;
        const px = min != null ? Math.max(min * PX_PER_MM, toPx(v)) : toPx(v);
        if (key === "w" && ASPECT_LOCKED.has(sel.type) && sel.aspect) updateSelected({ w: px, h: px / sel.aspect });
        else updateSelected({ [key]: px });
      })} style={{ ...inp, marginTop: 4, marginBottom: 0, padding: "5px 6px" }} />
    </label>
  );
  const hasW = sel.w != null && (BOX_TYPES.has(sel.type) || WIDTH_ONLY.has(sel.type)), hasH = sel.h != null && BOX_TYPES.has(sel.type);
  return (
    <div style={{ display: "flex", gap: 5, marginBottom: 8 }} title={tr("Position and size on the paper, in millimetres (the rulers' unit). Drag an element's handles to resize it; Shift keeps its shape.")}>
      {field(tr("X (mm)"), "x")}{field(tr("Y (mm)"), "y")}{hasW && field(tr("W (mm)"), "w", 5)}{hasH && field(tr("H (mm)"), "h", 5)}
    </div>
  );
}

// TASKS.csv #102 — same width/style math the "viewport" branch below already uses (double style
// triples the drawn width so it actually reads as a double rule at small sizes), shared here for
// title/text/legend. `fallback` lets legend keep its pre-existing plain "1px solid #ccc" look when
// no frame has been explicitly set, instead of suddenly losing its border.
function frameBorder(el, fallback = "none") {
  if (!el.frameWidth) return fallback;
  const style = el.frameStyle === "double" ? "double" : el.frameStyle === "dashed" ? "dashed" : "solid";
  const w = el.frameStyle === "double" ? Math.max(3, el.frameWidth * 3) : el.frameWidth;
  return `${w}px ${style} ${el.frameColor || INK}`;
}

// TASKS.csv #908 — every page at its paper size, in mm, for printToPDF; shown only under @media print (app.css), its
// siblings hidden. A named @page per distinct format lets one PDF hold A4 landscape and A3 portrait pages.
const LayoutPrintRoot = React.forwardRef(function LayoutPrintRoot({ pages, project, collars, credits = "", assays = null, assayElements = null, pageOffset = 0, pageTotal = null, surfaceSamples = null, surfaceElements = null, layers = null, plannedHoles = null /* #2259 */, survey = null /* #3367 */, mapLayers = null, boundaries = null /* #5247 */, sectionSource = null /* #5705 */ }, ref) { // surfaceSamples / surfaceElements / layers: #1869 // assays: #2473; pageOffset / pageTotal: #2614 (one page printed, its {page} / {pages} as in the document)
  const formats = [...new Map(pages.map((pg) => { const f = pageFormatOf(pg); return [pageCssName(f), f]; })).values()];
  const css = formats.map((f) => { const [w, h] = pageMm(f), n = pageCssName(f); return `@page ${n} { size: ${w}mm ${h}mm; margin: 0; }\n.ge-print-${n} { page: ${n}; }`; }).join("\n");
  return (
    <div ref={ref} className="ge-print-root" dir="ltr">
      <style>{css}</style>
      {pages.map((pg, i) => {
        const f = pageFormatOf(pg), [w, h] = pageMm(f);
        return (
          <div key={pg.id} className={`ge-print-page ge-print-${pageCssName(f)}`} style={{ width: `${w}mm`, height: `${h}mm` }}>
            {/* TASKS.csv #3656 — an element far past the sheet made the print engine shrink EVERY page to fit its width (74.4 % when one reached x 1509 px): the page's elements sit in a box of its own size that clips, which the engine honours, where overflow:hidden on the page itself it does not (measured in Electron's printToPDF) */}
            {/* TASKS.csv #3703 — the clip alone held only on the LAST page: an element past the right edge of any page with another page after it still shrank every page (by sheet width / its left edge + 1 px). contain: strict on the box stops it on every page (measured); an element wholly outside the sheet, which could not print anyway, is not laid out at all */}
            <div className="ge-print-clip" style={{ position: "absolute", inset: 0, overflow: "hidden", contain: "strict" }}>
            {withLiveScaleBars(pg.elements).filter((el) => !whollyOffSheet(el, pagePx(f))).map((el) => <LayoutElement key={el.id} el={el} selected={false} multiSelected={false} print onDown={() => {}} ctx={withPlanNotes({ ...textContextFor(pg.elements || [], project, pg, i + pageOffset, pageTotal ?? pages.length, collars, credits), assays, assayElements, surfaceSamples, surfaceElements, layers /* #1869 */, plannedHoles /* #2259 */, mapLayers, boundaries /* #5247 */, sectionSource, survey, desurveyMethod: project?.desurveyMethod /* #3367 */, displayUnits: project?.displayUnits /* #3382 */, azimuthNorth: project?.azimuthNorth /* #4299 */, continuedOn: (t, r) => { const j = continuationPageIndex(pages, i, t, r); return j == null ? null : j + pageOffset + 1; } /* #2718 */ })} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
});

// TASKS.csv #906 — resize handles: 8 for a free box, the 4 corners where the aspect is locked, left / right for an
// element that wraps text to its width, the tip of an arrow. Drawn on the single selected element only.
const BOX_TYPES = new Set(["viewport", "image", "rect", "logo", "drillplan"]); // drillplan: TASKS.csv #3611 — W / H boxes beside X / Y
const ASPECT_LOCKED = new Set(["image", "logo"]);
const WIDTH_ONLY = new Set(["title", "text", "callout", "legend", "table", "titleblock"]); // titleblock: #1868
// TASKS.csv #3395 — how a legend lays out on its page: a sized box (a height or a column count, lib/legendFit legendBoxFit), else the page-led
// flow of #1480 / #2134. Shared by the element and the export's pre-flight.
function legendLayout(el, pageW = 1123, pageH = 794) {
  const o = { rowH: legendRowH, labelW: legendLabelW, pageH, y: Number(el.y) || 0 };
  if (isLegendBox(el)) return legendBoxFit(el.items || [], { ...o, boxW: Number(el.w) || null, boxH: Number(el.h) || null, cols: el.legendCols ?? null });
  return legendFit(el.items || [], { ...o, x: Number(el.x) || 0, pageW });
}
const HANDLES_FOR = { drillplan: ["nw", "n", "ne", "e", "se", "s", "sw", "w"], titleblock: ["e", "w"], viewport: ["nw", "n", "ne", "e", "se", "s", "sw", "w"], rect: ["nw", "n", "ne", "e", "se", "s", "sw", "w"], image: ["nw", "ne", "se", "sw"], logo: ["nw", "ne", "se", "sw"], title: ["e", "w"], text: ["e", "w"], callout: ["e", "w"], legend: ["e", "w", "s", "se"] /* s / se: #3395 */, table: ["e", "w"] };
const HANDLE_CURSOR = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize", tip: "crosshair" };
const HANDLE_POS = { n: { left: "50%", top: 0 }, s: { left: "50%", top: "100%" }, e: { left: "100%", top: "50%" }, w: { left: 0, top: "50%" }, ne: { left: "100%", top: 0 }, nw: { left: 0, top: 0 }, se: { left: "100%", top: "100%" }, sw: { left: 0, top: "100%" } };
function Handles({ which, onStart, at = {} }) {
  return which.map((h) => (
    <div key={h} data-handle={h} role="presentation" title={h === "tip" ? tr("Drag the tip to aim and lengthen the arrow") : undefined}
      style={{ position: "absolute", width: "calc(11px / var(--lz, 1))", height: "calc(11px / var(--lz, 1))", background: "#fff", border: "calc(1.5px / var(--lz, 1)) solid var(--color-info)", borderRadius: 2, boxSizing: "border-box", zIndex: 2, transform: "translate(-50%, -50%)", cursor: HANDLE_CURSOR[h], ...(HANDLE_POS[h] || at[h] || {}) }}
      onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); onStart(e, h); }} />
  ));
}


// TASKS.csv #909 — the dynamic-text context of a page, and the fill
const PLACEHOLDER = /\{(project|date|page|pages|pagename|scale|crs|credits|north|convergence|plannotes|sectionfacts|sectionlook|sectionnotes|sheetdate)\}/g; // plannotes: #5705, a framed plan's notes; section…: a framed section's // credits: TASKS.csv #949; north / convergence: #2712
// TASKS.csv #947 — a map frame with a UTM grid never said which datum and zone: {crs} and the grid's caption print it
// TASKS.csv #2300 (review #2174) — with the CRS not set, project.epsg is a placeholder (BC UTM 9N): the title block and grid caption named it on a
// WA mine grid. Only a chosen CRS is named.
// TASKS.csv #2306 — gridName: a local grid's own name (the project's, else the collars' GRIDNAME), printed instead of nothing
function crsText(epsg, crsSet = true, gridName = null) {
  if (crsSet === false) return gridName ? tr("Local grid {name} (no coordinate system set)", { name: gridName }) : tr("Local grid (no coordinate system set)");
  if (!epsg) return "";
  const name = crsName(epsg);
  return name ? `${name} (EPSG:${epsg})` : `EPSG:${epsg}`;
}
// TASKS.csv #5705 — {plannotes} is worked out only where a text asks for it
const withPlanNotes = (ctx) => Object.defineProperty(ctx, "plannotes", { enumerable: true, get: () => planNotesFor(ctx) });
function textContextFor(els, project, page, index, count, collars = null, credits = "") {
  const today = new Date(), p2 = (v) => String(v).padStart(2, "0"); // #1489 — ISO: '11/2/2026' read as 11 February to many readers
  // gridCaption (#2301): what a drill plan's grid numbers are
  const gridCaption = project?.crsSet === false ? (project?.localGrid?.name ? `local grid: ${project.localGrid.name}` : "local mine grid, no CRS") : project?.epsg ? crsText(project.epsg) /* #2611 — the CRS by name, as a viewport grid says it */ : "";
  return { gridCaption, project: projectTitleOf(project), date: `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`, sheetdate: sheetDate(today), /* #5705 */ page: String(index + 1), pages: String(count), pagename: page?.name || "", scale: pageScaleText(els), crs: crsText(project?.epsg, project?.crsSet, project?.crsSet === false ? project?.localGrid?.name || collarGridName(collars) : null /* #2306 */), credits, north: northName(project) ? tr(northName(project)) : "", convergence: formatConvergence(pageConvergence(els, project, collars)) /* #2712 */, sectionfacts: sectionFactsText(els) /* #5705 */, sectionlook: sectionFactsText(els).split("\n")[0], sectionnotes: sectionFactsText(els).split("\n").slice(1).join("\n"), collars, els, pageH: pagePx(pageFormatOf(page)).h, pageW: pagePx(pageFormatOf(page)).w /* #2134 */ }; // collars: the #911 table; els: the #912 overview; pageH: #1480
}
const fillText = (text, ctx) => fillPlaceholders(text, ctx, PLACEHOLDER); // #2139 — an empty fill takes its separator with it

function LayoutElement({ el, selected, multiSelected, onDown, print = false, onResizeStart, ctx = null, onSelect = null, onTextEdit = null, onLegendCols = null /* #3959 */, onLegendMove = null /* #3959 part C */, onFigureLabels = null /* #5705 */ }) {
  // TASKS.csv #2944 (split from #2144) — a double-click on a title or text box edits its text in place (the raw text, placeholders and all);
  // Enter (a title) or Ctrl+Enter (a text), or leaving the box, keeps it; Escape leaves it as it was. The sidebar field stays the other way in.
  const [editing, setEditing] = useState(false);
  const sheetDrag = useRef(null); // TASKS.csv #3959 part C — the legend row being dragged on the sheet
  const canEdit = !print && !el.locked && !!onTextEdit && (el.type === "title" || el.type === "text");
  const startEdit = canEdit ? (e) => { e.stopPropagation(); setEditing(true); } : undefined;
  const inPlace = (style, multi) => {
    const done = (keep, value) => { setEditing(false); if (keep && value !== (el.text ?? "")) onTextEdit(el.id, value); };
    const props = { autoFocus: true, defaultValue: el.text ?? "", "aria-label": tr("Edit the text"), onMouseDown: (e) => e.stopPropagation(), onBlur: (e) => { if (!e.target.dataset.done) done(true, e.target.value); }, // a key already closed it: the blur on removal is not a second edit
      onKeyDown: (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); e.target.dataset.done = "1"; done(false); } else if (e.key === "Enter" && (!multi || e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.dataset.done = "1"; done(true, e.target.value); } },
      style: { ...style, width: "100%", boxSizing: "border-box", border: "1px solid var(--color-info)", background: "#fff", padding: 0, margin: 0, outline: "none", resize: "none", font: "inherit", fontSize: style.fontSize, fontWeight: style.fontWeight, fontStyle: style.fontStyle } };
    return multi ? <textarea {...props} rows={Math.max(2, String(el.text ?? "").split("\n").length)} /> : <input {...props} />;
  };
  // TASKS.csv #965 — reachable from the keyboard: Tab focuses an element and selects it, so the mm fields, arrow nudges
  // and Delete work without a mouse (the print copy gets none of this)
  const kb = onSelect && !print ? { tabIndex: 0, onFocus: (e) => { if (e.target === e.currentTarget && e.currentTarget.matches?.(":focus-visible")) onSelect(el.id); }, /* keyboard focus only: a click also focuses, and must not undo a Ctrl+click multi-selection */ "aria-label": tr("{type} element", { type: el.type }) } : {};
  const handles = selected && !print && !multiSelected && !el.locked && onResizeStart && HANDLES_FOR[el.type] ? <Handles which={HANDLES_FOR[el.type]} onStart={(e, h) => onResizeStart(e, el, h)} /> : null; // #906; locked: #909
  // multiSelected (part of a Ctrl+click bulk selection, but not the single "active" element) gets a
  // dashed outline so a multi-selection reads visually distinct from the one element whose properties
  // are actually showing in the sidebar. print (#908): no selection marks, no "Rendering..." overlay.
  // TASKS.csv #965 — handles, outline and guides keep their screen size at any sheet zoom (at Fit on a laptop they were 5 px / 0.9 px)
  const outline = !print && selected ? "calc(1.5px / var(--lz, 1)) solid var(--color-info)" : !print && multiSelected ? "calc(1.5px / var(--lz, 1)) dashed var(--color-info)" : "none";
  const FONT = layoutFontStack(el.fontFamily); // TASKS.csv #2144 — the element's typeface (none: Exo 2); text without its own inherits it from wrap
  const wrap = { position: "absolute", left: el.x, top: el.y, cursor: el.locked ? "default" : "move", outline, outlineOffset: 3, fontFamily: FONT };
  // TASKS.csv #5393 — a map frame on the sheet (and in its print) says the hole paths are wrong where the project is not in metres
  const warn = el.type === "viewport" || el.type === "drillplan" ? figureWarning() : null;
  const warnLine = warn && <div data-wrong-paths="" style={{ position: "absolute", left: 0, right: 0, top: 0, zIndex: 2, background: "#fff", color: "#8a5a00", fontSize: printPx(printPt.small), lineHeight: 1.25, padding: "1px 4px", pointerEvents: "none" }}>{warn}</div>;
  // TASKS.csv #102 — font controls (size/color/bold/italic/align) + the same frame/border fields
  // ViewportControls already uses for viewport elements. frameBorder(el) below builds the CSS border
  // shorthand shared by title/text/legend; a frameWidth of 0 (the default for these types — see
  // FrameControls' own comment) renders as "none", so nothing looks different for any element that
  // predates this feature.
  if (el.type === "title") {
    const b = frameBorder(el);
    return (
      <div style={{ ...wrap, width: el.w, border: b, padding: b !== "none" ? 8 : 0, boxSizing: "border-box" }} onMouseDown={onDown} onDoubleClick={startEdit} data-el-id={el.id} {...kb}>
        {editing ? inPlace({ fontSize: el.fontSize ?? 26, fontWeight: (el.bold ?? true) ? 700 : 400, fontStyle: el.italic ? "italic" : "normal", textAlign: el.align || "left", color: el.color || INK, fontFamily: FONT }, false) /* #2944 */
          : <div style={{ fontSize: el.fontSize ?? 26, fontWeight: (el.bold ?? true) ? 700 : 400, fontStyle: el.italic ? "italic" : "normal", textAlign: el.align || "left", color: el.color || INK, fontFamily: FONT }}>{fillText(el.text, ctx)}</div>}
        {handles}
      </div>
    );
  }
  if (el.type === "text") {
    const b = frameBorder(el);
    return (
      <div style={{ ...wrap, width: el.w, border: b, padding: b !== "none" ? 8 : 0, boxSizing: "border-box" }} onMouseDown={onDown} onDoubleClick={startEdit} data-el-id={el.id} {...kb}>
        {editing ? inPlace({ fontSize: el.fontSize ?? printPx(printPt.body), fontWeight: el.bold ? 700 : 400, fontStyle: el.italic ? "italic" : "normal", textAlign: el.align || "left", color: el.color || INK }, true) /* #2944 */
          : <div style={{ fontSize: el.fontSize ?? printPx(printPt.body), fontWeight: el.bold ? 700 : 400, fontStyle: el.italic ? "italic" : "normal", textAlign: el.align || "left", color: el.color || INK, whiteSpace: "pre-wrap" /* #1868 */ }}>{fillText(el.text, ctx)}</div>}
        {handles}
      </div>
    );
  }
  if (el.type === "titleblock") { // TASKS.csv #1868 — a ruled box of labelled fields, values through the page placeholders
    const fs = printPx(el.fontPt || 8), line = `${Math.max(0.5, el.frameWidth ?? 1)}px solid ${el.frameColor || INK}`;
    return (
      <div style={{ ...wrap, width: el.w || 340, background: "#fff", border: line, boxSizing: "border-box" }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: fs, color: INK, fontFamily: FONT }}>
          <tbody>{(el.rows || []).map(([label, value], i) => (
            <tr key={i} style={{ borderTop: i ? line : "none" }}>
              <td style={{ padding: "2px 6px", width: "34%", borderRight: line, color: "#55606e", fontSize: Math.max(6, fs * 0.85), verticalAlign: "top", whiteSpace: "nowrap" }}>{label}</td>
              <td style={{ padding: "2px 6px", fontWeight: i === 0 ? 700 : 400, whiteSpace: "pre-wrap", verticalAlign: "top" }}>{(String(label).trim().toLowerCase() === "data" ? fillText(value, ctx).replace(/^\s*Data:\s*/i, "") /* TASKS.csv #3868 (2) - 'Data | Data: BC ARIS...' */ : fillText(value, ctx)) || "\u00a0"}</td>
            </tr>
          ))}</tbody>
        </table>
        {handles}
      </div>
    );
  }
  if (el.type === "logo") return (
    <div style={{ ...wrap, width: el.w }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
      <img src={el.src} alt={tr("logo")} style={{ width: "100%", display: "block", ...(el.fit ? { height: el.h, objectFit: "contain", objectPosition: "left top" } /* #5705 — a sheet's logo stays in its place in the box */ : null) }} draggable={false} />
      {handles}
    </div>
  );
  if (el.type === "image") {
    if (el.figure && el.sheetData && el.figFit) { // TASKS.csv #5705 — a sheet's own section, drawn here (vector in the PDF)
      return (
        <div style={{ ...wrap, width: el.w, height: el.h }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
          <SectionFigure el={el} onMoveLabel={print || !onFigureLabels ? null : (key, off) => onFigureLabels(el.id, key, off)} />
          {handles}
        </div>
      );
    }
    if (!el.src) return null; // defensive: a malformed/partial snapshot shouldn't take the whole page down
    if (el.slice?.parts?.length && el.naturalH > 0) { // TASKS.csv #3372 — one page of a split strip log: its ranges of the one picture, stacked
      const W = el.w || 200, H = el.h || 120, k = H / el.slice.parts.reduce((t, [a, b]) => t + (b - a), 0);
      return (
        <div style={{ ...wrap, width: W, height: H }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
          <div style={{ width: "100%", height: "100%", overflow: "hidden", background: "#fff" }}>
            {el.slice.parts.map(([a, b], i) => (
              <div key={i} style={{ height: (b - a) * k, overflow: "hidden", position: "relative" }}>
                <img src={el.src} alt={i ? "" : el.label || "strip log"} style={{ position: "absolute", left: 0, top: -a * k, width: W, height: el.naturalH * k, maxWidth: "none", display: "block" }} draggable={false} />
              </div>
            ))}
          </div>
          {handles}
        </div>
      );
    }
    return (
      <div style={{ ...wrap, width: el.w || 200, height: el.h || 120 }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <img src={el.src} alt={el.label || "snapshot"} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", background: "#fff" }} draggable={false} />
        {el.utmGrid && utmGridReady(el) && <div style={{ position: "absolute", inset: 0 }}><UtmGridOverlay el={el} crs={ctx?.crs || ""} /></div>}{/* TASKS.csv #3194 — a Maps snapshot's grid, as a viewport's */}
        {handles}
      </div>
    );
  }
  if (el.type === "viewport") {
    const borderStyle = el.frameStyle === "double" ? "double" : el.frameStyle === "dashed" ? "dashed" : "solid";
    const frameW = el.frameStyle === "double" ? Math.max(3, (el.frameWidth || 1) * 3) : (el.frameWidth || 0);
    // TASKS.csv #906 — w x h is the IMAGE area and the frame is drawn outside it (the border used to sit inside the box,
    // so a 700 px frame showed its 926 m over 698 px: 1 : 5,014, not 1 : 5,000). The image is shown at the size it was
    // captured for (capW x capH, centred). An older capture with no capW is fitted as before.
    // TASKS.csv #3965 — a frame resized larger showed that picture in a white band: it is enlarged just enough to cover the frame (with its
    // grid, overview box and hole mark) until the capture at the new size lands; a smaller frame crops it at its scale.
    const W = el.w || 400, H = el.h || 260, imgW = el.capW || W, imgH = el.capH || H, cover = coverScale(W, H, imgW, imgH);
    const capLayer = { position: "absolute", left: (W - imgW) / 2, top: (H - imgH) / 2, width: imgW, height: imgH, ...(cover > 1 ? { transform: `scale(${cover})`, transformOrigin: "center center" } : {}) };
    return (
      <div
        style={{ ...wrap, width: W, height: H, transform: `rotate(${el.rotation || 0}deg)`, transformOrigin: "center center", outlineOffset: 3 + frameW /* #998 — outside the frame, or a double frame hid it */ }}
        onMouseDown={onDown} data-el-id={el.id} {...kb}
      >
        <div style={{ width: "100%", height: "100%", background: "#fff", position: "relative", overflow: "hidden" }}>
          {warnLine}
          <div data-cap-layer="" style={{ ...capLayer, pointerEvents: "none" }}>
          {el.src && <img src={el.src} alt={tr("viewport")} style={{ position: "absolute", left: 0, top: 0, width: imgW, height: imgH, display: "block" }} draggable={false} />}
          {el.utmGrid && utmGridReady(el) && <div style={{ position: "absolute", inset: 0 }}><UtmGridOverlay el={{ ...el, w: imgW, h: imgH }} crs={ctx?.crs || ""} /></div>}
          {el.overviewOf && (() => { /* TASKS.csv #912 — another viewport's ground footprint, as a rectangle */
            const poly = overviewPolygon(el, (ctx?.els || []).find((v) => v.id === el.overviewOf));
            return poly ? (
              <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }} width={imgW} height={imgH}>
                <polygon points={poly.map((p) => p.join(",")).join(" ")} fill="rgba(224,64,64,0.12)" stroke="#d62f2f" strokeWidth="1.5" />
              </svg>
            ) : null;
          })()}
          </div>
          {el.markHole && (() => { /* TASKS.csv #1644 — an atlas page's hole on the template's map */
            const [u, v] = worldToVp(el, el.markHole.x, el.markHole.y).map((d) => d * cover) /* #3965 */, inFrame = Math.abs(u) <= W / 2 - 4 && Math.abs(v) <= H / 2 - 4;
            const font = { fontSize: printPx(printPt.small), fontFamily: FONT, fontWeight: 700 };
            return inFrame ? (
              <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }} width={W} height={H}>
                <circle cx={W / 2 + u} cy={H / 2 + v} r={8} fill="none" stroke="#ffffff" strokeWidth={4} />
                <circle cx={W / 2 + u} cy={H / 2 + v} r={8} fill="none" stroke="#d62f2f" strokeWidth={2} />
                {(() => { const b = labelBackdrop(el.markHole.id, W / 2 + u + 11, H / 2 + v + 4, font.fontSize); return <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#ffffff" fillOpacity="0.85" />; })()}{/* #2738 — a box, not a halo */}
                <text x={W / 2 + u + 11} y={H / 2 + v + 4} fill="#d62f2f" style={font}>{el.markHole.id}</text>
              </svg>
            ) : <div style={{ position: "absolute", left: 6, top: 6, padding: "2px 6px", background: "rgba(255,255,255,0.88)", color: "#d62f2f", pointerEvents: "none", ...font }}>{tr("{id} is outside this map", { id: el.markHole.id })}</div>;
          })()}
          {el.scaleCaption && viewportScaleText(el) && ( /* TASKS.csv #2716 — this frame's own scale, in its corner (a box, one text in the PDF) */
            <div style={{ position: "absolute", right: 4, bottom: 4, padding: "1px 5px", background: "rgba(255,255,255,0.92)", border: "1px solid #c9ced4", color: "#1a2028", fontSize: printPx(printPt.small), fontFamily: FONT, fontVariantNumeric: "tabular-nums", pointerEvents: "none", whiteSpace: "nowrap" }}>{viewportScaleText(el)}</div>
          )}
          {el.refreshing && !print && (
            <div style={{ position: "absolute", inset: 0, background: "rgba(255,255,255,0.75)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--font-size-base)", color: "#333", fontFamily: FONT }}>{tr("Rendering…")}</div>
          )}
        </div>
        {frameW > 0 && <div data-frame="" style={{ position: "absolute", inset: -frameW, border: `${frameW}px ${borderStyle} ${el.frameColor || INK}`, pointerEvents: "none" }} />}
        {handles}
      </div>
    );
  }
  // TASKS.csv #67 — el.rotation (set manually, or via "Sync north arrow" on a bound viewport) rotates
  // the whole glyph around its own center rather than the page's drag-anchor corner.
  // TASKS.csv #399 — GN/TN/MN declination diagram variant of the north element.
  if (el.type === "north" && el.decl) {
    const { convergence, declination, date, rate } = el.decl;
    const mnTrue = convergence + declination; // magnetic north's bearing measured from grid north
    const fmt = (a) => `${Math.abs(a).toFixed(1)}° ${a >= 0 ? "E" : "W"}`;
    // TASKS.csv #2478 — schematic angles (a 0.4° ray was the GN line); #2613 — each label on its own ray's side
    const ang = schematicAngles(convergence, mnTrue);
    const t = rayTip(ang.tn, 58), m = rayTip(ang.mn, 52), cap = printPx(printPt.caption);
    const rateText = Number.isFinite(rate) ? tr("IGRF-14; changes {v}° {d} a year here", { v: Math.abs(rate) < 0.005 ? "<0.01" : Math.abs(rate).toFixed(2), d: rate >= 0 ? "E" : "W" }) : tr("IGRF-14"); // #2478
    return (
      <div style={{ ...wrap }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <svg width={DIAGRAM_W} height={DIAGRAM_H} viewBox={`0 0 ${DIAGRAM_W} ${DIAGRAM_H}`} style={{ fontFamily: FONT }}>{/* #585 — 170 wide: the 7 pt captions need up to 149 px */}
          {/* TASKS.csv #2137 — only the rays turn with a bound oblique view; the captions stay level */}
          <g transform={el.rotation ? `rotate(${el.rotation} ${ORIGIN.x} ${ORIGIN.y})` : undefined}>
            <line x1={ORIGIN.x} y1={ORIGIN.y} x2={ORIGIN.x} y2="14" stroke="#1a2028" strokeWidth="1.6" />
            <text x={ORIGIN.x} y="10" fontSize={printPx(printPt.small)} fontWeight="700" textAnchor="middle" fill="#1a2028">GN</text>
            <line x1={ORIGIN.x} y1={ORIGIN.y} x2={t.x} y2={t.y} stroke="#1a2028" strokeWidth="1.2" />
            <text x={t.x} y={t.y - 4} fontSize={printPx(printPt.small)} textAnchor="middle" fill="#1a2028">★</text>
            <line x1={ORIGIN.x} y1={ORIGIN.y} x2={m.x} y2={m.y} stroke="#1a2028" strokeWidth="1.2" strokeDasharray="4 2" />
            <text x={m.labelX} y={m.y - 2} fontSize={printPx(printPt.small)} fontWeight="700" textAnchor={m.anchor} fill="#1a2028">MN</text>
          </g>
          <text x="4" y="98" fontSize={cap} fill="#1a2028">{tr("True north {v} of grid north", { v: fmt(convergence) })}</text>
          <text x="4" y="109" fontSize={cap} fill="#1a2028">{tr("Magnetic declination {v} ({year})", { v: fmt(declination), year: date.slice(0, 4) })}</text>
          <text x="4" y="120" fontSize={cap} fill="#55606e">{rateText}</text>
          {ang.schematic && <text x="4" y="131" fontSize={cap} fill="#55606e">{tr("Angles not to scale")}</text>}
        </svg>
      </div>
    );
  }
  if (el.type === "north") return (
    <div style={{ ...wrap, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined, transformOrigin: "27px 35px" }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
      <svg width="54" height="70" viewBox="0 0 54 70">
        <polygon points="27,4 38,44 27,36 16,44" fill="#ffffff" stroke="#1a2028" strokeWidth="1.5" strokeLinejoin="round" />
        <polygon points="27,4 38,44 27,36" fill="#666" />
        {/* TASKS.csv #2138 — every Layout capture and drill plan is drawn in the project's grid, so the plain arrow is grid north and says so
            (the GN / TN / MN diagram gives true and magnetic north) */}
        <text x="27" y="64" fontSize={printPx(printPt.label)} fontWeight="700" textAnchor="middle" fill="#1a2028" fontFamily={FONT}>GN</text>
      </svg>
    </div>
  );
  if (el.type === "scale") {
    // "Customize the scale bar by changing the number, but without changing the scale — if I change
    // 200 to 300 the SIZE has to change." The bar's on-page length now tracks el.meters at whatever
    // real pixel-per-metre ratio was last established (by syncing to a view, or the plain default for
    // a freeform bar that's never been synced) — see pxPerMeter's definition up top — instead of a
    // fixed 180px that only ever changed its printed label.
    const px = Math.max(2, Math.round((el.meters || 100) * (el.pxPerMeter || DEFAULT_PX_PER_METER))); // #920 — no 20 px floor: the bar is as long as its label says
    return (
      <div style={wrap} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <svg width={px + 4} height={el.viewPlane || el.horizontalVe > 1 ? 44 : 34} style={{ overflow: "visible" }}>
          {[...Array(el.parts > 2 ? el.parts : 2).keys()].map((i, _, all) => <rect key={i} x={2 + (i * px) / all.length} y="4" width={px / all.length} height="10" fill={i % 2 ? colors.paper /* #3966 */ : "#1a2028"} stroke={i % 2 ? "#1a2028" : undefined} />)}{/* parts: #5705 */}
          <rect x="2" y="4" width={px} height="10" fill="none" stroke="#1a2028" />
          <text x="2" y="28" fontSize={printPx(printPt.small)} fill="#1a2028" fontFamily={FONT}>0</text>
          <text x={px + 2} y="28" fontSize={printPx(printPt.small)} textAnchor="end" fill="#1a2028" fontFamily={FONT}>{scaleBarLabel(el.meters || 100) /* #2140 — '5 km', not '5000 m' */}</text>
          {scaleBarMidLabel(el.meters || 100, px) && <text x={2 + px / 2} y="28" fontSize={printPx(printPt.small)} textAnchor="middle" fill="#1a2028" fontFamily={FONT}>{scaleBarMidLabel(el.meters || 100, px)}</text>}{/* #2140 — the half-way tick */}
          {el.viewPlane && <text x="2" y="40" fontSize={printPx(printPt.small)} fill="#1a2028" fontFamily={FONT}>{tr("in the view plane (oblique view)")}</text>}
          {el.horizontalVe > 1 && <text x="2" y="40" fontSize={printPx(printPt.small)} fill="#1a2028" fontFamily={FONT}>{tr("horizontal scale ({ve}x vertical exaggeration)", { ve: el.horizontalVe })}</text>}{/* #3022 */}
        </svg>
      </div>
    );
  }
  // TASKS.csv #1480 / #1637 — a long bound legend (a strip log's or a section's 40+ rows) ran past the page foot: it now flows into as many
  // columns (up to 4) as it needs to end above the sheet's bottom margin, from the rows' printed heights
  // TASKS.csv #2134 — held to the room right of the legend too; rows past the sheet are left out and counted
  const legendLay = el.type === "legend" ? legendLayout(el, ctx?.pageW || 1123, ctx?.pageH || 794) /* #2869 row rules; #3395 a sized box */ : { cols: 1, shown: 0, left: 0 };
  const legendCols = legendLay.cols;
  const legendItems = el.type === "legend" ? (legendLay.left ? [...(el.items || []).slice(0, legendLay.shown), [legendLay.box ? tr("+ {n} more row(s) do not fit in the legend's box", { n: legendLay.left }) /* #3395 */ : tr("+ {n} more row(s) do not fit on the sheet: move the legend up or left, or edit it", { n: legendLay.left }), null, { note: true, left: true }]] : el.items || []) : [];
  if (el.type === "legend") {
    // TASKS.csv #3395 — a sized box: its own width and height, the rows poured into its columns top to bottom (column-fill auto), each
    // group heading held with its first row
    const box = !!legendLay.box, boxH = box && Number(el.h) > 0 ? Number(el.h) : null;
    const rowsOf = [];
    for (let i = 0; i < legendItems.length; i++) {
      if (legendItems[i]?.[2]?.heading && i + 1 < legendItems.length) { rowsOf.push([i, i + 1]); i++; } else rowsOf.push([i]);
    }
    // #5841: rows and headings are drawn no taller than legendRowH counts them; a pixel over, and the last rows ran into a column the box hides
    const legendRow = ([name, color, opt], i) => opt?.heading ? ( /* TASKS.csv #725 — a group heading; legendItems: #2134 */
        <div key={i} style={{ fontSize: printPx(printPt.small), fontWeight: 700, color: INK, lineHeight: "13px", margin: i ? "3px 0 2px" : "0 0 2px", breakAfter: "avoid" /* #1480 — a heading never ends a column */ }}>{name}</div>
      ) : opt?.note ? ( /* TASKS.csv #1633 — what a capped group left out */
        <div key={i} style={{ fontSize: printPx(printPt.caption), fontStyle: "italic", color: "#55606e", margin: opt.left ? "0 0 3px" : "0 0 3px 28px", ...(opt.left ? { lineHeight: "12px" } /* #5841: two lines, the room legendBoxFit keeps */ : {}), maxWidth: 200 /* #2134 — a long note wraps, it does not widen the legend past the sheet */ }}>{name}</div>
      ) : opt?.image ? ( /* TASKS.csv #2747 — a picture raster's own colour bar (its values are not known: the image says them) */
        <div key={i} style={{ marginBottom: 4, breakInside: "avoid" }}>
          <div style={{ fontSize: printPx(printPt.small), fontWeight: 700, color: INK, marginTop: i ? 6 : 0 }}>{name}</div>
          <img src={opt.image} alt="" style={{ display: "block", maxWidth: 160, maxHeight: 120 }} draggable={false} />
        </div>
      ) : opt?.ramp ? ( /* a block model's continuous scale */
        <div key={i} style={{ marginBottom: 4, breakInside: "avoid" }}>
          <div style={{ fontSize: printPx(printPt.small), fontWeight: 700, color: INK, marginTop: i ? 6 : 0 }}>{name}{opt.ramp.unit ? ` (${opt.ramp.unit})` : "" /* TASKS.csv #3529 */}{opt.ramp.log ? tr(" · log scale") : ""}</div>
          <div style={{ position: "relative", height: 10, width: 150, border: "1px solid #999", background: `linear-gradient(to right, ${opt.ramp.colors.join(", ")})` }}>
            {(opt.ramp.ticks || []).map((t) => <span key={t.label} style={{ position: "absolute", left: `${t.at * 100}%`, bottom: -1, width: 1, height: 4, background: INK }} />)}{/* TASKS.csv #4280 — the values between the ends */}
          </div>
          {(() => { // #4280 — the tick labels that fit between the end labels (lib/legendScale rampTickLabels, as the 3D view's figure legend); else the ends alone, as #4010 laid them out
            const fsPx = printPx(printPt.small), m = measureTableText(FONT), meas = (s) => m(String(s), fsPx, false), lo = opt.ramp.minLabel, hi = opt.ramp.maxLabel;
            const kept = opt.ramp.ticks?.length && endLabelsFit(lo, hi, 150, meas) ? rampTickLabels(opt.ramp.ticks, lo, hi, 150, meas) : [];
            return kept.length ? (
              <div style={{ position: "relative", height: Math.ceil(fsPx * 1.35), width: 150, fontSize: fsPx, color: INK, whiteSpace: "nowrap" }}>
                <span style={{ position: "absolute", left: 0 }}>{lo}</span>
                {kept.map((t) => <span key={t.label} style={{ position: "absolute", left: `${t.at * 100}%`, transform: "translateX(-50%)" }}>{t.label}</span>)}
                <span style={{ position: "absolute", right: 0 }}>{hi}</span>
              </div>
            ) : <div style={{ display: "flex", justifyContent: "space-between", gap: 6, minWidth: 152, width: "max-content", fontSize: fsPx, color: INK }}><span>{lo}</span><span>{hi}</span></div>;
          })()}{/* TASKS.csv #4010 — two long end labels never touch: a gap, and the row widens past the bar rather than overlap */}
        </div>
      ) : (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3, breakInside: "avoid" /* #1480 — a row is never split between columns */, lineHeight: `${legendRowH(legendItems[i]) - 3}px` }}>
          <span style={{ width: 20, display: "inline-flex", justifyContent: "center", flexShrink: 0 }}>{opt?.svg ? <span style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: opt.svg }} /> /* #3066 — a USGS structure symbol */ : opt?.pattern != null ? <PatternSwatch code={opt.pattern} color={color} size={14} style={{ ...swatchShape(opt?.kind, 14), display: "inline-block", border: "1px solid #999" }} /> /* #1995 — the FGDC pattern the section / strip log draws */ : <span style={{ ...swatchShape(opt?.kind, 14), background: color, opacity: opt?.opacity ?? 1 /* #1122 — the map layer's drape opacity */, display: "inline-block", border: opt?.kind === "line" ? "none" : "1px solid #999" }} />}</span>{/* #948 — square / line / dot */}
          <span style={{ fontSize: printPx(printPt.small), color: INK }}>{name}</span>
          {opt?.value && <span style={{ fontSize: printPx(printPt.caption), color: "#55606e" }}>{opt.value}</span>}{/* TASKS.csv #3402 (#3332) — a mineral's range of values, as the 3D legend shows it */}
        </div>
      );
    const legendEntry = (ix) => { // one row, or a heading with its first row, with its grip on the sheet (#3959)
            const body = ix.length > 1
              ? <div key={ix[0]} style={{ breakInside: "avoid", ...(startsColumn(legendItems[ix[0]]) ? { breakBefore: "column" } : {}) /* #3959 */ }}>{legendRow(legendItems[ix[0]], ix[0])}{legendRow(legendItems[ix[1]], ix[1])}</div>
              : startsColumn(legendItems[ix[0]]) ? <div key={ix[0]} style={{ breakBefore: "column" }}>{legendRow(legendItems[ix[0]], ix[0])}</div> /* #3959 — the user's column break */
              : legendRow(legendItems[ix[0]], ix[0]);
            // TASKS.csv #3959 part C — the selected legend's rows take a grip on the sheet; one dropped on another row lands before it (a heading
            // takes its group). Not on the print copy, nor on the 'rows that do not fit' note (not one of the legend's rows).
            if (!handles || !onLegendMove || ix[0] >= (el.items || []).length) return body;
            return (
              <div key={`m${ix[0]}`} data-sheet-row={ix[0]} style={{ position: "relative", breakInside: "avoid", ...(startsColumn(legendItems[ix[0]]) ? { breakBefore: "column" } : {}) }}
                onDragOver={(e) => { if (sheetDrag.current != null) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const from = sheetDrag.current; sheetDrag.current = null; if (from != null) onLegendMove(el, from, ix[0]); }}>
                <span draggable data-sheet-grip={ix[0]} onMouseDown={(e) => e.stopPropagation()} onDragStart={(e) => { e.stopPropagation(); sheetDrag.current = ix[0]; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(ix[0])); }} onDragEnd={() => { sheetDrag.current = null; }}
                  title={tr("Drag to move this row; a group heading moves its whole group")} aria-hidden="true" style={{ position: "absolute", left: -11, top: 1, cursor: "grab", fontSize: 10, lineHeight: 1, color: "var(--color-text-muted)", userSelect: "none" }}>{"\u283F"}</span>
                {body}
              </div>
            );
    };
    return (
      <div style={{ ...wrap, background: "#fff", border: frameBorder(el, "1px solid #ccc"), padding: "8px 12px", minWidth: el.snug ? undefined : 150 * legendCols /* snug: #5705, a sheet box's key */, width: box ? el.w || undefined : legendCols > 1 ? undefined : el.w || undefined, boxSizing: "border-box", ...(boxH ? { height: boxH, overflow: "hidden", display: "flex", flexDirection: "column" } : {}) }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        {handles}
        {handles && onLegendCols && ( /* TASKS.csv #3959 — the columns, right on the selected legend */
          <div role="group" aria-label={tr("Legend columns")} data-legend-cols-sheet="" onMouseDown={(e) => e.stopPropagation()} style={{ position: "absolute", top: -28, left: 0, display: "flex", gap: 2, padding: 2, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, boxShadow: "0 1px 4px rgba(0,0,0,0.15)", zIndex: 5 }}>
            <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", padding: "0 4px", alignSelf: "center" }}>{tr("Columns")}</span>
            {[1, 2, 3, 4].map((n) => <button data-btn-own="" key={n} type="button" aria-pressed={Number(el.legendCols) === n} onClick={(e) => { e.stopPropagation(); onLegendCols(el, n); }} style={{ minWidth: 22, padding: "1px 4px", fontSize: "var(--font-size-sm)", fontWeight: Number(el.legendCols) === n ? 700 : 400, border: "1px solid var(--color-border)", borderRadius: 3, background: Number(el.legendCols) === n ? "var(--color-selected-bg)" : "var(--color-bg)", cursor: "pointer" }}>{n}</button>)}
          </div>
        )}
        <div style={{ fontSize: printPx(printPt.body), fontWeight: 700, color: INK, marginBottom: 6, fontFamily: FONT, flexShrink: 0 }}>{tr("Legend")}</div>
        <div style={legendCols > 1 || box ? { columnCount: legendCols, columnGap: 18, columnFill: boxH ? "auto" : "balance", ...(boxH ? { flex: 1, minHeight: 0 } : {}) } : undefined}>
          {rowChunks(rowsOf, legendLay.blocks).map((ch) => (ch.whole
            ? <div key={`g${ch.rows[0][0]}`} data-legend-group="" style={{ breakInside: "avoid", ...(startsColumn(legendItems[ch.rows[0][0]]) ? { breakBefore: "column" } : {}) }}>{ch.rows.map((ix) => legendEntry(ix))}</div> /* TASKS.csv #4303 — a group in one column */
            : legendEntry(ch.rows[0])))}
        </div>
      </div>
    );
  }
  // TASKS.csv #911 — a table: live drillhole collars, or a static copy (Best intercepts' results). Print typography (pt),
  // numbers right-aligned in tabular figures, a hairline grid; rows beyond the limit are counted, not dropped silently.
  if (el.type === "table") {
    let columns = el.columns || [], rows = el.rows || [], more = 0, surveyNote = null, head = null, nextRow = 0; // head, nextRow: #1638
    if (el.source === "collars") {
      const cs = sortedCollars(ctx?.collars || []);
      const f = (v, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v).toFixed(d) : "");
      const azLabels = collarAzimuthLabels(ctx?.azimuthNorth); // #4299
      const extra = (el.extraCols || []).filter(Boolean); // #2717 — collar fields as extra columns (hole type, programme…), as the file names them
      columns = [tr("Hole"), tr("Easting"), tr("Northing"), tr("Elev. (m)"), azimuthHeading(azLabels.grid) /* #1771 — GeoStrix keeps grid azimuths; #4299 — said so when a north was recorded */, tr("Dip"), tr("Depth (m)"), ...extra];
      const sl = collarTableSlice(cs, { firstRow: el.firstRow, maxRows: el.maxRows, filter: el.holeFilter }); // #1638
      const star = (v, fromSurvey) => (v !== "" && fromSurvey ? `${v}*` : v); // #1483 — from the first survey station; #1771 each value its own flag
      const suspectZ = suspectIdsOf(ctx?.collars || []); // #3023 — #3004's rule over the whole project's collars
      rows = sl.rows.map((c) => [String(c.hole_id ?? ""), f(c.x, 0), f(c.y, 0), elevationCell(c, suspectZ) /* #3023: ‡ assumed, § suspect */, Math.abs(Number(c.dip)) >= 89.5 ? "—" /* #2615 — a vertical hole has no azimuth ('344*  -90*') */ : Number.isFinite(c.azSurvey) ? `${f(c.azimuth, 0)}†` /* #2133 */ : star(f(c.azimuth, 0), c.azFromSurvey ?? c.orientFromSurvey), star(Number.isFinite(c.dip) ? dipPrinted(c.dip, { downPositive: true }) /* TASKS.csv #3878 - one decimal */ : "", c.dipFromSurvey ?? c.orientFromSurvey) /* #1033 — negative = down, as imported */, f(c.length, 1), ...extra.map((k) => String(c.attrs?.[k] ?? "").trim())]); // extra: #2717
      more = sl.after; head = sl.start > 0 || el.holeFilter ? (sl.total && sl.start + 1 === sl.end ? tr("Row {a} of {n}", { a: sl.end, n: sl.total }) /* #4292 (4) — was 'Rows 5–5 of 5' */ : tr("Rows {a}–{b} of {n}", { a: sl.total ? sl.start + 1 : 0, b: sl.end, n: sl.total })) + (el.holeFilter ? ` (${el.holeFilter})` : "") : null; nextRow = sl.end + 1;
      if (sl.rows.some((c) => c.orientFromSurvey)) surveyNote = tr("* From the shallowest survey station: not in the collar record.");
      // #3023 — what the elevation marks mean (and which holes carry them)
      for (const n of elevationNotes(sl.rows, suspectZ)) {
        const ids = n.ids.slice(0, 6).join(", ") + (n.ids.length > 6 ? ` +${n.ids.length - 6}` : "");
        const line = n.kind === "assumed"
          ? tr("‡ Elevation not in the collar file: filled at import ({how}): {ids}.", { how: Object.entries(n.how).map(([k, v]) => `${k === "terrain" ? tr("from the terrain") : k === "median" ? tr("the collars' median") : tr("zero")}${n.ids.length > 1 ? ` ×${v}` : ""}`).join(", "), ids })
          : tr("§ Elevation in the collar file but probably a missing value (0 m among collars far from 0, or far from every other collar): {ids}.", { ids });
        surveyNote = (surveyNote ? surveyNote + " " : "") + line;
      }
      // #2133 — a collar azimuth that disagrees with the survey: the collar file's north reference, or a planned azimuth
      const differs = sl.rows.filter((c) => Number.isFinite(c.azSurvey));
      if (azLabels.note) surveyNote = (surveyNote ? surveyNote + " " : "") + azLabels.note; // #4299
      if (differs.length) surveyNote = (surveyNote ? surveyNote + " " : "") + tr("† Collar azimuth over 0.5° from the shallowest station (grid north): {list}. The file may use another north, or the planned azimuth.", { list: differs.slice(0, 6).map((c) => `${c.hole_id} ${f(c.azSurvey, 1)}`).join(", ") + (differs.length > 6 ? ` (+${differs.length - 6})` : "") });
    }
    // TASKS.csv #1869 — the surface samples with one element, highest first (a rock-chip / soil results table on a pre-drilling project)
    if (el.source === "samples") {
      const units = Object.fromEntries((ctx?.surfaceElements || []).map((e) => [e.symbol, e.unit || "ppm"]));
      const t = samplesTableRows(ctx?.surfaceSamples || [], { symbol: el.symbol, units, maxRows: el.maxRows, threshold: el.threshold ?? null });
      columns = [tr("Sample"), tr("Easting"), tr("Northing"), tr("Medium"), t.columns[4]];
      rows = t.rows; more = t.more; nextRow = rows.length + 1;
      head = el.threshold != null ? tr("{n} sample(s) at or above {v} {u}, highest first", { n: t.total.toLocaleString(), v: el.threshold, u: t.unitLabel }) : tr("{n} sample(s), highest first", { n: t.total.toLocaleString() });
    }
    const tableParts = el.source === "collars" ? splitTableRows(rows, el.split) : [rows]; // #2770
    // TASKS.csv #3374 — the text sized so the table (both halves of a split one) fits the frame's width, down to 5 pt (lib/collarTable tableTextFit)
    const fsSet = printPx(el.fontPt || printPt.small), frameW = (Number(el.w) || 520) - 12 - 2 * (Number(el.frameWidth) || 0);
    // TASKS.csv #4302 — one size over every piece of a table: a Best intercepts table carries its fitPt (decided over all its rows when it was sent) and a continued collar table (wholeFit) works it out from
    // its whole list; each piece takes the smaller of that and its own fit, so a narrower frame still wins. A table with neither prints as before (5 pt floor, no wrapped headings, 'carries on' in a cell)
    const whole = el.wholeFit && el.source === "collars" ? collarWholeFit({ sorted: sortedCollars(ctx?.collars || []), filter: el.holeFilter, columns, extra: (el.extraCols || []).filter(Boolean), split: el.split === 2, frameW, fontPt: el.fontPt || printPt.small, measure: measureTableText(FONT) }) : null;
    const fitPtSet = Number(el.fitPt) > 0 ? el.fitPt : whole ? whole.pt : null, newFit = fitPtSet != null, wrapHead = !!(el.wrapHead || whole?.wrap);
    const fitParts = newFit && el.source === "static" ? tableParts.map((p) => p.filter((r) => !isTailRow(r))) : tableParts; // a 'carries on' line spans the table: it is not a column's width
    const textFit = tableTextFit({ columns, parts: fitParts, fsPx: fsSet, widthPx: frameW, gap: 14, minPx: printPx(5), measure: measureTableText(FONT), wrapHeads: wrapHead });
    const fs = newFit ? Math.min(textFit.fs, printPx(fitPtSet)) : textFit.fs, cell = { padding: `${Math.round(fs * 0.25)}px ${Math.round(fs * 0.5)}px`, borderBottom: "1px solid #c9ced4" /* #999 — 0.26 mm on paper like the scale bar; 0.5 px vanished on screen at Fit zoom */, whiteSpace: "nowrap", lineHeight: 1.2 /* #3854 — the row height lib/collarTable.js plans with ('normal' drew 17 px rows where it planned 16.2, and a full page ran 20 px into the credit line) */ };
    const numeric = columns.map((_, j) => (el.align?.[j] ? el.align[j] === "right" /* TASKS.csv #3866 — set by the table's maker */ : rows.length > 0 && rows.every((r) => r[j] === "" || /^[-+≥<>]?[\d.,]+[*†‡§]?$/.test(String(r[j]))))); // \*: #1483; †: #2133; ‡ §: #3023
    return (
      <div style={{ ...wrap, width: el.w || 520, background: "#fff", border: frameBorder(el), padding: 6, boxSizing: "border-box", fontFamily: FONT, color: "#1a2028" }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        {el.title && <div style={{ fontSize: printPx((el.fontPt || printPt.small) + 2), fontWeight: 700, marginBottom: 4 }}>{fillText(el.title, ctx)}</div>}
        {head && <div style={{ fontSize: fs, color: "#555", marginBottom: 3 }}>{head}</div>}{/* #1638 */}
        {/* TASKS.csv #2770 — a split collar table: two tables side by side, the rows read down then across; the empty and 'more' lines once */}
        <div style={tableParts.length > 1 ? { display: "flex", gap: 14, alignItems: "flex-start" } : undefined}>
        {tableParts.map((part, pi) => (
          <table key={pi} style={{ width: tableParts.length > 1 ? (textFit.shrunk ? "auto" : "50%") /* #3374 — sized to fit: each half its own width */ : "100%", borderCollapse: "collapse", fontSize: fs, fontVariantNumeric: "tabular-nums", tableLayout: "auto" }}>
            <thead><tr>{columns.map((h, j) => <th key={j} style={{ ...cell, textAlign: numeric[j] ? "right" : "left", fontWeight: 600, borderBottom: "1px solid #1a2028", ...(wrapHead ? { whiteSpace: "normal", verticalAlign: "bottom" } : {}) }}>{h}</th>)}</tr></thead>
            <tbody>
              {part.map((r, i) => (newFit && el.source === "static" && isTailRow(r)
                ? <tr key={i}><td colSpan={Math.max(1, columns.length)} style={{ ...cell, color: "#555", fontStyle: "italic", textAlign: "left" }}>{r[0]}</td></tr>
                : <tr key={i}>{r.map((v, j) => <td key={j} style={{ ...cell, textAlign: numeric[j] ? "right" : "left" }}>{v}</td>)}</tr>))}
              {!rows.length && pi === 0 && <tr><td colSpan={Math.max(1, columns.length)} style={{ ...cell, color: "#777" }}>{el.source === "collars" ? (el.holeFilter ? (String(el.holeFilter).includes("=") ? tr("No hole has {f} in its collar fields.", { f: el.holeFilter }) /* #3027 */ : tr("No hole id contains \"{f}\".", { f: el.holeFilter })) : (() => { const k = holesWithoutCollars(ctx?.collars, ctx?.assays, ctx?.layers); return k ? tr("No collars: {n} hole(s) have assays or logs but no collar coordinates.", { n: k.toLocaleString() }) : tr("No collars in the project yet."); })() /* #1869 */) : el.source === "samples" ? (el.symbol ? tr("No sample has a {s} value{v}.", { s: el.symbol, v: el.threshold != null ? tr(" at or above {t}", { t: el.threshold }) : "" }) : tr("Pick an element for the table.")) : tr("No rows.")}</td></tr>}
              {more > 0 && pi === tableParts.length - 1 && el.source === "samples" && <tr><td colSpan={columns.length} style={{ ...cell, color: "#555", fontStyle: "italic" }}>{tr("… and {n} more sample(s)", { n: more.toLocaleString() })}</td></tr>}{/* #1869 */}
              {more > 0 && pi === tableParts.length - 1 && el.source !== "samples" && <tr><td colSpan={columns.length} style={{ ...cell, color: "#555", fontStyle: "italic" }}>{print ? (ctx?.continuedOn?.(el, nextRow) ? tr("Continued on page {p}", { p: ctx.continuedOn(el, nextRow) }) /* #2718 — its continuation is in this export */ : tr("… {n} more hole(s), from row {r}", { n: more, r: nextRow })) /* #2480 — the editing hint is for the screen, not the paper */ : tr("… and {n} more hole(s), from row {r}: a table with that First row, or Continue on new pages", { n: more, r: nextRow })}</td></tr>}
            </tbody>
          </table>
        ))}
        </div>
        {surveyNote && <div style={{ fontSize: printPx(Math.max(5, (el.fontPt || printPt.small) - 1)), fontStyle: "italic", color: "#3a424c", marginTop: 4, lineHeight: 1.35, whiteSpace: "normal" }}>{surveyNote}</div>}
        {el.note && <div style={{ fontSize: printPx(Math.max(5, (el.fontPt || printPt.small) - 1)), fontStyle: "italic", color: "#3a424c", marginTop: 4, lineHeight: 1.35, whiteSpace: "normal" }}>{fillText(el.note, ctx)}</div>}{/* TASKS.csv #936 */}
        {selected && !print && textFit.shrunk && ( /* TASKS.csv #3374 — what fitting the frame did, on screen only, under the frame */
          <div data-ui-only style={{ position: "absolute", top: "100%", left: 0, marginTop: 4, fontSize: "calc(11px / var(--lz, 1))", color: textFit.fits ? "var(--color-text-muted)" : "var(--color-warn-text)", whiteSpace: "nowrap", pointerEvents: "none" }}>
            {textFit.fits ? tr("Text reduced to {pt} pt to fit the frame's width.", { pt: (fs * 72 / 96).toFixed(1) }) : tr("Too wide for the frame even at 5 pt: widen the frame, drop a column, or untick the two table columns.")}
          </div>
        )}
        {handles}
      </div>
    );
  }
  // TASKS.csv #19 — shapes/annotation tools
  if (el.type === "drillplan") return ( /* TASKS.csv #1639 */
    <div style={{ ...wrap, width: el.w, height: el.h, border: frameBorder(el), boxSizing: "content-box" }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
      {warnLine}
      <DrillPlanElement el={el} collars={ctx?.collars || []} gridCaption={ctx?.gridCaption || ""} assays={ctx?.assays || null} assayElements={ctx?.assayElements || null} plannedHoles={ctx?.plannedHoles || null} survey={ctx?.survey || null} desurveyMethod={ctx?.desurveyMethod || null} displayUnits={ctx?.displayUnits || null} mapLayers={ctx?.mapLayers || null} boundaries={ctx?.boundaries || null} sectionSource={ctx?.sectionSource || null} />{/* #5247 */}{/* gridCaption: #2301; assays: #2473; displayUnits: #3382 */}
      {handles}
    </div>
  );
  if (el.type === "rect") return (
    <div style={{ ...wrap, width: el.w, height: el.h }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
      <svg width={el.w} height={el.h} style={{ display: "block" }}>
        <rect x={(el.strokeWidth || 0) / 2} y={(el.strokeWidth || 0) / 2} width={Math.max(0, el.w - (el.strokeWidth || 0))} height={Math.max(0, el.h - (el.strokeWidth || 0))}
          fill={el.fillOpacity > 0 ? el.fill : "none"} stroke={el.stroke} strokeWidth={el.strokeWidth} />
      </svg>
      {handles}
    </div>
  );
  if (el.type === "arrow") {
    const rad = (el.angle * Math.PI) / 180;
    const dx = Math.cos(rad) * el.length, dy = Math.sin(rad) * el.length;
    const pad = 12; // room for the arrowhead so it isn't clipped by the svg bounds
    const w = Math.abs(dx) + pad * 2, h = Math.abs(dy) + pad * 2;
    const x1 = dx < 0 ? w - pad : pad, y1 = dy < 0 ? h - pad : pad;
    const x2 = x1 + dx, y2 = y1 + dy;
    const headLen = 10, headAngle = Math.PI / 7;
    const hx1 = x2 - headLen * Math.cos(rad - headAngle), hy1 = y2 - headLen * Math.sin(rad - headAngle);
    const hx2 = x2 - headLen * Math.cos(rad + headAngle), hy2 = y2 - headLen * Math.sin(rad + headAngle);
    return (
      <div style={{ ...wrap, width: w, height: h }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <svg width={w} height={h} style={{ display: "block", overflow: "visible" }}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={el.stroke} strokeWidth={el.strokeWidth} />
          <polyline points={`${hx1},${hy1} ${x2},${y2} ${hx2},${hy2}`} fill="none" stroke={el.stroke} strokeWidth={el.strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {selected && !print && !multiSelected && !el.locked && onResizeStart && <Handles which={["tip"]} at={{ tip: { left: x2, top: y2 } }} onStart={(e, h) => onResizeStart(e, el, h)} />}{/* #906 */}
      </div>
    );
  }
  if (el.type === "callout") return (
    <div style={{ ...wrap, width: el.w, background: el.fill, border: `1.5px solid ${el.stroke}`, borderRadius: 6, padding: "8px 12px", position: "absolute", boxSizing: "border-box" }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
      <div style={{ fontSize: printPx(printPt.small), color: INK, fontFamily: FONT }}>{el.text}</div>
      {handles}
      <svg width="16" height="10" style={{ position: "absolute", left: 14, bottom: -9 }}>
        <polygon points="0,0 16,0 5,10" fill={el.fill} stroke={el.stroke} strokeWidth="1.5" />
      </svg>
    </div>
  );
  if (el.type === "freehand") {
    // minMax (a plain reduce loop) rather than Math.max(...xs) — spreading a large array as call
    // arguments can exceed the JS engine's argument-count limit; a careful/slow freehand stroke can
    // rack up thousands of points, so this avoids the same crash class fixed elsewhere in the app
    // (see layers.js's minMax header comment).
    const w = minMax(el.points.map((p) => p[0])).max + 4, h = minMax(el.points.map((p) => p[1])).max + 4;
    return (
      <div style={{ ...wrap, width: w, height: h }} onMouseDown={onDown} data-el-id={el.id} {...kb}>
        <svg width={w} height={h} style={{ display: "block" }}>
          <polyline points={el.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={el.stroke} strokeWidth={el.strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  return null;
}

// TASKS.csv #19 — small labeled color-swatch input, reused across the new shape/annotation property
// editors (rect/arrow/callout) instead of repeating the same label+input markup three times.
function ColorRow({ label, value, onChange }) {
  return (
    <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
      <span style={{ flex: 1 }}>{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} style={{ width: 30, height: 26, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent", cursor: "pointer" }} />
    </label>
  );
}

// TASKS.csv #102 — reusable frame/border controls (width, color, style), same fields ViewportControls
// already uses inline for "viewport" elements, now shared with text/title/legend too instead of
// building a second UI. frameWidth defaults to 0 here (no border) rather than viewport's own 1,
// since a fresh text/title/legend element never had a border before this — a default width of 0
// means nothing changes for existing elements until the user explicitly turns one on.
// TASKS.csv #5286 — has the frame been changed from its usual (the table's is no frame, the viewport's is 1 mm), for the Advanced fold's "changed" list
// TASKS.csv #5286 — a failure of a step: what could not be done, "Try again." and the raw message behind More
const failure = (what, e, file = null) => describeError({ what, next: tr("Try again."), details: { file, message: e?.message || String(e) } });
const frameChanged = (sel, usualWidth) => (sel.frameWidth ?? usualWidth) !== usualWidth || (sel.frameStyle || "solid") !== "solid" || (sel.frameColor || INK) !== INK;
function FrameControls({ sel, updateSelected }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
        <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", flex: 1 }}>{tr("Frame width")}<NumberInput min="0" value={sel.frameWidth ?? 0} onChange={asEvent((e) => updateSelected({ frameWidth: Math.max(0, Number(e.target.value) || 0) }))} style={{ ...inp, marginTop: 4, marginBottom: 0 }} />
        </label>
        <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Colour")}<input type="color" value={sel.frameColor || INK} onChange={(e) => updateSelected({ frameColor: e.target.value })} style={{ display: "block", marginTop: 4, width: 34, height: 30, padding: 0, border: "1px solid var(--color-border)", borderRadius: 5, background: "none", cursor: "pointer" }} />
        </label>
      </div>
      <label style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("Frame style")}<select value={sel.frameStyle || "solid"} onChange={(e) => updateSelected({ frameStyle: e.target.value })} style={inp}>
          <option value="solid">{tr("Solid")}</option>
          <option value="dashed">{tr("Dashed")}</option>
          <option value="double">{tr("Double")}</option>
        </select>
      </label>
    </div>
  );
}

const smallBtn = { display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, color: "var(--color-text)", fontSize: "var(--font-size-sm)", cursor: "pointer" }; // TASKS.csv #909
const inp = { width: "100%", marginTop: 4, marginBottom: 8, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };

// TASKS.csv #65 — icon-only tool button, full name shown on hover via the native `title` attribute.
function ToolIconBtn({ icon, title, onClick, disabled, active }) {
  return (
    <button data-btn-own=""
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center",
        background: active ? "#26344a" : "var(--color-bg-subtle)", border: `1px solid ${active ? "var(--color-info)" : "var(--color-border)"}`,
        borderRadius: 6, color: disabled ? "#4a5260" : "var(--color-text)", cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1, flexShrink: 0,
      }}
    >{icon}</button>
  );
}
