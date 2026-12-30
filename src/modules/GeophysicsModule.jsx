import { retryLazy } from "../lib/lazyRetry.js";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react"; // Suspense: TASKS.csv #1425
import { useLatestCallback } from "../lib/useLatestCallback.js"; // TASKS.csv #3931
import { ensureProjectCrs } from "../lib/projectCrsRequest.js"; // TASKS.csv #615; export: #1021
import { exportCrs, terrainToWorld, tiedExportNote } from "../lib/tiedExport.js"; // TASKS.csv #2322 — a tied local grid's exports through its tie
import { useModuleAction, requestModuleAction } from "../lib/menuRequests.js";
import { useMachineMemoryGB, fetchFits, fetchBudgetMB } from "../lib/fetchMemory.js"; // TASKS.csv #3251 // TASKS.csv #565; requestModuleAction: #1152
import { askAdoptCrs, projectEpsgChooser, medianLonLat, placeIn /* #5334 */, unsetProjectCrs } from "../lib/adoptCrs.js"; // TASKS.csv #607; medianLonLat: #2833; unsetProjectCrs: #4160
import { gemHeaderEpsg, suggestKeepEvery, everyNth, batchSurveyName, pairGpsFile, batchSourceOf /* #4931 */ } from "../lib/xyzBatch.js"; // TASKS.csv #1329
const THIN_FROM_ROWS = 100000; // TASKS.csv #3208 — a file read whole over this many readings offers thinning
import { parseTableFile, skipPreamble } from "../lib/tabular.js"; // TASKS.csv #444; toExportCsv: #1094; skipPreamble: #1666
import { guessGeophysColumns, guessXyColumns, rowsToGeophysPoints, isGpsAltitudeName } from "../lib/geophysColumns.js"; // TASKS.csv #484; guessXyColumns: #4233; isGpsAltitudeName: #4239
import Papa from "papaparse";
import { zeroMeansMissing } from "../lib/missingElevation.js"; // TASKS.csv #1436
import { suspectElevationIds, elevationTrust } from "../lib/collarElevationTrust.js"; // TASKS.csv #2987 (the shared rule, #3004)
import { logReadingCounts } from "../lib/inversionLogSources.js"; // TASKS.csv #2950
import { mainClusters } from "../lib/dataClusters.js"; // TASKS.csv #1461
import { Radio } from "../components/icons.js";
import { fetchAreaBox } from "../lib/dataExtent.js"; // #1461; modelGapKm: #1427
import { NO_VALUE, withPositionsValue } from "../lib/positionsOnly.js"; // TASKS.csv #3447
import { SURVEY_METHODS, robustRange, surveyKey } from "../lib/geophysSurveys.js";
import { guessSurveyMethodFrom, diurnalApplies /* #1586 */, doorMismatch /* #4248 */, surveyStats, surveyNameClashes, uniqueSurveyKey, soleValueColumn /* #3319 */, methodWithHint /* #3400 */, replaceSurveyPoints } from "../lib/geophysSurveyTools.js"; // TASKS.csv #3590 // surveyExportRows: #1094 // TASKS.csv #451; replaceSurveyPoints #600
import { radiometricChannels, otherMeasurementColumns, isMultiRadiometric, channelKey, tickedChannels, ratioJobs, ratioOf, valueColOrChannel } from "../lib/radiometricChannels.js"; // TASKS.csv #2395
import { terrainElevationAt } from "../lib/inversion.js";
import { downholeLikeness } from "../lib/downholeLikeness.js"; // TASKS.csv #1709
import AddWebLayerModal from "../components/AddWebLayerModal.jsx";
const MacrostratModal = retryLazy(() => import("../components/MacrostratModal.jsx")); // TASKS.csv #2005
import { useStore } from "../lib/store.jsx";
import { useKeptState, useKeptPane, keptRef, scopeOf, shownScope } from "../lib/keptState.js"; // TASKS.csv #1174; #4253 (3): the pane and the method button
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — a long job delivers only into the project it started in
import { rangeText /* #2402 */ } from "../lib/layers.js";
import { parseDEMFiles, buildRasterImport, terrainToGeoTIFFArrayBuffer, parseWorldFile } from "../lib/raster.js"; // parseWorldFile: #2901
import { textTables } from "../lib/dropFormats.js"; // TASKS.csv #5999
import { rasterFileSet } from "../lib/rasterSideFiles.js"; // TASKS.csv #2901 — a world file / .prj / Geosoft .xml dropped with its raster
import { sideFileCrs } from "../lib/geosoftXml.js"; // TASKS.csv #2901; sideFileCrs: #4277 (a Geosoft .gi too)
import { saveFile, safeFileName, isCancelledError } from "../lib/desktop.js"; // isCancelledError: #3976 // safeFileName: #1114; runPfieldsJob: #2846 (the spline)
import VoxelLegendEditor from "../components/VoxelLegendEditor.jsx";
import { askBlockModels } from "../lib/blockModelLinks.js"; // TASKS.csv #5944
import InfoButton from "../components/InfoButton.jsx";
import { fetchSRTMTerrain, collarGroundMisfit, findBetterUtmZone, planTerrainFetch, MISFIT_ZONE_M } from "../lib/srtmFetch.js"; // planTerrainFetch: #3251; MISFIT_ZONE_M: #3918 (shared with the start dialog)
import { fetchCopernicusTerrain } from "../lib/copernicusDem.js"; // TASKS.csv #814
import { savedTerrainSource, TERRAIN_SOURCE_KEY } from "../lib/terrainSource.js"; // TASKS.csv #3882 — Copernicus GLO-30 is the default online source
import { toLonLat, reprojectXY, crsName, pointTransform, getProj4Def, isMetricProjectedEpsg } from "../lib/reproject.js";
import { geosoftHeaderEpsg } from "../lib/stationDegrees.js"; // TASKS.csv #2832
import { surveyDegrees, surveySource, degreesUnplaced } from "../lib/surveyDegrees.js"; // TASKS.csv #5611, #5994, #6015
import { degreesText } from "../components/DegreesLine.jsx";
import { parsePLYBoundary, parseXYZ, guessXyzChannels, onlyValueLeft /* #3208 */ } from "../lib/geosoft.js";
import { gridPairs, stationPlacer, nearestStationZ } from "../lib/gridFromStations.js"; // TASKS.csv #1326
import { parseStationFile } from "../lib/dcipStations.js";
import { gemHeaderInfo, parseBaseStation, roverDate /* #4938: the day, in place of fileNameDate */ } from "../lib/diurnal.js"; // TASKS.csv #1585
import { correctBatchRows } from "../lib/batchDiurnal.js"; // TASKS.csv #4930
import { parseDXF, dxfToBoundaries, dxfSkippedText } from "../lib/dxf.js";
import { readDXF } from "../lib/dxfEncode.js"; // TASKS.csv #5369
import { dxfUnitNote } from "../lib/dxfUnits.js"; // TASKS.csv #5685
import { readKmlFile, kmlToProjectPolylines } from "../lib/kml.js"; // TASKS.csv #424
import { damagedSaid } from "../lib/damagedParts.js"; // TASKS.csv #5418, #5425
import { parseShapefileZip, parseShapefileParts } from "../lib/shapefile.js";
import { groupShapefileParts } from "../lib/viewer/importHelpers.js"; // TASKS.csv #2121 — a loose .shp with its .prj / .dbf / .cpg
import { parseGeoPackage } from "../lib/gpkg.js";
import { uniqueName } from "../lib/idw.js"; // uniqueName: #2562; gridValuesToRasterInput, snappedGridExtent: #2846, #2872
import { useMcpGrid } from "../components/useMcpGrid.js"; // TASKS.csv #4093 (batch 5) — grid_survey
import SpatialAnalysis from "../components/SpatialAnalysis.jsx";
import SidebarResizeHandle from "../components/SidebarResizeHandle.jsx";
import { useSidebarWidth } from "../lib/useSidebarWidth.js";
import EmptyState from "../components/EmptyState.jsx"; // TASKS.csv #309
import DropDiagram from "../components/DropDiagram.jsx"; // TASKS.csv #3939
import MoreFold from "../components/MoreFold.jsx"; // TASKS.csv #3939
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import { readFailure, withFailures } from "../lib/importErrors.js"; // TASKS.csv #5285 / #5214 — one shared path for a file that could not be read
// a notice-shaped error's details behind More (describeError / readFailure)
// #5289 — a tool's failure in the standard shape (lib/failedNotice.js): one sentence per kind, the raw message behind More
const FAILED = { raster: () => tr("Couldn't import the raster."), terrain: () => tr("Couldn't import the terrain."), build: () => tr("Couldn't build the terrain."), fetch: () => tr("Couldn't fetch the terrain."), export: () => tr("Couldn't export the terrain."), omf: () => tr("Couldn't import the OMF."), sgrid: () => tr("Couldn't read the GOCAD SGrid."), model: () => tr("Couldn't import the model."), idw: () => tr("Gridding failed.") };
const failNote = (kind, err) => ({ info: false, ...failedNotice(FAILED[kind](), err) });
// the failed files of a drop (a list of { file, error }) as a notice: the names in a sentence, each raw message behind More; none: the message as it is
const Detail = ({ n }) => (n?.more ? <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold> : null);
import TerrainPane from "../components/TerrainPane.jsx"; // TASKS.csv #5948
import { BoundariesPane, ClaimsPane, WebLayersPane } from "../components/MapLayersPane.jsx";
import { tx } from "../lib/i18nRich.js"; // TASKS.csv #3939
import InversionPanel from "../components/InversionPanel.jsx"; // TASKS.csv #321 — SimPEG
import DcipPanel from "../components/DcipPanel.jsx"; // TASKS.csv #322 — 2D DC resistivity / IP
import { titleAndSub } from "../components/CardPane.jsx"; // TASKS.csv #5779
import { Ribbon, RibbonGroup, RibbonButton, TaskPaneHeader } from "../components/Ribbon.jsx"; // TASKS.csv #458
import { Activity as RActivity } from "../components/icons.js"; // TASKS.csv #1425
import { Gauge as RRadiation, ArrowDownToLine as RWeight } from "../components/icons.js"; // TASKS.csv #3400 — icons already in the app: a new lucide icon would add to the startup vendor chunk
const BlockModelsPane = retryLazy(() => import("../components/BlockModelsPane.jsx")); // TASKS.csv #5944
const DownholeLogsPane = retryLazy(() => import("../components/DownholeLogsPane.jsx")); // TASKS.csv #1425
const MtSoundingsPane = retryLazy(() => import("../components/MtSoundingsPane.jsx")); // TASKS.csv #1989
const FdemPane = retryLazy(() => import("../components/FdemPane.jsx")); // TASKS.csv #1986
const TemPane = retryLazy(() => import("../components/TemPane.jsx")); // TASKS.csv #1986 step 1 — TEM line data
const BoreholeEmPane = retryLazy(() => import("../components/BoreholeEmPane.jsx")); // TASKS.csv #4064 — downhole EM
const SurveyPane = retryLazy(() => import("./geophysics/SurveyPane.jsx")); // TASKS.csv #5947 — Magnetics, Gravity, Radiometrics, Point survey
const EmList = retryLazy(() => import("./geophysics/EmList.jsx")); // #5947
import { Layers as RLayers /* #1986 */, Waves as RWaves /* #1989 */, Zap as RZap, Radar as RRadar, Magnet as RMagnet, Mountain as RMountain, Shapes as RShapes, Globe as RGlobe, Flag as RFlag, Box as RBox } from "../components/icons.js";
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread); median: #2239
import { unreadableFormatAdvice, textTableRefusal } from "../lib/unreadableFormats.js"; // TASKS.csv #603; textTableRefusal: #2847
import { headerlessTable } from "../lib/headerlessTable.js"; // TASKS.csv #3805
import { tableRefusal } from "../lib/tableRefusal.js"; // TASKS.csv #3320 — a table the picker cannot use (one column, a DC / IP reading file)
import { t as tr } from "../lib/i18n.js";
import { surveyMetaFor } from "../lib/surveyLegendDefault.js"; // TASKS.csv #3323
import { sampleSurveyOnHoles } from "../lib/surveyOnHoles.js"; // TASKS.csv #3324
import { pointDefaultsFor, surveyChecksKey } from "../lib/surveyChecksClient.js"; // TASKS.csv #3883 (#3803) — the Point survey defaults in the worker
import { blankForCell } from "../lib/surveyGridDefaults.js"; // TASKS.csv #3322; levelSlices: #3420
import { defaultDrapeElevation, rasterDrapeElevation, planElevation, rasterPlacedNote } from "../lib/drapeElevation.js"; // rasterPlacedNote: #4278 // planElevation: #2294; // TASKS.csv #1856; rasterDrapeElevation: #1505
import { collarTerrainOffset, collarClusterAbove, collarClusterNote } from "../lib/terrainCheck.js"; // TASKS.csv #1620; cluster: #3882 follow-up
import { confirmReplaceTerrain, replacedTerrainNote } from "../lib/terrainReplace.js"; // TASKS.csv #2554
import { guessQualityColumn, filterSignalQuality, despikeAlongLines } from "../lib/surveyClean.js"; // TASKS.csv #1583 // TASKS.csv #786
import { mineGridOf, mineSourceOf, isMineSource, mineRowsToProject } from "../lib/mineGrid.js"; // TASKS.csv #2586; the mine-grid Source CRS: #2684
import { gridPlacer, rowsOntoGrid, gridPointsInDegrees } from "../lib/gridImport.js"; // TASKS.csv #5304
import { tieOf, fileToLocal, localToWorld } from "../lib/localGridTie.js"; // TASKS.csv #2587 — a tied local grid's way in; localToWorld: #2648
import { tieTerrainToLocal } from "../lib/terrainTie.js"; // TASKS.csv #2648
import { fetchAreaChoices, optionForBox, clipTerrainToOutline, fetchTargetEpsg, fetchAreasFor } from "../lib/fetchAreas.js"; // TASKS.csv #3954 — the areas every online fetch offers; fetchTargetEpsg, fetchAreasFor: #4166
import { collarCentreLonLat } from "../lib/projectCrs.js"; // TASKS.csv #2465
import { crsSetText } from "../lib/geophysFileCrs.js"; // TASKS.csv #6060
import { vectorToBoundaryPolylines, partsOf, statesCrs, boundaryCrsTransform, boundaryTarget /* #5417 */, epsgOf /* #6060 */, claimsFromVector, closedFeaturesOnly, fileStem, crsLabel } from "../lib/boundaryImport.js"; // crsLabel: #2467; // fileStem: #1767; // TASKS.csv #1035; claims per feature: #1970; isAreaBoundary: #1466
import { checkGpkgSize } from "../lib/gpkgSize.js"; // TASKS.csv #1716
import { sniffTable, estimateRows, streamTableRows, streamXyzRows, headText } from "../lib/streamTable.js"; // TASKS.csv #1351
import { parseDfn, parseGdfText, streamGdfRows } from "../lib/asegGdf.js"; // TASKS.csv #1990 — ASEG-GDF2
import { surveyDoors, queuePick, nextPick, readEach } from "../lib/surveyPicks.js"; // TASKS.csv #5665, #5666
import { useSetTaskProgress } from "../lib/store.jsx"; // TASKS.csv #1351
// TASKS.csv #1351 — a point-survey CSV over this size is streamed and thinned on the way in instead of read whole
const STREAM_FROM_BYTES = 150e6;
// TASKS.csv #4154 (review #4143) — a Geosoft .xyz read whole froze the window (a 52.9 MB airborne line file: 6.5 s with the heap 21 -> 305 MB
// before the picker showed; parseXYZ keeps every one of its 37 channels). Over this size it is streamed: its header and a sample choose the
// columns, and Import reads the kept columns in 1 MB slices with the status bar's progress (streamXyzRows).
const XYZ_STREAM_FROM_BYTES = 8e6;
import { plyCentre } from "../lib/ply.js"; // TASKS.csv #5298
import { viewCentre } from "../lib/viewCentreShare.js"; // TASKS.csv #5298 — set while the 3D view has been open
import { lidarResultToProject, CLASS_NAMES } from "../lib/lidar.js"; // TASKS.csv #1994 — small, and the box imports it anyway
import { fillNoData } from "../lib/demFill.js"; // TASKS.csv #1994
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2263
import { undergroundCollars } from "../lib/collarGround.js"; // TASKS.csv #3551
import { undergroundCollarsText } from "../lib/collarLevelsText.js"; // TASKS.csv #3551
import { collarBenches, pickBenchGround, surfaceMisfit, BENCH_DZ_M, BENCH_R_M } from "../lib/collarBenches.js"; // TASKS.csv #2589
import { needsCrsText } from "../lib/needsCrs.js"; // TASKS.csv #5304
import { askCrsIfUnset, askCrsOfPoints, boxCorners, pickedTogether, pickOf } from "./viewer/importPipelineCrs.js"; // TASKS.csv #6031, #6051
import { projectTargetEpsg, onLocalGrid } from "../lib/projectTarget.js"; // TASKS.csv #2287 — no reprojection INTO the placeholder CRS
import { askConfirm, askChoice } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { askElevationUnit, askMergeHeights, terrainHeightNote } from "../lib/headerUnits.js"; // TASKS.csv #5400
import { acrossFilled } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { newCustomLayerId } from "../lib/customLayerId.js"; // TASKS.csv #5777
const APPARENT_METHODS = new Set(["ip_app", "res_app"]); // TASKS.csv #3808 — a DC / IP survey's apparent values at pseudo-depths

// TASKS.csv #309 — the format reference that USED to be this tab's entire empty state: a twelve-line
// centre-aligned block of ~10px grey prose that the design review flagged as reference material
// standing in for an invitation to act. The text is unchanged (it is accurate and hard-won — the
// "no public spec" notes in particular are the outcome of real investigation); only its placement
// moved, behind the InfoButton disclosure this module already uses eight times for exactly this job.
const FORMAT_REFERENCE = "CSV: x/y/z (or easting/northing/elevation, lon/lat) plus a value (mag, TMI, gravity, reading...); headers like Easting_X or Raw_Mag_nT are recognized, and anything unclear opens a column picker. "
  + "GeoTIFF: any georeferenced grid, orthophoto, or elevation/DEM — a filename with \"dem\"/\"srtm\"/\"elev\"/"
  + "\"terrain\"/\"topo\" in it is treated as elevation data, otherwise it's imported as a flat raster drape. "
  + ".gxf grids always import as a raster drape. .ply/.dxf import as a boundary polyline; .xyz opens a column "
  + "picker (Geosoft line/profile data, e.g. airborne survey exports). UBC mesh+model and block-model CSV "
  + "import (in the sidebar) render as coloured 3D blocks — Geosoft's binary voxel format stays "
  + "unsupported, there is no public spec to implement against.";

// TASKS.csv #25 — CSV point-cloud import (x, y, z, value[, label]) for raw geophysics survey data
// (mag, IP, gravity, radiometrics — whatever a field instrument or a processed grid export spits
// out as points). Deliberately its OWN small parser rather than routing through ViewerModule's
// ImportMappingModal/TARGET_SCHEMAS pipeline: every existing target schema in layers.js assumes a
// hole_id + depth (interval or hole-relative point) row, since everything else in the app desurveys
// against a drillhole trace. Geophysics points are raw world coordinates with no hole to desurvey
// against, so they need a different (much simpler) shape — just world x/y/z plus a scalar value —
// and get rendered directly by ViewerModule's geometry-rebuild effect as their own "point3d" layer
// kind (see LAYER_META.geophys_pts in layers.js), co-visualized in the same 3D scene as drillholes
// per the user's request rather than a separate scene here.
// TASKS.csv #365 — a blank or missing z is kept as null ("elevation not recorded"), never 0 or an invented
// elevation: ground mag files usually have no elevation column, and the inversion's "sensor at a fixed
// height above terrain" mode is exactly how such data must be used.
// TASKS.csv #484 — which column is which is decided per file by src/lib/geophysColumns.js (words in the
// headers, e.g. Easting_X / Raw_Mag_nT), with the column picker as the fallback.

// TASKS.csv #749 — embedded: shown inside the Maps tab for one of its map panes (terrain, map layers, web layers,
// boundaries, claims): no ribbon of its own (the Maps tab's ribbon picks the pane) and no main area.
// TASKS.csv #3883 (#3803) — a survey's Point-survey defaults from the worker (lib/surveyChecksClient.js pointDefaultsFor): null while they are worked out
// (the pane shows its plain defaults meanwhile), then { shape, sliceProp, hole, grid }; the same survey and options again come from the cache
function usePointDefaults(rows, opts, on) {
  const key = on ? `${surveyChecksKey("", rows, null, null)}|${JSON.stringify(opts)}` : "";
  const [got, setGot] = useState(null);
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const optsRef = useRef(opts); optsRef.current = opts;
  useEffect(() => {
    if (!key) { setGot(null); return undefined; }
    let live = true;
    setGot(null);
    pointDefaultsFor(key, rowsRef.current, optsRef.current).then((r) => { if (live) setGot(r); }, () => { if (live) setGot(null); });
    return () => { live = false; };
  }, [key]);
  return got;
}

