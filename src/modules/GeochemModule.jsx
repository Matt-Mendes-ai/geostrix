import { retryLazy } from "../lib/lazyRetry.js";
import { qcColumns, qcFields, unknownSampleTypes } from "../lib/assayQcColumns.js"; // TASKS.csv #1184
import { openDataTable } from "../lib/dataTableRequests.js"; // TASKS.csv #3563
import { useDismiss } from "../lib/useDismiss.js"; // TASKS.csv #3969
import { correlationDefaults, bestPartner, BULK_COMMODITIES } from "../lib/preferredElement.js"; // BULK_COMMODITIES: #2911; // TASKS.csv #2512; bestPartner: #2741
import { orderElements } from "../lib/elementOrder.js"; // TASKS.csv #2032
import { leadFor } from "../lib/useLeadCommodity.js"; // TASKS.csv #2032
import { zeroMeansMissing } from "../lib/missingElevation.js"; // TASKS.csv #1394
import { openHelp } from "../lib/help.js";
import React, { useState, useRef, useMemo, useEffect, Suspense } from "react";
import { useLatestCallback } from "../lib/useLatestCallback.js"; // TASKS.csv #3931
import { useKeptState, scopeOf } from "../lib/keptState.js"; // TASKS.csv #1284
import { useModuleAction, requestModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #565; requestModuleAction: #4093
import { joinBySampleId } from "../lib/surfaceJoin.js"; // TASKS.csv #1670
import { parseTableOrWorkbook, isXlsxName } from "../lib/xlsx.js"; // TASKS.csv #444 shared reader; #605 .xlsx
import { structureRowsFromSamples } from "../lib/structureTable.js"; // TASKS.csv #3869 (#3842)
import { colorForLithology, CATEGORICAL_SAFE_COLORS, hashColor, colorForVoxelValue, LAYER_META } from "../lib/layers.js"; // colours: #1091; LAYER_META: #2915
import { num, guessColumn, TARGET_SCHEMAS } from "../lib/layersImport.js"; // TASKS.csv #3590
import { metres6 } from "../lib/depthKey.js"; // TASKS.csv #5745
import { assayUnitPlan, readUnitRow, hasFeet, feetNames, unitFactor, convertedNote, unitRowNote } from "../lib/headerUnits.js"; // TASKS.csv #5400
import { depthUnitOf } from "../lib/depthUnitHint.js"; // TASKS.csv #5771
import { inFeet } from "../lib/metreUnits.js";
import { gradeStops } from "../lib/inversion.js"; // TASKS.csv #1091 — the grade ramp block models use (#702) // TASKS.csv #508; guessColumn #600 — blank / "NA" -> NaN, never 0
import { didYouMean } from "../lib/holeIds.js"; // TASKS.csv #541
import { reprojectXY, crsName } from "../lib/reproject.js"; // TASKS.csv #600 — surface samples into the project CRS
import { askAdoptCrs, placeIn } from "../lib/adoptCrs.js"; // TASKS.csv #607
import { gridPlacer, leftOutNote } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { projectTargetEpsg, onLocalGrid } from "../lib/projectTarget.js"; // TASKS.csv #4160 — never into the placeholder CRS
import { lonLatColumns } from "../lib/projectCrs.js"; // TASKS.csv #1149
import { Ribbon, RibbonGroup, RibbonButton } from "../components/Ribbon.jsx"; // TASKS.csv #458
import { BestInterceptsIcon } from "../components/ribbonIcons.jsx"; // TASKS.csv #3958
import EmptyState from "../components/EmptyState.jsx"; // TASKS.csv #309
import { MapPin as GMapPin, Triangle as GTriangle, Shapes as GShapes, BarChart3 as GBarChart, Rows3 as GRows, Sheet as GSheet, Image as GImage } from "../components/icons.js";
import { Upload, Download, FlaskConical, Beaker, Scale, Grid3x3, ShieldCheck, TerminalSquare, Sigma, FileCheck, X, AlertTriangle, Globe, Database, Radar } from "../components/icons.js"; // Radar: #1999
import { Gauge, Ruler, Group, Map as MapIcon, Droplets, CheckSquare, PenTool } from "../components/icons.js"; // TASKS.csv #4187 — a tool of its own picture: four tools shared one bar chart, three one pin, two one shield, two one picture
const McdAnomalyPanel = retryLazy(() => import("../components/McdAnomalyPanel.jsx")); // TASKS.csv #1999 — a lazy chunk: opened rarely
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5214
import { noticeText, noticeLevel, errorNotice, notice, infoNotice, splitNoticeLines, appendNotice, asFailure } from "../lib/notices.js"; // TASKS.csv #729; infoNotice: #3409
import { readLinks, mergeLinks, applyLinks, linkReport, packLinks, unpackLinks, linkCount } from "../lib/qcLinks.js"; // TASKS.csv #3409
import { addCalculatedElement, CALC_PRESETS, presetUnitsFor, oxideTotalPreset, treoPreset, mixedUnitReads, staleCalculated, recalculateElement, freeCalcName } from "../lib/calcElement.js"; // mixedUnitReads: #3219 // TASKS.csv #401; presetUnitsFor: #2619; oxideTotalPreset: #2914
import { majorOxides, MIN_MAJORS, anhydrousRows, sourceRow } from "../lib/oxideTotals.js"; // anhydrousRows / sourceRow: #2942 // TASKS.csv #2914 — the 'Oxide total' preset sums QAQC > Totals' majors
import { useStore, useSetTaskProgress } from "../lib/store.jsx"; // useSetTaskProgress: #2164
import { elementColumnStats } from "../lib/assayColumnScan.js"; // TASKS.csv #2164
const ELEMENT_SCAN_CHUNKED_ROWS = 50000; // #2164 — below this the element columns are counted at once
import { saveFile, loadSampleFiles } from "../lib/desktop.js"; // loadSampleFiles: TASKS.csv #391
import { assayImportFindings } from "../lib/assayImportFindings.js"; // TASKS.csv #2498
import { ambiguousDatesText } from "../lib/dateColumns.js"; // TASKS.csv #3200; #4161 — one sentence, two imports
import { duplicateParents } from "../lib/duplicateParents.js"; // TASKS.csv #4195
import { assayTextColumns, assayUsedColumns, chosenExtraColumns, assayAttrs, assayDateReaders } from "../lib/assayExtraFields.js"; // TASKS.csv #3728
import { mixedUnitsList } from "../lib/assayOtherColumns.js"; // TASKS.csv #3923
import { equivalentFromInputs, suggestedBase } from "../lib/equivalentElement.js"; // TASKS.csv #3923 — the metal equivalent from typed prices
import EquivalentBuilder from "../components/EquivalentBuilder.jsx";
import { repeatColumns, columnDetectionLimit, minusOneIsCode, isElementColumn, inferUnit, pickElementColumns, assayExportRows, parseAssayValue, valueIn, readAssayCell, columnPositiveMax, convertUnit, mergeAssayRows, holesWithChangedIntervals, dropHoleAssays, blankDetectionLimit, isBlankAssayCell, oxideOfHeader, fromOxideHeader, oxideUnit, importStoreUnit, oxideBasisUnit, oxideColumnUnit, surfaceAttrColumns, surfaceAttrs, surfaceDateReaders, surfaceAttrsDated /* #3200 */, mergeSurfaceSamples, otherMediumTwins } from "../lib/geochem.js"; // otherMediumTwins: #2085
import { suspectReader } from "../lib/suspectGrades.js"; // TASKS.csv #5531 / #5568
import { DIAGRAMS, SPIDER_DIAGRAMS, GEOCHEM_METHODS, diagramExportRows, protolithForSample, PROVISIONAL_ALTERATION_BOXES, GEOCHEM_LABELS, loggedCodeAt, isSedimentaryCode, noVolcanicCodes /* #2911 */, mergeClassRuns, FITTED_PROTOLITH, fitLeastAlteredBox, nameAiUpTrend , censoredOperand, censoredLeftOut, guessProtolith } from "../lib/geochemDiagrams.js"; // fitted: #2028; nameAiUpTrend: #2145
import { qcRecordFromFileRow, emptySurfaceQc, looksLikeQcTypeColumn, mergeQcRecords, parentColumn, firstOfDuplicatePairs, surfacePairRow } from "../lib/surfaceQaqc.js"; // TASKS.csv #842; looksLikeQcTypeColumn, mergeQcRecords: #1794
import { mapInChunks } from "../lib/mapInChunks.js"; // TASKS.csv #583
import { detectLongAssay, pivotLongAssays, longAssayNote, longRowsInOneUnit, sampleGroups, pickLongCells, pickNotes, longElementCells } from "../lib/longAssays.js"; // TASKS.csv #623
import { isSurfaceSampleTable, surfaceXYColumns, rowFilterAlsoText } from "../lib/viewer/importHelpers.js"; // TASKS.csv #975; surfaceXYColumns: #2564; rowFilterAlsoText: #5191
import { seedFromProject, projectImportChoices, importChoicesOf, conversionsOver100 } from "../lib/assayReimport.js"; // TASKS.csv #3217
import { assayChanges } from "../lib/assayStamp.js"; // TASKS.csv #3686
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3698 — g/t for a precious metal stored in ppm, in the X-Y axis lists
import { headerUnit, ounceStored, keptElement } from "../lib/assayCells.js";
import { certificateSkipped, certificateShort, unitNotRead, noSampleMatch, over100, cellsNotRead, dropRefused, missingElements, boxNotFitted } from "../lib/geochemErrors.js"; // TASKS.csv #5217 B4b, #4678
import { assayFileSummary, removeAssayFile, removeAssayElement, carbonateShare, VOLCANIC_DIAGRAMS, LOI, isLoiHeader, readLoiCell, projectKeepsOxide, unitBasis, oxideAliases } from "../lib/geochem.js"; // oxideAliases: #2914; // LOI: #2734; // TASKS.csv #624; carbonateShare: #1392
import { confirmDestructive } from "../lib/confirmDestructive.js"; // TASKS.csv #624
import ElementBasisSelect from "../components/ElementBasisSelect.jsx"; // TASKS.csv #2627
import GeochemPlot from "../components/GeochemPlot.jsx";
import { drawnSamples, countedSamples, rockKeyCounts } from "../lib/drawnSamples.js"; // TASKS.csv #5931, #5933
import { lithologyBySample, lithologyCounts, NOT_LOGGED } from "../lib/sampleLithology.js"; // TASKS.csv #619
import AssayImportModal from "../components/AssayImportModal.jsx";
import { dbImportRecord, upsertDbImport } from "../lib/dbImports.js"; // TASKS.csv #1963
import LabCertificateModal from "../components/LabCertificateModal.jsx"; // TASKS.csv #601
import { isLabCertificateText, parseLabCertificate, shortNote /* #4721 */, combineCertificates, joinCertificatesToAssays, assaysWithoutCertificate /* #2024 */, sheetCertificatesNotGiven /* #2764 */, suggestQcTypes, qcRowPlacement, indexAssaysForPlacement } from "../lib/labCertificate.js"; // TASKS.csv #601
import AlterationBoxModal from "../components/AlterationBoxModal.jsx"; // TASKS.csv #503
import { applyRowFilter, defaultRowFilter, overlapSummary, overlapWorthSaying } from "../lib/importRowFilter.js"; // TASKS.csv #2391
import VolcanicCodesModal, { NOT_LOGGED_CODE } from "../components/VolcanicCodesModal.jsx"; // TASKS.csv #2352
import { entryOf } from "../lib/codeDictionary.js"; // TASKS.csv #3292
import { displayUnitOf } from "../lib/displayUnits.js"; // TASKS.csv #3236 / #3290
import { axisFig } from "../lib/numberFormat.js"; // TASKS.csv #3293 — plain digits for a ratio
import SurfaceImportModal, { SURFACE_MEDIA } from "../components/SurfaceImportModal.jsx";
import { mediumAlias, commonestMedium, mediumFromFileName } from "../lib/surfaceMedium.js"; // TASKS.csv #3731; #4152
// TASKS.csv #1794 — the medium a cell names (the import's own list and aliases), for telling a medium column from a QC-type column
const surfaceMediumOf = (m) => (SURFACE_MEDIA.includes(m) ? m : /rock|grab|chip|outcrop|float|channel|soil|silt|stream|sediment|moss|talus|bleg|\bhmc\b|heavy.?min|concentrate|water/.test(m) ? m : null);
import IsoconTool from "../components/IsoconTool.jsx";
import CorrelationMatrix from "../components/CorrelationMatrix.jsx";
import BestIntercepts from "../components/BestIntercepts.jsx";
import { Field, useFillSize } from "../components/toolParts.jsx"; // TASKS.csv #5779
import CompositingModal from "../components/CompositingModal.jsx";
import GradeStatistics from "../components/GradeStatistics.jsx";
const ThresholdToolkit = retryLazy(() => import("../components/ThresholdToolkit.jsx")); // TASKS.csv #841
const SurfaceQaqcPanel = retryLazy(() => import("../components/SurfaceQaqcPanel.jsx")); // TASKS.csv #842
const DatabaseConnectModal = retryLazy(() => import("../components/DatabaseConnectModal.jsx")); // TASKS.csv #917
const CatchmentsPanel = retryLazy(() => import("../components/CatchmentsPanel.jsx")); // TASKS.csv #845
const SurfacePlanMap = retryLazy(() => import("../components/SurfacePlanMap.jsx")); // TASKS.csv #1792 / #1864
const SurveyPlannerPanel = retryLazy(() => import("../components/SurveyPlannerPanel.jsx")); // TASKS.csv #844
const DomainsPanel = retryLazy(() => import("../components/DomainsPanel.jsx")); // TASKS.csv #852
const LevellingPanel = retryLazy(() => import("../components/LevellingPanel.jsx")); // TASKS.csv #1001
const PublicGeochemModal = retryLazy(() => import("../components/PublicGeochemModal.jsx")); // TASKS.csv #846
import QAQCPanel from "../components/QAQCPanel.jsx";
// TASKS.csv #224 — see ViewerModule.jsx's own comment on this same lazy import (sql.js's 658KB wasm
// was pulled in on every app launch via this static import chain, regardless of whether SQL workspace
// was ever opened).
const SQLWorkspaceModal = retryLazy(() => import("../components/SQLWorkspaceModal.jsx"));
import SidebarResizeHandle from "../components/SidebarResizeHandle.jsx";
import { useSidebarWidth } from "../lib/useSidebarWidth.js";
import DropDiagram from "../components/DropDiagram.jsx"; // TASKS.csv #3939
import MoreFold from "../components/MoreFold.jsx"; // TASKS.csv #3939
import SideCard, { CardHead } from "../components/GeochemSideCard.jsx"; // TASKS.csv #5779
import AdvancedFold from "../components/AdvancedFold.jsx";
import { symbolPresent } from "../lib/calcUndo.js"; // TASKS.csv #3110

const ALL_DIAGRAMS = { ...DIAGRAMS, ...SPIDER_DIAGRAMS };
// TASKS.csv #3219 — a calculated element's range in significant figures ('range 0.00-0.00' hid a ratio of 0.125)
const sigFig = (v) => (!Number.isFinite(v) ? "—" : v === 0 ? "0" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));
const SPIDER_MIN = 4; // TASKS.csv #2030 — the fewest elements a normalized pattern can show a slope or an anomaly with
// TASKS.csv #1678 — the X-Y scatter: its axes are chosen on the tab, so it is built there (lib/geochemXY.js); this stands in until they are
const XY_ENTRY = { id: "xy", label: "X–Y scatter (choose the axes)", requires: [], xLabel: "", yLabel: "", xRange: [0, 1], yRange: [0, 1], project: () => null };
// TASKS.csv #3051 — the ternary of three chosen corners, before its corners are set
const TERNARY_ENTRY = { id: "ternary", label: TERNARY_LABEL, caption: TERNARY_CAPTION, requires: [], ternary: true, noFields: true, corners: ["", "", ""], project: () => null };
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { labAssays, isPxrfRow, sampleTypeClass, classifyQAQCRow, sourceLeftOut } from "../lib/qaqc.js"; // TASKS.csv #1673; sampleTypeClass: #1661; classifyQAQCRow: #2027
import { floorInputs } from "../lib/floorShare.js"; // TASKS.csv #3748
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { exportSvgMarkup } from "../lib/svgExport.js"; // TASKS.csv #1089 — font, size, no UI chrome
import { geochemFurniture } from "../lib/figureFurniture.js"; // TASKS.csv #1017
import { stampLines, withStamp } from "../lib/provenance.js"; // TASKS.csv #1212
import { version as APP_VERSION } from "../../package.json"; // TASKS.csv #1212
import { useTabNotices } from "../lib/useTabNotices.js"; // TASKS.csv #1203
import { useNewestInView } from "../lib/newestInView.js"; // TASKS.csv #5873
import SampleGridPanel from "../components/SampleGridPanel.jsx"; // TASKS.csv #1622
import { methodColumnFor, methodsIn, partialDigestionFor, partialMajorsFor, digestionUnknownFor, DIGESTION_ANSWERS } from "../lib/digestion.js"; // TASKS.csv #1518; the question and the majors: #4200
import { colourFields, fieldColouring, AXIS_SCALES } from "../lib/geochemXYColour.js"; // TASKS.csv #3585
import { axisOf, xyDiagram, xyStats, elementsWithoutValues, ternaryDiagram, TERNARY_LABEL, TERNARY_CAPTION } from "../lib/geochemXY.js"; // ternary: #3051 // TASKS.csv #1678; xyStats: #2353; elementsWithoutValues: #2719
import { numericSourceChoices, sourceLabel } from "../lib/numericSources.js"; // TASKS.csv #1678
import { keptMemo } from "../lib/keptMemo.js"; // TASKS.csv #3120 — the derived samples kept across tab visits
import { surfaceDiagramRows, rockCodeFields, surfaceCodeMap } from "../lib/surfaceDiagramRows.js"; // TASKS.csv #4203 — the diagrams can read the surface samples
import { requestProjectCrs } from "../lib/projectCrsRequest.js"; // TASKS.csv #1445
import { isMineSource, mineSourceOf, mineSourceToProject, mineSourceSentence } from "../lib/mineGrid.js"; // TASKS.csv #2684 — 'Local mine grid' as the samples' Source CRS
import { flagColumns, flagQualifier, censoredSamples } from "../lib/assayFlags.js"; // TASKS.csv #2018
import { groupShapefileParts, parseVectorFile } from "../lib/viewer/importHelpers.js"; // TASKS.csv #2016
import NumberInput from "../components/NumberInput.jsx"; // TASKS.csv #3926
import { localDate } from "../lib/localDate.js"; // TASKS.csv #5871
import { askConfirm, askChoice } from "../lib/confirmDialog.js"; // TASKS.csv #3957; askChoice: #4200
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
const VECTOR_FILE = /\.(shp|zip|gpkg|kml|kmz)$/i; // #2016 — sample points from GIS files
const OWN_CRS = "(own CRS)"; // #2016 — sourceEpsgFrom when the CRS came from a .prj / GeoPackage SRS, not a column
const SHP_GROUP = (list) => groupShapefileParts(list).files; // a .shp with its .dbf / .prj / .cpg as one file (#2121's rule)

const KEY_MAX = 16; // TASKS.csv #1519 — the on-screen colour key's entries

// TASKS.csv #1670 — the sample-number column of a surface table (the import and the join of a second file)
const SURFACE_ID_ALIASES = ["sample_id", "sampleid", "samp_num", "sample_num", "sample_number", "samp_id", "sample", "sample_no"];

// TASKS.csv #2035 — the side panel's counts with the QC samples and the calculated elements apart (each part its own sentence for the
// dictionaries, so no English is glued to numbers)
function headerCounts({ n, qc, e, calc }) {
  const a = qc ? tr("{n} intervals · QC {q}", { n: n.toLocaleString(), q: qc.toLocaleString() }) : tr("{n} intervals", { n: n.toLocaleString() });
  const b = calc ? tr("{e} elements + {c} calculated", { e, c: calc }) : e === 1 ? tr("1 element") : tr("{e} elements", { e });
  return `${a} · ${b}`;
}

// TASKS.csv #5214 — the pattern for an import error (lib/notices.js describeError): what happened, how to go on, the file and the raw message behind More
const tableProblem = (file, kind, e) => describeError({ what: kind === "read" ? tr("Couldn't read {name}.", { name: file.name }) : tr("{name} has no rows.", { name: file.name }), next: tr("Check the file and try again."), details: { file: file.name, message: kind === "read" ? (e?.message || String(e)) : null } });
// TASKS.csv #5286 — any other failure of a step: what could not be done, then "Try again." and the raw message behind More
const failure = (what, e) => describeError({ what, next: tr("Try again."), details: { message: e?.message || String(e) } });
// the import's line for sample-type labels the QC rules don't know: their rows are counted as samples
const unknownTypesNote = (values) => { const u = unknownSampleTypes(values); return u.length ? tr("Sample types not known, counted as samples: {list}.", { list: u.map(([label, n]) => `${label} ${n.toLocaleString()}`).join(", ") }) : null; };

const notAssayedNote = (n) => (n ? tr("{n} negative value(s) treated as not assayed.", { n }) : null); // both assay imports (TASKS.csv #5851)

export default function GeochemModule() {
  const store = useStore();
  const setTaskProgress = useSetTaskProgress(); // #2164
  const keptScope = scopeOf(store.getProjectToken()); // TASKS.csv #1284 — survives a tab switch
  const { assays, setAssays, setAssaysWithInverse /* #3110 */, assayElements, setAssayElements, surfaceSamples, setSurfaceSamples, surfaceElements, setSurfaceElements, geochemThresholds, setGeochemThresholds, surfaceQc, setSurfaceQc, mapLayers, replaceLayer, layers, collars, survey, boundaries, alterationBoxes, setAlterationBoxes, project, projectIsEmpty, setEpsg, viewerUiState } = store; // viewerUiState: #1091 (the 3D legend's colour edits)
  const [altBoxOpen, setAltBoxOpen] = useState(false); // TASKS.csv #503
  const [volcModal, setVolcModal] = useState(null); // TASKS.csv #2352 — { methodKey, codes } while asking which logged codes are volcanic
  const assayHoleIds = useMemo(() => new Set(assays.map((a) => a.hole_id)), [assays]);

  const [diagramKept, setDiagramId] = useKeptState(keptScope, "geochem.diagramId", "boxplot");
  // TASKS.csv #3541 (Fireweed rehearsal) — before any assay is loaded the tab showed the VMS Alteration Box Plot, a diagram for one kind of deposit; the neutral X-Y scatter stands in
  // until there is data (the kept choice is untouched, so the opening check below still picks the box plot for a project that suits it)
  // TASKS.csv #4203 (design: docs/ideas/geochem-diagram-source-switch.md) — what the diagrams read: the drill assays, or the surface samples (rock chips, soils) as a READ-ONLY view of new rows
  // (lib/surfaceDiagramRows.js): no setter, import, QAQC or recalculation ever receives them (test/diagramSource4203 scans for it). Assays when both exist; the surface samples when only they do.
  // The classification layers (Classify) always use the drill assays.
  const [diagSourceKept, setDiagSource] = useKeptState(keptScope, "geochem.diagramSource", "assays");
  const diagSurface = surfaceElements.length > 0 && surfaceSamples.length > 0 && (!assayElements.length || diagSourceKept === "surface");
  const dEls = diagSurface ? surfaceElements : assayElements;
  const surfaceRows = useMemo(() => (diagSurface ? keptMemo([surfaceSamples], "diagRows", () => surfaceDiagramRows(surfaceSamples)) : null), [diagSurface, surfaceSamples]);
  const dAssays = diagSurface ? surfaceRows : assays;
  const diagQc = (a) => (a._surface ? "regular" : classifyQAQCRow(a)); // QC inserts of a surface file are kept apart at the import (qcRecords), not among the samples
  const [rockFieldKept, setRockField] = useKeptState(keptScope, "geochem.diagramRockField", "");
  const rockFields = useMemo(() => (diagSurface ? rockCodeFields(surfaceSamples) : []), [diagSurface, surfaceSamples]);
  const rockField = rockFields.includes(rockFieldKept) ? rockFieldKept : rockFields[0] || "";
  const diagramId = !dEls.length && diagramKept === "boxplot" ? "xy" : diagramKept;
  // TASKS.csv #2205 (review #2174) — a one-element gold project opened on the Alteration Box Plot (a VMS diagram that plotted 0 of 10,757). On
  // the first look at a project whose assays lack the diagram's elements entirely, the tab opens on the X-Y scatter instead.
  const assaySymSet = useMemo(() => new Set(assayElements.map((e) => e.symbol)), [assayElements]);
  const diagSymSet = useMemo(() => new Set(dEls.map((e) => e.symbol)), [dEls]); // TASKS.csv #4203 — the diagrams' elements; assaySymSet stays the classifiers'
  const methodMissing = (key) => (GEOCHEM_METHODS[key]?.requires || []).filter((sym) => !assaySymSet.has(sym));
  // TASKS.csv #4184 (first step; the source switch itself is #4203) — a classifier greyed for elements the DRILL assays lack, while the surface samples hold them all (rock chips with Zr, Nb, Y):
  // say so, since the diagrams and classifiers read drill assays only
  const surfaceSymSet = useMemo(() => new Set(surfaceElements.map((e) => e.symbol)), [surfaceElements]);
  const needsReason = (key) => { const m = methodMissing(key); return tr("Needs {list} in the assays", { list: m.join(", ") }) + (m.length && m.every((x) => surfaceSymSet.has(x)) ? " " + tr("Surface samples have them, but classifiers read drill assays only.") : ""); };
  const openingChecked = useRef(false);
  useEffect(() => {
    if (openingChecked.current || !dEls.length) return;
    openingChecked.current = true;
    const req = ALL_DIAGRAMS[diagramId]?.requires || [];
    if (req.length && req.some((sym) => !diagSymSet.has(sym))) { setDiagramId("xy"); return; }
    // TASKS.csv #2911 (WA iron review) — 147,659 iron-ore samples opened on the VMS Alteration Box Plot: on the default diagram, a project whose
    // log holds no volcanic code, or whose lead commodity is mined in bulk (Fe, Mn, Al), opens on the X-Y scatter (the lead against its partner)
    // TASKS.csv #4183 — and a project with NO lithology logged at all: the box plot reads a volcanic suite, and nothing here says the samples are one (99 % of a porphyry core sat at CCPI above 90 on the box plot, which showed the aqua-regia digestion, not the rock)
    if (diagramId === "boxplot" && (diagSurface || !(layers?.litho || []).length || noVolcanicCodes((layers?.litho || []).map((r) => r.value)) || BULK_COMMODITIES.has(leadFor(dAssays, dEls)))) setDiagramId("xy");
  }, [dEls]); // once per mount, on the project as loaded
  const [xyX, setXyX] = useKeptState(keptScope, "geochem.xyX", ""); // #1678 — "el:Cu" or a numeric source key
  const [ternKeys, setTernKeys] = useKeptState(keptScope, "geochem.ternKeys", ["", "", ""]); // #3051 — the ternary's corners (top, bottom left, bottom right)
  const [ternK, setTernK] = useKeptState(keptScope, "geochem.ternK", ["1", "1", "1"]); // #3051 — each corner's factor
  const [xyY, setXyY] = useKeptState(keptScope, "geochem.xyY", "");
  const [xyOne, setXyOne] = useKeptState(keptScope, "geochem.xyOne", false); // #2353 — a 1:1 line
  const [xyScaleX, setXyScaleX] = useKeptState(keptScope, "geochem.xyScaleX", "auto"); // TASKS.csv #3585 — auto | log | linear per axis
  const [xyScaleY, setXyScaleY] = useKeptState(keptScope, "geochem.xyScaleY", "auto");
  const [colorField, setColorField] = useKeptState(keptScope, "geochem.colorField", ""); // #3585 — colour by a field of the Y layer
  const [xyFit, setXyFit] = useKeptState(keptScope, "geochem.xyFit", false); // TASKS.csv #3577 — a least-squares line of Y on X, with its equation
  const [xyMin, setXyMin] = useKeptState(keptScope, "geochem.xyMin", ""); // #2353 — the statistics over X >= this
  const [colorModeKept, setColorMode] = useKeptState(keptScope, "geochem.colorMode", null); // null (not chosen) | hole | element | lithology (#619) | uniform
  const xyRock = diagramId === "xy" && (diagSurface ? !!rockField : (layers?.litho || []).length > 0); // #5706: the X-Y scatter opens coloured by logged rock, when there is a log
  const colorModeNow = colorModeKept ?? (xyRock ? "lithology" : "hole");
  const colorMode = diagSurface && colorModeNow === "hole" ? "uniform" : colorModeNow; // #4203 — a sample is not a hole
  const mainRef = useRef(null), plotRef = useRef(null), plotBox = useFillSize(mainRef, plotRef); // #5706: the X-Y scatter is drawn at the size the pane has
  // TASKS.csv #619 — plot only samples from chosen logged lithologies (null = every sample)
  const [lithFilter, setLithFilter] = useKeptState(keptScope, "geochem.lithFilter", null); // null | Set of codes (NOT_LOGGED = samples with no log)
  // TASKS.csv #1673 (review #1645, Copley) — the diagrams and the lithology filter plotted lab assays and pXRF readings together without
  // a word (2,095 points, 556 of them screening readings): the plots take one source, lab by default, pXRF or both on request
  const [plotSource, setPlotSource] = useKeptState(keptScope, "geochem.plotSource", "lab");
  const hasPxrf = useMemo(() => assays.some(isPxrfRow), [assays]);
  // TASKS.csv #3120 — keptMemo: the same arrays on a return to the tab (each useMemo below then hits too); a tab switch unmounts the module
  const assaysKept = useMemo(() => keptMemo([assays], "kept", () => (assays.some((a) => a.excluded === "total") ? assays.filter((a) => a.excluded !== "total") : assays)), [assays]); // #2506 — excluded in QAQC > Totals
  const sourceAll = useMemo(() => keptMemo([assaysKept, surfaceRows], `src|${plotSource}|${hasPxrf}|${diagSurface}`, () => (diagSurface ? surfaceRows : !hasPxrf || plotSource === "both" ? assaysKept : assaysKept.filter((a) => (plotSource === "pxrf" ? isPxrfRow(a) : !isPxrfRow(a))))), [assaysKept, surfaceRows, diagSurface, hasPxrf, plotSource]); // surfaceRows: #4203
  // TASKS.csv #2027 (review #2013, Woodjam) — QC inserts (standards, blanks, duplicates) are not rocks: 109 CRM pulps and 56 blanks sat
  // among the drill samples on every diagram ('1964 of 1964 samples plotted'). Left out by default, as Grade stats / Best intercepts /
  // Compositing do (#219), with a tick to plot them.
  const [plotQc, setPlotQc] = useKeptState(keptScope, "geochem.plotQc", false);
  // TASKS.csv #2035 (review #2013, Woodjam) — the header counted 214 zero-length QC inserts as intervals and a calculated CuEq as an element:
  // '1,750 intervals · QC 214 · 49 elements + 1 calculated' (#5779)
  // TASKS.csv #3923 — a calculated element (an index, a TREO, an AuEq) keeps its formula and says when the assays changed since: one click recalculates it
  const staleCalcs = useMemo(() => staleCalculated(assays, assayElements), [assays, assayElements]);
  const recalcStale = () => {
    try {
      let rows = assays; const done = new Map();
      for (const e of staleCalcs) { const r = recalculateElement(rows, assayElements.map((x) => done.get(x.symbol) || x), e); rows = r.assays; done.set(e.symbol, r.element); }
      setAssays(rows); setAssayElements((prev) => prev.map((x) => done.get(x.symbol) || x));
      setNotices((p) => [...p, notice("Recalculated {list} on the assays as they are now.", { list: staleCalcs.map((e) => e.symbol).join(", ") })]);
    } catch (err) { setNotices((p) => [...p, failure(tr("Couldn't recalculate {list}.", { list: staleCalcs.map((e) => e.symbol).join(", ") }), err)]); }
  };
  const headCounts = useMemo(() => { const qc = keptMemo([assays], "qcCount", () => { let k = 0; for (const a of assays) if (classifyQAQCRow(a) !== "regular") k++; return k; }); const calc = assayElements.filter((e) => e.calculated).length; return { n: assays.length - qc, qc, e: assayElements.length - calc, calc }; }, [assays, assayElements]);
  const sourceOut = useMemo(() => sourceLeftOut(assays, sourceAll, plotSource, diagSurface), [assays, sourceAll, plotSource, diagSurface]); // #5109
  const qcInSource = useMemo(() => keptMemo([sourceAll], "qcIn", () => sourceAll.filter((a) => diagQc(a) !== "regular").length), [sourceAll]);
  const sourceRows = useMemo(() => keptMemo([sourceAll], `rows|${plotQc}|${qcInSource}`, () => (plotQc || !qcInSource ? sourceAll : sourceAll.filter((a) => diagQc(a) === "regular"))), [sourceAll, plotQc, qcInSource]);
  const [lithMenuOpen, setLithMenuOpen] = useState(false);
  useDismiss(lithMenuOpen, (n) => !!n?.closest?.("[data-lith-menu]"), () => setLithMenuOpen(false)); // TASKS.csv #3969 — also when a dialog opens
  const [colorElement, setColorElement] = useKeptState(keptScope, "geochem.colorElement", null);
  // TASKS.csv #1091 — the element to colour by: the one chosen, else Au, else the first. colorElement is set only when an
  // assay file is imported here, so an opened project or a sample showed "by element" with every point the uniform blue
  // while the drop-down displayed its first option.
  const colorEl = colorElement && dEls.some((e) => e.symbol === colorElement) ? colorElement : (dEls.find((e) => e.symbol === "Au") || dEls[0])?.symbol || null;
  const [assayModal, setAssayModal] = useState(null);
  const [certReview, setCertReview] = useState(null); // TASKS.csv #601
  const certAsRead = useRef(null); // #5436 — the review as it opened: asked about before another project only once it was changed
  const [surfaceModal, setSurfaceModal] = useState(null);
  useProjectDraft(certReview && certReview !== certAsRead.current ? tr("Lab certificates") : null, () => { setCertReview(null); setAltBoxOpen(false); setVolcModal(null); setAssayModal(null); setSurfaceModal(null); }); // #5436
  const [isoconOpen, setIsoconOpen] = useState(false);
  // TASKS.csv #401 — calculated element (vectoring index) panel
  const [calc, setCalc] = useState(null); // null | { name, expr, msg }
  const [filesOpen, setFilesOpen] = useState(false); // #5779 — the Assays card's "⋯": the imported files and elements
  const mediaCounts = useMemo(() => { const c = new Map(); for (const s of surfaceSamples) if (s.medium) c.set(s.medium, (c.get(s.medium) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); }, [surfaceSamples]);
  const [corrOpen, setCorrOpen] = useState(false);
  const [mcdOpen, setMcdOpen] = useState(false); // TASKS.csv #1999
  const [bestIntOpen, setBestIntOpen] = useState(false);
  const [compositingOpen, setCompositingOpen] = useState(false);
  const [gradeStatsOpen, setGradeStatsOpen] = useState(false);
  const [thresholdsOpen, setThresholdsOpen] = useState(false); // TASKS.csv #841
  const [planMapOpen, setPlanMapOpen] = useState(false); // TASKS.csv #1792 / #1864
  const [surfaceQcOpen, setSurfaceQcOpen] = useState(false); // TASKS.csv #842
  const [catchmentsOpen, setCatchmentsOpen] = useState(false); // TASKS.csv #845
  const [plannerOpen, setPlannerOpen] = useState(false); // TASKS.csv #844
  const [plannerTab, setPlannerTab] = useState(null); // TASKS.csv #4042 — "streams" when opened from the terrain (Maps > Terrain, its row's menu, Catchments)
  useModuleAction(["mcp-anomaly-score"], (_a, p) => { setMcdOpen(true); requestModuleAction("mcp-mcd-run", p); }); // TASKS.csv #4093 (batch 5): anomaly_score opens the Multivariate anomaly score dialog and runs it (components/useMcpAnomaly.js)
  useModuleAction(["plan-stream-sites"], () => { setPlannerOpen(false); setPlannerTab("streams"); setTimeout(() => setPlannerOpen(true), 0); });
  const [publicOpen, setPublicOpen] = useState(false); // TASKS.csv #846
  const [domainsOpen, setDomainsOpen] = useState(false); // TASKS.csv #852
  const [levellingOpen, setLevellingOpen] = useState(false); // TASKS.csv #1001
  useModuleAction(["mcp-level-surveys"], (_a, p) => { setLevellingOpen(true); requestModuleAction("mcp-levelling-run", p); }); // TASKS.csv #4093 (batch 5): level_surveys opens the Level surveys dialog and runs it (components/useMcpLevelling.js)
  const [qaqcOpen, setQaqcOpen] = useState(false);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [notices, setNotices] = useTabNotices(useStore().activeTabId); // #1203
  const noticeBox = useNewestInView(notices); // #5873
  const [dragOver, setDragOver] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const fileRef = useRef(null);
  const pxrfRef = useRef(null);
  const surfaceFileRef = useRef(null);
  const certRef = useRef(null); // TASKS.csv #601
  // TASKS.csv #565 — File > Import CSV / Import Assays / Import pXRF
  useModuleAction(["import-assays", "import-pxrf"], (a) => (a === "import-pxrf" ? pxrfRef : fileRef).current?.click());
  // TASKS.csv #1350 — an assay file dropped on the 3D View (alone or in a drill folder) opens here, as if picked with Import
  // TASKS.csv #1652 (review #1645, Copley) — every assay-like file of a 3D View drop, one after another (only the first was opened: the pXRF
  // file got '1 more assay file(s) to import from the Geochem tab' and had to be found and dropped again), each routed by its name as
  // this tab's own drop does (pxrf / xrf -> the pXRF import)
  const returnToRef = useRef(null); // TASKS.csv #3046 (1) — the tab a surface-sample drop came from (Surface Geology): back there after its dialog
  useModuleAction(["import-assay-file"], (_a, p) => { const fs = p?.files || (p?.file ? [p.file] : []); returnToRef.current = p?.returnTo || null; dropUnitsRef.current = p?.depthUnits || null; enqueueAssayFiles(fs); });
  useModuleAction(["import-surface-file"], (_a, p) => { if (p?.file) handleSurfaceFile(p.file); }); // TASKS.csv #4261 — the mapping dialog's "Add to surface samples"
  const goBackAfterSurface = () => { const back = returnToRef.current; if (!back) return false; returnToRef.current = null; store.goToModule?.(back); return true; };
  // TASKS.csv #917 — assays straight from a database: this tab's Database button, or a table the 3D View's database
  // Browser panel recognized as assays and handed over
  const [dbOpen, setDbOpen] = useState(false);
  // TASKS.csv #975 — a surface-sample table (coordinates, no from / to) from a database opens in the surface import
  useModuleAction(["import-assay-rows"], (_a, p) => {
    if (!p?.rows?.length) return;
    const file = { name: p.sourceName, dbSource: p.dbSource || null }; // dbSource: TASKS.csv #1963
    if (isSurfaceSampleTable(p.headers, p.rows)) {
      const pv = detectLongAssay(p.headers) ? pivotLongAssays(p.rows, p.headers, (sym) => inferUnit(sym, sym), (a) => isElementColumn(a)) : null;
      if (pv?.rows.length) setNotices((q) => [...q, `${p.sourceName}: ${longAssayNote(pv.report)}`]);
      openSurfaceRows(file, pv?.rows.length ? pv.headers : p.headers, pv?.rows.length ? pv.rows : p.rows);
      return;
    }
    openTable(file, p.headers, p.rows, false);
  });
  // TASKS.csv #1963 — "Reload from database" on the 3D View: an assay table pulled again, committed with the saved choices
  useModuleAction(["reload-assay-rows"], (_a, p) => {
    if (!p?.rows?.length || !p.saved) return;
    const file = { name: p.saved.fileName || "db table", dbSource: p.dbSource || null };
    commitAssayImport({ ...p.saved, file, fileName: file.name, headers: p.headers || p.saved.headers, sampleRows: p.rows.slice(0, 5), allRows: p.rows, busy: false });
  });
  const svgRef = useRef(null);

  const elementUnits = useMemo(() => Object.fromEntries(dEls.map((e) => [e.symbol, e.unit])), [dEls]); // the diagrams' source (#4203)
  const assayUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]); // the drill assays': the classifiers, the certificate check, the import dialog
  // TASKS.csv #2957 — the units the project already stores an element in (surface samples first, then drill assays): a new file's oxide column takes that basis
  const projectUnits = useMemo(() => ({ ...Object.fromEntries(assayElements.filter((e) => !e.calculated).map((e) => [e.symbol, e.unit])), ...Object.fromEntries(surfaceElements.filter((e) => !e.calculated).map((e) => [e.symbol, e.unit])) }), [assayElements, surfaceElements]);
  // TASKS.csv #1678 — the X-Y scatter's axes: elements, then the numeric downhole logs and custom-layer fields (read at each sample's depth)
  const xyChoices = useMemo(() => (diagSurface ? [] : numericSourceChoices({ layers: store.layers, customLayers: store.customLayers, logValidRange: store.project?.logValidRange /* #3116 */, builtinFields: { labelOf: (k) => tr(LAYER_META[k]?.label || k) } /* #2915 */ })), [diagSurface, store.layers, store.customLayers, store.project?.logValidRange]); // #4203: a sample has no depth
  // TASKS.csv #2719 — with pXRF and lab results, an element measured by only one of them offered an empty axis in the other source:
  // the X / Y lists mark (and grey out) the elements with no value in the samples shown
  const xyEmptyElements = useMemo(() => (diagramId === "xy" && hasPxrf && !diagSurface ? elementsWithoutValues(sourceRows, dEls.map((e) => e.symbol)) : new Set()), [diagramId, hasPxrf, diagSurface, sourceRows, dEls]);
  // TASKS.csv #2193 (review #2174) — with one element Y defaulted to '' and the select showed its first option (Au) over an empty plot: the
  // second element, else the first downhole log (Au vs RQD / recovery), else the one element again; never a blank shown as a choice
  // TASKS.csv #2512 (review #2486) — the X-Y scatter opened on the file's first two columns (As on a lithium project): X is the project's lead
  // commodity (from the assay values, #2351), Y the next element correlationDefaults would tick
  const xyLead = useMemo(() => leadFor(dAssays, dEls), [dAssays, dEls]);
  // TASKS.csv #2741 — Y is the element that follows X most closely in the samples shown (|r| of the logs), not the fixed suite's next;
  // calculated elements are left out (a CuEq follows its Cu by construction)
  const xyPair = useMemo(() => keptMemo([sourceRows, dEls], `pair|${xyLead}`, () => { // #3120
    const two = correlationDefaults(dEls.map((e) => e.symbol), 2, { lead: xyLead });
    if (!two[0]) return two;
    const partner = bestPartner(sourceRows, two[0], dEls.filter((e) => !e.calculated).map((e) => e.symbol));
    return [two[0], partner || two[1]].filter(Boolean);
  }), [dEls, xyLead, sourceRows]);
  const xyKeyX = xyX || (xyPair[0] ? `el:${xyPair[0]}` : ""), xyKeyY = xyY || (xyPair[1] ? `el:${xyPair[1]}` : xyChoices[0]?.key || (xyPair[0] ? `el:${xyPair[0]}` : ""));
  const xyAxes = useMemo(() => {
    if (diagramId !== "xy") return null;
    const choice = (key) => { if (!key) return null; if (key.startsWith("el:")) { const e = dEls.find((x) => x.symbol === key.slice(3)); return e ? { kind: "element", symbol: e.symbol, unit: displayUnitOf(store.project, e.symbol, e.unit) /* #3236 / #3290 — the project's display unit */ } : null; } return xyChoices.find((c) => c.key === key) || null; };
    const ctx = { layers: store.layers, customLayers: store.customLayers };
    return [axisOf(choice(xyKeyX), ctx), axisOf(choice(xyKeyY), ctx)];
  }, [diagramId, xyKeyX, xyKeyY, xyChoices, dEls, store.layers, store.customLayers, store.project?.displayUnits]);
  // TASKS.csv #3051 — the ternary's corners: the user's, else the lead, its closest partner and the next element of the suite
  const ternDefault = useMemo(() => { const three = correlationDefaults(dEls.filter((e) => !e.calculated).map((e) => e.symbol), 3, { lead: xyLead }); return [...new Set([...xyPair, ...three])].slice(0, 3).map((s) => `el:${s}`); }, [dEls, xyLead, xyPair]);
  const ternKeysNow = [0, 1, 2].map((i) => ternKeys?.[i] || ternDefault[i] || "");
  const ternDiag = useMemo(() => {
    if (diagramId !== "ternary") return null;
    const choice = (key) => { if (!key) return null; if (key.startsWith("el:")) { const e = dEls.find((x) => x.symbol === key.slice(3)); return e ? { kind: "element", symbol: e.symbol, unit: e.unit } : null; } return xyChoices.find((c) => c.key === key) || null; };
    const ctx = { layers: store.layers, customLayers: store.customLayers };
    return ternaryDiagram(ternKeysNow.map((k) => axisOf(choice(k), ctx)), ternK);
  }, [diagramId, ternKeysNow.join("|"), (ternK || []).join("|"), xyChoices, dEls, store.layers, store.customLayers]); // keys by value
  // TASKS.csv #2359 (review #2325) — an X-Y scatter that plots nothing ('0 of 569 samples plotted' for V on pXRF readings that never report it)
  // says which axis has no value in the samples shown, or that no sample has both
  const xyEmptyReason = (axes, rows, units) => {
    const none = axes.filter((ax) => !rows.some((r) => Number.isFinite(ax.value(r, units))));
    return none.length ? tr("No sample in this set has a value for {axes}.", { axes: none.map((ax) => ax.label).join(", ") }) : tr("No sample in this set has both {x} and {y}.", { x: axes[0].label, y: axes[1].label });
  };
  // TASKS.csv #2030 (review #2013) — a spider of two elements (La, Ce from a four-acid digestion) drew 247 two-point 'patterns' and counted
  // 1964 'plottable' samples: below SPIDER_MIN of its elements in the samples shown, the diagram says so instead of drawing
  const spiderPresent = useMemo(() => { const d = ALL_DIAGRAMS[diagramId]; return d?.spider ? d.order.filter((sym) => sourceRows.some((r) => Number.isFinite(r.values?.[sym]))) : null; }, [diagramId, sourceRows]);
  const xyDiag = useMemo(() => (xyAxes ? keptMemo([sourceRows, dEls, store.layers, store.customLayers, store.project?.displayUnits], `fit|${xyKeyX}|${xyKeyY}|${!!xyOne}|${xyScaleX}|${xyScaleY}`, () => xyDiagram(xyAxes[0], xyAxes[1], sourceRows, elementUnits, { oneToOne: !!xyOne, scaleX: xyScaleX, scaleY: xyScaleY /* #3585 */ })) : null), [xyAxes, sourceRows, elementUnits, xyOne, xyScaleX, xyScaleY]); // kept: #3120
  // TASKS.csv #1091 (review #1016, software artist) — holes from the colour-blind-safe categorical palette, in name order
  // (golden-angle HSL at one lightness put neighbouring hues at the same lightness, not dichromat-safe)
  const holeColors = useMemo(() => keptMemo([assays], "holeColors", () => { // kept: #3120 (6,390 ids sorted with a numeric collation: 0.13 s a visit)
    const holes = Array.from(new Set(assays.map((a) => a.hole_id))).sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
    const map = {};
    holes.forEach((h, i) => { map[h] = i < CATEGORICAL_SAFE_COLORS.length ? CATEGORICAL_SAFE_COLORS[i] : hashColor(String(h)); });
    return map;
  }), [assays]);

  // TASKS.csv #619 — each sample's logged lithology (largest overlap with the 3D View's lithology log)
  const sampleLith = useMemo(() => keptMemo([dAssays, layers?.litho, rockField], "lith", () => (diagSurface ? surfaceCodeMap(surfaceRows, rockField) : lithologyBySample(assays, layers?.litho))), [dAssays, layers?.litho, diagSurface, surfaceRows, rockField, assays]); // kept: #3120; the samples' own code column: #4203
  const lithCounts = useMemo(() => keptMemo([sampleLith], "counts", () => lithologyCounts(sampleLith)), [sampleLith]);
  const hasLithLog = diagSurface ? !!rockField : (layers?.litho || []).length > 0; // #4203: the samples' code column
  const rockKey = diagramId === "xy" && colorMode === "lithology" && hasLithLog; // #5706: the rock key beside the X-Y scatter, which also filters
  // TASKS.csv #1091 — a code is the colour it is everywhere else (3D view, strip log, section, Layout legend): the
  // lithology palette plus the user's legend edits. It was hsl by rank in this plot's counts, so it differed from the
  // 3D view and moved whenever the lithology filter changed the ranks.
  const lithOverride = viewerUiState?.legendOverride?.litho;
  const lithColors = useMemo(() => Object.fromEntries(lithCounts.map(([k]) => [k, k === NOT_LOGGED ? "#b8bec7" : lithOverride?.[k]?.color || colorForLithology(k)])), [lithCounts, lithOverride]);
  // TASKS.csv #2942 — the majors recalculated to 100 % volatile-free (an option, with at least MIN_MAJORS of them); samples missing one are left out
  const anhMajors = useMemo(() => majorOxides(dEls), [dEls]);
  const [anhydrous, setAnhydrous] = useKeptState(keptScope, "geochem.anhydrous", false);
  const anhydrousOn = !!anhydrous && anhMajors.length >= MIN_MAJORS;
  const plotted = useMemo(() => keptMemo([sourceRows, sampleLith], `plot|${lithFilter ? [...lithFilter].sort().join("\u0001") : "*"}|${anhydrousOn ? anhMajors.map((m) => m.symbol).join(",") : ""}`, () => { const rows = lithFilter ? sourceRows.filter((a) => lithFilter.has(sampleLith.get(a) ?? NOT_LOGGED)) : sourceRows; return anhydrousOn ? anhydrousRows(rows, anhMajors) : rows; }), [sourceRows, lithFilter, sampleLith, anhydrousOn, anhMajors]); // sourceRows: #1673; kept: #3120; anhydrous: #2942
  // TASKS.csv #2353 — n, Spearman, the median Y / X and the length-weighted ratio, over X >= the typed value
  // TASKS.csv #2909 (WA iron review) — the statistics line of the samples the plot draws: it read every sample ('n 147,659 · Spearman -0.96') under a
  // lithology filter showing 26,253 (three ore strands), the question the filter is for
  const xyMinX = xyMin !== "" && Number.isFinite(Number(xyMin)) ? Number(xyMin) : null;
  const xyStat = useMemo(() => (xyAxes && xyAxes[0] && xyAxes[1] ? keptMemo([plotted, dEls, store.layers, store.customLayers, store.project?.displayUnits], `stat|${xyKeyX}|${xyKeyY}|${xyMin}|${!!xyDiag?.logX}|${!!xyDiag?.logY}`, () => xyStats(xyAxes[0], xyAxes[1], plotted, elementUnits, { xMin: xyMinX, logX: xyDiag?.logX, logY: xyDiag?.logY })) : null), [xyAxes, plotted, elementUnits, xyMin, xyDiag]); // kept: #3120
  // TASKS.csv #1519 — the holes plotted, for the on-screen key of 'by hole' (only worked out in that mode: 83,670 samples on Lawyers)
  const plottedHoles = useMemo(() => (colorMode === "hole" ? [...new Set(plotted.map((a) => a.hole_id))] : []), [colorMode, plotted]);
  const describeSample = (sm) => {
    if (sm._surface) return [sm.sample_id, ...(sm.medium ? [sm.medium] : []), ...(rockField && sampleLith.get(sourceRow(sm)) ? [`${rockField}: ${sampleLith.get(sourceRow(sm))}`] : [])]; // #4203
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(2).replace(/\.?0+$/, "") : "?");
    return [
      `${sm.hole_id}  ${num(sm.from)}–${num(sm.to)} m`,
      `Sample ID: ${sm.sample_id || "— (none in the assay file)"}`,
      `Lithology (logged): ${hasLithLog ? sampleLith.get(sourceRow(sm)) ?? "not logged here" : "no lithology log loaded"}`, // sourceRow: #2942
    ];
  };
  // TASKS.csv #619 (#618 click review) — the element colour range was recomputed over ALL assays for EVERY point
  // (6,297 samples: ~40 million value lookups per redraw, enough to freeze the tab); now once per change
  // TASKS.csv #1091 — the grade ramp (viridis, log-spaced when the values span two decades or more: gradeStops, #702);
  // it was a linear blue-red RGB blend over min-max, so a skewed Au or Cu put nearly every sample at the blue end
  // TASKS.csv #1393 — the colour scale in the element's own unit (Pb held in % read '0.4 ... 120000 ppm (log)')
  const colorUnit = (colorEl && elementUnits[colorEl]) || "ppm";
  const colorUnitLabel = colorEl ? gradeUnitLabel(colorEl, colorUnit) : colorUnit; // TASKS.csv #3749 — the key says g/t for Au in ppm; the values stay in colorUnit
  const colorRange = useMemo(() => {
    if (colorMode !== "element" || !colorEl) return null;
    const vals = dAssays.map((a) => valueIn(a, colorEl, colorUnit, elementUnits)).filter((x) => x != null);
    if (!vals.length) return null;
    const pos = vals.filter((v) => v > 0), min = pos.length ? arrMin(pos) : arrMin(vals), max = arrMax(vals);
    const stops = gradeStops(min, max);
    return { min, max, stops, log: min > 0 && max / min >= 100 };
  }, [colorMode, colorEl, colorUnit, dAssays, elementUnits]);
  // TASKS.csv #1519 — one function per colour choice (not per render), so the plot's cached points image is redrawn only when the
  // colours change: a new function every render redrew 83,670 points on any re-render of this tab
  // TASKS.csv #3585 — colour by a field of the Y layer (the density method, the low-recovery flag, a year): the layer behind a Y axis that is not an element
  const yLayerChoice = useMemo(() => (diagramId === "xy" && xyKeyY && !xyKeyY.startsWith("el:") ? xyChoices.find((c) => c.key === xyKeyY) || null : null), [diagramId, xyKeyY, xyChoices]);
  const yFields = useMemo(() => (yLayerChoice ? colourFields(yLayerChoice, { layers: store.layers, customLayers: store.customLayers }) : []), [yLayerChoice, store.layers, store.customLayers]);
  const yFieldName = yFields.some((f) => f.field === colorField) ? colorField : yFields[0]?.field || "";
  const yColouring = useMemo(() => (colorMode === "yfield" && yLayerChoice && yFieldName ? fieldColouring(yLayerChoice, yFieldName, { layers: store.layers, customLayers: store.customLayers }) : null), [colorMode, yLayerChoice, yFieldName, store.layers, store.customLayers]);
  const colorBy = useMemo(() => { const fn = (sample) => {
    if (colorMode === "uniform") return "#4a9be0";
    if (colorMode === "yfield") return yColouring ? yColouring.colourOf(sample) : holeColors[sample.hole_id] || "#55606e"; // #3585 — without a Y layer field (another diagram): by hole
    if (colorMode === "hole") return holeColors[sample.hole_id] || "#55606e";
    if (colorMode === "lithology") return lithColors[sampleLith.get(sourceRow(sample)) ?? NOT_LOGGED] || "#b8bec7"; // sourceRow: #2942
    if (colorMode === "element" && colorEl) {
      const v = valueIn(sample, colorEl, colorUnit, elementUnits);
      if (v == null || !colorRange) return "#eef1f4";
      return colorForVoxelValue({ stops: colorRange.stops, colorMode: "continuous" }, Math.max(colorRange.min, v)); // #1091
    }
    return "#4a9be0";
  };
  // with colour by element, the plot draws low values first and high values on top
  fn.rank = colorMode === "element" && colorEl ? (sample) => valueIn(sample, colorEl, colorUnit, elementUnits) ?? -Infinity : null;
  return fn; }, [colorMode, colorEl, colorUnit, holeColors, lithColors, sampleLith, colorRange, elementUnits, yColouring]);

  // TASKS.csv #3577 — the least-squares line (over the samples the statistics line counts), drawn across the plot's X range as the 1:1 line is
  const xyDiagFit = useMemo(() => {
    const f = xyFit && xyStat?.fit;
    if (!xyDiag || !f) return xyDiag;
    // a straight line is a curve on a log axis: drawn as short segments (equal steps in the axis's own scale), those inside the plot's Y range kept
    const [x0, x1] = xyDiag.xRange, [y0, y1] = xyDiag.yRange, N = 48, segs = [];
    const xAt = (k) => (xyDiag.logX && x0 > 0 ? x0 * (x1 / x0) ** (k / N) : x0 + ((x1 - x0) * k) / N);
    for (let k = 0; k < N; k++) {
      const a = xAt(k), b = xAt(k + 1), ya = f.intercept + f.slope * a, yb = f.intercept + f.slope * b;
      if ([ya, yb].every((y) => y >= y0 && y <= y1)) segs.push({ from: [a, ya], to: [b, yb], label: k === 0 ? tr("fit") : "" });
    }
    return segs.length ? { ...xyDiag, tieLines: [...(xyDiag.tieLines || []), ...segs] } : xyDiag;
  }, [xyDiag, xyFit, xyStat]);
  const diagram = diagramId === "xy" ? xyDiagFit || XY_ENTRY : diagramId === "ternary" ? ternDiag || TERNARY_ENTRY /* #3051 */ : ALL_DIAGRAMS[diagramId]; // xy: #1678
  // TASKS.csv #1392 — a volcanic-protolith diagram on mostly calcareous samples says so (see carbonateShare)
  const carbShare = useMemo(() => carbonateShare(dAssays, elementUnits), [dAssays, elementUnits]);
  // TASKS.csv #2911 — the volcanic diagrams say when no logged code is a volcanic rock (TAS drew alluvium and iron formation across its fields)
  const noVolcanicLogged = useMemo(() => { if (!diagSurface) return noVolcanicCodes((layers?.litho || []).map((r) => r.value)); const codes = [...new Set(sampleLith.values())].filter(Boolean); return codes.length > 0 && noVolcanicCodes(codes); }, [layers?.litho, diagSurface, sampleLith]);
  const volcanicNote = VOLCANIC_DIAGRAMS.includes(diagramId) && noVolcanicLogged ? tr("No logged lithology code here reads as a volcanic rock: this diagram's fields assume one, so they may not apply to these samples.") : "";
  const carbonateNote = VOLCANIC_DIAGRAMS.includes(diagramId) && carbShare != null && carbShare > 1 / 3 ? tr("{pct} % of the samples hold 10 % Ca or more (carbonate rock): this diagram assumes a volcanic protolith, so read it with care here.", { pct: Math.round(carbShare * 100) }) : "";
  // #1519 — how many samples the diagram can place: computed once per diagram / sample set, not on every render (it projected
  // all 83,670 samples again in the caption and the export furniture)
  // TASKS.csv #2018 — the half-detection sentence counts the plotted samples that hold a '<' value for the diagram's elements
  const unitsKey = useMemo(() => JSON.stringify(elementUnits), [elementUnits]); // #3120 — the units as part of a kept result's key
  // TASKS.csv #5931 — counted over the samples the diagram draws: it ran over every sample of the source (Au against Te: 6,740 beside n = 814, for 367)
  const drawnRows = useMemo(() => keptMemo([plotted, diagram], `drawn|${unitsKey}`, () => drawnSamples(plotted, diagram, elementUnits)), [diagram, plotted, elementUnits, unitsKey]); // kept: #3120
  const plottedCount = drawnRows.length; // #3231 — drawn, not only projected
  const rockCounts = useMemo(() => (rockKey ? rockKeyCounts(lithCounts.map(([k]) => k), lithFilter ? drawnSamples(anhydrousOn ? anhydrousRows(sourceRows, anhMajors) : sourceRows, diagram, elementUnits) : drawnRows, (r) => sampleLith.get(sourceRow(r)), lithFilter, NOT_LOGGED) : []), [rockKey, lithCounts, lithFilter, sourceRows, drawnRows, diagram, elementUnits, sampleLith, anhydrousOn, anhMajors]); // #5933
  const censoredSyms = diagram.spider ? diagram.order : diagramId === "xy" ? [xyKeyX, xyKeyY].filter((k) => String(k).startsWith("el:")).map((k) => k.slice(3)) : diagramId === "ternary" ? ternKeysNow.filter((k) => String(k).startsWith("el:")).map((k) => k.slice(3)) /* #3051 */ : diagram.requires;
  const censoredCount = useMemo(() => (diagram.ratio ? 0 : censoredSamples(drawnRows, censoredSyms)), [drawnRows, diagram, censoredSyms.join()]); // ratio: #2501, none plotted; xy (requires []): #2505
  const censoredStat = useMemo(() => (diagramId === "xy" ? censoredSamples(countedSamples(plotted, diagram, elementUnits, xyMinX), censoredSyms) : censoredCount), [plotted, diagram, elementUnits, xyMinX, censoredCount, censoredSyms.join()]); // beside n: the samples n counts (X at least the typed value)
  const belowXY = useMemo(() => { const syms = [xyKeyX, xyKeyY].filter((k) => String(k).startsWith("el:")).map((k) => k.slice(3)); return syms.length && !diagram.ratio ? (r) => syms.some((e) => r?.qualifiers?.[e] === "<" || r?.bdl?.includes?.(e)) : null; }, [xyKeyX, xyKeyY, diagram.ratio]); // #5706
  const headed = (title, control) => (diagramId !== "xy" ? control : <Field label={title}>{control}</Field>); // #5706: a small heading over each choice of the scatter
  const xyWide = (w) => (diagramId === "xy" ? { ...selectStyle, width: w, padding: "5px 6px" } : null);
  const ratioLeftOut = useMemo(() => censoredLeftOut(diagram, plotted, elementUnits), [diagram, plotted, elementUnits]); // #2501
  const availableSymbols = new Set(dEls.map((e) => e.symbol));
  const missingForDiagram = diagram.requires.filter((s) => !availableSymbols.has(s));

  // TASKS.csv #391 — the Harry property sample's assays (the same shipped file the 3D View's "Load sample
  // project" notice points to), through the normal assay import so every check and notice is the usual one.
  const [sampleLoading, setSampleLoading] = useState(false);
  const loadSampleAssays = async () => {
    setSampleLoading(true);
    try {
      const [file] = await loadSampleFiles("harry_property", ["assay_wide.csv"]);
      // TASKS.csv #716 — this sample's README: below-detection results were left blank in the extraction, so an empty
      // element cell here means "below detection", not "not assayed" (the dialog still lets the user choose)
      handleFile(file, false, { blankMode: "bdl", blankNote: tr("This bundled sample's README says below-detection results (\"<0.001\" in the source) were left blank, so \"Below detection\" is selected.") });
    } catch (err) {
      setNotices((p) => [...p, failure(tr("Couldn't load the sample assays."), err)]);
    } finally {
      setSampleLoading(false);
    }
  };
  // TASKS.csv #605 — an .xlsx gives its sheet with the most element columns (an MX "Assay Samples" sheet)
  const elementScore = (headers) => headers.filter((h) => isElementColumn(h)).length;
  // #1652 — a queue of dropped / handed-over files: the next opens when the assay dialog closes (committed or cancelled), or at once
  // when a file opens no dialog (an empty file, a surface-sample table goes to its own import)
  const fileQueueRef = useRef([]);
  const dropUnitsRef = useRef(null); // TASKS.csv #5771 — Metres / Feet as answered for an earlier file of the drop that looked like feet
  const queueBusyRef = useRef(false);
  const assayOpenRef = useRef(false);
  const nextQueuedFile = () => {
    if (queueBusyRef.current || assayOpenRef.current) return;
    const f = fileQueueRef.current.shift();
    if (!f) { dropUnitsRef.current = null; return; } // #5771: with the drop's last file
    queueBusyRef.current = true;
    handleFile(f, /pxrf|xrf/i.test(f.name)).finally(() => { queueBusyRef.current = false; setTimeout(() => { if (!assayOpenRef.current) nextQueuedFile(); }, 0); });
  };
  const enqueueAssayFiles = (files) => { fileQueueRef.current.push(...files); nextQueuedFile(); };
  useEffect(() => { assayOpenRef.current = !!assayModal; if (!assayModal) nextQueuedFile(); }, [assayModal]);
  // TASKS.csv #2016 — a table, or the rows of a point shapefile / GeoPackage / KML (read here, or already read by the 3D view's drop:
  // file.parsedTable). Lines and polygons are not samples.
  const readSampleTable = (file) => {
    if (file.parsedTable) return Promise.resolve({ rows: file.parsedTable.rows, headers: file.parsedTable.headers, note: "" });
    if (!VECTOR_FILE.test(file.name)) return parseTableOrWorkbook(file, elementScore, { columnar: true });
    return new Promise((resolve, reject) => parseVectorFile(file, (rows, err, meta) => {
      if (meta?.layerOptions) { reject(new Error(tr("it holds several layers: drop it on the 3D view to pick one."))); return; }
      if (err || !rows?.length) { reject(new Error(err || tr("no rows found"))); return; }
      if (meta?.vector?.geomType && meta.vector.geomType !== "point") { reject(new Error(tr("it holds lines or polygons, not sample points: import it as a map layer."))); return; }
      file.parsedTable = { rows, headers: meta?.headers || Object.keys(rows[0]), sourceEpsg: meta?.detectedEpsg || null };
      resolve({ rows, headers: file.parsedTable.headers, note: "" });
    }));
  };
  const handleFile = (file, isPxrf, preset = null) => { // preset: #716 — dialog defaults for a known file
    // TASKS.csv #2164 — a big file says it is being read (110 MB took 6-30 s with nothing on screen)
    const readLabel = file.size >= 20e6 ? tr("Reading {name}…", { name: file.name }) : null;
    if (readLabel) setTaskProgress({ label: readLabel, indeterminate: true });
    return readSampleTable(file).finally(() => { if (readLabel) setTaskProgress((cur) => (cur?.label === readLabel ? null : cur)); }).catch((e) => { setNotices((p) => [...p, tableProblem(file, "read", e)]); return { rows: [], headers: [], note: "", failed: true }; }).then((t) => {
        if (t.failed) return; // TASKS.csv #444 — shared reader: comma decimals + encoding fallback; #611 big files held as columns
        const res = { data: t.rows, meta: { fields: t.headers }, note: t.note };
        // TASKS.csv #284 — comma-decimal (European-locale) assay values parse as strings, which
        // Number()s to NaN and silently drops the sample. Same shared fix as the collar/interval
        // import path (src/lib/numberLocale.js) — and the note is surfaced, not swallowed.
        const data = res.data, note = res.note ? ` ${res.note.trim()}` : "";
        if (!data.length) { setNotices((p) => [...p, tableProblem(file, "rows")]); return; }
        if (note) setNotices((p) => [...p, `${file.name}:${note}`]);
        const unitRow = readUnitRow(t.headers, data); // TASKS.csv #5400 — "m,m,ppm" under the header is not a sample
        if (unitRow) { file.rowUnits = unitRow.units; setNotices((p) => [...p, unitRowNote(file.name)]); }
        openTable(file, t.headers, unitRow ? unitRow.rows : data, isPxrf, preset); // #611 — a columnar row has no own keys (was Object.keys(data[0]))
    });
  };
  // a parsed table - a file, or rows from a database (#917, `file` is then just { name })
  const openTable = (file, headers, data, isPxrf, preset = null) => {
    // TASKS.csv #623 — a long export (analyte + concentration / value + units + method + flag, one row per element)
    // becomes one row per sample with an element column each, then goes through the normal wide import
    const pv = detectLongAssay(headers) ? pivotLongAssays(data, headers, (sym) => inferUnit(sym, sym), (a) => isElementColumn(a)) : null;
    if (pv && pv.rows.length) {
      setNotices((p) => [...p, `${file.name}: ${longAssayNote(pv.report)}`]);
      openAssayModal(file, pv.headers, pv.rows, isPxrf, preset);
      return;
    }
    // TASKS.csv #1086 (review #1016, onboarding) — a table with coordinates and no from / to is surface samples (soils,
    // silts, rocks): it went down the drill-assay path and ended as "{n} row(s) skipped: no hole id, or a blank from or to"
    // with no pointer to the Surface samples import. It now opens that dialog, with a notice saying why.
    if (!preset && isSurfaceSampleTable(headers, data)) { // the #975 test the database path already uses
      setNotices((p) => [...p, tr("{name}: coordinates and no from / to depths, so it was opened as surface samples (soils, silts, rocks). Drillhole assays need a hole ID and from / to.", { name: file.name })]);
      openSurfaceRows(file, headers, data);
      return;
    }
    openAssayModal(file, headers, data, isPxrf, preset);
  };

  const openAssayModal = (file, headers, data, isPxrf, preset = null) => {
    const units = { ...(file.rowUnits ? { rowUnits: file.rowUnits } : {}) /* #5400 */, ...(dropUnitsRef.current ? { dropUnits: dropUnitsRef.current } : {}) /* #5771 */ };
    assayOpenRef.current = true; // #1652 — at once: the queue checks it before React has run the effect that would
    // TASKS.csv #600 (40958Z) — the shared column matcher: "To (m)" / "Hole ID" style headers, and no bare
    // substring match on a short alias ("to" inside any header that contains those two letters)
    const guess = (aliases) => guessColumn(headers, aliases);
    // the interval schemas' own alias lists (sampfrom / sampto / geolto... — "SAMPTO" only matched the bare "to")
    const aliasesOf = (key) => TARGET_SCHEMAS.litho.fields.find((f) => f.key === key).aliases;
    const holeCol = guess(aliasesOf("hole_id"));
    const fromCol = guess(aliasesOf("from"));
    const toCol = guess(aliasesOf("to"));
    const isLong = headers.some((h) => /^(analyte|element)$/i.test(h.trim())) && headers.some((h) => /^(abundance|value|result)$/i.test(h.trim()));
    if (isLong) {
      const analyteCol = guess(["analyte", "element"]);
      const valueCol = guess(["abundance", "value", "result"]);
      const methodCol = guess(["method"]);
      const methods = methodCol ? Array.from(new Set(data.map((r) => r[methodCol]).filter(Boolean))) : [];
      const analytes = Array.from(new Set(data.map((r) => r[analyteCol]).filter(Boolean)));
      const one = longRowsInOneUnit(data, headers, (a) => isElementColumn(a), (sym) => inferUnit(sym, sym)); // #4753 — the unit column
      const elements = analytes.filter(isElementColumn).map((sym) => ({ symbol: sym, header: sym, unit: one.unitOf.get(sym) || inferUnit(sym, sym), checked: true }));
      setAssayModal({ ...units, file, fileName: file.name, format: "long", isPxrf, headers, sampleRows: data.slice(0, 5), allRows: one.rows, mapping: { hole_id: holeCol, from: fromCol, to: toCol, analyte: analyteCol, value: valueCol, method: methodCol, flag: detectLongAssay(headers)?.flag || "" }, qc: qcColumns(headers, data) /* rows: #2340 */, methods, selectedMethod: methods[0] || null, elements, ...projectImportChoices(assayElements, elements.map((e) => e.symbol)) /* #3217 */, ...preset });
    } else {
      // TASKS.csv #210 — a single lab export can carry more than one column for the same element
      // (e.g. this session's real pXRF sample data has "Ag_XRF_Corrected_ppm_D", "Ag_pXRF_ppm", AND
      // "Ag_Error_pXRF_ppm" all matching isElementColumn's front-token match) — one row per matching
      // header would show duplicate "Ag" checkboxes and, if more than one got checked, silently let
      // whichever happened to be LAST in header order win in commitAssayImport's values[e.symbol]
      // assignment. Dedupe to one row per symbol, preferring the first non-"error" match (an
      // uncertainty/error-margin column is never the intended assay value) — the header dropdown in
      // AssayImportModal lets the user repoint any row at a different column, including one of the
      // other candidates this dedupe didn't pick, or a column the auto-detector missed entirely.
      // TASKS.csv #600 / #542 — the most complete column per element, an over-limit (ore-grade) column when one
      // exists, descriptive / error columns skipped, implausible default-% units corrected (pickElementColumns).
      // TASKS.csv #2164 — a big table's element columns are counted in one chunked pass (status-bar progress) before the dialog opens: one
      // pass per column on the main thread froze the window (0.85 s on 590,000 rows x 30 elements)
      const openWide = (stats) => {
        const picked = pickElementColumns(headers, data, stats).map((e) => ({ ...e, mainHeader: e.header, checked: e.n > 0 })); // #1389 — a column with no value in any row stays unticked
        // TASKS.csv #3217 — headers the project already holds open with last time's column, unit and choices (a re-import multiplied seven
        // elements set to ppm by hand by 10,000), and the columns added by hand then are offered again
        const { elements } = seedFromProject(picked, assayElements, headers);
        setAssayModal({ ...units, file, fileName: file.name, format: "wide", isPxrf, headers, sampleRows: data.slice(0, 5), allRows: data, mapping: { hole_id: holeCol, from: fromCol, to: toCol }, qc: qcColumns(headers, data) /* rows: #2340 */, methods: [], selectedMethod: null, elements, ...projectImportChoices(assayElements, elements.map((e) => e.symbol)), ...preset });
      };
      if (data.length < ELEMENT_SCAN_CHUNKED_ROWS) { openWide(null); return; }
      const scanLabel = tr("Checking the element columns of {name}…", { name: file.name });
      setTaskProgress({ label: scanLabel, pct: 0 });
      elementColumnStats(data, headers, { onProgress: (f) => setTaskProgress((cur) => (cur?.label === scanLabel ? { ...cur, pct: f * 100 } : cur)) })
        .then(openWide)
        .finally(() => setTaskProgress((cur) => (cur?.label === scanLabel ? null : cur)));
    }
  };

  // TASKS.csv #601 — lab certificates: parse, join to the loaded assays by sample id, compare values, and suggest a QC
  // type for each certificate sample the drillhole data doesn't have. Nothing is written until the review is accepted.
  const handleCertificates = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const parsed = [], skipped = [];
    for (const f of files) {
      const text = await f.text();
      if (!isLabCertificateText(text)) { skipped.push(f.name); continue; }
      parsed.push(parseLabCertificate(text, f.name));
    }
    if (skipped.length) setNotices((p) => [...p, certificateSkipped(skipped)]);
    if (!parsed.length) return;
    const short = shortNote(parsed); // #4721
    if (short) setNotices((p) => [...p, certificateShort(short)]);
    const all = combineCertificates(parsed);
    const join = joinCertificatesToAssays(all.rows, assays);
    const noCert = assaysWithoutCertificate(all.rows, assays, (a) => !isPxrfRow(a) && classifyQAQCRow(a) === "regular"); // #2024 — the drill side
    const sheetCerts = sheetCertificatesNotGiven(assays, parsed.map((p) => p.meta), (a) => !isPxrfRow(a) && classifyQAQCRow(a) === "regular"); // #2764
    if (!join.matched.length) {
      setNotices((p) => [...p, noSampleMatch({ files: parsed.map((c) => c.meta.file), surface: surfaceSamples.length > 0, noId: join.assaysWithoutId, read: all.rows.length, unmatched: join.unmatched.map((u) => u.sample_id) })]); // #4195: the ids behind More
      return;
    }
    const columns = parsed.flatMap((p) => p.columns).filter((c, i, a) => a.findIndex((x) => x.header === c.header) === i);
    // #4673 — no dialog asks here, so a certificate column in a unit that is not read (oz/t) is left out and said
    const picked = pickElementColumns(all.headers.filter((h) => h !== "sample_id" && h !== "certificate"), all.rows), elementCols = picked.filter((e) => !headerUnit(e.header)?.unknown);
    if (picked.length > elementCols.length) setNotices((p) => [...p, unitNotRead(picked.filter((e) => !elementCols.includes(e)).map((e) => e.header), parsed.map((c) => c.meta.file))]);
    // value check + what the certificates could add
    let mismatchCount = 0, fillable = 0; const mismatchExamples = [], fillElements = new Set();
    for (const { cert, assay } of join.matched) {
      for (const e of elementCols) {
        const raw = String(cert[e.header] ?? "").trim();
        if (!raw || /^[<>≤≥]/.test(raw)) continue;
        const v = parseAssayValue(raw);
        if (v == null || !Number.isFinite(v)) continue;
        const db = assay.values?.[e.symbol];
        if (db == null) { fillable++; fillElements.add(e.symbol); continue; }
        const c = convertUnit(v, e.unit, assayUnits[e.symbol] || e.unit);
        if (Math.abs(c - db) > 0.02 * Math.max(Math.abs(c), Math.abs(db)) && Math.abs(c - db) > 1e-9) {
          mismatchCount++;
          if (mismatchExamples.length < 4) mismatchExamples.push(`${assay.sample_id} ${e.symbol}: database ${db}, certificate ${c} ${assayUnits[e.symbol] || e.unit}`);
        }
      }
    }
    const suggestions = suggestQcTypes(join.unmatched, join.matched.map((m) => m.cert), columns)
      .map((s, i) => ({ ...s, certificate: join.unmatched[i].certificate }));
    setCertReview(certAsRead.current = {
      all, elementCols, suggestions, fill: fillable > 0,
      summary: { certificates: parsed.length, rows: all.rows.length, matched: join.matched.length, unmatched: join.unmatched.length, noCert /* #2024 */, sheetCerts /* #2764 */, mismatchCount, mismatchExamples, fillable, fillElements: [...fillElements].slice(0, 12), labs: [...new Set(parsed.map((p) => p.meta.project).filter(Boolean))].join(", ") },
      matched: join.matched,
    });
  };

  const commitCertificates = (review) => {
    const { all, elementCols, suggestions, fill, matched } = review;
    const certById = new Map(all.rows.map((r) => [String(r.sample_id).trim().toUpperCase(), r]));
    const { byId, byPrefix } = indexAssaysForPlacement(assays);
    const certHeaders = elementCols.flatMap((e) => [e.header, ...(e.overLimit ? [e.overLimit.header] : [])]);
    const rows = []; let unplaced = 0;
    const counts = { standard: 0, blank: 0, duplicate: 0 };
    for (const s of suggestions) {
      if (!counts.hasOwnProperty(s.type)) continue; // "unclassified" = not imported
      const cert = certById.get(String(s.sample_id).trim().toUpperCase());
      const placed = qcRowPlacement(s, { byId, byPrefix });
      if (!cert || !placed) { unplaced++; continue; }
      const { own, ...place } = placed;
      const row = { ...place, sample_type: s.type, sample_id: s.sample_id, parent_id: s.type === "duplicate" ? (s.parent_id || "") : "", qc_code: s.type === "standard" ? (s.qc_code || "") : "", src_file: cert._file || "" /* #2791 */ };
      certHeaders.forEach((h) => { row[h] = cert[h]; });
      rows.push(row); counts[s.type]++;
    }
    let filled = 0;
    if (fill) {
      for (const { cert, assay } of matched) {
        const row = { hole_id: assay.hole_id, from: assay.from, to: assay.to, sample_id: assay.sample_id, sample_type: assay.sample_type || "", parent_id: assay.parent_id || "", qc_code: assay.qc_code || "", src_file: cert._file || "" /* #2791 */ };
        let any = false;
        for (const e of elementCols) {
          const has = assay.values?.[e.symbol] != null;
          row[e.header] = has ? "" : cert[e.header];
          if (e.overLimit) row[e.overLimit.header] = has ? "" : cert[e.overLimit.header];
          if (!has && String(cert[e.header] ?? "").trim()) { any = true; filled++; }
        }
        if (any) rows.push(row);
      }
    }
    if (!rows.length) { setCertReview(null); return; }
    commitAssayImport({
      format: "wide", isPxrf: false, negativeMode: "bdl", blankMode: "missing",
      headers: ["hole_id", "from", "to", "sample_type", "sample_id", "parent_id", "qc_code", ...certHeaders],
      allRows: rows, mapping: { hole_id: "hole_id", from: "from", to: "to", src_file: "src_file" /* #2791 — each row's certificate file */ },
      elements: elementCols.map((e) => ({ ...e, mainHeader: e.header, checked: true })),
    });
    setNotices((p) => [...p, notice("Lab certificates: imported {standard} standard(s), {blank} blank(s) and {duplicate} duplicate(s) as QC samples{v}{v2}. They are in the QAQC panel; intercepts, statistics and models leave them out.", { standard: counts.standard, blank: counts.blank, duplicate: counts.duplicate, v: fill && filled ? tr(", and filled {filled} missing value(s) of the drill samples", { filled: filled.toLocaleString() }) : "", v2: unplaced ? tr("; {unplaced} could not be placed (no drill sample with a nearby number or the given parent)", { unplaced }) : "" })]);
    setCertReview(null);
  };

  // TASKS.csv #3409 — a QC link table (sample id, parent, category; no results) read as links: matched to the assays already here by sample id, kept with the
  // project so assays imported later pair up (commitAssayImport applies them to what it brings), and said plainly, 0 matches included
  const commitQcLinks = (modal) => {
    const { links, blank, repeated, unknownTypes } = readLinks(modal.allRows, modal.qc || {});
    if (!links.length) { setAssayModal(null); setNotices((p) => [...p, infoNotice(linkReport({ links, applied: null, blank, repeated, unknownTypes, assayCount: assays.length }, tr))]); return; }
    const all = mergeLinks(unpackLinks(project?.qcLinks), links), applied = applyLinks(assays, all);
    if (applied.rows !== assays) setAssays((prev) => applyLinks(prev, all).rows);
    store.setProjectQcLinks?.(packLinks(all));
    setAssayModal(null);
    setNotices((p) => [...p, infoNotice(`${modal.fileName || ""}: ${linkReport({ links, applied, blank, repeated, unknownTypes, assayCount: assays.length }, tr)}`)]);
  };
  const commitAssayImport = async (modalIn) => {
    if (modalIn.busy) return; // #583 — one import at a time (the row build below yields to the UI)
    // TASKS.csv #2391 — the row filter (#2330) on the assay path too: the user's, else a Superseded / Current flag column's preset
    const rowFilter = modalIn.rowFilter !== undefined ? modalIn.rowFilter : defaultRowFilter(modalIn.headers || Object.keys(modalIn.allRows?.[0] || {}), modalIn.allRows, { qc: false /* #3207 — assays keep their QC samples for QAQC */ });
    const filtered = applyRowFilter(modalIn.allRows || [], rowFilter), modal = filtered.dropped ? { ...modalIn, allRows: filtered.rows } : modalIn;
    if (filtered.dropped) setNotices((p) => [...p, appendNotice(notice("{fileName}: {n} row(s) left out by the row filter ({col} kept only where it is {values}).", { fileName: modal.fileName || "", n: filtered.dropped.toLocaleString(), col: rowFilter.col, values: rowFilter.keep.map((v) => v || "(blank)").join(", ") }),
      rowFilterAlsoText(rowFilter))]); // #5191 — each flag that also applied
    const { format, allRows, mapping, selectedMethod, elements } = modal;
    // TASKS.csv #1518 — each element's method code(s) (a wide file's '<el>_analysis_code' column, a long file's chosen method), kept
    // on its element so the immobile-element tools can say when a partial digestion measured them
    const chosen = elements.filter((e) => e.checked).map((e) => { const ms = format === "wide" ? methodsIn(allRows, methodColumnFor(modal.headers || Object.keys(allRows[0] || {}), e.symbol)) : selectedMethod ? [String(selectedMethod)] : []; return ms.length ? { ...e, methods: ms } : e; });
    if (!mapping.hole_id || !mapping.from || !mapping.to) { setNotices((p) => [...p, errorNotice(tr("Map hole ID, from, and to columns."))]); return; }
    if (!chosen.length) { setNotices((p) => [...p, errorNotice(tr("Tick or add at least one element to import."))]); return; } // TASKS.csv #2183
    // TASKS.csv #5400 — From / To in metres, each by its own unit (the dialog asks first where it must; a database reload keeps metres there)
    const feetHint = depthUnitOf("assay", mapping, allRows, collars); // #5771
    if (feetHint?.kind === "feet" && modal.units) dropUnitsRef.current = modal.units === "headers" ? null : modal.units;
    const unitPlan = assayUnitPlan(modal, inFeet(project), feetHint), feet = hasFeet(unitPlan);
    const depthOf = (col, f) => (f === 1 ? (r) => num(r[col]) : (r) => metres6(num(r[col]) * f)); // metres6: #5745
    const fromOf = depthOf(mapping.from, unitFactor("from", unitPlan.units.from)), toOf = depthOf(mapping.to, unitFactor("to", unitPlan.units.to));
    // TASKS.csv #1963 — a table pulled from a database: its record (profile, schema, table, these element and option choices)
    if (modal.file?.dbSource?.profile && store.setDbImports) { const rec = dbImportRecord(modal, modal.file.dbSource, "assays"); if (rec) store.setDbImports((prev) => upsertDbImport(prev, rec)); }
    // TASKS.csv #334 — the project keeps ONE unit per element (assayElements) and valueIn reads every
    // stored value in it, so importing a batch in a different unit used to silently rescale all the
    // EARLIER values (Au in ppm, then a ppb batch: every earlier Au read 1000x too low). Incoming values
    // are now converted into the unit the project already uses for that element, and the notice says so.
    const existingUnit = Object.fromEntries([...ounceStored(chosen), ...assayElements.map((e) => [e.symbol, e.unit])]); // ounceStored: #5532
    const chosenBySymbol = new Map(chosen.map((e) => [e.symbol, e]));
    const converted = chosen.filter((e) => existingUnit[e.symbol] && existingUnit[e.symbol] !== importStoreUnit(e)); // #2487: the stored unit
    // TASKS.csv #3217 — a conversion that would put readings over 100 % is refused, not applied and then reported: the column is not in the
    // unit the dialog says (ppm under a _pct name), and converting it would damage the project's earlier, correct values. The dialog stays open.
    const badConv = format === "wide" ? conversionsOver100(allRows, converted) : [];
    if (badConv.length) {
      setNotices((p) => [...p, over100({ file: modal.fileName, list: badConv.map((b) => tr("{header} ({n} value(s), up to {max} {unit})", { header: b.header, n: b.n.toLocaleString(), max: b.max.toLocaleString(), unit: b.unit })).join(", "), units: [...new Set(badConv.map((b) => existingUnit[b.symbol]))] })]);
      return;
    }
    // TASKS.csv #333 — negative lab/database codes resolved at import (see readAssayCell).
    const negativeMode = modal.negativeMode || "bdl";
    let negBdl = 0, negMissing = 0, negOver = 0;
    const textCodes = { bdl: 0, nodl: 0, na: 0, nodlCols: new Set() }; // #2158
    // #1648 — each column's largest positive value, once: a negative code at that size is its upper limit
    const colMaxCache = new Map();
    let longColumns = null; // #5373: a hand-mapped long file has no column per element, so each element's cells stand for one
    const columnOf = (header) => (longColumns ? [longColumns.get(isElementColumn(header)) || [], mapping.value] : [modal.allRows || [], header]);
    const posMaxOf = (header) => { let m = colMaxCache.get(header); if (m === undefined) { m = columnPositiveMax(...columnOf(header)); colMaxCache.set(header, m); } return m; }; // #2336
    const colMaxOf = (header) => (modal.overLimitCodes === false ? 0 : posMaxOf(header));
    const oxideNotes = new Set(); // #403
    const oxideCache = new Map(); // #583 — per header, not per cell (2.3 M lookups on a 190,000-row file)
    const oxideOf = (header) => { let o = oxideCache.get(header); if (o === undefined) { o = oxideOfHeader(header) || null; oxideCache.set(header, o); } return o; };
    const dlCache = new Map(); // #2158 — each column's detection limit, once
    const dlOf = (header) => { let d = dlCache.get(header); if (d === undefined) { const [col, key] = columnOf(header); d = columnDetectionLimit(col.map((r) => r[key])); dlCache.set(header, d); } return d; };
    // TASKS.csv #5531 — the answer about codes like 9999, by the same rule the dialog asked with; kept as they are when nothing was asked
    const suspect = suspectReader(columnOf, modal.suspectMode), answered = suspect.answered;
    const minusOneOf = (sym) => modal.minusOne?.[sym] || null; // TASKS.csv #5851 — the dialog's answer for an element's -1 cells
    const read = (raw, sym, header) => {
      const c = sym === LOI ? readLoiCell(raw, posMaxOf(header)) /* #2734 — a negative LOI is a value */ : readAssayCell(raw, negativeMode, colMaxOf(header), dlOf(header), posMaxOf(header), minusOneOf(sym)); // posMax: #2336
      if (c.kind === "txt_bdl") textCodes.bdl++; else if (c.kind === "txt_bdl_nodl") { textCodes.nodl++; textCodes.nodlCols.add(sym); } else if (c.kind === "na_text") textCodes.na++; // #2158
      if (c.kind === "neg_bdl") negBdl++;
      else if (c.kind === "neg_missing") negMissing++;
      else if (c.kind === "neg_over") negOver++;
      const a = sym === LOI ? c : answered(c, header); // #5531 — after the counts above, which are of the file's own codes
      if (a !== c) Object.assign(c, a); // only a cell with a value is answered, and that is a fresh object
      const e = chosenBySymbol.get(sym);
      // TASKS.csv #403 — an oxide column (SiO2, Fe2O3T...) is stored as element wt%; #2487 — or kept as the oxide ("% Li2O"), as chosen
      const ox = oxideOf(header);
      if (!e) return { v: ox ? fromOxideHeader(c.value, header) : c.value, q: c.qualifier, kind: c.kind };
      const to = existingUnit[sym] || importStoreUnit(e);
      if (ox && c.value != null) oxideNotes.add(to === oxideBasisUnit(oxideUnit(header), ox.oxide) ? `${ox.oxide} kept as ${ox.oxide}` : `${ox.oxide} → ${ox.symbol} (÷${ox.factor})`);
      return { v: convertUnit(c.value, ox ? oxideBasisUnit(oxideColumnUnit(e, header), ox.oxide) : e.unit, to), q: c.qualifier, kind: c.kind }; // oxideUnit: #2157; the dialog's unit: #2490; kind: #3196
    };
    // TASKS.csv #400 — keep a QC-type and a sample-id column when the file has them (acQuire / MX exports
    // mark standards / blanks / duplicates there, under the real hole_id). Auto-detected by header name.
    // #400 — the original a duplicate was split from, and which CRM a standard is. #1184: as mapped in the dialog
    const qcCols = modal.qc || qcColumns(modal.headers);
    // TASKS.csv #3728 — the text columns kept with each sample (Zone, Target), as the dialog ticked them; the rest named in the notice
    const extraOffer = assayTextColumns(modal.headers || Object.keys(allRows[0] || {}), allRows, assayUsedColumns(mapping, qcCols, elements));
    const extraCols = chosenExtraColumns(modal, extraOffer), extraLeft = extraOffer.map((c) => c.col).filter((c) => !extraCols.includes(c));
    const assayDates = assayDateReaders(allRows, extraCols); // #4161 — a date column kept as ISO dates, with its year
    if (assayDates.ambiguous.length) setNotices((p) => [...p, ambiguousDatesText(modal.fileName, assayDates.ambiguous)]);
    const dupParent = duplicateParents(allRows, qcCols, modal.typeAs); // TASKS.csv #4195 — a duplicate with no parent column pairs with the sample just before it
    const tagQC = (out, r) => { Object.assign(out, qcFields(r, qcCols, modal.typeAs), assayAttrs(r, extraCols, assayDates.readers)); if (dupParent.has(r) && !out.parent_id) { out.parent_id = dupParent.get(r); } return out; };
    let rows = [];
    const unreadRepeats = []; // #4678
    // TASKS.csv #508 — Number("") / Number(null) is 0, so a blank from or to used to become a phantom 0 m
    // interval (a real 2-3 m @ 10 g/t read as 5.5 g/t once averaged with it). Such rows are skipped and counted.
    // TASKS.csv #1661 (review #1646, Kodiak) — a row MARKED as a standard / blank / duplicate is a QC record and needs no depths: it is
    // kept (from / to null) for QAQC, as the surface import keeps its inserts (#842); only an unmarked row without depths is skipped
    const qcNoDepth = { standard: 0, blank: 0, duplicate: 0 };
    // TASKS.csv #4182 (the Kendal QAQC sheet: 58 blanks, 66 standards, 10 duplicates, no hole or depth columns, 'Loaded 0 assay intervals') — a MARKED QC insert needs no hole either: the lab's and the company's QC sheets list inserts by sample id and batch;
    // it is kept under its certificate (else "QC") for QAQC, and every other row still needs a hole id
    const validInterval = (r) => { const c = sampleTypeClass(r.sample_type), qc = c === "standard" || c === "blank" || c === "duplicate"; if (!r.hole_id) { if (!qc) return false; r.hole_id = String(r.certificate ?? "").trim() || "QC"; } if (Number.isFinite(r.from) && Number.isFinite(r.to)) return true; if (qc) { qcNoDepth[c]++; r.from = null; r.to = null; return true; } return false; };
    let skippedNoDepth = 0, longPicks = null; // longPicks: #5370
    const overLimitFilled = new Map(); // #600 / #542 — element -> samples filled from the ore-grade column
    const methodJoined = new Map(); // #2328 — element -> Map(method column -> samples it filled)
    const methodKept = new Map(); // #2629 — element -> Map(method column -> its values kept beside the element's for QAQC's method pairs)
    const repeatHeaders = format === "wide" ? new Set(repeatColumns(modal.headers || Object.keys(allRows[0] || {}), chosen, modal.numberedRepeats || []).map((rc) => rc.header)) : new Set(); // #2629 — a lab repeat is a duplicate, never a second method
    // TASKS.csv #502 — what an EMPTY element cell means in this file (the import dialog asks when there are
    // any): "missing" = not assayed (default; excluded from grades everywhere, reported as unsampled), or
    // "bdl" = below detection, stored as '<DL' at half the limit like any lab '<x'. The limit per element is
    // the lab's most common '<x' in that column, else the lowest value reported (blankDetectionLimit). A row
    // whose element cells are ALL empty had nothing analysed, so it stays not-assayed either way.
    const blankMode = modal.blankMode || "missing";
    const blankLimits = new Map(), blankBdl = new Map(), blankNoLimit = new Set();
    if (blankMode === "bdl") {
      chosen.forEach((e) => blankLimits.set(e.symbol, blankDetectionLimit(format === "wide"
        ? allRows.map((r) => r[e.header])
        : allRows.filter((r) => (!mapping.method || r[mapping.method] === selectedMethod) && isElementColumn(String(r[mapping.analyte] ?? "")) === e.symbol).map((r) => r[mapping.value]))));
    }
    // TASKS.csv #1677 (review #1645, Copley) — an exact 0 in a pXRF file is 'not detected' (Copley: Cu 166, Mo 334, Ag 547 of 556 readings):
    // stored as measured zeros they tied every rank, made Nb/Y = 0 and log10(0) (#1672). When the dialog says below detection (the pXRF
    // default), a zero becomes '<' at half the smallest reading in its column; with no reading at all in the column it is left out.
    const zeroMode = modal.zeroMode || (modal.isPxrf ? "bdl" : "real");
    const zeroLimits = new Map(); let zeroBdl = 0, zeroNoLimit = 0;
    const zeroAsBdl = (cell, sym, header) => {
      if (zeroMode !== "bdl" || sym === LOI /* #2887 — a zero LOI is measured */ || parseAssayValue(cell) !== 0) return null;
      let L = zeroLimits.get(header);
      if (L === undefined) { L = Infinity; const [col, key] = columnOf(header); for (const r of col) { const x = parseAssayValue(r[key]); if (x > 0 && x < L) L = x; } zeroLimits.set(header, L); }
      if (!Number.isFinite(L)) { zeroNoLimit++; return { v: null, q: null }; }
      zeroBdl++;
      return read(`<${L}`, sym, header);
    };
    const blankAsBdl = (sym, header) => {
      const L = blankLimits.get(sym);
      if (!L?.limit) { blankNoLimit.add(sym); return null; }
      blankBdl.set(sym, (blankBdl.get(sym) || 0) + 1);
      return read(`<${L.limit}`, sym, header);
    };
    // TASKS.csv #2018 — a '<el>_flag' column beside an element (LDL / UDL) gives its rows their qualifier; the value is kept as the file has it
    const flagCols = format === "wide" ? flagColumns(modal.headers || Object.keys(allRows[0] || {}), chosen) : new Map();
    const flagged = new Map(); // symbol -> { lo, hi }
    const repeatsKept = new Map(); // #2194 — repeat column -> rows kept as QC duplicates
    if (format === "wide") {
      // TASKS.csv #583 — built in chunks that yield to the UI (190,000 rows x 12 elements was a 1.45 s freeze)
      if (allRows.length > 20000) setAssayModal((m) => (m ? { ...m, busy: true } : m));
      rows = await mapInChunks(allRows, (r) => {
        const values = {};
        // TASKS.csv #261 — keep the censoring qualifier ('<' below detection / '>' over-range) alongside
        // the substituted number so the substitution stops being invisible downstream (dataQC warns on
        // over-range rows; nothing else has to care).
        const quals = {};
        const valueSources = {}; // #542 — element -> the ore-grade column a value came from
        const methodValues = {}; // #2629 — element -> { method column: value } for the element's other method columns on this row
        const anyResult = blankMode === "bdl" && chosen.some((e) => !isBlankAssayCell(r[e.header])); // #502
        const cleared = []; // #3196 — elements this row says have no value (a no-data code, 'NA'): a re-import clears the earlier value
        const notRead = {}; // #4678 — element -> a cell that is no number, as written
        chosen.forEach((e) => {
          const cell = r[e.header]; // #583 — read once (a columnar row's value is a getter)
          let { v, q, kind } = zeroAsBdl(cell, e.symbol, e.header) || read(cell, e.symbol, e.header); // #1677; kind: #3196
          if (kind === "bad_text") notRead[e.symbol] = cell;
          // #600 / #542 — a sample at the main column's cap takes its ore-grade re-assay (converted to the main
          // column's unit) when the file has one; only while the element still reads the auto-picked column
          const ol = e.overLimit && e.header === e.mainHeader ? e.overLimit : null;
          if (ol && parseAssayValue(cell) === ol.limit) {
            const og = parseAssayValue(r[ol.header]);
            if (readAssayCell(r[ol.header]).kind === "bad_text") notRead[e.symbol] = r[ol.header]; // #4678
            if (og != null && Number.isFinite(og)) {
              v = convertUnit(og, ol.unit, existingUnit[e.symbol] || e.unit); q = null;
              overLimitFilled.set(e.symbol, (overLimitFilled.get(e.symbol) || 0) + 1);
              valueSources[e.symbol] = ol.header;
            }
          }
          // TASKS.csv #2328 — joined method columns: a sample with no value here takes the first other method column that has one, in its own unit
          if (v == null && e.join && e.methodCols?.length && e.header === e.mainHeader) {
            for (const mc of e.methodCols) {
              const c2 = answered(readAssayCell(r[mc.header], negativeMode, colMaxOf(mc.header), dlOf(mc.header), posMaxOf(mc.header), minusOneOf(e.symbol)), mc.header);
              if (c2.kind === "bad_text") notRead[e.symbol] ??= r[mc.header]; // #4678
              if (c2.value == null) continue;
              v = convertUnit(c2.value, mc.unit, existingUnit[e.symbol] || e.unit); q = c2.qualifier || null; valueSources[e.symbol] = mc.header;
              const m = methodJoined.get(e.symbol) || new Map(); m.set(mc.header, (m.get(mc.header) || 0) + 1); methodJoined.set(e.symbol, m);
              break;
            }
          }
          // TASKS.csv #2629 — the element's other method columns (U_103 beside U) keep their own results on the row, in the element's unit,
          // without changing its value: QAQC > Method pairs compares them, and a lab repeat of one method pairs with that method's result.
          // Only measured results ('<' / '>' ones are limits, not values); never the column the value was read from.
          if (e.methodCols?.length && e.header === e.mainHeader) {
            for (const mc of e.methodCols) {
              if (valueSources[e.symbol] === mc.header || repeatHeaders.has(mc.header)) continue;
              const c3 = answered(readAssayCell(r[mc.header], negativeMode, colMaxOf(mc.header), dlOf(mc.header), posMaxOf(mc.header), minusOneOf(e.symbol)), mc.header);
              if (c3.value == null || c3.qualifier) continue;
              (methodValues[e.symbol] || (methodValues[e.symbol] = {}))[mc.header] = convertUnit(c3.value, mc.unit, existingUnit[e.symbol] || e.unit);
              const m = methodKept.get(e.symbol) || new Map(); m.set(mc.header, (m.get(mc.header) || 0) + 1); methodKept.set(e.symbol, m);
            }
          }
          if (v == null && anyResult && isBlankAssayCell(cell)) ({ v, q } = blankAsBdl(e.symbol, e.header) || { v, q });
          if (v != null && !q && flagCols.has(e.symbol)) { // #2018
            const fq = flagQualifier(r[flagCols.get(e.symbol)]);
            if (fq) { q = fq; const f = flagged.get(e.symbol) || { lo: 0, hi: 0 }; if (fq === "<") f.lo++; else f.hi++; flagged.set(e.symbol, f); }
          }
          if (v != null) {
            values[e.symbol] = v;
            if (q) quals[e.symbol] = q;
          } else if (kind === "neg_missing" || kind === "na_text") cleared.push(e.symbol); // #3196
        });
        // srcFile: #624; #2791 — a row's own file (mapping.src_file: the lab certificates' QC rows, each from its certificate) before the import's
        const srcFile = (mapping.src_file && String(r[mapping.src_file] ?? "").trim()) || modal.fileName;
        const out = { hole_id: String(r[mapping.hole_id] ?? "").trim(), from: fromOf(r), to: toOf(r), values, source: modal.isPxrf ? "pXRF" : "assay", ...(srcFile ? { srcFile } : {}) };
        if (Object.keys(quals).length) out.qualifiers = quals;
        if (Object.keys(valueSources).length) out.valueSources = valueSources; // #542 — which method each over-limit value is
        if (Object.keys(methodValues).length) out.methodValues = methodValues; // #2629
        if (cleared.length) out.cleared = cleared; // #3196 — read by mergeAssayRows, not stored
        if (Object.keys(notRead).length) out.notRead = notRead; // #4678
        return tagQC(out, r);
      });
      setAssayModal((m) => (m ? { ...m, busy: false } : m));
      // TASKS.csv #2194 — each lab repeat cell (AuRp1, Au_Dup...) becomes a QC duplicate row on its original's interval, its parent the
      // original's sample id: QAQC's duplicate pairing reads it ("lab repeat" = a pulp repeat, #534)
      if (modal.keepRepeats !== false) {
        for (const rc of repeatColumns(modal.headers || Object.keys(allRows[0] || {}), chosen, modal.numberedRepeats || [])) { // numbered: #2350
          let n = 0;
          allRows.forEach((r, i) => {
            const cell = r[rc.header];
            if (isBlankAssayCell(cell)) return;
            const { v, q, kind } = read(cell, rc.symbol, rc.header);
            if (kind === "bad_text") unreadRepeats.push({ hole_id: rows[i]?.hole_id, from: fromOf(r), to: toOf(r), notRead: { [rc.symbol]: cell } }); // #4678
            if (v == null) return;
            const orig = rows[i], sid = orig?.sample_id ?? null;
            const rep = { hole_id: orig?.hole_id ?? String(r[mapping.hole_id] ?? "").trim(), from: fromOf(r), to: toOf(r), values: { [rc.symbol]: v }, source: "assay",
              ...(modal.fileName ? { srcFile: modal.fileName } : {}), sample_type: "lab repeat", sample_id: `${sid ?? `${r[mapping.hole_id]}:${r[mapping.from]}`}#${rc.header}`, repeatColumn: rc.header /* #2629 */, ...(sid ? { parent_id: sid } : {}) };
            if (q) rep.qualifiers = { [rc.symbol]: q };
            rows.push(rep); n++;
          });
          if (n) repeatsKept.set(rc.header, n);
        }
      }
      const before = rows.length;
      rows = rows.filter(validInterval);
      skippedNoDepth = before - rows.length;
    } else {
      const byInterval = new Map();
      const picked = allRows.filter((r) => !mapping.method || r[mapping.method] === selectedMethod);
      const groupOf = sampleGroups(picked, (r) => JSON.stringify([String(r[mapping.hole_id] ?? "").trim(), fromOf(r), toOf(r)]), qcCols.sample_id); // #5353; #5414
      const symOf = (r) => { const s = isElementColumn(String(r[mapping.analyte] ?? "")); return s && chosen.some((c) => c.symbol === s) ? s : null; };
      const named = detectLongAssay(modal.headers || []); // #5370: the flag and method columns, where the dialog has none mapped
      const pickCols = { value: mapping.value, flag: mapping.flag ?? named?.flag, method: mapping.method || named?.method };
      longColumns = longElementCells(picked, pickCols, symOf); // #5373
      const best = pickLongCells(picked, pickCols, (r) => (symOf(r) ? `${groupOf(r).key}|${symOf(r)}` : null), negativeMode, (r) => posMaxOf(String(r[mapping.analyte] ?? "")), (r) => { const a = minusOneOf(symOf(r)); return a ? a === "missing" : minusOneIsCode(dlOf(String(r[mapping.analyte] ?? ""))); }); // #5851
      longPicks = best.report;
      longPicks.unknownAnalyte = picked.reduce((n, r) => n + (isElementColumn(String(r[mapping.analyte] ?? "")) ? 0 : 1), 0); // #5372: a row left out is always said
      picked.forEach((r) => {
        const sym = symOf(r);
        if (!sym) return;
        const hole = String(r[mapping.hole_id] ?? "").trim(), from = fromOf(r), to = toOf(r);
        const { key, id } = groupOf(r);
        if (!byInterval.has(key)) byInterval.set(key, tagQC({ hole_id: hole, from, to, values: {}, source: modal.isPxrf ? "pXRF" : "assay", ...(modal.fileName ? { srcFile: modal.fileName } : {}) }, r)); // srcFile: #624
        if (id && !byInterval.get(key).sample_id) byInterval.get(key).sample_id = id; // the interval's first row had none
        if (!best.cells.has(r)) return; // #5370: another row is this sample's result for the element
        const cell = best.cells.get(r);
        let { v, q, kind } = zeroAsBdl(cell, sym, String(r[mapping.analyte] ?? "")) || read(cell, sym, String(r[mapping.analyte] ?? "")); // TASKS.csv #261 qualifiers, #333 negatives, #334 units, #403 oxides; #1677 zeros
        if (kind === "bad_text") { const t = byInterval.get(key); (t.notRead ||= {})[sym] = cell; } // #4678
        if (kind === "neg_missing" || kind === "na_text") (byInterval.get(key).cleared ||= []).push(sym); // #5412 — as a wide file (#3196): the earlier value goes
        if (v == null && blankMode === "bdl" && isBlankAssayCell(cell)) ({ v, q } = blankAsBdl(sym, String(r[mapping.analyte] ?? "")) || { v, q }); // #502
        if (v != null) {
          const target = byInterval.get(key);
          target.values[sym] = v;
          if (q) { if (!target.qualifiers) target.qualifiers = {}; target.qualifiers[sym] = q; }
        }
      });
      const all = Array.from(byInterval.values());
      rows = all.filter(validInterval);
      skippedNoDepth = all.length - rows.length;
    }
    // TASKS.csv #3409 — the QC links the project keeps (a link table imported earlier): the check samples in this file pair up with their originals
    let pairedLinks = 0;
    if (linkCount(project?.qcLinks)) { const ap = applyLinks(rows, unpackLinks(project.qcLinks)); rows = ap.rows; pairedLinks = ap.matched; }
    // TASKS.csv #336 — same hole/from/to merges into the existing row instead of duplicating it.
    // TASKS.csv #530 — a corrected file whose intervals changed for some holes: replace those holes (asked), else
    // the stale intervals stay beside the new ones and every intercept averages both
    const changed = holesWithChangedIntervals(assays, rows);
    let replaceHoles = [];
    if (changed.length) {
      const ok = await askConfirm(
        tr("{n} hole(s) in this file have different sample intervals from the assays already loaded (e.g. {examples}).", { n: changed.length, examples: changed.slice(0, 3).map((h) => tr("{hole}: old {interval} not in the file", { hole: h.hole_id, interval: h.example })).join("; ") + (changed.length > 3 ? "; …" : "") }) + "\n\n" +
        (feet ? convertedNote(feetNames(unitPlan)) + "\n\n" : "") + // #5400 — the old rows may be the same ones, read as metres
        tr("OK — REPLACE those holes' assays with this file's; {n} sample(s) not in it will go.", { n: changed.reduce((a, h) => a + h.stale, 0).toLocaleString() }) + "\n" +
        tr("Cancel — keep both (intercepts and statistics then see old and new intervals)."));
      if (ok === null) return; // #5435 taken down
      if (ok) replaceHoles = changed;
      // #5400 — kept beside each other, those holes may hold a feet reading and a metre one of the same core: named
      else if (feet) setNotices((p) => [...p, notice("{fileName}: duplicate intervals in {holes}: re-import and replace.", { fileName: modal.fileName || "", holes: changed.slice(0, 8).map((h) => h.hole_id).join(", ") + (changed.length > 8 ? "…" : "") })]);
    }
    const base = replaceHoles.length ? dropHoleAssays(assays, replaceHoles) : assays;
    // #583 — merged ONCE (it was run twice, ~0.3 s each on 190,000 rows); recomputed only if the store moved on
    const mergeRes = mergeAssayRows(base, rows, { replaceOwn: true }); // #5378
    const { merged: mergedCount, repeatedInFile, unplaced } = mergeRes;
    const chg = assayChanges(assays, mergeRes.rows); // TASKS.csv #3686 — what this import changed in the assays already loaded
    if (feet) setNotices((p) => [...p, `${modal.fileName || ""}: ${convertedNote(feetNames(unitPlan))}`]); // #5400
    setAssays((prev) => (prev === assays ? mergeRes.rows : mergeAssayRows(replaceHoles.length ? dropHoleAssays(prev, replaceHoles) : prev, rows, { replaceOwn: true }).rows));
    // Existing elements keep their unit (#334); only new symbols add an entry.
    setAssayElements((prev) => { const merged = new Map(prev.map((e) => [e.symbol, e])); chosen.map(keptElement).forEach((e) => { if (merged.has(e.symbol) && e.methods) { const m = merged.get(e.symbol); merged.set(e.symbol, { ...m, methods: [...new Set([...(m.methods || []), ...e.methods])] }); } /* #1518 */ if (!merged.has(e.symbol)) merged.set(e.symbol, oxideOfHeader(e.header) ? { ...e, unit: importStoreUnit(e) } : e); }); const last = importChoicesOf(modal); chosen.forEach((e) => { const m = merged.get(e.symbol); if (m) merged.set(e.symbol, { ...m, lastImport: last }); }); /* #3217 — the next import of these opens with them */ return Array.from(merged.values()); }); // #403: oxide-sourced elements are stored in % (#2157: or the ppm / ppb the header says; #2487: or as the oxide, "% Li2O")
    if (!colorElement && chosen.length) setColorElement((chosen.find((e) => e.symbol === "Au") || chosen[0]).symbol);
    const more = (list, k) => list.slice(0, k).map((h) => h.hole_id).join(", ") + (list.length > k ? ", …" : "");
    const extra = [
      suspect.note(),
      chosen.some((e) => e.asSupplied) ? tr("Kept as supplied, not recalculated: {list}.", { list: chosen.filter((e) => e.asSupplied).map((e) => `${e.symbol} (${gradeUnitLabel(e.symbol, e.unitLabel || e.unit)})`).join(", ") }) : null, // #3923
      mixedUnitsList(assayElements, chosen) ? tr("This project's assays are in different units: {list}. A sum or ratio of two needs the same unit.", { list: mixedUnitsList(assayElements, chosen) }) : null, // #3923
      converted.length ? tr("Converted {list} to match the unit already used in this project.", { list: converted.map((e) => `${e.symbol} ${importStoreUnit(e)} → ${existingUnit[e.symbol]}`).join(", ") }) : null, // #2490: the unit actually read
      ...(longPicks ? pickNotes(longPicks) : []), // #5370
      negBdl ? tr("{n} negative value(s) read as below detection (e.g. -0.005 → \"<0.005\", stored at half).", { n: negBdl }) : null,
      notAssayedNote(negMissing),
      zeroBdl ? tr("{n} zero value(s) read as below detection (stored as \"<\" at half the smallest reading in their column).", { n: zeroBdl }) : null, // #1677
      zeroNoLimit ? tr("{n} zero value(s) left out: their column has no reading above zero to set a detection limit.", { n: zeroNoLimit }) : null,
      negOver ? tr("{n} negative value(s) read as over the upper limit (e.g. -10 → \">10\", stored at the limit).", { n: negOver }) : null, // #1648
      repeatsKept.size ? tr("{n} lab repeat(s) kept as QC duplicates of their samples ({list}): QAQC > Duplicates pairs them.", { n: [...repeatsKept.values()].reduce((a, b) => a + b, 0).toLocaleString(), list: [...repeatsKept].map(([h, k]) => `${h} ${k}`).join(", ") }) : null, // #2194
      textCodes.bdl ? tr("{n} cell(s) written as below detection (\"<LOD\", BDL, ND...) read at half their column's detection limit.", { n: textCodes.bdl.toLocaleString() }) : null, // #2158
      textCodes.nodl ? tr("{n} cell(s) written as below detection left blank: their column ({list}) states no detection limit to use.", { n: textCodes.nodl.toLocaleString(), list: [...textCodes.nodlCols].join(", ") }) : null,
      textCodes.na ? tr("{n} cell(s) marked not assayed (NULL, X, N/A, NS, -...) left blank.", { n: textCodes.na.toLocaleString() }) : null,
      mergedCount ? tr("{n} interval(s) were already loaded and were updated in place, not duplicated.", { n: mergedCount }) : null,
      chg.valuesChanged ? tr("This file replaced {n} loaded interval(s): {m} value(s) changed in {k} hole(s) ({holes}). Grade shells, block models and tonnage tables made before are marked \"assays changed\" until run again.", { n: chg.updated.toLocaleString(), m: chg.valuesChanged.toLocaleString(), k: chg.holes.length.toLocaleString(), holes: chg.holes.slice(0, 6).join(", ") + (chg.holes.length > 6 ? ", …" : "") }) : null, // #3686
      pairedLinks ? tr("{n} check sample(s) in this file paired with the QC links kept with the project (their category and parent sample were filled).", { n: pairedLinks.toLocaleString() }) : null, // TASKS.csv #3409
      (() => { // #541 — ids that miss a collar only by case / spaces / hyphens
        const ids = new Set(collars.map((c) => c.hole_id)); if (!ids.size) return null;
        const near = new Map(); rows.forEach((r) => { if (ids.has(r.hole_id) || near.has(r.hole_id)) return; const m = /Did you mean "([^"]+)"/.exec(didYouMean(ids, r.hole_id)); if (m) near.set(r.hole_id, m[1]); });
        return near.size ? tr("{n} hole id(s) match a collar only if case / spaces / hyphens are ignored ({examples}) — kept as typed; fix them in the file to attach these assays.", { n: near.size, examples: [...near].slice(0, 4).map(([x, y]) => `"${x}" → "${y}"`).join(", ") }) : null;
      })(),
      replaceHoles.length ? tr("Replaced the assays of {n} hole(s) whose sample intervals changed ({holes}).", { n: replaceHoles.length, holes: more(replaceHoles, 6) }) : null, // #530
      changed.length && !replaceHoles.length ? tr("{n} hole(s) kept their old intervals beside this file's different ones ({holes}) — Data QC lists the overlaps.", { n: changed.length, holes: more(changed, 6) }) : null, // #530
      skippedNoDepth ? tr("{n} row(s) skipped: no hole id, or a blank / non-numeric from or to depth.", { n: skippedNoDepth }) : null, // #508
      dupParent.size ? tr("{n} duplicate(s) paired with the sample before.", { n: dupParent.size }) : null, // #4195
      qcNoDepth.standard + qcNoDepth.blank + qcNoDepth.duplicate ? tr("{n} QC insert(s) without depths kept for QAQC ({s} standard(s), {b} blank(s), {d} duplicate(s)).", { n: qcNoDepth.standard + qcNoDepth.blank + qcNoDepth.duplicate, s: qcNoDepth.standard, b: qcNoDepth.blank, d: qcNoDepth.duplicate }) : null, // #1661
      methodJoined.size ? tr("Method columns joined (a sample's value from the first column that has one): {list}.", { list: [...methodJoined].map(([sym, m]) => `${sym} +${[...m.values()].reduce((t, n) => t + n, 0).toLocaleString()} (${[...m].map(([h, n]) => `${h} ${n.toLocaleString()}`).join(", ")})`).join("; ") }) : "", // #2328
      methodKept.size ? tr("Other method results kept beside the element's for QAQC > Method pairs: {list}.", { list: [...methodKept].map(([sym, m]) => `${sym}: ${[...m].map(([h, n]) => `${h} ${n.toLocaleString()}`).join(", ")}`).join("; ") }) : "", // #2629
      // #2316 / #2734 — LOI is kept as the field 'LOI' (wt%) when it is ticked; the LOI columns it was not read from are named
      (() => { const loiEl = chosen.find((e) => e.symbol === LOI), took = new Set(loiEl ? [loiEl.header, ...(loiEl.join ? (loiEl.methodCols || []).map((c) => c.header) : [])] : []); const loi = format === "wide" ? (modal.headers || []).filter((h) => isLoiHeader(h) && !took.has(h)) : []; return loi.length ? (loiEl ? tr("Not imported: {cols} (LOI was read from {main}).", { cols: loi.join(", "), main: loiEl.header }) : tr("Not imported: {cols} (loss on ignition: tick LOI in the element list to keep it).", { cols: loi.join(", ") })) : ""; })(),
      overLimitFilled.size ? tr("Over-limit samples filled from the ore-grade column: {list}.", { list: [...overLimitFilled].map(([sym, n]) => { const e = chosen.find((x) => x.symbol === sym); return tr("{symbol} {n} (at {limit} {unit} in \"{header}\", from \"{source}\")", { symbol: sym, n, limit: e.overLimit.limit, unit: e.unit, header: e.header, source: e.overLimit.header }); }).join("; ") }) : null, // #600 / #542
      flagged.size ? tr("Qualifiers from the flag columns: {list} (flagged '<'; the values are kept as the file has them, and the file states no detection limit).", { list: [...flagged].map(([sym, f]) => [f.lo ? tr("{symbol} {n} below detection", { symbol: sym, n: f.lo.toLocaleString() }) : null, f.hi ? tr("{symbol} {n} over range", { symbol: sym, n: f.hi.toLocaleString() }) : null].filter(Boolean).join(", ")).join("; ") }) : null, // #2018
      blankBdl.size ? tr("Empty cells read as below detection: {list}; stored at half the limit and flagged '<'.", { list: [...blankBdl].map(([sym, n]) => { const L = blankLimits.get(sym); return tr(L.basis === "lt" ? "{symbol} {n} at <{limit} (the lab's most common '<' limit in the file)" : "{symbol} {n} at <{limit} (the lowest value reported — no '<' limit in the file)", { symbol: sym, n, limit: L.limit }); }).join("; ") }) : null, // #502
      blankNoLimit.size ? tr("No detection limit could be found for {list} (no '<' values and no reported values), so their empty cells stay not assayed.", { list: [...blankNoLimit].join(", ") }) : null,
      // #510 — same-interval rows in ONE file are kept, not merged: usually field / lab duplicates
      unplaced ? tr("{n} row(s) with no sample ID kept apart.", { n: unplaced }) : null, // #5413
      repeatedInFile ? tr("{n} interval(s) repeat in this file: all are kept; Data QC and Best Intercepts flag them as overlaps.", { n: repeatedInFile }) : null,
      // TASKS.csv #2391 — intervals of this file that overlap another of the same hole, and the column that probably marks the out-of-date ones
      (() => { if (format !== "wide") return null; const o = overlapSummary(allRows, { hole: mapping.hole_id, from: mapping.from, to: mapping.to }, modal.headers || Object.keys(allRows[0] || {})); if (!overlapWorthSaying(o)) return null;
        return o.col ? tr("{n} of the file's {total} interval(s) overlap another in the same hole ({holes} hole(s)); {pct}% have {col} = {value}, which may mark out-of-date rows: the row filter can leave them out.", { n: o.n.toLocaleString(), total: o.total.toLocaleString(), holes: o.holes, pct: Math.round(o.share * 100), col: o.col, value: o.value || "(blank)" })
          : tr("{n} of the file's {total} interval(s) overlap another of the same hole, in {holes} hole(s); no column of the file marks them.", { n: o.n.toLocaleString(), total: o.total.toLocaleString(), holes: o.holes }); })(),
      // TASKS.csv #2498 — what the import met on the way: below-detection cells and their limits, per-cent values over 100, numeric columns
      // it did not read, sample types that are not drill intervals
      ...(() => {
        const f = assayImportFindings({ rows, elements: chosen, unitOf: (s) => existingUnit[s] || importStoreUnit(chosen.find((e) => e.symbol === s) || {}), headers: format === "wide" ? modal.headers || [] : [], used: [...Object.values(mapping || {}), ...Object.values(qcCols || {}), ...extraCols /* #4161: a kept date column is not "not imported" */] /* #2764 — the QC columns (sample id, certificate) are read */, allRows, at: (r) => `${r[mapping.hole_id]} ${r[mapping.from]}-${r[mapping.to]} m` });
        const list = (xs, k, fn) => xs.slice(0, k).map(fn).join(", ") + (xs.length > k ? ", …" : "");
        return [
          // TASKS.csv #3732 — an element whose flag column is read keeps the file's value (said above, with no limit: the file states none, and 2 x the value is a guess); only the
          // others were stored at half a limit, so only they get the limit
          ...((below) => (below.length ? [tr("In all, {n} cell(s) below detection, stored at half the limit and flagged '<': {list}.", { n: below.reduce((t, b) => t + b.n, 0).toLocaleString(), list: list(below, 8, (b) => (b.limit != null ? `${b.symbol} ${b.n.toLocaleString()} (<${b.limit} ${b.unit})` : `${b.symbol} ${b.n.toLocaleString()}`)) })] : []))(f.below.filter((b) => !flagged.has(b.symbol))),
          // TASKS.csv #4157 — plain numbers equal to half a limit the same column states with '<' (said, not flagged), and the '>' cells (stored at the limit, flagged)
          ...((hl) => (hl.length ? [tr("Values at half a '<' limit, unflagged: {list}.", { list: list(hl, 8, (h) => `${h.symbol} ${h.n.toLocaleString()}`) })] : []))(f.halfLimit.filter((h) => !flagged.has(h.symbol))),
          ...((ab) => (ab.length ? [tr("'>' values stored at the limit: {list}.", { list: list(ab, 8, (a) => `${a.symbol} ${a.n.toLocaleString()}`) })] : []))(f.above.filter((a) => !flagged.has(a.symbol))),
          f.over100.length ? tr("Values over 100 % (a total or a unit to check in the file): {list}.", { list: list(f.over100, 6, (o) => tr("{symbol} {n} (up to {max} %, {where})", { symbol: o.symbol, n: o.n.toLocaleString(), max: o.max, where: o.where })) }) : null,
          // TASKS.csv #3729 — a round maximum held by many results: an upper reporting limit whose '>' was lost
          f.ceilings.length ? tr("Results on a round maximum, probably an upper limit whose '>' was lost (the true grade is higher): {list}. Grade statistics can mark them '>'.", { list: list(f.ceilings, 8, (c) => tr("{symbol} {n} at {max} {unit}", { symbol: c.symbol, n: c.n.toLocaleString(), max: c.ceiling.toLocaleString(), unit: c.unit })) }) : null,
          f.notImported.length ? tr("Not imported (numeric, not an element): {cols}. To add one as an assay (AuEq, TREO), import the file again and add it under \"Other numeric columns in this file\".", { cols: f.notImported.join(", ") }) : null, // where to add them: #3923
          // TASKS.csv #3728 — the text columns: kept with each sample, or named as left out
          extraCols.length ? tr("Kept with each sample: {cols} (Grade statistics and Compositing offer them as domains).", { cols: extraCols.join(", ") }) : null,
          extraLeft.length ? tr("Not imported (text): {cols}.", { cols: extraLeft.join(", ") }) : null,
          unknownTypesNote(rows.map((r) => r.sample_type)),
          f.nonDrill.length ? tr("Sample types that are not drill intervals, taken in as rows of their hole: {list}.", { list: f.nonDrill.map(([t, n]) => `${t} ${n.toLocaleString()}`).join(", ") }) : null,
        ];
      })(),
      oxideNotes.size ? tr("Oxide columns: {list}. A grade kept as oxide is read, typed, priced and exported as oxide; one kept as element is in element wt%. Diagrams convert both to oxides.", { list: [...oxideNotes].join(", ") }) : null, // #2487
    ].filter(Boolean);
    // TASKS.csv #4229 (#4194 (11), Kendal review) — the QC file's notice said everything at once (about 150 words): the lines up to about 40 words stay, the rest are behind More
    const { head: extraHead, tail: extraTail } = splitNoticeLines(extra, 60, 40);
    import("../lib/dataQC.js").then(({ importCheckSummary }) => { const msg = importCheckSummary(rows, collars, store.survey, tr("assay rows")); if (msg) setNotices((p) => [...p, msg]); }).catch(() => {}); // TASKS.csv #1268
    setNotices((p) => { const n0 = notice(chosen.length === 1 ? "Loaded {rows} {v} intervals (1 element).{v2}" : "Loaded {rows} {v} intervals ({chosen} elements).{v2}", /* #2201 */ { rows: rows.length, v: modal.isPxrf ? tr("pXRF") : tr("assay"), chosen: chosen.length, v2: extraHead.length ? " " + extraHead.join(" ") : "" }); return [...p, extraTail.length ? { ...n0, more: extraTail.join(" ") } : n0]; });
    const unread = cellsNotRead([...rows, ...unreadRepeats], modal.fileName); // #4678 — its own notice, kept until closed
    if (unread) setNotices((p) => [...p, unread]);
    setAssayModal(null);
  };

  // TASKS.csv #228 — surface geochemistry (soil/rock-chip/stream-sediment/talus-fines) import. Reuses
  // the exact same isElementColumn/inferUnit dedupe-by-symbol logic the wide-format assay path above
  // already uses (see that branch's own TASKS.csv #210 comment for why the dedupe matters) — surface
  // sample lab exports have the same "more than one candidate column per element" problem.
  const handleSurfaceFile = (file) => {
    readSampleTable(file).catch((e) => { setNotices((p) => [...p, tableProblem(file, "read", e)]); return null; }).then((t) => { // #2016
        if (!t) return; // TASKS.csv #444 — shared reader: comma decimals + encoding fallback; #611 big files held as columns
        const note = t.note ? ` ${t.note.trim()}` : ""; // TASKS.csv #284
        if (!t.rows.length) { setNotices((p) => [...p, tableProblem(file, "rows")]); return; }
        if (note) setNotices((p) => [...p, `${file.name}:${note}`]);
        openSurfaceRows(file, t.headers, t.rows); // #611 — a columnar row has no own keys: the headers come from the reader
    });
  };
  // TASKS.csv #1670 (review #1646, Kodiak) — the second workbook of a soil program (field data + lab assays): its columns are added to these
  // rows by sample ID, then the dialog is read again (elements, columns) keeping what was already chosen in it
  const joinSurfaceFile = (file) => {
    const m = surfaceModal;
    if (!m) return;
    const warn = (text) => setSurfaceModal((p) => p && { ...p, joinNote: { warn: true, text } });
    if (!m.mapping.sample_id) { warn(tr("Map the Sample ID column first: the other file's rows are matched to these by it.")); return; }
    parseTableOrWorkbook(file, elementScore, { columnar: true }).then((t) => {
      const aid = guessColumn(t.headers, SURFACE_ID_ALIASES);
      if (!t.rows.length || !aid) { warn(tr("{name} has no sample ID column (sample_id, samp_num, sample number…), so its rows cannot be matched to these.", { name: file.name })); return; }
      const j = joinBySampleId({ headers: m.headers, rows: m.allRows, idCol: m.mapping.sample_id }, { headers: t.headers, rows: t.rows, idCol: aid });
      const text = [
        tr("{name}: {added} column(s) added by sample ID (\"{a}\" = \"{b}\"); {matched} of {rows} samples matched.", { name: file.name, added: j.added.length, a: aid, b: m.mapping.sample_id, matched: j.matched.toLocaleString(), rows: m.allRows.length.toLocaleString() }),
        j.addOnly ? tr("{n} of its sample IDs are not in this file and were left out.", { n: j.addOnly.toLocaleString() }) : "",
        j.filled ? tr("{n} blank cell(s) of the columns both files have were filled from it.", { n: j.filled.toLocaleString() }) : "",
        j.addDuplicates ? tr("{n} sample ID(s) appear more than once in it: the first row of each was used.", { n: j.addDuplicates.toLocaleString() }) : "",
      ].filter(Boolean).join(" ");
      openSurfaceRows(m.file, j.headers, j.rows, { prev: m, joinNote: { warn: j.matched === 0, text } });
    }).catch((e) => { setNotices((p) => [...p, tableProblem(file, "read", e)]); }); // #5286 — the same read error as the table's own
  };
  // the surface-sample import dialog for a table already read: from a file, or rows from a database (#975)
  const openSurfaceRows = (file, headers, data, keep = null) => { // keep: #1670 — { prev: the dialog before a join, joinNote }
        // TASKS.csv #600 (40958Z) — the shared matcher + MX-style names: e_utm / n_utm, elev_m, samp_num, samp_type
        const guess = (aliases) => guessColumn(headers, aliases);
        const mapping = {
          x: surfaceXYColumns(headers, data).x, // #2564: MGA_E / MGA_N too; E / N: #5617
          y: surfaceXYColumns(headers, data).y,
          z: guess(["z", "elevation", "elev", "elev_m", "rl", "elev_dem_m"]) || surfaceXYColumns(headers).z,
          sample_id: guess(SURFACE_ID_ALIASES), // #1670: shared with the join below
          medium: guess(["medium", "sample_medium", "samp_type", "sample_type", "smpl_medium", "sample_typ", "samp_typ", "type"]), // #4152: a dBase field name is cut at ten letters (Sample_Typ)
          qcType: guess(["qc_type", "qctype", "qaqc_type", "qaqc", "sample_class", "qc_code_type", "control_type"]), // TASKS.csv #1794
        };
        // TASKS.csv #1794 (review #1646, Kodiak) — a guessed medium column that holds QC labels (REG / DUP / Control) is the QC type
        if (mapping.medium && looksLikeQcTypeColumn(data.map((r) => r[mapping.medium]), surfaceMediumOf)) { if (!mapping.qcType) mapping.qcType = mapping.medium; mapping.medium = ""; }
        // Bug found live-testing this feature: a bare "y" (northing) header false-positives against
        // isElementColumn as the element symbol Y (yttrium) — same first-token match logic that
        // correctly handles "Ag_XRF_..." also matches a coordinate column that just happens to BE an
        // element symbol. x/y/z/sample_id/medium are excluded from element detection since whichever
        // columns they resolved to are already spoken for by the mapping above, never a real analyte.
        const llCols = !mapping.x && !mapping.y ? lonLatColumns(headers, data) : null; // #1149 — not elements either
        const mappedCols = new Set([...Object.values(mapping).filter(Boolean), ...(llCols ? [llCols.x, llCols.y] : [])]);
        // TASKS.csv #600 — the same column choice as drillhole assays (pickElementColumns): the most complete
        // numeric column per element, over-limit column paired, descriptive columns skipped. The old
        // first-match dedupe took "au_cert_num" (a certificate number) as Au and "v_datum" as vanadium in an
        // MX soil export (ARIS 42648Z).
        // #3217 (surface follow-up) — headers the project already holds open with last time's column and unit, hand-added columns offered again
        const elements = seedFromProject(pickElementColumns(headers.filter((h) => !mappedCols.has(h)), data).map((e) => ({ ...e, mainHeader: e.header, checked: e.n > 0, ...projectKeepsOxide(e, projectUnits) })), surfaceElements, headers).elements; // #1389 — a column with no value in any row stays unticked; projectKeepsOxide: #2957
        // TASKS.csv #600 — a CRS tag column (srid_source / epsg...) with one recognised code pre-fills the Source CRS.
        const crsCol = headers.find((h) => /^(srid(_source)?|source_srid|epsg(_srid)?|source_epsg|crs_epsg)$/i.test(h.trim()));
        const codes = crsCol ? [...new Set(data.map((r) => Number(r[crsCol])).filter((v) => Number.isInteger(v) && v > 0))] : [];
        let sourceEpsg = codes.length === 1 && crsName(codes[0]) ? String(codes[0]) : "";
        let sourceEpsgFrom = sourceEpsg ? crsCol : null;
        const fileEpsg = file?.parsedTable?.sourceEpsg; // #2016 — a shapefile's .prj / a GeoPackage's SRS
        if (!sourceEpsg && fileEpsg && crsName(fileEpsg)) { sourceEpsg = String(fileEpsg); sourceEpsgFrom = OWN_CRS; }
        // TASKS.csv #1149 — no easting / northing, but longitude / latitude columns: mapped, and in WGS 84 unless a CRS column says otherwise
        const ll = !mapping.x && !mapping.y ? lonLatColumns(headers, data) : null;
        if (ll) { mapping.x = ll.x; mapping.y = ll.y; if (!sourceEpsg) { sourceEpsg = String(ll.epsg || 4326) /* #2679 — GDA94 / GDA2020 from the column names (#2166), else WGS 84 */; sourceEpsgFrom = `${ll.x} / ${ll.y}`; } }
        const prev = keep?.prev; // #1670 — after a join: the choices already made in the dialog stand
        setSurfaceModal(prev ? {
          ...prev, headers, allRows: data,
          mapping: { ...mapping, ...Object.fromEntries(Object.entries(prev.mapping).filter(([, v]) => v)) },
          sourceEpsg: prev.sourceEpsg || sourceEpsg, sourceEpsgFrom: prev.sourceEpsg ? prev.sourceEpsgFrom : sourceEpsgFrom,
          elements: [...elements.map((e) => { const o = prev.elements.find((x) => x.symbol === e.symbol); return o ? { ...e, checked: o.checked, unit: o.unit, header: headers.includes(o.header) ? o.header : e.header } : e; }),
            ...prev.elements.filter((o) => !elements.some((e) => e.symbol === o.symbol))],
          joinNote: keep.joinNote,
        } : {
          file, fileName: file.name, headers, allRows: data,
          mapping, sourceEpsg, sourceEpsgFrom,
          defaultMedium: (mapping.medium && commonestMedium(data.map((r) => r[mapping.medium]), SURFACE_MEDIA)) || mediumFromFileName(file?.name) || "soil" /* #3731 — the file's own commonest medium, not a fixed 'soil'; #4152: then what its name says */, elements,
        });
  };

  // TASKS.csv #846 — a public survey's samples for the area (PublicGeochemModal), into the normal surface-sample import:
  // lon / lat (WGS 84; NAD83 / GDA94 differ by about a metre) with the columns already mapped
  const openPublicImport = ({ headers, rows, entry, notes, checked }) => {
    const mapping = { x: "longitude", y: "latitude", z: rows.some((r) => String(r.elevation ?? "").trim() !== "") ? "elevation" : null, sample_id: "sample_id", medium: "medium" };
    const mapped = new Set(["longitude", "latitude", "elevation", "sample_id", "medium"]);
    const elements = seedFromProject(pickElementColumns(headers.filter((h) => !mapped.has(h)), rows).map((e) => ({ ...e, mainHeader: e.header, checked: e.n > 0, ...projectKeepsOxide(e, projectUnits) })), surfaceElements, headers).elements; // #1389 — a column with no value in any row stays unticked; #2957; seeded: #3217
    // a survey's other analyses of an element (Cu by AAS and by ICP-MS) are not sample attributes: only the chosen column is read
    const attrExclude = headers.filter((h) => !mapped.has(h) && isElementColumn(h));
    setPublicOpen(false);
    setSurfaceModal({
      file: null, fileName: entry.name, headers, allRows: rows, mapping, sourceEpsg: entry.sourceEpsg || "4326", sourceEpsgFrom: null, // NURE: NAD27 (#905)
      defaultMedium: "stream sediment", elements, attrExclude,
      publicNote: [tr("Source: {agency}, {name}, under the {licence}. {attribution}", { agency: entry.agency, name: entry.name, licence: entry.licence, attribution: entry.attribution }), ...(checked ? [tr("Catalogue entry last checked {date}.", { date: checked })] : []), ...notes].join(" "), // TASKS.csv #930
    });
  };

  const commitSurfaceImport = async (modal) => {
    const { allRows, mapping, elements, defaultMedium } = modal;
    const chosen = elements.filter((e) => e.checked);
    if (!mapping.x || !mapping.y) { setNotices((p) => [...p, errorNotice(tr("Map the X and Y columns."))]); return; }
    // TASKS.csv #606 — Z is optional: a blank z, or a Z column that is 0 on every row (an MX soil export whose
    // elevation was never filled in), is MISSING, not sea level; the 3D view places those samples on the terrain.
    // #1394 — and a 0 among real elevations well above sea level is missing too (zeroMeansMissing)
    const zeroMissing = !!mapping.z && zeroMeansMissing(allRows.map((r) => num(r[mapping.z])));
    const zOf = (r) => { if (!mapping.z) return null; const v = num(r[mapping.z]); return Number.isFinite(v) && !(v === 0 && zeroMissing) ? v : null; };
    const mediaSet = new Set(SURFACE_MEDIA);
    // TASKS.csv #600 (40958Z) — the words exports use for a medium: an MX rock file says "rock", which used to
    // fall back to the default ("soil"), so every rock sample was labelled soil
    // TASKS.csv #845 — the stream media apart: moss mat, heavy-mineral concentrate, BLEG and water are not active sediment
    // #3731 — mediumAlias (the words above) lives in lib/surfaceMedium.js, with the fallback that follows the file
    const fbWords = new WeakMap(); // the sample object -> the cell's word, for a row that took the fallback medium
    // TASKS.csv #333/#334 — same rules as drillhole assays: negative codes are never grades (-0.005 read as
    // below detection, <= -99 as not assayed), and an element already in the project keeps its unit.
    const existingUnit = Object.fromEntries([...ounceStored(chosen), ...surfaceElements.map((e) => [e.symbol, e.unit])]); // ounceStored: #5532
    const converted = chosen.filter((e) => existingUnit[e.symbol] && existingUnit[e.symbol] !== e.unit);
    // TASKS.csv #3217 (surface follow-up) — a conversion that would put readings over 100 % is refused before anything is written; the dialog stays open
    const badConv = conversionsOver100(allRows, converted);
    if (badConv.length) {
      setNotices((p) => [...p, over100({ file: modal.fileName, list: badConv.map((b) => tr("{header} ({n} value(s), up to {max} {unit})", { header: b.header, n: b.n.toLocaleString(), max: b.max.toLocaleString(), unit: b.unit })).join(", "), units: [...new Set(badConv.map((b) => existingUnit[b.symbol]))] })]);
      return;
    }
    let negBdl = 0, negMissing = 0;
    const overLimitFilled = new Map(); // #600 — as in commitAssayImport
    const suspect = suspectReader((h) => [allRows, h], modal.suspectMode); // TASKS.csv #5568 — codes like 9999, as answered in the dialog
    const svDlCache = new Map(); // #2158 — each column's detection limit, for '<LOD' / BDL and the -1 / -9 codes
    const svDlOf = (h) => { let d = svDlCache.get(h); if (d === undefined) { d = columnDetectionLimit((modal.allRows || []).map((x) => x[h])); svDlCache.set(h, d); } return d; };
    // TASKS.csv #600 — surface samples in another CRS are reprojected into the project CRS like collars are
    // (they used to be stored as-is, so an MX soil file in UTM 10 sat ~400 km from collars reprojected to UTM 9).
    const mineSrc = isMineSource(modal.sourceEpsg), mineT = mineSrc ? mineSourceToProject(project) : null; // #2684 — read on the mine grid
    const fromEpsg = modal.sourceEpsg && !mineSrc ? Number(modal.sourceEpsg) : null;
    let toEpsg = projectTargetEpsg(project) ? Number(project.epsg) : null; // #4160 — null while the CRS is not chosen (project.epsg is the placeholder)
    // #1148 — where the rows are, in case they are in latitude / longitude: the metric CRS for that place is offered, not degrees
    const rowAt = allRows.map((r) => ({ lon: num(r[mapping.x]), lat: num(r[mapping.y]) })).find((q) => Number.isFinite(q.lon) && Number.isFinite(q.lat) && Math.abs(q.lon) <= 180 && Math.abs(q.lat) <= 90) || null;
    // TASKS.csv #1445 (review #1352) — the dialog says 'GeoStrix asks on import' when the project CRS was never chosen, and nothing asked:
    // rocks.csv came in with the project still 'CRS: not set'. Now it asks, as a collar import does, showing where the samples would land
    // (projected coordinates; latitude / longitude goes through the adopt step below, #1148). 'Decide later' imports them as before.
    if (project?.crsSet === false && !project?.localGrid /* #2180 */ && !fromEpsg && !rowAt && !mineSrc /* #2684 */) {
      const pts = allRows.slice(0, 2000).map((r) => ({ x: num(r[mapping.x]), y: num(r[mapping.y]) })).filter((q) => Number.isFinite(q.x) && Number.isFinite(q.y));
      const picked = await requestProjectCrs(tr("These samples' coordinates need the project's coordinate system: choose the one they are in."), pts);
      if (picked === undefined) return; // #5436 taken down
      if (picked) toEpsg = Number(picked);
    }
    const adopted = await askAdoptCrs({ isEmpty: projectIsEmpty && !onLocalGrid(project), currentEpsg: toEpsg, declaredEpsg: fromEpsg, fileName: modal.fileName, at: rowAt || placeIn(fromEpsg, allRows.map((r) => ({ x: num(r[mapping.x]), y: num(r[mapping.y]) }))) /* #5334 */, crsUnset: project?.crsSet === false && !project?.localGrid && toEpsg == null }); // #607; crsUnset: #4160
    if (adopted === undefined) return; // #5436 taken down
    if (adopted) { setEpsg(adopted); toEpsg = adopted; setNotices((p) => [...p, notice("Project CRS set to {v} (EPSG:{adopted}) from {fileName}.", { v: crsName(adopted), adopted, fileName: modal.fileName })]); }
    // TASKS.csv #2320 — a local-grid project: samples in a CRS come into the grid through its tie; with no tie their numbers are kept
    // #5304 — it never ran: it asked for a project CRS first, and a local grid has none (#4160)
    const onto = fromEpsg ? await gridPlacer(project, fromEpsg) : null;
    const doReproject = onto ? !!onto.place : fromEpsg && toEpsg && fromEpsg !== toEpsg;
    let reprojectFailed = 0;
    const allHeaders = modal.headers || Object.keys(allRows[0] || {});
    const parentCol = parentColumn(allHeaders); // TASKS.csv #842
    const attrCols = surfaceAttrColumns(allHeaders, allRows, { ...mapping, parent: parentCol }, elements).filter((h) => !modal.attrExclude?.includes(h)); // TASKS.csv #841; attrExclude: #846
    const sampleDates = surfaceDateReaders(allRows, attrCols); // TASKS.csv #3200 — date columns as ISO dates plus a '<col> year' field, as collars
    const qcRecords = []; // TASKS.csv #842 — rows the sample-type column marks as standard / blank / duplicate
    const flagCols = flagColumns(allHeaders, chosen), flaggedLo = new Map(); // TASKS.csv #2018 — '<el>_flag' = LDL: below detection
    const staySamples = firstOfDuplicatePairs(allRows, surfacePairRow(mapping, parentCol, modal.typeAs, num)), pairFirst = new Map(staySamples.values()); // TASKS.csv #5850
    const mappedRows = allRows.map((r) => {
      const values = {};
      const bdl = []; // TASKS.csv #841 — elements reported below detection (stored at half the limit), for the censored share
      const over = []; // elements reported above the range (">x"): a QC row keeps the mark
      const nd = []; // TASKS.csv #931 — elements a public layer reported as 0 (below detection or not analysed: it does not say), no value
      const notRead = {}; // #4678
      chosen.forEach((e) => {
        const cell = e.symbol === LOI ? readLoiCell(r[e.header]) /* #2957 — a surface sample's LOI by the drill route (#2734 / #2887): negatives kept, -10 no data */ : readAssayCell(r[e.header], "bdl", 0, svDlOf(e.header), 0, modal.minusOne?.[e.symbol] || null); // svDlOf: #2158; minusOne: #5851
        if (cell.kind === "neg_bdl") negBdl++; else if (cell.kind === "neg_missing") negMissing++; // the file's own codes, before the answer
        const c = e.symbol === LOI ? cell : suspect.answered(cell, e.header); // #5568
        if (c.qualifier === ">") over.push(e.symbol);
        if (c.qualifier === "<") bdl.push(e.symbol);
        else if (c.value != null && !c.qualifier && flagCols.has(e.symbol) && flagQualifier(r[flagCols.get(e.symbol)]) === "<") { bdl.push(e.symbol); flaggedLo.set(e.symbol, (flaggedLo.get(e.symbol) || 0) + 1); } // #2018
        if (c.value == null && r.zeroReported?.includes(e.header)) nd.push(e.symbol);
        if (c.kind === "bad_text") notRead[e.symbol] = r[e.header]; // #4678
        const ox = oxideOfHeader(e.header); // TASKS.csv #403
        // TASKS.csv #2627 part 2 — an oxide column kept as the oxide ('% Li2O') or stored as the element, as chosen, the drill import's rule (#2487)
        let v = convertUnit(c.value, ox ? oxideBasisUnit(oxideColumnUnit(e), ox.oxide) : e.unit, existingUnit[e.symbol] || importStoreUnit(e)); // oxideUnit: #2157
        const ol = e.overLimit && e.header === e.mainHeader ? e.overLimit : null;
        if (ol && parseAssayValue(r[e.header]) === ol.limit) {
          const og = parseAssayValue(r[ol.header]);
          if (og != null && Number.isFinite(og)) { v = convertUnit(og, ol.unit, existingUnit[e.symbol] || e.unit); overLimitFilled.set(e.symbol, (overLimitFilled.get(e.symbol) || 0) + 1); }
        }
        if (v != null) values[e.symbol] = v;
      });
      const mediumCell = mapping.medium ? String(r[mapping.medium] ?? "").trim() : "", rawMedium = mediumCell.toLowerCase(); // #3756 (3) — mediumCell: the file's own spelling, for the notice
      const qcCol = mapping.qcType || mapping.medium; // #1794 — the QC-type column when there is one, else the medium column as before
      if (qcCol && !staySamples.has(r) /* #5850 */) { // TASKS.csv #842 — QC inserts are not samples: kept for QA/QC, with or without coordinates
        const rec = qcRecordFromFileRow({ sample_id: mapping.sample_id ? String(r[mapping.sample_id] ?? "").trim() : "", type: String(r[qcCol] ?? "").trim(), as: modal.typeAs?.[String(r[qcCol] ?? "").trim()], medium: mapping.qcType && mapping.medium ? (mediaSet.has(rawMedium) ? rawMedium : mediumAlias(rawMedium)) : null, values, bdl, over, parent_id: parentCol ? String(r[parentCol] ?? "").trim() || null : null, ...surfaceAttrs(r, attrCols) });
        if (rec) { rec.batch = rec.attrs?.[Object.keys(rec.attrs || {}).find((k) => /cert|batch|job|work\s*order/i.test(k))] ?? null; if (modal.fileName) rec.file = modal.fileName; /* #4714 */ qcRecords.push(rec); return null; }
      }
      let x = num(r[mapping.x]), y = num(r[mapping.y]);
      if (mineT && Number.isFinite(x) && Number.isFinite(y)) { const [mx, my] = mineT(x, y); if (Number.isFinite(mx) && Number.isFinite(my)) { x = mx; y = my; } } // #2684
      else if (doReproject && Number.isFinite(x) && Number.isFinite(y)) {
        const p = onto ? onto.place(x, y) : reprojectXY(x, y, fromEpsg, toEpsg); // onto: #2320
        if (p) ({ x, y } = p); else { reprojectFailed++; x = NaN; }
      }
      const sample = {
        sample_id: mapping.sample_id ? String(r[mapping.sample_id] ?? "").trim() : "",
        x, y, z: zOf(r), // #508 / #606 — a blank (or all-zero) z is missing, not sea level
        medium: mediaSet.has(rawMedium) ? rawMedium : (mediumAlias(rawMedium) || defaultMedium), // #600: "rock" -> rock chip
        values,
        ...(bdl.length ? { bdl } : {}),
        ...(nd.length ? { nd } : {}),
        ...(Object.keys(notRead).length ? { notRead } : {}), // #4678
        ...surfaceAttrsDated(r, attrCols, sampleDates.readers), // dates: #3200
      };
      if (mapping.medium && !mediaSet.has(rawMedium) && !mediumAlias(rawMedium)) fbWords.set(sample, mediumCell); // #3731; the file's spelling: #3756 (3)
      return sample;
    });
    // TASKS.csv #1664 (review #1646, Kodiak) — a sample row with no coordinates was dropped with no word (181 Kodiak control rows vanished
    // before #1794 classed them as QC): every one left out is counted in the notice (a reprojection failure is counted on its own)
    let rows = mappedRows.filter((r) => r && Number.isFinite(r.x) && Number.isFinite(r.y));
    // TASKS.csv #2085 — sample ids already in the project under another medium at the same place: update them, or add them anyway, asked
    let twinNote = "";
    const twins = otherMediumTwins(surfaceSamples, rows);
    if (twins.n) {
      const had = Object.entries(twins.media).map(([m, k]) => `${m} (${k})`).join(", "); // TASKS.csv #4256 (11) — 'rock chip (193)', not 'rock chip 193'
      const newMedia = [...new Set([...twins.existing.keys()].map((r) => r.medium))].join(", ");
      const update = await askConfirm(tr("{n} of these sample ids are already in the project at the same positions (within 1 m), as {had}; this import would add them as {media}.", { n: twins.n, had, media: newMedia }) + "\n\n" + tr("OK — update those samples (they keep their medium).") + "\n" + tr("Cancel — choose whether to add them as new samples."));
      if (update === null) return; // #5435 taken down
      if (update) {
        rows = rows.map((r) => (twins.existing.has(r) ? { ...r, medium: twins.existing.get(r) } : r));
        twinNote = tr("{n} sample id(s) matched samples already in the project as {had} at the same positions: those were updated, keeping their medium.", { n: twins.n, had });
      } else if (await askConfirm(tr("Add the {n} sample(s) as {media} anyway? They sit on samples already in the project ({had}). Cancel stops the import.", { n: twins.n, media: newMedia, had }))) {
        twinNote = tr("{n} sample(s) were added as {media} at the positions of samples already in the project as {had}.", { n: twins.n, media: newMedia, had });
      } else { setNotices((p) => [...p, notice("Surface sample import cancelled: nothing was added.")]); return; }
    }
    const noXY = mappedRows.filter((r) => r && !(Number.isFinite(r.x) && Number.isFinite(r.y))).length - reprojectFailed;
    const noZ = rows.filter((r) => r.z == null).length;
    // TASKS.csv #842; #1794, #4714 — a re-import replaces the QC records it already brought instead of doubling them
    const qcMerge = qcRecords.length ? mergeQcRecords(surfaceQc?.records || [], qcRecords, pairFirst) : null;
    if (qcMerge) setSurfaceQc((prev) => ({ ...(prev || emptySurfaceQc()), records: mergeQcRecords(prev?.records || [], qcRecords, pairFirst).records }));
    // TASKS.csv #954 — merged by (sample_id, medium) onto the samples already loaded, not appended. Computed from the
    // current samples (not inside the setter) so the notice can say how many were updated.
    const merged = mergeSurfaceSamples(surfaceSamples, rows);
    setSurfaceSamples(merged.samples);
    setSurfaceElements((prev) => { const merged = new Map(prev.map((e) => [e.symbol, e])); orderElements(chosen, leadFor(rows, chosen)) /* #2032 — the lead first, not the file's column order */.map(keptElement).forEach((e) => { if (!merged.has(e.symbol)) merged.set(e.symbol, oxideOfHeader(e.header) ? { ...e, unit: importStoreUnit(e) } : e); }); return Array.from(merged.values()); }); // #403; oxideUnit: #2157; the chosen basis: #2627
    // TASKS.csv #2565 (review #2486) — the drillhole route says what it did to an oxide column (#2487); this one said nothing: Li2O 1.747 % was
    // stored as Li 0.81 and every '<0.005' soil as a number. Now the oxide conversions and the below-detection cells are named.
    // #2957 — a column kept as its oxide (the project's basis, or as chosen) is named as kept, as the drill notice does (#2487): the notice listed
    // every oxide column as converted to the element, kept ones too
    const surfOxAll = chosen.map((e) => ({ e, ox: oxideOfHeader(e.header) })).filter((x) => x.ox);
    const surfKept = surfOxAll.filter(({ e, ox }) => unitBasis(existingUnit[e.symbol] || importStoreUnit(e)).oxide === ox.oxide);
    const surfOx = surfOxAll.filter((x) => !surfKept.includes(x)).map(({ e, ox }) => `${e.header} → ${ox.symbol} (÷${ox.factor})`);
    const bdlCount = new Map();
    for (const r of rows) for (const s of r.bdl || []) bdlCount.set(s, (bdlCount.get(s) || 0) + 1);
    // #3731 — the rows whose type the app could not read took the fallback medium: counted by the cell's word (a blank cell as 'blank'), in the notice
    const fbCount = new Map();
    // #3756 (3) — counted case-folded, shown as the file spells the word most often ('Composite 3', not 'composite 3')
    const fbSpell = new Map();
    for (const r of rows) if (fbWords.has(r)) { const raw = fbWords.get(r), k = raw.toLowerCase(), sp = fbSpell.get(k) || fbSpell.set(k, new Map()).get(k); sp.set(raw, (sp.get(raw) || 0) + 1); }
    for (const [k, sp] of fbSpell) { const n = [...sp.values()].reduce((a, b) => a + b, 0); fbCount.set(k === "" ? tr("blank") : [...sp].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0], n); }
    const fbTotal = [...fbCount.values()].reduce((a, b) => a + b, 0);
    // TASKS.csv #3869 (#3842) — a sample file that carries a Strike and a Dip says where those readings can go: Surface Geology reads them as outcrop structures
    const sampleStruct = structureRowsFromSamples(rows);
    const extra = [
      suspect.note(), // #5568
      sampleStruct ? tr("{n} sample(s) carry a Strike and a Dip: Geological Mapping > Outcrop structures > 'Add the samples with a strike and dip as structures' reads them as outcrop measurements.", { n: sampleStruct.n.toLocaleString() }) : null,
      fbTotal ? tr("{n} sample(s) took the fallback medium ({medium}) because their type is not one the app reads: {list}.", { n: fbTotal.toLocaleString(), medium: defaultMedium, list: [...fbCount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w, n]) => `${w} ${n.toLocaleString()}`).join(", ") }) : null, // #3731
      surfOx.length ? tr("Oxide columns stored as the element, in element %: {list}. Labels, colours and Identify show the element; the diagrams convert back to oxides.", { list: surfOx.join(", ") }) : null, // #2565
      surfKept.length ? tr("Oxide columns kept as the oxide, as the project stores them: {list}.", { list: surfKept.map(({ e, ox }) => `${e.header} → ${ox.symbol} (% ${ox.oxide})`).join(", ") }) : null, // #2957
      bdlCount.size ? tr("Below detection: {list} (each stored at half its limit and flagged; a label shows it as '<limit').", { list: [...bdlCount].map(([s, n]) => `${s} ${n.toLocaleString()}`).join(", ") }) : null, // #2565
      modal.publicNote || null, // TASKS.csv #846
      mapping.qcType ? unknownTypesNote(allRows.map((r) => r[mapping.qcType]).filter((v) => !modal.typeAs?.[String(v ?? "").trim()])) : null,
      twinNote || null, // #2085
      qcMerge?.replaced ? tr("{n} QC insert(s) were already held from an earlier import and were updated, not added again.", { n: qcMerge.replaced }) : null, // #1794
      merged.updated ? tr("{updated} of them matched samples already in the project by sample id and medium and updated them ({added} added).", { updated: merged.updated, added: merged.added }) : null, // #954
      converted.length ? `Converted ${converted.map((e) => `${e.symbol} ${e.unit} → ${existingUnit[e.symbol]}`).join(", ")} to match the unit already used in this project.` : null,
      negBdl ? `${negBdl} negative value(s) read as below detection.` : null,
      notAssayedNote(negMissing), // #5851: -1 and -9 among them
      flaggedLo.size ? tr("Below detection from the flag columns: {list} (the values kept as the file has them).", { list: [...flaggedLo].map(([sym, n]) => `${sym} ${n.toLocaleString()}`).join(", ") }) : null, // #2018
      overLimitFilled.size ? `Over-limit samples filled from the ore-grade column: ${[...overLimitFilled].map(([sym, n]) => `${sym} ${n}`).join(", ")}.` : null,
      qcRecords.length ? `${qcRecords.length} QC insert(s) (${["standard", "blank", "duplicate"].map((k) => `${qcRecords.filter((q) => q.kind === k).length} ${k}`).join(", ")}) kept apart for Surface QA/QC, not as samples.` : null,
      pairFirst.size ? tr("{n} pair(s) of duplicates name each other: the first listed stayed a sample.", { n: pairFirst.size.toLocaleString() }) : null, // #5850
      noXY > 0 ? tr("{n} row(s) with no easting / northing were left out (not QC inserts: their type was not standard, blank or duplicate).", { n: noXY }) : null, // #1664
      noZ ? `${noZ} sample(s) have no elevation${zeroMissing ? ` (a 0 in the "${mapping.z}" column is read as no elevation)` : ""} — ${store.terrain ? "the 3D view places them on the terrain" : "with no terrain the 3D view draws them flat (at the highest collar on a project drilled from underground, else the median collar) until a terrain is loaded"}.` : null, // no terrain: #2264
      mineSrc ? mineSourceSentence(mineSourceOf(project), toEpsg).trim() : null, // #2684
      onto ? (onto.note(rows.length) + leftOutNote(reprojectFailed)).trim() : doReproject ? `Reprojected from EPSG:${fromEpsg} to the project's EPSG:${toEpsg}${reprojectFailed ? ` (${reprojectFailed} row(s) could not be converted and were skipped)` : ""}.` : null,
    ].filter(Boolean).join(" ");
    if (sampleDates.ambiguous.length) setNotices((p) => [...p, ambiguousDatesText(modal.fileName, sampleDates.ambiguous)]); // #3200, as collars (#3075)
    const back = goBackAfterSurface(); // #3046 (1) — the notice says where the samples are seen
    setNotices((p) => [...p, back ? notice(chosen.length === 1 ? "Loaded {rows} surface samples (1 element): back on the Geological Mapping tab, where they are drawn.{v}" : "Loaded {rows} surface samples ({chosen} elements): back on the Geological Mapping tab, where they are drawn.{v}", { rows: rows.length, chosen: chosen.length, v: extra ? " " + extra : "" })
      : notice(chosen.length === 1 ? "Loaded {rows} surface samples (1 element). Switch to StrixViewer to see them.{v}" : "Loaded {rows} surface samples ({chosen} elements). Switch to StrixViewer to see them.{v}", /* #2201 */ { rows: rows.length, chosen: chosen.length, v: extra ? " " + extra : "" })]);
    const unread = cellsNotRead(rows, modal.fileName, { surface: true }); // #4678
    if (unread) setNotices((p) => [...p, unread]);
    setSurfaceModal(null);
  };

  // TASKS.csv #78 — drag-and-drop as a consistent import method across all data types. Geochem was
  // the one importer left button-only (ViewerModule's CSV importer and GeophysicsModule's CSV/GeoTIFF/
  // GXF importer both already support it) — same file/name-heuristic pattern as GeophysicsModule's
  // dem/srtm/elev heuristic for choosing terrain vs raster drape: a dropped filename containing
  // "pxrf" or "xrf" goes to the pXRF path, everything else defaults to the assay path (matching the
  // button layout's own ordering — "Import assays" is the primary action, pXRF is the secondary one).
  // TASKS.csv #3931 — a drop while a project is coming forward (a tab switch expanding its tables) waits for it, then goes into that project (enqueueLatest: the latest render's queue)
  const enqueueLatest = useLatestCallback((files) => enqueueAssayFiles(files));
  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    // #2016 — a sample shapefile (with its .dbf / .prj / .cpg), GeoPackage or KML too
    const files = SHP_GROUP(Array.from(e.dataTransfer.files || [])).filter((f) => f.name.toLowerCase().endsWith(".csv") || isXlsxName(f.name) || VECTOR_FILE.test(f.name)); // #605
    const skipped = e.dataTransfer.files.length - files.length;
    if (!files.length) { setNotices((p) => [...p, dropRefused(Array.from(e.dataTransfer.files || [], (f) => f.name))]); return; }
    if (skipped) setNotices((p) => [...p, asFailure(notice("{skipped} other file(s) skipped.", { skipped }))]);
    if (store.projectLoading && store.whenProjectLoaded) { setNotices((p) => [...p, notice("The project is still loading: the files are read when it has loaded.")]); store.whenProjectLoaded().then(() => enqueueLatest(files)); return; } // #3931
    enqueueAssayFiles(files); // #1652 — one after another (several at once all opened the one dialog)
  };

  const codeMeaning = (k) => { const d = entryOf(store.codeDictionary?.litho, k)?.desc; return d ? ` (${d})` : ""; }; // TASKS.csv #3292 — the project's own name for a logged code, in the notices
  const runMethod = async (methodKey, altSetup = null, volcanic = null) => { // volcanic: #2352 — the logged codes ticked as volcanic
    const method = GEOCHEM_METHODS[methodKey];
    let els = assayElements; // the assays' elements, with the digestion answered below
    const missing = method.requires.filter((s) => !assaySymSet.has(s)); // the drill assays' elements, not the diagrams' source (#4203)
    // TASKS.csv #4200 — how the assays were digested, asked once (when the file names no method): aqua regia leaves the silicate majors short, so a classifier that writes a layer is confirmed first
    if (!missing.length) {
      const unknown = digestionUnknownFor(els, method.requires);
      if (unknown.length) {
        const how = await askChoice(tr("How were these assays digested?"), DIGESTION_ANSWERS.map(([value, label], i) => ({ label: tr(label), value, primary: i === 0 })));
        if (how == null) return;
        setAssayElements((prev) => prev.map((e) => (unknown.includes(e.symbol) ? { ...e, methods: [how] } : e)));
        els = els.map((e) => (unknown.includes(e.symbol) ? { ...e, methods: [how] } : e));
      }
      const majors = partialMajorsFor(els, method.requires);
      if (majors.length && !await askConfirm(tr("Aqua regia leaves {list} short: the layer would show the digestion, not the rock. Write it anyway?", { list: majors.map(([s]) => s).join(", ") }))) return;
    }
    if (missing.length) { setNotices((p) => [...p, missingElements(tr(method.label), missing)]); return; }
    // TASKS.csv #2352 — a volcanic classifier on a logged project asks first which logged codes are volcanic (14 of Jensen's 19 intervals on
    // the WA uranium sample were tholeiitic basalt on lignite); a code starts ticked only when its name reads as a volcanic rock
    if (method.volcanicOnly && !volcanic && (layers.litho || []).length) {
      const lb = new Map();
      (layers.litho || []).forEach((r) => { if (!lb.has(r.hole_id)) lb.set(r.hole_id, []); lb.get(r.hole_id).push(r); });
      const counts = new Map();
      for (const a of labAssays(assays)) {
        if (classifyQAQCRow(a) !== "regular" || !method.requires.every((s) => a.values?.[s] != null)) continue;
        const c = loggedCodeAt(a, lb) ?? NOT_LOGGED_CODE;
        counts.set(c, (counts.get(c) || 0) + 1);
      }
      if (counts.size) { setVolcModal({ methodKey, codes: [...counts].sort((x, y) => y[1] - x[1]).map(([code, n]) => ({ code, n, meaning: code ? entryOf(store.codeDictionary?.litho, code)?.desc || "" : "" /* #3292 — the project's own name for the code */, volcanic: !!code && !isSedimentaryCode(code) && !!guessProtolith(code) })) }); return; }
    }
    // TASKS.csv #4183 (the #4143 Kendal review) — a volcanic classifier (Jensen, Winchester) on a project with NO lithology logged: nothing says the samples are volcanic rocks, and one click wrote a
    // layer calling 2,486 m of porphyry core "tholeiitic basalt". The logged case asks which codes are volcanic (above); this asks first, as AI / CCPI asks for a protolith. No deposit style is assumed.
    if (method.volcanicOnly && !volcanic && !(layers.litho || []).length && !await askConfirm(tr("No lithology logged: read every sample as volcanic?"))) return;
    // TASKS.csv #503 — the box plot needs its protolith set-up first (dialog), then classifies per sample
    if (methodKey === "alteration_boxplot" && !altSetup) { setAltBoxOpen(true); return; }
    const targetKey = method.target === "litho" ? "litho_gc" : "alt_gc";
    const old = (layers[targetKey] || []).length, layerName = method.target === "litho" ? tr("Lithology (geochem)") : tr("Alteration (geochem)");
    let lithoByHole = null, noProtolith = 0;
    const short = { n: 0, of: new Set() }; // #5873 — samples without a value the classifier needs, and of which elements
    const bdlLeft = {}; // #2501 — element -> samples left out of a ratio classifier (a below-detection operand)
    const sedSkipped = {}; // #1380 — logged code -> samples left out of a volcanic classifier
    if ((altSetup && altSetup.source === "logged") || method.volcanicOnly) {
      lithoByHole = new Map();
      (layers.litho || []).forEach((r) => { if (!lithoByHole.has(r.hole_id)) lithoByHole.set(r.hole_id, []); lithoByHole.get(r.hole_id).push(r); });
    }
    const counts = {};
    const labAll = labAssays(assays), pxrfLeft = assays.length - labAll.length; // #1673 — a classification layer from lab assays only
    const labRows = labAll.filter((a) => classifyQAQCRow(a) === "regular"), qcLeft = labAll.length - labRows.length; // #2027 — a standard or a blank is not a rock to classify (it made zero-length intervals on real holes)
    // TASKS.csv #2028 — 'box from my least-altered samples': fitted to the AI / CCPI of the samples whose logged alteration is one of the codes chosen
    let fitted = null;
    // the logged alteration by hole: the fitted box (#2028) and the AI-up trend's name (#2145) read it
    const altByHole = new Map();
    if (altSetup) (layers.alt || []).forEach((r) => { if (!altByHole.has(r.hole_id)) altByHole.set(r.hole_id, []); altByHole.get(r.hole_id).push(r); });
    const trendRoles = altSetup?.trendRoles && Object.values(altSetup.trendRoles).some(Boolean) ? altSetup.trendRoles : null;
    const trendBasis = { log: 0, chem: 0 }; // #2145 — how each AI-up sample was named
    if (altSetup?.source === FITTED_PROTOLITH) {
      const codes = new Set(altSetup.fitCodes || []);
      const pts = labRows.filter((a) => codes.has(loggedCodeAt(a, altByHole))).map((a) => { const q = DIAGRAMS.boxplot.project(a, assayUnits); return q ? { ai: q.y, ccpi: q.x } : null; }).filter(Boolean);
      fitted = fitLeastAlteredBox(pts);
      if (!fitted) { setNotices((p) => [...p, boxNotFitted(tr(method.label), pts.length, [...codes])]); return; }
    }
    const rows = labRows.map((a) => {
      let opts;
      if (altSetup && fitted) opts = { protolith: FITTED_PROTOLITH, boxes: { ...altSetup.boxes, [FITTED_PROTOLITH]: fitted } }; // #2028
      else if (altSetup) {
        const protolith = protolithForSample(a, { fixed: altSetup.source === "logged" ? null : altSetup.source, lithoByHole, map: altSetup.map });
        if (!protolith) { noProtolith++; return null; }
        opts = { protolith, boxes: altSetup.boxes };
      }
      if (method.volcanicOnly && method.requires.every((el) => a.values?.[el] != null)) { const code = loggedCodeAt(a, lithoByHole); /* #2352: counted only where the classifier could run */ if (volcanic ? !volcanic.has(code ?? NOT_LOGGED_CODE) : isSedimentaryCode(code)) { const k = code || tr("no code logged") /* #2510 */; sedSkipped[k] = (sedSkipped[k] || 0) + 1; return null; } } // #2352: the ticked codes
      if (method.ratio) { const c = censoredOperand(a, method.requires); if (c) { bdlLeft[c] = (bdlLeft[c] || 0) + 1; return null; } } // #2501
      let value = method.classify(a.values, assayUnits, a, opts);
      if (!value) { const no = method.requires.filter((s) => a.values?.[s] == null); if (no.length) { short.n++; no.forEach((s) => short.of.add(s)); } return null; }
      if (value === "SER" && altSetup) { value = nameAiUpTrend(value, trendRoles ? loggedCodeAt(a, altByHole) : null, trendRoles); trendBasis[value === "SER" ? "chem" : "log"]++; } // #2145
      counts[value] = (counts[value] || 0) + 1;
      return { hole_id: a.hole_id, from: a.from, to: a.to, value };
    }).filter(Boolean);
    const runs = mergeClassRuns(rows); // #1513 — touching samples of one class: one interval
    const countList = Object.entries(counts).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${GEOCHEM_LABELS[k] || k} ${n}`).join(", ");
    const protText = noProtolith ? tr(" {noProtolith} sample(s) not classified: no protolith (unmapped lithology code or no logged interval).", { noProtolith }) : "";
    const detail = altSetup ? tr(" {v}.{v2}{v3} Screening level: protolith assumed.", { v: countList, v2: protText, v3: JSON.stringify(altSetup.boxes) === JSON.stringify(PROVISIONAL_ALTERATION_BOXES) ? tr(" Box limits are the PROVISIONAL defaults (not yet checked against Large et al. 2001).") : tr(" Box limits: your edited values.") }) : "";
    const fitText = fitted ? tr(" Least-altered box fitted to the {n} samples logged {codes}: AI {a0}–{a1}, CCPI {c0}–{c1} (5th to 95th percentile).", { n: fitted.n, codes: (altSetup.fitCodes || []).join(", "), a0: fitted.ai[0], a1: fitted.ai[1], c0: fitted.ccpi[0], c1: fitted.ccpi[1] }) : ""; // #2028
    const trendText = trendBasis.log + trendBasis.chem ? (trendBasis.log ? tr(" AI-up trend: {log} sample(s) named potassic or phyllic from the logged alteration, {chem} by geochemistry only (joint name; the Molar K/Al vs Na/Al diagram separates them).", trendBasis) : tr(" AI-up trend: all {chem} sample(s) by geochemistry only (joint name; no logged code is marked potassic or phyllic; the Molar K/Al vs Na/Al diagram separates them).", trendBasis)) : ""; // #2145
    const sedN = Object.values(sedSkipped).reduce((s, n) => s + n, 0);
    const bdlN = Object.values(bdlLeft).reduce((s, n) => s + n, 0); // #2501
    const bdlText = bdlN ? tr(" {n} sample(s) were not classified: a below-detection operand is not a measurement ({list}).", { n: bdlN, list: Object.entries(bdlLeft).sort((x, y) => y[1] - x[1]).map(([k, n]) => tr("{el} below detection in {n}", { el: k, n })).join(", ") }) : "";
    const sedText = sedN && volcanic ? tr(" {n} sample(s) were not classified: their logged codes were not ticked as volcanic ({codes}); this classifier is for volcanic rocks.", { n: sedN, codes: Object.entries(sedSkipped).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k}${codeMeaning(k)} ${n}`).join(", ") }) /* #2352 */ : sedN ? tr(" {n} sample(s) in logged sedimentary or carbonate codes ({codes}) were not classified: this classifier is for volcanic rocks.", { n: sedN, codes: Object.entries(sedSkipped).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k}${codeMeaning(k)} ${n}`).join(", ") }) : "";
    const jensenText = methodKey === "litho_jensen" ? tr(" The classes are a simplified threshold split of the cation ternary, not the published Jensen fields.") : "";
    // TASKS.csv #1380 — replacing a geochem layer asks first (Winchester silently replaced Jensen's); #5873 — once there is something to put in its place: a run that classified nothing emptied it
    if (runs.length && old && !await askConfirm(tr("Replace the {n} intervals already in the {v} layer?", { n: old, v: layerName }))) return;
    if (pxrfLeft) setNotices((p) => [...p, notice("{n} pXRF reading(s) were left out of the classification: it uses lab assays only.", { n: pxrfLeft })]); // #1673
    if (qcLeft) setNotices((p) => [...p, notice("{n} QC insert(s) (standards, blanks, duplicates) were left out of the classification: they are not rock samples.", { n: qcLeft })]); // #2027
    if (!runs.length) {
      const why = protText + (short.n ? tr(" {n} sample(s) miss one of {list}.", { n: short.n, list: [...short.of].join(", ") }) : "") + sedText + bdlText;
      setNotices((p) => [...p, asFailure(notice(old ? "Nothing was classified: the {v} layer is kept.{detail}" : "Nothing was classified.{detail}", { v: layerName, detail: why }))]);
      return;
    }
    replaceLayer(targetKey, runs);
    setNotices((p) => [...p, notice(collars.length ? "Generated {rows} intervals from {n} samples → {v} layer (touching samples of one class are joined).{detail} Switch to StrixViewer to see it." : "Generated {rows} intervals from {n} samples → {v} layer (touching samples of one class are joined).{detail} No collars are loaded, so they cannot be drawn until collars with these hole ids are imported." /* #1800 */, { rows: runs.length, n: rows.length, v: layerName, detail: (fitted ? (countList ? ` ${countList}.` : "") + fitText + tr(" Screening level.") : detail) + trendText + sedText + bdlText + jensenText })]); // fitted: #2028; trendText: #2145; bdlText: #2501
    { const pd = partialDigestionFor(els, method.requires); if (pd.length) setNotices((p) => [...p, notice("Partial digestion: {list}. Classifiers and immobile-element diagrams need a total digestion: four-acid or aqua regia leaves zircon, and aqua regia silicates, undissolved.", { list: pd.map(([s, m]) => `${s} ${m}`).join(", ") })]); } // #1518
  };

  // ---------- exports ----------
  // TASKS.csv #1048 — what the page shows around the diagram goes into the file: the diagram, the sample count, the
  // half-detection-limit rule and a key for the colouring (export text in English)
  // TASKS.csv #1091 — five values along the element ramp (log-spaced when the ramp is), for the on-screen and exported keys
  const elementKey = () => {
    if (!colorRange) return [];
    const { min, max, log } = colorRange;
    return [0, 0.25, 0.5, 0.75, 1].map((t) => { const v = log ? 10 ** (Math.log10(min) + (Math.log10(max) - Math.log10(min)) * t) : min + (max - min) * t; return { v, color: colorForVoxelValue({ stops: colorRange.stops, colorMode: "continuous" }, v) }; });
  };
  const plotFurniture = () => {
    const n = plottedCount; // #1519
    const keyItems = colorMode === "hole" ? [...new Set(plotted.map((a) => a.hole_id))].map((h) => ({ label: String(h), color: holeColors[h] || "#55606e", shape: "dot" }))
      : colorMode === "lithology" ? lithCounts.filter(([k]) => !lithFilter || lithFilter.has(k)).map(([k]) => ({ label: k === NOT_LOGGED ? "no code logged" /* #2510 */ : String(k), color: lithColors[k] || "#b8bec7", shape: "dot" }))
      : colorMode === "element" && colorRange ? elementKey().map(({ v, color }) => ({ label: `${+v.toPrecision(3)} ${colorUnitLabel}`, color, shape: "dot" }))
      : colorMode === "yfield" && yColouring ? yColouring.values.map((v) => ({ label: v, color: yColouring.colours.get(v), shape: "dot" })) /* #3585 */
      : [];
    const keyTitle = colorMode === "yfield" && yColouring ? `${yLayerChoice?.label || "Y layer"} › ${yColouring.field}` /* #3585 */ : colorMode === "hole" ? "Hole" : colorMode === "lithology" ? "Lithology" : colorMode === "element" ? `${colorEl} (${colorRange?.log ? "log" : "linear"} scale)` : "";
    const pdx = partialDigestionFor(dEls, diagram.requires); // #1518 — the warning travels with the exported figure
    return geochemFurniture({ title: diagram.label, caption: (carbonateNote ? `${carbonateNote} ` : "") + (volcanicNote ? `${volcanicNote} ` : "") /* #2911 */ + (anhydrousOn ? `${tr("Major oxides recalculated to 100 % volatile-free.")} ` : "") /* #2942 */ + (pdx.length ? `${diagram.caption} ${tr("Partial digestion: {list}. Classifiers and immobile-element diagrams need a total digestion: four-acid or aqua regia leaves zircon, and aqua regia silicates, undissolved.", { list: pdx.map(([s, m]) => `${s} ${m}`).join(", ") })}` : diagram.caption), plotted: n, total: assays.length, spider: !!diagram.spider, hidden: lithFilter ? assays.length - plotted.length : null, keyTitle, keyItems, date: localDate(), censored: censoredCount }); // #1017 — in lib, tested; censored: #2018
  };
  const exportPlotSVG = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = exportSvgMarkup(svg, { furniture: plotFurniture() }).markup;
    saveFile({ suggestedName: `${diagramId}.svg`, filters: [{ name: "SVG", extensions: ["svg"] }], content: xml });
  };
  const exportPlotPNG = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const { markup: xml, width: fw, height: fh } = exportSvgMarkup(svg, { furniture: plotFurniture() }); // #1048
    const img = new Image();
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1240; canvas.height = Math.round((1240 * fh) / fw); // the figure's own aspect, caption band included
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const b64 = canvas.toDataURL("image/png").split(",")[1];
      saveFile({ suggestedName: `${diagramId}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: b64, encoding: "base64" });
    };
    img.src = url;
  };
  const exportProjectedCSV = () => {
    const rows = diagramExportRows(plotted, diagram, elementUnits); // #1083 — in lib, tested; plotted: #2027 — the samples the diagram shows (QC inserts, the other source and the lithology filter as on screen)
    const csv = withStamp(toExportCsv(rows), stampLines({ tool: `Plot data: ${diagram.label || diagramId}`, version: APP_VERSION, params: [diagram.xLabel ? `x: ${diagram.xLabel}` : "", diagram.yLabel ? `y: ${diagram.yLabel}` : "", `Element units: ${Object.entries(elementUnits || {}).map(([k, v]) => `${k} ${v}`).join(", ")}`] })); // #1212
    saveFile({ suggestedName: `${diagramId}_projected.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: csv });
  };
  const exportAssaysCSV = () => {
    const csv = toExportCsv(assayExportRows(assays, assayElements)); // TASKS.csv #1016 — units, < / > qualifiers and QC columns kept
    saveFile({ suggestedName: "assays.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: csv });
  };

  // TASKS.csv #1682 / #2199 made the Simple ribbon follow the data (surface tools waiting for surface samples, QAQC / Correlation / Compositing
  // joining with drill assays); #3907 (redesign P3) replaced that with a fixed Basic tools list (see the ribbon below).
  const keyNodes = (<>
    {/* TASKS.csv #1519 (review #1497) — 'by hole' and 'by logged lithology' had no key on screen (the export had one) */}
    {!rockKey && (colorMode === "lithology" || (colorMode === "hole" && plottedHoles.length <= KEY_MAX)) && (() => {
      const items = colorMode === "hole" ? plottedHoles.map((h) => [String(h), holeColors[h] || "#55606e"])
        : lithCounts.filter(([k]) => !lithFilter || lithFilter.has(k)).map(([k]) => [k === NOT_LOGGED ? tr("no code logged") /* #2510 */ : String(k), lithColors[k] || "#b8bec7"]);
      return (
        <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, fontSize: "var(--font-size-xs)", color: "#55606e", maxWidth: 520 }}>
          {items.slice(0, KEY_MAX).map(([label, color]) => <span key={label} style={{ display: "flex", alignItems: "center", gap: 2 }}><span style={{ width: 9, height: 9, borderRadius: 5, background: color, border: "1px solid rgba(0,0,0,0.15)" }} />{label}</span>)}
          {items.length > KEY_MAX && <span>{tr("+ {n} more (the exported figure lists them all)", { n: items.length - KEY_MAX })}</span>}
        </span>
      );
    })()}
    {colorMode === "hole" && plottedHoles.length > KEY_MAX && <span style={{ fontSize: "var(--font-size-xs)", color: "#55606e" }}>{tr("{n} holes, one colour each: too many for a key (the exported figure lists them)", { n: plottedHoles.length })}</span>}
  </>);

  return (
    <div
      className="ge-body"
      style={{ width: "100%", border: dragOver ? "2px dashed #4a9be0" : "2px dashed transparent", borderRadius: 8 }}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {/* left panel */}
      <div className="ge-panel" style={{ padding: "16px 14px", width: sidebarWidth }}>
        {/* TASKS.csv #458 — Geochem ribbon: every tool that used to be a button in this sidebar. */}
        {/* TASKS.csv #3907 (redesign P3) — the Basic tools list: Assays, Surface samples, Grade stats, Best intercepts, Plot PNG; every other tool
            is in All tools, whatever the data (it replaces the data-dependent Simple flags of #2199, #2723 and #2031) */}
        <Ribbon label="Geochem tools">
          <RibbonGroup label="Import">
            <RibbonButton icon={Upload} label="Assays" tone="data" title="Import drillhole assays (CSV)" onClick={() => fileRef.current.click()} />
            <RibbonButton advanced icon={Database} label="Database" tone="data" title="Import drillhole assays straight from a database (PostgreSQL or MySQL): a table or a query" onClick={() => setDbOpen(true)} />{/* TASKS.csv #917 */}
            <RibbonButton advanced icon={Beaker} label="pXRF" tone="data" title="Import pXRF readings (CSV)" onClick={() => pxrfRef.current.click()} />
            <RibbonButton advanced /* #3907 (was Simple with assays: #2723) */ icon={FileCheck} label="Lab certificates" tone="data" disabled={!assays.length} disabledReason="Import the drill samples (hole, from, to, sample id) first" title={assays.length ? "Lab certificates (ALS CSV): join them to the drill samples by sample id, check the values, and review GeoStrix's QC-type suggestions for the samples only the lab has (blanks, standards, duplicates)" : "Import the drill samples (hole, from, to, sample id) first — certificates are joined to them by sample id"} onClick={() => certRef.current.click()} />
            <RibbonButton icon={GMapPin} label="Surface samples" tone="data" title="Soil, rock-chip, stream-sediment or talus-fines samples (CSV) — no drillhole needed" onClick={() => surfaceFileRef.current.click()} />
            <RibbonButton advanced /* #3907 (was Simple without drilling only: #2199) */ icon={Globe} label="Public data" tone="data" title="Public geochemistry: government stream-sediment surveys (BC RGS, Australia's NGSA and others) for the project area, with their licences" onClick={() => setPublicOpen(true)} />{/* TASKS.csv #846 */}
          </RibbonGroup>
          <RibbonGroup advanced label="Classify">
            <RibbonButton icon={FlaskConical} label="AI / CCPI" tone="analyse" disabled={!assayElements.length || methodMissing("alteration_boxplot").length > 0} disabledReason={!assayElements.length ? "Import assays first" : needsReason("alteration_boxplot")} /* #2205 — greyed with its reason, not an error after the click */ title="Alteration from geochem (Ishikawa AI / CCPI box plot) — screening level" onClick={() => runMethod("alteration_boxplot")} />
            <RibbonButton icon={GTriangle} label="Winchester" tone="analyse" disabled={!assayElements.length || methodMissing("litho_winchester").length > 0} disabledReason={!assayElements.length ? "Import assays first" : needsReason("litho_winchester")} /* #2205 — greyed with its reason, not an error after the click */ title="Lithology from immobile elements (Winchester & Floyd) — screening level" onClick={() => runMethod("litho_winchester")} />
            <RibbonButton icon={GShapes} label="Jensen" tone="analyse" disabled={!assayElements.length || methodMissing("litho_jensen").length > 0} disabledReason={!assayElements.length ? "Import assays first" : needsReason("litho_jensen")} /* #2205 — greyed with its reason, not an error after the click */ title="Lithology (Jensen cation plot) — screening level" onClick={() => runMethod("litho_jensen")} />
          </RibbonGroup>
          <RibbonGroup advanced /* #3907 (Calc. element was Simple with assays: #2723) */ label="Calculate">
            <RibbonButton icon={Sigma} label="Calc. element" tone="analyse" disabled={!assayElements.length && !surfaceElements.length} disabledReason="Import assays or surface samples first" active={!!calc} title="Add a calculated element from a formula (AI, CCPI, ratios...) — usable everywhere a real element is" onClick={() => setCalc((c) => (c ? null : { name: "", expr: "", unit: "index", msg: null, source: assayElements.length ? "assays" : "surface" }))} />{/* source: TASKS.csv #1799 */}
            <RibbonButton advanced icon={Scale} label="Isocon" tone="analyse" disabled={assayElements.filter((e) => !e.calculated).length < 2} disabledReason={assayElements.length ? "Isocon needs at least two assayed elements, one of them immobile (Al, Ti, Zr)" : "Import assays first"} /* #2197 */ title="Isocon / mass-change calculator" onClick={() => setIsoconOpen(true)} />
          </RibbonGroup>
          <RibbonGroup label="Analyze">
            <RibbonButton advanced /* #3907 (was Simple with two elements: #2199) */ icon={Grid3x3} label="Correlation" tone="analyse" disabled={!assayElements.length && !surfaceElements.length} disabledReason="Import assays or surface samples first" title="Correlation matrix" onClick={() => setCorrOpen(true)} />
            <RibbonButton advanced icon={Radar} label="Anomaly score" tone="analyse" disabled={(assayElements.filter((e) => !e.calculated).length < 3) && (surfaceElements.filter((e) => !e.calculated).length < 3)} disabledReason="Needs at least three assayed elements" title="Robust multivariate anomaly score (MCD distance on log ratios): how unusual each sample's whole composition is" onClick={() => setMcdOpen(true)} />{/* TASKS.csv #1999 */}
            <RibbonButton icon={GBarChart} label="Grade stats" tone="analyse" disabled={!(assayElements.length || surfaceElements.length)} disabledReason="Import assays or surface samples first" title="Grade statistics (assays or surface samples)" onClick={() => setGradeStatsOpen(true)} />
            <RibbonButton advanced icon={Gauge} label="Thresholds" tone="analyse" disabled={!surfaceElements.length && !(assays.length && assayElements.length)} disabledReason="Import surface samples or drill assays first" /* drill: #2196 */ title="Anomaly thresholds for soil and stream-sediment samples, and length-weighted for drill assays, judged within populations" onClick={() => setThresholdsOpen(true)} />{/* TASKS.csv #841 */}
            <RibbonButton advanced icon={MapIcon} label="Plan map" tone="output" disabled={!surfaceSamples.length} disabledReason="Import surface samples first" title="Surface samples in plan, classed by the saved threshold, over a block-model level slice: to Layout or PNG" onClick={() => setPlanMapOpen(true)} />{/* TASKS.csv #1792 / #1864 */}
            <RibbonButton advanced icon={Ruler} label="Level surveys" tone="analyse" disabled={!surfaceElements.length} disabledReason="Import surface samples first" title="Bring one survey's values to another's level (tie samples first), as a new column" onClick={() => setLevellingOpen(true)} />{/* TASKS.csv #1001 */}
            <RibbonButton advanced icon={Group} label="Domains" tone="analyse" disabled={surfaceElements.length < 2} disabledReason="Import surface samples with several elements first" title="Geochemical domains: log-ratio principal components and k-means on the surface samples, written back as a column for the Thresholds populations" onClick={() => setDomainsOpen(true)} />{/* TASKS.csv #852 */}
            <RibbonButton advanced /* #3907 (was Simple with surface data and a terrain: #2031) */ icon={Droplets} label="Catchments" tone="analyse" disabled={!surfaceSamples.length} disabledReason="Import surface samples first" title="Stream-sediment catchments from the terrain: dilution correction (Hawkes), drainage ranking, follow-up reaches" onClick={() => setCatchmentsOpen(true)} />{/* TASKS.csv #845 */}
            <RibbonButton /* Basic tools: TASKS.csv #4042 (was Advanced: #3907, #2199) */ icon={GMapPin} label="Plan survey" tone="data" title="Plan a soil grid or stream-sediment sites, numbered with your QC inserts: GPX, KML, CSV and a printable field sheet" onClick={() => setPlannerOpen(true)} />{/* TASKS.csv #844 */}
            <RibbonButton advanced icon={ShieldCheck} label="QAQC" tone="analyse" disabled={!assayElements.length} disabledReason="Import assays first" title="QAQC: standards, blanks, duplicates" onClick={() => setQaqcOpen(true)} />
            <RibbonButton advanced icon={CheckSquare} label="Surface QAQC" tone="analyse" disabled={!(surfaceSamples.length || surfaceQc?.records?.length)} disabledReason="Import surface samples first" title="QA/QC of soil and stream-sediment programs: lab certificates, your standards, blanks and duplicates, insertion rates per batch" onClick={() => setSurfaceQcOpen(true)} />{/* TASKS.csv #842 */}
            <RibbonButton advanced icon={TerminalSquare} label="SQL" tone="data" disabled={!assayElements.length && !surfaceSamples.length} disabledReason="Import assays or surface samples first" title="SQL workspace" onClick={() => setSqlOpen(true)} />
          </RibbonGroup>
          <RibbonGroup label="Report">
            <RibbonButton icon={BestInterceptsIcon} label="Best intercepts" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Best-intercept report" onClick={() => setBestIntOpen(true)} />
            <RibbonButton advanced icon={GRows} label="Compositing" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Downhole compositing" onClick={() => setCompositingOpen(true)} />
          </RibbonGroup>
          <RibbonGroup label="Export">
            <RibbonButton advanced icon={GSheet} label="Assays CSV" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Assays → CSV" onClick={exportAssaysCSV} />
            <RibbonButton advanced icon={Download} label="Plot data" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Plot data → CSV" onClick={exportProjectedCSV} />
            <RibbonButton icon={GImage} label="Plot PNG" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Plot → PNG" onClick={exportPlotPNG} />
            <RibbonButton advanced icon={PenTool} label="Plot SVG" tone="output" disabled={!assayElements.length} disabledReason="Import assays first" title="Plot → SVG" onClick={exportPlotSVG} />
          </RibbonGroup>
        </Ribbon>
        <input ref={certRef} type="file" accept=".csv" multiple style={{ display: "none" }} onChange={(e) => { handleCertificates(e.target.files); e.target.value = ""; }} />
        <input ref={fileRef} type="file" accept=".csv,.xlsx" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; if (f) handleFile(f, false); e.target.value = ""; }} />
        <input ref={pxrfRef} type="file" accept=".csv,.xlsx" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; if (f) handleFile(f, true); e.target.value = ""; }} />
        <input ref={surfaceFileRef} type="file" multiple accept=".csv,.xlsx,.shp,.dbf,.prj,.cpg,.shx,.zip,.gpkg,.kml,.kmz" /* #2016 */ style={{ display: "none" }} onChange={(e) => { const f = SHP_GROUP(Array.from(e.target.files || []))[0]; if (f) handleSurfaceFile(f); e.target.value = ""; }} />

        {/* TASKS.csv #5779 (group 6, approved as drawn) — a card for the assays and one for the surface samples; with nothing loaded the panel is as it was */}
        {!assays.length && !surfaceSamples.length ? (<>
          <div className="ge-section-label">{tr("Assays & pXRF")}</div>
          <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e", margin: "10px 0 4px" }}>{tr("No assays loaded")}</div>
          <div className="ge-section-label" style={{ marginTop: 14 }}>{tr("Surface samples")}</div>
          <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e", margin: "10px 0 4px" }}>{tr("No surface samples loaded")}</div>
          <div style={{ fontSize: "var(--font-size-xs)", color: "#65717e", marginTop: 2, lineHeight: 1.4 }}>{tr("Or drag a CSV or Excel file anywhere here.")}</div>
        </>) : (<>
          <SideCard data-assays-card="">
            <CardHead title={tr("Assays")}>{assays.length > 0 && <button data-btn-own="" type="button" data-assays-more="" aria-expanded={filesOpen} aria-label={tr("Imported files & elements (remove, basis)")} title={tr("Imported files & elements (remove, basis)")} onClick={() => setFilesOpen((o) => !o)} style={{ background: "none", border: "none", padding: "0 4px", cursor: "pointer", color: "var(--color-text-secondary)", font: "inherit" }}>⋯</button>}</CardHead>
            <div>{assays.length ? (headCounts.qc || headCounts.calc ? headerCounts(headCounts) : tr(assayElements.length === 1 ? "{assays} intervals · 1 element" : "{assays} intervals · {assayElements} elements", { assays: assays.length.toLocaleString(), assayElements: assayElements.length })) : tr("No assays loaded")}{/* #2201 — a singular / plural pair; QC / calculated apart: #2035 */}</div>
            {assays.length > 0 && <div><button type="button" className="gs-btn gs-btn--sm" onClick={() => openDataTable({ source: "assays" })} title={tr("Every assay row as a table: the units in the headings, sort, filter, find")}>{tr("Assay table")}</button></div> /* TASKS.csv #3563 */}
            {/* TASKS.csv #624 — remove what was imported: a whole file, one element, or everything (all undoable) */}
            {filesOpen && assays.length > 0 && <AssayRemovePanel assays={assays} assayElements={assayElements} setAssays={setAssays} setAssayElements={setAssayElements} setNotices={setNotices} colorElement={colorElement} setColorElement={setColorElement} />}
            {staleCalcs.length > 0 && ( /* TASKS.csv #3923 */
              <div role="status" style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--color-warn-text)" }}>
                <span style={{ flex: 1 }}>{tr(staleCalcs.length === 1 ? "The assays changed since {list} was calculated." : "The assays changed since {list} were calculated.", { list: staleCalcs.map((e) => e.symbol).join(", ") })}</span>
                <button type="button" onClick={recalcStale} className="gs-btn gs-btn--sm">{tr("Recalculate")}</button>
              </div>
            )}
            {assayElements.length > 0 && <div>{tr("Classifications are a first pass.")}</div>}
          </SideCard>
          <SideCard data-surface-card="">
            <CardHead title={tr("Surface samples")} />
            <div>{surfaceSamples.length ? tr("{surfaceSamples} samples · {surfaceElements} elements", { surfaceSamples: surfaceSamples.length.toLocaleString(), surfaceElements: surfaceElements.length }) : tr("No surface samples loaded")}
              {mediaCounts.length > 0 && <div data-media-counts="">{mediaCounts.map(([m, n]) => `${m} ${n.toLocaleString()}`).join(" · ")}</div>}</div>
            <SampleGridPanel setNotices={setNotices} />{/* TASKS.csv #1622 — a soil grid */}
          </SideCard>
        </>)}

        {/* TASKS.csv #401 — calculated element form, opened from the ribbon */}
        {calc && (assayElements.length > 0 || surfaceElements.length > 0) && (() => {
          // TASKS.csv #1799 (review #1646, Kodiak) — a soil Cu + Au index is a calculated element on the surface samples
          const onSurface = calc.source === "surface" && surfaceElements.length > 0, calcEls = onSurface ? surfaceElements : assayElements;
          // TASKS.csv #2914 — the presets, with the oxide total built from this project's majors; the oxide names a formula may use
          const oxTotal = onSurface ? null : oxideTotalPreset(assayElements, { majors: majorOxides(assayElements), minMajors: MIN_MAJORS });
          const treo = onSurface ? null : treoPreset(assayElements); // TASKS.csv #3923 — total rare earth oxides from the REEs the project holds
          const presets = [...CALC_PRESETS, ...(oxTotal ? [oxTotal] : []), ...(treo ? [treo] : [])];
          const aliasNames = onSurface ? [] : oxideAliases(assayElements).map((a) => a.name);
          const add = () => {
                    try {
                      if (onSurface) { // #1799 — stored on the surface samples like an imported element: plan map, thresholds, grade stats take it
                        const r = addCalculatedElement(surfaceSamples, surfaceElements, calc.name, calc.expr, calc.unit || "index", { readUnits: presetUnitsFor(calc.preset, calc.expr) || (calc.readPpm ? mixedUnitReads(calc.expr, surfaceElements) : null) /* #3219 */ }); // #2500; presetUnitsFor: #2619
                        setSurfaceSamples(r.assays);
                        setSurfaceElements((prev) => [...prev, calc.eqMeta ? { ...r.element, calculated: { ...r.element.calculated, equivalent: calc.eqMeta } } : r.element]); // equivalent: #3923 — the typed prices and recoveries stay with the element
                        setNotices((p) => [...p, notice("Added calculated element {symbol} = {expr} on {computed} surface sample(s) (range {min}–{max}){v}. The plan map, thresholds, grade stats and correlation can use it. It is not recalculated if the samples are re-imported.", { symbol: r.element.symbol, expr: r.element.calculated.expr, computed: r.computed.toLocaleString(), min: sigFig(r.min), max: sigFig(r.max) /* #3219 — 0.125, not 0.00 */, v: (r.skipped ? tr("; {skipped} sample(s) missing an element in the formula have no value", { skipped: r.skipped.toLocaleString() }) : "") + (r.leftBdl ? tr("; {n} left out: a ratio with a below-detection operand is not a value", { n: r.leftBdl.toLocaleString() }) : "") + (r.flaggedLt ? tr("; {n} flagged below detection ('<'): every element in the formula was", { n: r.flaggedLt.toLocaleString() }) : "") /* #2505 */ + (r.divZero ? tr("; {n} could not be computed from their values (a division by zero, the log or root of a negative number), so no value", { n: r.divZero.toLocaleString() }) : "") /* #3160; #3226 (2) — not only a division */ + (r.mixedUnits ? tr("; divided as stored, though {list} are in different units: tick 'Read these elements in ppm' to compare like with like", { list: r.mixedUnits.map((c) => `${c.sym} (${gradeUnitLabel(c.sym, c.unit)})`).join(", ") }) : "") /* #3219 */ })]);
                        if (calc.eqMeta) setNotices((p) => [...p, notice("Metal equivalent from the prices and recoveries you typed: {text}. Nothing was filled in for you.", { text: calc.eqMeta.text })]); // #3923
                        setCalc(null);
                        return;
                      }
                      const r = addCalculatedElement(assays, assayElements, calc.name, calc.expr, calc.unit || "index", { readUnits: presetUnitsFor(calc.preset, calc.expr) || (calc.readPpm ? mixedUnitReads(calc.expr, assayElements) : null) /* #3219 */ }); // unit: #1749; readUnits: #2500, #2619 (a preset's formula as given)
                      // TASKS.csv #3110 — a NEW element's Add is undone as 'remove it' (no copy of the old table in the history); a symbol some row
                      // already carries (a re-run, or an imported element of that name) keeps the plain snapshot, so an undo never deletes real data
                      if (setAssaysWithInverse && !symbolPresent(assays, r.element.symbol)) setAssaysWithInverse(r.assays, r.element.symbol); else setAssays(r.assays);
                      setAssayElements((prev) => [...prev, calc.eqMeta ? { ...r.element, calculated: { ...r.element.calculated, equivalent: calc.eqMeta } } : r.element]); // equivalent: #3923 — the typed prices and recoveries stay with the element
                      // TASKS.csv #3748 — a formula that reads an element on its half-limit floor (Ag / Au: 8,232 of 9,777 ratios had the silver floor as numerator) says how many rows do
                      const fl = floorInputs(assays, r.element.calculated.expr, assayElements.filter((e) => !e.calculated).map((e) => e.symbol), Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])));
                      setNotices((p) => [...p, notice(collars.length ? "Added calculated element {symbol} = {expr} on {computed} assay interval(s) (range {min}–{max}){v}. It can now be shown downhole, in 3D and on sections like any element. It is not recalculated if assays are re-imported." : "Added calculated element {symbol} = {expr} on {computed} assay interval(s) (range {min}–{max}){v}. Every Geochem tool can use it now; it is drawn downhole once collars are loaded. It is not recalculated if assays are re-imported.", /* #1800 */ { symbol: r.element.symbol, expr: r.element.calculated.expr, computed: r.computed.toLocaleString(), min: sigFig(r.min), max: sigFig(r.max) /* #3219 — 0.125, not 0.00 */, v: (r.skipped ? tr("; {skipped} interval(s) missing an element in the formula have no value", { skipped: r.skipped.toLocaleString() }) : "") + (r.leftBdl ? tr("; {n} left out: a ratio with a below-detection operand is not a value", { n: r.leftBdl.toLocaleString() }) : "") + (r.flaggedLt ? tr("; {n} flagged below detection ('<'): every element in the formula was", { n: r.flaggedLt.toLocaleString() }) : "") /* #2505 */ + (r.divZero ? tr("; {n} could not be computed from their values (a division by zero, the log or root of a negative number), so no value", { n: r.divZero.toLocaleString() }) : "") /* #3160; #3226 (2) — not only a division */ + (r.mixedUnits ? tr("; divided as stored, though {list} are in different units: tick 'Read these elements in ppm' to compare like with like", { list: r.mixedUnits.map((c) => `${c.sym} (${gradeUnitLabel(c.sym, c.unit)})`).join(", ") }) : "") /* #3219 */ + (fl ? tr("; {k} of {n} use a value on the detection floor ({list}): a ratio or product of those is about the detection limit, not the rock", { k: fl.rows.toLocaleString(), n: fl.of.toLocaleString(), list: fl.inputs.map((i) => `${i.symbol} ${i.n.toLocaleString()}`).join(", ") }) : "") /* #3748 */ })]);
                      if (calc.eqMeta) setNotices((p) => [...p, notice("Metal equivalent from the prices and recoveries you typed: {text}. Nothing was filled in for you.", { text: calc.eqMeta.text })]); // #3923
                      setCalc(null);
                    } catch (err) { setCalc((c) => ({ ...c, msg: { ok: false, text: err.message } })); }
          };
          const msgNode = (<>
                {calc.msg && (calc.msg.preset && calc.preset && !presetUnitsFor(calc.preset, calc.expr) /* #2619 — the preset's promise no longer holds */
                  ? <div style={{ color: "var(--color-warn-text)" }}>{tr("The formula was edited, so it is no longer the {label} preset: the elements are read in their stored units ({v}), with no conversion.", { label: tr(calc.preset.label), v: calcEls.filter((e) => new RegExp(`(^|[^A-Za-z0-9_])${e.symbol}(?![A-Za-z0-9_])`).test(calc.expr)).map((e) => `${e.symbol} ${gradeUnitLabel(e.symbol, e.unit)}`).join(", ") /* the formula's own elements */ })}</div>
                  : <div style={{ color: calc.msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-icon-strong)" }}>{calc.msg.text}</div>)}
          </>);
          const field = { height: 30, boxSizing: "border-box", width: "100%", minWidth: 0, fontSize: "var(--font-size-sm)", padding: "3px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" };
          const both = assayElements.length > 0 && surfaceElements.length > 0, mixed = !presetUnitsFor(calc.preset, calc.expr) && mixedUnitReads(calc.expr, calcEls);
          const form = (<>
              <div style={{ display: "grid", gridTemplateColumns: both ? "1fr 1fr" : "1fr", gap: 8 }}>
                {both && <Field label={tr("Data source")}><select value={onSurface ? "surface" : "assays"} onChange={(e) => setCalc((c) => ({ ...c, source: e.target.value, msg: null }))} style={field} aria-label={tr("Data source")}><option value="assays">{diagramId === "xy" ? tr("Drillholes") : tr("Drillhole assays")}</option><option value="surface">{tr("Surface samples")}</option></select></Field>}
                <Field label={tr("Preset")}><select value="" onChange={(e) => { if (e.target.value === "__equivalent") { setCalc((c) => ({ source: c?.source, name: "", expr: "", unit: "index", preset: null, eq: { base: suggestedBase(calcEls, onSurface ? leadFor(surfaceSamples, surfaceElements) : leadFor(assays, assayElements)), rows: {} }, msg: null })); return; } /* #3923 */ const p = presets.find((x) => x.name === e.target.value); if (p) setCalc((c) => ({ source: c?.source, name: freeCalcName(p.name, calcEls) /* #3923 — not the name of an imported column */, expr: p.expr, unit: p.unit || "index" /* an oxide preset: its unit, #2357 */, preset: p, msg: { ok: true, preset: true, text: `${tr(p.label)}. ${tr(p.unitNote)}.${p.units ? " " + tr("Read in {list}, converted from the stored units where they differ.", { list: Object.entries(p.units).map(([s, u]) => `${s} ${u}`).join(", ") }) : ""}` } })); }} /* preset / units: #2500 */ style={{ ...field, width: "100%" }} aria-label={tr("Preset")}>
                  <option value="">{tr("Preset…")}</option>
                  <option value="__equivalent">{tr("Metal equivalent…")}</option>
                  {presets.map((p) => <option key={p.name} value={p.name} disabled={!p.needs.every((s) => calcEls.some((e) => e.symbol === s))}>{tr(p.label)}{p.needs.every((s) => calcEls.some((e) => e.symbol === s)) ? "" : tr(" — needs {list}", { list: p.needs.join(", ") })}</option>)}
                </select></Field>
              </div>
                {calc.eq && <EquivalentBuilder elements={calcEls} eq={calc.eq} result={equivalentFromInputs(calc.eq, calcEls)} onChange={(next) => { const d = equivalentFromInputs(next, calcEls); setCalc((c) => ({ ...c, eq: next, eqMeta: d.ready ? d.meta : null, ...(d.ready ? { expr: d.expr, unit: d.unit, name: c.nameTouched ? c.name : freeCalcName(d.name, calcEls), preset: null, msg: null } : { expr: "" }) })); }} />}{/* TASKS.csv #3923 */}
                <Field label={tr("Formula")}><textarea value={calc.expr} onChange={(e) => setCalc((c) => ({ ...c, expr: e.target.value, eqMeta: null }))} rows={3} placeholder={tr("Formula, e.g. 100*Zn/(Zn+Pb)")} aria-label={tr("Calculated element formula")} style={{ ...field, height: "auto", fontFamily: "monospace", width: "100%" }} /></Field>
            {msgNode}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <Field label={tr("Name")}><input value={calc.name} onChange={(e) => setCalc((c) => ({ ...c, name: e.target.value, nameTouched: true }))} placeholder={tr("Name, e.g. AI")} aria-label={tr("Calculated element name")} style={{ ...field, width: "100%" }} /></Field>
                {/* TASKS.csv #1749 (review #1645, Copley) — a metal-equivalent (CuEq, AuEq) is a grade, not an index: with a grade unit it is a grade (the pit shell stays behind Mine Design, #4286) */}
                <Field label={tr("Unit")}><select value={calc.unit || "index"} onChange={(e) => setCalc((c) => ({ ...c, unit: e.target.value }))} style={field} aria-label={tr("Unit of the calculated element")} title={tr("An index has no unit. A metal-equivalent (CuEq, AuEq) takes % or g/t.")}>{[...new Set(["index", "%", "g/t", "ppm", "ppb", ...((calc.source === "surface" ? surfaceElements : assayElements).map((e) => e.unit).filter((u) => u && unitBasis(u).oxide)) /* #3160 — the oxide units the project stores */, ...(calc.unit ? [calc.unit] : [])])].map((u) => <option key={u} value={u}>{u === "index" ? tr("index (no unit)") : u}</option>)}</select></Field>
              </div>
            <AdvancedFold data-fine-tune="calc" open={!!mixed} summary={tr("Fine-tune… (units, oxide names)")}>{/* opens by itself for the units question */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {mixed && ( /* TASKS.csv #3219 — a ratio of elements stored in different units */
                  <label style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-warn-text)" }}><input type="checkbox" checked={!!calc.readPpm} onChange={(e) => setCalc((c) => ({ ...c, readPpm: e.target.checked }))} />{tr("Read these elements in ppm: the formula divides elements stored in different units ({list})", { list: Object.keys(mixed).map((sym) => `${sym} ${(calcEls.find((e) => e.symbol === sym) || {}).unit || ""}`).join(", ") })}</label>
                )}
                {aliasNames.length > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Oxide names work too: {list}.",{ list: aliasNames.slice(0, 12).join(", ") + (aliasNames.length > 12 ? " …" : "") })}</div>}{/* #2914 */}
                <div style={{ color: "var(--color-text-muted)" }}>{tr("Read in stored units ({v}{v2}). A row missing an element gets no value.",{ v: calcEls.slice(0, 6).map((e) => `${e.symbol} ${gradeUnitLabel(e.symbol, e.unit)}`).join(", "), v2: calcEls.length > 6 ? ", …" : "" })}</div>
              </div>
            </AdvancedFold>
          </>);
          return (
            <SideCard data-calc-form="">
              <CardHead title={tr("Calculated element")} page="calc-element" onClose={() => setCalc(null)} />
              {form}
              <button type="button" className="gs-btn gs-btn--primary" data-calc-add="" onClick={add}>{tr("Add")}</button>
            </SideCard>
          );
        })()}

        {/* TASKS.csv #298 — this module has no floating toast of its own (unlike the 3D View), so this
            list is the ONLY surface a setNotices() message appears on while the user is in Geochem —
            which made every one of those messages completely silent to a screen reader. It's the live
            region here, rather than merely labelled as it is in ViewerModule (where the toast already
            announces and a second live region would double up). aria-live is on a wrapper that always
            renders, so the region exists before the first message lands — a live region inserted at
            the same moment as its text is routinely missed. */}
        <div aria-live="polite" aria-relevant="additions text" aria-label={tr("Import and analysis messages")}>
          {notices.length > 0 && (
            // TASKS.csv #729 — #390's severity and #384's contrast here too: a failure gets an icon and the danger
            // colour, the rest the caption grey (4.98:1, was #7b8794 at 3.66:1); the newest message is bold.
            <div ref={noticeBox} data-notice-box="" style={{ marginTop: 16, padding: "8px 10px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-xs)", color: "var(--color-text-caption)", lineHeight: 1.5, maxHeight: 160, overflowY: "auto" }}>
              {notices.filter((n, i, a) => i === 0 || noticeText(n) !== noticeText(a[i - 1])).slice(-6).map((n, i, shown) => { /* #1223 — one repeated message, once */
                const last = i === shown.length - 1 ? { fontWeight: 600 } : null;
                return noticeLevel(n) === "error"
                  ? <div key={i} style={{ marginBottom: 4, color: "var(--color-danger-fg)", display: "flex", gap: 5, alignItems: "flex-start", ...last }}><AlertTriangle size={12} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} /><span><span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>{tr("Error:")}{" "}</span>{noticeText(n)}{n?.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold>}{/* TASKS.csv #5214 — the details behind More */}</span></div>
                  : <div key={i} style={{ marginBottom: 4, ...last }}>{noticeText(n)}{n?.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold>}</div>; // #5372: an import summary's tail (rows skipped, values replaced) was never drawn
              })}
            </div>
          )}
        </div>
      </div>

      <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      {/* main plot area */}
      <div ref={mainRef} className="ge-main" style={{ display: "flex", flexDirection: "column", padding: 20, overflow: "auto" }}>
        <div style={{ display: "flex", alignItems: diagramId === "xy" ? "flex-end" : "center", gap: diagramId === "xy" ? 8 : 10, marginBottom: 10, flexWrap: "wrap" }}>
          {assayElements.length > 0 && surfaceElements.length > 0 && surfaceSamples.length > 0 && ( /* TASKS.csv #4203 — the diagrams' samples: as Grade stats' Data source */
            headed(tr("Data"), <select aria-label={tr("Data source")} title={tr("Classification layers always use the drill assays.")} value={diagSurface ? "surface" : "assays"} onChange={(e) => setDiagSource(e.target.value)} style={xyWide(100) || selectStyle}>
              <option value="assays">{diagramId === "xy" ? tr("Drillholes") : tr("Drillhole assays")}</option>
              <option value="surface">{tr("Surface samples")}</option>
            </select>)
          )}
          {diagSurface && rockFields.length > 1 && <select aria-label={tr("Rock code")} value={rockField} onChange={(e) => setRockField(e.target.value)} style={selectStyle}>{rockFields.map((f) => <option key={f} value={f}>{f}</option>)}</select>}
          {headed(tr("Plot"), <select aria-label={tr("Diagram")} value={diagramId} onChange={(e) => setDiagramId(e.target.value)} style={xyWide(118) || { ...selectStyle, maxWidth: 240 }}>
            {[...Object.values(ALL_DIAGRAMS), XY_ENTRY, TERNARY_ENTRY /* #3051 */].map((d) => <option key={d.id} value={d.id}>{diagramId === "xy" && d.id === "xy" ? tr("X–Y scatter") : tr(d.label)}</option>)}
          </select>)}
          {diagramId === "xy" && ( /* TASKS.csv #1678 — the scatter's two axes */
            <>
              {[["X", xyKeyX, setXyX], ["Y", xyKeyY, setXyY]].map(([axis, value, set]) => (
                <label key={axis} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{axis}
                  <select aria-label={tr("{axis} axis", { axis })} value={value} onChange={(e) => set(e.target.value)} style={xyWide(96)}>
                    {!value && <option value="">{tr("— choose —")}</option>}{/* #2193 */}
                    <optgroup label={tr("Elements")}>{dEls.map((e) => { const none = xyEmptyElements.has(e.symbol), name = e.unit ? `${e.symbol} (${gradeUnitLabel(e.symbol, e.unit)})` : e.symbol; return <option key={e.symbol} value={`el:${e.symbol}`} disabled={none && value !== `el:${e.symbol}`}>{none ? tr("{name} — no value in these samples", { name }) : name}</option>; })}</optgroup>{/* none: #2719 */}
                    {xyChoices.length > 0 && <optgroup label={tr("Downhole logs and custom fields (at each sample's depth)")}>{xyChoices.map((c) => <option key={c.key} value={c.key}>{c.unit && c.unit !== "as logged" && !String(c.label).includes(`(${c.unitLabel || c.unit})`) ? `${sourceLabel(c)} (${c.unitLabel || c.unit})` : sourceLabel(c) /* #3564 — one name and one unit for a log wherever it is listed */}</option>)}</optgroup>}
                  </select>
                </label>
              ))}
              <div style={{ order: 9, flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 6 }} role="status" title={!xyStat ? undefined : xyStat.ratioOk ? (tr("n {n} · Spearman {r} · median Y / X {m} · length-weighted Y / X {w}", { n: fmtNum(xyStat.n), r: Number.isFinite(xyStat.r) ? xyStat.r.toFixed(2) : "—", m: Number.isFinite(xyStat.medianRatio) ? axisFig(xyStat.medianRatio) : "—", w: Number.isFinite(xyStat.weightedRatio) ? axisFig(xyStat.weightedRatio) : "—" /* TASKS.csv #3293 — 1570, not 1.57e+3 */ })) + (xyStat.inPpm ? ` ${tr("(ratios in ppm / ppm: the two axes are stored in different units)")}` : "" /* #3219 */) : (tr("n {n} · Spearman {r} · median Y {m} · mean Y {w}", { n: fmtNum(xyStat.n), r: Number.isFinite(xyStat.r) ? xyStat.r.toFixed(2) : "—", m: Number.isFinite(xyStat.medianY) ? +xyStat.medianY.toPrecision(4) : "—", w: Number.isFinite(xyStat.meanY) ? +xyStat.meanY.toPrecision(4) : "—" }))}>{/* #5706: the numbers as short chips; the whole line on hover */}
              {xyStat && <span className="ge-stat">n <b>{fmtNum(xyStat.n)}</b></span>}
              {xyStat && <span className="ge-stat">Spearman <b>{Number.isFinite(xyStat.r) ? xyStat.r.toFixed(2) : "—"}</b></span>}
              {xyStat?.ratioOk && <span className="ge-stat">Y / X <b>{Number.isFinite(xyStat.weightedRatio) ? axisFig(xyStat.weightedRatio) : "—"}</b>{xyStat.inPpm ? " (ppm)" : ""}</span>}
              {xyStat && !xyStat.ratioOk && <span className="ge-stat">{tr("Median")} Y <b>{Number.isFinite(xyStat.medianY) ? +xyStat.medianY.toPrecision(4) : "—"}</b></span>}
              {xyFit && xyStat?.fit && <span className="ge-stat" >{tr("Fit: Y = {a} × X {sign} {b} · r² {r2} · n {n}", { a: +xyStat.fit.slope.toPrecision(4), sign: xyStat.fit.intercept < 0 ? "−" : "+", b: +Math.abs(xyStat.fit.intercept).toPrecision(4), r2: xyStat.fit.r2.toFixed(3), n: xyStat.fit.n.toLocaleString() })}</span>}
              {censoredStat > 0 && <span className="ge-stat" title={tr(censoredStat === 1 ? "1 of them holds a below-detection value ('<'), plotted at half the detection limit or the file's stored value." : "{n} of them hold a below-detection value ('<'), plotted at half the detection limit or the file's stored value.", { n: censoredStat.toLocaleString() })}>○ {tr("Below detection")} <b>{fmtNum(censoredStat)}</b></span>}
              </div>
            </>
          )}
          {diagramId === "ternary" && ( /* TASKS.csv #3051 — the three corners and their factors */
            <>
              {[tr("Top"), tr("Bottom left"), tr("Bottom right")].map((corner, i) => (
                <label key={i} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }}>{corner}
                  <select aria-label={tr("{corner} corner", { corner })} value={ternKeysNow[i]} onChange={(e) => setTernKeys(ternKeysNow.map((k, j) => (j === i ? e.target.value : k)))} style={{ ...selectStyle, padding: "5px 8px", maxWidth: 180 }}>
                    {!ternKeysNow[i] && <option value="">{tr("— choose —")}</option>}
                    <optgroup label={tr("Elements")}>{dEls.map((e) => <option key={e.symbol} value={`el:${e.symbol}`}>{e.unit ? `${e.symbol} (${gradeUnitLabel(e.symbol, e.unit)})` : e.symbol}</option>)}</optgroup>
                    {xyChoices.length > 0 && <optgroup label={tr("Downhole logs and custom fields (at each sample's depth)")}>{xyChoices.map((c) => <option key={c.key} value={c.key}>{c.unit && c.unit !== "as logged" && !String(c.label).includes(`(${c.unitLabel || c.unit})`) ? `${sourceLabel(c)} (${c.unitLabel || c.unit})` : sourceLabel(c) /* #3564 — one name and one unit for a log wherever it is listed */}</option>)}</optgroup>}
                  </select>
                  <span aria-hidden="true">×</span><NumberInput allowEmpty min="0" value={ternK?.[i] ?? "1"} onChange={(v) => setTernK([0, 1, 2].map((j) => (j === i ? (v == null ? "" : String(v)) : ternK?.[j] ?? "1")))} aria-label={tr("{corner} factor", { corner })} title={tr("A factor for this corner (0.01 for Ti/100, 3 for Y×3)")} style={{ ...selectStyle, width: 58, padding: "4px 6px" }} />
                </label>
              ))}
            </>
          )}
          {anhMajors.length >= MIN_MAJORS && !(ALL_DIAGRAMS[diagramId]?.spider) && diagramId !== "xy" && ( /* TASKS.csv #2942 — volatile-free majors */
            <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Scales major oxides to sum to 100 % (loss on ignition left out), as for TAS. Samples missing one are left out; ratios do not change.")}><input type="checkbox" checked={anhydrousOn} onChange={(e) => setAnhydrous(e.target.checked)} />{tr("Majors to 100 % volatile-free")}</label>
          )}
          {hasPxrf && !diagSurface && ( /* TASKS.csv #1673 — which rows the plot uses; a surface sample has no such split */
            <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Portable XRF readings are screening numbers (zero-length points, 'not detected' zeros, bad readings), plotted apart from the lab assays unless you choose both.")}>{tr("Samples:")}<select aria-label={tr("Samples plotted")} value={plotSource} onChange={(e) => setPlotSource(e.target.value)} style={{ ...selectStyle, padding: "5px 8px" }}>
              <option value="lab">{tr("Lab assays")}</option><option value="pxrf">{tr("pXRF readings (screening)")}</option><option value="both">{tr("Lab + pXRF")}</option>
            </select></div>
          )}
          {qcInSource > 0 && ( /* TASKS.csv #2027 */
            <label style={{ display: "flex", gap: 5, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e", cursor: "pointer" }} title={tr("Standards, blanks and duplicates are left out of the diagrams, as in the grade tools. Tick to plot them.")}>
              <input type="checkbox" checked={!!plotQc} onChange={(e) => setPlotQc(e.target.checked)} />{tr("Plot the {n} QC insert(s)", { n: qcInSource.toLocaleString() })}
            </label>
          )}
          {diagramId === "xy" && (<>
              {/* #5706: the settings changed now and then are behind Options; the two axes and the colour stay in view */}
              <details data-xy-options="" style={{ position: "relative", order: 5, marginInlineStart: "auto" }} onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.open = false; }}>
              <summary className="gs-btn gs-btn--sm" style={{ listStyle: "none", cursor: "pointer" }}>{tr("Options")} ▾</summary>
              <div style={{ position: "absolute", top: "100%", insetInlineEnd: 0, marginTop: 4, zIndex: 21, display: "flex", flexDirection: "column", gap: 8, width: 280, padding: 10, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.15)" }}>
              {[["X", xyScaleX, setXyScaleX], ["Y", xyScaleY, setXyScaleY]].map(([axis, value, set]) => ( /* TASKS.csv #3585 — log / linear per axis: a grade axis went log whenever its values spanned a decade, with nothing to turn it off */
                <label key={`scale${axis}`} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }}>{tr("{axis} scale", { axis })}
                  <select aria-label={tr("{axis} axis scale", { axis })} value={value} onChange={(e) => set(e.target.value)} style={{ ...selectStyle, padding: "5px 8px" }}>
                    {AXIS_SCALES.map((k) => <option key={k} value={k}>{k === "auto" ? tr("auto") : k === "log" ? tr("log") : tr("linear")}</option>)}
                  </select>
                </label>
              ))}
              {/* TASKS.csv #2353 — a 1:1 line and the numbers a log-against-assay check reads */}
              <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }}><input type="checkbox" checked={!!xyOne} onChange={(e) => setXyOne(e.target.checked)} />{tr("1:1 line")}</label>
              <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }}>{tr("Statistics where X ≥")}<NumberInput allowEmpty value={xyMin} onChange={(v) => setXyMin(v == null ? "" : String(v))} aria-label={tr("Statistics where X is at least")} style={{ ...selectStyle, width: 80, padding: "4px 6px" }} /></label>
              <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("A least-squares line of Y on X over the samples counted below (X ≥ the value typed), with its equation and r²")}><input type="checkbox" checked={!!xyFit} onChange={(e) => setXyFit(e.target.checked)} />{tr("Fit line")}</label>{/* #3577 */}
              {anhMajors.length >= MIN_MAJORS && <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Scales major oxides to sum to 100 % (loss on ignition left out), as for TAS. Samples missing one are left out; ratios do not change.")}><input type="checkbox" checked={anhydrousOn} onChange={(e) => setAnhydrous(e.target.checked)} />{tr("Majors to 100 % volatile-free")}</label>}
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr(diagram.caption)}</div>
              </div>
              </details>
              <button type="button" className="gs-btn gs-btn--sm" style={{ order: 6 }} aria-label={tr("Help")} title={tr("Help")} onClick={() => openHelp("diagrams")}>?</button>
          </>)}
          <div style={{ display: "flex", flexDirection: diagramId === "xy" ? "column" : "row", gap: diagramId === "xy" ? 2 : 6, alignItems: diagramId === "xy" ? "flex-start" : "center", fontSize: diagramId === "xy" ? "var(--font-size-xs)" : "var(--font-size-sm)", color: diagramId === "xy" ? "var(--color-text-muted)" : "#55606e" }}>{diagramId === "xy" ? tr("Colour") : tr("Colour:")}<select aria-label={tr("Colour by")} value={colorMode} onChange={(e) => setColorMode(e.target.value)} style={xyWide(88) || { ...selectStyle, padding: "5px 8px" }}>
              <option value="hole">{diagramId === "xy" ? tr("Hole") : tr("by hole")}</option>
              <option value="element">{diagramId === "xy" ? tr("Element") : tr("by element")}</option>
              <option value="lithology" disabled={!hasLithLog}>{diagramId === "xy" ? tr("Rock") : tr("by logged lithology")}</option>
              <option value="yfield" disabled={!yFields.length}>{tr("by a field of the Y layer")}</option>{/* TASKS.csv #3585 */}
              <option value="uniform">{tr("uniform")}</option>
            </select>
            {colorMode === "yfield" && yFields.length > 0 && (
              <select aria-label={tr("Y layer field to colour by")} value={yFieldName} onChange={(e) => setColorField(e.target.value)} style={{ ...selectStyle, padding: "5px 8px" }}>
                {yFields.map((f) => <option key={f.field} value={f.field}>{f.field}</option>)}
              </select>
            )}
            {colorMode === "yfield" && yColouring && (
              <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: "var(--font-size-xs)", color: "#55606e" }}>
                {yColouring.values.map((v) => <span key={v} style={{ display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 9, height: 9, borderRadius: 5, background: yColouring.colours.get(v), border: "1px solid rgba(0,0,0,0.15)" }} />{v}</span>)}
              </span>
            )}
            {colorMode === "element" && (
              <select value={colorEl || ""} onChange={(e) => setColorElement(e.target.value)} style={{ ...selectStyle, padding: "5px 8px" }}>
                {dEls.map((el) => <option key={el.symbol} value={el.symbol}>{el.symbol}</option>)}
              </select>
            )}
            {/* TASKS.csv #1091 — the ramp's key: five values, log-spaced when the ramp is */}
            {colorMode === "element" && colorRange && (
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", color: "#55606e" }} title={colorRange.log ? tr("Log scale: the values span two decades or more") : tr("Linear scale")}>
                {elementKey().map(({ v, color }, i) => <span key={i} style={{ display: "flex", alignItems: "center", gap: 2 }}><span style={{ width: 9, height: 9, borderRadius: 5, background: color, border: "1px solid rgba(0,0,0,0.15)" }} />{+v.toPrecision(2)}</span>)}
                <span>{tr("{unit} ({v})", { unit: colorUnitLabel, v: colorRange.log ? tr("log") : tr("linear") })}</span>
              </span>
            )}
            {diagramId !== "xy" && keyNodes}
          </div>
          {diagramId === "xy" && <div style={{ order: 8, flexBasis: "100%" }}>{keyNodes}</div>}{/* #5706: a hole key has its own line; the row of choices stays one row */}
          {/* TASKS.csv #619 — filter by logged lithology (the 3D View's lithology log, matched by largest overlap) */}
          <div data-lith-menu="" style={{ position: "relative", display: diagSurface && !rockField ? "none" : "flex" /* TASKS.csv #4295: surface samples with no text column have no code to filter by */, gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "#55606e", ...(rockKey || (diagramId === "xy" && !hasLithLog) ? { display: "none" } : null) /* #5706: the key beside the plot filters; no greyed menu without a log */ }}>{tr("Lithology:")}<button type="button" onClick={() => setLithMenuOpen((o) => !o)} disabled={!hasLithLog || !assays.length} aria-expanded={lithMenuOpen} aria-haspopup="true"
              title={hasLithLog ? tr("Plot only samples from the chosen logged lithologies") : tr("Load a lithology log in StrixViewer to filter by it")}
              className="gs-btn gs-btn--sm" style={{ padding: "5px 8px", cursor: hasLithLog ? "pointer" : "not-allowed", opacity: hasLithLog ? 1 : 0.55 }}>
              {!hasLithLog ? tr("no log loaded") : !lithFilter ? tr("all ({lithCounts})", { lithCounts: lithCounts.length }) : tr("{size} of {lithCounts} selected", { size: lithFilter.size, lithCounts: lithCounts.length })} ▾
            </button>
            {lithMenuOpen && hasLithLog && (
              <>
                <div style={{ position: "fixed", inset: 0, zIndex: 20 }} onClick={() => setLithMenuOpen(false)} />
                <div role="menu" onKeyDown={(e) => { if (e.key === "Escape") setLithMenuOpen(false); }} style={{ position: "absolute", top: "100%", left: 0, marginTop: 4, zIndex: 21, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.15)", padding: 8, minWidth: 220, maxHeight: 360, overflowY: "auto" }}>
                  <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                    <button type="button" onClick={() => setLithFilter(null)} className="gs-btn gs-btn--sm" style={{ padding: "3px 8px" }}>{tr("All")}</button>
                    <button type="button" onClick={() => setLithFilter(new Set())} className="gs-btn gs-btn--sm" style={{ padding: "3px 8px" }}>{tr("None")}</button>
                  </div>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6, maxWidth: 260, lineHeight: 1.4 }}>{tr("Counts every sample of the chosen source; a sample takes the code it overlaps most.")}</div>{/* TASKS.csv #2752 */}
                  {lithCounts.map(([code, n]) => {
                    const on = !lithFilter || lithFilter.has(code);
                    const toggle = () => setLithFilter((prev) => { const next = new Set(prev || lithCounts.map(([k]) => k)); if (next.has(code)) next.delete(code); else next.add(code); return next.size === lithCounts.length ? null : next; });
                    return (
                      <label key={code} role="menuitemcheckbox" aria-checked={on} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 2px", cursor: "pointer", fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>
                        <input type="checkbox" checked={on} onChange={toggle} />
                        <span style={{ width: 9, height: 9, borderRadius: 2, background: lithColors[code], flexShrink: 0 }} />
                        <span style={{ flex: 1 }}>{code === NOT_LOGGED ? tr("no code logged") /* #2510 */ : code}</span>
                        <span style={{ color: "var(--color-text-muted)" }}>{n}</span>
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {diagramId !== "xy" && <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e", marginBottom: 10 }}>{tr(diagram.caption)}</div>}
        {carbonateNote && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 10, lineHeight: 1.4 }}>{carbonateNote}</div>} {/* #1392 */}
        {volcanicNote && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 10, lineHeight: 1.4 }}>{volcanicNote}</div>} {/* #2911 */}
        {(() => { const pd = partialDigestionFor(dEls, diagram.requires); return pd.length ? <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 10, lineHeight: 1.4 }}>{tr("Partial digestion: {list}. Classifiers and immobile-element diagrams need a total digestion: four-acid or aqua regia leaves zircon, and aqua regia silicates, undissolved.", { list: pd.map(([s, m]) => `${s} ${m}`).join(", ") })}</div> : null; })()}{/* #1518 */}

        {assays.length > 0 && missingForDiagram.length > 0 && (
          <div style={{ padding: "10px 12px", background: "#241f14", border: "1px solid #4a3d1e", borderRadius: 8, fontSize: "var(--font-size-base)", color: "#d8c080", marginBottom: 12 }}>{tr("This diagram needs {requires} — missing {missingForDiagram}. Points that can't be projected are dropped.", { requires: diagram.requires.join(", "), missingForDiagram: missingForDiagram.join(", ") })}</div>
        )}

        {assays.length === 0 ? (
          // TASKS.csv #309 — was a single line of centred grey text, one of four different
          // empty-state treatments across the app's seven tabs. Now the shared EmptyState card (see
          // components/EmptyState.jsx), same as 3D View / Raster / Geophysics. `position: relative`
          // on the wrapper because EmptyState positions itself absolutely into its container.
          <div style={{ flex: 1, position: "relative", minHeight: 260 }}>
            <EmptyState
              icon={<FlaskConical size={18} />}
              headline={surfaceSamples.length ? tr("{n} surface samples loaded; the diagrams here plot drillhole assays", { n: surfaceSamples.length.toLocaleString() }) : tr("No assay data yet")} /* #1086 */
              actionLabel={tr("Import assays…")}
              onAction={() => fileRef.current.click()}
              actionTitle={tr("Pick an assay CSV — a hole ID, from/to depths, and one column per element")}
              secondary={
                <>
                  <button onClick={() => pxrfRef.current.click()} className="gs-btn" title={tr("Import a pXRF export instead")}>{tr("Import pXRF…")}</button>
                  {/* TASKS.csv #391 — the empty Geochem tab offered imports only; the sample assays ship with the app */}
                  <button onClick={loadSampleAssays} disabled={sampleLoading} className="gs-btn" title={tr("The Harry property sample: assays of 37 real drillholes from BC's public ARIS database (report #37584)")}>
                    {sampleLoading ? tr("Loading sample…") : tr("Load sample assays")}
                  </button>
                </>
              }
              footnote={tr("A table with x/y and no from/to opens as surface samples.")}
            >
              {/* TASKS.csv #3939 — pictures first: what an assay file becomes here and the columns it needs; the tools in one line */}
              <DropDiagram picture="plot" data-empty-diagram="plot" drop={tr("Drop your assay file here")} caption={tr("Your file needs a hole ID, from, to and one column per element")} cells={[tr("Hole ID"), tr("From"), tr("To"), "Au, Cu…"]}
                label={tr("A dropped assay file becomes diagrams. It needs a hole ID, from and to depths, and one column per element.")} tooltip={tr("Drag your assay file here to start.")} />
              <div style={{ marginBottom: 8 }}>{tr("Diagrams, alteration indices, correlation, QAQC and compositing.")}</div>
              {surfaceSamples.length > 0 && <MoreFold>{tr("The ribbon's tools and the diagrams use your surface samples; StrixViewer and the Maps tab draw them.")}</MoreFold>}{/* #1086 */}
            </EmptyState>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div ref={plotRef} className={diagramId === "xy" ? "ge-xy" : undefined} style={{ flex: "1 1 380px", minWidth: 0, maxWidth: diagramId === "xy" ? 1400 : 680 }}>
            {spiderPresent && spiderPresent.length < SPIDER_MIN ? (
              <div role="status" style={{ padding: 12, border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{/* TASKS.csv #2030 */}
                {spiderPresent.length ? tr("Only {list} of this diagram's {n} elements were analysed: a pattern needs at least {min} of them, so none is drawn.", { list: spiderPresent.join(", "), n: diagram.order.length, min: SPIDER_MIN }) : tr("None of this diagram's elements was analysed.")}
              </div>
            ) : <GeochemPlot diagramId={diagramId} diagramOverride={diagramId === "xy" || diagramId === "ternary" /* #3051 */ ? diagram : null} samples={plotted} elementUnits={elementUnits} colorBy={colorBy} svgRef={svgRef} altBoxes={alterationBoxes?.boxes || PROVISIONAL_ALTERATION_BOXES} describe={describeSample} {...(diagramId === "xy" ? { free: true, width: plotBox.w, height: plotBox.h, hollow: belowXY } : null)} />} {/* plotted / describe: #619; the spider check: #2030 */}
            <div style={{ fontSize: "var(--font-size-xs)", color: "#65717e", marginTop: 8, ...(diagramId === "xy" && plottedCount > 0 && plottedCount === sourceRows.length && !ratioLeftOut.total ? { display: "none" } : null) /* #5706: the chips say it */ }}>
              {((o) => o.v + o.v2 + (ratioLeftOut.total ? " " + tr("{n} sample(s) left out: a ratio with a below-detection operand is not a point ({list}).", { n: ratioLeftOut.total.toLocaleString(), list: Object.entries(ratioLeftOut.bySymbol).sort((x, y) => y[1] - x[1]).map(([k, n]) => tr("{el} below detection in {n}", { el: k, n: n.toLocaleString() })).join(", ") }) : "") /* #2501 */ + (censoredCount && diagramId !== "xy" ? " " + tr(censoredCount === 1 ? "1 of them holds a below-detection value ('<'), plotted at half the detection limit or the file's stored value." : "{n} of them hold a below-detection value ('<'), plotted at half the detection limit or the file's stored value.", { n: censoredCount.toLocaleString() }) : "") /* #2018 — only when there are some */)({ v: diagram.spider
                ? tr("{n} of {assays} samples have at least one plottable element.", { n: plottedCount, assays: sourceRows.length })
                : tr("{n} of {assays} samples plotted.", { n: plottedCount, assays: sourceRows.length }) + (plottedCount === 0 && sourceRows.length && plotted.length /* #2925 (4) — not when the lithology filter hid them all: it says so */ && diagramId === "xy" && xyAxes?.[0] && xyAxes?.[1] ? " " + xyEmptyReason(xyAxes, sourceRows, elementUnits) /* #2359 — why the frame is empty */ : "") + (plottedCount === 0 && sourceRows.length && !missingForDiagram.length && diagram.requires.length ? " " + ((absent) => (absent.length ? tr("None of these samples has {list}.", { list: absent.join(", ") }) : tr("No sample has {requires} all together (they may come from different files, e.g. a lab assay and a pXRF reading).", { requires: diagram.requires.join(", ") })))(diagram.requires.filter((sym) => !sourceRows.some((r) => Number.isFinite(r.values?.[sym])))) : ""), /* plottedCount: #1519; the reason for none: #1679 (Copley TAS: Si only in the pXRF, Na only in the lab assays) */ v2: (lithFilter ? tr(" {v} hidden by the lithology filter.", { v: sourceRows.length - plotted.length - (plotted.leftOut || 0) }) : "") + (plotted.leftOut ? " " + tr("{k} sample(s) without every major oxide left out of the volatile-free recalculation.", { k: plotted.leftOut.toLocaleString() }) : "") /* #2942 */ + (hasPxrf && sourceOut > 0 ? " " + (plotSource === "pxrf" ? tr("{k} lab assay(s) left out: pXRF readings only.", { k: sourceOut.toLocaleString() }) : tr("{k} pXRF reading(s) left out: lab assays only.", { k: sourceOut.toLocaleString() })) : "") + (qcInSource && !plotQc ? " " + tr("{k} QC insert(s) (standards, blanks, duplicates) left out.", { k: qcInSource.toLocaleString() }) : "") /* #2027 */ })}</div>
          </div>
          {rockKey && ( /* #5706: the rock key, a click hides a rock */
            <div data-rock-key="" style={{ width: 140, maxHeight: "72vh", overflowY: "auto", fontSize: "var(--font-size-sm)", color: "#55606e" }}>
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Rock")}</div>
              {rockCounts.map(([code, n]) => { const on = !lithFilter || lithFilter.has(code); return (
                <button data-btn-own="" key={code} type="button" aria-pressed={on} onClick={() => setLithFilter((prev) => { const next = new Set(prev || lithCounts.map(([k]) => k)); if (next.has(code)) next.delete(code); else next.add(code); return next.size === lithCounts.length ? null : next; })}
                  style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", padding: "3px 2px", border: 0, background: "none", cursor: "pointer", color: "var(--color-text)", opacity: on ? 1 : 0.4, textAlign: "start" }}>
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: lithColors[code], flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{code === NOT_LOGGED ? tr("Not logged") : code}</span>
                  <span style={{ color: "var(--color-text-muted)" }}>{n}</span>
                </button>); })}
              {lithFilter && <button type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 6 }} onClick={() => setLithFilter(null)}>{tr("All")}</button>}
            </div>
          )}
          </div>
        )}
      </div>

      {volcModal && ( /* TASKS.csv #2352 */
        <VolcanicCodesModal label={tr(GEOCHEM_METHODS[volcModal.methodKey].label)} codes={volcModal.codes} onCancel={() => setVolcModal(null)}
          onRun={(set) => { const k = volcModal.methodKey; setVolcModal(null); runMethod(k, null, set); }} />
      )}
      {altBoxOpen && (
        <AlterationBoxModal
          meaningOf={(layer, code) => entryOf(store.codeDictionary?.[layer], code)?.desc || ""} /* #3482 */
          saved={alterationBoxes}
          lithoCodes={[...new Set((layers.litho || []).filter((r) => assayHoleIds.has(r.hole_id)).map((r) => String(r.value ?? "").trim()).filter(Boolean))].sort()}
          altCodes={[...new Set((layers.alt || []).filter((r) => assayHoleIds.has(r.hole_id)).map((r) => String(r.value ?? "").trim()).filter(Boolean))].sort()} /* #2028 */
          onCancel={() => setAltBoxOpen(false)}
          onRun={(setup) => { setAlterationBoxes(setup); setAltBoxOpen(false); runMethod("alteration_boxplot", setup); }}
        />
      )}
      {assayModal && (
        <AssayImportModal
          modal={assayModal}
          existingUnits={assayUnits}
          collars={collars}
          onChange={setAssayModal}
          onCancel={() => setAssayModal(null)}
          onCommit={() => commitAssayImport(assayModal)}
          onQcLinks={() => commitQcLinks(assayModal)} /* TASKS.csv #3409 */
        />
      )}

      {certReview && (
        <LabCertificateModal review={certReview} assays={assays} onChange={setCertReview} onCancel={() => setCertReview(null)} onCommit={() => commitCertificates(certReview)} />
      )}

      {surfaceModal && (
        <SurfaceImportModal
          modal={surfaceModal}
          onChange={setSurfaceModal}
          onCancel={() => { setSurfaceModal(null); goBackAfterSurface(); /* #3046 (1) */ }}
          onCommit={() => commitSurfaceImport(surfaceModal)}
          onJoinFile={joinSurfaceFile}
          projectEpsg={project?.epsg}
          mineGrid={mineSourceOf(project) /* #2684 */}
        />
      )}

      {isoconOpen && (
        <IsoconTool
          assays={assays}
          assayElements={assayElements}
          onClose={() => setIsoconOpen(false)}
        />
      )}

      {mcdOpen && ( /* TASKS.csv #1999 */
        <React.Suspense fallback={null}><McdAnomalyPanel assays={assays} assayElements={assayElements} surfaceSamples={surfaceSamples} surfaceElements={surfaceElements} setAssays={setAssays} setAssayElements={setAssayElements} setSurfaceSamples={setSurfaceSamples} setSurfaceElements={setSurfaceElements} onNotice={(n) => setNotices((p) => [...p, n])} onClose={() => setMcdOpen(false)} /></React.Suspense>
      )}
      {corrOpen && (
        <CorrelationMatrix
          assays={assays}
          assayElements={assayElements}
          surfaceSamples={surfaceSamples} /* TASKS.csv #1799 */
          surfaceElements={surfaceElements}
          onClose={() => setCorrOpen(false)}
        />
      )}

      {bestIntOpen && (
        <BestIntercepts
          assays={assays}
          assayElements={assayElements}
          collars={collars}
          survey={survey}
          layers={layers}
          onClose={() => setBestIntOpen(false)}
        />
      )}

      {compositingOpen && (
        <CompositingModal
          assays={assays}
          assayElements={assayElements}
          layers={layers}
          onClose={() => setCompositingOpen(false)}
        />
      )}

      {levellingOpen && ( // TASKS.csv #1001
        <React.Suspense fallback={null}><LevellingPanel onClose={() => setLevellingOpen(false)} /></React.Suspense>
      )}
      {domainsOpen && ( // TASKS.csv #852
        <React.Suspense fallback={null}><DomainsPanel onClose={() => setDomainsOpen(false)} /></React.Suspense>
      )}

      {dbOpen && ( // TASKS.csv #917
        <React.Suspense fallback={null}><DatabaseConnectModal initialSql="SELECT * FROM assays LIMIT 500;" onCancel={() => setDbOpen(false)} onResults={({ headers, rows, sourceName }) => { setDbOpen(false); if (rows.length) openTable({ name: sourceName }, headers, rows, false); }} /></React.Suspense>
      )}
      {publicOpen && ( // TASKS.csv #846
        <React.Suspense fallback={null}><PublicGeochemModal onLoaded={openPublicImport} onClose={() => setPublicOpen(false)} /></React.Suspense>
      )}

      {plannerOpen && ( // TASKS.csv #844
        <React.Suspense fallback={null}><SurveyPlannerPanel initialMode={plannerTab} onClose={() => { setPlannerOpen(false); setPlannerTab(null); }} /></React.Suspense>
      )}

      {catchmentsOpen && ( // TASKS.csv #845
        <React.Suspense fallback={null}><CatchmentsPanel onClose={() => setCatchmentsOpen(false)} /></React.Suspense>
      )}

      {surfaceQcOpen && ( // TASKS.csv #842
        <React.Suspense fallback={null}><SurfaceQaqcPanel onClose={() => setSurfaceQcOpen(false)} /></React.Suspense>
      )}

      {planMapOpen && ( // TASKS.csv #1792 / #1864
        <React.Suspense fallback={null}><SurfacePlanMap onClose={() => setPlanMapOpen(false)} /></React.Suspense>
      )}

      {thresholdsOpen && ( // TASKS.csv #841
        <React.Suspense fallback={null}>
          <ThresholdToolkit surfaceSamples={surfaceSamples} surfaceElements={surfaceElements} mapLayers={mapLayers} geochemThresholds={geochemThresholds} setGeochemThresholds={setGeochemThresholds} onClose={() => setThresholdsOpen(false)} assays={assays} assayElements={assayElements} projectLayers={store.layers} /* drill assays: #2196 */ />
        </React.Suspense>
      )}

      {gradeStatsOpen && (
        <GradeStatistics
          assays={assays}
          assayElements={assayElements}
          layers={layers}
          surfaceSamples={surfaceSamples}
          surfaceElements={surfaceElements}
          onClose={() => setGradeStatsOpen(false)}
        />
      )}

      {qaqcOpen && (
        <QAQCPanel
          assays={assays}
          assayElements={assayElements}
          onClose={() => setQaqcOpen(false)}
        />
      )}

      {sqlOpen && (
        <Suspense fallback={null}>
          <SQLWorkspaceModal
            collars={collars}
            survey={survey}
            layers={layers}
            assays={assays}
            assayElements={assayElements}
            boundaries={boundaries}
            surfaceSamples={surfaceSamples} /* TASKS.csv #1799 */
            surfaceElements={surfaceElements}
            customLayers={store.customLayers || []} /* TASKS.csv #1516 */
            onClose={() => setSqlOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

const selectStyle = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 6, padding: "7px 10px", color: "#1a2028", fontSize: "var(--font-size-base)" };

// TASKS.csv #624 — "currently there is no way to deleted imported assays". The imported files (each interval
// remembers which file it came from), the elements, and Remove all — every removal goes through the undo history.
function AssayRemovePanel({ assays, assayElements, setAssays, setAssayElements, setNotices, colorElement, setColorElement }) {
  const files = useMemo(() => assayFileSummary(assays), [assays]);
  const xBtn = { background: "none", border: "none", cursor: "pointer", color: "var(--color-danger-icon)", padding: "0 2px", lineHeight: 1 };
  const row = { display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", padding: "2px 0" };
  const dropUnusedElements = (rows) => {
    const used = new Set(); rows.forEach((r) => Object.keys(r.values || {}).forEach((k) => used.add(k)));
    setAssayElements((prev) => prev.filter((e) => used.has(e.symbol)));
    if (colorElement && !used.has(colorElement)) setColorElement(null);
  };
  const removeFile = async (f) => {
    const label = f.file == null ? "the assays imported before file names were recorded" : `"${f.file}"`;
    if (!await confirmDestructive(f.shared ? tr("Remove {label} ({intervals} interval(s); {shared} that also came from another file are kept)?", { label, intervals: (f.intervals - f.shared).toLocaleString(), shared: f.shared.toLocaleString() }) /* #2202 */ : tr("Remove {label} ({intervals} interval(s))?", { label, intervals: f.intervals.toLocaleString() }), { undoable: true })) return;
    const r = removeAssayFile(assays, f.file);
    setAssays(r.assays); dropUnusedElements(r.assays);
    setNotices((p) => [...p, notice("Removed {removed} assay interval(s) from {label}.{v} Ctrl+Z to undo.", { removed: r.removed.toLocaleString(), label, v: (r.keptShared ? tr(" {keptShared} interval(s) also came from another file and were kept (their values can't be separated by file).", { keptShared: r.keptShared.toLocaleString() }) : "") + (r.keptOlder ? " " + tr("{n} interval(s) keep their older values.", { n: r.keptOlder.toLocaleString() }) : "") /* #5380 */ })]);
  };
  const removeElement = async (sym) => {
    if (!await confirmDestructive(tr("Remove {sym} from every assay interval?", { sym }), { undoable: true })) return;
    const r = removeAssayElement(assays, sym);
    setAssays(r.assays);
    setAssayElements((prev) => prev.filter((e) => e.symbol !== sym));
    if (colorElement === sym) setColorElement(null);
    setNotices((p) => [...p, notice("Removed {sym} from {cleared} interval(s){v}. Ctrl+Z to undo.", { sym, cleared: r.cleared.toLocaleString(), v: r.emptied ? tr("; {emptied} interval(s) had no other element and were removed", { emptied: r.emptied.toLocaleString() }) : "" })]);
  };
  const removeAll = async () => {
    if (!await confirmDestructive(tr("Remove all {assays} assay intervals and {assayElements} element(s)?", { assays: assays.length.toLocaleString(), assayElements: assayElements.length }), { undoable: true })) return;
    setAssays([]); setAssayElements([]); setColorElement(null);
    setNotices((p) => [...p, notice("Removed all assays. Ctrl+Z to undo.")]);
  };
  return (
    <div data-assay-files="" style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: 6 }}>
        <div style={{ paddingTop: 4 }}>
          <div style={{ color: "var(--color-text-muted)", margin: "2px 0" }}>{tr("Files")}</div>
          {files.map((f) => (
            <div key={f.file ?? "(untracked)"} style={row}>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.file ?? tr("Imported before GeoStrix recorded file names")}>{f.file ?? tr("(imported earlier — file not recorded)")}</span>
              <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }} title={f.shared ? tr("{shared} of these intervals also came from another file: they are counted under each file, and removing one file keeps them.", { shared: f.shared.toLocaleString() }) : undefined}>{f.shared ? tr("{n} ({shared} shared)", { n: f.intervals.toLocaleString(), shared: f.shared.toLocaleString() }) : f.intervals.toLocaleString()}</span>{/* #2202 — a re-imported interval counted under both files said so */}
              <button data-btn-own="" type="button" style={xBtn} onClick={() => removeFile(f)} aria-label={tr("Remove assays from {v}", { v: f.file ?? tr("files imported earlier") })} title={tr("Remove this file's assay intervals")}><X size={14} /></button>
            </div>
          ))}
          <div style={{ color: "var(--color-text-muted)", margin: "6px 0 2px" }}>{tr("Elements")}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {assayElements.map((e) => (
              <span key={e.symbol} style={{ display: "inline-flex", alignItems: "center", gap: 2, border: "1px solid var(--color-border)", borderRadius: 4, padding: "1px 2px 1px 6px" }}>
                {e.symbol}
                <ElementBasisSelect element={e} onNotice={(n) => setNotices((p) => [...p, n])} />{/* TASKS.csv #2627 */}
                <button data-btn-own="" type="button" style={xBtn} onClick={() => removeElement(e.symbol)} aria-label={tr("Remove element {symbol}", { symbol: e.symbol })} title={tr("Remove {symbol} from every interval", { symbol: e.symbol })}><X size={12} /></button>
              </span>
            ))}
          </div>
          <button type="button" onClick={removeAll} className="gs-btn gs-btn--danger gs-btn--sm" style={{ marginTop: 8, width: "100%" }}>{tr("Remove all assays")}</button>
        </div>
    </div>
  );
}