const unplacedText = () => `${degreesText("ask")} ${tr("No CRS is set for this project.")}`; // TASKS.csv #6015
export default function GeophysicsModule({ embedded = false, forcePane = null, onMain3d = null } = {}) {
  const [resultSlot, setResultSlot] = useState(null); // #1199
  // TASKS.csv #1979 — Matt: "can we also have the view in the geophysics module?" The main area shows the 3D View's own viewport
  // (App lays it beside this sidebar: the one scene, no second renderer) unless a pane has put results there (an inversion's
  // or a DC/IP line's section), or the project has nothing to draw yet (the empty-state card then)
  const [results, setResults] = useState(""); // "plots" or "3d", as InResultArea says (#5779): "3d" leaves its switch over the scene
  useEffect(() => {
    if (!resultSlot) return undefined;
    const check = () => setResults(resultSlot.childElementCount ? resultSlot.dataset.view || "plots" : "");
    check();
    const mo = new MutationObserver(check);
    mo.observe(resultSlot, { childList: true, attributeFilter: ["data-view"] });
    return () => mo.disconnect();
  }, [resultSlot]);
  // TASKS.csv #4253 (3) — the pane and the method button kept per project (as the inversion's choices are): a visit to another tab no longer reopens Geophysics on Point survey with the title of no method
  const keptScope = scopeOf(useStore().getProjectToken());
  const [geoPaneState, setGeoPane] = useKeptState(keptScope, "geophysics.pane", "points"); // TASKS.csv #458 — the sidebar shows the tool picked on the ribbon
  const geoPane = forcePane || geoPaneState; // #749 — the Maps tab chooses the pane
  const geoBtn = (id) => ({ active: geoPane === id, onClick: () => setGeoPane(id) });
  // TASKS.csv #3400 — the method a Surveys button opened the point importer with ("mag" | "grav" | "rad" | "tem" | null: Other point data)
  const [methodHint, setMethodHint] = useKeptState(keptScope, "geophysics.methodHint", null);
  const [addOpen, setAddOpen] = useState(false); // #5706: with that survey in, one "Add survey" opens the import choices
  useEffect(() => setAddOpen(false), [methodHint, geoPane]);
  const methodBtn = (h) => ({ active: geoPane === "points" && methodHint === h, onClick: () => { setMethodHint(h); setGeoPane("points"); } });
  const [mtDrop, setMtDrop] = useState(null); // TASKS.csv #1989 — .edi files dropped on the tab, for the MT pane
  const [bhemDrop, setBhemDrop] = useState(null); // TASKS.csv #4064 — downhole EM files dropped on the tab, for the Borehole EM pane
  const [fdemDrop, setFdemDrop] = useState(null); // TASKS.csv #1986 — Aarhus Workbench .xyz exports dropped on the tab, for the FDEM pane
  const {
    layers, replaceLayer, goToModule, collars, rasters, addRaster, updateRaster /* #1764 */, removeRaster, project, surfaceSamples, viewerUiState /* #5298 */, // #845 — the terrain picker over a samples-only project
    terrain, addTerrain, updateTerrain, removeTerrain,
    geophysPtsStops, setGeophysPtsStops, geophysPtsColorMode, setGeophysPtsColorMode,
    geophysPtsMin, setGeophysPtsMin, geophysPtsMax, setGeophysPtsMax,
    voxelModels, dcipLines, // dcipLines: #1176
    
    survey, desurveyMethod, setCustomLayers, // TASKS.csv #323 — evaluate a model onto the drillholes
    geophysSurveys, updateGeophysSurvey, setLayers, setGeophysSurveys /* #3319 — a survey renamed */, // TASKS.csv #451
    boundaries, addBoundary, updateBoundary, removeBoundary,
    
    projectIsEmpty, setEpsg, // TASKS.csv #607
    addMapLayer, // TASKS.csv #544 — WFS polygons/lines with their attributes
    mapLayers, // TASKS.csv #815 — the fetch area of a project without drillholes
    assays, assayElements, customLayers, // TASKS.csv #1425 — the downhole logs pane
    startProjectJob, // TASKS.csv #3953
    startBatch, // #5436
  } = useStore();
  const beginJob = (label, cancel) => (startProjectJob ? startProjectJob({ label, cancel }) : noJob(label)); // TASKS.csv #3953
  const [error, setError] = useState(null);
  const [rasterError, setRasterError] = useState(null);
  // TASKS.csv #3817 (#3815 (1)) — a drop's line ('Not imported from this drop: ...') stayed at the top of every pane opened afterwards: it belongs to the pane it was given on
  useEffect(() => { setRasterError((e) => (e?.dropPane && e.dropPane !== geoPane ? null : e)); }, [geoPane]);
  const [terrainError, setTerrainError] = useState(null);
  const [terrainBusy, setTerrainBusy] = useState(false);
  const [demSourceEpsg, setDemSourceEpsg] = useState(""); // TASKS.csv #419 — DEM source CRS override
  const [demCrop, setDemCrop] = useState(true); // TASKS.csv #422 — crop DEM imports to the drillholes
  const [demCropBuffer, setDemCropBuffer] = useState("2000");
  const [srtmProgress, setSrtmProgress] = useState(null); // { done, total } | null
  // TASKS.csv #796 — nodes on the terrain's long side for the next fetch / import; a per-computer preference
  // (localStorage), Standard by default so a modest laptop never gets a big grid it did not ask for
  const TERRAIN_DETAIL_NAMES = { 200: "Standard", 513: "High", 1025: "Very high", 2049: "Full" }; // TASKS.csv #3504 — the Terrain detail select's own names
  const [terrainDetail, setTerrainDetailState] = useState(() => { try { return Number(localStorage.getItem("geostrix.terrainDetail")) || 200; } catch { return 200; } });
  const setTerrainDetail = (v) => { setTerrainDetailState(v); try { localStorage.setItem("geostrix.terrainDetail", String(v)); } catch { /* private window */ } };
  const ramGB = useMachineMemoryGB(); // #3251 — what a Full fetch may take on this computer
  // TASKS.csv #814 — which online elevation model the terrain fetch reads (a per-computer preference, like the detail)
  // TASKS.csv #3882 — GLO-30 unless another was chosen (and remembered) before; the saved terrain of a project keeps the service it came from
  const [terrainSource, setTerrainSourceState] = useState(() => savedTerrainSource(localStorage));
  const [gemSmooth, setGemSmooth] = useState(false); // TASKS.csv #3950 — smooth GEM-15's steps at the fetch (off by default)
  const gemOriginal = useRef(new Map()); // #3950 — a terrain's heights before "Smooth its steps", for Undo (this session)
  const setTerrainSource = (v) => { setTerrainSourceState(v); try { localStorage.setItem(TERRAIN_SOURCE_KEY, v); } catch { /* private window */ } };
  const [srtmPickerOpen, setSrtmPickerOpen] = useState(false);
  // TASKS.csv #3095 (Matt's pick B) — Terrain from samples and collars over a drawn area: on a field wider than the grid can resolve (6,000 holes
  // over 38 km) one terrain is coarser than the points; a drawn area (the SRTM picker's) keeps the points inside it and the grid follows them
  const [projAreaPicker, setProjAreaPicker] = useState(false);
  const [projArea, setProjArea] = useState(null); // [lonMin, latMin, lonMax, latMax] | null
  const [srtmSeedBbox, setSrtmSeedBbox] = useState(null); // [lonMin, latMin, lonMax, latMax] | null
  const [srtmSeedLonLat, setSrtmSeedLonLat] = useState(null); // { lon, lat } | null — TASKS.csv #200 "Locate" button
  const [srtmAreaOptions, setSrtmAreaOptions] = useState(null); // [{id, label, bboxLonLat}] | null — TASKS.csv #200
  const [webLayerModalOpen, setWebLayerModalOpen] = useState(false);
  const [macrostratOpen, setMacrostratOpen] = useState(false); // TASKS.csv #2005
  const [webLayerDefaultBbox, setWebLayerDefaultBbox] = useState(null); // [lonMin,latMin,lonMax,latMax] | null — TASKS.csv #127
  const [boundaryError, setBoundaryError] = useState(null);
  const [claimMsg, setClaimMsg] = useState(null); // TASKS.csv #1970 — the Claims pane's own import message (it showed only under Boundaries)
  const [boundarySource, setBoundarySource] = useState(""); // TASKS.csv #2684 — the Boundaries / Claims panes' Source CRS: "" (the file's own), an EPSG code or "mine"
  // TASKS.csv #3324 — the pane's survey sampled along the drillholes, as a downhole layer
  const [holeOpen, setHoleOpen] = useState(false);
  const [holeOpts, setHoleOpts] = useState({ dist: "", step: "", mode: "nearest" });
  const [holeBusy, setHoleBusy] = useState(false);
  const [idwCellText, setIdwCellText] = useState(""); // TASKS.csv #2562 — blank: from the station spacing (idwCellSize below)
  const [idwPower, setIdwPower] = useState(2);
  const [idwStretch, setIdwStretch] = useState("p2-98"); // TASKS.csv #372
  const [idwSurvey, setIdwSurvey] = useState(""); // TASKS.csv #538 — one survey at a time ("" = the only / first one)
  const [idwBlank, setIdwBlank] = useState(""); // #538 — blanking distance (m); "" = the suggested default
  const [idwMethodPick, setIdwMethod] = useState(null); // TASKS.csv #2846 — or "mincurv", "spline" (lib/surveyGrid.js); null: not chosen, so the pane proposes one (#4243, idwMethod below)
  const [idwTension, setIdwTension] = useState(0.25); // #2846 — GMT's suggestion for potential fields
  const [idwBusy, setIdwBusy] = useState(null); // #2846
  const idwCancel = useRef(null); // #2846 — stops the minimum-curvature worker
  const [hillshadeOpen, setHillshadeOpen] = useState(false); // TASKS.csv #237 — terrain hillshade
  // TASKS.csv #237 sub-item (2) — terrain contours. 50 m default interval: a sensible starting point
  // for the mountainous BC terrain this app's users actually work in, and coarse enough that a first
  // click on a large DEM returns quickly rather than appearing to hang.
  const [contourOpen, setContourOpen] = useState(false);
  const [contourMsg, setContourMsg] = useState(null); // TASKS.csv #1759 — shown in the Terrain pane, not the Point survey pane's box
  const [contourInterval, setContourInterval] = useState(50);
  const [contourTyped, setContourTyped] = useState(false); // TASKS.csv #2462 — a typed interval is kept; else the form opens on the terrain's own step
  const [contourClamped, setContourClamped] = useState(null); // #2462 — what was typed when it was raised to the smallest interval
  const [contourColor, setContourColor] = useState("#8a6a45");
  const [hillshadeAzimuth, setHillshadeAzimuth] = useState(315);
  const [hillshadeAltitude, setHillshadeAltitude] = useState(45);
  const [derivKind, setDerivKind] = useState("hillshade"); // TASKS.csv #797
  const [xyzError, setXyzError] = useState(null);
  const [xyzPending, setXyzPending] = useKeptPane(shownScope(), "geophys.xyzPending", null); // #5483: the columns picked outlive the pane · { fileName, columns, rows, xCol, yCol, zCol, valueCol, labelCol } | null
  // TASKS.csv #4247 — a file with no names (Column 1 … Column 32): each column's range from the rows read, beside its name in the picker
  const xyzRanges = useMemo(() => {
    const cols = xyzPending?.columns || [];
    if (!cols.some((c) => /^Column \d+$/.test(c))) return null;
    const out = {}, rows = (xyzPending.rows || []).slice(0, 5000);
    for (const c of cols) { let lo = Infinity, hi = -Infinity; for (const r of rows) { const v = r?.[c]; if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } } if (lo <= hi) out[c] = rangeText(lo, hi); }
    return out;
  }, [xyzPending?.columns, xyzPending?.rows]);
  const [dragOver, setDragOver] = useState(false);
  // TASKS.csv #120 — optional source EPSG for x/y/z point-cloud imports below (plain CSV + .xyz),
  // same "reproject at import" approach used for collars (ImportMappingModal) and DEM rasters
  // (parseDEMFiles). Shared by both importers since a geologist bringing in mixed-CRS geophysics
  // files one after another would otherwise need to re-type the code for every file.
  const [geophysSourceEpsg, setGeophysSourceEpsg] = useKeptState(shownScope(), "geophys.sourceEpsg", ""); // TASKS.csv #2871 — kept across a remount; #5488: per project
  const [spatialOpen, setSpatialOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const fileInput = useRef(null);
  useModuleAction(["import-points"], () => fileInput.current?.click()); // TASKS.csv #565 — File > Import CSV here
  const terrainInput = useRef(null);
  const boundaryInput = useRef(null);
  const claimInput = useRef(null);
  const xyzInput = useRef(null);
  const gridGpsInput = useRef(null); // #1326
  const batchBaseInput = useRef(null); // #1585 — base-station files for a multi-file walk-mag import
  const rows = layers.geophys_pts || [];
  const surveyList = useMemo(() => surveyStats(rows), [rows]); // TASKS.csv #451
  // TASKS.csv #3814 — the Magnetics / Gravity / Radiometrics panes list their own method's surveys; the others (IP clouds, a loop, a hole trace) are named apart, not presented as that method's
  const inMethodPane = methodHint === "mag" || methodHint === "grav" || methodHint === "rad";
  const ofPane = (sv) => SURVEY_METHODS[geophysSurveys[sv.key]?.method]?.group === methodHint;
  const paneRasters = inMethodPane ? (rasters || []).filter((r) => SURVEY_METHODS[r.surveyMethod]?.group === methodHint) : []; // #5706: by group, so K, eTh and eU, RTP or free air grids have their card too
  const paneSurveys = inMethodPane ? surveyList.filter(ofPane) : surveyList, otherSurveys = inMethodPane ? surveyList.filter((sv) => !ofPane(sv)) : [];
  // TASKS.csv #3511 (of #3447) — a positions-only survey (an electrode list) has no measured value: the tools that read a survey's value (the legend, gridding, sampling along
  // the holes, the spatial analysis, the colour range) read these, not every survey's
  const measuredList = useMemo(() => surveyList.filter((s) => !geophysSurveys[s.key]?.positionsOnly), [surveyList, geophysSurveys]);
  const measuredRows = useMemo(() => (measuredList.length === surveyList.length ? rows : rows.filter((r) => !geophysSurveys[surveyKey(r)]?.positionsOnly)), [rows, surveyList, measuredList, geophysSurveys]);
  const drawnRange = useMemo(() => robustRange(measuredRows.map((r) => r.value)), [measuredRows]); // TASKS.csv #1177 — the range the 3D colours use; #3511: measured surveys only
  // TASKS.csv #3319 — an import whose survey name is already loaded from ANOTHER file (another row count or extent: the Extension grid's
  // IP.xyz over the Main grid's) is asked about: OK replaces it, Cancel keeps both, the new one named 'IP.xyz (2)'. The same file read again
  // still replaces it (#600). -> { rows, note, renamed: { old key: new key } }
  const keepOrReplace = async (incoming) => {
    const clashes = surveyNameClashes(rows, incoming);
    if (!clashes.length) return { rows: incoming, note: "", renamed: {} };
    const keys = new Set([...rows.map(surveyKey), ...incoming.map(surveyKey)]), renamed = {};
    let out = incoming, note = "";
    const size = (e) => `${Math.round(e.xmax - e.xmin).toLocaleString()} × ${Math.round(e.ymax - e.ymin).toLocaleString()} m`;
    for (const c of clashes) {
      const replace = await askConfirm(tr("A survey \"{key}\" is already loaded ({n} points over {size}); this file has {n2} over {size2}, maybe another grid.\n\nOK replaces it. Cancel keeps both, naming this \"{name}\".", { key: c.key, n: c.loaded.n.toLocaleString(), size: size(c.loaded), n2: c.incoming.n.toLocaleString(), size2: size(c.incoming), name: uniqueSurveyKey(c.key, keys) }));
      if (replace === null) return null; // #5435 taken down
      if (replace) continue;
      const nk = uniqueSurveyKey(c.key, keys);
      keys.add(nk); renamed[c.key] = nk;
      out = out.map((r) => (surveyKey(r) === c.key ? { ...r, _src: nk } : r));
      note += tr(" Kept beside the loaded \"{key}\" as \"{name}\" (rename it on its card).", { key: c.key, name: nk });
    }
    return { rows: out, note, renamed };
  };
  // TASKS.csv #1587 (review #1497, Lawyers) — with several surveys the legend below edits ONE survey's own legend
  // (geophysSurveys[key].legend, read by makeSurveyColorer); the global stops / mode / range were ignored in 3D then, and the
  // classes were cut across nT and % values together.
  const [legendSurvey, setLegendSurvey] = useState("");
  const manySurveys = measuredList.length > 1; // #3511 — measured surveys only: a positions-only one has no legend to edit
  const legendKey = measuredList.some((s) => s.key === legendSurvey) ? legendSurvey : measuredList[0]?.key || "";
  const legendRows = useMemo(() => (manySurveys ? rows.filter((r) => surveyKey(r) === legendKey) : measuredRows), [manySurveys, rows, measuredRows, legendKey]);
  // TASKS.csv #3883 (#3803) — the cloud's shape and the hole-sampling proposals worked out in the survey-checks worker, kept per survey (they took 0.2-0.6 s each on the main thread)
  const holeDefaults = usePointDefaults(legendRows, { holes: true }, holeOpen && legendRows.length > 0);
  const holeShape = holeDefaults?.shape || null; // #3324
  const holeSuggest = holeDefaults?.hole || null; // #3324 — from the cloud's 3D spacing
  // TASKS.csv #3324 (review #3195, Galore Creek) — 'does chargeability follow the sulphide?': the survey's value at each step down every hole
  // (the nearest point within the distance, or the inverse-distance mean of the points within it), a numeric layer 'On holes: <survey>'
  // that Downhole logs ('against a model'), the strip logs and sections read like a block model evaluated onto the holes (#323)
  const sampleSurveyAlongHoles = async (key) => {
    if (metresBlock()) return; // TASKS.csv #5340: the nearest point is found across and up
    if (holeBusy) return;
    if (!(collars || []).some((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z))) { setError(tr("No drillholes can be placed: the project has no collar coordinates. Import the collars to sample \"{key}\" along the holes.", { key })); return; }
    const pts = rows.filter((r) => surveyKey(r) === key);
    const maxDist = Number(holeOpts.dist) > 0 ? Number(holeOpts.dist) : holeSuggest?.maxDist || 25;
    const step = Number(holeOpts.step) > 0 ? Number(holeOpts.step) : holeSuggest?.step || 5;
    const mode = holeOpts.mode === "idw" ? "idw" : "nearest";
    setHoleBusy(true);
    await new Promise((r) => setTimeout(r, 30)); // let the busy line paint
    const t0 = performance.now();
    let res;
    try { res = sampleSurveyOnHoles({ points: pts, collars, survey, desurveyMethod, step, maxDist, mode }); } finally { setHoleBusy(false); }
    const secs = (performance.now() - t0) / 1000;
    if (!res.rows.length) { setError(tr("No drillhole passes within {d} m of a point of \"{key}\". A larger distance reaches farther, and the values are then less local.", { d: maxDist, key })); return; }
    const name = uniqueName(`On holes: ${key}`, (customLayers || []).map((l) => l.name));
    setCustomLayers((p) => [...p, { id: newCustomLayerId(), name, rows: res.rows, sourceSurvey: key, unit: geophysSurveys?.[key]?.units || null }]);
    const args = { name, holes: res.holes.toLocaleString(), rows: res.rows.length.toLocaleString(), d: maxDist, s: step };
    setError({ info: true, text: (mode === "idw"
      ? tr("Added \"{name}\": inverse-distance mean of points within {d} m, every {s} m down {holes} hole(s) ({rows} intervals). Downhole logs and strip logs can show it.", args)
      : tr("Added \"{name}\": the nearest point's value within {d} m, every {s} m down {holes} hole(s) ({rows} intervals). Downhole logs and strip logs can show it.", args))
      + (res.emptyM > 0 ? " " + tr("{m} m of those holes had no point within {d} m and were left empty.", { m: res.emptyM.toLocaleString(), d: maxDist }) : "") // TASKS.csv #3883 (#3815 (8))
      + " " + tr("({s} s)", { s: secs < 10 ? secs.toFixed(1) : Math.round(secs) }) + (APPARENT_METHODS.has(geophysSurveys?.[key]?.method) ? " " + tr("These are apparent values at plotting points (pseudo-depths): compare them with an inversion, not with the core.") : "") /* #3808 */ });
  };
  const legendDrawn = useMemo(() => robustRange(legendRows.map((r) => r.value)), [legendRows]);
  const legendRange = useMemo(() => { let a = null, b = null; for (const r of legendRows) { const v = r.value; if (typeof v !== "number" || isNaN(v)) continue; if (a === null || v < a) a = v; if (b === null || v > b) b = v; } return { min: a, max: b }; }, [legendRows]);
  // TASKS.csv #3323 — a survey's own legend (an import's log scale, or one edited while there were several) is the one drawn even as the only
  // survey (surveyColourModel), so it is the one shown and edited here too: the pane showed and wrote the flat layer's fields instead
  const ownLegend = manySurveys || !!geophysSurveys[legendKey]?.legend;
  const legendMeta = (ownLegend && geophysSurveys[legendKey]?.legend) || null;
  // TASKS.csv #1787 — the point-survey legend's edits, routed to the survey's own legend (#1587) or the one flat layer's store fields
  const ptsLegendUpdate = (_id, patch) => {
    if (ownLegend) { updateGeophysSurvey(legendKey, { legend: { ...(geophysSurveys[legendKey]?.legend || {}), ...patch } }); return; } // #1587; #3323
    if ("min" in patch) setGeophysPtsMin(patch.min);
    if ("max" in patch) setGeophysPtsMax(patch.max);
    if ("colorMode" in patch) setGeophysPtsColorMode(patch.colorMode);
    if ("stops" in patch) setGeophysPtsStops(patch.stops);
  };
  // TASKS.csv #538 — gridding used EVERY imported survey at once (a mag survey in nT blended with a gravity or
  // radiometric one) and filled the whole bounding box. Now one survey, blanked beyond a distance from the data.
  const idwKey = measuredList.some((s) => s.key === idwSurvey) ? idwSurvey : measuredList[0]?.key || ""; // #3511 — a positions-only survey is not gridded
  const idwRows = useMemo(() => (geoPane === "points" ? rows.filter((r) => surveyKey(r) === idwKey) : []), [geoPane, rows, idwKey]); // #4070 part 2: the Grid step is always there (was opened by a button)
  // TASKS.csv #1783 (review #1646, Kodiak) — a 3D point cloud (an inversion model imported as points) is gridded one depth slice at a time
  const idwDefaults = usePointDefaults(idwRows, {}, idwRows.length > 0); // TASKS.csv #3883 (#3803) — in the worker, kept per survey
  const idwShape = idwDefaults?.shape || null;
  const [idwZ, setIdwZ] = useState({ lo: "", hi: "" });
  const [levelSet, setLevelSet] = useState({ step: "", lo: "", hi: "" }); // TASKS.csv #3420 — every N m between lo and hi
  // TASKS.csv #3322 — both boxes empty: the proposed slice (the level with the most points), not every depth at once; one typed: the other end of the cloud
  const idwSliceProp = idwDefaults?.sliceProp || null;
  const idwZAuto = !!idwSliceProp && idwZ.lo === "" && idwZ.hi === "";
  const idwZLo = idwZAuto ? idwSliceProp.lo : idwZ.lo === "" ? -Infinity : Number(idwZ.lo), idwZHi = idwZAuto ? idwSliceProp.hi : idwZ.hi === "" ? Infinity : Number(idwZ.hi);
  const idwSlice = useMemo(() => {
    if (!idwShape?.is3D) return idwRows;
    return idwRows.filter((r) => Number.isFinite(r.z) && r.z >= idwZLo && r.z <= idwZHi);
  }, [idwRows, idwShape, idwZLo, idwZHi]);
  const idwSuggest = usePointDefaults(idwRows, { slice: { lo: idwZLo, hi: idwZHi } }, !!idwDefaults && idwSlice.length > 0)?.grid || null; // #3883 (#3803) — the slice's grid defaults in the worker (stacked for a 3D cloud: #3810) // the slice's own spacing (#1783); lines with no line column, the 4,000,000-cell limit (#3322)
  // TASKS.csv #4243 (Kendal review) — magnetic or gravity readings on lines open on minimum curvature, the gridder the pane itself calls the usual one (16.3 nT rms off the contractor's grid by IDW, 8.3 by minimum curvature,
  // and 7 times rougher across the lines); IDW stays the quick look, and anything the user chose stays chosen
  const idwAutoMethod = idwSuggest && /line/.test(idwSuggest.basis || "") && ["mag", "grav"].includes(SURVEY_METHODS[geophysSurveys[idwKey]?.method]?.group) ? "mincurv" : "idw";
  const idwMethod = idwMethodPick || idwAutoMethod;
  const idwAutoCell = idwSuggest?.cell || 25; // #2562 — a quarter to a half of the spacing; #3322 — never over the cell limit
  const idwCellSize = idwCellText === "" ? idwAutoCell : Math.max(0.1, Number(idwCellText) || idwAutoCell);
  const idwAutoBlank = idwSuggest ? blankForCell(idwSuggest.distance, idwCellSize) : null; // #3322 — a typed cell carries the blanking: at least 1.5 cells
  // TASKS.csv #3420 (review #3195) — 'every N m between … and …': one IDW grid per level of a 3D cloud (surveyGridRun.js)
  const levelStepAuto = idwSliceProp ? (idwSliceProp.layered ? idwSliceProp.gap : idwSliceProp.thickness) : null;

  const projectNow = useRef(project); projectNow.current = project; // #6031
  const store = useStore(), storeNow = useRef(store); storeNow.current = store; const everything = () => storeNow.current; // #6060 — all the project holds, as it is when a file's CRS is weighed
  const importFile = async (file) => {
    if (!file) return;
    const pick = pickNow.current; // #5666
    const here = startBatch(); // #5487 — its rows go to the project it started in; its message only if that is still shown
    setError(null);
    { const refusal = await textTableRefusal(file); if (refusal) { setError(refusal); return; } } // #2847 — a .gdb or any binary file
    // TASKS.csv #481 — check the header BEFORE parsing: a 320 MB ZTEM inversion mesh CSV (7.2 M cells with
    // I, J, K and centroid columns) was read whole as "survey points" and froze the app.
    const head = await file.slice(0, 64 * 1024).text().catch(() => "");
    const firstLine = (head.split(/\r?\n/)[0] || "").toLowerCase();
    const cols = firstLine.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const blocky = (cols.includes("i") && cols.includes("j") && cols.includes("k")) || /centroid|xinc|yinc|zinc|\bdx\b|block/.test(firstLine);
    if (blocky) {
      setError(tr("\"{name}\" looks like a BLOCK MODEL (cell indices / centres{v}), not a point survey. Import it under 3D Modelling → Block models → Import → CSV.", { name: file.name, v: file.size > 50e6 ? tr(", {v} MB", { v: (file.size / 1e6).toFixed(0) }) : "" }));
      return;
    }
    if (file.size > STREAM_FROM_BYTES) { await openStreamedCsv(file, head); return; } // #1351 — was refused above 150 MB
    parseTableFile(file).then(async (t0) => { // TASKS.csv #444 — shared reader: comma decimals + encoding fallback
        const hl = headerlessTable(t0.headers, t0.rows), t = hl ? { ...t0, headers: hl.headers, rows: hl.rows } : t0; // TASKS.csv #3805 — a first row of numbers is data, not the column names
        const res = { data: t.rows, meta: { fields: t.headers }, note: t.note };
        { const r = tableRefusal(file.name, t.headers, t.rows, "point", head); if (r) { setError(r); return; } } // #3320 — before the column picker
        // TASKS.csv #484 — columns are matched on the words in each header (Easting_X, Raw_Mag_nT...), once per
        // file. Not sure which is which -> the column picker below (shared with .xyz), never a dead end.
        const cols = hl ? { ...guessGeophysColumns([]), x: t.headers[0], y: t.headers[1], z: t.headers[2], value: t.headers[3] || "" } : guessGeophysColumns(res.meta.fields || []); // #3805 — the first three columns are X, Y, Z and a fourth is the value, as for a headerless .xyz (#3737)
        const openPicker = (why, extra = {}) => {
          openPick(pick, { headerEpsg: geosoftHeaderEpsg(head) /* #2832 */, ...extra, fileName: file.name, columns: res.meta.fields || [], rows: res.data, source: "csv", xCol: cols.x, yCol: cols.y, zCol: cols.z, valueCol: cols.value, lineCol: cols.line, fidCol: cols.fid, labelCol: cols.label, ...cleaningDefaults(res.meta.fields || []) /* #1583 */ });
          setError({ info: true, text: tr("{why} Pick the columns below, then Import.", { why }) });
        };
        if (hl) { openPicker(tr("\"{name}\" has no header line (its first row, {first}, is a reading): all {n} rows kept, columns named Column 1, 2, 3 …, taken as X, Y, Z.", { name: file.name, first: Object.values(hl.rows[0]).slice(0, 3).join(", "), n: hl.rows.length.toLocaleString() })); return; } // TASKS.csv #3805
        if (!cols.ok) {
          const missing = [!cols.x && "X / easting", !cols.y && "Y / northing", !cols.value && "the measured value"].filter(Boolean).join(", ");
          openPicker(tr("\"{name}\": couldn't tell which column is {missing} from the headers ({fields}).", { name: file.name, missing, fields: (res.meta.fields || []).join(", ") || tr("none") }) + (cols.x && cols.y && !cols.value ? " " + tr("If the file only lists positions (electrodes, stations), choose \"(none: positions only)\" for Value.") : "")); // #3447
          return;
        }
        // TASKS.csv #2395 — several radiometric channels (TC, K, eU, eTh): the picker, each ticked channel its own survey
        if (isMultiRadiometric(cols.valueCandidates)) {
          const ch = radiometricChannels(cols.valueCandidates);
          openPicker(tr("\"{name}\" holds {n} radiometric channels ({list}): tick the ones to import, each as its own survey.", { name: file.name, n: ch.length, list: ch.map((c) => c.col).join(", ") }), { channels: ch.map((c) => c.col), channelPick: ch.map((c) => c.col), channelRatios: ratioJobs(ch).length > 0, ...thinFor(res.data.length, ch.length + ratioJobs(ch).length) /* #4238 */ });
          return;
        }
        // TASKS.csv #2081 — several kinds of measurement (MX beside RHO): the picker, each ticked column its own survey
        { const more = otherMeasurementColumns(res.meta.fields || [], res.data, cols); if (more.length) { const ch = [cols.value, ...more]; openPicker(tr("\"{name}\" holds several measurements ({list}): tick the ones to import, each as its own survey.", { name: file.name, list: ch.join(", ") }), { channels: ch, channelPick: ch, channelRatios: false, ...thinFor(res.data.length, ch.length) /* #4238 */ }); return; } }
        // TASKS.csv #3852 (#3808) — a big CSV read whole: the picker, with the same 'Keep 1 in n' as the .xyz route (#3208); it was read in full, every reading a point in the 3D view
        if (res.data.length > THIN_FROM_ROWS) {
          openPicker(tr("\"{name}\" has {n} readings, and every reading is a point in the 3D view: choose how many to keep.", { name: file.name, n: res.data.length.toLocaleString() }), { thin: { total: res.data.length, keepEvery: suggestKeepEvery(res.data.length, undefined, (layers.geophys_pts || []).length) } });
          return;
        }
        // TASKS.csv #5611 — x / y that could be degrees or a small local grid: asked in the column picker, as the other imports ask (#5593)
        const degrees = surveyDegrees({ project, rows: res.data, x: cols.x, y: cols.y, source: geophysSourceEpsg, header: geosoftHeaderEpsg(head) });
        if (degreesText(degrees)) { openPicker(degreesText(degrees)); if (degrees === "untied") setError(null); /* #5994 — the picker says it, and there is no "then Import" */ return; }
        const parsed = rowsToGeophysPoints(res.data, cols);
        const bad = parsed.filter((r) => !Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.value));
        let good = parsed.filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value)).map((r) => ({ ...r, _src: file.name }));
        const noZ = good.filter((r) => r.z == null).length; // #365
        if (!good.length) {
          openPicker(tr("\"{name}\": none of its {n} row(s) had numbers in {x} / {y} / {value}.", { name: file.name, n: res.data.length.toLocaleString(), x: cols.x, y: cols.y, value: cols.value }));
          return;
        }
        // Longitude/latitude columns and no Source CRS typed: they can only be WGS84.
        const mineSrc = isMineSource(geophysSourceEpsg); // #2684 — 'Local mine grid' as the Source CRS
        // TASKS.csv #2832 — no Source CRS set: the file's Geosoft header ('/ Projection:"WGS 84"', '/ Unit:dega') says it (degree-like X / Y
        // with nothing stating them were asked about above, #5611)
        const hdrEpsg = !mineSrc && !geophysSourceEpsg && !cols.geographic ? geosoftHeaderEpsg(head) : null;
        const srcEpsg = mineSrc ? "" : geophysSourceEpsg || (cols.geographic ? "4326" : "") || (hdrEpsg ? String(hdrEpsg) : "");
        let reprojectNote = hdrEpsg ? " " + tr("Its header names {crs} (EPSG:{epsg}), so its X / Y were read in it.", { crs: crsName(hdrEpsg) || `EPSG:${hdrEpsg}`, epsg: hdrEpsg }) : "";
        // TASKS.csv #4160 — a project whose CRS was never chosen takes the file's (#615), else keeps its coordinates: never the placeholder
        let toEpsg = projectTargetEpsg(project);
        if (!mineSrc && !toEpsg && srcEpsg && project?.crsSet === false) {
          const g = await rowsOntoGrid(project, good, srcEpsg), a = g ? null : unsetProjectCrs(srcEpsg, placeIn(srcEpsg, good), file?.name); // g: #5304 — a local grid stays
          if (g) { good = g.rows; reprojectNote += g.note; }
          if (a) { setEpsg(a); toEpsg = a; reprojectNote += tr(" Project CRS set to EPSG:{epsg}.", { epsg: a }); }
        }
        if (degreesUnplaced(project, srcEpsg, toEpsg)) { setError(unplacedText()); return; } // #6015
        if (!mineSrc && !srcEpsg) { const a = await askCrsIfUnset(() => projectNow.current, { file: file.name, headers: res.meta.fields, rows: res.data, x: cols.x, y: cols.y, points: good, gone: here }); if (a === undefined) return; } // #6031
        if (mineSrc) { const m = mineRowsToProject(good, project); good = m.rows; reprojectNote = m.note; }
        else if (srcEpsg && toEpsg && Number(srcEpsg) !== Number(toEpsg)) {
          let failed = 0;
          good = good.map((r) => {
            const p = reprojectXY(r.x, r.y, srcEpsg, toEpsg);
            if (!p) { failed++; return r; }
            return { ...r, x: p.x, y: p.y };
          });
          reprojectNote += failed // += : #2832 keeps the header / degrees sentence before it
            ? tr(" Couldn't resolve a proj4 definition for EPSG:{srcEpsg} or EPSG:{epsg} — no reprojection happened.", { srcEpsg, epsg: toEpsg })
            : tr(" Reprojected from EPSG:{srcEpsg}{v} to the project's EPSG:{epsg}.", { srcEpsg, v: !geophysSourceEpsg && cols.geographic ? tr(" (longitude/latitude columns)") : "", epsg: toEpsg });
        }
        { const named = await keepOrReplace(good); if (!named) return; /* #5435 taken down */ good = named.rows; reprojectNote += named.note; } // #3319 — another file of the same name: asked
        const replacedN = replaceSurveyPoints(rows, good).replaced; // #600 — for the notice; the update below does the same
        setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, good).rows }));
        // #3808 — the method once (the depth check below reads it); an IP or DC column at pseudo-depths is its apparent method
        const gGuess = methodWithHint(guessSurveyMethodFrom(cols.value, good.map((r) => r.label), { columns: res.meta.fields || [] } /* #3323 — MT columns */), methodHint, { header: cols.value }) /* #3400; #4248 */;
        const gDeep = (gGuess === "ip" || gGuess === "res") && downholeLikeness(good, collars, terrain ? (x, y) => terrainElevationAt(terrain, x, y) : null)?.isDownhole;
        const gMethod = gDeep ? (gGuess === "ip" ? "ip_app" : "res_app") : gGuess;
        if (gMethod && !geophysSurveys[file.name]?.method) updateGeophysSurvey(file.name, surveyMetaFor(gMethod, good.map((r) => r.value))); // #1151 — from the value column's name; #3323 — a log legend for resistivity
        if (replacedN) reprojectNote += tr(" Replaced the {replacedN} point(s) of the earlier import of this file.", { replacedN: replacedN.toLocaleString() });
        const zNote = noZ ? tr(" {noZ} point(s) have no elevation: they are kept for modelling with \"sensor at a fixed height above terrain\", and are not drawn in 3D.", { noZ }) : ""; // #365
        const readNote = res.note ? ` ${res.note.trim()}` : ""; // #444 — comma decimals / encoding, said out loud
        // TASKS.csv #1709 (review #1645, Copley) — 2,619 downhole susceptibility readings imported as a surface survey without a word
        const dh = downholeLikeness(good, collars, terrain ? (x, y) => terrainElevationAt(terrain, x, y) : null);
        // TASKS.csv #3808 (Scottie Gold) — an IP / DC file's points at depth are a pseudo-section's plotting points: apparent values, not readings down the holes.
        // Named so (and labelled apparent on the card) instead of 'downhole readings' with a label the card did not show
        const electrical = ["ip", "res", "ip_app", "res_app"].includes(gMethod);
        const dhNote = dh?.isDownhole && electrical ? tr(" Points at depth ({pct}% over 10 m below the {ground}, typically {med} m): a DC / IP pseudo-section's apparent values. Compare with an inversion, not the core.", { pct: Math.round(100 * dh.share), ground: terrain ? tr("terrain") : tr("nearest collar"), med: Math.round(dh.medianDropM) })
          : dh?.isDownhole && !gMethod && !geophysSurveys[file.name]?.method ? tr(" These look like downhole readings, not stations ({pct}% over 10 m below the {ground}, typically {med} m, up to {max} m): import them with the drillholes as a constraint.", { pct: Math.round(100 * dh.share), ground: terrain ? tr("terrain") : tr("nearest collar"), med: Math.round(dh.medianDropM), max: Math.round(dh.maxDropM) }) : dh?.isDownhole ? tr(" These look like downhole readings, not stations ({pct}% over 10 m below the {ground}, typically {med} m, up to {max} m): gridding flattens them; inversions take them as stations.", { pct: Math.round(100 * dh.share), ground: terrain ? tr("terrain") : tr("nearest collar"), med: Math.round(dh.medianDropM), max: Math.round(dh.maxDropM) }) : "";
        if (dh?.isDownhole && !electrical && !gMethod && !geophysSurveys[file.name]?.method) updateGeophysSurvey(file.name, { method: "magsus_downhole", units: SURVEY_METHODS.magsus_downhole.units });
        const others = cols.valueCandidates.filter((c) => c !== cols.value);
        const colNote = tr(" Columns: X = {x}, Y = {y}, Z = {v}, value = {value}{v2}.", { x: cols.x, y: cols.y, v: cols.z || tr("(none)"), value: cols.value, v2: others.length ? tr(" (also looked like measurements: {others} — import again and pick one to use it instead)", { others: others.join(", ") }) : "" });
        if (!here(true)) setError({ info: true, text: tr("Imported {good} point(s) from \"{name}\"{v}.{colNote}{zNote}{reprojectNote}{readNote}{dhNote}", { dhNote, good: good.length.toLocaleString(), name: file.name, v: bad.length ? tr("; skipped {bad} row(s) missing x/y or a value", { bad: bad.length }) : "", colNote, zNote, reprojectNote, readNote }) });
    }).catch((err) => setError({ info: false, ...readFailure([{ file: file, error: err }]) }));
  };

  // Default drape elevation: average collar elevation if holes are loaded (drapes usually make most
  // sense roughly at surface/collar level), otherwise 0 — either way it's just a starting point, the
  // per-raster elevation slider below moves it.
  const drapeAt = useMemo(() => defaultDrapeElevation({ collars, voxelModels, surfaceSamples }), [collars, voxelModels, surfaceSamples]); // #2075 — and where it came from
  const defaultElevation = drapeAt.z; // #1856
  // TASKS.csv #2294 — boundaries and claims are surface features: on a project drilled from underground the highest collar (the #2269 rule), not
  // the collar median, a mine level half-way down the fans
  const boundaryElevation = useMemo(() => planElevation({ collars, survey, voxelModels, surfaceSamples }).z, [collars, survey, voxelModels, surfaceSamples]);

  // TASKS.csv — raster import UI itself moved to its own Raster module (user request); this stays
  // here ONLY so a .tif/.gxf dropped directly on the Geophysics tab (see onDrop below) still imports
  // exactly like before instead of forcing a tab-switch mid-drag. Uses the same buildRasterImport()
  // helper (raster.js) the Raster module's own import button calls — one shared parse/message path.
  const importRaster = async (file, side = {}) => { // side: { world, xml, prj } dropped with it (TASKS.csv #2901, as the raster pane's picker pairs them)
    if (!file) return;
    setRasterError({ info: true, text: tr("Importing {name}…", { name: file.name }) }); // a large GeoTIFF takes a few seconds
    const job = beginJob(file.name); // TASKS.csv #3963 — a plain file import belongs to the project it started in too
    try {
      const worldFile = side.world ? parseWorldFile(await side.world.text(), side.world.name) : null;
      const { sideCrs, unread } = await sideFileCrs(side); // #4277 — the .xml, the .prj, then a Geosoft .gi
      const { raster, msg, crsAssumed } = await buildRasterImport(file, { epsg: projectTargetEpsg(project), defaultElevation, chooseProjectEpsg: onLocalGrid(project) ? null /* #5304 */ : projectEpsgChooser({ isEmpty: projectIsEmpty, setEpsg, fileName: file.name, live: job.isLive, crsUnset: project?.crsSet === false /* #4160 */ }), tie: tieOf(project), worldFile, sideCrs }); // #607; tie: #2587; worldFile, sideCrs: #2901; live: #3963
      if (crsAssumed && (await askCrsOfPoints(() => projectNow.current, { pick: pickOf(file), gone: () => !job.isLive(), file: file.name, points: boxCorners(raster.bbox) })) === undefined) { setRasterError(null); return; } // #6051
      if (!(await landed(job))) { setRasterError(null); return; } // TASKS.csv #3963 — into the project it started in (its message went with it)
      const drape = rasterDrapeElevation({ collars, voxelModels, surfaceSamples, bbox: raster.bbox, rasters, fileName: file.name, stations: layers?.geophys_pts /* #2868 */ }); // #1856; #1505
      addRaster({ ...raster, elevation: drape.z });
      setRasterError({ info: true, text: `${msg} ${rasterPlacedNote(drape, !!terrain && raster.drapeMode !== "flat")}${unread ? ` ${tr("\"{file}\" not read.", { file: unread })}` : ""}` }); // unread: #4277; TASKS.csv #4105 (words offset): the tip about the Raster tab is gone
    } catch (err) {
      if (job.gone) { setRasterError(null); return; } // #3963 — its project is gone and the banner said so
      setRasterError(failNote("raster", err));
    } finally { job.end(); } // #3963
  };

  // TASKS.csv #77 — SRTM/DEM import (GeoTIFF only, see raster.js's readDemTile comment on why .hgt
  // isn't supported). Replaces any existing terrain — the store only holds one at a time (see
  // store.jsx's note on why a list wasn't worth the extra UI for a first pass) — but accepts MULTIPLE
  // files in one go and mosaics them into that one terrain surface (bug fix + feature, user report:
  // two adjacent SRTM tiles wouldn't display and the user wanted them combined into one DEM — see
  // raster.js parseDEMFiles's header comment for the full story). Also now reprojects a geographic
  // (lon/lat) source into the project's own EPSG automatically when it can — that's the actual fix for
  // "imported but won't display": an un-reprojected lon/lat DEM was landing at coordinates numerically
  // unrelated to (and roughly 500,000 units away from) the rest of a UTM-metres project.
  const importTerrain = async (fileList) => {
    const grid = (f) => /\.(tiff?|grd|gxf|ers)$/i.test(f.name);
    const files = Array.from(fileList || []).filter(Boolean).sort((a, b) => grid(b) - grid(a)); // #4758 — not a .tfw first: files[0] names the DEM
    if (!files.length) return;
    setTerrainError(null);
    setTerrainBusy(true);
    const job = beginJob(tr("Terrain")); // TASKS.csv #3953
    try {
      // TASKS.csv #422 — crop to the drillholes (+ buffer) unless the user wants the whole tile.
      const cc = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
      const cropTo = demCrop && cc.length ? (() => { const xs = cc.map((c) => c.x), ys = cc.map((c) => c.y); const b = Math.max(1000, Number(demCropBuffer) || 2000); return [arrMin(xs) - b, arrMin(ys) - b, arrMax(xs) + b, arrMax(ys) + b]; })() : null;
      const tie = tieOf(project); // TASKS.csv #2648 — a tied local grid: the DEM comes into the grid through the tie
      const parsed = await parseDEMFiles(files, tie ? null : projectTargetEpsg(project) /* #4160 — not into the placeholder */, demSourceEpsg.trim() || null, { cropTo, gridMax: terrainDetail, tie, untiedGrid: onLocalGrid(project) && !tie /* #5902 */, mineSource: mineSourceOf(project) /* #2684 */, chooseProjectEpsg: onLocalGrid(project) ? null /* #5304 */ : projectEpsgChooser({ isEmpty: projectIsEmpty, setEpsg, fileName: files[0]?.name || "the DEM", live: job.isLive, crsUnset: project?.crsSet === false /* #4160 */ }), askUnit: askElevationUnit, askMerge: askMergeHeights }); // override: #419; chooser: #607; live: #3963
      if (!parsed) return; // #5400 — the feet / metres question was dismissed
      if (!demSourceEpsg.trim() && !parsed.epsgTag && (await askCrsOfPoints(() => projectNow.current, { gone: () => !job.isLive(), file: files[0].name, points: boxCorners(parsed.bbox) })) === undefined) return; // #6051
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      const [xmin, ymin, xmax, ymax] = parsed.bbox;
      if (terrain && !await askConfirm(tr("Replace the current terrain (\"{name}\") with \"{name2}\"? Only one terrain surface is supported at a time.", { name: terrain.name, name2: parsed.name }))) {
        setTerrainBusy(false);
        return;
      }
      addTerrain({ name: parsed.name, bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null, verticalEpsg: parsed.verticalEpsg }); // noDataMask: #421
      const metric = isMetricProjectedEpsg(project?.epsg); // #2127 — metres on a metric project
      let msg = metric ? tr("Imported \"{name}\" as a {gridW}×{gridH} terrain mesh (source {srcWidth}×{srcHeight}px, {v} × {v2} m){v3}.", { name: parsed.name, gridW: parsed.gridW, gridH: parsed.gridH, srcWidth: parsed.srcWidth, srcHeight: parsed.srcHeight, v: Math.round(xmax - xmin).toLocaleString(), v2: Math.round(ymax - ymin).toLocaleString(), v3: parsed.tileCount > 1 ? tr(" from {tileCount} merged tiles", { tileCount: parsed.tileCount }) : "" }) : tr("Imported \"{name}\" as a {gridW}×{gridH} terrain mesh (source {srcWidth}×{srcHeight}px, {v}×{v2} world units){v3}.", { name: parsed.name, gridW: parsed.gridW, gridH: parsed.gridH, srcWidth: parsed.srcWidth, srcHeight: parsed.srcHeight, v: (xmax - xmin).toFixed(0), v2: (ymax - ymin).toFixed(0), v3: parsed.tileCount > 1 ? tr(" from {tileCount} merged tiles", { tileCount: parsed.tileCount }) : "" });
      if (parsed.reprojectedTo) {
        msg += tr(" Reprojected from {v}EPSG:{epsgTag} to the project's EPSG:{reprojectedTo} on import.", { v: parsed.epsgOverridden ? tr("the Source CRS you set, ") : tr("its native "), epsgTag: parsed.epsgTag, reprojectedTo: parsed.reprojectedTo });
      }
      const srcCell = parsed.srcCellM ?? Math.sqrt(((parsed.bbox[2] - parsed.bbox[0]) * (parsed.bbox[3] - parsed.bbox[1])) / Math.max(1, parsed.readPixels)); // srcCellM: a tied grid's source cell, measured before the tie (#2648)
      if (parsed.cropped) { // #422
        msg += tr(" Cropped to the drillholes + {v} m: read {readPixels} of {fullPixels} source pixels. Source cell ≈ {src} m, mesh spacing ≈ {v2} m{finer}.", { v: Math.max(1000, Number(demCropBuffer) || 2000), readPixels: parsed.readPixels.toLocaleString(), fullPixels: parsed.fullPixels.toLocaleString(), v2: (((parsed.bbox[2] - parsed.bbox[0]) / Math.max(1, parsed.gridW - 1))).toFixed(0), src: Math.round(srcCell), finer: srcCell > 1.5 * (parsed.bbox[2] - parsed.bbox[0]) / Math.max(1, parsed.gridW - 1) ? tr(" (finer than the source: it interpolates, it adds no detail)") : "" }); // #1249
      } else if (parsed.reprojectNote) {
        msg += tr(" Note: {reprojectNote}", { reprojectNote: parsed.reprojectNote });
      } else if (!tie && parsed.epsgTag && projectTargetEpsg(project) && Number(parsed.epsgTag) !== Number(project.epsg)) { // #4160 — no 'doesn't match' against the placeholder
        msg += tr(" Note: this file's own CRS tag (EPSG:{epsgTag}) doesn't match the project's EPSG:{epsg} — no reprojection happens on import.", { epsgTag: parsed.epsgTag, epsg: project.epsg });
      }
      const heights = terrainHeightNote(parsed); if (heights) msg += " " + heights; // #5400, #5514, #5515
      if (parsed.tiedNote) msg += " " + parsed.tiedNote; // #2648 — said whether cropped or not
      if (parsed.noDataNote) msg += parsed.noDataNote; // #421
      // TASKS.csv #1620 — the new ground against the collars, as the online fetch already checks: a terrain in the wrong units or datum shows here
      const dz = collarTerrainOffset(cc, { bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null });
      if (dz && Math.abs(dz.median) > 100) msg += " " + tr("The {n} collars over it sit a median {d} m {dir} this terrain: check its units and vertical datum before relying on it.", { n: dz.n, d: Math.round(Math.abs(dz.median)).toLocaleString(), dir: dz.median > 0 ? tr("above") : tr("below") });
      setTerrainError({ info: !(dz && Math.abs(dz.median) > 100), text: msg });
    } catch (err) {
      setTerrainError(failNote("terrain", err));
    } finally {
      setTerrainBusy(false);
      job.end(); // TASKS.csv #3953
    }
  };

  // TASKS.csv #894 — terrain from survey points (CSV / TXT / XYZ: x, y, z columns) or contour lines and points in a DXF,
  // for a project with no DEM: a TIN sampled onto the usual node grid (lib/terrainFromPoints.js, loaded on use). Points
  // are taken to be in the project CRS; a file whose X / Y all fit longitude / latitude is reprojected from WGS 84.
  const pointsTerrainInput = useRef(null);
  // TASKS.csv #1599 — the triangulation, the replace check and the report, shared by a points / contours file and the project's own samples and collars
  // misfitAt / benchNote (TASKS.csv #2589): the points the surface is measured against, and what was done where collars stack
  const finishPointsTerrain = async ({ points, lines, what, name, sourceFile, reprojected, misfitAt = null, benchNote = "", leftOutNote = "", spacingFit = false, reach = null }) => {
    const job = beginJob(tr("Terrain")); // TASKS.csv #3953
    let t;
    try {
    const { terrainFromPointsAsync } = await import("../lib/terrainFromPoints.js");
    t = await terrainFromPointsAsync({ points, lines }, { gridMax: terrainDetail, spacingFit, reach }); // #986 — in a worker; spacingFit: #3036; reach: #3338
    if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the callers clear the busy state)
    } finally { job.end(); } // TASKS.csv #3953 — landed or not, nothing of it is left to cancel
    if (!(await confirmReplaceTerrain(terrain, name))) return; // #2554 — the shared question
    const replaced = replacedTerrainNote(terrain);
    const built = { name, bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask || null, source: { kind: "tin from points", file: sourceFile, points: t.stats.points, nodeM: t.stats.cellM, ...(t.stats.reachM ? { reachM: Math.round(t.stats.reachM) } : {}) } }; // reachM: #3338
    addTerrain(built);
    let msg = replaced + acrossFilled(tr("Built \"{name}\" from {what}: a triangulated surface of {tri} triangles sampled on a {gridW}×{gridH} grid (nodes ≈ {cell} m apart)."), { name, what, tri: t.stats.triangles.toLocaleString(), gridW: t.gridW, gridH: t.gridH, cell: t.stats.cellM.toFixed(1) });
    if (reprojected) msg += " " + tr("The coordinates read as longitude / latitude and were reprojected from WGS 84 to the project's EPSG:{epsg}.", { epsg: reprojected === true ? project.epsg : reprojected }); // #4160 — the EPSG it went to
    // TASKS.csv #3036 — the node spacing follows the points' spacing, within the Terrain detail and the finest grid
    if (t.stats.gridFromSpacing) msg += " " + tr("The grid follows the points' spacing (median {s} m to the nearest neighbour): {n} nodes along the long side rather than the {d} of the Terrain detail.", { s: t.stats.spacingM.toFixed(0), n: t.stats.nodes.toLocaleString(), d: terrainDetail.toLocaleString() });
    if (t.stats.spacingM > 0 && t.stats.cellM > 1.5 * t.stats.spacingM) msg += " " + acrossFilled(tr("The points are closer (median {s} m) than the finest grid over their extent shows (≈ {cell} m): for finer ground, use a smaller area or a DEM."), { s: t.stats.spacingM.toFixed(0), cell: t.stats.cellM.toFixed(0) });
    // TASKS.csv #3034 — the nodes beside points on the edge of their area
    if (t.stats.pointNodes) msg += " " + tr("{n} node(s) beside points at the edge of their area (outside every triangle) take the nearby points' elevations, so every point has ground.", { n: t.stats.pointNodes.toLocaleString() });
    if (leftOutNote) msg += " " + leftOutNote; // #2987
    if (t.stats.densifyCapped) msg += " " + tr("Contour lines got a vertex every {m} m, not every half node spacing ({h} m), to keep about four points per grid node.", { m: t.stats.densifyStepM.toFixed(1), h: t.stats.halfCellM.toFixed(1) }); // #986
    // TASKS.csv #3338 — what the long-edge rule left out, and how far the ground reaches from the points (it said 'no ground is invented' over
    // 41.5 km² drawn up to 2.4 km from a collar)
    if (t.stats.longDropped) msg += " " + tr("{n} triangle(s) with an edge over {m} m were left out.", { n: t.stats.longDropped, m: Math.round(t.stats.maxEdgeM) });
    if (t.stats.reachM) msg += " " + tr("Ground is drawn only up to {r} m from a point (set under 'Ground reaches at most'): {n} more grid cells were left without ground.", { r: Math.round(t.stats.reachM).toLocaleString(), n: t.stats.beyondReach.toLocaleString() });
    if (t.stats.reachMaxM > 0) msg += " " + tr("The ground reaches up to {max} m from its nearest point (median {med} m): beyond the points it is the triangles' guess.", { max: Math.round(t.stats.reachMaxM).toLocaleString(), med: Math.round(t.stats.reachMedianM).toLocaleString() });
    if (lines.length && t.stats.flatPct >= 5) msg += " " + tr("{pct}% of the triangles are flat (all corners on one contour): terraces on hilltops and valley floors, where contours don't say how the ground continues.", { pct: t.stats.flatPct.toFixed(0) });
    if (t.stats.filledCount) msg += " " + tr("{pct}% of the grid ({n} cells) is outside the points and left out of the surface: modelling, inversions and collar checks read no ground there.", { pct: t.stats.filledPct.toFixed(1), n: t.stats.filledCount.toLocaleString(), z: t.stats.fillValue.toFixed(0) });
    // TASKS.csv #3583 (Macpass: 98.1 % of a 670 x 439 grid at 40 m nodes lies outside the collars, spread over 26 km) — most of the grid empty: say what helps
    if (t.stats.filledPct >= 50 && !projArea) msg += " " + tr("Most of the grid is empty because the points lie in far-apart clusters: 'Limit to a drawn area…' over one gives it finer nodes.");
    if (benchNote) msg += " " + benchNote; // #2589
    if (misfitAt?.length) { // #2589 — the surface against the collars it was built from
      const m = surfaceMisfit(misfitAt, built, BENCH_DZ_M);
      // TASKS.csv #3462 — 'Against the 3,770 collars it was built from' after 'from ... 6388 collar(s)': the misfit is read where the surface has
      // ground, so when some of the points lie where it has none, both numbers are said
      if (m.n && m.noGround) msg += " " + tr("Against the {n} of the {total} points it was built from that lie on its ground: median {med} m off, worst {worst} m ({id}), {over} more than {lim} m off.", { n: m.n.toLocaleString(), total: (m.n + m.noGround).toLocaleString(), med: m.median.toFixed(2), worst: (m.worst.dz > 0 ? "+" : "") + m.worst.dz.toFixed(1), id: m.worst.id ?? "?", over: m.over.toLocaleString(), lim: BENCH_DZ_M }) + " " + tr("{n} collar(s) lie where the surface has no ground.", { n: m.noGround.toLocaleString() });
      else if (m.n) msg += " " + tr("Against the {n} collars it was built from: median {med} m off, worst {worst} m ({id}), {over} more than {lim} m off.", { n: m.n.toLocaleString(), med: m.median.toFixed(2), worst: (m.worst.dz > 0 ? "+" : "") + m.worst.dz.toFixed(1), id: m.worst.id ?? "?", over: m.over.toLocaleString(), lim: BENCH_DZ_M })
        + (m.noGround ? " " + tr("{n} collar(s) lie where the surface has no ground.", { n: m.noGround.toLocaleString() }) : "");
    }
    setTerrainError({ info: true, text: msg });
  };
  // TASKS.csv #1599 — a terrain from the elevations already in the project (offline): Lawyers' 4,520 lidar-elevated samples and 446 collars
  const projectZPoints = useMemo(() => {
    const pick = (rows) => (rows || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).map((p) => ({ x: p.x, y: p.y, z: p.z, ...(p.hole_id != null ? { hole_id: p.hole_id } : {}) })); // hole_id: #2589
    // TASKS.csv #2987 (review #2876, WA iron) — collars whose elevation the import filled (13 at the median 438.8 m) were taken as surveyed
    // ground and read as pit benches beside their surveyed twins; two at 0 m were dropped without a word. Only collars whose elevation is
    // measured are used (the shared rule, collarElevationTrust.js #3004: 'assumed' and 'suspect' are left out, and named)
    const suspect = suspectElevationIds(collars);
    const trustOf = (c) => elevationTrust(c, suspect);
    const measured = (collars || []).filter((c) => trustOf(c) === "measured");
    const collarsOut = (collars || []).filter((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y) && trustOf(c) !== "measured").map((c) => ({ hole_id: c.hole_id, why: trustOf(c) }));
    const s = pick(surfaceSamples), c = pick(measured), zeroMissing = zeroMeansMissing([...s, ...c].map((p) => p.z));
    const keep = (p) => !(zeroMissing && p.z === 0);
    return { points: [...s, ...c].filter(keep), samples: s.filter(keep).length, collars: c.filter(keep).length, samplePts: s.filter(keep), collarPts: c.filter(keep), collarsOut }; // samplePts / collarPts: #2589; collarsOut: #2987
  }, [surfaceSamples, collars]);
  // TASKS.csv #2465 (review #2325, WA uranium) — the two NRCan sources were offered on a Western Australian project: off where the collars
  // are plainly outside Canada (its bounding box, with a degree to spare)
  const outsideCanada = useMemo(() => { const at = project?.crsSet !== false && project?.epsg ? collarCentreLonLat(collars, project.epsg) : null; return !!at && !(at.lat > 40.5 && at.lat < 84 && at.lon > -142 && at.lon < -51); }, [collars, project?.epsg, project?.crsSet]);
  // TASKS.csv #2589 — collars stacked at one spot at different RLs (pit benches of different dates): which ground the terrain takes
  // TASKS.csv #3551 (Fireweed rehearsal, Macpass) — the collars drilled from underground (by hole type, starting upward, or a flat-drilled
  // station far under a collar nearby: collarGround.js undergroundCollars) are not the ground. 80 UDDH collars of 559 took the surface 163.6 m
  // down to TU078 with no word, as the per-project check (#2263) stays quiet at 1.8 % upward holes. Left out unless 'Underground collars' keeps them.
  const ugCollars = useMemo(() => undergroundCollars(collars, survey), [collars, survey]);
  const [ugMode, setUgMode] = useState("out");
  const groundCollarPts = useMemo(() => (ugMode === "out" && ugCollars.ids.size ? projectZPoints.collarPts.filter((p) => !ugCollars.ids.has(p.hole_id)) : projectZPoints.collarPts), [projectZPoints, ugCollars, ugMode]);
  const benches = useMemo(() => collarBenches(groundCollarPts), [groundCollarPts]); // #3551: of the collars that can be ground
  // TASKS.csv #3381 (#3195, Galore Creek) — the samples' heights (hand-held GPS, often) went into the ground beside the surveyed collars without
  // asking: with both, which of them the terrain is built from is a choice (both, the default as before; collars only; samples only)
  const [zSource, setZSource] = useState("both");
  const zBoth = projectZPoints.samples > 0 && projectZPoints.collars > 0;
  const zUse = zBoth ? zSource : "both";
  const zCount = (zUse === "collars" ? 0 : projectZPoints.samples) + (zUse === "samples" ? 0 : groundCollarPts.length); // #3551
  const [benchMode, setBenchMode] = useState("all");
  // TASKS.csv #3338 — how far from a sample or collar the project's terrain draws ground: "" = auto (lib/terrainFromPoints.js REACH_*), else metres
  const [reachText, setReachText] = useState("");
  // TASKS.csv #2987 — which collars the terrain leaves out, and why (named, the first few)
  const collarsOutNote = (out) => {
    if (!out?.length) return "";
    const nA = out.filter((o) => o.why === "assumed").length, nS = out.length - nA;
    const ids = out.slice(0, 6).map((o) => o.hole_id).join(", ") + (out.length > 6 ? ", …" : "");
    return tr("{n} collar(s) are left out: {a} with an elevation the import filled in, {s} with one that looks like a missing value ({ids}).", { n: out.length.toLocaleString(), a: nA.toLocaleString(), s: nS.toLocaleString(), ids });
  };
  const terrainFromProject = async () => {
    setTerrainError(null);
    setTerrainBusy(true);
    try {
      const { samplePts: allSamplePts } = projectZPoints, allCollarPts = groundCollarPts; // #3551 — without the underground collars unless kept
      const areaBox = projAreaBox(projArea, project?.epsg); // #3095 — the drawn area in project coordinates
      const inArea = (p) => !areaBox || (p.x >= areaBox[0] && p.x <= areaBox[2] && p.y >= areaBox[1] && p.y <= areaBox[3]);
      const samplePts = zUse === "collars" ? [] : allSamplePts.filter(inArea), collarPts = zUse === "samples" ? [] : allCollarPts.filter(inArea), samples = samplePts.length; // #3381; #3095
      const picked = pickBenchGround(collarPts, benches.n ? benchMode : "all"); // #2589
      const points = [...samplePts, ...picked.points], nc = picked.points.length;
      const benchNote = !benches.n ? ""
        : benchMode === "lowest" ? tr("Where collars stack, the lowest was kept ({n} higher collar(s) left out): the latest pit floor, not the original topography.", { n: picked.dropped.toLocaleString() })
        : benchMode === "highest" ? tr("Where collars stack, the highest was kept ({n} lower collar(s) left out): the surface is nearest the original ground, without the pit floor.", { n: picked.dropped.toLocaleString() })
        : tr("{n} collars sit {dz} m or more above or below another within {r} m ({spots} place(s)): benches or levels? The surface there is not the topography." /* #3551: no pit assumed */, { n: benches.n.toLocaleString(), r: BENCH_R_M, dz: BENCH_DZ_M, spots: benches.spots.toLocaleString(), max: benches.maxDz.toFixed(1) });
      // TASKS.csv #2263 (review #2174) — collars drilled from underground levels make a surface through the mine, not the ground (a TIN at
      // RL 102-351 under a surface near 400): ask, and name it for what it is
      const ug = collarsLookUnderground(collars, survey);
      if (ug.underground && !await askConfirm(tr("The collars look like underground collars ({upward} hole(s) drilled up, {stacked} stacked pair(s)): a surface through them follows mine levels, not ground.", { upward: ug.upward, stacked: ug.stacked }) + "\n\n" + tr("OK — build it anyway, named 'Surface through the collars'.") + "\n" + tr("Cancel — don't build it (import a DEM or fetch SRTM for the real ground)."))) return;
      await finishPointsTerrain({ points, lines: [], what: tr("{s} surface sample(s) and {c} collar(s) of this project", { s: samples, c: nc }), name: ug.underground ? "Surface through the collars" : zUse === "collars" ? "Terrain from collars" : zUse === "samples" ? "Terrain from samples" : "Terrain from samples and collars" /* the source in the name: #3381 */, sourceFile: "project surface samples and collars", reprojected: false, misfitAt: picked.points, benchNote, leftOutNote: [collarsOutNote(projectZPoints.collarsOut), ugCollars.ids.size ? `${undergroundCollarsText(ugCollars)} ${ugMode === "out" ? tr("They were left out of the terrain; 'Underground collars' can keep them.") : tr("They were kept in the terrain, as chosen under 'Underground collars'.")}` : ""].filter(Boolean).join(" ") /* #3551 */, spacingFit: true, reach: Number(reachText) > 0 ? Number(reachText) : "auto" /* #3338 */ }); // name: #2263; misfitAt, benchNote: #2589; leftOutNote: #2987; spacingFit: #3036
    } catch (err) {
      setTerrainError(failNote("build", err));
    } finally {
      setTerrainBusy(false);
    }
  };
  const importPointsTerrain = async (file) => {
    if (!file) return;
    setTerrainError(null);
    setTerrainBusy(true);
    try {
      const raw = /\.dxf$/i.test(file.name) ? await readDXF(file) : await file.text(); // #5369
      let text = /\.dxf$/i.test(file.name) ? raw : skipPreamble(raw).text; // #1666 — a contractor's notes above the header
      // TASKS.csv #1589 — a GEM / Geosoft .xyz ('/X Y elev rawmag ...' header lines, 'line 6412.1' markers) is read by the Point
      // survey's own parser and laid out as a table (a missing cell written NaN keeps the columns aligned); it was refused as
      // 'no X, Y and elevation columns found'
      if (/\.xyz$/i.test(file.name) && /^\s*\//.test(raw)) { const { columns, rows: xr } = parseXYZ(raw); text = [columns.join(" "), ...xr.map((r) => columns.map((c) => (r[c] == null || r[c] === "" ? "NaN" : r[c])).join(" "))].join("\n"); }
      let points = [], lines = [], what, unitNote = "", named = {}, table = {};
      if (/\.dxf$/i.test(file.name)) {
        const d = parseDXF(text); unitNote = dxfUnitNote(text); // #5685
        for (const pl of d.polylines || []) {
          const pts = pl.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
          if (pts.length === 1) points.push(pts[0]); else if (pts.length > 1) lines.push(pts);
        }
        if (!points.length && !lines.length) throw new Error(tr("{name} has no strings or points with elevations (a plan drawing at elevation 0 has none): a terrain needs heights.", { name: file.name }));
        what = tr("{l} contour line(s) and {p} point(s)", { l: lines.length, p: points.length });
      } else {
        const spaced = /\.xyz$/i.test(file.name) || !/[,;\t]/.test(text.slice(0, 2000)); // XYZ / whitespace-separated: runs of spaces are one separator
        const rows = Papa.parse(text.trim(), { skipEmptyLines: true, delimiter: spaced ? " " : "" }).data.map((r) => (spaced ? r.filter((c) => String(c).trim() !== "") : r));
        const numeric = (r) => r.slice(0, 3).every((c) => Number.isFinite(Number(String(c).replace(",", "."))));
        const header = rows.length && !numeric(rows[0]) ? rows[0] : null;
        const { guessXYZ } = await import("../lib/terrainFromPoints.js");
        const g = header ? guessXYZ(header) : { x: 0, y: 1, z: 2 };
        const col = (k) => (header ? header.indexOf(g[k]) : g[k]);
        if (header) named = g; // #5903
        if (header) table = { headers: header, get rows() { return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]]))); } }; // #6031 — read only when the CRS is asked
        const [ix, iy, iz] = [col("x"), col("y"), col("z")];
        if (ix < 0 || iy < 0 || iz < 0) throw new Error(tr("{name}: no X, Y and elevation columns found (headers such as Easting, Northing, Elevation, or three numbers per line).", { name: file.name }));
        // TASKS.csv #1436 — a blank cell is no value (Number("") is 0: Silvertip's blank elevations became sea level), and a 0 among
        // elevations well above sea level is a missing one too (zeroMeansMissing, #1394): a pit to 6 m at the drill pads otherwise
        const n = (v) => { const t = String(v ?? "").trim(); return t === "" ? NaN : Number(t.replace(",", ".")); };
        const read = (header ? rows.slice(1) : rows).map((r) => ({ x: n(r[ix]), y: n(r[iy]), z: n(r[iz]) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
        const zeroMissing = zeroMeansMissing(read.map((p) => p.z));
        points = read.filter((p) => Number.isFinite(p.z) && !(zeroMissing && p.z === 0));
        const left = read.length - points.length;
        what = tr("{n} point(s)", { n: points.length }) + (left ? tr(" ({n} left out: no elevation, or 0 among elevations well above sea level)", { n: left }) : "");
      }
      // longitude / latitude in a projected project: reproject from WGS 84
      const all = [...points, ...lines.flat()];
      let reprojected = false;
      let inDegrees = all.length > 0 && all.every((p) => Math.abs(p.x) <= 180 && Math.abs(p.y) <= 90);
      if (inDegrees) inDegrees = await gridPointsInDegrees(project, { name: file.name, x: named.x, y: named.y }, askChoice); // #5903 — a mine grid's small numbers: asked
      if (inDegrees === null) return;
      if (!inDegrees) { const a = await askCrsIfUnset(() => projectNow.current, { file: file.name, headers: table.headers || [], rows: project?.crsSet === false ? table.rows : [], x: named.x, y: named.y, points: all }); if (a === undefined) return; } // #6031
      // TASKS.csv #4160 — a project whose CRS was never chosen takes the metric CRS of the points' place, not the placeholder
      let ptsTo = projectTargetEpsg(project);
      const g = inDegrees ? await gridPlacer(project, 4326) : null; // #5304 — a local grid: through its tie, never the CRS of the place
      if (g?.place) { const mv = (p) => ({ ...(g.place(p.x, p.y) || { x: NaN, y: NaN }), z: p.z }), ok = (p) => Number.isFinite(p.x); points = points.map(mv).filter(ok); lines = lines.map((l) => l.map(mv).filter(ok)); }
      if (g) unitNote = `${unitNote || ""}${g.note(points.length)}`.trim();
      if (!g && !ptsTo && inDegrees && project?.crsSet === false) { ptsTo = unsetProjectCrs(4326, medianLonLat(all)); if (ptsTo) setEpsg(ptsTo); }
      if (ptsTo && Number(ptsTo) !== 4326 && inDegrees) {
        const mv = (p) => { const q = reprojectXY(p.x, p.y, 4326, Number(ptsTo)); return q ? { x: q.x, y: q.y, z: p.z } : { x: NaN, y: NaN, z: p.z }; };
        points = points.map(mv); lines = lines.map((l) => l.map(mv)); reprojected = Number(ptsTo); // the EPSG, for the message (#4160)
      }
      await finishPointsTerrain({ points, lines, what, name: file.name.replace(/\.[^.]+$/, ""), sourceFile: file.name, reprojected, leftOutNote: unitNote });
    } catch (err) {
      setTerrainError(failNote("build", err));
    } finally {
      setTerrainBusy(false);
    }
  };

  // TASKS.csv #1994 — a lidar point cloud (LAS / LAZ / COPC): the header is read at once and shown with the choices; Import
  // reads the points in a worker, then builds the terrain from the ground points and / or adds a thinned cloud as a point survey
  const [lidarPending, setLidarPending] = useState(null); // { file, info, epsg }
  const [lidarBusy, setLidarBusy] = useState(false);
  const lidarInput = useRef(null);
  // only the instance showing the Terrain pane (the Maps tab's) answers: the Geophysics tab may be mounted too
  useModuleAction(["open-lidar"], (_a, p) => { if (forcePane === "terrain" && p?.file) openLidar(p.file); });
  // TASKS.csv #3287 — the Maps ribbon's 'Geology (Macrostrat)' button: the Web layers pane's 'Macrostrat geology…' item, the same steps
  // TASKS.csv #4166 — after the Project CRS dialog the picker re-opens on the next render: this render's closure still held the placeholder, so
  // the default area was located through EPSG:3156
  const openMacrostratRef = useRef(null);
  const webLayersNo = needsCrsText(project), webCrsFirst = () => ensureProjectCrs(project, tr("Web map layers are downloaded for the place your coordinates point to, so the project needs its coordinate system first.")); // webLayersNo: TASKS.csv #5304
  const openMacrostrat = async () => {
    if (webLayersNo) return; // the pane says it
    if (project?.crsSet === false) { if (await webCrsFirst()) setTimeout(() => openMacrostratRef.current?.(), 0); return; }
    setWebLayerDefaultBbox(await defaultSrtmBboxLonLat()); setWebAreaOptions(await buildFetchAreas()); setMacrostratOpen(true); // #3954
  };
  openMacrostratRef.current = openMacrostrat;
  useModuleAction(["open-macrostrat"], () => { if (forcePane === "web") openMacrostrat(); });
  // TASKS.csv #3932 — an AI app's fetch_terrain (the download was already asked for and allowed in GeoStrix's main process): Copernicus GLO-30 over the area
  // the picker would open on; refused when a terrain is loaded (no overwrite)
  // TASKS.csv #4093 (batch 5) — grid_survey: the Point survey pane's own Grid step, driven as a person would (components/useMcpGrid.js)
  useMcpGrid(() => ({ geoPane, setGeoPane, measuredList, idwKey, setIdwSurvey, setLegendSurvey, idwMethod, setIdwMethod, idwCellText, setIdwCellText, idwBusy, rasters, error, setError }));
  useModuleAction(["mcp-terrain-run"], async (_a, p) => {
    if (forcePane !== "terrain") return;
    const reply = (r) => { try { p?.reply?.(r); } catch { /* gone */ } };
    if (terrain) return reply({ ok: false, error: "A terrain is already loaded: remove it in GeoStrix first." });
    if ((project?.crsSet === false || !project?.epsg) && !tieOf(project)) return reply({ ok: false, error: "The project has no coordinate system yet: set it in GeoStrix (Maps › Coordinate system) first." });
    if (terrainBusy) return reply({ ok: false, error: "A terrain is already being fetched in GeoStrix." });
    const seed = await defaultSrtmBboxLonLat();
    if (!seed) return reply({ ok: false, error: "There is no area to fetch terrain for: the project has no drillholes or map layers in a known coordinate system." });
    let answered = false;
    await runSrtmFetch(seed, null, { done: (r) => { answered = true; reply(r); } });
    if (!answered) reply({ ok: false, error: "The terrain could not be fetched." });
  });
  const openLidar = async (file) => {
    if (!file) return;
    const gone = startBatch(); // #6051
    setTerrainError(null);
    try {
      const { inspectLidarFile } = await import("../lib/lidarImport.js");
      const info = await inspectLidarFile(file);
      if (info.kind === "PLY") { // TASKS.csv #5298 — no coordinate system in a PLY; a phone scan goes at the 3D view's centre (else the collars')
        setLidarPending({ file, info, epsg: projectTargetEpsg(project), centre: viewCentre.at?.() || plyCentre(viewerUiState?.camera?.target, collars, terrain) });
        return;
      }
      let epsg = projectTargetEpsg(project); // #4160 — not the placeholder
      if (info.crs.epsg && !onLocalGrid(project) /* #5304 — placed through the tie by lidarCrsPlan */) { const adopted = await askAdoptCrs({ isEmpty: projectIsEmpty, currentEpsg: project?.epsg, declaredEpsg: info.crs.epsg, fileName: file.name, crsUnset: project?.crsSet === false /* #4160 */ }); if (adopted === undefined) return; /* #5436 taken down */ if (adopted) { setEpsg(adopted); epsg = adopted; } }
      if (!info.crs.epsg) { // #6051
        const b = info.header, a = await askCrsOfPoints(() => projectNow.current, { gone, file: file.name, points: boxCorners([b.min[0], b.min[1], b.max[0], b.max[1]]) });
        if (a === undefined) return;
        epsg = a || epsg;
      }
      setLidarPending({ file, info, epsg });
    } catch (err) {
      setTerrainError({ info: false, ...readFailure([{ file: file, error: err }]) }); // #5214
    }
  };
  // TASKS.csv #5298 — a PLY: its points read in the worker (1 in keepEvery, up to the target), placed (lib/ply.js placeCloud), added as a point survey
  const confirmPly = async ({ target, placement, centre, headingDeg, colourBy }) => {
    const { file, epsg, info } = lidarPending;
    if (placement === "as-is") { // #6051 — a scan placed by hand is where it was put
      const { min, max } = info.sampleBox, a = await askCrsOfPoints(() => projectNow.current, { gone: startBatch(), file: file.name, points: boxCorners([min[0], min[1], max[0], max[1]]) });
      if (a === undefined) return;
    }
    setLidarBusy(true);
    const label = tr("Reading {name}", { name: file.name }), t0 = Date.now(), job = beginJob(label);
    try {
      const L = await import("../lib/lidarImport.js");
      const res = await L.readLidarAsync(file, { kind: "ply", target }, (f) => setTaskProgress?.({ label, pct: Math.round(f * 100) }));
      setTaskProgress?.(null);
      if (!(await landed(job))) { setLidarPending(null); return; }
      const projUnit = L.unitOfDef(epsg ? await getProj4Def(epsg) : null) ?? 1; // a phone scan is in metres; the project may be in feet
      const rows = await L.plyToRows(res, { placement, centre, headingDeg, unitFactor: placement === "as-is" ? 1 : 1 / projUnit, colourBy, src: file.name });
      setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, rows).rows }));
      updateGeophysSurvey(file.name, { method: "lidar", units: "m", colour: colourBy === "rgb" ? "rgb" : null, cloud: { placement, headingDeg } });
      setLidarPending(null);
      if (job.isLive()) setTerrainError({ info: true, text: tr("Point cloud \"{file}\": {n} of {all} points in StrixViewer ({s} s).", { file: file.name, n: rows.length.toLocaleString(), all: res.seen.toLocaleString(), s: ((Date.now() - t0) / 1000).toFixed(1) }) });
    } catch (err) {
      setTaskProgress?.(null);
      setTerrainError({ info: false, ...readFailure([{ file, error: err }]) });
    } finally {
      setLidarBusy(false);
      job.end();
    }
  };
  const confirmLidar = async ({ wantTerrain, wantCloud, target, cloudClasses, colourBy }) => {
    const { file, info, epsg } = lidarPending, h = info.header, name = file.name.replace(/\.(copc\.)?la[sz]$/i, "");
    if (wantTerrain && terrain && !await askConfirm(tr("Replace the current terrain (\"{name}\") with \"{name2}\"? Only one terrain surface is supported at a time.", { name: terrain.name, name2: name }))) return;
    setLidarBusy(true);
    const label = tr("Reading {name}", { name: file.name }), t0 = Date.now();
    const job = beginJob(label); // TASKS.csv #3953
    try {
      const L = await import("../lib/lidarImport.js");
      const grid = await gridPlacer(project, info.crs.epsg), plan = await L.lidarCrsPlan(info, epsg, grid?.place); // grid: #5304
      if (plan.problem) throw new Error(plan.problem === "file" ? tr("Its coordinate system (EPSG:{code}) is not one GeoStrix can convert, so the points cannot be placed in this project's EPSG:{p}.", { code: plan.fileEpsg, p: epsg }) : tr("The project's coordinate system (EPSG:{code}) is not one GeoStrix can convert to.", { code: epsg }));
      const toRead = L.pointsToRead(info), cell = L.lidarCellSize(h, terrainDetail, toRead);
      const keepEvery = wantCloud ? Math.max(1, Math.floor(toRead / (4 * target))) : 1;
      const res = await L.readLidarAsync(file, { cellSize: cell, keepEvery, maxCloud: 8 * target + 1, cloudClasses, wantCloud }, (f) => setTaskProgress?.({ label, pct: Math.round(f * 100) }));
      setTaskProgress?.(null);
      if (!(await landed(job))) { setLidarPending(null); return; } // TASKS.csv #3953 — into the project it started in
      const out = lidarResultToProject(res, { reproject: plan.reproject, zFactor: plan.zFactor, hFactor: plan.hFactor, colourBy, src: file.name, wantTerrain });
      const msg = [];
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      msg.push(res.read.kind === "COPC"
        ? tr("Read \"{file}\" in {s} s: the first {d} of {levels} levels of its octree, {read} of {all} points.", { file: file.name, s: secs, d: res.read.maxDepth + 1, levels: res.read.levels, read: res.seen.toLocaleString(), all: res.read.allPoints.toLocaleString() })
        : tr("Read all {n} points of \"{file}\" in {s} s.", { n: res.seen.toLocaleString(), file: file.name, s: secs }));
      const top = Object.entries(res.classCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, k]) => `${tr(CLASS_NAMES[c] || "Class {c}", { c })} ${k.toLocaleString()}`).join(", ");
      if (top) msg.push(tr("Classes: {list}.", { list: top }));
      if (res.noise || res.withheld) msg.push(tr("{noise} noise and {withheld} withheld point(s) left out.", { noise: res.noise.toLocaleString(), withheld: res.withheld.toLocaleString() }));
      if (grid) msg.push(grid.note(res.seen).trim()); // #5304
      else if (plan.reproject) msg.push(tr("Reprojected from EPSG:{a} to the project's EPSG:{b}.", { a: plan.fileEpsg, b: epsg }));
      if (plan.noCrs) msg.push(tr("The file names no coordinate system: its coordinates were taken as the project's (EPSG:{code}).", { code: epsg }));
      if (Math.abs(plan.zFactor - 1) > 1e-9) msg.push(tr("Heights multiplied by {f}: the file gives them in another unit than the project's.", { f: +plan.zFactor.toFixed(7) }));
      if (wantTerrain) {
        const sf = out.surface;
        if (!out.terrain) msg.push(tr("No terrain: too few points to grid."));
        else {
          let built;
          if (out.terrain.kind === "grid") {
            const fill = fillNoData(out.terrain.values);
            built = { bbox: out.terrain.bbox, gridW: out.terrain.gridW, gridH: out.terrain.gridH, elevations: fill.elevations, noDataMask: fill.noDataMask || null };
          } else {
            const { terrainFromPointsAsync } = await import("../lib/terrainFromPoints.js");
            const t = await terrainFromPointsAsync({ points: out.terrain.points, lines: [] }, { gridMax: terrainDetail });
            if (!(await landed(job))) { setLidarPending(null); return; } // TASKS.csv #3953 — again, after the last await
            built = { bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask || null };
          }
          addTerrain({ name, ...built, source: { kind: "lidar ground", file: file.name, from: sf.from, cellM: +sf.cellM.toFixed(2), points: res.seen } });
          msg.push(sf.from === "ground"
            ? acrossFilled(tr("Terrain \"{name}\": the mean of the ground points in {w}×{h} cells of {c} m."), { name, w: sf.gridW, h: sf.gridH, c: sf.cellM.toFixed(1) })
            : acrossFilled(tr("Terrain \"{name}\": no ground-classified points, so each {c} m cell of {w}×{h} takes its lowest point: under dense trees or roofs, that is their top."), { name, w: sf.gridW, h: sf.gridH, c: sf.cellM.toFixed(1) }));
          if (sf.filled) msg.push(tr("{n} cell(s) with no ground point (under buildings, water, gaps between flight lines) were filled from their neighbours, up to {m} m away.", { n: sf.filled.toLocaleString(), m: Math.round(sf.fillM) }));
          if (sf.empty) msg.push(tr("{n} cell(s) further than that are left out of the 3D surface.", { n: sf.empty.toLocaleString() }));
          if (out.terrain.kind === "points") msg.push(tr("The cells were reprojected and triangulated onto a {w}×{h} grid in the project's coordinates.", { w: built.gridW, h: built.gridH }));
        }
      }
      if (wantCloud) {
        const { rows, every } = L.thinTo(out.rows, target);
        if (!rows.length) msg.push(tr("No points for StrixViewer: none of that kind in the file."));
        else {
          setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, rows).rows }));
          updateGeophysSurvey(file.name, { method: "lidar", units: colourBy === "elevation" ? (Math.abs(plan.zFactor - plan.zFile) < 1e-9 ? "m" : "") : "" });
          const kept = keepEvery * every;
          const what = colourBy === "intensity" ? tr("intensity") : colourBy === "class" ? tr("classification code") : tr("elevation");
          msg.push(kept > 1
            ? tr("Point cloud \"{file}\": {n} points in StrixViewer (1 in {k} of those read), coloured by {what}.", { file: file.name, n: rows.length.toLocaleString(), k: kept.toLocaleString(), what })
            : tr("Point cloud \"{file}\": all {n} points read are in StrixViewer, coloured by {what}.", { file: file.name, n: rows.length.toLocaleString(), what }));
        }
      }
      setLidarPending(null);
      setTerrainError({ info: true, text: msg.join(" ") });
    } catch (err) {
      setTaskProgress?.(null);
      setTerrainError({ info: false, ...readFailure([{ file: file, error: err }]) }); // #5214
    } finally {
      setLidarBusy(false);
      job.end(); // TASKS.csv #3953
    }
  };

  // TASKS.csv #203 — "We need options to export the generated SRTM, at least to geotiff." The merged/
  // processed terrain (whatever was actually used — imported DEM tiles, or a fetched SRTM area) had no
  // way back out for another tool or for archiving. See raster.js's terrainToGeoTIFFArrayBuffer for the
  // actual writer (geotiff package's own writeArrayBuffer, not hand-rolled).
  const exportTerrainGeoTIFF = async () => {
    if (!terrain) return;
    const ex = await exportCrs(project); if (!ex) return; // #1021; #2322 — a tied local grid: resampled through its tie
    const epsg = ex.epsg;
    try {
      const bytes = new Uint8Array(terrainToGeoTIFFArrayBuffer(terrainToWorld(terrain, ex.tie), epsg)); // #1040 — bytes over IPC
      const masked = terrainToGeoTIFFArrayBuffer.lastMasked || 0; // #1020
      const res = await saveFile({ suggestedName: `${safeFileName(terrain.name.replace(/\.(tif|tiff)$/i, ""), "terrain")}.tif`, filters: [{ name: "GeoTIFF", extensions: ["tif"] }], content: bytes });
      if (res?.ok && masked) setTerrainError({ info: true, text: tr("{n} terrain nodes had no data (filled for display only) and are written as no-data ({v}).", { n: masked.toLocaleString(), v: terrainToGeoTIFFArrayBuffer.lastNoData }) + tiedExportNote(ex.tie) });
      else if (res?.ok && ex.tie) setTerrainError({ info: true, text: tiedExportNote(ex.tie).trim() });
    } catch (err) {
      setTerrainError(failNote("export", err));
    }
  };

  // TASKS.csv — SRTM auto-fetch: fetch elevation for the current project area directly (see
  // src/lib/srtmFetch.js's header comment for the data source and why it's not literally usgs.gov),
  // instead of the manual "go find a DEM file, download it, import it" flow above. Bbox comes from the
  // loaded collars (with a margin so the terrain extends a bit past the drillholes, same idea as any
  // "zoom to fit" padding elsewhere in the app) — reprojected corner-by-corner to lon/lat since a
  // margin-expanded UTM box isn't itself a lon/lat-aligned box, so all 4 corners are checked and the
  // min/max taken, not just the center reprojected and a lon/lat margin re-applied.
  // User request (TASKS.csv): "an option to draw a rectangle on the view when we click on generate
  // SRTM so we can get it expanded to where we wish" — the old flow computed this bbox and fetched
  // immediately with no way to see or adjust it first. Now "Fetch terrain for this area" (was "Fetch SRTM", renamed in #815) opens
  // BasemapView in "draw" mode, pre-seeded with this same collar-derived bbox (still the sensible
  // default — most of the time the drillholes ARE the area of interest) as an editable rectangle: the
  // user can accept it as-is with one click, or pan/redraw to widen or shift it before confirming.
  // TASKS.csv #2648 — a point of the project to lon / lat: on a tied local grid through the tie (grid -> its CRS -> WGS 84)
  const lonLatOf = (x, y) => { const tie = tieOf(project); if (!tie) { const e = fetchTargetEpsg(project); return e ? toLonLat(x, y, e) : Promise.resolve(null); } // #4166 — never through the placeholder
    const w = localToWorld(tie, x, y); return toLonLat(w.x, w.y, tie.epsg); };
  const defaultSrtmBboxLonLat = async () => {
    if (!fetchTargetEpsg(project, null, tieOf(project))) return null; // #4166 — no area is located while the project's CRS is not chosen
    if (!collars.length) {
      // TASKS.csv #815 — no drillholes (a mapping project such as Perk-Rocky): the loaded terrain's extent, else the map
      // layers', so the picker opens over the project and not wherever the map last was
      let box = terrain?.bbox || null;
      if (!box) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const l of mapLayers || []) for (const f of l.features || []) for (const part of f.parts || [f.geometry || []]) for (const p of part) {
          if (Number.isFinite(p?.[0]) && Number.isFinite(p?.[1])) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
        }
        if (x1 > x0 && y1 > y0) box = [x0, y0, x1, y1];
      }
      if (!box) box = surfaceSampleBox(); // TASKS.csv #845 — a soil / stream program with no drilling: its samples' area
      if (!box) return null;
      const lls = await Promise.all([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => lonLatOf(x, y)));
      if (lls.some((ll) => !ll)) return null;
      return [arrMin(lls.map((ll) => ll.lon)), arrMin(lls.map((ll) => ll.lat)), arrMax(lls.map((ll) => ll.lon)), arrMax(lls.map((ll) => ll.lat))];
    }
    // #1461 — the collars and the surface samples near them (the soil grid), not the collars alone
    const [xmin, ymin, xmax, ymax] = fetchAreaBox(collars, surfaceSamples);
    const corners = [[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax]];
    const lonLats = await Promise.all(corners.map(([x, y]) => lonLatOf(x, y)));
    if (lonLats.some((ll) => !ll)) return null;
    const lons = lonLats.map((ll) => ll.lon), lats = lonLats.map((ll) => ll.lat);
    return [arrMin(lons), arrMin(lats), arrMax(lons), arrMax(lats)];
  };

  // TASKS.csv #200 — "the option to select a polygon or a raster to use as boundary": reprojects
  // each already-imported boundary/raster's own extent (project EPSG) to lon/lat so the SRTM picker
  // can offer it as a ready-made fetch area, same idea as the collar-derived seed bbox above but for
  // layers instead of drillholes. Boundaries store polylines, not a bbox, so it's computed here from
  // every vertex across every loop; rasters already carry their own bbox.
  // TASKS.csv #845 — the surface samples' extent with a margin (10 %, at least 1 km: a stream site's catchment reaches well
  // beyond the sites), in project coordinates, or null
  // TASKS.csv #1427 — a model far from the drilling (another property, or a neighbouring UTM zone) is said, not drawn off-screen
  const surfaceSampleBox = () => {
    const { keep } = mainClusters(surfaceSamples || []); // #1461 — not the 5 rocks 45 km south (a 42 x 67 km area on Silvertip)
    const pts = (surfaceSamples || []).filter((p, i) => keep[i] && Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!pts.length) return null;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const x0 = arrMin(xs), x1 = arrMax(xs), y0 = arrMin(ys), y1 = arrMax(ys);
    const m = Math.max(1000, 0.1 * Math.max(x1 - x0, y1 - y0));
    return [x0 - m, y0 - m, x1 + m, y1 + m];
  };
  // TASKS.csv #3954 — the areas every online fetch offers (lib/fetchAreas.js): the project area, the terrain, the satellite image, other rasters,
  // the surface samples, each boundary and claim with a margin (its outline kept for "Clip to the outline"). Was this pane's own copy (#200, #845).
  const buildFetchAreas = async () => fetchAreasFor(project, tieOf(project), fetchAreaChoices({ collars, survey, surfaceSamples, terrain, rasters, boundaries, mapLayers }), lonLatOf, collars); // #4166 — [] while the CRS is not chosen
  const buildSrtmAreaOptions = buildFetchAreas;
  const [clipTerrain, setClipTerrain] = useState(true); // #3954 — a boundary or claim chosen: the terrain outside its outline left empty
  const [webAreaOptions, setWebAreaOptions] = useState(null); // #3954 — Macrostrat's and the web layers' areas

  // TASKS.csv #615 — terrain is fetched for wherever the project CRS puts the data: a CRS never chosen is asked for
  // first, then the picker re-opens on the next render (its area seeds read the project CRS from this render).
  const openSrtmPickerRef = useRef(null);
  const openSrtmPicker = async () => {
    if (project?.crsSet === false && !tieOf(project)) { // #2648 — a tied local grid fetches through its tie
      const chosen = await ensureProjectCrs(project, tr("Terrain is downloaded for the place your coordinates point to, so the project needs its coordinate system first."));
      if (chosen) setTimeout(() => openSrtmPickerRef.current?.(), 0);
      return;
    }
    if (!project?.epsg && !tieOf(project)) {
      setTerrainError({ info: false, text: tr("Project EPSG isn't set — can't reproject fetched elevation into project coordinates.") });
      return;
    }
    setTerrainError(null);
    const seed = await defaultSrtmBboxLonLat();
    if (collars.length && !seed) {
      setTerrainError({ info: false, text: tr("Couldn't convert the project's EPSG:{epsg} to lon/lat (unrecognized code) — automatic SRTM fetch needs that conversion. Use manual GeoTIFF import instead.", { epsg: tieOf(project)?.epsg ?? project.epsg }) });
      return;
    }
    setSrtmSeedBbox(seed);
    setSrtmSeedLonLat(seed ? { lon: (seed[0] + seed[2]) / 2, lat: (seed[1] + seed[3]) / 2 } : null);
    setSrtmAreaOptions(await buildSrtmAreaOptions());
    setSrtmPickerOpen(true);
  };
  openSrtmPickerRef.current = openSrtmPicker;
  // TASKS.csv #4166 — 'Limit to a drawn area…': the area is drawn on a map in longitude / latitude and taken back through the project CRS, so with
  // none chosen the Project CRS dialog opens first (it was located through the placeholder), then the picker re-opens
  const openProjAreaRef = useRef(null);
  const openProjArea = async () => {
    if (!fetchTargetEpsg(project, null, tieOf(project))) { if (await ensureProjectCrs(project, "")) setTimeout(() => openProjAreaRef.current?.(), 0); return; }
    const seed = await defaultSrtmBboxLonLat(); setSrtmSeedBbox(projArea || seed); setSrtmSeedLonLat(seed ? { lon: (seed[0] + seed[2]) / 2, lat: (seed[1] + seed[3]) / 2 } : null); setSrtmAreaOptions(await buildSrtmAreaOptions()); setProjAreaPicker(true);
  };
  openProjAreaRef.current = openProjArea;

  const relabelNote = useRef(""); // #614
  // TASKS.csv #3932 — `ai` (an AI app's fetch_terrain, lib/mcpActions.js): Copernicus GLO-30 whatever the pane's own source, the misfit check said but the project's CRS
  // never relabelled (an AI app does not change settings), and `done(result)` told how it ended
  const runSrtmFetch = async (bboxLonLat, epsgOverride = null, ai = null) => {
    const src = ai ? "copernicus" : terrainSource;
    const said = (r) => { try { ai?.done?.(r); } catch { /* the app has gone */ } };
    const [lonMin, latMin, lonMax, latMax] = bboxLonLat;
    const tie = epsgOverride ? null : tieOf(project); // TASKS.csv #2648 — a tied local grid: fetched in the tie's CRS, then brought into the grid
    const targetEpsg = fetchTargetEpsg(project, epsgOverride, tie); // #614 — a zone fix re-fetches before the new label reaches this closure
    // TASKS.csv #4166 — no project CRS chosen: nothing is fetched or asked (the picker opens the Project CRS dialog first; this is any other way in)
    if (!targetEpsg) { said({ ok: false, error: "The project has no coordinate system yet: set it in GeoStrix (Maps › Coordinate system) first." }); return; } // the picker opened the Project CRS dialog first: an AI app is told, nothing is said twice
    if (terrain && !epsgOverride && !await askConfirm(tr("Replace the current terrain (\"{name}\") with freshly fetched terrain for this area? Only one terrain surface is supported at a time.", { name: terrain.name }))) {
      return;
    }
    // TASKS.csv #3251 — over a quarter of this computer's memory: refused with the figures, before anything is fetched
    const plan = planTerrainFetch(bboxLonLat, terrainDetail, src);
    if (!fetchFits(plan.memoryMB, ramGB)) { said({ ok: false, error: "This terrain would take more memory than a fetch may use on this computer: choose a lower Terrain detail in GeoStrix (Maps › Terrain)." }); setTerrainError({ info: false, text: tr("Choose a lower Terrain detail or a smaller area: this terrain needs about {mb} MB, over the {max} MB a fetch may use here.", { mb: plan.memoryMB.toLocaleString(), max: fetchBudgetMB(ramGB).toLocaleString() }) }); return; }
    setSrtmPickerOpen(false);
    setTerrainBusy(true);
    setSrtmProgress({ done: 0, total: 1 });
    const job = beginJob(tr("Terrain")); // TASKS.csv #3953 — a zone relabel below fetches again as its own job
    // TASKS.csv #3976 — the bar in the status bar: the tiles read, then the terrain built; Cancel stops the reads (#3963's signal)
    const bar = (await import("../lib/fetchProgress.js")).startFetchProgress(setTaskProgress, { label: tr("Terrain"), stages: [["read", 0.85], ["build", 0.15]], onCancel: () => job.abort() });
    const srcName = { gem15: "GEM-15", gem15dsm: "GEM-15", copernicus: "Copernicus GLO-30", mrdem: "NRCan MRDEM", hrdem: "NRCan HRDEM" }[src] || "AWS Terrain Tiles";
    bar.step("read", 0, 1, tr("Connecting to {source}…", { source: srcName })); // #3976 — the bar at once (a moving bar until something is counted)
    try {
      const nrcan = src === "mrdem" || src === "hrdem"; // TASKS.csv #815
      const gem = src === "gem15" || src === "gem15dsm"; // TASKS.csv #3721
      const fetcher = gem ? (await import("../lib/gem15Dem.js")).fetchGemTerrain : nrcan ? (await import("../lib/nrcanDem.js")).fetchNrcanTerrain : src === "copernicus" ? fetchCopernicusTerrain : fetchSRTMTerrain; // #814
      let parsed = await fetcher({
        lonMin, latMin, lonMax, latMax, targetEpsg, gridMax: terrainDetail, // #796
        onProgress: (done, total) => {
          setSrtmProgress({ done, total });
          // #3976 — GEM-15's last step is its gap fill (its tiles counted with one more step for it)
          bar.step("read", done, total, gem && total > 1 && done === total - 1 ? tr("Filling gaps") : tr("Reading {source} tiles {done} of {total}", { source: srcName, done, total }));
        },
        source: src, smoothSteps: gem && gemSmooth, // #3950
        signal: job.signal, // TASKS.csv #3963 — closing its project stops the download
      });
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state; an AI app hears "not fetched")
      bar.step("build", 0, 1, tr("Building the terrain")); // #3976
      let tieNote = "";
      if (tie) { // #2648
        const local = tieTerrainToLocal(parsed, tie, targetEpsg, terrainDetail);
        if (!local) throw new Error(tr("The fetched terrain could not be brought into the local grid through its tie to EPSG:{epsg}.", { epsg: targetEpsg }));
        parsed = local;
        tieNote = " " + tr("It was fetched in EPSG:{epsg} and brought into the local grid through the grid's tie, and resampled onto the grid's own north.", { epsg: targetEpsg });
      }
      // TASKS.csv #3954 — a boundary or claim chosen in the picker, "Clip to the outline" on: the nodes outside it left empty (the outline is in project
      // coordinates, as the terrain is; not after a zone relabel, whose outline would be in the old zone)
      { const o = !ai && !epsgOverride && clipTerrain ? optionForBox(srtmAreaOptions, bboxLonLat) : null; if (o?.outline?.length) parsed = clipTerrainToOutline(parsed, o.outline); }
      // TASKS.csv #614 — collars hundreds of metres off the fetched ground: is the project in the wrong UTM zone?
      const misfit = tie ? null : collarGroundMisfit(collars, parsed, survey); // #2648 — not on a tied grid: its CRS is the tie, not a UTM zone to relabel
      let misfitNote = "";
      if (tie) {
        const cc = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
        const dz = collarTerrainOffset(cc, parsed);
        if (dz && Math.abs(dz.median) > 100) misfitNote = " " + tr("The {n} collars over it sit a median {d} m {dir} this terrain: check its units and vertical datum before relying on it.", { n: dz.n, d: Math.round(Math.abs(dz.median)).toLocaleString(), dir: dz.median > 0 ? tr("above") : tr("below") });
      }
      if (misfit && misfit.medianDz > MISFIT_ZONE_M) {
        setSrtmProgress(null);
        setTerrainError({ info: true, text: tr("The collars sit a median {v} m off this terrain — checking whether the project's CRS is one UTM zone off…", { v: Math.round(misfit.medianDz) }) });
        const better = await findBetterUtmZone(collars, targetEpsg, misfit);
        const relabel = () => askConfirm(tr("The {n} collars sit a median {v} m off the terrain for {v2}, but within {v3} m as {name}: probably the wrong UTM zone.\n\nOK — relabel the project {name} (EPSG:{code}; no coordinates change) and fetch there.\nCancel — keep this terrain.", { n: misfit.n, v: Math.round(misfit.medianDz), v2: crsName(targetEpsg) || tr("EPSG:{targetEpsg}", { targetEpsg }), name: better.name, v3: Math.round(better.medianDz), code: better.code }));
        let relabelOk = better && !ai ? await relabel() : false; // TASKS.csv #3957 — asked before the landing check: a project that changed while the question was open lands nothing (#3953)
        if (!(await landed(job))) return; // TASKS.csv #3953 — again, before the relabel and the terrain
        while (relabelOk === null) { relabelOk = await relabel(); if (!(await landed(job))) return; } // #5436 taken down (another tab was shown): asked again
        if (ai) ai.misfit = { collar_misfit_m: Math.round(misfit.medianDz), ...(better ? { a_better_fit: `${better.name} (EPSG:${better.code}), within ${Math.round(better.medianDz)} m` } : {}) }; // #3932 — said, not relabelled
        if (relabelOk) {
          setEpsg(better.code);
          const T = pointTransform(better.code, 4326);
          const [bx0, by0, bx1, by1] = parsed.bbox;
          const c = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]].map(([x, y]) => T(x, y));
          relabelNote.current = tr(" Project CRS relabelled from EPSG:{targetEpsg} to {name} (EPSG:{code}): the collars sit on the ground. Re-fetch any satellite imagery, hillshade or online layer.", { targetEpsg, name: better.name, code: better.code });
          job.end(); // TASKS.csv #3953 — the fetch in the new zone is a job of its own
          bar.end(); // #3976 — and its own bar
          return await runSrtmFetch([Math.min(...c.map((p) => p[0])), Math.min(...c.map((p) => p[1])), Math.max(...c.map((p) => p[0])), Math.max(...c.map((p) => p[1]))], better.code);
        }
        misfitNote = better
          ? tr(" The collars sit a median {v} m off this terrain (in {name} they would sit within {v2} m) — kept as you chose.", { v: Math.round(misfit.medianDz), name: better.name, v2: Math.round(better.medianDz) })
          : tr(" The collars sit a median {v} m off this terrain, and no other UTM zone fits better: check the CRS and collar elevations (feet? local datum?).", { v: Math.round(misfit.medianDz) });
      }
      const terrainId = addTerrain({ name: parsed.name, bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null, source: parsed.source || null }); // noDataMask: #421; source: #726
      const [txmin, tymin, txmax, tymax] = parsed.bbox;
      let msg = (tie ? Math.abs((tie.scale || 1) - 1) < 0.01 : isMetricProjectedEpsg(project?.epsg)) // #2127 — metres on a metric project; a tied grid in metres: #2648
        ? tr("Fetched and imported \"{name}\" as a {gridW}×{gridH} terrain mesh covering {v} × {v2} m for the area you drew.", { name: parsed.name, gridW: parsed.gridW, gridH: parsed.gridH, v: Math.round(txmax - txmin).toLocaleString(), v2: Math.round(tymax - tymin).toLocaleString() })
        : tr("Fetched and imported \"{name}\" as a {gridW}×{gridH} terrain mesh covering {v}×{v2} world units for the area you drew.", { name: parsed.name, gridW: parsed.gridW, gridH: parsed.gridH, v: (txmax - txmin).toFixed(0), v2: (tymax - tymin).toFixed(0) });
      if (parsed.source) msg += parsed.source.zoom != null
        ? tr(" Source: {service}, zoom {zoom} (its own pixels ≈ {v} m), resampled to nodes ≈ {v2} m apart — features smaller than that are smoothed out.", { service: parsed.source.service, zoom: parsed.source.zoom, v: Math.round(parsed.source.sourcePixelM), v2: Math.round(parsed.source.nodeM) }) // #726
        : parsed.source.bareEarth
          ? tr(" Source: {service}, resampled to nodes ≈ {v2} m apart. It is a bare-earth terrain model (forest removed).", { service: parsed.source.service, v2: Math.round(parsed.source.nodeM) }) // #815
          : tr(" Source: {service}, resampled to nodes ≈ {v2} m apart. It is a surface model: in forest it reads some metres above the ground.", { service: parsed.source.service, v2: Math.round(parsed.source.nodeM) }); // #814
      // TASKS.csv #3882 follow-up — GLO-30 is the default and shows the ground of 2011-2015: ground mined since reads lower, and older collars sit above it
      if (/^Copernicus DEM/.test(String(parsed.source?.service || ""))) msg += " " + tr("Copernicus GLO-30 shows the ground of 2011-2015: ground mined since reads lower than older terrain, and older collars can sit above it.");
      if (parsed.source?.gapNodes > 0) msg += parsed.source.gapFilledNodes > 0 // TASKS.csv #3721 — the nodes GEM-15 masks (water, snow and ice, low texture) and what filled them
        ? tr(" {n} of {total} nodes have no GEM-15 value (water, snow and ice, low texture, or no cell): {filled} were filled from Copernicus GLO-30.", { n: parsed.source.gapNodes.toLocaleString(), total: parsed.source.totalNodes.toLocaleString(), filled: parsed.source.gapFilledNodes.toLocaleString() })
        : tr(" {n} of {total} nodes have no GEM-15 value (water, snow and ice, low texture, or no cell) and are left as no data.", { n: parsed.source.gapNodes.toLocaleString(), total: parsed.source.totalNodes.toLocaleString() });
      // TASKS.csv #3871 — the fill is GLO-30 plus the GEM-15 - GLO-30 difference interpolated in from the nodes GEM-15 has: said, with the jump across the seam it left
      if (parsed.source?.gapSeam?.deltaFilled && parsed.source.gapSeam.after && parsed.source.gapSeam.before) msg += tr(" The fill is GLO-30 adjusted to meet GEM-15 at the edge: nodes across that edge differ by {after} m at the median (GLO-30 alone: {before} m).", { after: +parsed.source.gapSeam.after.median.toFixed(1), before: +parsed.source.gapSeam.before.median.toFixed(1) });
      if (parsed.source?.stepSmooth) msg += stepSmoothNote(parsed.source.stepSmooth); // TASKS.csv #3950 — the source data was changed: said
      // TASKS.csv #814 — cones in the AWS tiles that Copernicus GLO-30 does not have: reported, not changed
      if (parsed.suspectCones?.length) {
        const fmt = (c) => (Number.isFinite(c.x) ? `${Math.round(c.x).toLocaleString()} E ${Math.round(c.y).toLocaleString()} N` : `${c.lon.toFixed(4)}, ${c.lat.toFixed(4)}`) + tr(" ({v} m high{v2})", { v: Math.round(c.riseM), v2: c.copRiseM == null ? "" : tr("; Copernicus {v} m", { v: Math.round(c.copRiseM) }) });
        msg += tr(parsed.suspectCones.length === 1 ? " Warning: {n} isolated cone in the AWS tiles, not in Copernicus GLO-30, likely a source artifact: {list}. To avoid it, fetch again from Copernicus GLO-30." : " Warning: {n} isolated cones in the AWS tiles, not in Copernicus GLO-30, likely source artifacts: {list}. To avoid them, fetch again from Copernicus GLO-30.", { n: parsed.suspectCones.length, list: parsed.suspectCones.slice(0, 4).map(fmt).join("; ") });
      }
      if (parsed.conesUnchecked) msg += tr(" {n} isolated cone(s) could not be checked against Copernicus GLO-30 (no connection to it).", { n: parsed.conesUnchecked });
      if (parsed.spikesRemoved) msg += tr(parsed.spikesRemoved === 1 ? " {n} isolated spike or pit in the source data (a pixel tens of metres off all its neighbours) was replaced by its neighbours' median." : " {n} isolated spikes or pits in the source data (pixels tens of metres off all their neighbours) were replaced by their neighbours' median.", { n: parsed.spikesRemoved }); // TASKS.csv #799
      if (parsed.reprojectedTo) msg += tr(" Reprojected from WGS84 to the project's EPSG:{reprojectedTo}.", { reprojectedTo: parsed.reprojectedTo });
      else if (parsed.reprojectNote) msg += tr(" Note: {reprojectNote}", { reprojectNote: parsed.reprojectNote });
      if (parsed.failedTiles) msg += tr(" {failedTiles} tile(s) failed to download — check your connection.", { failedTiles: parsed.failedTiles });
      if (parsed.noDataNote) msg += parsed.noDataNote; // #421
      { const cluster = collarClusterAbove(collars, parsed, { nodeM: parsed.source?.nodeM }); if (cluster) misfitNote += " " + collarClusterNote(cluster, parsed); } // TASKS.csv #3882 follow-up — a compact cluster far above the ground (a pit), named whatever the median
      msg += tieNote + misfitNote + relabelNote.current; relabelNote.current = ""; // #614; tieNote: #2648
      setTerrainError({ info: true, text: msg });
      said({ ok: true, name: parsed.name, id: terrainId, grid: `${parsed.gridW} x ${parsed.gridH}`, ...(ai?.misfit || {}) }); // #3932
    } catch (err) {
      said({ ok: false, error: String(err?.message || "The terrain could not be fetched.") }); // #3932
      if (!job.gone) setTerrainError(isCancelledError(err) ? { info: true, text: tr("Terrain fetch cancelled.") } /* #3976 — the bar's Cancel */ : failNote("fetch", err)); // #3963 — a project closed mid-download: the banner says it
    } finally {
      setTerrainBusy(false);
      setSrtmProgress(null);
      bar.end(); // #3976
      job.end(); // TASKS.csv #3953
    }
  };

  // Geosoft .ply boundary import (survey of a real Oasis montaj sample dataset — see TASKS.csv note
  // and src/lib/geosoft.js's parsePLYBoundary comment for the reverse-engineered format), plus DXF
  // (TASKS.csv #128 — "DXF is the lingua franca between GIS/CAD in exploration... claim maps, section
  // templates from surveyors/CAD"), dispatched by extension — both parsers produce the identical
  // {polylines} shape, so they share this one import path and both land as ordinary boundaries.
  // Accepts multiple files at once, mixed formats — real properties often ship several boundary files
  // together (survey area, claim block, blind-grid extent, etc.) and there's no reason to force
  // one-at-a-time like terrain's single-surface limit; each file becomes its own boundary entry.
  //
  // TASKS.csv #237 (Micromine-specialist audit finding: "claim/tenure import only accepts .ply/.dxf,
  // not the shapefile/KML format BC's Mineral Titles Online actually distributes claims in") — added
  // shapefile (.zip/.shp) and GeoPackage (.gpkg), the two vector formats this app already has full,
  // battle-tested parsers for elsewhere (collar/survey import, #190/#191). Every FEATURE in the file
  // becomes its own polyline within the boundary's `polylines` array — the same "one boundary can hold
  // several separate rings" shape .ply/DXF multi-poly files already produce — rather than one boundary
  // per feature, matching how a real claim-block shapefile (several adjacent/separate blocks in one
  // file) is normally meant to be treated as a single layer. KML was NOT added: it needs its own XML
  // parser (a different format entirely, not a shapefile variant), out of scope for this pass — flagged
  // as still open.
  // TASKS.csv #2467 — a KML / GPX / GeoJSON is longitude / latitude: said like any other import's CRS
  // TASKS.csv #5417 — said by what was done with the file's own CRS (it named the placeholder CRS of a project that had none), as a shapefile's
  const crsNoteOf = async (src, dst, tie) => (await boundaryCrsTransform({ src, dst: Number(dst) || null, tie })).note;
  // TASKS.csv #2684 — KML / GPX / GeoJSON are longitude / latitude by their spec: a Source CRS chosen in the pane is not used for them, and said
  const withLonLatSource = (note) => (boundarySource ? [note, tr("the Source CRS was not used: the file has its own")].filter(Boolean).join("; ") : note);
  // TASKS.csv #2684 — a .ply / .dxf states no CRS: a Source CRS chosen in the pane (a code, or 'Local mine grid') places its strings. -> { map, note } | null
  async function plainSourceTransform(batch = {}) {
    if (!boundarySource) return null;
    const { T, note } = await boundaryCrsTransform({ src: null, dst: batch.epsg || projectTargetEpsg(project), tie: tieOf(project), source: boundarySource, mineSource: mineSourceOf(project) });
    return { map: (pls) => (T ? pls.map((pl) => pl.map((pt) => { const [x, y] = T(pt.x, pt.y); return Number.isFinite(x) && Number.isFinite(y) ? { ...pt, x, y } : pt; })) : pls), note };
  }
  // TASKS.csv #6060 — the CRS a .shp or a GeoPackage table is brought into: the one it names becomes the project's when it has none (not when a Source CRS was chosen in the pane)
  const shapeTarget = (batch, file, parsed) => boundaryTarget({ project, batch, src: boundarySource || parsed.geomType === "point" ? null : epsgOf(parsed), points: partsOf(parsed.features).flatMap((p) => p.map(([x, y]) => ({ x, y }))), fileName: file.name, setEpsg, data: everything, gone: batch.gone });
  // TASKS.csv #6051 — lines that state no CRS, in a project with none: it is asked, once for the files picked together and before any is stored. lines: () => [[{ x, y } | [x, y]]]
  async function askBatchCrs(batch, file, lines) {
    if (boundarySource || batch.epsg) return;
    const a = await askCrsOfPoints(() => projectNow.current, { pick: batch, gone: batch.gone, file: file.name, points: lines().flat().map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)) });
    if (a) batch.epsg = a;
  }
  async function shapeFileToPolylines(file, batch = {}) {
    const name = file.name.toLowerCase();
    // TASKS.csv #424 — KML/KMZ (MTO claims, Google Earth, phone waypoints). Always WGS84, so it is
    // reprojected to the project CRS here, unlike the other formats which are assumed to be in it.
    if (name.endsWith(".kml") || name.endsWith(".kmz")) {
      const { features, damaged: lost } = await readKmlFile(file); // lost: #5431
      const tie = tieOf(project); // #2587
      if (tie) await getProj4Def(Number(tie.epsg)); // a registry code loads on demand (#834)
      const target = await boundaryTarget({ project, batch, points: features.flatMap((f) => f.coords.map(([x, y]) => ({ x, y }))), fileName: file.name, setEpsg, data: everything, gone: batch.gone }); // #4160
      const { polylines, failed, damaged, featureOf, attributes, closedFlags, partNames } = kmlToProjectPolylines(features, target, { toLocal: tie ? (x, y, from) => fileToLocal(tie, x, y, from) : null }); // featureOf, attributes: #2742
      const hurt = damagedSaid([...lost.filter((d) => d.why !== "point"), ...damaged]); // #5425
      if (hurt) batch.more = [batch.more, `${file.name}\n${hurt.more}`].filter(Boolean).join("\n");
      if (!polylines.length) throw new Error(failed ? tr("KML coordinates could not be converted to EPSG:{v}.", { v: target }) : hurt ? hurt.text : tr("No lines or polygons found in this KML (points are imported through StrixViewer importer)."));
      return { polylines, closedFlags, featureOf, attributes, ...(partNames ? { partNames } : {}), note: [withLonLatSource(await crsNoteOf(4326, target, tie)), hurt?.text].filter(Boolean).join("; ") }; // hurt: #5425; #2467; #2684; featureOf / attributes: #2742 — one claim per Placemark; closedFlags (a road is not a claim, #3349) and partNames (#3454)
    }
    // TASKS.csv #1106 — GPX tracks / routes and GeoJSON lines / polygons, WGS 84 (or a GeoJSON "crs" EPSG) to the project CRS
    if (name.endsWith(".gpx") || name.endsWith(".geojson") || name.endsWith(".json")) {
      const { parseGPX, gpxToLayers, parseGeoJSON, layersToBoundaryPolylines, unknownCrsError } = await import("../lib/gpxGeojson.js");
      const text = await file.text();
      const gj = name.endsWith(".gpx") ? null : parseGeoJSON(text);
      // TASKS.csv #4799 (Codex audit 19, GS-161) — a 'crs' member naming a CRS GeoStrix does not know (LOCAL_GRID) was read as WGS 84: its numbers are
      // placed from the pane's Source CRS, as a file with no CRS (#3341), or the import stops and names it
      const placedEarly = gj?.crsUnknown ? await plainSourceTransform(batch) : null;
      if (gj?.crsUnknown && !placedEarly) throw unknownCrsError(gj.crsUnknown);
      const layers = gj ? (gj.crsUnknown ? gj.layers.map((l) => ({ ...l, notDegrees: true })) : gj.layers) : gpxToLayers(parseGPX(text));
      const tie = tieOf(project); // #2587
      if (tie) await getProj4Def(Number(tie.epsg)); // a registry code loads on demand (#834)
      if (layers.every((l) => l.notDegrees)) await askBatchCrs(batch, file, () => partsOf(layers.flatMap((l) => l.features)));
      const src = gj?.epsg || 4326; // #5417 — the CRS the file names, not always degrees
      const target = await boundaryTarget({ project, batch, src: layers.every((l) => l.notDegrees) ? null : src, points: layers.flatMap((l) => l.features.flatMap((f) => f.parts.flat().map(([x, y]) => ({ x, y })))), fileName: file.name, setEpsg, data: everything, gone: batch.gone }); // #4160
      const { polylines: read, closedFlags, failed, partNames, featureOf, attributes, damaged } = layersToBoundaryPolylines(layers, target, reprojectXY, tie ? (x, y, from) => fileToLocal(tie, x, y, from) : null); // closedFlags: #1760; partNames: #1767
      const hurt = damagedSaid([...(gj?.damaged || []).filter((d) => d.why !== "point"), ...damaged]); // #5418
      if (hurt) batch.more = [batch.more, `${file.name}\n${hurt.more}`].filter(Boolean).join("\n");
      if (!read.length) throw new Error(failed ? tr("Coordinates could not be converted to EPSG:{v}.", { v: target || tie?.epsg }) : tr("No lines or polygons in this file: its points go to Geological Mapping as a map layer.") /* #4799: shorter, for the unknown-CRS message's words */);
      // TASKS.csv #3341 (Galore Creek review) — a GeoJSON in project metres with no 'crs' member was taken as the project CRS (#1757: its numbers
      // are not degrees) while the note said its longitude / latitude was reprojected. The note says what was done: not degrees -> taken as the
      // project CRS, or placed from the Source CRS chosen in the pane, as a .shp with no .prj; a 'crs' member naming a code -> read in it.
      if (gj?.notDegrees || gj?.crsUnknown) {
        const placed = placedEarly || await plainSourceTransform(batch); // the pane's Source CRS, when one is chosen (#4799: always, for a CRS named but unknown)
        const polylines = placed ? placed.map(read) : read;
        const crs = placed ? placed.note : !target ? await crsNoteOf(null, null, null) /* on a mine grid too: #6050 */ : tr("the file names no CRS and is not in degrees: taken as the project's {dst}. Check where it lies, or set its Source CRS and re-import", { dst: crsLabel(target) }), note = [crs, hurt?.text].filter(Boolean).join("; ");
        return { polylines, closedFlags, featureOf, attributes, ...(partNames ? { partNames } : {}), note };
      }
      const note = [withLonLatSource(await crsNoteOf(src, target, tie)), hurt?.text].filter(Boolean).join("; ");
      return { polylines: read, closedFlags, featureOf, attributes, ...(partNames ? { partNames } : {}), note }; // note: #2467; #2684; #3341; featureOf / attributes: #2742 — one claim per feature
    }
    // TASKS.csv #1035 — every part of every feature, reprojected from the file's own CRS (lib/boundaryImport.js)
    if (name.endsWith(".zip") || name.endsWith(".shp")) {
      const buf = await file.arrayBuffer();
      // TASKS.csv #2121 (review #2013, Woodjam) — a loose .shp is read with the .prj / .dbf / .cpg chosen beside it (groupShapefileParts
      // in the import handlers), as the map-layer importer does: alone, a zone 9N file landed 409 km off as 'it states no CRS'
      const parts = file.shpParts || {};
      const parsed = name.endsWith(".zip") ? await parseShapefileZip(buf) : parseShapefileParts({ shp: new Uint8Array(buf), dbf: parts.dbf ? new Uint8Array(await parts.dbf.arrayBuffer()) : null, cpg: parts.cpg ? await parts.cpg.text() : null }, 0, parts.prj ? await parts.prj.text() : null);
      if (parsed.geomType !== "point" && !statesCrs(parsed)) await askBatchCrs(batch, file, () => partsOf(parsed.features));
      const r = await vectorToBoundaryPolylines(parsed, await shapeTarget(batch, file, parsed), { mineGrid: mineGridOf(project), collars, tie: tieOf(project), source: boundarySource, mineSource: mineSourceOf(project) }); // mineGrid: #2586; tie: #2587; source: #2684
      // TASKS.csv #2122 (review #2013, Woodjam) — points are not a boundary or a claim: 8 collars became an empty '0 part(s)' boundary,
      // 691 an empty 'Active' claim of 0 ha
      if (!r.polylines.length) throw new Error(parsed.geomType === "point"
        ? tr("it holds points, not lines or polygons: import collars in StrixViewer, samples in Geochem, or any points as a map layer in Geological Mapping.")
        : tr("no lines or polygons were found in it."));
      const into = batch.epsg || projectTargetEpsg(project); // #6050 — none: the note says that no coordinate system is stated and that the numbers were kept, never the placeholder's code
      if (into && name.endsWith(".shp") && !parts.prj && !parsed.prjWkt && !r.mineGrid /* #2586 */ && !boundarySource /* #2684 */) r.note = tr("no .prj was read with it (select the .zip, or the .prj with the .shp): the coordinates were taken as EPSG:{dst}, check where it lies", { dst: into });
      return r;
    }
    if (name.endsWith(".gpkg")) {
      checkGpkgSize(file); // #1716
      const buf = await file.arrayBuffer();
      const { layers } = await parseGeoPackage(buf);
      // TASKS.csv #1970 — every table with lines or polygons (only the first table with features was read, the rest left out unsaid)
      const parts = [];
      for (const layer of layers) {
        if (!layer.features.length) continue;
        if (layer.geomType !== "point" && !statesCrs(layer)) await askBatchCrs(batch, file, () => partsOf(layer.features));
        const r = await vectorToBoundaryPolylines(layer, await shapeTarget(batch, file, layer), { mineGrid: mineGridOf(project), collars, tie: tieOf(project), source: boundarySource, mineSource: mineSourceOf(project) }); // #2586; tie: #2587; source: #2684
        if (r.polylines.length) parts.push({ ...r, table: layer.name });
      }
      if (!parts.length) throw new Error(tr("No usable features found in this GeoPackage."));
      return parts.length === 1 ? parts[0] : { multi: parts };
    }
    return null; // not a vector format this helper handles — caller falls back to .ply/.dxf
  }
  const importBoundaries = async (fileList) => {
    const files = groupShapefileParts(Array.from(fileList || []).filter(Boolean)).files; // #2121 — a .shp's .prj / .dbf / .cpg go with it
    if (!files.length) return;
    setBoundaryError(null);
    let imported = 0;
    const failed = [], dxfNotes = [], solids = [], batch = {}; // dxfNotes: #550; solids: #1503; batch: #5417
    const gone = batch.gone = startBatch(); // #5436
    gone.expect?.(files.length);
    for (const file of files) {
      if (gone()) return;
      const had = imported;
      try {
        const shapePolylines = await shapeFileToPolylines(file, batch);
        if (gone()) return; // #5436
        if (shapePolylines?.multi) { // #1970 — a GeoPackage with several tables: one boundary per table
          for (const p of shapePolylines.multi) {
            addBoundary({ name: `${fileStem(file.name)}: ${p.table}`, polylines: p.polylines, closedFlags: p.closedFlags, ...(p.partNames ? { partNames: p.partNames } : {}), elevation: boundaryElevation }); // fileStem, partNames: #1767
            imported++;
            if (p.note) dxfNotes.push(`${file.name}: ${p.table}: ${p.note}`);
          }
          continue;
        }
        if (!shapePolylines && /\.dxf$/i.test(file.name)) {
          // TASKS.csv #408 — one boundary per DXF layer, keeping 3D elevations.
          const text = await readDXF(file), unitNote = dxfUnitNote(text).replace(/\.$/, ""), specs = dxfToBoundaries(text, file.name); // #5685
          if (unitNote) dxfNotes.push(`${file.name}: ${unitNote}`);
          await askBatchCrs(batch, file, () => specs.flatMap((sp) => sp.polylines));
          const st = await plainSourceTransform(batch); // #2684
          if (gone()) return; // #5436
          if (st?.note) dxfNotes.push(`${file.name}: ${st.note}`);
          specs.forEach((sp) => { addBoundary({ ...sp, ...(st ? { polylines: st.map(sp.polylines) } : {}), elevation: boundaryElevation }); imported++; });
          const sk = dxfSkippedText(specs[0]?.dxfSkipped); // #550 — say what was left out
          if (sk || specs[0]?.dxfZerosDropped) dxfNotes.push(`${file.name}: ${[specs[0]?.dxfZerosDropped ? "every string had elevation 0, read as a 2D plan" : "", sk].filter(Boolean).join("; ")}`);
          continue;
        }
        let polylines, closedFlags, partNames, featureOf, attributes;
        if (shapePolylines) {
          ({ polylines, closedFlags, partNames, featureOf, attributes } = shapePolylines); // partNames: #1767; featureOf / attributes: #3478
          if (!featureOf || (attributes || []).length > 300 || !(attributes || []).some((a) => a && Object.keys(a).length)) { featureOf = undefined; attributes = undefined; } // kept up to 300 features, as a claim file's
          if (shapePolylines.note) dxfNotes.push(`${file.name}: ${shapePolylines.note}`); // #1035 — the CRS said
        } else {
          const text = await file.text();
          ({ polylines } = parsePLYBoundary(text));
          await askBatchCrs(batch, file, () => polylines);
          const st = await plainSourceTransform(batch); // #2684
          if (gone()) return; // #5436
          if (st) { polylines = st.map(polylines); if (st.note) dxfNotes.push(`${file.name}: ${st.note}`); }
        }
        addBoundary({ name: uniqueName(fileStem(file.name), boundaries.map((b) => b.name)) /* #3455 */, polylines, ...(closedFlags ? { closedFlags } : {}), ...(partNames ? { partNames } : {}), ...(attributes ? { featureOf, attributes } : {}) /* #3478 */, elevation: boundaryElevation }); // fileStem, partNames: #1767 — the claims path already named by the stem
        imported++;
      } catch (err) {
        if (err.facesOnly) { solids.push(file); continue; } // TASKS.csv #1503 — 3DFACE / polyface only: a solid, for the 3D View's solid import
        failed.push({ file, error: err });
      } finally {
        if (imported > had) gone.took?.(); // #5436
      }
    }
    // TASKS.csv #1503 (review #1497, Lawyers) — a face-only DXF (an inversion isosurface) dropped here went nowhere: the error
    // sat in boundaryError, which only the Boundaries pane shows. The solid goes to the 3D View's importer (as the 3D View's own
    // drop does), and the message is shown where the user is: the banner under the ribbon when the Boundaries pane is not open.
    pickedTogether(solids); // #6051
    if (solids.length) { goToModule("viewer"); requestModuleAction("import-solid", { files: solids }); }
    let msg = imported ? tr("Imported {imported} boundary file(s) ({v} total).", { imported, v: boundaries.length + imported }) : "";
    if (solids.length) msg += `${msg ? " " : ""}${tr("{names}: only faces (a solid, not strings) — handed to StrixViewer's solid import.", { names: solids.map((f) => f.name).join(", ") })}`;
    if (batch.took && imported) msg += ` ${crsSetText(batch.took)}`; // #6060
    if (dxfNotes.length) msg += ` ${dxfNotes.join(" ")}.`; // #550
    if (msg || failed.length) (geoPane === "boundaries" ? setBoundaryError : setRasterError)(withFailures(msg, failed, !!imported || !!solids.length, batch.more)); // #1503 — visible on every pane
  };

  // TASKS.csv #126 — mineral claim/tenure layer, distinct from a generic boundary. QGIS-specialist and
  // Micromine-specialist audits both flagged the same gap: boundaries import fine, but there's nowhere
  // to track claim-specific attributes (tenure number, status, expiry) or see a claim's area — BC
  // Golden Triangle geologists track MTO claims constantly alongside drillhole data. Reuses `boundaries`
  // itself (same store collection, same .ply parser, same 3D rendering ViewerModule already has) rather
  // than a whole new store/render path — a claim IS a boundary, just tagged kind:"claim" with a few
  // extra fields the Boundaries UI below doesn't show and doesn't need to. Status drives a default
  // color (active/pending/expired) so a claim's standing is visible at a glance in the 3D view, same as
  // the rest of this app's status-implies-color conventions (e.g. QAQC-style pass/fail coloring).
  const claims = boundaries.filter((b) => b.kind === "claim");
  const nonClaimBoundaries = boundaries.filter((b) => b.kind !== "claim");
  const MAX_CLAIMS_PER_FILE = 300; // TASKS.csv #1970 — a province-wide tenure file is not a claim list for one property
  const claimStatusColor = (status) => status === "expired" ? "#d9534f" : status === "pending" ? "#e2a63c" : "#3ca65e";
  const importClaims = async (fileList) => {
    const files = groupShapefileParts(Array.from(fileList || []).filter(Boolean)).files; // #2121
    if (!files.length) return;
    setClaimMsg(null);
    let imported = 0;
    const failed = [], notes = [], batch = {}; // batch: #5417
    const gone = batch.gone = startBatch(); // #5436
    gone.expect?.(files.length);
    for (const file of files) {
      if (gone()) return;
      const had = imported;
      try {
        const shapePolylines = await shapeFileToPolylines(file, batch);
        if (gone()) return; // #5436
        const base = file.name.replace(/\.(ply|dxf|zip|shp|gpkg|kml|kmz|gpx|geojson|json)$/i, "");
        const addClaim = (c) => {
          addBoundary({ name: uniqueName(c.name, boundaries.map((b) => b.name)) /* #3455 */, polylines: c.polylines, ...(c.closedFlags ? { closedFlags: c.closedFlags } : {}), elevation: boundaryElevation, kind: "claim", status: c.status || "active", tenureNumber: c.tenureNumber || "", expiryDate: c.expiryDate || "", color: claimStatusColor(c.status || "active") }); // status from the file: #2466
          imported++;
        };
        // TASKS.csv #2122 — a claim is an area: a file of open lines (the 9 IP lines became nine 0 ha 'claims') goes to Boundaries instead
        if (shapePolylines && (shapePolylines.multi || [shapePolylines]).every((p) => p.closedFlags?.length && p.closedFlags.every((f) => !f))) throw new Error(tr("it holds open lines, not polygons: a claim is an area. Import it as a boundary."));
        if (shapePolylines) {
          // TASKS.csv #1970 — a tenure file holds one feature per claim: one claim each (tenure number, name, good-to date from the
          // attributes), every GeoPackage table; a file of more than MAX_CLAIMS_PER_FILE features stays one claim and says so
          for (const p0 of shapePolylines.multi || [shapePolylines]) {
            const { result: p, lines } = closedFeaturesOnly(p0); // #3349 — a road beside the claim is not a claim
            if (lines) notes.push(tr("{name}: {n} line feature(s) were not claims: import them under Boundaries", { name: file.name, n: lines.toLocaleString() }));
            const label = shapePolylines.multi ? `${base}: ${p.table}` : base;
            if (p.note) notes.push(`${file.name}: ${p.note}`); // #1035
            const split = claimsFromVector(p, label, MAX_CLAIMS_PER_FILE);
            if (split) { split.forEach(addClaim); continue; }
            addClaim({ name: label, polylines: p.polylines, closedFlags: p.closedFlags });
            const nf = new Set(p.featureOf || []).size;
            if (nf > MAX_CLAIMS_PER_FILE) notes.push(tr("{name}: {n} features, more than {max}, imported as one claim", { name: label, n: nf.toLocaleString(), max: MAX_CLAIMS_PER_FILE }));
          }
        } else {
          const isDxf = /\.dxf$/i.test(file.name);
          const text = isDxf ? await readDXF(file) : await file.text(); // #5369
          const pls = (isDxf ? parseDXF(text) : parsePLYBoundary(text)).polylines;
          await askBatchCrs(batch, file, () => pls);
          const st = await plainSourceTransform(batch); // #2684
          if (gone()) return; // #5436
          if (st?.note) notes.push(`${file.name}: ${st.note}`);
          const unitNote = isDxf ? dxfUnitNote(text).replace(/\.$/, "") : ""; // #5685
          if (unitNote) notes.push(`${file.name}: ${unitNote}`);
          addClaim({ name: base, polylines: st ? st.map(pls) : pls });
        }
      } catch (err) {
        failed.push({ file, error: err });
      } finally {
        if (imported > had) gone.took?.(); // #5436
      }
    }
    let msg = imported ? tr("Imported {imported} claim(s) ({v} total).", { imported, v: claims.length + imported }) : "";
    if (batch.took && imported) msg += ` ${crsSetText(batch.took)}`; // #6060
    if (notes.length) msg += ` ${notes.join(" ")}.`; // #1035
    if (msg || failed.length) setClaimMsg(withFailures(msg, failed, !!imported, batch.more));
  };

  // Geosoft .xyz line/profile import — unlike every other importer here, the column layout isn't
  // fixed (a real airborne survey export can carry a dozen+ geophysics channels alongside X/Y), so
  // this is a two-step flow: parse the file and show a column-picker (X/Y auto-detected by name where
  // possible) rather than guess which channel the user wants as the point-cloud "value". Confirmed
  // rows feed the SAME layers.geophys_pts layer the CSV importer above uses (mergeLayer), reusing its
  // existing point-cloud rendering rather than introducing a new layer kind for what's structurally
  // the same shape (world x/y/z + a scalar value).
  // TASKS.csv #4233 — X / Y at the .xyz doors: the CSV door's word match, never a constant column (lib/geophysColumns.js guessXyColumns); the substring
  // rule took 'GPSFix' for X and 'Lat_deg' for Y. A headerless file: Column 1, 2 (#3737)
  const xyGuess = (columns, rows, headerless = false) => (headerless ? { x: columns[0] || "", y: columns[1] || "" } : guessXyColumns(columns, rows));
  // TASKS.csv #4241 (Kendal review) — a Geosoft .xyz with several radiometric channels took one per pass (and a second pass could only replace the first): the
  // CSV door's channel boxes and ratio tick (#2395), each ticked channel its own 'file · channel' survey, from one read of the file
  // TASKS.csv #4238 (Kendal review) — the CSV door's channel pickers returned before its thinning test: 168,135 readings x 6 surveys came in as 1,008,694 points.
  // A big file read whole offers 'Keep 1 in n' whatever the picker, the suggestion counted on every point the import makes (readings x surveys)
  const thinFor = (readings, surveys = 1) => (readings > THIN_FROM_ROWS ? { thin: { total: readings, keepEvery: suggestKeepEvery(readings * Math.max(1, surveys), undefined, (layers.geophys_pts || []).length) } } : {});
  const surveysOf = (p) => (p?.channels ? (p.channelPick || []).length + (p.channelRatios ? ratioJobs(radiometricChannels(p.channels)).length : 0) : 1); // the surveys one reading makes
  const xyzChannels = (columns, headerless) => { if (headerless) return {}; const vc = guessGeophysColumns(columns).valueCandidates || []; if (!isMultiRadiometric(vc)) return {}; const ch = radiometricChannels(vc); return { channels: ch.map((c) => c.col), channelPick: ch.map((c) => c.col), channelRatios: ratioJobs(ch).length > 0 }; };
  // TASKS.csv #1583 — the rover readings' signal quality (a GEM sq column) and an along-line despike, chosen in the picker:
  // a quality floor of 50 (the base-station reader's) when the file has such a column, the despike off until ticked
  // TASKS.csv #1351 — a CSV too big to read whole: its header and first rows choose the columns, the reading count is estimated from
  // their mean length, and the picker offers how many readings to keep (the batch import's own rule as the default); Import streams it
  const setTaskProgress = useSetTaskProgress();
  // TASKS.csv #5666 — the files chosen or dropped together share a `pick`: their column pickers wait in line (lib/surveyPicks.js); a new choice replaces them
  const pickNow = useRef(null);
  const openPick = (pick, p) => setXyzPending((q) => queuePick(q, { ...p, pick }));
  const openStreamedCsv = async (file) => {
    const pick = pickNow.current;
    const sn = sniffTable(await file.slice(0, 512 * 1024).text().catch(() => ""));
    if (!sn || !sn.sample.length) { setError(tr("\"{name}\" is {v} MB and its first lines have no header GeoStrix can read (a delimited line of column names).", { name: file.name, v: (file.size / 1e6).toFixed(0) })); return; }
    const estimate = estimateRows(file.size, sn), keepEvery = suggestKeepEvery(estimate, undefined, (layers.geophys_pts || []).length);
    const cols = guessGeophysColumns(sn.headers);
    openPick(pick, { fileName: file.name, columns: sn.headers, rows: sn.sample, source: "csv", xCol: cols.x, yCol: cols.y, zCol: cols.z, valueCol: cols.value, lineCol: cols.line, fidCol: cols.fid, labelCol: cols.label, ...cleaningDefaults(sn.headers),
      stream: { file, delimiter: sn.delimiter, headers: sn.headers, skipLines: sn.headerLine + 1, estimate, keepEvery } });
    setError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose what to keep below, then Import.", { name: file.name, v: (file.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
  };
  // TASKS.csv #5439 — the read under way, stopped when its picker goes (Cancel, or another file): Cancel closed the picker and the survey was imported all the same
  const streamRead = keptRef(shownScope(), "geophys.stream"); // { file, stop }; #5483
  useEffect(() => { const s = streamRead.current; if (s && s.file !== xyzPending?.stream?.file) s.stop.abort(); }, [xyzPending]);
  const confirmStreamed = async () => {
    const p = xyzPending, st = p.stream;
    const pValue = valueColOrChannel(p.valueCol, p.channels, p.channelPick); // #4619 — the first ticked channel when no Value is picked
    if (!p.xCol || !p.yCol || !pValue) { setXyzError({ info: false, text: tr("Pick an X, Y, and Value column before importing.") }); return; }
    const keep = [...new Set([p.xCol, p.yCol, p.zCol, pValue, p.lineCol, p.fidCol, p.labelCol, p.sqCol, ...(p.channels || [])].filter(Boolean))]; // channels: #4241
    const label = tr("Reading {name}", { name: p.fileName });
    setXyzPending((q) => (q ? { ...q, streaming: true } : q));
    const stop = new AbortController(), signal = stop.signal; streamRead.current = { file: st.file, stop };
    const gone = startBatch(); // #5487 — the project Import was pressed in: a read of minutes landed in whichever was shown at its end
    try {
      const onProgress = (f) => setTaskProgress?.({ label, pct: Math.round(f * 100) });
      const { rows, seen } = st.kind === "gdf" ? await streamGdfRows(st.file, { layout: st.layout, keep, every: st.keepEvery, onProgress, signal }) // #1990
        : st.kind === "xyz" // #1351 — a Geosoft .xyz, by parseXYZ's rules
        ? await streamXyzRows(st.file, { columns: st.columns, keep, every: st.keepEvery, onProgress, signal, chunkBytes: 1 << 20 }) // 1 MB slices: #4154
        : await streamTableRows(st.file, { delimiter: st.delimiter, headers: st.headers, keep, every: st.keepEvery, skipLines: st.skipLines, onProgress, signal, text: [p.lineCol, p.labelCol].filter(Boolean) }); // #4675 — line 0001 and 1 stay two lines (a fiducial is made a number by rowsToGeophysPoints anyway)
      setTaskProgress?.(null);
      if (signal.aborted) return;
      streamRead.current = null; // read: from here the import closes the picker itself
      if (gone()) { setXyzPending(null); return; } // #5487 — and said
      confirmImportXYZ(rows, st.keepEvery > 1 ? tr(" Kept 1 in {n} of the file's {seen} readings (read in pieces: it is {v} MB).", { n: st.keepEvery, seen: seen.toLocaleString(), v: (st.file.size / 1e6).toFixed(0) }) : tr(" Read in pieces ({seen} readings, {v} MB).", { seen: seen.toLocaleString(), v: (st.file.size / 1e6).toFixed(0) }), gone);
    } catch (err) {
      setTaskProgress?.(null);
      if (signal.aborted) return; // cancelled: nothing to say
      setXyzPending((q) => (q ? { ...q, streaming: false } : q));
      setXyzError({ info: false, ...readFailure([{ file: { name: p.fileName }, error: err }]) });
    }
  };
  const cleaningDefaults = (columns) => { const sqCol = guessQualityColumn(columns); return { sqCol, minQuality: sqCol ? 50 : 0, despike: false }; };
  const cleanRows = (rows, pending, valueOf, lineOf) => {
    const q = filterSignalQuality(rows, pending.sqCol, pending.minQuality);
    const d = pending.despike ? despikeAlongLines(q.rows, valueOf, lineOf) : { rows: q.rows, dropped: 0 };
    return { rows: d.rows, lowQuality: q.dropped, spikes: d.dropped };
  };
  const cleaningNote = (c) => (c.lowQuality || c.spikes ? " " + [c.lowQuality ? tr("Dropped {n} reading(s) with signal quality under {q}.", { n: c.lowQuality.toLocaleString(), q: xyzPending?.minQuality ?? 50 }) : "", c.spikes ? tr("Dropped {n} spike(s) more than 6 MAD from the running median along their line.", { n: c.spikes.toLocaleString() }) : ""].filter(Boolean).join(" ") : "");
  const importXYZFile = async (file, pick) => {
    if (!file) return;
    setXyzError(null);
    { const refusal = await textTableRefusal(file); if (refusal) { setXyzError({ info: false, text: refusal }); return; } } // #2847
    try {
      if (file.size > XYZ_STREAM_FROM_BYTES) { // TASKS.csv #1351 — header and sample from the first part; Import streams the rest, thinned (from 8 MB: #4154)
        const head = await headText(file);
        const { columns, rows: sample, headerless } = parseXYZ(head);
        { const r = tableRefusal(file.name, columns, sample, "point", head); if (r) { setXyzError({ info: false, text: r }); return; } } // #3320
        const g = guessXyzChannels(columns, sample), estimate = Math.round((sample.length / Math.max(1, head.length)) * file.size);
        const { x: gx, y: gy } = xyGuess(columns, sample, headerless); // #4154 — the read-whole guesses (#3737, #3208); #4233
        if (headerless) { g.z = columns[2] || ""; g.value = columns[3] || ""; }
        openPick(pick, { fileName: file.name, columns, rows: sample, xCol: gx, yCol: gy, zCol: g.z, valueCol: g.value || onlyValueLeft(columns, [gx, gy, g.z].filter(Boolean), sample), header: gemHeaderInfo(head), headerEpsg: gemHeaderEpsg(head) || geosoftHeaderEpsg(head) /* #2832 */, ...cleaningDefaults(columns), ...xyzChannels(columns, headerless) /* #4241 */,
          stream: { file, kind: "xyz", columns, estimate, keepEvery: suggestKeepEvery(estimate, undefined, (layers.geophys_pts || []).length) } });
        setXyzError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose what to keep below, then Import.", { name: file.name, v: (file.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
        return;
      }
      const text = await file.text();
      const { columns, rows: parsedRows, headerless } = parseXYZ(text);
      { const r = tableRefusal(file.name, columns, parsedRows, "point", text); if (r) { setXyzError({ info: false, text: r }); return; } } // #3320
      const g = guessXyzChannels(columns, parsedRows); // #600 — first guesses; the picker still shows every column
      // TASKS.csv #3737 — a file with no header line: Column 1, 2, 3 are X, Y, Z and a fourth is the value
      const { x: gx, y: gy } = xyGuess(columns, parsedRows, headerless); // #4233
      if (headerless) { g.z = columns[2] || ""; g.value = columns[3] || ""; }
      openPick(pick, {
        fileName: file.name,
        columns,
        rows: parsedRows,
        xCol: gx,
        yCol: gy,
        zCol: g.z,
        valueCol: g.value || onlyValueLeft(columns, [gx, gy, g.z].filter(Boolean), parsedRows), // #3208 — the one column left
        // TASKS.csv #3208 — over 100,000 readings read whole: the same 'Keep 1 in n' as a streamed file (#1351); 245,066 IP points froze the app ~6 s
        ...thinFor(parsedRows.length, surveysOf(xyzChannels(columns, headerless))), // #4238: counted on every survey the channels make
        header: gemHeaderInfo(text), // #610 — survey date / UTC offset, for matching base-station files
        headerEpsg: gemHeaderEpsg(text) || geosoftHeaderEpsg(text), // #1329; a Geosoft header: #2832
        ...cleaningDefaults(columns), // #1583
        ...xyzChannels(columns, headerless), // #4241
      });
    } catch (err) {
      setXyzError({ info: false, ...readFailure([{ file: file, error: err }]) });
    }
  };
  // TASKS.csv #1329 — several files: one set of columns for all, read one at a time so nothing holds every raw row at once. GPS files in the selection go with the surveys named like them.
  // TASKS.csv #1990 — an ASEG-GDF2 survey: the .dfn names the columns and their widths, the .dat holds the records (streamed when big)
  const importGdf = async ({ dfn, dat }, pick) => { // -> { file, error } when it could not be read (#5666)
    try {
      const layout = parseDfn(await dfn.text());
      if (!layout.columns.length) throw new Error(tr("{name} defines no data fields", { name: dfn.name }));
      const big = dat.size > STREAM_FROM_BYTES;
      const text = big ? await headText(dat) : await dat.text();
      const { rows, seen } = parseGdfText(text, layout);
      if (!rows.length) throw new Error(tr("no line of {name} matches the record layout in {dfn}", { name: dat.name, dfn: dfn.name }));
      const columns = layout.columns, g = guessXyzChannels(columns, rows);
      const estimate = big ? Math.round((seen / Math.max(1, text.length)) * dat.size) : seen;
      openPick(pick, { fileName: dat.name, columns, rows, source: "csv", xCol: xyGuess(columns, rows).x, yCol: xyGuess(columns, rows).y /* #4233 */, zCol: g.z, valueCol: g.value,
        lineCol: columns.find((c) => /^(line|line_?no|lineno|flight|flight_?line)$/i.test(c)) || "", ...cleaningDefaults(columns),
        ...(big ? { stream: { file: dat, kind: "gdf", layout, columns, estimate, keepEvery: suggestKeepEvery(estimate, undefined, (layers.geophys_pts || []).length) } } : {}) });
      if (big) setXyzError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose what to keep below, then Import.", { name: dat.name, v: (dat.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
    } catch (err) {
      return { file: { name: dat?.name || dfn?.name }, error: err };
    }
  };
  // TASKS.csv #1992 — a GOCAD VSet (.vs): its points (Z as elevation, ZPOSITIVE Depth turned round) and their PROPERTIES as columns, into
  // the same column picker. Several VSets in one file are one survey with a 'set' column (their names).
  const importVSet = async (file, pick) => { // as importGdf
    try {
      const { parseGocad } = await import("../lib/gocad.js");
      const sets = parseGocad(await file.text()).filter((o) => o.type.toLowerCase() === "vset" && o.points.length);
      if (!sets.length) throw new Error(tr("no GOCAD VSet with points in it"));
      const props = [...new Set(sets.flatMap((o) => o.properties))];
      const columns = ["X", "Y", "Z", ...props, ...(sets.length > 1 ? ["set"] : [])];
      const rows = sets.flatMap((o) => o.points.map((pt) => { const r = { X: pt.x, Y: pt.y, Z: pt.z }; o.properties.forEach((k, i) => { r[k] = pt.values[i]; }); if (sets.length > 1) r.set = o.name; return r; }));
      const g = guessXyzChannels(columns.filter((c) => c !== "set"), rows), units = (await import("../lib/gocadUnits.js")).gocadUnitNotes(sets.map((o) => o.crs)); // TASKS.csv #5684
      if (units.length) setXyzError({ info: true, text: units.join(" ") });
      openPick(pick, { fileName: file.name, columns, rows, source: "csv", xCol: "X", yCol: "Y", zCol: "Z", valueCol: props.includes(g.value) ? g.value : props[0] || "Z", lineCol: "", ...cleaningDefaults(columns) });
    } catch (err) {
      return { file, error: err };
    }
  };
  const importXYZFiles = async (fileList, pick = {}) => {
    pickNow.current = pick;
    // TASKS.csv #5666 — every ASEG-GDF2 pair (#1990) and every GOCAD .vs (#1992) in turn, then the .xyz files: the first one used to be taken alone
    const { pairs, vsets, rest: all } = surveyDoors(fileList), bad = [];
    if (pairs.length || vsets.length) setXyzError(null);
    for (const p of pairs) { const e = await importGdf(p, pick); if (e) bad.push(e); }
    for (const f of vsets) { const e = await importVSet(f, pick); if (e) bad.push(e); }
    if (all.length || !(pairs.length || vsets.length)) await importXyzTexts(all, pick);
    if (bad.length) { const none = !all.length && bad.length === pairs.length + vsets.length; setXyzError((e) => (none ? { info: false, ...readFailure(bad) } : withFailures(e?.text || "", bad, false, e?.more))); }
  };
  const importXyzTexts = async (all, pick) => {
    const gpsFiles = all.filter((f) => /\.(txt|gpx|wpt)$/i.test(f.name)), files = all.filter((f) => !gpsFiles.includes(f));
    if (!files.length) { setXyzError({ info: false, text: gpsFiles.length ? tr("{names}: a GPS file needs a survey file beside it.", { names: gpsFiles.map((f) => f.name).join(", ") }) /* #4253 (4) */ : tr("Select a survey file.") }); return; }
    if (files.length === 1 && !gpsFiles.length) { await importXYZFile(files[0], pick); return; }
    setXyzError(null);
    { const refused = (await Promise.all(all.map(textTableRefusal))).filter(Boolean); if (refused.length) { setXyzError({ info: false, text: refused.join(" ") }); return; } } // #2847
    try {
      const text = await files[0].text();
      const { columns, rows: parsedRows, headerless } = parseXYZ(text);
      { const r = tableRefusal(files[0].name, columns, parsedRows, "point", text); if (r) { setXyzError({ info: false, text: r }); return; } } // TASKS.csv #3804 — the several-files route refuses a multi-channel EM file too
      const g = guessXyzChannels(columns, parsedRows);
      if (headerless) { g.z = columns[2] || ""; g.value = columns[3] || ""; } // #3737
      // TASKS.csv #5665 — each file's day read under its own name: a failure here was blamed on the first file. #4938 — once, for the preview and the import
      const days = await readEach(files, async (f) => [f.name, roverDate(await f.slice(0, 16384).text(), f.name)]);
      if (days.failed.length) { setXyzError({ info: false, ...readFailure(days.failed) }); return; }
      const bytes = files.reduce((a, f) => a + f.size, 0), estimate = Math.round((parsedRows.length / Math.max(1, files[0].size)) * bytes);
      const { x: gx, y: gy } = xyGuess(columns, parsedRows, headerless); /* #4233 */ // TASKS.csv #3364; #3737 — headerless: Column 1, 2 — the first file's one column left is the Value, as the single-file picker does since #3208
      openPick(pick, { fileName: files[0].name, columns, rows: parsedRows, xCol: gx, yCol: gy, zCol: g.z, valueCol: g.value || onlyValueLeft(columns, [gx, gy, g.z].filter(Boolean), parsedRows), header: gemHeaderInfo(text), headerEpsg: gemHeaderEpsg(text), ...cleaningDefaults(columns) /* #1583 */,
        batch: { files, gpsFiles, estimate, keepEvery: suggestKeepEvery(estimate, 100000, (layers.geophys_pts || []).length), timeCol: columns.find((c) => /^time$/i.test(c)) || columns.find((c) => /time/i.test(c)) || null, bases: [],
          dates: Object.fromEntries(days.values) } }); // #1582 — counts what is already drawn; timeCol / bases: #1585
    } catch (err) {
      // TASKS.csv #3737 — every file of the drop gets its own line, not only the first
      const bad = [{ name: files[0].name, message: err.message }];
      for (const f of files.slice(1)) { try { parseXYZ(await f.text()); } catch (e2) { bad.push({ name: f.name, message: e2.message }); } }
      setXyzError({ info: false, ...readFailure(bad.map((x) => ({ file: x.name, error: x.message }))) }); // #5214
    }
  };
  // TASKS.csv #1585 — base-station files for the whole batch: each rover file is corrected against the bases of its own day
  const addBatchBases = async (fileList) => {
    const files = Array.from(fileList || []); if (!files.length) return;
    const parsed = [], failed = [];
    for (const f of files) { try { parsed.push(parseBaseStation(await f.text(), { name: f.name })); } catch (err) { failed.push({ file: f, error: err }); } }
    setXyzPending((p) => (p?.batch ? { ...p, batch: { ...p.batch, bases: [...p.batch.bases.filter((b) => !parsed.some((n) => n.name === b.name)), ...parsed] } } : p));
    if (failed.length) setXyzError({ info: false, ...readFailure(failed, { affected: null }) });
  };
  const confirmBatchXYZ = async () => {
    const { xCol, yCol, zCol, valueCol, batch } = xyzPending;
    if (!xCol || !yCol || !valueCol) { setXyzError({ info: false, text: tr("Pick an X, Y, and Value column before importing.") }); return; }
    const degrees = pickerDegreesState(), unread = degreesText(degrees);
    if (unread) { setXyzError({ info: false, text: unread }); return; } // #5994 — several files at once: asked in the same picker, and the answer was not used
    const { files, gpsFiles, keepEvery } = batch;
    const merged = files.length > 5; // each file its own survey and colour scale when few; a day's walking files are one survey
    const surveyName = merged ? batchSurveyName(files.map((f) => f.name)) : null;
    const placers = new Map(), failed = [], collected = [];
    let target = projectTargetEpsg(project) /* #4160 */, asked = false, read = 0, kept = 0, lowQuality = 0, spikes = 0; // lowQuality, spikes: #1583
    const cleaning = { sqCol: xyzPending.sqCol, minQuality: xyzPending.minQuality, despike: xyzPending.despike }, minQ = xyzPending.minQuality;
    // #4930 — bases loaded, then the Value switched to a non-magnetic column (AppRho): the panel hid, the bases stayed and were applied
    const dcHints = { instrument: xyzPending.header?.instrument, columns: xyzPending.columns };
    const dcOn = (batch.bases || []).length > 0 && diurnalApplies(valueCol, dcHints);
    const bases = dcOn ? batch.bases : [], timeCol = batch.timeCol; // #1585
    let dcFiles = 0, dcUsed = 0, dcLeft = 0; const noBase = []; // #1585
    const ownColumns = []; // #3319 — files read on their own value column
    let mineNote = ""; // #2684
    const onGrid = { n: 0, out: 0 }; // #5304
    const here = startBatch(); // #5487 — as importFile
    setXyzPending(null);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setXyzError({ info: true, text: tr("Importing {name} ({i} of {n})…", { name: f.name, i: i + 1, n: files.length }) });
      await new Promise((r) => setTimeout(r, 0));
      try {
        const text = await f.text();
        const { columns, rows: raw } = parseXYZ(text);
        // TASKS.csv #3319 — a file without the chosen value column but with one other numeric column (the resistivity file's AppRho beside
        // the IP file's AppMx) takes that one, as a survey of its own, and says so
        let vCol = valueCol;
        if (columns.includes(xCol) && columns.includes(yCol) && !columns.includes(valueCol)) { const alt = soleValueColumn(columns, raw, [xCol, yCol, zCol]); if (alt) vCol = alt; }
        if (!columns.includes(xCol) || !columns.includes(yCol) || !columns.includes(vCol)) { const lack = [xCol, yCol, valueCol].filter((c) => !columns.includes(c)); throw new Error(lack.length === 1 ? tr("it has no {c} column.", { c: lack[0] }) : tr("it has none of the columns {c}.", { c: lack.join(", ") })); } // #3330 (5) — only the missing one
        read += raw.length;
        // #4931 — a file read on its own column is a survey of that column, never merged into the batch's Value survey
        const src = batchSourceOf({ merged, surveyName, fileName: f.name, vCol, valueCol });
        if (vCol !== valueCol) ownColumns.push({ file: f.name, col: vCol, src });
        const base = f.name.replace(/\.[^.]+$/, "");
        const cleaned = cleanRows(raw, cleaning, (r) => r[vCol], (r) => r._line ?? null); // #1583; vCol: #3319
        lowQuality += cleaned.lowQuality; spikes += cleaned.spikes;
        // #1585 — the day's base(s): by the header date, else the file name's; a reading the bases do not cover is left out, not guessed
        if (bases.length) {
          const hdr = gemHeaderInfo(text); // #4929 — its UTC offset
          const day = (batch.dates?.[f.name] || roverDate(text, f.name)).date; // #4938 — the day the preview showed
          const dayBases = day ? bases.filter((b) => b.date === day) : [];
          // #4930 — on the column this file is read on: a file read on its own non-magnetic column (#3319) is imported as read
          const dc = correctBatchRows(cleaned.rows, { vCol, timeCol, columns, dayBases, roverUtcOffsetH: hdr.utcOffsetH, hints: dcHints }); // roverUtcOffsetH: #4929
          if (dc.why === "noCover") throw new Error(tr("no reading")); // #4939 — none in its base's recording: a problem by name, not a corrected file
          if (dc.res) {
            cleaned.rows = dc.rows;
            dcFiles++; dcUsed += dc.res.used; dcLeft += dc.res.outside + dc.res.gaps + dc.res.noTime;
          } else if (dc.why === "noBase") noBase.push(day ? `${f.name} (${day})` : `${f.name} (${tr("day unknown")})`);
        }
        let mapped = cleaned.rows.map((r) => ({ x: r[xCol], y: r[yCol], z: zCol && Number.isFinite(r[zCol]) ? r[zCol] : null, value: r[vCol], ...(r._line != null ? { line: merged ? `${base} ${r._line}` : String(r._line), label: `Line ${r._line}` } : {}), _src: src }))
          .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value) && !(r.x === 0 && r.y === 0)); // #538 — no GPS fix
        mapped = everyNth(mapped, keepEvery);
        const gpsName = pairGpsFile(f.name, gpsFiles.map((g) => g.name));
        const source = surveySource(geophysSourceEpsg, degrees);
        let mineSrc = isMineSource(source); // #2684
        let srcEpsg = mineSrc ? null : source || gemHeaderEpsg(text) || (degrees === "set" ? 4326 : null);
        if (gpsName) {
          if (!placers.has(gpsName)) { const sf = parseStationFile(await gpsFiles.find((g) => g.name === gpsName).text(), gpsName), pairs = gridPairs(sf.lines); placers.set(gpsName, { placer: stationPlacer(pairs), pairs, epsg: sf.epsg }); }
          const pl = placers.get(gpsName);
          mapped = mapped.map((r) => { const p = pl.placer.place(r.x, r.y); return p ? { ...r, x: p.x, y: p.y, z: r.z ?? nearestStationZ(pl.pairs, r.x, r.y) } : null; }).filter(Boolean);
          srcEpsg = pl.epsg || srcEpsg;
          if (pl.epsg) mineSrc = false; // the GPS file's own CRS places them
        }
        if (mineSrc) { const m = mineRowsToProject(mapped, project); mapped = m.rows; mineNote = m.note.trim(); }
        const g = await rowsOntoGrid(project, mapped, srcEpsg, onGrid); if (g) { mapped = g.rows; mineNote = g.note.trim(); } // #5304
        if (srcEpsg && !asked && !g) { asked = true; const adopted = await askAdoptCrs({ isEmpty: projectIsEmpty, currentEpsg: project?.epsg, declaredEpsg: srcEpsg, fileName: f.name, at: placeIn(srcEpsg, mapped), crsSet: project?.crsSet === true, crsUnset: project?.crsSet === false }); if (adopted === undefined) return; /* #5436 taken down */ if (adopted) { setEpsg(adopted); target = adopted; } } // at, crsSet: #2833; crsUnset: #4160
        if (degreesUnplaced(project, srcEpsg, target)) throw new Error(unplacedText()); // #6015
        if (!mineSrc && !srcEpsg && !asked && mapped.length) { asked = true; const a = await askCrsIfUnset(() => projectNow.current, { file: f.name, headers: columns, rows: cleaned.rows, x: xCol, y: yCol, points: mapped, gone: here }); if (a === undefined) return; if (a) target = a; } // #6031 — once for the files
        if (srcEpsg && target && Number(srcEpsg) !== Number(target)) mapped = mapped.map((r) => { const p = reprojectXY(r.x, r.y, srcEpsg, target); return p ? { ...r, x: p.x, y: p.y } : r; });
        kept += mapped.length;
        collected.push(mapped);
      } catch (err) {
        failed.push({ file: f, error: err });
      }
    }
    let points = collected.flat(), clashNote = "";
    if (points.length) {
      const named = await keepOrReplace(points); if (!named) return; // #5435 taken down
      points = named.rows; clashNote = named.note.trim(); // #3319
      setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, points).rows }));
      // #3319 — each survey's method from its own value column (a file read on another column guesses from that one)
      const colOf = new Map(ownColumns.map((o) => [o.src, o.col])); // by survey, merged or not: #4931
      for (const src of new Set(points.map((r) => r._src))) {
        const orig = Object.keys(named.renamed).find((k) => named.renamed[k] === src) || src;
        const g = methodWithHint(guessSurveyMethodFrom(colOf.get(orig) || valueCol, [], { instrument: xyzPending.header?.instrument, columns: xyzPending.columns }), methodHint, { header: colOf.get(orig) || valueCol }); // hints: #1586; the method button: #3400; #4248
        if (g && !geophysSurveys[src]?.method) updateGeophysSurvey(src, surveyMetaFor(g, points.filter((r) => r._src === src).map((r) => r.value))); // #3323
      }
    }
    if (here(true)) { setXyzError(null); return; }
    setXyzPending((q) => q || nextPick(xyzPending)); // #5666 — after the read, whose progress line it would share
    setXyzError(withFailures([
      tr("Imported {kept} point(s) from {n} of {total} files ({read} readings in them).", { kept: kept.toLocaleString(), n: files.length - failed.length, total: files.length, read: read.toLocaleString() }),
      mineNote, // #2684
      ownColumns.length ? tr("Read on their own value column: {list}.", { list: ownColumns.map((o) => `${o.file} (${o.col})`).join(", ") }) : "", // #3319
      clashNote, // #3319
      keepEvery > 1 ? tr("Kept 1 reading in {n}: a short anomaly between kept readings is not shown.", { n: keepEvery }) : "",
      lowQuality ? tr("Dropped {n} reading(s) with signal quality under {q}.", { n: lowQuality.toLocaleString(), q: minQ }) : "", // #1583
      spikes ? tr("Dropped {n} spike(s) more than 6 MAD from the running median along their line.", { n: spikes.toLocaleString() }) : "",
      // #1585 — said either way: corrected against which days, or not corrected at all
      bases.length ? tr("Diurnal-corrected {files} of {n} files against their day's base ({used} readings; {left} left out: outside the base coverage, in a gap over a minute or without a time).", { files: dcFiles, n: files.length - failed.length, used: dcUsed.toLocaleString(), left: dcLeft.toLocaleString() }) : "",
      bases.length && noBase.length ? tr("No base for {v}: imported raw.", { v: noBase.join(", ") }) : "",
      !bases.length && timeCol && xyzPending.source !== "csv" && diurnalApplies(valueCol, dcHints) /* #4930 — a magnetic channel */ ? tr("Not diurnal-corrected: no base-station files were loaded.") : "",
    ].filter(Boolean).join(" "), failed, true));
  };
  // TASKS.csv #1326 — a survey in its own grid, placed from the GPS file naming the same stations
  const placeLocalGrid = async (file) => {
    if (!file || !xyzPending) return;
    try {
      const sf = parseStationFile(await file.text(), file.name);
      const pairs = gridPairs(sf.lines), placer = stationPlacer(pairs);
      if (!placer.lines) throw new Error(tr("{name} has no stations named by grid position, like \"9000N 4650E\".", { name: file.name }));
      const { fileName } = xyzPending;
      setXyzPending((p) => ({ ...p, grid: { name: file.name, placer, pairs, epsg: sf.epsg } }));
      setXyzError({ info: true, text: tr("{fileName} will be placed from {name}: {stations} stations on {lines} lines. Readings follow their own line between stations.", { fileName, name: file.name, stations: placer.stations, lines: placer.lines }) });
    } catch (err) {
      setXyzError({ info: false, ...readFailure([{ file: file, error: err }]) });
    }
  };
  // TASKS.csv #5611 — the picked columns' degree question: "ask", "set" (answered WGS 84, or longitude / latitude columns) or null
  // #5994 — on a mine grid with no tie a header in degrees waits too ("untied"); X / Y that a GPS file places are line and station, never degrees
  const pickerDegreesState = () => {
    const { rows: r, xCol, yCol, degrees, headerEpsg, grid, batch } = xyzPending;
    const s = surveyDegrees({ project, rows: r, x: xCol, y: yCol, source: geophysSourceEpsg, header: headerEpsg, answer: grid || batch?.gpsFiles.length ? "metres" : degrees });
    return s === "set" && headerEpsg && !isMineSource(geophysSourceEpsg) ? null : s; // the header's own line says it
  };
  const confirmImportXYZ = async (streamedRows = null, streamNote = "", gone = startBatch()) => { // gone: #5487
    if (!xyzPending) return;
    if (xyzPending.batch) { confirmBatchXYZ(); return; } // #1329
    if (xyzPending.stream && !Array.isArray(streamedRows)) { confirmStreamed(); return; } // #1351 — read the whole file first, thinned
    const { fileName, xCol, yCol, zCol } = xyzPending;
    const valueCol = valueColOrChannel(xyzPending.valueCol, xyzPending.channels, xyzPending.channelPick); // TASKS.csv #4619 — channels ticked, no Value picked: the first ticked channel
    const thinBy = !Array.isArray(streamedRows) && xyzPending.thin?.keepEvery > 1 ? xyzPending.thin.keepEvery : 1; // #3208
    const parsedRows = withPositionsValue(Array.isArray(streamedRows) ? streamedRows : everyNth(xyzPending.rows, thinBy), valueCol); // #3447 — positions only: every value 0
    if (thinBy > 1) streamNote = `${streamNote || ""}${tr(" Kept 1 in {n} of the file's {seen} readings.", { n: thinBy, seen: xyzPending.rows.length.toLocaleString() })}`;
    if (!xCol || !yCol || !valueCol) {
      setXyzError({ info: false, text: tr("Pick an X, Y, and Value column before importing.") });
      return;
    }
    const degrees = pickerDegreesState(), unread = degreesText(degrees);
    if (unread) { setXyzError({ info: false, text: unread }); return; } // #5611
    // TASKS.csv #1583 — the signal-quality floor and the despike, before anything else reads the values
    const cleaned = cleanRows(parsedRows, xyzPending, (r) => Number(r[valueCol]), (r) => (xyzPending.source === "csv" ? (xyzPending.lineCol ? r[xyzPending.lineCol] : null) : r._line ?? null));
    const cleanedRows = cleaned.rows;
    // TASKS.csv #2395 — a multi-channel radiometric file: one survey per ticked channel (file · channel), and the eU/eTh, K/eTh ratios
    const rad = xyzPending.channels ? radiometricChannels(xyzPending.channels) : null;
    const jobs = rad ? [ // #4241 — an .xyz file's channels too
      ...tickedChannels(xyzPending.channels, xyzPending.channelPick).map((c) => ({ src: channelKey(fileName, c.col), col: c.col, method: c.method })), // #2081 any kind of measurement; #2840 a column added under Value
      ...(xyzPending.channelRatios ? ratioJobs(rad).map((r) => ({ src: channelKey(fileName, r.label), ratio: r, method: r.method })) : []),
    ] : null;
    if (jobs && !jobs.length) { setXyzError({ info: false, text: tr("Tick at least one channel to import.") }); return; }
    // TASKS.csv #484 — a CSV that fell through to the picker: same row mapping as the automatic path
    const asPoints = (srcRows, col, src) => rowsToGeophysPoints(srcRows, { x: xCol, y: yCol, z: zCol, value: col, line: xyzPending.lineCol, fid: xyzPending.fidCol, label: xyzPending.labelCol })
      .map((r) => ({ ...r, _src: src }))
      .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value));
    // an .xyz file's rows: its own line ids (#327); 'Tie nnnn' is labelled as it is, not 'Line Tie nnnn' (#4237)
    const xyzPoints = (srcRows, col, src) => srcRows
      .map((r) => ({
        // TASKS.csv #365 — no z column means "elevation not recorded" (null), not the mean collar elevation.
        x: r[xCol], y: r[yCol], z: zCol && Number.isFinite(r[zCol]) ? r[zCol] : null, value: r[col],
        label: r._line !== null && r._line !== undefined ? (/^tie\s/i.test(String(r._line)) ? String(r._line) : `Line ${r._line}`) : undefined,
        ...(r._line !== null && r._line !== undefined ? { line: String(r._line) } : {}), // #327
        _src: src,
      }))
      .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value));
    const pointsOf = xyzPending.source === "csv" ? asPoints : xyzPoints;
    let mapped = jobs
      ? jobs.flatMap((j) => (j.ratio ? pointsOf(cleanedRows.map((r) => ({ ...r, __ratio: ratioOf(r, j.ratio) })), "__ratio", j.src) : pointsOf(cleanedRows, j.col, j.src)))
      : pointsOf(cleanedRows, valueCol, fileName);
    // TASKS.csv #538 (found testing) — a GPS rover logs X = Y = 0 while it has no fix (Lawyers 2021-06-19: 5 readings,
    // 0 satellites); taken as real they sat 6,000 km from the survey and made its extent (and any grid) absurd.
    const noFix = mapped.filter((r) => r.x === 0 && r.y === 0).length;
    if (noFix) mapped = mapped.filter((r) => !(r.x === 0 && r.y === 0));
    if (!mapped.length) {
      setXyzError({ info: false, text: tr("None of the {parsedRows} row(s) had usable values in the chosen columns (likely all \"*\"/no-data for this combination) — try different columns.", { parsedRows: parsedRows.length }) });
      return;
    }
    const skipped = (jobs ? cleanedRows.length * jobs.length : cleanedRows.length) - mapped.length - noFix; // #538; #2395: per channel survey; #5923: before a GPS file or the grid's tie leaves rows out, which they say themselves
    let reprojectNote = streamNote; // #1351
    // #1326 — the local grid first: its GPS file says what CRS the result is in
    const placed = xyzPending.grid;
    if (placed) {
      let off = 0, none = 0;
      mapped = mapped.map((r) => {
        const p = placed.placer.place(r.x, r.y);
        if (!p) { none++; return null; }
        if (!p.onLine) off++;
        return { ...r, x: p.x, y: p.y, z: r.z ?? nearestStationZ(placed.pairs, r.x, r.y) };
      }).filter(Boolean);
      reprojectNote += tr(" Placed from {name}.", { name: placed.name });
      if (off) reprojectNote += tr(" {n} reading(s) have no GPS stations on their line: placed by a fit across the grid, good to about {rms} m.", { n: off.toLocaleString(), rms: Math.round(placed.placer.fit?.rms ?? 0) });
      if (none) reprojectNote += tr(" Left out {n} reading(s) that could not be placed.", { n: none.toLocaleString() });
    }
    // an empty project is offered the GPS file's CRS, as every other import offers its own (#607): its placeholder zone can be the wrong one
    const source = surveySource(geophysSourceEpsg, degrees), mineSrc = !placed?.epsg && isMineSource(source); // #2684 — 'Local mine grid' as the Source CRS (a GPS file's own CRS wins)
    if (mineSrc) { const m = mineRowsToProject(mapped, project); mapped = m.rows; reprojectNote += m.note; }
    // TASKS.csv #2832 — nothing stated and X / Y that can only be degrees in a projected project: read as WGS 84 longitude / latitude, and said
    const pickerDegrees = !placed?.epsg && !mineSrc && !source && degrees === "set"; // #5611 — answered "WGS 84", or longitude / latitude columns
    if (pickerDegrees) reprojectNote += " " + tr("Read as WGS 84 longitude / latitude (every X within ±180, every Y within ±90). Set the Source CRS if they use another datum.");
    const statedEpsg = placed?.epsg || (mineSrc ? null : source) || (mineSrc ? null : xyzPending.headerEpsg) || (pickerDegrees ? 4326 : null) || null; // headerEpsg: #1329 — a GEM file says, a Source CRS set by hand still wins; degrees: #2832
    // TASKS.csv #2833 — the stations' place for a CRS in degrees (the metric CRS there is offered, never the degrees themselves), and nothing asked
    // once the project's CRS was chosen (it was replaced by EPSG:4269 on OK)
    const g = await rowsOntoGrid(project, mapped, statedEpsg); if (g) { mapped = g.rows; reprojectNote += g.note; } // #5304 — a local grid stays
    const adopted = statedEpsg && !g ? await askAdoptCrs({ isEmpty: projectIsEmpty, currentEpsg: project?.epsg, declaredEpsg: statedEpsg, fileName, at: placeIn(statedEpsg, mapped), crsSet: project?.crsSet === true, crsUnset: project?.crsSet === false /* #4160 */ }) : null;
    if (adopted === undefined) return; // #5436 taken down
    if (gone()) return; // #5487 — never into another project
    if (adopted) { setEpsg(adopted); reprojectNote += tr(" Project CRS set to EPSG:{epsg}.", { epsg: adopted }); }
    const targetEpsg = adopted || projectTargetEpsg(project); // #4160 — never into the placeholder
    const sourceEpsgNow = statedEpsg;
    if (degreesUnplaced(project, statedEpsg, targetEpsg)) { setXyzError({ info: false, text: unplacedText() }); return; } // #6015
    if (!mineSrc && !statedEpsg) { const a = await askCrsIfUnset(() => projectNow.current, { file: fileName, headers: xyzPending.columns, rows: cleanedRows, x: xCol, y: yCol, points: mapped, gone }); if (a === undefined) return; } // #6031
    if (sourceEpsgNow && targetEpsg && Number(sourceEpsgNow) !== Number(targetEpsg)) {
      const geophysSourceEpsg = sourceEpsgNow;
      let failed = 0;
      mapped = mapped.map((r) => {
        const p = reprojectXY(r.x, r.y, geophysSourceEpsg, targetEpsg);
        if (!p) { failed++; return r; }
        return { ...r, x: p.x, y: p.y };
      });
      reprojectNote += failed // += (#2832): it overwrote the notes before it (the degrees / header sentence, a GPS placement, 'Project CRS set to')
        ? tr(" Couldn't resolve a proj4 definition for EPSG:{geophysSourceEpsg} or EPSG:{epsg} — no reprojection happened.", { geophysSourceEpsg, epsg: targetEpsg })
        : tr(" Reprojected from EPSG:{geophysSourceEpsg} to the project's EPSG:{epsg}.", { geophysSourceEpsg, epsg: targetEpsg });
    }
    const named = await keepOrReplace(mapped), keyOf = (k) => named.renamed[k] || k; // #3319 — another file of the same name: asked
    if (!named) return; // #5435 taken down
    if (gone()) return; // #5487
    mapped = named.rows; reprojectNote += named.note;
    const replacedN = replaceSurveyPoints(rows, mapped).replaced; // #600 — re-import replaces, does not double
    setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, mapped).rows }));
    if (jobs) for (const j of jobs) if (j.method && SURVEY_METHODS[j.method] && !geophysSurveys[keyOf(j.src)]?.method) updateGeophysSurvey(keyOf(j.src), surveyMetaFor(j.method, mapped.filter((r) => r._src === keyOf(j.src)).map((r) => r.value))); // #2395; #3323; a channel whose name says nothing: #2081
    let doorNote = ""; // #4248
    if (!jobs && valueCol !== NO_VALUE /* #3447 — no value, no method to guess */) { const guess0 = guessSurveyMethodFrom(valueCol, mapped.map((r) => r.label), { instrument: xyzPending.header?.instrument, columns: xyzPending.columns }), g = methodWithHint(guess0, methodHint, { header: valueCol }) /* #3400; #4248 */, mm = doorMismatch(guess0, methodHint, valueCol); if (mm) doorNote = tr(" \"{col}\" reads as {kind}: imported as {kind}.", { col: valueCol, kind: tr(mm.kind) }); /* #4248 */ const m0 = geophysSurveys[keyOf(fileName)]; if (g && (!m0?.method || (replacedN && (m0.fromColumn ? m0.fromColumn !== valueCol : m0.unitsGuessed)))) updateGeophysSurvey(keyOf(fileName), { ...surveyMetaFor(g, mapped.map((r) => r.value)), fromColumn: valueCol }); } // #1151; hints: #1586; #3323; #4241 — a replace from another column (fromColumn) re-sets a guessed method and unit
    if (valueCol === NO_VALUE) { updateGeophysSurvey(keyOf(fileName), { positionsOnly: true, units: "" }); reprojectNote += " " + tr("Positions only: it has no measured value, so every point is drawn in one colour and the survey cannot be gridded or inverted."); } // TASKS.csv #3447
    if (replacedN) reprojectNote += tr(" Replaced the {replacedN} point(s) of the earlier import of this file.", { replacedN: replacedN.toLocaleString() });
    if (jobs) reprojectNote += tr(" As {k} survey(s): {list}.", { k: jobs.length, list: jobs.map((j) => j.src).join(", ") }); // #2395 — the no-fix readings are reported separately; #1583: after the cleaning
    if (noFix) reprojectNote += tr(" Left out {noFix} reading(s) at X = 0, Y = 0 (no GPS fix).", { noFix });
    const dcNote = valueCol === xyzPending.dcCol && xyzPending.diurnalNote ? ` ${xyzPending.diurnalNote}` : ""; // #610; the step's own column, not any *_dc: #4936
    setXyzError({ info: true, text: tr("Imported {mapped} point(s) from \"{fileName}\"{v}.{zNote}{doorNote}{reprojectNote}{dcNote}", { mapped: mapped.length.toLocaleString() /* #3815 (2) */, fileName, doorNote, zNote: zCol ? (isGpsAltitudeName(zCol) ? tr(" Elevation: {col} (GPS altitude, possibly above the ellipsoid).", { col: zCol }) : "") : tr(" No elevation: not drawn in 3D."), /* #4239 */ v: skipped ? tr(" (skipped {skipped} row(s) with {v} values in the chosen columns)", { skipped: skipped.toLocaleString() /* #4253 (2) */, v: xyzPending.source === "csv" ? (jobs?.some((j) => j.ratio) ? tr("blank, non-numeric or divide-by-zero") /* #4253 (1) */ : tr("blank or non-numeric")) : tr("no-data \"*\"") }) : "", reprojectNote, dcNote }) + cleaningNote(cleaned) /* #1583 */ });
    setXyzPending(nextPick); // #5666
    if (xyzPending.source === "csv") setError(null);
  };

  // Plain loop, not Math.min(...vals)/Math.max(...vals) — a large geophysics point cloud (real
  // airborne survey exports easily run into hundreds of thousands of points) can exceed the JS
  // engine's argument-spread limit and crash with "Maximum call stack size exceeded" (found and
  // fixed for the same reason in voxel.js's cellValueRange during the UBC-mesh coarsening work).
  let min = null, max = null;
  for (const r of rows) {
    const v = r.value;
    if (typeof v !== "number" || isNaN(v)) continue;
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
  }

  // TASKS.csv #2848 (GSC review B15) — files dropped on this tab: on its sidebar, and (since #2848) on the 3D viewport it shows beside the sidebar
  // once data is loaded (ViewerModule, bare, forwards its drops as 'geophysics-drop'), where a drop did nothing and said nothing
  // TASKS.csv #3931 — a drop while a project is coming forward (a tab switch expanding its tables) waits for it, then goes into that project (dropFilesNow: the latest render's)
  const { projectLoading: geoLoading, whenProjectLoaded: geoWhenLoaded } = useStore();
  const dropFiles = async (files) => { if (geoLoading && geoWhenLoaded) await geoWhenLoaded(); return dropFilesNow(files); };
  const dropFilesNow = useLatestCallback(async (files) => { // async: #1994 reads the first bytes of a .las (the files are taken before the first await)
        // Bug-hunt pass: this used to pick only the FIRST csv and FIRST tif via .find(), silently
        // dropping every other file in a multi-file drag (e.g. several GeoTIFFs at once) with no
        // notice — process every matching file instead. Only one terrain is supported at a time (see
        // importTerrain's own confirm-to-replace prompt), so multiple DEM-looking tifs still only end
        // up as one terrain, but every raster/CSV dropped together now actually imports.
        const texts = await textTables(files); // TASKS.csv #5999
        const rasterSides = rasterFileSet(files); // #2901 — world files, .prj and Geosoft .xml with the raster of the same name; ones with none are named below
        const tifs = files.filter((f) => /\.tiff?$/i.test(f.name));
        const gxfs = files.filter((f) => /\.(gxf|grd|ers)$/i.test(f.name)); // ers: #4066 (its data file is paired by rasterFileSet) // grd: #2855 — a Geosoft / Surfer grid, read as Maps and the 3D View read it
        const plys = [], clouds = []; // TASKS.csv #5298 — a .ply starting "ply" is a point cloud (Stanford PLY); a Geosoft .ply boundary is plain X Y lines
        for (const f of files.filter((x) => /\.(ply|dxf)$/i.test(x.name))) (/\.ply$/i.test(f.name) && (await f.slice(0, 4).text().catch(() => "")).startsWith("ply") ? clouds : plys).push(f);
        // TASKS.csv #1986 — an Aarhus Workbench export ("/INFO" then a Workbench line) is FDEM soundings or models, not a Geosoft XYZ
        const xyzAll = files.filter((f) => /\.xyz$/i.test(f.name)), wbs = [];
        for (const f of xyzAll) { const head = await f.slice(0, 400).text().catch(() => ""); if (/^\s*\/INFO\s*[\r\n]+\s*\/[^\n]*Workbench/i.test(head)) wbs.push(f); }
        // TASKS.csv #4064 — downhole EM (a .tem / .pem table, a Crone .chn, or a .txt / .dat / .xyz whose head says so) goes to the Borehole EM pane, not to the point importer
        const bhems = [];
        { const { downholeEmKind } = await import("../lib/downholeEm.js"); for (const f of files) if (/\.(tem|pem|chn|txt|dat|xyz)$/i.test(f.name) && downholeEmKind(await f.slice(0, 8000).text().catch(() => ""), f.name)) bhems.push(f); }
        const xyzs = xyzAll.filter((f) => !wbs.includes(f) && !bhems.includes(f)), csvs = files.filter((f) => /\.[ct]sv$/i.test(f.name) || (texts.has(f) && !bhems.includes(f)));
        if (wbs.length) { setFdemDrop(wbs); setGeoPane("fdem"); }
        if (bhems.length) { setBhemDrop(bhems); setGeoPane("bhem"); }
        const doors = surveyDoors(files), gdfs = doors.pairs.flatMap((p) => [p.dfn, p.dat]), points = [...gdfs, ...doors.vsets, ...xyzs]; // #1990, #1992; all of them: #5666
        // TASKS.csv #603 — a closed format (Geosoft .gdb / binary .grd, .dwg, Access) says how to get it out; such
        // files used to be ignored here without a word
        const advice = files.map((f) => unreadableFormatAdvice(f.name)).filter(Boolean);
        // TASKS.csv #1667 — every other file this tab does not read is named too (a UBC .msh / .den went nowhere without a word)
        // TASKS.csv #1994 — a lidar cloud: .laz, or a .las starting with the LAS signature (a LAS well log is text, read in the 3D View)
        const lasFiles = files.filter((f) => /\.la[sz]$/i.test(f.name));
        const lidarFiles = [];
        for (const f of lasFiles) { const b = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (/\.laz$/i.test(f.name) || (b[0] === 0x4c && b[1] === 0x41 && b[2] === 0x53 && b[3] === 0x46)) lidarFiles.push(f); else advice.push(tr("{name} is a LAS well log: drop it on StrixViewer, which reads downhole logs.", { name: f.name })); }
        lidarFiles.push(...clouds); // #5298
        if (lidarFiles.length) { if (geoPane === "terrain") openLidar(lidarFiles[0]); else { goToModule("maps"); requestModuleAction("maps-lidar", { file: lidarFiles[0] }); } if (lidarFiles.length > 1) advice.push(tr("Opened \"{name}\". Lidar files are imported one at a time: import it, then drop the next.", { name: lidarFiles[0].name })); }
        const sideUsed = new Set(rasterSides.images.flatMap((i) => [i.world, i.xml, i.prj, i.gi, i.data].filter(Boolean))); // gi: #4277 // #2901 — read with their raster; data: an ER Mapper data file, #4066
        const other = files.filter((f) => !sideUsed.has(f) && !bhems.includes(f) && !texts.has(f) && !/\.(csv|tsv|tiff?|gxf|grd|ers|ply|dxf|xyz|edi|las|laz|vs)$/i.test(f.name) && !gdfs.includes(f) /* read below */ && !unreadableFormatAdvice(f.name)).map((f) => f.name);
        if (other.length) advice.push(tr("Not imported from this drop: {names}. This tab reads CSV, GeoTIFF, GXF, .grd, XYZ, PLY / DXF, EDI and LAS / LAZ. UBC meshes go to Block models.", { names: other.slice(0, 6).join(", ") + (other.length > 6 ? " …" : "") }));
        // TASKS.csv #1989 — MT / AMT soundings go to their own pane, which reads them
        const edis = files.filter((f) => /\.edi$/i.test(f.name));
        if (edis.length) { setMtDrop(edis); setGeoPane("mt"); }
        if (advice.length) setRasterError({ info: true, text: advice.join(" "), dropPane: edis.length ? "mt" : geoPane /* #3817 — cleared when another pane opens */ });
        // A dropped .tif is ambiguous between a raster drape (#24) and a DEM (#77) — both are plain
        // georeferenced GeoTIFFs, nothing in the file format itself says which. Heuristic: a filename
        // that reads as elevation data goes to the dedicated terrain importer; anything else keeps the
        // long-standing raster-drape behavior. The terrain section below also has its own explicit
        // drop target/button for when the filename doesn't give it away. .gxf (#26) always goes to the
        // raster drape — GXF grids in practice are geophysical value grids, not elevation.
        if (csvs.length || points.length) setGeoPane("points"); // #2848 — the column picker is on the Point survey pane
        const pick = pickNow.current = {}; // #5666
        csvs.forEach((csv) => importFile(csv));
        // DEM-looking tifs are batched into ONE importTerrain call so multiple adjacent tiles (e.g. two
        // SRTM tiles dropped together) mosaic into a single terrain surface instead of each replacing
        // the last — everything else keeps importing one file at a time as before.
        const demTifs = tifs.filter((tif) => /dem|dtm|dsm|srtm|elev|terrain|topo/i.test(tif.name)); // dtm / dsm: #1351 (a drone DTM)
        const drapeTifs = tifs.filter((tif) => !/dem|dtm|dsm|srtm|elev|terrain|topo/i.test(tif.name));
        const sideOf = (f) => rasterSides.images.find((i) => i.file === f) || {}; // #2901
        if (demTifs.length) importTerrain([...demTifs, ...demTifs.flatMap((f) => [sideOf(f).world, sideOf(f).prj].filter(Boolean))]); // #4758
        pickedTogether([...drapeTifs, ...gxfs]);
        drapeTifs.forEach((tif) => importRaster(tif, sideOf(tif)));
        gxfs.forEach((gxf) => importRaster(gxf, sideOf(gxf)));
        if (plys.length) importBoundaries(plys);
        if (points.length) importXYZFiles(points, pick); // #1329, #5666: one picker at a time, the others wait behind it
  });
  useModuleAction(["geophysics-drop"], (_a, p) => { if (p?.files?.length) dropFiles(p.files); }); // #2848
  useModuleAction(["geophysics-pane"], (_a, p) => { if (!forcePane && p?.pane) setGeoPane(p.pane); }); // TASKS.csv #5984 — a 3D DC / IP model's "Data fit"
  useModuleAction(["geophysics-ubc"], (_a, p) => { if (p?.files?.length) { askBlockModels("files", p.files); setGeoPane("voxel"); } }); // TASKS.csv #3756 (2), #3883 — a UBC mesh and its model from the DC / IP panel: Block models reads them together
  const scene = !embedded && !!onMain3d && (collars.length > 0 || rows.length > 0 || rasters.length > 0 || !!terrain || boundaries.length > 0 || voxelModels.length > 0 || dcipLines.length > 0 || (surfaceSamples || []).length > 0), show3d = scene && results !== "plots", strip = show3d && results === "3d"; // #1979
  useEffect(() => { onMain3d?.(show3d); }, [onMain3d, show3d]);
  useEffect(() => () => onMain3d?.(false), [onMain3d]); // leaving the tab: the viewport goes back to the 3D View
  return (
    <div
      className="ge-body"
      style={embedded || show3d ? { flex: "0 0 auto", minWidth: 0 } : { width: "100%" }}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); dropFiles(Array.from(e.dataTransfer.files || [])); }} // #2848 — the body is dropFiles
    >
      <div className="ge-panel" style={{ padding: "16px 14px", overflowY: "auto", width: sidebarWidth }}>
        {/* TASKS.csv #458 — Geophysics ribbon: each button shows that tool in the sidebar */}
        <Ribbon label="Geophysics tools" show={!embedded}>
          <RibbonGroup label="Surveys">
            {/* TASKS.csv #3400 (Matt) — a button per survey method by name, in Simple mode too: a beginner finds the survey there. Magnetics,
                Gravity and Radiometrics open the point importer set to that method; IP / Resistivity the DC / IP line; EM a chooser (FDEM 1D,
                TEM); MT / AMT the EDI soundings. Point survey is the importer with no method set (its name kept: messages and help say 'Geophysics > Point survey'). */}
            <RibbonButton icon={RMagnet} label="Magnetics" tone="data" title="Magnetics: the magnetite in the rocks, for intrusions, faults, iron formation and magnetite-destructive alteration. Import a ground or airborne survey (CSV / .xyz)." {...methodBtn("mag")} />
            <RibbonButton icon={RWeight} label="Gravity" tone="data" title="Gravity: rock density, for dense massive sulphide, mafic intrusions, basins and faults. Import gravity stations (CSV / .xyz)." {...methodBtn("grav")} />
            <RibbonButton icon={RRadiation} label="Radiometrics" tone="data" title="Radiometrics: potassium, thorium and uranium at the surface, for potassic alteration, granites and uranium. Import K / eTh / eU channels (CSV / .xyz)." {...methodBtn("rad")} />
            <RibbonButton icon={RZap} label="IP / Resistivity" tone="model" title="IP / resistivity: chargeability (disseminated sulphide) and resistivity (silicification, clay, water) under a line; a 2D DC / IP inversion." {...geoBtn("dcip")} />
            <RibbonButton icon={Radio} label="EM" tone="data" title="EM: electrical conductors (massive sulphide, graphite, clay, water). Time-domain (TEM) line data and ground loop-loop FDEM." active={geoPane === "em" || geoPane === "fdem" || geoPane === "tem" || geoPane === "bhem"} onClick={() => setGeoPane("em")} />
            <RibbonButton icon={RWaves} label="MT / AMT" tone="data" title="MT / AMT: resistivity to depth from natural fields, hundreds of metres to kilometres (EDI soundings)." {...geoBtn("mt")} />{/* TASKS.csv #1989 */}
            <RibbonButton icon={RRadar} label="Point survey" tone="data" title="Any other survey measured at points (SP, VLF, a contractor's channel): CSV or Geosoft .xyz, with its method set on its card." {...methodBtn(null)} />
            <RibbonButton advanced icon={RLayers} label="Inversion" tone="model" title="Magnetics / gravity inversion and forward modelling (SimPEG)" {...geoBtn("inversion")} />
          </RibbonGroup>
          {/* #749 — Terrain, map layers, web layers, boundaries and claims moved to the Maps tab */}
          <RibbonGroup label="Models">
            <RibbonButton icon={RBox} label="Block models" tone="data" title="Block models: import, colours and cut-offs. The same panel as in 3D Modelling." {...geoBtn("voxel")} />{/* TASKS.csv #5944 — a shortcut: the group is in 3D Modelling, after Grade */}
          </RibbonGroup>
          <RibbonGroup label="Drillholes">{/* TASKS.csv #1425 */}
            <RibbonButton icon={RActivity} label="Downhole logs" tone="analyse" title="Mag susc, SG, RQD, recovery or a numeric custom field by lithology / alteration code (box plot) and against an assay element (Spearman)" {...geoBtn("logs")} />
          </RibbonGroup>
        </Ribbon>
        {/* Raster import UI itself lives in the Raster tab now — this banner only ever shows up if a
            .tif/.gxf was dropped directly on THIS tab (still supported, see onDrop above), so the
            result is visible without needing the full raster list/controls here too. */}
        {rasterError && (
          <div style={{ marginBottom: 12, padding: "8px 10px", background: rasterError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${rasterError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: rasterError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {rasterError.text}<Detail n={rasterError} />
          </div>
        )}
        {/* TASKS.csv #617 — the point-survey file input lives OUTSIDE the pane: the empty-state "Import CSV…" and
            File > Import CSV (Ctrl+I) click it too, and did nothing whenever another pane (Terrain, Inversion…) was open */}
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.dat,.txt" /* #2017 — a contractor's space-aligned .dat table reads too */
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files[0]; pickNow.current = {}; importFile(f); e.target.value = ""; }}
        />
        {geoPane === "points" && (<Suspense fallback={null}><SurveyPane g={{ methodHint, setMethodHint, paneRasters, paneSurveys, otherSurveys, inMethodPane, surveyList, measuredList, rows, project, terrain, rasters, addRaster, updateRaster, removeRaster, replaceLayer, goToModule, defaultElevation, drapeAt, beginJob, failNote,
          geophysSurveys, updateGeophysSurvey, setGeophysSurveys, setLayers, setLegendSurvey, apparentMethods: APPARENT_METHODS, geophysSourceEpsg, setGeophysSourceEpsg, addOpen, setAddOpen, error, setError, xyzError, setXyzError, // the surveys (TASKS.csv #5947: src/modules/geophysics/)
          fileInput, xyzInput, importXYZFiles, xyzPending, setXyzPending, xyzRanges, confirmImportXYZ, surveysOf, pickerDegreesState, addBatchBases, batchBaseInput, gridGpsInput, placeLocalGrid, // the import picker
          manySurveys, legendKey, legendRows, legendRange, legendMeta, legendDrawn, drawnRange, ownLegend, min, max, geophysPtsMin, geophysPtsMax, geophysPtsStops, geophysPtsColorMode, ptsLegendUpdate, VoxelLegendEditor, // Colours
          idwKey, setIdwSurvey, idwMethod, setIdwMethod, idwRows, idwShape, idwSliceProp, idwZ, setIdwZ, idwZAuto, idwZLo, idwZHi, idwSlice, idwCellText, setIdwCellText, idwAutoCell, idwCellSize, idwSuggest, idwPower, setIdwPower, idwTension, setIdwTension, idwBlank, setIdwBlank, idwAutoBlank, idwStretch, setIdwStretch, idwBusy, setIdwBusy, idwCancel, levelSet, setLevelSet, levelStepAuto, // Grid
          setSpatialOpen, holeOpen, setHoleOpen, holeShape, holeOpts, setHoleOpts, holeSuggest, holeBusy, sampleSurveyAlongHoles }} /></Suspense>)}
        {geoPane === "inversion" && (<>
        <TaskPaneHeader {...titleAndSub(tr("Mag / gravity inversion (SimPEG)"))} helpId="mag-grav-inversion" /* #5516 — its "?" was lost with the split title */ icon={RMagnet} tone="model" />
        <InversionPanel numInput={numInput} inPane resultSlot={resultSlot} />

        </>)}
        {geoPane === "dcip" && (<>
        <TaskPaneHeader {...titleAndSub(tr("DC resistivity / IP line (2D, SimPEG)"))} helpId="dcip" icon={RZap} tone="model" />
        <DcipPanel numInput={numInput} resultSlot={resultSlot} />
        </>)}
        {geoPane === "terrain" && (<>
        <TaskPaneHeader title="Terrain (SRTM / DEM)" icon={RMountain} tone="data" />
        <TerrainPane /* TASKS.csv #5948 — in a file of its own */ {...{
          project, collars, boundaries, rasters, terrain, updateTerrain, removeTerrain, addBoundary, removeBoundary, addRaster, updateRaster, goToModule, defaultElevation, terrainError, setTerrainError, terrainBusy, srtmProgress,
          terrainInput, importTerrain, pointsTerrainInput, importPointsTerrain, lidarInput, openLidar, lidarPending, setLidarPending, lidarBusy, confirmPly, confirmLidar, openSrtmPicker, srtmPickerOpen, setSrtmPickerOpen, srtmSeedLonLat, srtmSeedBbox, srtmAreaOptions, runSrtmFetch, clipTerrain, setClipTerrain, ramGB, detailNames: TERRAIN_DETAIL_NAMES,
          projectZPoints, zCount, zBoth, zSource, setZSource, terrainFromProject, openProjArea, projAreaPicker, setProjAreaPicker, projArea, setProjArea, reachText, setReachText, collarsOutNote, ugCollars, ugMode, setUgMode, benches, benchMode, setBenchMode,
          exportTerrainGeoTIFF, gemOriginal, stepSmoothNote, hillshadeOpen, setHillshadeOpen, derivKind, setDerivKind, hillshadeAzimuth, setHillshadeAzimuth, hillshadeAltitude, setHillshadeAltitude,
          contourOpen, setContourOpen, contourMsg, setContourMsg, contourInterval, setContourInterval, contourTyped, setContourTyped, contourClamped, setContourClamped, contourColor, setContourColor,
          demSourceEpsg, setDemSourceEpsg, demCrop, setDemCrop, demCropBuffer, setDemCropBuffer, terrainSource, setTerrainSource, outsideCanada, gemSmooth, setGemSmooth, terrainDetail, setTerrainDetail }} />

        </>)}
        {geoPane === "boundaries" && (<>
        <TaskPaneHeader title="Boundaries" icon={RShapes} tone="data" />
        <BoundariesPane /* TASKS.csv #5948 — the three panes in a file of their own */ {...{ project, terrain, boundarySource, setBoundarySource, updateBoundary, removeBoundary, importBoundaries }} list={nonClaimBoundaries} input={boundaryInput} notice={boundaryError} />
        </>)}
        {geoPane === "web" && (<>
        {/* TASKS.csv #543 — this dialog sat inside the Terrain pane, so "Add web layer" in this pane never showed it */}
        {webLayerModalOpen && (
          <AddWebLayerModal
            onClose={() => setWebLayerModalOpen(false)}
            addRaster={addRaster}
            addBoundary={addBoundary}
            addMapLayer={addMapLayer}
            projectEpsg={project?.epsg}
            defaultBboxLonLat={webLayerDefaultBbox}
            areaOptions={webAreaOptions} /* #3954 */
          />
        )}
        <TaskPaneHeader title="Web layers (WMS / WFS)" icon={RGlobe} tone="data" />
        <WebLayersPane onMacrostrat={openMacrostrat /* #3287 — shared with the Maps ribbon's button */} no={webLayersNo} onAdd={async () => {
          // #615 — a web map is fetched for wherever the project CRS puts the data: choose it first when it never was
          if (project?.crsSet === false) { if (await webCrsFirst()) setWebLayerModalOpen(true); return; }
          setWebLayerDefaultBbox(await defaultSrtmBboxLonLat()); setWebAreaOptions(await buildFetchAreas()); setWebLayerModalOpen(true); // #3954
        }} />
        {macrostratOpen && <React.Suspense fallback={null}><MacrostratModal onClose={() => setMacrostratOpen(false)} addRaster={addRaster} addMapLayer={addMapLayer} /* #2012 */ projectEpsg={project?.epsg} bboxLonLat={webLayerDefaultBbox} areaOptions={webAreaOptions} /* #3954 */ /></React.Suspense>}

        </>)}
        {geoPane === "claims" && (<>
        <TaskPaneHeader title="Mineral claims / tenure" icon={RFlag} tone="data" />
        <ClaimsPane {...{ project, terrain, boundarySource, setBoundarySource, updateBoundary, removeBoundary, importClaims, claimStatusColor }} list={claims} input={claimInput} notice={claimMsg} />
        </>)}
        {geoPane === "em" && (<Suspense fallback={null}><EmList open={(kind) => { if (kind === "points") setMethodHint("tem"); setGeoPane(kind); }} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #3400, #5947 */}
        {geoPane === "mt" && (<Suspense fallback={null}><MtSoundingsPane layers={layers} setLayers={setLayers} geophysSurveys={geophysSurveys} updateGeophysSurvey={updateGeophysSurvey} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} pendingFiles={mtDrop} onPendingDone={() => setMtDrop(null)} resultSlot={resultSlot} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1989 */}
        {geoPane === "tem" && (<Suspense fallback={null}><TemPane setLayers={setLayers} updateGeophysSurvey={updateGeophysSurvey} addRaster={addRaster} addBoundary={addBoundary} rasters={rasters} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} resultSlot={resultSlot} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1986 step 1 */}
        {geoPane === "bhem" && (<Suspense fallback={null}><BoreholeEmPane collars={collars} customLayers={customLayers} setCustomLayers={setCustomLayers} pendingFiles={bhemDrop} onPendingDone={() => setBhemDrop(null)} resultSlot={resultSlot} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #4064 */}
        {geoPane === "fdem" && (<Suspense fallback={null}><FdemPane layers={layers} setLayers={setLayers} geophysSurveys={geophysSurveys} updateGeophysSurvey={updateGeophysSurvey} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} pendingFiles={fdemDrop} onPendingDone={() => setFdemDrop(null)} resultSlot={resultSlot} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1986 */}
        {geoPane === "logs" && (<Suspense fallback={null}><DownholeLogsPane layers={layers} customLayers={customLayers} assays={assays} assayElements={assayElements} onClose={() => setGeoPane(null)} onEstimate={() => goToModule("modelling")} /></Suspense>)}{/* TASKS.csv #1425 */}
        {geoPane === "voxel" && (<Suspense fallback={null}><BlockModelsPane onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #5944 — 3D Modelling's own panel, opened here too */}
      </div>

      <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      {!embedded && (<div
        className={strip ? "ge-main ge-main--strip" : "ge-main"}
        style={{ ...(strip && { insetInlineStart: sidebarWidth + 6 }), display: show3d && !strip ? "none" : "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 14, color: "var(--color-text-muted)", border: dragOver ? "2px dashed var(--color-info)" : "2px dashed transparent", borderRadius: 8 }}
      >
        {/* TASKS.csv #309 — this used to be a 40px faint icon over a TWELVE-LINE centre-aligned
            paragraph of format reference (GeoTIFF/GXF/.ply/.dxf/.xyz/UBC), which the design review
            called "close to unreadable as a block, and reference material rather than an invitation
            to do anything". The reference text is NOT deleted — it is good and specific — it moves
            behind the InfoButton progressive-disclosure component this module already uses eight
            times elsewhere, so it is one click away instead of being the whole screen. What's left
            is the shared EmptyState card the other three data tabs now use. */}
        <div className="ge-geo-results" ref={setResultSlot} data-scene={scene ? "" : undefined} />{/* #1199 */}
        <div className="ge-geo-empty">
        <EmptyState
          icon={<Radio size={18} />}
          headline={(() => {
            // Built as a list-and-join rather than chained ternaries (the pre-#77-fix version of this
            // string) — that approach stopped scaling once boundaries joined rasters/terrain as a
            // third thing that may or may not be loaded.
            const parts = [];
            if (rows.length) parts.push(tr("{rows} geophysics point(s)", { rows: rows.length }));
            if (rasters.length) parts.push(tr("{rasters} raster drape(s)", { rasters: rasters.length }));
            if (terrain) parts.push(tr("a terrain surface"));
            if (boundaries.length) parts.push(tr("{boundaries} boundary(ies)", { boundaries: boundaries.length }));
            if (voxelModels.length) parts.push(tr("{n} block model(s)", { n: voxelModels.length })); // TASKS.csv #1176
            if (dcipLines.length) parts.push(tr("{n} DC/IP line(s)", { n: dcipLines.length }));
            // TASKS.csv #1425 — a drill-only project has downhole geophysics: say so, and where it is used
            const { ms, sg } = logReadingCounts({ layers, customLayers }); // #2950 — and the custom log layers named for the property
            if (!parts.length) return ms || sg ? tr("No surface geophysics yet; {ms} mag-susc and {sg} SG readings in the drillholes — see Downhole logs, or 3D Modelling > Estimation / Grade shell to grid them", { ms: ms.toLocaleString(), sg: sg.toLocaleString() }) : tr("No geophysics data yet");
            const joined = parts.length > 1 ? tr("{list} and {last}", { list: parts.slice(0, -1).join(", "), last: parts[parts.length - 1] }) : parts[0];
            return tr("{items} loaded", { items: joined });
          })()}
          // TASKS.csv #1434 (review #1352) — on DC / IP this card's 'Import CSV…' opened the point-survey importer; a line comes in through
          // the sidebar's own button, so the card says that instead
          actionLabel={geoPane === "dcip" ? null : geoPane === "points" ? tr("Import CSV…") : tr("Import a point survey (CSV)…")}
          onAction={geoPane === "dcip" ? null : () => fileInput.current?.click()}
          actionTitle={tr("Pick a point-cloud CSV — x/y/z plus a value column")}
          secondary={<InfoButton title={tr("Every supported format")} width={430} text={tr(FORMAT_REFERENCE)} />}
          footnote={tr("It all shows in the 3D view with your drill holes.")}
        >
          {geoPane === "dcip" && <div style={{ marginBottom: 12 }}>{tr("A DC / IP line comes in through \"Import line (CSV / .dat)…\" in the sidebar: a CSV, or a contractor TDIP .dat / .ipg file.")}</div>}
          {/* TASKS.csv #3939 — pictures first: a survey file becomes coloured stations; the formats behind More */}
          <DropDiagram picture="points" data-empty-diagram="points" drop={tr("Drop your survey file here")} caption={tr("The columns of a point survey")} cells={["x", "y", "z", tr("Value")]}
            label={tr("A survey file dropped here becomes stations coloured by their value: x, y, z and a value column.")} tooltip={tr("Drag your survey file here to start.")} />
          <div style={{ marginBottom: 8 }}>{tx("Grids, terrain and boundaries come in here too; the {i} button lists every format.", { i: <b>i</b> })}</div>
          <MoreFold>{tx("Surveys: magnetics, IP, gravity, radiometrics. Files: CSV, GeoTIFF, Geosoft {gxf}, {ply} / {dxf} or {xyz}, dropped here or through the buttons on the left.", { gxf: <code>.gxf</code>, ply: <code>.ply</code>, dxf: <code>.dxf</code>, xyz: <code>.xyz</code> })}</MoreFold>
        </EmptyState>
        </div>
      </div>)}

      {spatialOpen && <SpatialAnalysis points={measuredRows} surveys={measuredList.map((s) => ({ ...s, units: geophysSurveys[s.key]?.units || "", method: geophysSurveys[s.key]?.method || null }))} /* #1588 — one survey at a time */ onClose={() => setSpatialOpen(false)} />}
    </div>
  );
}

// TASKS.csv #3095 — a lon / lat box as a box in the project CRS (the corners' extent), or null with no area / no CRS
function projAreaBox(area, epsg) {
  if (!area || !epsg) return null;
  const T = pointTransform(4326, epsg);
  const cs = T ? [[area[0], area[1]], [area[2], area[1]], [area[2], area[3]], [area[0], area[3]]].map(([lo, la]) => T(lo, la)) : [];
  if (cs.length < 4 || cs.some((c) => !c || !Number.isFinite(c[0]) || !Number.isFinite(c[1]))) return null;
  const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
  return [xs.reduce((m, v) => (v < m ? v : m)), ys.reduce((m, v) => (v < m ? v : m)), xs.reduce((m, v) => (v > m ? v : m)), ys.reduce((m, v) => (v > m ? v : m))]; // four corners: no spread (#371)
}
const numInput = { flex: 1, minWidth: 0 /* #1433 */, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, color: "var(--color-text)", fontSize: "var(--font-size-sm)", padding: "3px 6px" };

// TASKS.csv #3950 — what the step smoothing changed, said with the terrain (the source data was changed)
function stepSmoothNote(sm) {
  return " " + tr("Steps smoothed: {n} nodes changed, up to {max} m (median {med} m).", { n: sm.changed.toLocaleString(), max: sm.maxM, med: sm.medianM });
}
