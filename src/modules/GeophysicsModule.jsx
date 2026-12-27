import { retryLazy } from "../lib/lazyRetry.js";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react"; // Suspense: TASKS.csv #1425
import SurveyCard from "../components/SurveyCard.jsx"; // TASKS.csv #5706
import { useLatestCallback } from "../lib/useLatestCallback.js"; // TASKS.csv #3931
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3286 (3)
import { ensureProjectCrs, ensureExportCrs } from "../lib/projectCrsRequest.js"; // TASKS.csv #615; export: #1021
import { exportCrs, terrainToWorld, tiedExportNote } from "../lib/tiedExport.js"; // TASKS.csv #2322 — a tied local grid's exports through its tie
import { useModuleAction, requestModuleAction } from "../lib/menuRequests.js";
import { useMachineMemoryGB, fetchFits, fetchBudgetMB, centreBox } from "../lib/fetchMemory.js"; // TASKS.csv #3251 // TASKS.csv #565; requestModuleAction: #1152
import { askAdoptCrs, projectEpsgChooser, medianLonLat, placeIn /* #5334 */, unsetProjectCrs } from "../lib/adoptCrs.js"; // TASKS.csv #607; medianLonLat: #2833; unsetProjectCrs: #4160
import { gemHeaderEpsg, KEEP_CHOICES, suggestKeepEvery, everyNth, batchSurveyName, pairGpsFile, batchSourceOf /* #4931 */ } from "../lib/xyzBatch.js"; // TASKS.csv #1329
const THIN_FROM_ROWS = 100000; // TASKS.csv #3208 — a file read whole over this many readings offers thinning
import BlockModelMappingModal from "../components/BlockModelMappingModal.jsx"; // TASKS.csv #410
import { blockAt } from "../lib/repeatedBlocks.js"; // TASKS.csv #5549
import { guessBlockModelMapping, numericColumns, importBlockModelAttrs, isStamped } from "../lib/blockModelCsv.js"; // importBlockModelAttrs: #1671 (in a worker)
import { parseTableFile, toExportCsv, skipPreamble } from "../lib/tabular.js"; // TASKS.csv #444; toExportCsv: #1094; skipPreamble: #1666
import { guessGeophysColumns, guessXyColumns, rowsToGeophysPoints, isGpsAltitudeName } from "../lib/geophysColumns.js"; // TASKS.csv #484; guessXyColumns: #4233; isGpsAltitudeName: #4239
import SourceCrsField from "../components/SourceCrsField.jsx"; // TASKS.csv #488
import Papa from "papaparse";
import { zeroMeansMissing } from "../lib/missingElevation.js"; // TASKS.csv #1436
import { suspectElevationIds, elevationTrust } from "../lib/collarElevationTrust.js"; // TASKS.csv #2987 (the shared rule, #3004)
import { logReadingCounts } from "../lib/inversionLogSources.js"; // TASKS.csv #2950
import { mainClusters } from "../lib/dataClusters.js"; // TASKS.csv #1461
import { fetchAreaBox, modelGapKm } from "../lib/dataExtent.js"; // #1461; modelGapKm: #1427
import { Pencil /* #3319 */, Radio, Upload, Trash2, ArrowRight, Eye, EyeOff, Loader2, Mountain, Triangle, Box, MapPin, Waypoints, Plus, Palette, Download, Flag, Globe, ArrowDownToLine, PackageOpen, Scale, Crosshair } from "../components/icons.js"; // Crosshair: #2657
import { requestPlanZoom, polylinesBox } from "../lib/planZoom.js"; // TASKS.csv #2657 // Scale: #1052
import { lazyModal } from "../lib/lazyModal.jsx";
import { withSetColumns } from "../lib/estimateSet.js"; // TASKS.csv #3014 part c — a set member exported with its siblings' columns
import { sampleModelOnHoles } from "../lib/voxelSample.js"; // TASKS.csv #323
import { logStops, SEQUENTIAL_ANCHORS, b64ToF32 } from "../lib/inversion.js"; // TASKS.csv #481; b64ToF32: #2846
import { NO_VALUE, withPositionsValue } from "../lib/positionsOnly.js"; // TASKS.csv #3447
import { SURVEY_METHODS, robustRange, SURVEY_METHOD_GROUPS, surveyKey } from "../lib/geophysSurveys.js";
import { unitsForMethod, guessSurveyMethodFrom, diurnalApplies /* #1586 */, doorMismatch /* #4248 */, Z_MEANINGS, surveyStats, aglToElevation, surveyNameClashes, uniqueSurveyKey, renameSurvey, soleValueColumn /* #3319 */, eqsApplies /* #3321 */, methodWithHint /* #3400 */, replaceSurveyPoints, surveyExportRows } from "../lib/geophysSurveyTools.js"; // TASKS.csv #3590 // surveyExportRows: #1094 // TASKS.csv #451; replaceSurveyPoints #600
import { radiometricChannels, otherMeasurementColumns, isMultiRadiometric, channelKey, withValueChannel, tickedChannels, ratioJobs, ratioOf, valueColOrChannel } from "../lib/radiometricChannels.js"; // TASKS.csv #2395
import { terrainElevationAt } from "../lib/inversion.js";
import { downholeLikeness } from "../lib/downholeLikeness.js"; // TASKS.csv #1709
import AddWebLayerModal from "../components/AddWebLayerModal.jsx";
const MacrostratModal = retryLazy(() => import("../components/MacrostratModal.jsx")); // TASKS.csv #2005
import { useStore } from "../lib/store.jsx";
import { useKeptState, useKeptPane, keptRef, scopeOf, shownScope } from "../lib/keptState.js"; // TASKS.csv #1174; #4253 (3): the pane and the method button
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — a long job delivers only into the project it started in
import { classifyBreaks, PALETTES, paletteShortName /* #1859 */, paletteColorsHex , colorForVoxelValue, readableValues /* #1422 */, rangeText /* #2402 */, classCountNote /* #1430 */ } from "../lib/layers.js";
import StopValueInput from "../components/StopValueInput.jsx"; // TASKS.csv #1422
import { parseDEMFiles, buildRasterImport, terrainToGeoTIFFArrayBuffer, parseWorldFile } from "../lib/raster.js"; // parseWorldFile: #2901
import { rasterFileSet } from "../lib/rasterSideFiles.js"; // TASKS.csv #2901 — a world file / .prj / Geosoft .xml dropped with its raster
import { sideFileCrs } from "../lib/geosoftXml.js"; // TASKS.csv #2901; sideFileCrs: #4277 (a Geosoft .gi too)
import { boundaryAreaHectares } from "../lib/geoprocessing.js";
import { closedPartsOf } from "../lib/areaBoundary.js"; // TASKS.csv #3827
import { groundArea } from "../lib/groundArea.js"; // TASKS.csv #3468 — areas on the ground, not on the grid
import { saveFile, safeFileName, isCancelledError } from "../lib/desktop.js"; // isCancelledError: #3976 // safeFileName: #1114; runPfieldsJob: #2846 (the spline)
import { runPfieldsJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import NarrowRangeNote from "../components/NarrowRangeNote.jsx"; // TASKS.csv #5344
import { blockModelCsvText, blockModelParamLines, isGeomlSpread } from "../lib/blockModelExport.js"; // TASKS.csv #411; #1041
import { stampLines, withStamp, stampBeside, stampPlacement, stampEpsg } from "../lib/provenance.js"; // TASKS.csv #404/#411
import { version as APP_VERSION } from "../../package.json"; // TASKS.csv #529
import InfoButton from "../components/InfoButton.jsx";
import { fetchSRTMTerrain, collarGroundMisfit, findBetterUtmZone, planTerrainFetch, MISFIT_ZONE_M } from "../lib/srtmFetch.js"; // planTerrainFetch: #3251; MISFIT_ZONE_M: #3918 (shared with the start dialog)
import { fetchCopernicusTerrain } from "../lib/copernicusDem.js"; // TASKS.csv #814
import { terrainColour } from "../lib/terrainColour.js"; // TASKS.csv #3947
import { savedTerrainSource, TERRAIN_SOURCE_KEY, DEFAULT_TERRAIN_SOURCE } from "../lib/terrainSource.js"; // TASKS.csv #3882 — Copernicus GLO-30 is the default online source
import { toLonLat, reprojectXY, crsName, pointTransform, getProj4Def, isMetricProjectedEpsg } from "../lib/reproject.js";
import { geosoftHeaderEpsg } from "../lib/stationDegrees.js"; // TASKS.csv #2832
import { degreesState } from "../lib/degreeCoords.js"; // TASKS.csv #5611
import DegreesLine, { degreesAsked } from "../components/DegreesLine.jsx";
import { omfToProjectObjectsAsync } from "../lib/omfImport.js"; // TASKS.csv #637; #1280
import { isDcip2dMeshText } from "../lib/ubc2d.js"; // TASKS.csv #1348
import { parseUBCMesh, isUBCMeshText, parseUBCModelStream, maskAirCells, ubcMeshToCells, cellValueRange, MAX_CELLS, planCoarsenFactors, coarsenUBCModel, coarsenRecord, wantsLogMean, MEAN_RULE } from "../lib/voxel.js"; // coarsenRecord: #1095
import { parsePLYBoundary, parseXYZ, guessXyzChannels, onlyValueLeft /* #3208 */ } from "../lib/geosoft.js";
import { gridPairs, stationPlacer, nearestStationZ, looksLikeLocalGrid } from "../lib/gridFromStations.js"; // TASKS.csv #1326
import { parseStationFile } from "../lib/dcipStations.js";
import { gemHeaderInfo, parseBaseStation, batchDiurnalPlan, roverDate /* #4938: the day, in place of fileNameDate */ } from "../lib/diurnal.js"; // TASKS.csv #1585
import { correctBatchRows } from "../lib/batchDiurnal.js"; // TASKS.csv #4930
import DiurnalCorrectionBox from "../components/DiurnalCorrectionBox.jsx";
import { parseDXF, dxfToBoundaries, dxfSkippedText } from "../lib/dxf.js";
import { readDXF } from "../lib/dxfEncode.js"; // TASKS.csv #5369
import { dxfUnitNote } from "../lib/dxfUnits.js"; // TASKS.csv #5685
import { readKmlFile, kmlToProjectPolylines } from "../lib/kml.js"; // TASKS.csv #424
import { damagedSaid } from "../lib/damagedParts.js"; // TASKS.csv #5418, #5425
import { parseShapefileZip, parseShapefileParts } from "../lib/shapefile.js";
import { groupShapefileParts } from "../lib/viewer/importHelpers.js"; // TASKS.csv #2121 — a loose .shp with its .prj / .dbf / .cpg
import { parseGeoPackage } from "../lib/gpkg.js";
import { idwGridToRasterInput, gridValuesToRasterInput, snappedGridExtent, uniqueName } from "../lib/idw.js"; // uniqueName: #2562; gridValuesToRasterInput, snappedGridExtent: #2846, #2872
import { surveySplineRequest, splineFinish, gridMethodTag } from "../lib/surveyGrid.js"; // TASKS.csv #2846
import { useMcpGrid } from "../components/useMcpGrid.js"; // TASKS.csv #4093 (batch 5) — grid_survey
import { gridSurveyAsync } from "../lib/surveyGridClient.js"; // #2846 — minimum curvature in a worker
import { lineLevelNote } from "../lib/geophysLineLevels.js"; // TASKS.csv #5606
import { idwGridAsync } from "../lib/idwGridClient.js"; // TASKS.csv #3444 — IDW in a worker, with progress and Cancel
import { MINCURV_MAX_CELLS, SPLINE_MAX_CELLS } from "../lib/sampleGrid.js"; // #2846
import { hillshadeToRasterInput, terrainDerivativeToRasterInput, autoZFactor, earlierDerivatives } from "../lib/hillshade.js"; // derivatives: TASKS.csv #797; autoZFactor: #2460; earlierDerivatives: #1764
import { contourTerrain } from "../lib/contours.js";
import SpatialAnalysis from "../components/SpatialAnalysis.jsx";
import BasemapView from "../components/BasemapView.jsx";
import SidebarResizeHandle from "../components/SidebarResizeHandle.jsx";
import { useSidebarWidth } from "../lib/useSidebarWidth.js";
import EmptyState from "../components/EmptyState.jsx"; // TASKS.csv #309
import DropDiagram from "../components/DropDiagram.jsx"; // TASKS.csv #3939
import MoreFold from "../components/MoreFold.jsx"; // TASKS.csv #3939
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import { readFailure, withFailures } from "../lib/importErrors.js"; // TASKS.csv #5285 / #5214 — one shared path for a file that could not be read
import AdvancedFold, { changedOf } from "../components/AdvancedFold.jsx"; // TASKS.csv #5214
// a notice-shaped error's details behind More (describeError / readFailure)
// #5289 — a tool's failure in the standard shape (lib/failedNotice.js): one sentence per kind, the raw message behind More
const FAILED = { raster: () => tr("Couldn't import the raster."), terrain: () => tr("Couldn't import the terrain."), build: () => tr("Couldn't build the terrain."), fetch: () => tr("Couldn't fetch the terrain."), export: () => tr("Couldn't export the terrain."), omf: () => tr("Couldn't import the OMF."), sgrid: () => tr("Couldn't read the GOCAD SGrid."), model: () => tr("Couldn't import the model."), idw: () => tr("Gridding failed.") };
const failNote = (kind, err) => ({ info: false, ...failedNotice(FAILED[kind](), err) });
// the failed files of a drop (a list of { file, error }) as a notice: the names in a sentence, each raw message behind More; none: the message as it is
const Detail = ({ n }) => (n?.more ? <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold> : null);
import StepPane from "../components/StepPane.jsx"; // TASKS.csv #4070 part 2 — the survey, EM and terrain panes as steps
import { tx } from "../lib/i18nRich.js"; // TASKS.csv #3939
import InversionPanel from "../components/InversionPanel.jsx"; // TASKS.csv #321 — SimPEG
import DcipPanel from "../components/DcipPanel.jsx"; // TASKS.csv #322 — 2D DC resistivity / IP
import { titleAndSub } from "../components/CardPane.jsx"; // TASKS.csv #5779
import { Ribbon, RibbonGroup, RibbonButton, TaskPaneHeader } from "../components/Ribbon.jsx"; // TASKS.csv #458
import { Activity as RActivity } from "../components/icons.js"; // TASKS.csv #1425
import { Gauge as RRadiation, ArrowDownToLine as RWeight } from "../components/icons.js"; // TASKS.csv #3400 — icons already in the app: a new lucide icon would add to the startup vendor chunk
import { openHelp } from "../lib/help.js";
const DownholeLogsPane = retryLazy(() => import("../components/DownholeLogsPane.jsx")); // TASKS.csv #1425
const MtSoundingsPane = retryLazy(() => import("../components/MtSoundingsPane.jsx")); // TASKS.csv #1989
const FdemPane = retryLazy(() => import("../components/FdemPane.jsx")); // TASKS.csv #1986
const TemPane = retryLazy(() => import("../components/TemPane.jsx")); // TASKS.csv #1986 step 1 — TEM line data
const BoreholeEmPane = retryLazy(() => import("../components/BoreholeEmPane.jsx")); // TASKS.csv #4064 — downhole EM
const EqsGridBox = retryLazy(() => import("../components/EqsGridBox.jsx")); // TASKS.csv #1985
const GravityReductionBox = retryLazy(() => import("../components/GravityReductionBox.jsx")); // TASKS.csv #1985
const LineProfileBox = retryLazy(() => import("../components/LineProfileBox.jsx")); // TASKS.csv #4252 — a flight line as value against distance
import { Layers as RLayers /* #1986 */, Waves as RWaves /* #1989 */, Zap as RZap, Radar as RRadar, Magnet as RMagnet, Mountain as RMountain, Shapes as RShapes, Globe as RGlobe, Flag as RFlag, Settings2 as RSettings2, Package as RPackage, Box as RBox } from "../components/icons.js";
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { arrMin, arrMax, median } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread); median: #2239
import { unreadableFormatAdvice, textTableRefusal } from "../lib/unreadableFormats.js"; // TASKS.csv #603; textTableRefusal: #2847
import { headerlessTable } from "../lib/headerlessTable.js"; // TASKS.csv #3805
import { onHolesRoutes } from "../lib/downholeLogs.js"; // TASKS.csv #3813
import { tableRefusal } from "../lib/tableRefusal.js"; // TASKS.csv #3320 — a table the picker cannot use (one column, a DC / IP reading file)
import { t as tr } from "../lib/i18n.js";
import { greyAfter, groundCounted, groundLeftOut } from "../lib/unmeasuredText.js"; // TASKS.csv #5863
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import { decadesBetween, isLogSpaced, logViridisStops } from "../lib/pointSurveyScale.js"; // TASKS.csv #1787
import { surveyMetaFor } from "../lib/surveyLegendDefault.js"; // TASKS.csv #3323
import { sampleSurveyOnHoles } from "../lib/surveyOnHoles.js"; // TASKS.csv #3324
import { pointDefaultsFor, surveyChecksKey } from "../lib/surveyChecksClient.js"; // TASKS.csv #3883 (#3803) — the Point survey defaults in the worker
import { defaultModelLegend } from "../lib/modelDefaultStops.js"; // TASKS.csv #2400
import { guessVoxelProperty, isLogProperty, propertyRamp, parseGradeLabel } from "../lib/voxelProperty.js"; // TASKS.csv #1786; propertyRamp: #1788; parseGradeLabel: #2667
import { isRes3dinvText, parseRes3dinvModel, res3dinvTensor, res3dinvIpProperty } from "../lib/res3dinv.js"; // TASKS.csv #4078 — a Res3DInv .inv as block models
import { UBC_MESH_NAME, isGeosoftControlText } from "../lib/ubcFiles.js"; // TASKS.csv #4078 — a .mesh is a mesh; a Geosoft .con is not a model
import { blankForCell, levelSlices, inLevel } from "../lib/surveyGridDefaults.js"; // TASKS.csv #3322; levelSlices: #3420
import { defaultDrapeElevation, rasterDrapeElevation, planElevation, rasterPlacedNote } from "../lib/drapeElevation.js"; // rasterPlacedNote: #4278 // planElevation: #2294; // TASKS.csv #1856; rasterDrapeElevation: #1505
import { collarTerrainOffset, collarClusterAbove, collarClusterNote } from "../lib/terrainCheck.js"; // TASKS.csv #1620; cluster: #3882 follow-up
import { voxelStretch, sortedShownValues } from "../lib/voxelStretch.js"; // TASKS.csv #1812 / #1781
import { VoxelRangeRow } from "./viewer/ViewerPartsLate.jsx"; // TASKS.csv #1780
import { terrainFromBlockModel } from "../lib/terrainFromModel.js"; // TASKS.csv #1806
import { countedRange /* #5882 */, countedTag, writtenModel } from "../lib/viewer/geomath.js"; // TASKS.csv #5863
import UnmeasuredChoice from "../components/UnmeasuredChoice.jsx"; // TASKS.csv #5863
import { confirmReplaceTerrain, replacedTerrainNote } from "../lib/terrainReplace.js"; // TASKS.csv #2554
import { guessQualityColumn, filterSignalQuality, despikeAlongLines } from "../lib/surveyClean.js"; // TASKS.csv #1583 // TASKS.csv #786
import { mineGridOf, mineSourceOf, isMineSource, mineRowsToProject } from "../lib/mineGrid.js"; // TASKS.csv #2586; the mine-grid Source CRS: #2684
import { gridPlacer, rowsOntoGrid, gridPointsInDegrees } from "../lib/gridImport.js"; // TASKS.csv #5304
import { tieOf, fileToLocal, localToWorld } from "../lib/localGridTie.js"; // TASKS.csv #2587 — a tied local grid's way in; localToWorld: #2648
import { tieTerrainToLocal } from "../lib/terrainTie.js"; // TASKS.csv #2648
import { fetchAreaChoices, optionForBox, clipTerrainToOutline, fetchTargetEpsg, fetchAreasFor } from "../lib/fetchAreas.js"; // TASKS.csv #3954 — the areas every online fetch offers; fetchTargetEpsg, fetchAreasFor: #4166
import { collarCentreLonLat } from "../lib/projectCrs.js"; // TASKS.csv #2465
import { niceContourInterval, terrainRange, MIN_CONTOUR_INTERVAL } from "../lib/contourInterval.js"; // TASKS.csv #2462
import { vectorToBoundaryPolylines, boundaryCrsTransform, boundaryTarget /* #5417 */, claimsFromVector, closedFeaturesOnly, isAreaBoundary, fileStem, crsLabel } from "../lib/boundaryImport.js"; // crsLabel: #2467; // fileStem: #1767; // TASKS.csv #1035; claims per feature: #1970; isAreaBoundary: #1466
import { clampCellBudget, MIN_CELL_BUDGET, MAX_BLOCK_MODEL_BUDGET } from "../lib/estimationMeta.js"; // TASKS.csv #1074
import { checkGpkgSize } from "../lib/gpkgSize.js"; // TASKS.csv #1716
import { sniffTable, estimateRows, streamTableRows, streamXyzRows, headText } from "../lib/streamTable.js"; // TASKS.csv #1351
import { parseDfn, parseGdfText, streamGdfRows } from "../lib/asegGdf.js"; // TASKS.csv #1990 — ASEG-GDF2
import { surveyDoors, queuePick, nextPick, waitingNames, readEach } from "../lib/surveyPicks.js"; // TASKS.csv #5665, #5666
import { useSetTaskProgress } from "../lib/store.jsx"; // TASKS.csv #1351
// TASKS.csv #1351 — a point-survey CSV over this size is streamed and thinned on the way in instead of read whole
const STREAM_FROM_BYTES = 150e6;
// TASKS.csv #4154 (review #4143) — a Geosoft .xyz read whole froze the window (a 52.9 MB airborne line file: 6.5 s with the heap 21 -> 305 MB
// before the picker showed; parseXYZ keeps every one of its 37 channels). Over this size it is streamed: its header and a sample choose the
// columns, and Import reads the kept columns in 1 MB slices with the status bar's progress (streamXyzRows).
const XYZ_STREAM_FROM_BYTES = 8e6;
import { usePrompt } from "../components/usePrompt.jsx"; // TASKS.csv #1779
import LidarImportBox from "../components/LidarImportBox.jsx"; // TASKS.csv #1994
import PlyImportBox from "../components/PlyImportBox.jsx"; // TASKS.csv #5298 — a PLY point cloud (a phone scan)
import { plyCentre } from "../lib/ply.js"; // TASKS.csv #5298
import { viewCentre } from "../lib/viewCentreShare.js"; // TASKS.csv #5298 — set while the 3D view has been open
import { lidarResultToProject, CLASS_NAMES } from "../lib/lidar.js"; // TASKS.csv #1994 — small, and the box imports it anyway
import { fillNoData } from "../lib/demFill.js"; // TASKS.csv #1994
import { offersGradeTonnage } from "../lib/gradeTonnage.js"; // TASKS.csv #1592
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2263
import { undergroundCollars } from "../lib/collarGround.js"; // TASKS.csv #3551
import { undergroundCollarsText } from "../lib/collarLevelsText.js"; // TASKS.csv #3551
import { collarBenches, pickBenchGround, surfaceMisfit, BENCH_DZ_M, BENCH_R_M } from "../lib/collarBenches.js"; // TASKS.csv #2589
import { projectTargetEpsg, onLocalGrid } from "../lib/projectTarget.js"; // TASKS.csv #2287 — no reprojection INTO the placeholder CRS
import { pointsAlongOneLine, surveyLabel } from "../lib/rasterMethod.js"; // TASKS.csv #2557; surveyLabel: #2559
import { collarTerrainOffsets, collarTerrainSide } from "../lib/dataQC.js"; // TASKS.csv #3807
import NumberInput from "../components/NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import { stopsAreLogSpaced } from "../lib/legendScale.js"; // TASKS.csv #3813 — the model's own scale for its on-hole layer
import { askConfirm, askChoice } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { askElevationUnit, askMergeHeights, terrainHeightNote } from "../lib/headerUnits.js"; // TASKS.csv #5400
import LineWidthSelect from "../components/LineWidthSelect.jsx"; // TASKS.csv #5230
import FeetGridNote from "../components/FeetGridNote.jsx"; // TASKS.csv #5352
import DrawnWrongNote from "../components/DrawnWrongNote.jsx"; // TASKS.csv #5393
import { fig, acrossLabel, mapUnit, across, acrossFilled } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresOnlyDialog } from "../lib/metresOnlyLazy.js";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "../components/MetresOnly.jsx";
import { newCustomLayerId } from "../lib/customLayerId.js"; // TASKS.csv #5777
const APPARENT_METHODS = new Set(["ip_app", "res_app"]); // TASKS.csv #3808 — a DC / IP survey's apparent values at pseudo-depths
const GradeTonnageModal = lazyModal(() => import("../components/GradeTonnageModal.jsx"), metresOnlyDialog(() => tr("Grade-tonnage"))); // TASKS.csv #1052 — loaded when opened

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

export default function GeophysicsModule({ embedded = false, forcePane = null, onMain3d = null } = {}) {
  const [resultSlot, setResultSlot] = useState(null); // #1199
  // TASKS.csv #1979 — Matt: "can we also have the view in the geophysics module?" The main area shows the 3D View's own viewport
  // (App lays it beside this sidebar: the one scene, no second renderer) unless a pane has put results there (an inversion's
  // or a DC/IP line's section), or the project has nothing to draw yet (the empty-state card then)
  const [hasResults, setHasResults] = useState(false);
  useEffect(() => {
    if (!resultSlot) return undefined;
    const check = () => setHasResults(resultSlot.childElementCount > 0);
    check();
    const mo = new MutationObserver(check);
    mo.observe(resultSlot, { childList: true });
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
  const [eqsFor, setEqsFor] = useState(null); // TASKS.csv #1985 — the survey whose equivalent-source box is open
  const [profFor, setProfFor] = useState(null); // TASKS.csv #4252 — the survey whose line profile is open
  const [gravFor, setGravFor] = useState(null); // TASKS.csv #1985 — the survey whose gravity-reduction box is open
  const {
    layers, replaceLayer, goToModule, collars, rasters, addRaster, updateRaster /* #1764 */, removeRaster, project, surfaceSamples, viewerUiState /* #5298 */, // #845 — the terrain picker over a samples-only project
    terrain, addTerrain, updateTerrain, removeTerrain,
    geophysPtsStops, setGeophysPtsStops, geophysPtsColorMode, setGeophysPtsColorMode,
    geophysPtsMin, setGeophysPtsMin, geophysPtsMax, setGeophysPtsMax,
    voxelModels, addVoxelModel, updateVoxelModel, removeVoxelModel, dcipLines, // dcipLines: #1176
    voxelCellBudget, setVoxelCellBudget,
    survey, desurveyMethod, setCustomLayers, // TASKS.csv #323 — evaluate a model onto the drillholes
    geophysSurveys, updateGeophysSurvey, setLayers, setGeophysSurveys /* #3319 — a survey renamed */, // TASKS.csv #451
    boundaries, addBoundary, updateBoundary, removeBoundary,
    omfObjects, addOmfObject, updateOmfObject, removeOmfObject,
    projectIsEmpty, setEpsg, // TASKS.csv #607
    addMapLayer, // TASKS.csv #544 — WFS polygons/lines with their attributes
    mapLayers, // TASKS.csv #815 — the fetch area of a project without drillholes
    assays, assayElements, customLayers, // TASKS.csv #1425 — the downhole logs pane
    startProjectJob, // TASKS.csv #3953
    startBatch, // #5436
  } = useStore();
  const beginJob = (label, cancel) => (startProjectJob ? startProjectJob({ label, cancel }) : noJob(label)); // TASKS.csv #3953
  // TASKS.csv #323 — a block model's value along each hole, as a downhole layer ("On holes: <model>"). Numeric
  // models show as a bar track in the strip log beside the logs; discrete ones (a GemPy unit block) as units.
  // TASKS.csv #328 — the export package (module loaded on first use: it brings the GeoTIFF writer)
  const exportModelPackage = async (model) => {
    const epsg = await ensureExportCrs(project); if (!epsg) return; // #1021
    const { buildModelExportZip } = await import("../lib/modelExport.js");
    const r = await buildModelExportZip(writtenModel(bmWithSet ? withSetColumns(model, voxelModels) : model), epsg); // #3014 part c — the OMF carries the set's arrays
    if (r.error) { setVoxelError({ text: tr("Could not export \"{name}\": {error}", { name: model.name, error: r.error }) }); return; }
    const res = await saveFile({ quiet: "success", suggestedName: `${r.base}_export.zip`, threeD: true, filters: [{ name: "Zip", extensions: ["zip"] }], content: r.zip /* #1040 bytes */ });
    if (res?.ok) setVoxelError({ info: true, text: tr("Exported \"{name}\": {files} files ({n} depth slices).{v}", { name: model.name, files: r.files.length, n: r.files.filter((f) => f.endsWith(".tif")).length, v: r.warnings.length ? " " + r.warnings.join(" ") : "" }) });
  };
  // TASKS.csv #2248 (review #2174) — 'Evaluate onto the drillholes' showed nothing while it ran (31 s under load on a 36,267-cell
  // estimate and 245 holes; 0.6 s for 36,000 cells and 245 surveyed holes here): a busy line first, the time it took after, and no second
  // run while one is going
  const evaluatingRef = useRef(false);
  const evaluateOnHoles = async (model) => {
    if (evaluatingRef.current) return;
    if (metresBlock()) { setVoxelError({ text: metresBlock() }); return; } // TASKS.csv #5340: the value is looked up where the hole runs
    // TASKS.csv #1791 (review #1646, Kodiak) — with no collars no hole can be placed: 'No drillhole passes through' read as if holes had missed it
    if (!(collars || []).some((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z))) { setVoxelError({ text: tr("No drillholes can be placed: the project has no collar coordinates. Import the collars to evaluate \"{name}\" along the holes.", { name: model.name }) }); return; }
    evaluatingRef.current = true;
    const nHoles = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z)).length;
    setVoxelError({ info: true, text: tr("Evaluating \"{name}\" ({cells} cells) along {holes} hole(s)…", { name: model.name, cells: (model.cells?.length || 0).toLocaleString(), holes: nHoles.toLocaleString() }) });
    await new Promise((r) => setTimeout(r, 30)); // let the line paint before the work holds the window
    const t0 = performance.now();
    let rows, holes;
    try { ({ rows, holes } = sampleModelOnHoles({ model, collars, survey, desurveyMethod })); } finally { evaluatingRef.current = false; }
    // TASKS.csv #5863 — a hole reads measured blocks only, unless the model shows the others in colour; either way the message says so
    let ground = model.unmeasured ? " " + groundCounted(model) : "";
    const beyond = rows.filter((r) => r.unmeasured).length, onHoles = `On holes: ${model.name}${countedTag(model)}`;
    if (beyond && model.unmeasured !== "colour") { rows = rows.filter((r) => !r.unmeasured); holes = new Set(rows.map((r) => r.hole_id)).size; ground += " " + groundLeftOut(beyond); }
    const secs = (performance.now() - t0) / 1000;
    if (!rows.length) { setVoxelError({ text: tr("No drillhole passes through \"{name}\".", { name: model.name }) + ground }); return; }
    const discrete = model.colorMode === "discrete";
    const labelOf = (v) => (model.valueLabels && model.valueLabels[v]) || v;
    const out = rows.map(({ unmeasured: _u, ...r }) => ({ ...r, value: discrete ? labelOf(r.value) : r.value, modelled: true, ...(discrete ? {} : { numeric: true }), modelColor: colorForVoxelValue(model, r.value) }));
    // TASKS.csv #3813 — a second evaluation of the same model replaces its layer (same id: its style and the axis lists keep it) instead of adding a second layer of the same name
    // and, by its name, the layer of a model removed and imported again (a new id)
    const prevLayer = (customLayers || []).find((l) => l.sourceModel === model.id && /^On holes: /.test(String(l.name))) || (customLayers || []).find((l) => l.sourceModel != null && String(l.name) === onHoles);
    // TASKS.csv #3813 (Matt's decision, 2026-11-21) — the layer starts on the model's own scale: log when its colours are log-spaced, else linear (switchable in the layer's Style)
    const scale = discrete ? undefined : stopsAreLogSpaced(model.stops) ? "log" : "linear";
    const id = prevLayer?.id || newCustomLayerId();
    setCustomLayers((p) => (p.some((l) => l.id === id) ? p.map((l) => (l.id === id ? { ...l, rev: (l.rev || 0) + 1 /* #5709 — the 3D view takes the new rows */, name: onHoles, rows: out, sourceModel: model.id, unit: model.property || model.unitLabel || null, defaultRampScale: scale } : l)) : [...p, { id, name: onHoles, rows: out, sourceModel: model.id, unit: model.property || model.unitLabel || null, defaultRampScale: scale }]));
    const said = { name: model.name + countedTag(model), routes: onHolesRoutes(assays, layers), rows: rows.length.toLocaleString(), holes };
    setVoxelError({ info: true, text: (prevLayer ? tr("Updated \"On holes: {name}\" (same layer, style kept): {rows} cell crossing(s) along {holes} hole(s).{routes}", said) : tr("Added \"On holes: {name}\" — the model's value in {rows} cell crossing(s) along {holes} hole(s). Open a hole's strip log to compare it with the logs.{routes}", said)) + ground + " " + tr("({s} s)", { s: secs < 10 ? secs.toFixed(1) : Math.round(secs) }) });
  };
  // User question after the MAX_CELLS coarsening budget was lowered (perf investigation done in this
  // sandbox, which has no real GPU — see voxel.js's MAX_CELLS comment): "do you think we can increase
  // the 100,000 3d budget? Is it gonna make GeoStrix crash?" Rather than hand-picking a new number for
  // everyone based on this sandbox's own software-rendered measurements (which may not reflect Matt's
  // actual hardware at all), this is now an adjustable per-session setting — see the "3D view cell
  // budget" control near the UBC/OMF import buttons below — defaulting to voxel.js's own MAX_CELLS.
  const effectiveMaxCells = clampCellBudget(voxelCellBudget) || MAX_CELLS; // clamped on use too: #1074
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
  // TASKS.csv #979 — the block-model CSV's column names, a per-computer preference like the one above
  const [bmNames, setBmNamesState] = useState(() => { try { return localStorage.getItem("geostrix.blockCsvNames") === "micromine" ? "micromine" : "datamine"; } catch { return "datamine"; } });
  const setBmNames = (v) => { setBmNamesState(v); try { localStorage.setItem("geostrix.blockCsvNames", v); } catch { /* private window */ } };
  // TASKS.csv #1061 — where the provenance notes go: "auto" (beside for Micromine names), "inline" (# lines) or "beside" (.zip)
  const [bmStamp, setBmStampState] = useState(() => { try { return localStorage.getItem("geostrix.blockCsvStamp") || "auto"; } catch { return "auto"; } });
  const setBmStamp = (v) => { setBmStampState(v); try { localStorage.setItem("geostrix.blockCsvStamp", v); } catch { /* private window */ } };
  // TASKS.csv #3014 part c — exports of a set member carry the set's other elements as columns (CSV) / arrays (VTK, OMF); off by default, so a CSV keeps its shape
  const [bmWithSet, setBmWithSetState] = useState(() => { try { return localStorage.getItem("geostrix.blockExportWithSet") === "1"; } catch { return false; } });
  const setBmWithSet = (v) => { setBmWithSetState(v); try { localStorage.setItem("geostrix.blockExportWithSet", v ? "1" : "0"); } catch { /* private window */ } };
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
  const [voxelError, setVoxelError] = useState(null);
  const [bmPending, setBmPending] = useState(null); // TASKS.csv #410 — a parsed block-model CSV awaiting column confirmation
  useProjectDraft(null, () => setBmPending(null)); // TASKS.csv #5436 — a block model waiting for its columns (the dialog names itself once one was changed)
  const [voxelBusy, setVoxelBusy] = useState(false);
  const [voxelProgress, setVoxelProgress] = useState(null);
  const [boundaryError, setBoundaryError] = useState(null);
  const [claimMsg, setClaimMsg] = useState(null); // TASKS.csv #1970 — the Claims pane's own import message (it showed only under Boundaries)
  const [boundarySource, setBoundarySource] = useState(""); // TASKS.csv #2684 — the Boundaries / Claims panes' Source CRS: "" (the file's own), an EPSG code or "mine"
  const [omfError, setOmfError] = useState(null);
  const [omfBusy, setOmfBusy] = useState(false);
  const [omfChoices, setOmfChoices] = useState(null); // TASKS.csv #1970 — { file, choices: [{ volume, shown, attributes }] }
  const [omfPick, setOmfPick] = useState({});
  const omfInput = useRef(null);
  const geoh5Input = useRef(null); // TASKS.csv #1993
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
  // TASKS.csv #1417 (review #1352) — a 3D View block-model row's palette link opened the Point survey pane: it now opens Block
  // models and brings that model's card into view (and outlines it briefly)
  useModuleAction(["edit-block-model"], (_a, p) => {
    setGeoPane("voxel");
    // TASKS.csv #1593 (review #1497, Lawyers) — 'Edit legend / classify / palette' landed on the cards with no legend open: the card opens
    // its legend editor (a card that mounts after this, on the pane switch, reads the request when it mounts)
    if (p?.id != null) { pendingLegend = { id: String(p.id), at: Date.now() }; window.dispatchEvent(new CustomEvent(OPEN_LEGEND_EVENT, { detail: { id: String(p.id) } })); }
    setTimeout(() => {
      const el = p?.id ? [...document.querySelectorAll(`[data-voxel-id="${CSS.escape(String(p.id))}"]`)].find((e) => e.offsetParent) : null; // the visible copy (the Maps tab can embed this module too)
      if (!el) return;
      el.scrollIntoView({ block: "start", behavior: "smooth" });
      el.style.outline = "2px solid var(--color-accent)";
      setTimeout(() => { el.style.outline = ""; }, 1800);
    }, 120);
  });
  const terrainInput = useRef(null);
  const ubcInput = useRef(null);
  const blockModelInput = useRef(null);
  const sgridInput = useRef(null); // TASKS.csv #2726 — a GOCAD SGrid with its side files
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
  // TASKS.csv #3319 — rename a survey on its card: its points and its method / units / legend move to the new name
  const [renamingSurvey, setRenamingSurvey] = useState(null);
  const commitSurveyRename = (from, to) => {
    setRenamingSurvey(null);
    const name = String(to || "").trim();
    if (!name || name === from) return;
    if (surveyList.some((sv) => sv.key === name)) { setXyzError({ info: false, text: tr("A survey named \"{name}\" is already loaded: choose another name.", { name }) }); return; }
    const out = renameSurvey(rows, geophysSurveys, from, name);
    setLayers((l) => ({ ...l, geophys_pts: renameSurvey(l.geophys_pts, {}, from, name).rows }));
    setGeophysSurveys(out.surveys);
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
  // TASKS.csv #1094 — one survey's points as CSV (x, y, z, the value as "<method>_<unit>", line / fiducial / label), stamped
  const exportSurvey = (key) => {
    const meta = geophysSurveys[key] || {}, pts = rows.filter((r) => surveyKey(r) === key);
    const { rows: out, valueName } = surveyExportRows(pts, meta);
    const stamp = stampLines({ tool: "Geophysics survey points", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: [
      `Survey: ${key} | ${pts.length} point(s) | method: ${meta.method ? SURVEY_METHODS[meta.method]?.label || meta.method : "not set"} | units: ${meta.units || "not set"}${meta.unitsGuessed ? " (assumed from the column name; the file states none)" : ""}`,
      `${valueName ? `${valueName}: the value as stored in GeoStrix (after any diurnal correction or levelling applied at import)` : "no value column: positions only"} | z: ${Z_MEANINGS[meta.zMeaning] || "as imported"}${pts.some((r) => Number.isFinite(r.zAgl)) ? " | height_agl: the radar-altimeter height the elevation was computed from" : ""}`,
    ] });
    saveFile({ suggestedName: `${String(key).replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_")}_points.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(out), stamp) });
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
  // TASKS.csv #3420 (review #3195) — 'every N m between … and …': one IDW grid per level of a 3D cloud in one go, all at the pane's cell and blanking
  // so the levels compare; named by their z range, each drawn at its points' median elevation. (IDW only: minimum curvature or a spline for a dozen levels is slow.)
  const levelStepAuto = idwSliceProp ? (idwSliceProp.layered ? idwSliceProp.gap : idwSliceProp.thickness) : null;
  const makeLevelGrids = () => {
    const rows3 = idwRows.filter((r) => Number.isFinite(r.z));
    const lo = levelSet.lo === "" ? idwShape.zMin : Number(levelSet.lo), hi = levelSet.hi === "" ? idwShape.zMax : Number(levelSet.hi);
    const step = levelSet.step === "" ? levelStepAuto : Number(levelSet.step);
    const wins = levelSlices(lo, hi, step);
    if (!wins) { setError(tr("Give a step above zero and a range with the top above the bottom.")); return; }
    const taken = rasters.map((x) => x.name), label = surveyLabel(idwKey), blank = idwBlank === "" ? idwAutoBlank ?? Infinity : Number(idwBlank) > 0 ? Number(idwBlank) : Infinity;
    let made = 0, skipped = 0, tooBig = false;
    // TASKS.csv #3883 (#3810) — one colour stretch for every level, taken from the cloud's values over the whole range: each level used to be stretched over
    // its own values, so the same colour meant a different value from one level to the next and the levels could not be compared
    const shared = Float64Array.from(rows3.filter((r) => r.z >= wins[0].lo && r.z <= wins[wins.length - 1].hi && Number.isFinite(r.value)).map((r) => r.value));
    for (const w of wins) {
      const pts = rows3.filter((r) => inLevel(r.z, w));
      if (pts.length < 3 || pointsAlongOneLine(pts, idwCellSize)) { skipped++; continue; }
      const xs = pts.map((r) => r.x), ys = pts.map((r) => r.y);
      const box = snappedGridExtent({ xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys) }, idwCellSize);
      if (Math.round((box.xmax - box.xmin) / idwCellSize) * Math.round((box.ymax - box.ymin) / idwCellSize) > 4_000_000) { tooBig = true; break; }
      const name = uniqueName(`${label} z ${+w.lo.toFixed(2)}–${+w.hi.toFixed(2)} m IDW ${across(idwCellSize)}${Number.isFinite(blank) ? `, blanked > ${across(Math.round(blank))}` : ""}`, taken); taken.push(name);
      const raster = idwGridToRasterInput(pts, { ...box, cellSize: idwCellSize, power: idwPower, stretch: idwStretch, maxDistance: blank, name, stretchFrom: shared });
      const zs = pts.map((r) => r.z);
      addRaster({ ...raster, elevation: median(zs), provenance: { tool: "IDW gridding (level set)", survey: idwKey, points: pts.length, cellM: idwCellSize, power: idwPower, blankingM: Number.isFinite(blank) ? Math.round(blank) : null, levelM: [w.lo, w.hi] }, surveyMethod: geophysSurveys?.[idwKey]?.method || undefined, units: geophysSurveys?.[idwKey]?.units || undefined });
      made++;
    }
    if (tooBig) { setError(tr("That cell size would make a level grid over 4 million cells. Use a bigger cell size.")); return; }
    setError({ info: made > 0, text: made ? tr("Added {k} level grid(s) from {lo} to {hi} m, every {step} m (IDW {c}, blanked > {b}).{v}", { k: made, lo: +lo.toFixed(2), hi: +hi.toFixed(2), step: +step.toFixed(2), c: across(idwCellSize), b: across(Number.isFinite(blank) ? Math.round(blank) : 0), v: skipped ? " " + tr("{n} level(s) with fewer than 3 points were skipped.", { n: skipped }) : "" }) : tr("No level had enough points to grid.") });
  };
  // #451 — radar-altimeter heights -> elevations on the loaded terrain
  const convertAgl = (key) => {
    if (!terrain) return;
    const { rows: out, done, outside } = aglToElevation(layers.geophys_pts || [], key, (x, y) => terrainElevationAt(terrain, x, y));
    setLayers((l) => ({ ...l, geophys_pts: out }));
    setError({ info: true, text: tr("\"{key}\": {done} point(s) now at terrain + their height above ground{v}. The original heights are kept on each point.", { key, done: done.toLocaleString(), v: outside ? tr("; {outside} outside the terrain have no elevation (not drawn)", { outside }) : "" }) });
  };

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
      setError(tr("\"{name}\" looks like a BLOCK MODEL (cell indices / centres{v}), not a point survey. Import it under Geophysics → Block models: UBC, OMF or \"Block model CSV\".", { name: file.name, v: file.size > 50e6 ? tr(", {v} MB", { v: (file.size / 1e6).toFixed(0) }) : "" }));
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
        if (degreesState({ project, rows: res.data, mapping: cols, sourceEpsg: geophysSourceEpsg, metres: cols.geographic || isMineSource(geophysSourceEpsg) || !!geosoftHeaderEpsg(head) }) === "ask") { openPicker(degreesAsked()); return; }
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
        const colNote = tr(" Columns: X = {x}, Y = {y}, Z = {v}, value = {value}{v2}.", { x: cols.x, y: cols.y, v: cols.z || "(none)", value: cols.value, v2: others.length ? tr(" (also looked like measurements: {others} — import again and pick one to use it instead)", { others: others.join(", ") }) : "" });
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
      const { raster, msg } = await buildRasterImport(file, { epsg: projectTargetEpsg(project), defaultElevation, chooseProjectEpsg: onLocalGrid(project) ? null /* #5304 */ : projectEpsgChooser({ isEmpty: projectIsEmpty, setEpsg, fileName: file.name, live: job.isLive, crsUnset: project?.crsSet === false /* #4160 */ }), tie: tieOf(project), worldFile, sideCrs }); // #607; tie: #2587; worldFile, sideCrs: #2901; live: #3963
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
        : benchMode === "lowest" ? tr("Where collars stack, the lowest was kept ({n} higher collar(s) left out): the surface is the latest pit floor there, not the original topography.", { n: picked.dropped.toLocaleString() })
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
      let points = [], lines = [], what, unitNote = "", named = {};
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
  const openMacrostrat = async () => {
    if (project?.crsSet === false) { if (await ensureProjectCrs(project, tr("Web map layers are downloaded for the place your coordinates point to, so the project needs its coordinate system first."))) setTimeout(() => openMacrostratRef.current?.(), 0); return; }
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
      setLidarPending({ file, info, epsg });
    } catch (err) {
      setTerrainError({ info: false, ...readFailure([{ file: file, error: err }]) }); // #5214
    }
  };
  // TASKS.csv #5298 — a PLY: its points read in the worker (1 in keepEvery, up to the target), placed (lib/ply.js placeCloud), added as a point survey
  const confirmPly = async ({ target, placement, centre, headingDeg, colourBy }) => {
    const { file, epsg } = lidarPending;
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
  const farNote = (cells) => { const km = modelGapKm(cells, collars, terrain?.bbox); return km != null && km > 20 ? ` ${tr("It lies {km} km from the drillholes: check its coordinate system (a neighbouring UTM zone?).", { km: Math.round(km).toLocaleString() })} ` : ""; };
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
  async function shapeFileToPolylines(file, batch = {}) {
    const name = file.name.toLowerCase();
    // TASKS.csv #424 — KML/KMZ (MTO claims, Google Earth, phone waypoints). Always WGS84, so it is
    // reprojected to the project CRS here, unlike the other formats which are assumed to be in it.
    if (name.endsWith(".kml") || name.endsWith(".kmz")) {
      const { features, damaged: lost } = await readKmlFile(file); // lost: #5431
      const tie = tieOf(project); // #2587
      if (tie) await getProj4Def(Number(tie.epsg)); // a registry code loads on demand (#834)
      const target = await boundaryTarget({ project, batch, points: features.flatMap((f) => f.coords.map(([x, y]) => ({ x, y }))), fileName: file.name, setEpsg }); // #4160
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
      const src = gj?.epsg || 4326; // #5417 — the CRS the file names, not always degrees
      const target = await boundaryTarget({ project, batch, src: layers.every((l) => l.notDegrees) ? null : src, points: layers.flatMap((l) => l.features.flatMap((f) => f.parts.flat().map(([x, y]) => ({ x, y })))), fileName: file.name, setEpsg }); // #4160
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
        const crs = placed ? placed.note : !target && !tie ? await crsNoteOf(null, null, null) : tr("the file names no CRS and is not in degrees: taken as the project's {dst}. Check where it lies, or set its Source CRS and re-import", { dst: crsLabel(target || project?.epsg) }), note = [crs, hurt?.text].filter(Boolean).join("; ");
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
      const r = await vectorToBoundaryPolylines(parsed, batch.epsg || projectTargetEpsg(project), { mineGrid: mineGridOf(project), collars, tie: tieOf(project), source: boundarySource, mineSource: mineSourceOf(project) }); // mineGrid: #2586; tie: #2587; source: #2684
      // TASKS.csv #2122 (review #2013, Woodjam) — points are not a boundary or a claim: 8 collars became an empty '0 part(s)' boundary,
      // 691 an empty 'Active' claim of 0 ha
      if (!r.polylines.length) throw new Error(parsed.geomType === "point"
        ? tr("it holds points, not lines or polygons: import collars in StrixViewer, samples in Geochem, or any points as a map layer in Geological Mapping.")
        : tr("no lines or polygons were found in it."));
      if (name.endsWith(".shp") && !parts.prj && !parsed.prjWkt && !r.mineGrid /* #2586 */ && !boundarySource /* #2684 */) r.note = tr("no .prj was read with it (select the .zip, or the .prj with the .shp): the coordinates were taken as EPSG:{dst}, check where it lies", { dst: project?.epsg });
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
        const r = await vectorToBoundaryPolylines(layer, batch.epsg || projectTargetEpsg(project), { mineGrid: mineGridOf(project), collars, tie: tieOf(project), source: boundarySource, mineSource: mineSourceOf(project) }); // #2586; tie: #2587; source: #2684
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
    const gone = startBatch(); // #5436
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
    if (solids.length) { goToModule("viewer"); requestModuleAction("import-solid", { files: solids }); }
    let msg = imported ? tr("Imported {imported} boundary file(s) ({v} total).", { imported, v: boundaries.length + imported }) : "";
    if (solids.length) msg += `${msg ? " " : ""}${tr("{names}: only faces (a solid, not strings) — handed to StrixViewer's solid import.", { names: solids.map((f) => f.name).join(", ") })}`;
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
    const gone = startBatch(); // #5436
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
            if (lines) notes.push(tr("{name}: {n} line feature(s) were not claims (a claim is an area): import them under Boundaries", { name: file.name, n: lines.toLocaleString() }));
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
          const st = await plainSourceTransform(batch); // #2684
          if (gone()) return; // #5436
          if (st?.note) notes.push(`${file.name}: ${st.note}`);
          const pls = (isDxf ? parseDXF(text) : parsePLYBoundary(text)).polylines, unitNote = isDxf ? dxfUnitNote(text).replace(/\.$/, "") : ""; // #5685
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
    if (notes.length) msg += ` ${notes.join(" ")}.`; // #1035
    if (msg || failed.length) setClaimMsg(withFailures(msg, failed, !!imported, batch.more));
  };

  // TASKS.csv — Open Mining Format (OMF) import. User request: "let's build a tool to import OMF
  // files. I can export that from geosoft software" — see src/lib/omf.js's header comment for the
  // format details. A single .omf project can mix point/line/surface/volume elements together, so this
  // is one button that routes each parsed element to wherever it belongs: points/lines/triangulated
  // surfaces become generic omfObjects (rendered by ViewerModule, visibility/color list below, same
  // pattern as boundaries above); volume elements (tensor-grid block models) convert straight into the
  // existing voxel cell shape and go through addVoxelModel, reusing that renderer rather than a new one.
  // TASKS.csv #1596 — crop a block model to the drilled area (+ a buffer) before it is coarsened
  const [omfCrop, setOmfCrop] = useState({ on: false, buffer: "500" });
  const omfCropBox = () => {
    if (!omfCrop.on) return null;
    const b = Math.max(0, Number(omfCrop.buffer) || 0), pts = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
    if (!pts.length) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of pts) { if (c.x < x0) x0 = c.x; if (c.x > x1) x1 = c.x; if (c.y < y0) y0 = c.y; if (c.y > y1) y1 = c.y; }
    return { x0: x0 - b, x1: x1 + b, y0: y0 - b, y1: y1 + b };
  };
  const importOmf = async (file, opts = {}) => { // opts: { attribute, volume, volumesOnly } — another attribute of one volume (#1970)
    if (!file) return;
    { const crop = omfCropBox(); if (crop) opts = { ...opts, crop }; } // #1596
    setOmfError(null);
    setOmfBusy(true);
    const job = beginJob(file.name); // TASKS.csv #3953
    try {
      const buf = await file.arrayBuffer();
      // TASKS.csv #637 — the element conversion lives in lib/omfImport.js (shared with the Woodjam sample project)
      // TASKS.csv #1993 — a Geoscience ANALYST .geoh5 is read (h5wasm, on demand) into the same objects; drillholes are a later step
      const res = /\.geoh5$/i.test(file.name) ? await (await import("../lib/geoh5Import.js")).geoh5ToProjectObjects(buf, effectiveMaxCells, { ...opts, baseName: file.name.replace(/\.geoh5$/i, "") }) : await omfToProjectObjectsAsync(buf, effectiveMaxCells, opts);
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      // TASKS.csv #1202 — pillar 3: a budget the geologist raised once should not fill a modest laptop unasked (about 0.4 GB per million blocks, as the budget's own tooltip says)
      const blocks = res.voxelModels.reduce((n, m) => n + (m.cells?.length || 0), 0);
      if (blocks > 500000 && !await askConfirm(tr("\"{name}\" holds {n} blocks, about {gb} GB of memory while open, which can slow a laptop. Import it? (A lower cell budget coarsens it.)", { name: file.name, n: blocks.toLocaleString(), gb: (blocks * 0.4e-6).toFixed(1) }))) { setOmfError({ info: true, text: tr("\"{name}\" was not imported.", { name: file.name }) }); return; }
      const pointsCount = res.omfObjects.filter((o) => o.kind === "points").length, linesCount = res.omfObjects.filter((o) => o.kind === "lines").length;
      const surfacesCount = res.omfObjects.filter((o) => o.kind === "surface").length, volumesCount = res.voxelModels.length;
      res.omfObjects.forEach((o) => addOmfObject(o));
      res.voxelModels.forEach((m) => addVoxelModel(m));
      const skipped = res.skipped, coarsenNotes = res.notes;
      const parts = [];
      if (pointsCount) parts.push(tr("{pointsCount} point set(s)", { pointsCount }));
      if (linesCount) parts.push(tr("{linesCount} line set(s)", { linesCount }));
      if (surfacesCount) parts.push(tr("{surfacesCount} surface(s)", { surfacesCount }));
      if (volumesCount) parts.push(tr("{volumesCount} block model(s)", { volumesCount }));
      if (res.drillholes) parts.push(tr("{n} drillhole(s), handed to StrixViewer's import", { n: res.drillholes })); // #1993 step 1b
      let msg = parts.length ? tr("Imported \"{name}\" — {parts}.", { name: file.name, parts: parts.join(", ") }) : tr("\"{name}\" parsed but nothing usable was found.", { name: file.name });
      if (coarsenNotes.length) msg += ` ${coarsenNotes.join(" ")}`;
      if (!opts.volume) { // #1970 — a volume's other numeric attributes (two inversion iterations, conductivity and chargeability)
        setOmfChoices(res.choices?.length ? { file, choices: res.choices } : null); setOmfPick({});
        (res.choices || []).forEach((c) => { msg += tr(" \"{volume}\" shows {shown}; the file also holds {others}: pick another below to add it as a block model.", { volume: c.volume, shown: c.shown, others: c.attributes.filter((a) => a !== c.shown).join(", ") }); });
      }
      if (skipped.length) msg += tr(" Skipped: {skipped}.", { skipped: skipped.join("; ") });
      msg += farNote(res.voxelModels.flatMap((m) => m.cells || [])); // #1427
      setOmfError({ info: parts.length > 0, text: msg });
      // TASKS.csv #1993 step 1b — the drillholes as plain tables (collars, surveys, intervals, points) through the 3D View's own import: its queue imports what it
      // is sure of and opens the mapping dialog for the rest (assays to Geochem, logs to their layer); the dip sign is its own check's (#2886)
      if (res.drillholeTables?.length) {
        goToModule?.("viewer");
        requestModuleAction("import-dropped-files", { files: res.drillholeTables.map((d) => new File([d.text], d.name, { type: "text/csv" })), origin: "geophysics", notes: [tr("{name}: {n} drillhole(s) with {s} survey station(s), read as {tables}. Dips are negative down, as geoh5 writes them.", { name: file.name, n: res.drillholes, s: res.surveyStations ?? 0, tables: res.drillholeTables.map((d) => d.name).join(", ") })] }); // counts and the dip convention said: Main's ask, so a user can check them against ANALYST
      }
    } catch (err) {
      setOmfError(failNote("omf", err));
    } finally {
      setOmfBusy(false);
      job.end(); // TASKS.csv #3953
    }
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
    setError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose the columns and readings to keep below, then Import: it is read in pieces.", { name: file.name, v: (file.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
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
        setXyzError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose the columns and readings to keep below, then Import: it is read in pieces.", { name: file.name, v: (file.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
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
      if (big) setXyzError({ info: true, text: tr("\"{name}\" is {v} MB, about {rows} readings: too big to read whole. Choose the columns and readings to keep below, then Import: it is read in pieces.", { name: dat.name, v: (dat.size / 1e6).toFixed(0), rows: estimate.toLocaleString() }) });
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
        let mineSrc = isMineSource(geophysSourceEpsg); // #2684
        let srcEpsg = mineSrc ? null : geophysSourceEpsg || gemHeaderEpsg(text) || null;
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
  const pickerDegreesState = () => degreesState({ project, rows: xyzPending.rows, mapping: { x: xyzPending.xCol, y: xyzPending.yCol },
    sourceEpsg: geophysSourceEpsg || (xyzPending.degrees === "wgs84" || (/lon/i.test(xyzPending.xCol) && /lat/i.test(xyzPending.yCol)) ? "4326" : ""),
    metres: xyzPending.degrees === "metres" || !!xyzPending.headerEpsg });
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
    if (pickerDegreesState() === "ask") { setXyzError({ info: false, text: degreesAsked() }); return; } // #5611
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
    const mineSrc = !placed?.epsg && isMineSource(geophysSourceEpsg); // #2684 — 'Local mine grid' as the Source CRS (a GPS file's own CRS wins)
    if (mineSrc) { const m = mineRowsToProject(mapped, project); mapped = m.rows; reprojectNote += m.note; }
    // TASKS.csv #2832 — nothing stated and X / Y that can only be degrees in a projected project: read as WGS 84 longitude / latitude, and said
    const pickerDegrees = !placed?.epsg && !mineSrc && !geophysSourceEpsg && pickerDegreesState() === "set"; // #5611 — answered "WGS 84", or longitude / latitude columns
    if (pickerDegrees) reprojectNote += " " + tr("Read as WGS 84 longitude / latitude (every X within ±180, every Y within ±90). Set the Source CRS if they use another datum.");
    const statedEpsg = placed?.epsg || (mineSrc ? null : geophysSourceEpsg) || (mineSrc ? null : xyzPending.headerEpsg) || (pickerDegrees ? 4326 : null) || null; // headerEpsg: #1329 — a GEM file says, a Source CRS set by hand still wins; degrees: #2832
    // TASKS.csv #2833 — the stations' place for a CRS in degrees (the metric CRS there is offered, never the degrees themselves), and nothing asked
    // once the project's CRS was chosen (it was replaced by EPSG:4269 on OK)
    const g = await rowsOntoGrid(project, mapped, statedEpsg); if (g) { mapped = g.rows; reprojectNote += g.note; } // #5304 — a local grid stays
    const adopted = statedEpsg && !g ? await askAdoptCrs({ isEmpty: projectIsEmpty, currentEpsg: project?.epsg, declaredEpsg: statedEpsg, fileName, at: placeIn(statedEpsg, mapped), crsSet: project?.crsSet === true, crsUnset: project?.crsSet === false /* #4160 */ }) : null;
    if (adopted === undefined) return; // #5436 taken down
    if (gone()) return; // #5487 — never into another project
    if (adopted) { setEpsg(adopted); reprojectNote += tr(" Project CRS set to EPSG:{epsg}.", { epsg: adopted }); }
    const targetEpsg = adopted || projectTargetEpsg(project); // #4160 — never into the placeholder
    const sourceEpsgNow = statedEpsg;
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

  // TASKS.csv #28 — UBC-GIF tensor mesh (.msh) + model (.mod/.con/.den) import. Both files are picked
  // in one multi-file dialog and matched by extension (.msh is the mesh, whichever other file was
  // picked is the model) rather than a two-step wizard — a UBC mesh/model pair is always distributed
  // as exactly two files together, so this is the same click either way with less UI.
  // TASKS.csv #1806 — the top of a block model's non-air cells as a terrain (lib/terrainFromModel.js)
  // TASKS.csv #3809 (Scottie Gold) — a conductivity model seen as resistivity (or back): a copy at 1 / x, with its own log colours; blocks at 0 or below are left out
  const reciprocalCopy = (model) => {
    const toRes = /^Conductivity/.test(model.property || "");
    const prop = toRes ? "Resistivity (ohm·m)" : "Conductivity (S/m)";
    const cells = [], dropped = { n: 0 };
    for (const c of model.cells || []) { const v = Number(c.value); if (Number.isFinite(v) && v > 0) cells.push({ ...c, value: 1 / v }); else dropped.n++; }
    if (!cells.length) { setVoxelError({ info: false, text: tr("\"{name}\" has no value above 0 to turn into {prop}.", { name: model.name, prop }) }); return; }
    const { min, max } = cellValueRange(cells), ramp = propertyRamp(prop);
    const { id: _id, stops: _s, colorMode: _c, logScale: _l, palette: _p, threshold: _t, rangeMax: _r, stretch: _st, ...rest } = model; // the shown band and stretch are in the source's units, not 1 / x
    const name = tr("{name} as {prop} (1 / x)", { name: model.name, prop: toRes ? tr("resistivity") : tr("conductivity") });
    addVoxelModel({ ...rest, name, cells, min, max, property: prop, propertyChosen: true, params: { ...(model.params || {}), reciprocalOf: model.name }, ...(isLogProperty(prop, min, max) ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
    setVoxelError({ info: true, text: tr("Added \"{name}\": every value of \"{from}\" at 1 / x, {min} to {max}.{v}", { name, from: model.name, min: sigFigs(min), max: sigFigs(max), v: dropped.n ? tr(" {n} block(s) at 0 or below have no reciprocal and were left out.", { n: dropped.n.toLocaleString() }) : "" }) });
  };
  // TASKS.csv #3807 — the collars inside the new terrain's footprint, signed: every collar sat below the model's top by a steady offset, which the notice did not say
  const collarsUnderNote = (t) => {
    const sd = collarTerrainSide(collarTerrainOffsets(collars, { bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask }));
    return sd?.side ? " " + tr(sd.side === "below" ? "{k} of the {n} collars inside it are {lo} to {hi} m below this ground (median {m} m): the holes start inside the model." : "{k} of the {n} collars inside it are {lo} to {hi} m above this ground (median {m} m): the model's top and the collar elevations disagree.", { k: sd.side === "below" ? sd.below : sd.above, n: sd.n, lo: sd.lo.toFixed(1), hi: sd.hi.toFixed(1), m: sd.med.toFixed(1) }) : "";
  };
  const terrainFromModelTop = async (model) => {
    const t = terrainFromBlockModel(model.cells);
    if (!t) { setVoxelError({ info: false, text: tr("\"{name}\" gives no terrain: fewer than 2 × 2 columns with a value.", { name: model.name }) }); return; }
    const name = tr("Top of {name} (block model)", { name: model.name });
    if (!(await confirmReplaceTerrain(terrain, name))) return; // #2554 — it replaced the loaded terrain, said only after the fact
    const replaced = replacedTerrainNote(terrain);
    addTerrain({ name, bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask, source: { kind: "top of a block model", model: model.name, columns: t.stats.columns, nodeM: t.stats.nodeM.map((v) => Math.round(v * 10) / 10) } });
    setVoxelError({ info: true, text: replaced + tr("Added the terrain \"{name}\": {w} × {h} nodes at {dx} × {dy} m from the mesh's top cells, {zmin} to {zmax} m{v}, only where the mesh is{v2}.", { name, w: t.gridW, h: t.gridH, dx: Math.round(t.stats.nodeM[0] * 10) / 10, dy: Math.round(t.stats.nodeM[1] * 10) / 10, cols: t.stats.columns.toLocaleString(), zmin: Math.round(t.stats.relief[0]), zmax: Math.round(t.stats.relief[1]), v: t.stats.empty ? tr(", {n} node(s) with no column marked as no ground", { n: t.stats.empty.toLocaleString() }) : "", v2: "" /* #2554: said by "Replaced the terrain" first */ }) + collarsUnderNote(t) });
  };
  // TASKS.csv #2726 — a GOCAD SGrid (.sg) chosen with its side files (points, properties): one block model per property it can read, its
  // nodes or cell centres resampled onto an east / north / up lattice (lib/gocadSgrid.js), then the Voxet path (#2632: voxetToUbc, the cell
  // budget's block-averaging, ubcMeshToCells)
  const importSgrid = async (fileList) => {
    const files = Array.from(fileList || []);
    const sg = files.find((f) => /\.sg$/i.test(f.name));
    if (!sg) { setVoxelError({ info: false, text: tr("Choose the .sg file together with the files it names (its points file and a file per property).") }); return; }
    setVoxelError(null); setVoxelBusy(true);
    const job = beginJob("GOCAD SGrid"); // TASKS.csv #3963 (a format name: not translated) — each model lands in the project the import started in
    try {
      const [sgl, vx, gu] = await Promise.all([import("../lib/gocadSgrid.js"), import("../lib/gocadVoxet.js"), import("../lib/gocadUnits.js")]);
      const h = sgl.parseSgridHeader(await sg.text());
      const pf = vx.findPropFile({ file: h.pointsFile }, files);
      if (!pf) throw new Error(tr("its points file ({file}) was not chosen with it.", { file: h.pointsFile }));
      const smp = sgl.sgridSamples(h, sgl.readSgridPoints(new Uint8Array(await pf.arrayBuffer()), h));
      const L = sgl.sgridLattice(smp);
      const made = [], missing = [], failed = [];
      let coarse = null;
      for (const prop of h.props) {
        const f = vx.findPropFile(prop, files);
        if (!f) { missing.push(`${prop.name} (${prop.file || "?"})`); continue; }
        try {
          const vals = sgl.readSgridValues(new Uint8Array(await f.arrayBuffer()), prop, smp.count);
          let { mesh, values } = vx.voxetToUbc(L.header, sgl.resampleSgrid(L, vals));
          const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, effectiveMaxCells);
          if (fx > 1 || fy > 1 || fz > 1) { ({ mesh, values } = coarsenUBCModel(mesh, values, fx, fy, fz, { log: wantsLogMean(values, prop.name) })); coarse = { fx, fy, fz }; }
          const cells = ubcMeshToCells(mesh, Array.from(values));
          if (!cells.length) { failed.push({ file: { name: prop.name }, error: tr("No value other than no-data.") }); continue; }
          const { min, max } = cellValueRange(cells);
          if (!(await landed(job))) { setVoxelError(null); return; } // TASKS.csv #3963 — each model into the project it started in (a cut-off import is said by the banner)
          addVoxelModel({ name: `${h.name || sg.name.replace(/\.sg$/i, "")} — ${prop.name}${prop.unit ? ` (${prop.unit})` : ""}`, source: "gocad", cells, min, max, property: prop.name, ...(prop.unit ? { unit: prop.unit } : {}),
            params: { tool: "GOCAD SGrid import", file: sg.name, sgridNodes: h.n, alignment: h.align, lattice: L.header.n, blockM: L.step.map((s) => +s.toFixed(3)), reachM: +L.reach.toFixed(3), ...(coarse ? { coarsened: [coarse.fx, coarse.fy, coarse.fz] } : {}) } });
          made.push(`${prop.name} (${cells.length.toLocaleString()} blocks)`);
        } catch (err) { failed.push({ file: sg, error: err }); }
      }
      const [nx, ny, nz] = L.header.n, [dx, dy, dz] = L.step.map((s) => +s.toFixed(1));
      const parts = [made.length ? tr("Imported the GOCAD SGrid \"{name}\" as {n} block model(s): {list}, {nx} × {ny} × {nz} blocks of {dx} × {dy} × {dz} m (from {nu} × {nv} × {nw} nodes, {on}; {what} within {reach} m).", { name: h.name || sg.name, n: made.length, list: made.join(", "), nu: h.n[0], nv: h.n[1], nw: h.n[2], on: h.align === "CELLS" ? tr("values on the cells") : tr("values on the nodes"), nx, ny, nz, dx, dy, dz, what: h.align === "CELLS" ? tr("cell centre") : tr("node"), reach: +L.reach.toFixed(1) }) : "",
        ...(made.length ? gu.gocadUnitNotes([h]) : []), // TASKS.csv #5684
        coarse ? tr("Averaged {fx} × {fy} × {fz} nodes into each block to stay within the block budget.", coarse) : "",
        missing.length ? tr("Not chosen with it, so not read: {list}. Choose the .sg together with the files its PROP_FILE lines name.", { list: missing.join(", ") }) : "",
      ].filter(Boolean).join(" ");
      setVoxelError(withFailures(made.length ? parts : tr("{name}: no block model made. {why}", { name: sg.name, why: parts || tr("The SGrid names no property.") }), failed, made.length > 0));
    } catch (err) {
      if (job.gone) { setVoxelError(null); return; } // #3963 — its project is gone and the banner said so
      setVoxelError(failNote("sgrid", err));
    } finally { setVoxelBusy(false); job.end(); } // job: #3963
  };
  // TASKS.csv #4078 (SARIG Hillside) — a Res3DInv .inv: the last iteration's resistivity and its IP model as two block models on the file's own blocks
  // (lib/res3dinv.js), averaged to the cell budget as a UBC model is; -> the note, or null when its project is gone
  const importRes3dinv = async (file, job) => {
    const parsed = parseRes3dinvModel(await file.text());
    const t = res3dinvTensor(parsed);
    if (!t) throw new Error(tr("its layers' blocks differ in plan: not read yet"));
    const base = file.name.replace(/\.inv$/i, ""), made = [];
    for (const [key, vals, property] of [["res", t.resistivity, "Resistivity (ohm·m)"], ["ip", t.ip, res3dinvIpProperty(parsed.ipQuantity, parsed.ipUnit)]]) {
      if (!vals) continue;
      let mesh = t.mesh, values = vals, coarsenedFrom = null, coarse = "";
      if (mesh.nx * mesh.ny * mesh.nz > effectiveMaxCells) {
        const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, effectiveMaxCells);
        const log = wantsLogMean(values, property), c = coarsenUBCModel(mesh, values, fx, fy, fz, { log });
        coarsenedFrom = coarsenRecord({ shape: [mesh.nx, mesh.ny, mesh.nz], factors: [fx, fy, fz], cellsTo: c.mesh.nx * c.mesh.ny * c.mesh.nz, values, rule: log ? MEAN_RULE.log : MEAN_RULE.arithmetic });
        coarse = tr(" {fx} × {fy} × {fz} blocks averaged into one (cell budget).", { fx, fy, fz });
        mesh = c.mesh; values = c.values;
      }
      const cells = ubcMeshToCells(mesh, values);
      if (!cells.length) continue;
      const { min, max } = cellValueRange(cells), logColours = isLogProperty(property, min, max), ramp = propertyRamp(property);
      const name = `${base} (${key})`;
      if (!(await landed(job))) return null;
      addVoxelModel({ name, source: "res3dinv", cells, min, max, ...(property ? { property } : {}), ...(coarsenedFrom ? { params: { coarsenedFrom } } : {}), ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
      made.push(tr("\"{name}\" ({unit}, {cells} blocks){coarse}", { name, unit: key === "res" ? "ohm·m" : parsed.ipUnit || tr("unit not stated"), cells: cells.length.toLocaleString(), coarse }));
      if (made.length === 1) made.push(farNote(cells).trim());
    }
    return tr("Res3DInv, the last of {n} saved models: {list}; depths from a 0 m top, {m} m deep.{swap}", { n: parsed.iterations, list: made.filter(Boolean).join("; "), m: Math.round(t.depth).toLocaleString(), swap: t.swapped ? tr(" X and Y swapped (X held the northing).") : "" });
  };
  const importUBC = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setVoxelError(null);
    setVoxelBusy(true);
    setVoxelProgress(null);
    const job = beginJob(tr("Block model")); // TASKS.csv #3953
    try {
      // TASKS.csv #4078 — a Res3DInv .inv carries its own blocks and model: read first, the rest paired as UBC mesh + models below
      const invFiles = [], invNotes = [], invFailed = [];
      for (const f of files) { if (/\.inv$/i.test(f.name)) { try { if (isRes3dinvText(await f.slice(0, 4096).text())) invFiles.push(f); } catch { /* unreadable: left to the pairing */ } } }
      for (const f of invFiles) { try { const n = await importRes3dinv(f, job); if (n === null) return; invNotes.push(n); } catch (e) { invFailed.push({ file: f, error: e }); } }
      if (invFiles.length && invFiles.length === files.length) {
        setVoxelError(withFailures(invNotes.join(" "), invFailed, true));
        return;
      }
      if (invFiles.length) files.splice(0, files.length, ...files.filter((f) => !invFiles.includes(f)));
      // TASKS.csv #1658 (review #1646, Kodiak) — the mesh by its content, not its name: SJ Geophysics delivered "3dmesh_utm.txt" (nx ny nz,
      // then the origin), which a .msh-only test refused. A .msh name still wins; every other file is a model on that mesh (#1669: each
      // imported, named after its own file, so the resistivity and chargeability of one mesh are no longer both "3dmesh_utm").
      const looksLikeMesh = async (f) => { try { return isUBCMeshText(await f.slice(0, 2048).text()); } catch { return false; } };
      // TASKS.csv #3806 (Scottie Gold) — the contractor's folder chosen whole (Fine_Chg.msh, Fine_Chg.chg, Fine_Con.msh, Fine_Con.con) imported one model: the
      // second .msh was read as a model on the first ('Model file has 335 value(s)...'), no file was named, and the .con never came in. Every file that reads as a
      // mesh is a mesh; a model takes the mesh of its own name, else the only mesh (or meshes that are the same file); one file's failure is named and the
      // others still import.
      const meshFiles = [];
      for (const f of files) { if (UBC_MESH_NAME.test(f.name) || (f.size < 5e6 && await looksLikeMesh(f))) meshFiles.push(f); } // .mesh: #4078 (GSV's "3dip.mesh")
      const modelFiles = files.filter((f) => !meshFiles.includes(f));
      if (!meshFiles.length || !modelFiles.length) {
        throw new Error(tr("Choose the mesh (.msh, .mesh or mesh.txt) and its model files together."));
      }
      const meshTexts = new Map();
      for (const f of meshFiles) meshTexts.set(f, await f.text());
      const distinctMeshes = [...new Set(meshTexts.values())];
      const baseOf = (n) => String(n).replace(/\.[a-z0-9]+$/i, "").toLowerCase();
      const meshFor = (mf) => meshFiles.find((m) => baseOf(m.name) === baseOf(mf.name)) || (distinctMeshes.length === 1 ? meshFiles[0] : null);
      const infoNotes = [...invNotes], failed = [...invFailed]; // #4078 — the .inv models read above
      for (const modelFile of modelFiles) {
      try { // #3806 — one model's failure is named and the rest still import
      const meshFile = meshFor(modelFile);
      if (modelFile.size < 2e6 && isGeosoftControlText(await modelFile.slice(0, 4096).text())) throw new Error(tr("a Geosoft map-control file, not a model")); // #4078 (GEUS)
      if (!meshFile) throw new Error(tr("no mesh of the same name among {list}; choose it with its own mesh", { list: meshFiles.map((m) => m.name).join(", ") }));
      const meshText = meshTexts.get(meshFile);
      // TASKS.csv #1348 — a DCIP2D mesh (11 of ARIS 42641Z's lines) is not a 3D mesh: say where it goes
      if (isDcip2dMeshText(meshText)) throw new Error(tr("This is a UBC DCIP2D mesh: import it with DC / IP > Import a UBC DCIP2D inversion (mesh + model), with its model, topography and station files."));
      let mesh = parseUBCMesh(meshText);
      const oneCellY = mesh.ny === 1; // TASKS.csv #4078 / #4065 — a 2D inversion filed as a 3D mesh one cell thick: DC / IP reads it as a section too
      const modelName = modelFile.name.replace(/\.([a-z0-9]+)$/i, " ($1)"); // "MPD-2023_dcinv3d_r2i10 (res)" 
      // Read the model file as a stream rather than meshFile.text()-style whole-file-into-one-string —
      // a real UBC-GIF inversion model can be 500MB+ of plain-text numbers, and streaming avoids ever
      // holding the full text AND a full tokenized array in memory at once. See voxel.js's
      // parseUBCModelStream header comment for the OneDrive-placeholder investigation this came out of.
      let values = await parseUBCModelStream(modelFile, mesh, (n) => setVoxelProgress(n));
      setVoxelProgress(null);
      // TASKS.csv #481 — SimPEG / UBC air cells (1e-8) are no-data, before any block-averaging
      const air = maskAirCells(values);
      // User report: a real UBC-GIF inversion mesh (41,841,072 cells) used to hard-fail the import
      // outright. Instead of rejecting it, block-average it down to GeoStrix's MAX_CELLS budget (see
      // voxel.js's coarsenUBCModel) — the mesh still imports and renders, just at reduced resolution,
      // with the reduction reported below rather than silently applied.
      const rawTotal = mesh.nx * mesh.ny * mesh.nz;
      let coarsenNote = "", coarsenedFrom = null, coarsenMeanNote = ""; // coarsenMeanNote: #1785
      if (rawTotal > effectiveMaxCells) {
        const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, effectiveMaxCells);
        const shape = [mesh.nx, mesh.ny, mesh.nz], fine = values; // #1095 — before averaging
        const log = wantsLogMean(values, guessVoxelProperty(modelFile.name)); // #1785 — resistivity / conductivity on their logs; .chg not (#1786)
        const coarsened = coarsenUBCModel(mesh, values, fx, fy, fz, { log });
        coarsenedFrom = coarsenRecord({ shape, factors: [fx, fy, fz], cellsTo: coarsened.mesh.nx * coarsened.mesh.ny * coarsened.mesh.nz, values: fine, valid: (v) => Number.isFinite(v) && v > -99999, rule: log ? MEAN_RULE.log : MEAN_RULE.arithmetic });
        if (log) coarsenMeanNote = tr(" Merged on the logs (geometric means).");
        mesh = coarsened.mesh; values = coarsened.values;
        const coarseTotal = mesh.nx * mesh.ny * mesh.nz;
        coarsenNote = tr(" Block-averaged from {rawTotal} to {coarseTotal} cells ({fx}×{fy}×{fz} into one) to fit the {effectiveMaxCells}-cell budget. For finer detail, raise it (Advanced ribbon, Cell budget) and re-import.", { rawTotal: rawTotal.toLocaleString(), effectiveMaxCells: effectiveMaxCells.toLocaleString(), fx, fy, fz, coarseTotal: coarseTotal.toLocaleString() });
        coarsenNote += coarsenMeanNote; // #1785
      }
      const cells = ubcMeshToCells(mesh, values);
      if (!cells.length) throw new Error(tr("Every cell is no-data."));
      const { min, max } = cellValueRange(cells);
      // #481 — a positive model spanning 2+ decades (conductivity, resistivity) gets log-spaced colours;
      // on a linear ramp almost every cell of a ZTEM conductivity model (1e-5 .. 0.1 S/m) was one colour.
      // TASKS.csv #3817 (#3815 (10)) — the name that chose the log colours (.con, .chg, .res, .den, .sus) also fills 'Values are', as the CSV route does (#1786): it stayed 'Not stated'
      const guessed = guessVoxelProperty(modelFile.name);
      const logColours = isLogProperty(guessed, min, max); // #1786 — a .chg is not log-normal
      const ramp = propertyRamp(guessed); // #1788 — resistivity low = red
      if (!(await landed(job))) return; // TASKS.csv #3953 — each model into the project it started in (the finally clears the busy state)
      addVoxelModel({ name: modelName, source: "ubc", cells, min, max, ...(guessed ? { property: guessed } : {}), ...(coarsenedFrom ? { params: { coarsenedFrom } } : {}) /* #1095 */, ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true /* #1780: log-stepped range sliders */, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
      infoNotes.push(farNote(cells) + (guessed ? tr("Read as {p} from the file name.", { p: tr(guessed) }) + " " : "") + tr("Imported \"{name}\" — {nx}×{ny}×{nz} mesh, {cells} cell(s) with data.{v}{v2}{coarsenNote}", { name: modelName, nx: mesh.nx, ny: mesh.ny, nz: mesh.nz, cells: cells.length.toLocaleString(), v: air.count ? tr(" {count} cells at {v} (the value this model uses for air above the ground) were treated as air (no data).", { count: air.count.toLocaleString(), v: Number(air.value).toPrecision(3) }) : "", v2: logColours ? tr(" Log colours: {min} to {max}.", { min: min.toPrecision(2), max: max.toPrecision(2), v: Math.round(Math.log10(max / min)) }) : "", coarsenNote }) + (oneCellY ? " " + tr("One cell thick: DC / IP reads it as a section too.") : ""));
      } catch (e) { failed.push({ file: modelFile, error: e }); setVoxelProgress(null); }
      }
      // #3806 — the models that came in and, by name, the ones that did not
      setVoxelError(withFailures(infoNotes.join(" "), failed, true));
    } catch (err) {
      setVoxelError(failNote("model", err));
    } finally {
      setVoxelBusy(false);
      setVoxelProgress(null);
      job.end(); // TASKS.csv #3953
    }
  };

  // TASKS.csv #27 — block-model CSV import, the pragmatic substitute for a Geosoft voxel binary
  // reader (no public spec to implement against — see src/lib/voxel.js's header comment). Shares the
  // same voxel renderer/store slot as UBC mesh imports above.
  // TASKS.csv #190/#191 briefly also added shapefile/.gpkg import for block models here (a block
  // model is naturally a point cloud, so the same parseBlockModelCSV could run on flattened shapefile/
  // GeoPackage rows) — removed again per user feedback ("I don't think there's a voxel in shp or
  // gpkg so we can delete those 2 buttons"): real block-model exports in practice are CSV or a UBC
  // mesh, not a point shapefile/GeoPackage, so the two extra import paths were more confusing (an
  // unlikely-to-be-used option next to the two that are) than useful. (#410: the CSV path now goes through
  // BlockModelMappingModal + lib/blockModelCsv.js; finishBlockModelImport / parseBlockModelCSV are no longer used here.)
  // stays — the plain CSV path (importBlockModelCSV, below) still uses it, unchanged.
  const importBlockModelCSV = (file) => {
    if (!file) return;
    setVoxelError(null);
    // TASKS.csv #482 — this reader holds the whole file (and every row as an object) in memory; a 320 MB
    // inversion-mesh CSV would freeze the app the way #481's point import did. Large models have streamed routes.
    if (file.size > 150e6) {
      setVoxelError({ info: false, text: tr("\"{name}\" is {v} MB, too large for the block-model CSV reader. Import it as UBC (.msh + .mod) or OMF, which are streamed and reduced.", { name: file.name, v: (file.size / 1e6).toFixed(0) }) });
      return;
    }
    Promise.all([parseTableFile(file), file.slice(0, 1000).text()]) // TASKS.csv #444 — comma decimals (Datamine/Micromine exports on a European locale) + encoding fallback; the head: #5643 (our own stamp)
      .then(([t, head]) => {
        // TASKS.csv #410 — confirm the columns first (BlockModelMappingModal) instead of fixed synonyms.
        if (!t.rows.length) { setVoxelError({ info: false, text: tr("{name}: no rows.", { name: file.name }) }); return; }
        setBmPending({ file, fileName: file.name, rows: t.rows, headers: t.headers, numeric: numericColumns(t.headers, t.rows), guess: guessBlockModelMapping(t.headers, t.rows, { stamped: isStamped(head) }), note: t.note });
      })
      .catch((err) => setVoxelError({ info: false, ...readFailure([{ file: file, error: err }]) }));
  };
  // TASKS.csv #410 — one block model per chosen attribute; over the cell budget, volume-weighted merge.
  // TASKS.csv #1671 (review #1646, Kodiak) — the cells are built and merged in a worker (lib/blockModelCsv.worker.js reads the file again):
  // Kodiak's 380,250-row model froze the window 2.05 s on Import. The same function runs here if no worker starts.
  const blockModelAttrsAsync = async (p, base, mapping, attrs) => {
    const here = () => importBlockModelAttrs(p.rows, base, mapping, attrs, effectiveMaxCells);
    if (typeof Worker === "undefined" || !p.file) return here();
    const buf = await p.file.arrayBuffer();
    const out = await new Promise((resolve) => {
      let w;
      try { w = new Worker(new URL("../lib/blockModelCsv.worker.js", import.meta.url), { type: "module" }); } catch { resolve(null); return; }
      w.onmessage = (e) => { w.terminate(); resolve(e.data.failed ? null : e.data.out); };
      w.onerror = (e) => { e.preventDefault?.(); w.terminate(); resolve(null); };
      w.postMessage({ buf, base, mapping, attrs, maxCells: effectiveMaxCells }, [buf]);
    });
    return out || here();
  };
  const importMappedBlockModel = async (mapping, attrs) => {
    const p = bmPending; setBmPending(null);
    if (!p) return;
    const base = p.fileName.replace(/\.csv$/i, "");
    const msgs = [];
    setVoxelError({ info: true, text: tr("Importing \"{fileName}\"…", { fileName: p.fileName }) });
    const job = beginJob(p.fileName); // TASKS.csv #3953
    const results = await blockModelAttrsAsync(p, base, mapping, attrs).catch((e) => { job.end(); throw e; });
    if (!(await landed(job))) { setVoxelError(null); return; } // TASKS.csv #3953 — into the project it started in
    job.end();
    let refused = false, clash = false; // #5549; #5643
    results.forEach(({ attr, empty, repeats, raw: rawCount, badRows, part, inferred, air, guessed, logMean, cells, factors, sourceM3, mergedM3 }) => {
      if (empty) { msgs.push(tr("{attr}: no usable rows (x/y/z and {attr} all need numbers).", { attr })); return; }
      if (repeats?.differ) { refused = true; msgs.push(tr("{attr} not loaded: {n} block(s) listed twice with different values (first at {p}).", { attr, n: repeats.differ.toLocaleString(), p: blockAt(repeats.at) })); return; } // TASKS.csv #5549
      const { min, max } = cellValueRange(cells);
      // TASKS.csv #1662 — the UBC rule (#481): a positive property spanning two decades or more gets log-spaced colours and log-stepped sliders
      const logColours = isLogProperty(guessed, min, max); // #1786
      const ramp = propertyRamp(guessed); // #1788 — resistivity low = red
      addVoxelModel({ name: `${base} (${attr})`, source: "csv", cells, min, max, ...(guessed ? { property: guessed } : {}), ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
      let m = farNote(cells) + tr("{attr}: {n} block(s)", { attr, n: cells.length.toLocaleString() }); // far: #1427
      // TASKS.csv #5643 — the partial blocks read, those that could not be, and two columns that disagree
      if (part?.partial) m += tr(", {n} partial", { n: part.partial.toLocaleString() });
      if (part?.bad) m += tr(", {n} counted whole (no usable {column})", { n: part.bad.toLocaleString(), column: part.column });
      if (part?.clash) { clash = true; m += tr(", COVERAGE and VOLUME_M3 differ in {n} ({column} used)", { n: part.clash.toLocaleString(), column: part.column }); }
      if (air) m += tr(", {n} block(s) at {v} (the value this model uses for air above the ground) left out", { n: air.count.toLocaleString(), v: Number(air.value).toExponential(2) }); // #1662
      if (logColours) m += tr(", log-spaced colours (the values span {d} decades)", { d: Math.log10(max / min).toFixed(1) });
      if (guessed) m += tr(", values read as {p} from the name (change it under Values are)", { p: tr(guessed) }); // #1786
      if (factors) m += tr(" ({raw} merged {fx}×{fy}×{fz} to fit the {budget}-cell budget: values averaged, so figures above a cut-off change)", { raw: rawCount.toLocaleString(), fx: factors.fx, fy: factors.fy, fz: factors.fz, budget: effectiveMaxCells.toLocaleString() });
      if (factors && logMean) m += tr(", merged on the logs (geometric means: a log-normal property)"); // #1785
      // TASKS.csv #943 — merged blocks are full cells: where the model did not fill them, they are larger than it
      if (factors && mergedM3 > sourceM3 * 1.005) m += tr(". Blocks {pct}% larger than the model ({src} m³): each keeps its share (COVERAGE)", { pct: (((mergedM3 - sourceM3) / sourceM3) * 100).toFixed(0), src: fig(Math.round(sourceM3).toLocaleString()) });
      if (badRows) m += tr(", {n} row(s) without numbers skipped", { n: badRows.toLocaleString() });
      if (repeats) m += tr(", {n} repeated row(s) counted once", { n: repeats.same.toLocaleString() }); // #5549
      msgs.push(m + ".");
      if (inferred && msgs.length === 1) msgs.push(tr("Block size inferred from centroid spacing: {v} — check it matches the model.", { v: ["dx", "dy", "dz"].map((k) => (inferred[k] != null ? (inferred[k].variable ? `${k} ${+inferred[k].min.toFixed(3)}–${+inferred[k].max.toFixed(3)} (${tr("variable")})` : `${k} ${+inferred[k].min.toFixed(3)}`) : null)).filter(Boolean).join(", ") })); // variable widths: #1662
    });
    setVoxelError({ info: !refused && !clash, text: tr("Imported \"{fileName}\": {msgs}{v}", { fileName: p.fileName, msgs: msgs.join(" "), v: p.note ? ` ${p.note.trim()}` : "" }) });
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
        const csvs = files.filter((f) => f.name.toLowerCase().endsWith(".csv"));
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
        const xyzs = xyzAll.filter((f) => !wbs.includes(f) && !bhems.includes(f));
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
        const other = files.filter((f) => !sideUsed.has(f) && !bhems.includes(f) && !/\.(csv|tiff?|gxf|grd|ers|ply|dxf|xyz|edi|las|laz|vs)$/i.test(f.name) && !gdfs.includes(f) /* read below */ && !unreadableFormatAdvice(f.name)).map((f) => f.name);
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
        drapeTifs.forEach((tif) => importRaster(tif, sideOf(tif)));
        gxfs.forEach((gxf) => importRaster(gxf, sideOf(gxf)));
        if (plys.length) importBoundaries(plys);
        if (points.length) importXYZFiles(points, pick); // #1329, #5666: one picker at a time, the others wait behind it
  });
  useModuleAction(["geophysics-drop"], (_a, p) => { if (p?.files?.length) dropFiles(p.files); }); // #2848
  useModuleAction(["geophysics-ubc"], (_a, p) => { if (p?.files?.length) { setGeoPane("voxel"); importUBC(p.files); } }); // TASKS.csv #3756 (2) — a UBC mesh and its model dropped on the 3D View: Block models reads them together
  const show3d = !embedded && !!onMain3d && !hasResults && (collars.length > 0 || rows.length > 0 || rasters.length > 0 || !!terrain || boundaries.length > 0 || voxelModels.length > 0 || dcipLines.length > 0 || (surfaceSamples || []).length > 0); // #1979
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
            <RibbonButton icon={RBox} label="Block models" tone="data" title="Voxel / block models (UBC mesh, block model CSV), colours and cut-offs" {...geoBtn("voxel")} />
            <RibbonButton advanced icon={RPackage} label="OMF" tone="data" title="Import an Open Mining Format (.omf) file" {...geoBtn("omf")} />
            <RibbonButton advanced icon={RSettings2} label="Cell budget" tone="view" title="How many voxel cells the 3D view may draw" {...geoBtn("budget")} />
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
        {geoPane === "points" && (() => { const methodLoaded = paneRasters.length > 0;
          const projectCrs = project?.crsSet === false ? tr("not chosen yet") /* #2242 */ : crsName(project?.epsg) || `EPSG:${project?.epsg ?? "?"}`;
          // #5706: line — under "Add survey", one short line that does not promise the project CRS for a file carrying its own
          const crsField = (line) => <SourceCrsField line={line}
            value={geophysSourceEpsg} onChange={(c) => { const v = c === "" ? "" : String(c); setGeophysSourceEpsg(v); } /* #2871 */} mineGrid={mineSourceOf(project) /* #2684 */}
            defaultText={project?.crsSet === false ? tr("The project CRS — not chosen yet") /* #2242: never the placeholder as the project's */ : tr("Same as project — {crs} (longitude/latitude columns: WGS 84)", { crs: crsName(project?.epsg) || `EPSG:${project?.epsg ?? "?"}` })}
            {...(line ? { defaultText: tr("from the file, else {crs}", { crs: projectCrs }) } : null)}
            title={tr("The CRS these points' x/y are in. They are reprojected into the project CRS on import.")}
          />;
          return (<>
        {/* TASKS.csv #3400 — the pane opened by a method button says so, with that method's help page */}
        {methodHint === "mag" ? <TaskPaneHeader title="Magnetics" helpId="magnetics" />
          : methodHint === "grav" ? <TaskPaneHeader title="Gravity" helpId="gravity" />
            : methodHint === "rad" ? <TaskPaneHeader title="Radiometrics" helpId="radiometrics" />
              : <TaskPaneHeader title="Point survey (CSV / XYZ)" icon={RRadar} tone="data" />}
        {paneRasters.map((r) => <SurveyCard key={r.id} raster={r} surveys={geophysSurveys} terrain={terrain} updateRaster={updateRaster} removeRaster={removeRaster} goToModule={goToModule} />)}
        {methodHint && !paneRasters.length /* #5706: said until that survey is in */ && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45, margin: "-4px 0 10px" }}>
          {methodHint === "mag" ? tr("Imported as magnetics (total field), or as its columns say.")
            : methodHint === "grav" ? tr("Imported as gravity (Bouguer anomaly), or as its column says.")
              : methodHint === "rad" ? tr("Imported as radiometrics: each K, eTh, eU or total-count column its own survey.")
                : tr("Imported as a TEM channel (dB/dt), or what its column names.")}
          {" "}<button data-btn-own="" type="button" onClick={() => setMethodHint(null)} style={{ border: "none", background: "none", padding: 0, color: "var(--color-link)", cursor: "pointer", fontSize: "inherit", textDecoration: "underline" }}>{tr("Import without a method")}</button>
        </div>}
        {/* TASKS.csv #4070 part 2 (side 2, Matt's layout C) — the survey pane as steps: 1 Survey (import, and the loaded surveys with their tools), 2 Colours
            (legend and scale), 3 Grid (to a raster; Generate raster the one gold primary). Spatial analysis and sampling along the holes are in a fold below. */}
        <StepPane id="points" label={tr("Point survey")}
          message={xyzError || error ? <>{/* #4070: under the step bar, so a long import or grid note does not push the steps down */}
        {xyzError && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: xyzError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${xyzError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: xyzError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5, overflowWrap: "anywhere" /* #4253 (6) */ }}>
            {xyzError.text}<Detail n={xyzError} />
          </div>
        )}

        {error && (() => {
          // #484 — {info, text} renders neutral (success / "pick the columns"); a plain string is an error
          const info = typeof error === "object" && error.info;
          return (
            <div style={{ marginTop: 8, padding: "8px 10px", background: info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
              {typeof error === "object" ? error.text : error}{typeof error === "object" && <Detail n={error} />}
            </div>
          );
        })()}
          </> : null}
          steps={[
            { key: "survey", label: tr("Survey"), question: methodLoaded && !addOpen ? undefined : tr("Which survey?"), body: (<>
        {methodLoaded && !addOpen ? <button className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center" }} data-add-survey="" /* gs-primary-alt: the survey step shows this, the Grid step its own */ onClick={() => setAddOpen(true)}>
          <Upload size={14} />{" "}{tr("Add survey (CSV, XYZ)")}</button> : null}
        {methodLoaded && !addOpen ? crsField(true) : <>
        {crsField(false)}

        <button className="gs-btn gs-btn--block" onClick={() => fileInput.current.click()}>
          <Upload size={14} />{" "}{tr("Import CSV…")}</button>

        {/* Geosoft .xyz line/profile import — its column layout isn't fixed like the CSV importer
            above (a real airborne survey export carries a dozen+ geophysics channels), so this is a
            picker rather than a name-guessed single button — see importXYZFile/confirmImportXYZ. */}
        <button className="gs-btn gs-btn--block" style={{ marginTop: 6 }} onClick={() => xyzInput.current.click()}>
          <MapPin size={14} />{" "}{tr("Import survey .xyz (one or many)…")}</button>
        </>}
        <input
          ref={xyzInput}
          type="file"
          accept=".xyz,.fld,.bse,.txt,.gpx,.wpt,.dfn,.dat,.vs"
          multiple
          style={{ display: "none" }}
          onChange={(e) => { importXYZFiles(e.target.files); e.target.value = ""; }}
        />
        {/* TASKS.csv #451 / #327 — the loaded surveys, each with what it is */}
        {surveyList.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div className="ge-section-label" style={{ marginBottom: 6 }}>{tr("Surveys loaded")}</div>
            {inMethodPane && !paneSurveys.length && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 6 }}>{methodHint === "mag" ? tr("No magnetic survey yet.") : methodHint === "grav" ? tr("No gravity survey yet.") : tr("No radiometric survey yet.")}</div>}{/* TASKS.csv #3814 */}
            {paneSurveys.map((sv) => {
              const meta = geophysSurveys[sv.key] || {}, noValue = !!meta.positionsOnly; // noValue: TASKS.csv #3511 — no method, units, equivalent sources or gravity reduction for a survey with no measured value
              return (
                <div key={sv.key} style={{ marginBottom: 8, padding: "8px 9px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-sm)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {renamingSurvey === sv.key /* TASKS.csv #3319 — rename on the card */
                      ? <input autoFocus defaultValue={sv.key} aria-label={tr("New name for \"{key}\"", { key: sv.key })} style={{ ...numInput, flex: 1, minWidth: 0 }}
                          onBlur={(e) => commitSurveyRename(sv.key, e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") commitSurveyRename(sv.key, e.currentTarget.value); if (e.key === "Escape") setRenamingSurvey(null); }} />
                      : <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--color-text)" }} title={sv.key}>{sv.key}</span>}
                    {/* TASKS.csv #3325 — show / hide this survey in the 3D view and its legend (two clouds on the same points shared one mass) */}
                    <button className="gs-btn gs-btn--icon gs-btn--sm" style={{ opacity: meta.hidden ? 0.55 : 1 }} type="button" aria-pressed={!meta.hidden} aria-label={meta.hidden ? tr("Show survey \"{key}\" in the 3D view", { key: sv.key }) : tr("Hide survey \"{key}\" in the 3D view", { key: sv.key })} title={meta.hidden ? tr("Show survey \"{key}\" in the 3D view", { key: sv.key }) : tr("Hide survey \"{key}\" in the 3D view", { key: sv.key })} onClick={() => updateGeophysSurvey(sv.key, { hidden: !meta.hidden })}>{meta.hidden ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}</button>
                    <button className="gs-btn gs-btn--icon gs-btn--sm" type="button" aria-label={tr("Rename survey \"{key}\"", { key: sv.key })} title={tr("Rename survey \"{key}\"", { key: sv.key })} onClick={() => setRenamingSurvey(sv.key)}><Pencil size={12} aria-hidden="true" /></button>
                    {/* TASKS.csv #2871 — buttons, not bare svg elements */}
                    <button className="gs-btn gs-btn--icon gs-btn--sm" type="button" aria-label={tr("Export the points of \"{key}\" (CSV)", { key: sv.key })} title={tr("Export the points of \"{key}\" (CSV)", { key: sv.key })} onClick={() => exportSurvey(sv.key)}><Download size={12} aria-hidden="true" /></button>{/* #1094 */}
                    <button className="gs-btn gs-btn--icon gs-btn--sm" type="button" aria-label={tr("Remove survey \"{key}\"", { key: sv.key })} title={tr("Remove survey \"{key}\"", { key: sv.key })}
                      onClick={async () => { if (await askConfirm(tr("Remove the {count} points of \"{key}\"?", { count: sv.count.toLocaleString(), key: sv.key }))) { setLayers((l) => ({ ...l, geophys_pts: (l.geophys_pts || []).filter((r) => surveyKey(r) !== sv.key) })); setGeophysSurveys((m) => { const { [sv.key]: _gone, ...rest } = m || {}; return rest; }); const about = (e) => (e && typeof e === "object" && String(e.text || "").includes(`"${sv.key}"`) ? null : e); setXyzError(about); setError(about); /* #3442 (3) — 'Imported … from "x"' goes with x */ /* TASKS.csv #3330 (2) — its Method, units and legend go with its last point: a later import under that name inherited them */ } }}><Trash2 size={12} aria-hidden="true" /></button>
                  </div>
                  <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>
                    {meta.positionsOnly ? tr("{count} points{v}, {withZ} with elevation · positions only, no measured value", { count: sv.count.toLocaleString(), v: sv.lines ? (sv.ties ? tr(", {n} traverse and {m} tie lines", { n: sv.lines - sv.ties, m: sv.ties }) /* #4237 */ : `, ${sv.lines} line(s)`) : "", withZ: sv.withZ.toLocaleString() }) /* TASKS.csv #3447 */ : tr("{count} points{v}, {withZ} with elevation · values {v2}{v3}", { count: sv.count.toLocaleString(), v: sv.lines ? (sv.ties ? tr(", {n} traverse and {m} tie lines", { n: sv.lines - sv.ties, m: sv.ties }) /* #4237 */ : `, ${sv.lines} line(s)`) : "", withZ: sv.withZ.toLocaleString(), v2: Number.isFinite(sv.min) ? rangeText(sv.min, sv.max) /* #2402 — 57,392 to 57,571, not 5.739e+4 */ : "—", v3: meta.units ? ` ${meta.units}` : "" })}
                  </div>
                  <FeetGridNote of={meta} project={project} />{/* #5352 */}
                  {/* TASKS.csv #1152 — interpretation lines over this survey, drawn in the 3D view */}
                  <button className="gs-btn gs-btn--block" style={{ marginTop: 5, marginBottom: 0 }} type="button" onClick={() => { goToModule("viewer"); requestModuleAction("interpret-lines", { survey: sv.key }); }} title={tr("Draw faults, contacts and lineaments over this survey in the 3D view; they become a map layer")}>{tr("Draw interpretation lines…")}</button>
                  {/* TASKS.csv #4135 — on the card, not behind its Fine-tune fold (#4102 had put them there, out of sight): a gravity or magnetic survey's next steps */}
                  {!noValue && <>
                  {(eqsApplies(meta.method) === "ok" || eqsApplies(meta.method) === "assume") /* derived points at depth (Euler, Niblett-Bostick, lidar, FDEM models): no button, as before */ && <button className="gs-btn gs-btn--block" style={{ marginTop: 5, marginBottom: 0 }} type="button" onClick={() => setEqsFor(eqsFor === sv.key ? null : sv.key)}>{tr("Grid with equivalent sources…")}</button>}
                  {eqsFor === sv.key && <Suspense fallback={null}><EqsGridBox survey={sv.key} rows={rows} units={meta.units || ""} method={meta.method || null} /* #2639 */ addRaster={addRaster} defaultElevation={defaultElevation} numInput={numInput} /></Suspense>}
                  {sv.lines > 0 && <button className="gs-btn gs-btn--block" style={{ marginTop: 5, marginBottom: 0 }} type="button" onClick={() => setProfFor(profFor === sv.key ? null : sv.key)}>{tr("Profile of a line…")}</button> /* TASKS.csv #4252 */}
                  {profFor === sv.key && <Suspense fallback={null}><LineProfileBox survey={sv.key} rows={rows} units={meta.units || ""} /></Suspense>}
                  {/* TASKS.csv #1985 — free-air and Bouguer anomalies of a gravity survey (or of values that look like absolute gravity) */}
                  {(["grav", "grav_fa"].includes(meta.method) || (Number.isFinite(sv.min) && sv.min > 900000)) && <button className="gs-btn gs-btn--block" style={{ marginTop: 5, marginBottom: 0 }} type="button" onClick={() => setGravFor(gravFor === sv.key ? null : sv.key)}><Scale size={14} />{tr("Gravity reductions…")}</button>}
                  {gravFor === sv.key && <Suspense fallback={null}><GravityReductionBox survey={sv.key} method={meta.method || null} /* #2841 */ zMeaning={meta.zMeaning || null} /* #4932 */ units={meta.units || ""} /* #4933 */ rows={rows} epsg={project?.epsg} terrain={terrain} setLayers={setLayers} updateGeophysSurvey={updateGeophysSurvey} numInput={numInput} /></Suspense>}
                  </>}
                  <MoreFold summary={!noValue && !meta.method ? tr("Fine-tune: method not set…") : tr("Fine-tune…")} data-fine-tune="survey" style={{ marginTop: 5, marginBottom: 0 }}>{/* TASKS.csv #4102 — the method, units, z meaning and heights: one fold on the card (#4135: equivalent sources and gravity reduction above it) */}
                  {!noValue && <div style={{ display: "flex", gap: 6, marginTop: 5 }}>
                    <select value={meta.method || ""} aria-label={tr("Method of \"{key}\"", { key: sv.key })} style={{ ...numInput, width: "auto", flex: 1, minWidth: 0 }}
                      onChange={(e) => updateGeophysSurvey(sv.key, { method: e.target.value, unitsGuessed: false /* #3739 — the geologist chose */, ...unitsForMethod(meta, e.target.value) })}>
                      <option value="">{tr("Method…")}</option>
                      {Object.entries(SURVEY_METHOD_GROUPS).map(([g, gl]) => <optgroup key={g} label={tr(gl)}>{Object.entries(SURVEY_METHODS).filter(([, m]) => m.group === g).map(([k, m]) => <option key={k} value={k}>{tr(m.label)}</option>)}</optgroup>)}{/* #1151 */}
                    </select>
                    <input value={meta.units || ""} placeholder={tr("units")} aria-label={tr("Units of \"{key}\"", { key: sv.key })} onChange={(e) => updateGeophysSurvey(sv.key, { units: e.target.value, unitsGuessed: false })} title={meta.unitsGuessed ? tr("Assumed from the column name: the file states no unit. Check it, or type the right one.") : undefined} style={{ ...numInput, width: 58, flex: "none", border: meta.unitsGuessed ? "1px dashed var(--color-border)" : "1px solid var(--color-border)" /* #4965: one shorthand, no longhand coming and going (React warned) */ }} />
                  </div>}
                  {APPARENT_METHODS.has(meta.method) && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>{meta.depthOf === "signal" ? tr("Apparent values at the depth each reading senses (half of its signal comes from above, in uniform ground), not rock properties there: compare them with an inversion, not with the core.") : tr("Apparent values at plotting points (pseudo-depths), not rock properties at those elevations: compare them with an inversion, not with the core.")}</div>}{/* TASKS.csv #3808 */}
                  <select value={meta.zMeaning || (sv.withZ ? "elevation" : "none")} aria-label={tr("What z means in \"{key}\"", { key: sv.key })} style={{ ...numInput, width: "100%", marginTop: 5 }}
                    onChange={(e) => updateGeophysSurvey(sv.key, { zMeaning: e.target.value })}>
                    {Object.entries(Z_MEANINGS).map(([k, label]) => <option key={k} value={k}>{tr(label)}</option>)}{/* #1974 */}
                  </select>
                  {!noValue && <>
                  {/* TASKS.csv #1985 — gridded on one level with equivalent sources (Harmonica, in the Python engine) */}
                  {/* TASKS.csv #3321 — not for a survey that is not a potential field (IP, resistivity, EM, radiometrics ...): said in one line */}
                  {eqsApplies(meta.method) === "no" && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 5, lineHeight: 1.4 }}>{tr("Equivalent sources: for magnetic and gravity surveys only (a field measured on or above the ground); this survey is {label}.", { label: tr(SURVEY_METHODS[meta.method]?.label || meta.method) })}</div>}
                  </>}
                  {(meta.zMeaning === "agl") && (
                    <button className="gs-btn gs-btn--block" style={{ marginTop: 5 }} type="button" disabled={!terrain} onClick={() => convertAgl(sv.key)}
                      title={terrain ? tr("elevation = terrain + the height in z (the heights are kept, so this can be redone after loading a better terrain)") : tr("Load a terrain first")}>
                      {sv.withAgl ? tr("Recompute elevations from the terrain") : tr("Convert heights to elevations (terrain + height)")}
                    </button>
                  )}
                  {meta.zMeaning === "agl" && !terrain && ( /* TASKS.csv #2244 — the disabled button said why only on hover */
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 3 }}>{tr("Needs a terrain: load or build one under Maps > Terrain (a DEM, a fetch, or the project's own collars).")}</div>
                  )}
                  </MoreFold>
                </div>
              );
            })}
            {otherSurveys.length > 0 && <details style={{ marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}><summary style={{ cursor: "pointer" }}>{tr("Other surveys in the project ({n})", { n: otherSurveys.length })}</summary><div style={{ marginTop: 4, lineHeight: 1.5 }}>{otherSurveys.map((sv) => sv.key).join(", ")}. {tr("Their method, rename and export are under Point survey.")}</div></details>}{/* #3814 */}
          </div>
        )}
        {xyzPending && (
          <div style={{ marginTop: 8, padding: "10px 12px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)", overflowWrap: "anywhere" /* #4253 (6): a long file name wraps */ }}>
            <div style={{ color: "var(--color-text)", marginBottom: 8 }}>{xyzPending.stream /* #1351 */ ? tr("\"{fileName}\" — about {rows} readings, {columns} column(s), read in pieces (the first {n} rows are shown). Pick which columns to import as points:", { fileName: xyzPending.fileName, rows: xyzPending.stream.estimate.toLocaleString(), columns: xyzPending.columns.length, n: xyzPending.rows.length.toLocaleString() }) : tr("\"{fileName}\" — {rows} row(s), {columns} column(s). Pick which columns to import as points:", { fileName: xyzPending.fileName, rows: xyzPending.rows.length.toLocaleString(), columns: xyzPending.columns.length })}</div>
            {xyzPending.waiting && <div style={{ color: "var(--color-text-muted)" }}>{tr("Next: {names}", { names: waitingNames(xyzPending).join(", ") })}</div>}{/* #5666 */}
            {[
              ["X", "xCol"], ["Y", "yCol"], [tr("Value"), "valueCol"], [tr("Z / elevation (optional)"), "zCol"],
            ].map(([label, key]) => (
              <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5, flexWrap: "wrap" /* #4253 (6): the select drops under its label when the pane is narrow, not 60 px wide */ }}>
                <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{label}</span>
                <select
                  value={xyzPending[key]}
                  onChange={(e) => setXyzPending((p) => ({ ...p, [key]: e.target.value, ...(key === "valueCol" && p.channels ? withValueChannel(p.channels, p.channelPick, e.target.value) : {}) }))} /* #2840 */
                  style={{ ...numInput, width: "auto", flex: "1 1 160px", minWidth: 0, maxWidth: "100%" }}
                >
                  <option value="">{key === "zCol" ? tr("(none — elevation not recorded)") : tr("(choose a column)")}</option>
                  {xyzPending.columns.map((c) => <option key={c} value={c}>{xyzRanges?.[c] ? `${c} (${xyzRanges[c]})` : c}</option>) /* #4247 */}
                  {key === "valueCol" && !xyzPending.batch && !xyzPending.stream && <option value={NO_VALUE}>{tr("(none: positions only)")}</option> /* TASKS.csv #3447 — an electrode or station list */}
                </select>
              </div>
            ))}
            {xyzPending.channels && ( /* TASKS.csv #2395 — each ticked channel its own survey; the ratios from the same stations */
              <div style={{ marginTop: 8 }}>
                <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Import each ticked channel as its own survey:")}</div>
                <div style={{ color: "var(--color-text-faint)", fontSize: "var(--font-size-xs)", marginBottom: 4 }}>{tr("Choose another column under Value to add it here (observed gravity, for example).")}</div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {xyzPending.channels.map((c) => (
                    <label key={c} style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={(xyzPending.channelPick || []).includes(c)} onChange={(e) => setXyzPending((p) => ({ ...p, channelPick: e.target.checked ? [...(p.channelPick || []), c] : (p.channelPick || []).filter((x) => x !== c) }))} aria-label={tr("Import channel {c}", { c })} />{c}</label>
                  ))}
                </div>
                {ratioJobs(radiometricChannels(xyzPending.channels)).length > 0 && (
                  <label style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 4 }}><input type="checkbox" checked={!!xyzPending.channelRatios} onChange={(e) => setXyzPending((p) => ({ ...p, channelRatios: e.target.checked }))} />{tr("Also make the {list} ratio survey(s) from the same stations", { list: ratioJobs(radiometricChannels(xyzPending.channels)).map((r) => r.label).join(" and ") })}</label>
                )}
              </div>
            )}
            {/* TASKS.csv #1583 — a signal-quality floor (a GEM sq column) and an along-line despike */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }} title={tr("Leaves out GEM readings under this signal quality (0-99): dropouts or spikes. The base-station reader already drops those under 50.")}>
              <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{tr("Signal quality")}</span>
              <select value={xyzPending.sqCol || ""} aria-label={tr("Signal quality column")} onChange={(e) => setXyzPending((p) => ({ ...p, sqCol: e.target.value, minQuality: e.target.value ? (p.minQuality || 50) : 0 }))} style={{ ...numInput, width: "auto", flex: 1, minWidth: 0 }}>
                <option value="">{tr("(no quality column)")}</option>
                {xyzPending.columns.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {xyzPending.sqCol && <label style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>{tr("drop under")}<NumberInput min={0} max={99} step={1} value={xyzPending.minQuality ?? 50} aria-label={tr("Drop readings with signal quality under")} onChange={(v) => setXyzPending((p) => ({ ...p, minQuality: v }))} style={{ ...numInput, width: 56 }} /></label>}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5, cursor: "pointer", flexWrap: "wrap" /* #4253 (6) */ }} title={tr("Drops readings over 6 MAD from the median of their 11 line neighbours.")}>
              <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{tr("Despike")}</span>
              <input type="checkbox" checked={!!xyzPending.despike} onChange={(e) => setXyzPending((p) => ({ ...p, despike: e.target.checked }))} />
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", flex: "1 1 160px", minWidth: 0 }}>{tr("drop readings over 6 MAD from their line's running median")}</span>
            </label>
            {xyzPending.thin && !xyzPending.stream && ( /* TASKS.csv #3208 — a big file read whole: how many readings to keep */
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: "var(--font-size-sm)" }} title={tr("Thins the readings: hundreds of thousands slow the 3D view and swell the project. The survey's map stays; a short anomaly can be lost.")}>
                <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{tr("Keep")}</span>
                <select value={xyzPending.thin.keepEvery} aria-label={tr("How many readings to keep")} onChange={(e) => setXyzPending((p) => ({ ...p, thin: { ...p.thin, keepEvery: Number(e.target.value) } }))} style={{ flex: 1, minWidth: 0 }}>
                  {KEEP_CHOICES.map((n) => <option key={n} value={n}>{n === 1 ? tr("Every reading (about {rows} points)", { rows: (xyzPending.thin.total * surveysOf(xyzPending)).toLocaleString() }) : tr("1 in {n} (about {rows} points)", { n, rows: (Math.round(xyzPending.thin.total / n) * surveysOf(xyzPending)).toLocaleString() }) /* #4238: x the surveys */}</option>)}
                </select>
              </label>
            )}
            {xyzPending.stream && ( /* TASKS.csv #1351 — how many readings of the big file to keep */
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: "var(--font-size-sm)" }} title={tr("Thins the readings: hundreds of thousands slow the 3D view and swell the project. The survey's map stays; a short anomaly between them is lost.")}>
                <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{tr("Keep")}</span>
                <select value={xyzPending.stream.keepEvery} aria-label={tr("How many readings to keep")} onChange={(e) => setXyzPending((p) => ({ ...p, stream: { ...p.stream, keepEvery: Number(e.target.value) } }))} style={{ flex: 1, minWidth: 0 }}>
                  {KEEP_CHOICES.map((n) => <option key={n} value={n}>{n === 1 ? tr("Every reading (about {rows} points)", { rows: xyzPending.stream.estimate.toLocaleString() }) : tr("1 in {n} (about {rows} points)", { n, rows: Math.round(xyzPending.stream.estimate / n).toLocaleString() })}</option>)}
                </select>
              </label>
            )}
            {xyzPending.batch && (
              <div style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                <div>{tr("{n} files, about {rows} readings. These columns apply to all of them; the first file is shown.", { n: xyzPending.batch.files.length, rows: xyzPending.batch.estimate.toLocaleString() })}{xyzPending.batch.gpsFiles.length ? ` ${tr("{n} GPS file(s) are used for the surveys named like them.", { n: xyzPending.batch.gpsFiles.length })}` : ""}</div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }} title={tr("Thins the readings: hundreds of thousands slow the 3D view and swell the project. The survey's map stays; a short anomaly between them is lost.")}>
                  <span style={{ color: "var(--color-text-faint)", width: 140, flexShrink: 0 }}>{tr("Keep")}</span>
                  <select value={xyzPending.batch.keepEvery} aria-label={tr("How many readings to keep")} onChange={(e) => setXyzPending((p) => ({ ...p, batch: { ...p.batch, keepEvery: Number(e.target.value) } }))} style={{ flex: 1, minWidth: 0 }}>
                    {KEEP_CHOICES.map((n) => <option key={n} value={n}>{n === 1 ? tr("Every reading (about {rows} points)", { rows: xyzPending.batch.estimate.toLocaleString() }) : tr("1 in {n} (about {rows} points)", { n, rows: Math.round(xyzPending.batch.estimate / n).toLocaleString() })}</option>)}
                  </select>
                </label>
                {xyzPending.batch.timeCol && xyzPending.source !== "csv" && diurnalApplies(xyzPending.valueCol, { instrument: xyzPending.header?.instrument, columns: xyzPending.columns }) /* #1586 */ && (() => { // #1585 — base stations for every day of the batch
                  const plan = batchDiurnalPlan(xyzPending.batch.files.map((f) => f.name), xyzPending.batch.bases, xyzPending.batch.dates); // dates: #4938
                  return (
                    <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid var(--color-border)" }}>
                      <div style={{ color: "var(--color-text)", fontWeight: 600, marginBottom: 2 }}>{tr("Diurnal correction (base station)")}</div>
                      <div style={{ color: "var(--color-text-faint)", lineHeight: 1.4 }}>{tr("Load every day's base-station files (GEM .tbl / .b): each survey file is corrected against its day's base.")}</div>
                      {xyzPending.batch.bases.length > 0 && <div style={{ marginTop: 4 }}>{tr("{n} base file(s) for {days} day(s): {v}", { n: xyzPending.batch.bases.length, days: plan.days.length, v: plan.days.join(", ") })}{plan.basesWithoutDay.length ? ` ${tr("No day could be read from {v}; they are not used.", { v: plan.basesWithoutDay.join(", ") })}` : ""}</div>}
                      {xyzPending.batch.bases.length > 0 && <div style={{ marginTop: 2, color: plan.withoutBase.length ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{plan.withoutBase.length ? tr("No base for {n} of {total} survey files: {v} — they will be imported raw.", { n: plan.withoutBase.length, total: plan.files.length, v: plan.withoutBase.map((f) => (f.date ? f.name : `${f.name} (${tr("day unknown")})`)).join(", ") /* #4938 — no day read, not a missing base */ }) : tr("Every survey file has a base for its day.")}</div>}
                      {xyzPending.batch.bases.length > 0 && plan.conflicts.length > 0 && <div style={{ marginTop: 2, color: "var(--color-warn-text)" }}>{plan.conflicts.map((f) => tr("{name}: the header says {date} but the file name says {nameDate}", { name: f.name, date: f.date, nameDate: f.nameDate })).join("; ")}</div>}{/* #4938 — the header's day is used */}
                      <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} type="button" onClick={() => batchBaseInput.current?.click()}>{xyzPending.batch.bases.length ? tr("Add more base files…") : tr("Load base-station files…")}</button>
                      <input ref={batchBaseInput} type="file" multiple accept=".tbl,.b,.txt,.dat,.csv" style={{ display: "none" }} onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; addBatchBases(fs); }} />
                    </div>
                  );
                })()}
              </div>
            )}
            <DegreesLine state={pickerDegreesState()} epsg={4326} onDegrees={() => { setXyzError(null); setXyzPending((p) => ({ ...p, degrees: "wgs84" })); }} onMetres={() => { setXyzError(null); setXyzPending((p) => ({ ...p, degrees: "metres" })); }} />{/* TASKS.csv #2832, asked: #5611 */}
            {xyzPending.headerEpsg && !geophysSourceEpsg && ( /* TASKS.csv #2832 — said before Import, not only after */
              <div style={{ marginTop: 8, color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>{tr("The file's header names {crs} (EPSG:{epsg}): its X / Y are read in it.", { crs: crsName(xyzPending.headerEpsg) || `EPSG:${xyzPending.headerEpsg}`, epsg: xyzPending.headerEpsg })}</div>
            )}
            {!xyzPending.batch?.gpsFiles.length && !xyzPending.grid && looksLikeLocalGrid(xyzPending.rows, xyzPending.xCol, xyzPending.yCol) && (
              <div style={{ marginTop: 8, padding: "6px 8px", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, color: "var(--color-warn-text)", fontSize: "var(--font-size-sm)" }}>
                {tr("Local grid coordinates: unplaced, they land far from your other data. Place them with the survey's GPS file (stations named like \"9000N 4650E\").")}
                <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} type="button" onClick={() => gridGpsInput.current?.click()}>{tr("Load the GPS file…")}</button>
                <input ref={gridGpsInput} type="file" accept=".txt,.csv,.dat,.gpx,.wpt" style={{ display: "none" }} onChange={(e) => { placeLocalGrid(e.target.files[0]); e.target.value = ""; }} />
              </div>
            )}
            {xyzPending.source !== "csv" && !xyzPending.batch && diurnalApplies(xyzPending.valueCol, { instrument: xyzPending.header?.instrument, columns: xyzPending.columns }) /* #1586 — a magnetics step */ && <DiurnalCorrectionBox key={xyzPending.fileName} pending={xyzPending} setPending={setXyzPending} numInput={numInput} />}
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button className="gs-btn" style={{ flex: 1 }} onClick={() => confirmImportXYZ()} disabled={!!xyzPending.streaming}>
                {xyzPending.streaming ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}{" "}{xyzPending.streaming ? tr("Reading…") : tr("Import")}</button>
              <button className="gs-btn" style={{ width: 90 }} onClick={() => { setXyzPending(nextPick); setXyzError(null); setError(null); /* TASKS.csv #3442 (3) — a cancelled picker's message goes with it, not under the next file's picker */ }}>{tr("Cancel")}</button>
            </div>
          </div>
        )}
            </>) },
            ...(rows.length > 0 ? [
            { key: "colours", label: tr("Colours"), question: tr("How is it coloured?"), body: (<>
            <div style={{ color: "var(--color-text)", marginBottom: 4 }}>{tr("{rows} {v} loaded", { rows: rows.length.toLocaleString() /* #4253 (2) */, v: tr(rows.length === 1 ? "point" : "points") })}</div>
            {manySurveys && ( // #1587 — which survey the legend below edits
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4, marginBottom: 4, fontSize: "var(--font-size-sm)" }}>
                <span style={{ color: "var(--color-text-faint)", flexShrink: 0 }}>{tr("Survey")}</span>
                <select value={legendKey} onChange={(e) => { setLegendSurvey(e.target.value); setIdwSurvey(e.target.value); /* #2562 — one choice for the pane */ }} aria-label={tr("Survey whose legend to edit")} style={{ ...numInput, flex: 1, minWidth: 0 }}>
                  {measuredList.map((s) => <option key={s.key} value={s.key}>{s.key} ({s.count.toLocaleString()}{geophysSurveys[s.key]?.units ? `, ${geophysSurveys[s.key].units}${geophysSurveys[s.key].unitsGuessed ? `, ${tr("assumed")}` : ""}` : ""})</option>)}
                </select>
              </div>
            )}
            {manySurveys && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", marginBottom: 4, lineHeight: 1.4 }}>{tr("Each survey is coloured on its own 2–98 percentile range until its legend below is edited.")}</div>}
            {(manySurveys ? legendRange.min : min) !== null && (
              <div style={{ color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>{tr("Value range: {min} – {max}", { min: (manySurveys ? legendRange.min : min).toLocaleString(), max: (manySurveys ? legendRange.max : max).toLocaleString() })}{manySurveys && geophysSurveys[legendKey]?.units ? ` ${geophysSurveys[legendKey].units}` : ""}</div>
            )}
            {min !== null && (ownLegend ? legendMeta?.min == null && legendMeta?.max == null : geophysPtsMin == null && geophysPtsMax == null) && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", marginTop: 2, lineHeight: 1.4 }}>{tr("Colours span the 2–98 percentile, so a few extreme readings don't wash out the map. Edit a limit to change it.")}</div>/* #1177 */}
            {/* TASKS.csv #122 — same graduated/classed symbology (user-defined class breaks, adjustable
                palette) voxel models already have, reused directly: geophysPtsModel below is shaped
                exactly like a real voxel model ({min,max,colorMode,stops,cells}) so VoxelLegendEditor
                — built generically against that shape, not tied to actual voxel-model objects — works
                unchanged. geophysPtsOnUpdate routes its onUpdate(id, patch) calls to the store fields
                instead of a per-model update, since geophys_pts is one flat layer, not a list. */}
            {min !== null && (() => { // TASKS.csv #1787 — Linear / Log colour scale for a positive survey (log: viridis on log-spaced stops)
              const cur = ownLegend ? { min: legendMeta?.min ?? legendDrawn.min, max: legendMeta?.max ?? legendDrawn.max, stops: legendMeta?.stops || [] } : { min: geophysPtsMin ?? drawnRange.min, max: geophysPtsMax ?? drawnRange.max, stops: geophysPtsStops };
              if (!((manySurveys ? legendRange.min : min) > 0) || !(cur.min > 0 && cur.max > cur.min)) return null;
              const isLog = isLogSpaced(cur.stops), dec = decadesBetween(cur.min, cur.max);
              return (
                <div style={{ marginTop: 6, fontSize: "var(--font-size-sm)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Colour scale")}</span>
                    <select value={isLog ? "log" : "linear"} aria-label={tr("Colour scale of the point survey")} style={{ ...numInput, flex: 1, minWidth: 0 }}
                      onChange={(e) => ptsLegendUpdate("geophys_pts", e.target.value === "log" ? { stops: logViridisStops(cur.min, cur.max), colorMode: "continuous" } : { stops: [] })}>
                      <option value="linear">{tr("Linear")}</option>
                      <option value="log">{tr("Log (each decade the same share of the colours)")}</option>
                    </select>
                  </div>
                  {!isLog && dec >= 2 && <div style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-xs)", marginTop: 3, lineHeight: 1.4 }}>{tr("These values span {d} decades: on a linear scale most points share the lowest colours. A log scale spreads them.", { d: dec.toFixed(1) })}</div>}
                </div>
              );
            })()}
            {min !== null && (
              <VoxelLegendEditor
                key={manySurveys ? legendKey : "all"}
                model={manySurveys
                  ? { id: "geophys_pts", min: legendMeta?.min ?? legendDrawn.min, max: legendMeta?.max ?? legendDrawn.max, colorMode: legendMeta?.colorMode || "continuous", stops: legendMeta?.stops || [], cells: legendRows } // #1587 — this survey's own legend (#3323: also as the only survey)
                  : { id: "geophys_pts", min: geophysPtsMin ?? drawnRange.min, max: geophysPtsMax ?? drawnRange.max, colorMode: geophysPtsColorMode, stops: geophysPtsStops, cells: rows }}
                onUpdate={ptsLegendUpdate} /* #1787 — the same routing, shared with the colour-scale choice */
              />
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button className="gs-btn" style={{ flex: 1 }} onClick={() => goToModule("viewer")}>{tr("View in 3D")}{" "}<ArrowRight size={14} />
              </button>
              <button className="gs-btn gs-btn--danger" style={{ width: 90 }}
                onClick={async () => { if (await askConfirm(tr("Clear all {rows} geophysics point(s)?", { rows: rows.length }))) { replaceLayer("geophys_pts", []); setError(null); setXyzError(null); /* #2871 — no 'Imported 7809 point(s)' left on screen */ } }}
              >
                <Trash2 size={14} />{" "}{tr("Clear")}</button>
            </div>
            </>) },
            { key: "grid", label: tr("Grid"), question: tr("Grid it to a raster?"), body: (<>
              <div style={{ marginTop: 8, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>{/* TASKS.csv #2846 */}
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Method")}</span>
                  <select value={idwMethod} onChange={(e) => setIdwMethod(e.target.value)} style={{ ...numInput, flex: 1, minWidth: 0 }} aria-label={tr("Gridding method")}>
                    <option value="idw">{tr("IDW")}</option><option value="mincurv">{tr("Minimum curvature")}</option><option value="spline">{tr("Spline (Python engine)")}</option>
                  </select>
                </div>
                <div style={{ color: "var(--color-text-secondary)", marginBottom: 8, lineHeight: 1.5 }}>{idwMethod === "mincurv" ? tr("Tensioned minimum curvature, the usual gridder for gravity and magnetic stations: smooth between them, so derivatives show geology, not station pattern. Tension 0.25 is usual.") : idwMethod === "spline" ? tr("Verde's biharmonic spline on block medians, damping chosen by cross-validation, in the Python engine: smooth, slower than minimum curvature on a large survey.") : tr("Inverse-distance grid over the cloud's extent: a quick look at trend and coverage, not a geostatistical grid (no kriging) and not for resource estimation.")}</div>
                {idwShape?.is3D && ( // #1783
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginBottom: 4 }}>{tr("A 3D point cloud: {n} points from {lo} to {hi} m (spread {k}× the cell). A raster flattens depth, so grid one depth slice at a time.", { n: idwShape.n.toLocaleString(), lo: Math.round(idwShape.zMin).toLocaleString(), hi: Math.round(idwShape.zMax).toLocaleString(), k: idwShape.spread.toFixed(0) })}</div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Slice z (m)")}</span>
                      <NumberInput allowEmpty value={idwZ.lo} placeholder={String(idwZAuto ? idwSliceProp.lo : Math.round(idwShape.zMin))} onChange={(v) => setIdwZ((z) => ({ ...z, lo: (v == null ? "" : String(v)) }))} style={{ ...numInput, width: 80 }} aria-label={tr("Lowest elevation of the slice")} />
                      <span style={{ color: "var(--color-text-muted)" }}>{tr("to")}</span>
                      <NumberInput allowEmpty value={idwZ.hi} placeholder={String(idwZAuto ? idwSliceProp.hi : Math.round(idwShape.zMax))} onChange={(v) => setIdwZ((z) => ({ ...z, hi: (v == null ? "" : String(v)) }))} style={{ ...numInput, width: 80 }} aria-label={tr("Highest elevation of the slice")} />
                      <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{tr("{n} points in the slice", { n: idwSlice.length.toLocaleString() })}</span>
                    </div>
                    {idwZAuto && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", marginTop: 4 }}>{/* #3322 */}{idwSliceProp.layered ? tr("Proposed: the level at {z} m, the one with the most points ({n}); the levels are {g} m apart. Type other elevations to grid another slice.", { z: idwSliceProp.z.toLocaleString(), n: idwSliceProp.n.toLocaleString(), g: +idwSliceProp.gap.toFixed(2) }) : tr("Proposed: the {t} m band with the most points. Type other elevations to grid another slice.", { t: idwSliceProp.thickness.toLocaleString() })}</div>}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Cell size")}</span>
                  <NumberInput allowEmpty min={0.1} value={idwCellText} placeholder={String(idwAutoCell)} onChange={(v) => setIdwCellText((v == null ? "" : String(v)))} style={numInput} aria-label={tr("Cell size")} />
                </div>
                {idwSuggest && idwCellText === "" && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{idwSuggest.capped ? tr("Cell {c} m by default: the smallest round cell under 4 million cells ({s} m, a quarter of the median spacing, would be too many).", { c: idwAutoCell, s: idwSuggest.spacingCell }) /* #3322 */ : idwSuggest.basis === "plan density" ? tr("Cell {c} m by default: about the slice's spacing in plan, {s} m ({n} points over {a} km²). The points are stacked in depth, so neighbours don't give it.", { c: idwAutoCell, s: idwSuggest.spacing.toFixed(1), n: idwSuggest.n.toLocaleString(), a: +(idwSuggest.areaM2 / 1e6).toPrecision(2) }) /* #3810 */ : tr("Cell {c} m by default: a quarter to a half of the median spacing ({s} m).", { c: idwAutoCell, s: idwSuggest.spacing.toFixed(1) })}</div>}{/* #2562 */}
                {idwMethod === "idw" && <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }} title={tr("How sharply influence falls off with distance — higher means nearer points dominate more.")}>{tr("Power")}</span>
                  <NumberInput min={0.5} step={0.5} value={idwPower} onChange={(v) => setIdwPower(v)} style={numInput} />
                </div>}
                {idwMethod === "mincurv" && <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>{/* #2846 */}
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }} title={tr("0 is pure minimum curvature (smoothest; overshoots most between stations), 1 a membrane (no overshoot, tent-shaped between stations).")}>{tr("Tension")}</span>
                  <NumberInput min={0} max={1} step={0.05} value={idwTension} onChange={(v) => setIdwTension(v)} style={numInput} aria-label={tr("Tension")} />
                </div>}
                {/* TASKS.csv #538 — which survey, and how far from the data a cell may be */}
                {measuredList.length > 1 && (
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Survey")}</span>
                    <select value={idwKey} onChange={(e) => { setIdwSurvey(e.target.value); setLegendSurvey(e.target.value); /* #2562 */ }} style={{ ...numInput, flex: 1, minWidth: 0 }} aria-label={tr("Survey to grid")}>
                      {measuredList.map((s) => <option key={s.key} value={s.key}>{s.key} ({s.count.toLocaleString()})</option>)}
                    </select>
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }} title={tr("Cells farther than this from every point stay empty, not extrapolated. Default: 1.5× the line spacing (2× station spacing if scattered). 0 = fill all.")}>
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{acrossLabel(tr("Blank > (m)"))}</span>
                  <NumberInput allowEmpty min={0} value={idwBlank} placeholder={idwSuggest ? String(Math.round(idwAutoBlank)) : "none"} onChange={(v) => setIdwBlank((v == null ? "" : String(v)))} style={numInput} aria-label={tr("Blanking distance")} />
                </div>
                {idwSuggest && idwBlank === "" && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{acrossLabel(idwAutoBlank > idwSuggest.distance + 1e-9 ? tr("Default {v} m: 1.5 cells of {c} m (the spacing alone would give {d} m, which leaves most cells empty at this cell size).", { v: Math.round(idwAutoBlank), c: idwCellSize, d: Math.round(idwSuggest.distance) }) /* #3322 */ : idwSuggest.linesEstimated ? tr("Default {v} m: 1.5 × the line spacing, about {spacing} m (estimated from stations {along} m apart: the file has no line column).", { v: Math.round(idwAutoBlank), spacing: Math.round(idwSuggest.spacing), along: +idwSuggest.alongSpacing.toFixed(1) }) /* #3322 */ : idwSuggest.basis === "plan density" ? tr("Default {v} m: twice the slice's spacing in plan, {spacing} m.", { v: Math.round(idwAutoBlank), spacing: idwSuggest.spacing.toFixed(1) }) /* #3810 */ : idwSuggest.basis === "line spacing" ? tr("Default {v} m: 1.5 times the median line spacing, {spacing} m.", { v: Math.round(idwAutoBlank), spacing: idwSuggest.spacing.toFixed(1) }) : tr("Default {v} m: twice the median station spacing, {spacing} m.", { v: Math.round(idwAutoBlank), spacing: idwSuggest.spacing.toFixed(1) }))}</div>}
                {/* TASKS.csv #372 — colour stretch */}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }} title={tr("Percentile clip (default): 2nd-98th percentile, extremes saturate. Equalize: each colour covers as many cells (texture, not value). Linear: min to max.")}>
                  <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Colours")}</span>
                  <select value={idwStretch} onChange={(e) => setIdwStretch(e.target.value)} style={{ ...numInput, flex: 1 }} aria-label={tr("Colour stretch")}>
                    <option value="p2-98">{tr("2-98% percentile clip")}</option>
                    <option value="equalise">{tr("Histogram equalized")}</option>
                    <option value="linear">{tr("Linear min-max")}</option>
                  </select>
                </div>
                {idwBusy && <div role="status" style={{ display: "flex", gap: 6, alignItems: "center", color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", marginBottom: 6 }}><span style={{ flex: 1 }}>{idwBusy}</span>{idwMethod !== "spline" && <button className="gs-btn" type="button" onClick={() => idwCancel.current?.()}>{tr("Cancel")}</button>}</div>}
                <button className="gs-btn gs-btn--primary gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} /* #4070 part 2: the Grid step's one gold primary */
                  disabled={!!idwBusy} data-mcp="grid-run"
                  onClick={async () => {
                    const pts = idwSlice; // #1783 — a 3D cloud: the chosen depth slice
                    if (!pts.length) { setError(tr("No points in that elevation slice.")); return; }
                    // TASKS.csv #2557 — a single traverse became an 80 x 1 'grid' that RTP then filtered as a map
                    if (pointsAlongOneLine(pts, idwCellSize)) { setError(tr("Plot these {n} points as a profile: they lie on one line, and the map filters (RTP, derivatives…) would treat a one-row grid as a map.", { n: pts.length.toLocaleString() })); return; }
                    const sliceTag = idwShape?.is3D ? ` z ${Number.isFinite(idwZLo) ? +idwZLo.toFixed(2) : Math.round(idwShape.zMin)}–${Number.isFinite(idwZHi) ? +idwZHi.toFixed(2) : Math.round(idwShape.zMax)} m` : ""; // #3322 — the proposed slice too
                    const xs = pts.map((r) => r.x), ys = pts.map((r) => r.y);
                    const { xmin, xmax, ymin, ymax } = snappedGridExtent({ xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys) }, idwCellSize); // #2872 — nodes on multiples of the cell, every station inside
                    const gridW = Math.round((xmax - xmin) / idwCellSize), gridH = Math.round((ymax - ymin) / idwCellSize);
                    if (gridW * gridH > 4_000_000) { setError(tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW, gridH })); return; }
                    // (TASKS.csv #3363 measured IDW: its time follows the CELLS, about 10 microseconds each, 11.5 s at 1.2 million. #3444: it now runs in a worker, with progress and Cancel, so no gate)
                    const blank = idwBlank === "" ? idwAutoBlank ?? Infinity : Number(idwBlank) > 0 ? Number(idwBlank) : Infinity; // #538; #3322 — at least 1.5 cells
                    const label = surveyLabel(idwKey); // #2559 — 'file.csv · K_pct' kept its channel ('[^.]+$' took '.csv · K_pct' off)
                    const tag = gridMethodTag(idwMethod, idwTension); // #2846
                    const gName = uniqueName(`${label}${sliceTag} ${tag} ${across(idwCellSize)}${Number.isFinite(blank) ? `, blanked > ${across(Math.round(blank))}` : ""}`, rasters.map((x) => x.name)); // sliceTag: #1783; uniqueName: #2562
                    const pj = beginJob(tr("Grid to raster"), () => idwCancel.current?.()); // TASKS.csv #3953 — closing its project stops the worker
                    try {
                    let raster, how = {};
                    if (idwMethod === "idw") { // TASKS.csv #3444 — in a worker: the window keeps drawing, the rows done are shown, Cancel stops it
                      setIdwBusy(tr("Gridding {n} points by inverse distance…", { n: pts.length.toLocaleString() }));
                      let lastPct = -1;
                      const job = idwGridAsync(pts, { xmin, ymin, xmax, ymax, cellSize: idwCellSize, power: idwPower, maxDistance: blank }, { onProgress: (f) => { const pct = Math.floor(f * 100); if (pct !== lastPct) { lastPct = pct; setIdwBusy(tr("Gridding {n} points by inverse distance: {pct} %", { n: pts.length.toLocaleString(), pct })); } } });
                      idwCancel.current = job.cancel;
                      let res;
                      try { res = await job.promise; } catch (err) { setIdwBusy(null); idwCancel.current = null; setError(failNote("idw", err)); return; }
                      setIdwBusy(null); idwCancel.current = null;
                      if (res.cancelled) { if (!pj.gone) setError({ info: true, text: tr("Cancelled.") }); return; } // TASKS.csv #3963 — said once: the banner says it when the project's close stopped the job
                      raster = gridValuesToRasterInput(res.values, res.gridW, res.gridH, { xmin, ymax, cellSize: idwCellSize, name: gName, stretch: idwStretch });
                    }
                    else { // TASKS.csv #2846 — minimum curvature (here, in JS) or the spline (the Python engine), through Geochem's gridder
                      const gOpts = { cell: idwCellSize, blank, method: idwMethod, tension: idwTension };
                      let res;
                      if (idwMethod === "spline") {
                        const sp = surveySplineRequest(pts, gOpts);
                        if (sp.error) res = sp;
                        else {
                          setIdwBusy(tr("Starting the Python engine…"));
                          const job = await runPfieldsJob(sp.request, { onProgress: (q) => setIdwBusy(q.message || tr("Working…")) });
                          setIdwBusy(null);
                          if (!job.ok) { setError(tr("The spline failed: {message}", { message: job.error })); return; }
                          res = splineFinish(sp.plan, b64ToF32(job.data.values), job.data);
                        }
                      } else {
                        setIdwBusy(tr("Gridding {n} stations by minimum curvature…", { n: pts.length.toLocaleString() }));
                        const job = gridSurveyAsync(pts, gOpts); // a worker: tens of seconds on a large survey
                        idwCancel.current = job.cancel;
                        try { res = await job.promise; } catch (err) { setIdwBusy(null); idwCancel.current = null; setError(failNote("idw", err)); return; }
                        setIdwBusy(null); idwCancel.current = null;
                        if (res.cancelled) { if (!pj.gone) setError({ info: true, text: tr("Cancelled.") }); return; } // TASKS.csv #3963 — said once: the banner says it when the project's close stopped the job
                      }
                      if (res.error === "mincurvCells") { setError(tr("Minimum curvature takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size, or IDW.", { max: MINCURV_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny })); return; }
                      if (res.error === "splineCells") { setError(tr("The spline takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size.", { max: SPLINE_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny })); return; }
                      if (res.error === "cells") { setError(tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW: res.nx, gridH: res.ny })); return; }
                      if (res.error) { setError(tr("Too few points to grid ({n}): at least 3 with a value are needed.", { n: res.n ?? 0 })); return; }
                      raster = gridValuesToRasterInput(res.grid.values, res.grid.nx, res.grid.ny, { xmin: res.bbox[0], ymax: res.bbox[3], cellSize: res.cellM, name: gName, stretch: idwStretch });
                      how = idwMethod === "mincurv" ? { tension: idwTension, iterations: res.iterations } : { damping: res.damping, cvR2: res.cvScore, splinePoints: res.splinePoints, blockM: res.blockM };
                    }
                    // TASKS.csv #2239 (review #2174) — stations with elevations are drawn at THEIR median elevation: a ground-mag grid at z 400 went to the
                    // collars' median (192.55 m, an underground mine level), 207 m under the survey and through the holes. The collar median only when
                    // the points have no z.
                    if (!(await landed(pj))) return; // TASKS.csv #3953 — into the project it started in
                    const ptsZs = pts.map((r) => r.z).filter(Number.isFinite), ptsZ = ptsZs.length ? median(ptsZs) : null;
                    const gridElev = ptsZ != null ? ptsZ : defaultElevation;
                    addRaster({ ...raster, elevation: gridElev, provenance: { tool: idwMethod === "mincurv" ? "Point survey gridding (minimum curvature with tension)" : idwMethod === "spline" ? "Point survey gridding (Verde biharmonic spline on block medians, damping by blocked cross-validation)" : "IDW gridding", survey: idwKey, points: pts.length, cellM: idwCellSize, ...(idwMethod === "idw" ? { power: idwPower } : how) /* #2846 */, blankingM: Number.isFinite(blank) ? Math.round(blank) : null, blankingBasis: idwBlank === "" && idwSuggest ? (idwAutoBlank > idwSuggest.distance + 1e-9 ? `1.5 cells (${idwCellSize} m)` : `1.5x / 2x the median ${idwSuggest.basis} (${idwSuggest.spacing.toFixed(1)} m)`) : "entered" }, surveyMethod: geophysSurveys?.[idwKey]?.method || undefined, units: geophysSurveys?.[idwKey]?.units || undefined /* #2557 */ });
                    const cells = raster.grid.nx * raster.grid.ny;
                    // TASKS.csv #2075 (review #2013, Geophysics) — where the raster is drawn: Woodjam's n = 1 grid went flat at 965 m (the collars' median,
                    // 10 km away) while its ground is 1,062-1,116 m, and nothing said so
                    const where = terrain ? tr(" Draped on the terrain.") : ptsZ != null ? tr(" Drawn flat at {z} m, the stations' median elevation (there is no terrain to drape it on).", { z: Math.round(ptsZ).toLocaleString() }) : tr(" Drawn flat at {z} m ({basis}), not on the ground: there is no terrain. Add one (Maps > Terrain), or set its elevation on its card.", { z: Math.round(defaultElevation).toLocaleString(), basis: drapeAt.source === "collars" ? tr("the collars' median elevation") : drapeAt.source === "model" ? tr("the top of {model}", { model: drapeAt.model }) : drapeAt.source === "samples" ? tr("the surface samples' median elevation") : tr("no elevation known") });
                    const idwArgs = { idwKey, pts: pts.length.toLocaleString(), idwCellSize, valid: raster.grid.valid.toLocaleString(), cells: cells.toLocaleString(), v: Number.isFinite(blank) ? acrossLabel(tr("; cells more than {v} m from any point are left empty", { v: Math.round(blank) })) : "" };
                    // TASKS.csv #2557 — the map filters are for magnetic and gravity grids; a radiometric / EM grid is not told they work on it
                    const group = SURVEY_METHODS[geophysSurveys?.[idwKey]?.method]?.group;
                    const potential = ["mag", "grav"].includes(group) || !geophysSurveys?.[idwKey]?.method;
                    // TASKS.csv #2870 — a gravity grid is not offered RTP (filterBlockedBy): the line names the filters that do work on it
                    const kept = !potential ? acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The map filters are for magnetic and gravity grids."), idwArgs)
                      : group === "grav" ? acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The grid's values are kept, so the raster filters (derivatives, continuation…) work on it."), idwArgs)
                      : acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The grid's values are kept, so the raster filters (RTP, derivatives…) work on it."), idwArgs);
                    // TASKS.csv #2846 — what the method was, and (IDW) what its derivatives show
                    const howText = idwMethod === "mincurv" ? tr(" Minimum curvature, tension {t} ({it} iterations).", { t: idwTension, it: (how.iterations ?? 0).toLocaleString() })
                      : idwMethod === "spline" ? tr(" Spline: fitted to {pts} block median(s) {b} m across; damping {d} chosen by cross-validation, R² {r} on the held-out blocks.", { pts: (how.splinePoints ?? 0).toLocaleString(), b: Math.round(how.blockM ?? idwCellSize), d: how.damping == null ? tr("none") : String(how.damping), r: Number.isFinite(how.cvR2) ? how.cvR2.toFixed(2) : "–" })
                      : potential ? tr(" Derivatives of an IDW grid show the station pattern (a bull's-eye at each station): grid with minimum curvature for derivatives.") : "";
                    setError({ info: true, text: kept + howText + where + (potential ? lineLevelNote(pts, geophysSurveys?.[idwKey]?.units) : "") }); // where: #2075; lines: #5606
                    } finally { pj.end(); } // TASKS.csv #3953
                  }}
                >{tr("Generate raster")}</button>
                {idwShape?.is3D && idwMethod === "idw" && ( // TASKS.csv #3420
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--color-border)" }}>
                    <div style={{ color: "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{tr("Or a grid for every level of the cloud: one IDW grid per window, at this cell size and blanking.")}</div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--color-text-faint)" }}>{tr("Every")}</span>
                      <NumberInput allowEmpty min={0.1} value={levelSet.step} placeholder={levelStepAuto != null ? String(+levelStepAuto.toFixed(2)) : ""} onChange={(t) => setLevelSet((v) => ({ ...v, step: (t == null ? "" : String(t)) }))} style={{ ...numInput, width: 64 }} aria-label={tr("Level thickness")} />
                      <span style={{ color: "var(--color-text-faint)" }}>{tr("m, from")}</span>
                      <NumberInput allowEmpty value={levelSet.lo} placeholder={String(Math.round(idwShape.zMin))} onChange={(t) => setLevelSet((v) => ({ ...v, lo: (t == null ? "" : String(t)) }))} style={{ ...numInput, width: 70 }} aria-label={tr("Lowest elevation of the levels")} />
                      <span style={{ color: "var(--color-text-faint)" }}>{tr("to")}</span>
                      <NumberInput allowEmpty value={levelSet.hi} placeholder={String(Math.round(idwShape.zMax))} onChange={(t) => setLevelSet((v) => ({ ...v, hi: (t == null ? "" : String(t)) }))} style={{ ...numInput, width: 70 }} aria-label={tr("Highest elevation of the levels")} />
                    </div>
                    <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" disabled={!!idwBusy} onClick={makeLevelGrids}>{tr("Generate a grid per level")}</button>
                  </div>
                )}
              </div>
            </>) },
            ] : []),
          ]} />
        {rows.length > 0 && (
          <MoreFold summary={tr("Spatial analysis, values along the holes…")} data-more-points="">
            {/* TASKS.csv #51 — Voronoi/Delaunay tessellation + polygonal declustering, over whatever
                point cloud is currently loaded. Needs >=3 points to be meaningful (see SpatialAnalysis's
                own guard), so only shown once points exist rather than as a separately-gated button. */}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 0, justifyContent: "center" }} onClick={() => setSpatialOpen(true)}>
              <Triangle size={14} />{" "}{tr("Spatial analysis (Voronoi / declustering)…")}</button>
            {/* TASKS.csv #3324 — the survey's value along the holes, as a downhole layer */}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 0, justifyContent: "center", background: holeOpen ? "var(--color-selected-bg)" : undefined }} onClick={() => setHoleOpen((v) => !v)} title={tr("The survey's value along each drillhole (nearest point or inverse-distance mean, within a distance), as a downhole layer for Downhole logs and strip logs.")}>
              <Waypoints size={14} />{" "}{tr("Sample along the drillholes…")}</button>
            {holeOpen && (
              <div style={{ marginTop: 8, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
                {!holeShape?.is3D ? <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", lineHeight: 1.5 }}>{tr("\"{key}\" is a surface survey: only a hole's top passes near it. Sampling along holes is for 3D clouds (inversion models, pseudo-sections as points).", { key: legendKey })}</div> : <>
                  <div style={{ color: "var(--color-text-secondary)", marginBottom: 8, lineHeight: 1.5 }}>{tr("\"{key}\" along each hole: at every step, the nearest point's value within the distance (or the inverse-distance mean). Steps beyond every point stay empty.", { key: legendKey })}</div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Distance (m)")}</span>
                    <NumberInput allowEmpty min={0.1} value={holeOpts.dist} placeholder={holeSuggest ? String(holeSuggest.maxDist) : "25"} onChange={(v) => setHoleOpts((o) => ({ ...o, dist: (v == null ? "" : String(v)) }))} style={numInput} aria-label={tr("Search distance from the hole")} />
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Step (m)")}</span>
                    <NumberInput allowEmpty min={0.1} value={holeOpts.step} placeholder={holeSuggest ? String(holeSuggest.step) : "5"} onChange={(v) => setHoleOpts((o) => ({ ...o, step: (v == null ? "" : String(v)) }))} style={numInput} aria-label={tr("Step down the hole")} />
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <span style={{ color: "var(--color-text-faint)", width: 70, flexShrink: 0 }}>{tr("Value")}</span>
                    <select value={holeOpts.mode} onChange={(e) => setHoleOpts((o) => ({ ...o, mode: e.target.value }))} style={{ ...numInput, flex: 1, minWidth: 0 }} aria-label={tr("Value taken at each step")}>
                      <option value="nearest">{tr("Nearest point")}</option><option value="idw">{tr("Inverse-distance mean")}</option>
                    </select>
                  </div>
                  {holeSuggest && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{holeSuggest.sectionSpacing ? tr("Defaults from the cloud: sections about {l} m apart, so the distance is three quarters of that; the step, a quarter of the {s} m spacing.", { l: Math.round(holeSuggest.sectionSpacing), s: +holeSuggest.spacing.toFixed(1) }) : tr("Defaults from the cloud's spacing ({s} m): a distance of 1.5 spacings and a step of a quarter spacing.", { s: +holeSuggest.spacing.toFixed(1) })}</div>}
                  {metresBlock() && <MetresNote />}
                  <button className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0, justifyContent: "center" }} disabled={holeBusy || !!metresBlock()} onClick={() => sampleSurveyAlongHoles(legendKey)}>{holeBusy ? tr("Sampling…") : tr("Add as a downhole layer")}</button>
                </>}
              </div>
            )}
          </MoreFold>
        )}

        {/* TASKS.csv #321 — SimPEG magnetics/gravity forward modelling and inversion, fed by the survey
            points above (and the terrain below); results land in Voxel / block models.
            TASKS.csv #457 — moved up here, directly under the survey it works on: below Boundaries, as a
            collapsed grey caption, the user could not find it at all. */}
        </>); })()}
        {geoPane === "inversion" && (<>
        <TaskPaneHeader {...titleAndSub(tr("Mag / gravity inversion (SimPEG)"))} icon={RMagnet} tone="model" />
        <InversionPanel numInput={numInput} inPane resultSlot={resultSlot} />

        </>)}
        {geoPane === "dcip" && (<>
        <TaskPaneHeader {...titleAndSub(tr("DC resistivity / IP line (2D, SimPEG)"))} helpId="dcip" icon={RZap} tone="model" />
        <DcipPanel numInput={numInput} resultSlot={resultSlot} />
        </>)}
        {geoPane === "terrain" && (<>
        <TaskPaneHeader title="Terrain (SRTM / DEM)" icon={RMountain} tone="data" />
        {/* TASKS.csv #4070 part 2 (side 2) — one question; Fetch is the gold primary. The source CRS, crop, online source and detail shape the next fetch or
            import, so they sit in Fine-tune; the long explanations are on the Terrain Help page. */}
        <StepPane id="terrain" label={tr("Terrain")} steps={[{ key: "terrain", label: tr("Terrain"), question: tr("Where does the ground come from?"), body: (<>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{/* #5217 B3: the two buttons stack when the pane is narrow */}
          <button className="gs-btn" style={{ flex: "1 1 120px" }} onClick={() => terrainInput.current.click()} disabled={terrainBusy}>
            {terrainBusy && !srtmProgress ? <Loader2 size={14} className="spin" /> : <Mountain size={14} />} {terrainBusy && !srtmProgress ? tr("Reading…") : terrain ? tr("Replace terrain…") : tr("Import SRTM/DEM…")}
          </button>
          <button className="gs-btn gs-btn--primary" style={{ flex: "1 1 120px" }} /* #4070 part 2: the Terrain pane's gold primary; gs-primary-alt: shown instead of the survey pane */
            onClick={openSrtmPicker}
            disabled={terrainBusy}
            title={tr("Pick an area on a map and fetch elevation for it — no manual download needed")}
          >
            {srtmProgress ? <Loader2 size={14} className="spin" /> : <Radio size={14} />} {srtmProgress ? tr("Fetching {done}/{total}…", { done: srtmProgress.done, total: srtmProgress.total }) : tr("Fetch terrain for this area")}
          </button>
        </div>
        <button className="gs-btn gs-btn--block" style={{ marginTop: 6 }} onClick={() => pointsTerrainInput.current.click()} disabled={terrainBusy}
          title={tr("Survey points (CSV, TXT or XYZ: X, Y, elevation) or DXF contours and spot heights, triangulated into a terrain where there is no elevation model")}>
          <Triangle size={14} /> {tr("Terrain from points or contours…")}
        </button>{/* TASKS.csv #894 */}
        <button className="gs-btn gs-btn--block" style={{ marginTop: 6 }} onClick={() => lidarInput.current.click()} disabled={terrainBusy || lidarBusy}
          title={tr("Lidar (LAS, LAZ, COPC) or a scan (PLY): a thinned cloud in StrixViewer; from lidar, a terrain")}>
          <Mountain size={14} /> {tr("Point cloud (LAS / LAZ / PLY)…")}
        </button>{/* TASKS.csv #1994 */}
        <input ref={lidarInput} type="file" accept=".las,.laz,.ply" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) openLidar(f); e.target.value = ""; }} />
        {lidarPending?.info.kind === "PLY" && <PlyImportBox key={lidarPending.file.name + lidarPending.file.size} pending={lidarPending} busy={lidarBusy} onImport={confirmPly} onCancel={() => setLidarPending(null)} />}
        {lidarPending && lidarPending.info.kind !== "PLY" && <LidarImportBox key={lidarPending.file.name + lidarPending.file.size} pending={lidarPending} projectEpsg={lidarPending.epsg} busy={lidarBusy} onImport={confirmLidar} onCancel={() => setLidarPending(null)} btn={pBtn} />}
        {projectZPoints.points.length >= 3 && (
          <button className="gs-btn gs-btn--block" style={{ marginTop: 6 }} onClick={terrainFromProject} disabled={terrainBusy || zCount < 3}
            title={tr("Triangulates the elevations of the project's surface samples and collars, offline. Only as good as those elevations (GPS heights are rough).")}>
            <Triangle size={14} /> {tr("Terrain from this project's samples and collars ({n})", { n: zCount.toLocaleString() })}
          </button>
        )}{/* TASKS.csv #1599 */}
        {projectZPoints.points.length >= 3 && ( /* TASKS.csv #3095 — the points inside a drawn area only */
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", flexWrap: "wrap" }}>
            <button className="gs-btn gs-btn--sm" style={{ flex: "0 0 auto" }} type="button" onClick={() => openProjArea()} title={tr("Build the terrain from the samples and collars inside an area you draw: for a field wider than one grid can resolve")}>{tr("Limit to a drawn area…")}</button>
            {projArea && <span>{tr("Inside {w} × {h} km", { w: ((projArea[2] - projArea[0]) * 111.32 * Math.cos(((projArea[1] + projArea[3]) / 2) * Math.PI / 180)).toFixed(1), h: ((projArea[3] - projArea[1]) * 110.57).toFixed(1) })} <button data-btn-own="" type="button" onClick={() => setProjArea(null)} style={{ background: "none", border: "none", color: "var(--color-accent-dark)", cursor: "pointer", padding: 0, fontSize: "var(--font-size-sm)" }}>{tr("Clear")}</button></span>}
          </div>
        )}
        {projAreaPicker && (
          <BasemapView mode="draw" title={tr("Draw the area to build the terrain over")} lon={srtmSeedLonLat?.lon} lat={srtmSeedLonLat?.lat} initialBboxLonLat={srtmSeedBbox} areaOptions={srtmAreaOptions}
            confirmLabel="Use this area" onClose={() => setProjAreaPicker(false)} onConfirm={(bbox) => { setProjArea(bbox); setProjAreaPicker(false); }} />
        )}
        {projectZPoints.points.length >= 3 && zBoth && ( /* TASKS.csv #3381 */
          <label style={{ display: "flex", flexWrap: "wrap" /* #4294 (8) */, alignItems: "center", gap: 6, marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("From")}
            <select value={zSource} onChange={(e) => setZSource(e.target.value)} aria-label={tr("Elevations the terrain is built from")} style={{ flex: "1 1 200px", minWidth: 0 }}>
              <option value="both">{tr("Samples and collars ({s} + {c})", { s: projectZPoints.samples.toLocaleString(), c: projectZPoints.collars.toLocaleString() })}</option>
              <option value="collars">{tr("Collars only ({c}): surveyed, usually", { c: projectZPoints.collars.toLocaleString() })}</option>
              <option value="samples">{tr("Samples only ({s}): GPS heights are rough", { s: projectZPoints.samples.toLocaleString() })}</option>
            </select>
          </label>
        )}
        {projectZPoints.points.length >= 3 && ( /* TASKS.csv #3338 */
          <label style={{ display: "flex", flexWrap: "wrap" /* #4294 (8): 'm from a point' kept with its box, not a word a line */, alignItems: "center", gap: 6, marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}
            title={tr("Grid cells further than this from every sample or collar are left without ground. Blank: five times their typical spacing, and at least 500 m.")}>
            {tr("Ground reaches at most")}
            <NumberInput allowEmpty min={0} step={50} value={reachText} placeholder={tr("auto")} onChange={(v) => setReachText((v == null ? "" : String(v)))} aria-label={tr("Ground reaches at most (m from a sample or collar)")} wrapStyle={{ flex: "0 0 80px", minWidth: 0 /* #4294 (8): on the wrapper; on the input it made the box 80 px tall */ }} style={{ ...numInput, flex: "0 0 auto" }} />
            <span style={{ whiteSpace: "nowrap" }}>{tr("m from a point")}</span>
          </label>
        )}
        {projectZPoints.collarsOut.length > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>{collarsOutNote(projectZPoints.collarsOut)}</div>}{/* TASKS.csv #2987 */}
        {projectZPoints.points.length >= 3 && ugCollars.ids.size > 0 && ( /* TASKS.csv #3551 */
          <label style={{ display: "block", marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.4 }}
            title={undergroundCollarsText(ugCollars)}>
            {tr("Underground collars ({n}: by hole type, starting upward, or far under a collar nearby)", { n: ugCollars.ids.size.toLocaleString() })}
            <select value={ugMode} onChange={(e) => setUgMode(e.target.value)} style={{ ...numInput, width: "100%", marginTop: 3 }}>
              <option value="out">{tr("Leave them out of the ground")}</option>
              <option value="keep">{tr("Keep them all")}</option>
            </select>
          </label>
        )}
        {projectZPoints.points.length >= 3 && benches.n > 0 && ( /* TASKS.csv #2589 */
          <label style={{ display: "block", marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.4 }}>
            {tr("Where collars stack ({n} collars share a spot with one {dz} m or more higher or lower, up to {max} m)", { n: benches.n.toLocaleString(), dz: BENCH_DZ_M, max: benches.maxDz.toFixed(1) })}
            {/* TASKS.csv #3654 (2) — the choices name no pit (Macpass's stacked collars are mine levels and a hillside); why, in the tooltip */}
            <select value={benchMode} onChange={(e) => setBenchMode(e.target.value)} style={{ ...numInput, width: "100%", marginTop: 3 }} title={tr("Where collars stack, the lowest is the latest pit floor, the highest nearest the original ground. Keep all for mine levels or steep hillsides.")}>
              <option value="all">{tr("Keep them all")}</option>
              <option value="lowest">{tr("Keep the lowest")}</option>
              <option value="highest">{tr("Keep the highest")}</option>
            </select>
          </label>
        )}
        <input ref={pointsTerrainInput} type="file" accept=".csv,.txt,.xyz,.dxf" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importPointsTerrain(f); e.target.value = ""; }} />
        {srtmPickerOpen && (
          <BasemapView
            mode="draw"
            title={tr("Draw the area to fetch terrain for")} // #815
            lon={srtmSeedLonLat?.lon}
            lat={srtmSeedLonLat?.lat}
            initialBboxLonLat={srtmSeedBbox}
            areaOptions={srtmAreaOptions}
            onClose={() => setSrtmPickerOpen(false)}
            onConfirm={runSrtmFetch}
            extraControls={(bbox, { setArea }) => { // TASKS.csv #3251 — the spacing this area gets against the source's own pixel, before the fetch
              if (!bbox) return null;
              const p = planTerrainFetch(bbox, terrainDetail, terrainSource), fits = fetchFits(p.memoryMB, ramGB);
              const coarse = p.effectiveM > 1.5 * p.nativeM;
              const outlined = !!optionForBox(srtmAreaOptions, bbox)?.outline?.length; // #3954
              return (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, marginRight: 10, fontSize: "var(--font-size-sm)", color: "#5a6472" }}>
                  {outlined && <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={clipTerrain} onChange={(e) => setClipTerrain(e.target.checked)} />{tr("Clip to the outline")}</label>}
                  <span title={tr("Nodes {n} m apart; the source's pixels here {s} m (its finest {f} m){tiles}", { n: p.nodeM.toFixed(1), s: p.sourcePixelM.toFixed(1), f: p.nativeM.toFixed(1), tiles: p.tiles ? tr(", {t} tiles, about {mb} MB to download", { t: p.tiles, mb: p.downloadMB }) : "" })}>
                    {tr("≈ {m} m ground detail · {mem} MB", { m: p.effectiveM < 10 ? p.effectiveM.toFixed(1) : Math.round(p.effectiveM), mem: p.memoryMB.toLocaleString() })}</span>
                  {/* TASKS.csv #3504 — the spacing of the grid's nodes at the chosen Terrain detail, beside the area's size: '~44 km × 23 km, nodes ~220 m apart at Standard' */}
                  <span>{tr("nodes ≈ {n} m apart at {level}", { n: p.nodeM < 10 ? p.nodeM.toFixed(1) : Math.round(p.nodeM).toLocaleString(), level: tr(TERRAIN_DETAIL_NAMES[terrainDetail] || "Standard") })}</span>
                  {!fits && <span style={{ color: "var(--color-warn-text)" }}>{tr("over this computer's {max} MB", { max: fetchBudgetMB(ramGB).toLocaleString() })}</span>}
                  {coarse && p.fullSideKm * 1000 < Math.max((bbox[2] - bbox[0]) * 111320 * Math.cos(((bbox[1] + bbox[3]) / 2) * Math.PI / 180), (bbox[3] - bbox[1]) * 110574) && (
                    <button className="gs-btn gs-btn--sm" type="button" onClick={() => setArea(centreBox(bbox, p.fullSideKm * 1000))}
                      title={tr("The source's own {f} m detail at this Terrain detail covers about {km} km across: keep the centre of the drawn area", { f: p.nativeM.toFixed(1), km: p.fullSideKm.toFixed(1) })}>{tr("Full resolution: centre {km} km", { km: p.fullSideKm.toFixed(1) })}</button>
                  )}
                </span>
              );
            }}
          />
        )}
        <input
          ref={terrainInput}
          type="file"
          accept=".tif,.tiff,.grd,.gxf,.ers,.tfw,.tifw,.tiffw,.wld,.xml,.prj,.gi" /* grids: TASKS.csv #4151; .gi: #4277; world files: #4758 */
          multiple
          style={{ display: "none" }}
          onChange={(e) => { const files = e.target.files; importTerrain(files); e.target.value = ""; }}
        />
        {terrainError && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: terrainError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${terrainError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: terrainError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {terrainError.text}<Detail n={terrainError} />{/* TASKS.csv #5214 — a notice-shaped error: its details behind More */}
          </div>
        )}
        {terrain && (
          <div style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => updateTerrain({ visible: terrain.visible === false })} style={{ cursor: "pointer", color: terrain.visible !== false ? "var(--color-accent)" : "var(--color-text-disabled)", flexShrink: 0 }}>
                {terrain.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{terrain.name}</div>
              <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }} title={terrain.source?.nodeM ? tr("Nodes {n} m apart; the source's pixels {s} m", { n: terrain.source.nodeM.toFixed(1), s: Number(terrain.source.sourcePixelM || 0).toFixed(1) }) : undefined}>{terrain.gridW}×{terrain.gridH}{terrain.source?.nodeM ? ` · ${terrain.source.nodeM < 10 ? terrain.source.nodeM.toFixed(1) : Math.round(terrain.source.nodeM)} m` : ""}</span>{/* · m: #3251 */}
              <Trash2 aria-label={tr("Remove terrain \"{name}\"", { name: terrain.name })} title={tr("Remove terrain \"{name}\"", { name: terrain.name })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove the terrain surface \"{name}\"? Any rasters draped on it will fall back to a flat elevation.", { name: terrain.name }))) removeTerrain(); }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
              <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Colour")}</span>
              <input type="color" value={terrainColour(terrain)} onChange={(e) => updateTerrain({ color: e.target.value })} style={{ width: 26, height: 22, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent" }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
              <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Opacity")}</span>
              <input type="range" min={0.1} max={1} step={0.05} value={terrain.opacity ?? 1} onChange={(e) => updateTerrain({ opacity: Number(e.target.value) })} style={{ flex: 1 }} />
            </div>
            {/GEM-15/.test(String(terrain.source?.service || "")) && ( /* TASKS.csv #3950 — for a GEM-15 terrain already fetched; Undo restores the heights (this session) */
              gemOriginal.current.has(terrain.id)
                ? <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 0 }} data-gem-smooth-undo="" onClick={() => { const orig = gemOriginal.current.get(terrain.id); gemOriginal.current.delete(terrain.id); const { stepSmooth: _drop, ...src } = terrain.source || {}; updateTerrain({ elevations: orig, source: src }); setTerrainError({ info: true, text: tr("Smoothing undone.") }); }}>{tr("Undo smoothing")}</button>
                : !terrain.source?.stepSmooth && <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 0 }} data-gem-smooth-run="" onClick={async () => {
                    const { smoothSteps } = await import("../lib/stepSmooth.js");
                    const r = smoothSteps(terrain.elevations, terrain.gridW, terrain.gridH, { nodeM: terrain.source?.nodeM || 15 });
                    if (!r.changed) { setTerrainError({ info: true, text: tr("No steps found: nothing changed.") }); return; }
                    const sm = { changed: r.changed, maxM: +r.maxM.toFixed(2), medianM: +r.medianM.toFixed(2), steps: r.steps };
                    gemOriginal.current.set(terrain.id, terrain.elevations);
                    updateTerrain({ elevations: r.out, source: { ...terrain.source, stepSmooth: sm } });
                    setTerrainError({ info: true, text: stepSmoothNote(sm).trim() });
                  }} title={tr("Feathers straight steps on flat ground. Slopes, ridges and cliffs stay.")}>{tr("Smooth its steps")}</button>
            )}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 0 }} onClick={exportTerrainGeoTIFF} title={tr("Export the merged/processed terrain's elevation grid as a single-band GeoTIFF")}>
              <Download size={14} />{" "}{tr("Export to GeoTIFF…")}</button>
            {/* TASKS.csv #4042 — stream-sediment sites from this DEM: the Survey planner's Stream sites (in Geochem) */}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={() => { goToModule?.("geochem"); requestModuleAction("plan-stream-sites", { tab: "streams" }); }}><MapPin size={14} />{" "}{tr("Plan stream sites…")}</button>
            {/* TASKS.csv #237 — raster derivative: hillshade from the terrain's own elevation grid,
                standard Horn-method slope/aspect shading (same algorithm GDAL/QGIS's own hillshade tools
                use). Lands as an ordinary raster drape, same pipeline as every other raster source. */}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0, background: hillshadeOpen ? "var(--color-selected-bg)" : undefined }} onClick={() => setHillshadeOpen((v) => !v)}>
              <Mountain size={14} />{" "}{tr("Hillshade, slope, aspect…")}</button>
            {hillshadeOpen && (
              <div style={{ marginTop: 6, padding: "8px 9px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                {/* TASKS.csv #797 — which terrain derivative */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Product")}</span>
                  <select value={derivKind} onChange={(e) => setDerivKind(e.target.value)} style={{ ...numInput, width: "auto", flex: 1 }} aria-label={tr("Terrain derivative")}>
                    <option value="hillshade">{tr("Hillshade (one sun)")}</option>
                    <option value="multi">{tr("Multidirectional hillshade")}</option>
                    <option value="slope">{tr("Slope (degrees)")}</option>
                    <option value="aspect">{tr("Aspect (direction the slope faces)")}</option>
                    <option value="curvature">{tr("Curvature (ridges / hollows)")}</option>
                  </select>
                </div>
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6, lineHeight: 1.4 }}>{tr({
                  hillshade: "Lit by one sun: structures parallel to the light direction disappear.",
                  multi: "Lit from 225°, 270°, 315° and 360°, each weighted by the slope's facing (GDAL's multidirectional method): structures at every strike show, useful for lineaments.",
                  slope: "Steepness from the terrain grid: white flat, dark steep (the darkest grey is the 98th percentile).",
                  aspect: "The compass direction each slope faces, as a colour wheel: north red, east yellow-green, south cyan, west blue; flat ground grey.",
                  curvature: "Convex (ridges, spurs) red, concave (hollows, gullies) blue, planar white - from the terrain grid's own spacing, so it sees landforms that size and larger.",
                }[derivKind])}</div>
                {derivKind === "hillshade" && <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }} title={tr("Compass direction the light comes FROM (0=N, 90=E, 180=S, 270=W).")}>{tr("Sun azimuth")}</span>
                  <NumberInput value={hillshadeAzimuth} onChange={(v) => setHillshadeAzimuth((v % 360 + 360) % 360) /* #3926 — wrapped to 0-359 as before, not refused */} style={numInput} />
                </div>}
                {(derivKind === "hillshade" || derivKind === "multi") && <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }} title={tr("Height of the sun above the horizon, in degrees.")}>{tr("Sun altitude")}</span>
                  <NumberInput min={1} max={90} value={hillshadeAltitude} onChange={(v) => setHillshadeAltitude(v)} style={numInput} />
                </div>}
                <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }}
                  onClick={() => {
                    // TASKS.csv #2460 — a hillshade exaggerated by the terrain's own slopes (1x on rugged ground), the factor in its name and message
                    const shade = derivKind === "hillshade" || derivKind === "multi";
                    const zf = shade ? autoZFactor(terrain) : 1, zTag = zf > 1 ? `_x${zf}` : "";
                    const raster = derivKind === "hillshade"
                      ? hillshadeToRasterInput(terrain, { azimuthDeg: hillshadeAzimuth, altitudeDeg: hillshadeAltitude, zFactor: zf, name: `hillshade${zTag}_${terrain.name}` })
                      : terrainDerivativeToRasterInput(terrain, derivKind, { altitudeDeg: hillshadeAltitude, zFactor: zf, name: `${derivKind === "multi" ? "hillshade_multi" : derivKind}${zTag}_${terrain.name}` });
                    const { scale, ...r } = raster;
                    // #1626 — which terrain it was made from, so a replaced terrain can say this one is stale; its unit for the value grid
                    const unit = derivKind === "slope" ? "degrees" : derivKind === "aspect" ? "degrees from grid north" : derivKind === "curvature" ? "1/100 m" : null;
                    const earlier = earlierDerivatives(rasters, terrain); // #1764 — the new one is the one shown
                    earlier.forEach((x) => updateRaster(x.id, { visible: false }));
                    addRaster({ ...r, elevation: defaultElevation, drapeMode: "terrain", terrainDerivative: { kind: derivKind, terrainId: terrain.id ?? null, terrainName: terrain.name || "", unit } });
                    const hid = earlier.length ? " " + tr("{n} earlier derivative(s) of this terrain were hidden so this one shows: {names}. Tick them in the GeoTIFF / GXF list to show them again.", { n: earlier.length, names: earlier.map((x) => x.name).join(", ") }) : "";
                    if (shade && zf > 1) setTerrainError({ info: true, text: tr("Hillshade at {z}× vertical exaggeration, set from this terrain's slopes (its steepest 2 % near 30°): on low relief a true-scale hillshade is flat grey.", { z: zf }) }); // #2460
                    else if (scale) setTerrainError({ info: true, text: derivKind === "slope" ? tr("Slope draped on the terrain: white {min}° or flatter, darkest grey {max}° or steeper (this terrain's 2-98 % range).", { min: +scale.min.toPrecision(2), max: +scale.max.toPrecision(2) }) /* #2460 */ : tr("Curvature draped on the terrain: red convex, blue concave, saturated at ±{max} (1/100 m).", { max: +scale.max.toPrecision(2) }) + (r.grid ? " " + tr("Its values are kept: export them, restyle them, or use them as targeting evidence from the raster's card.") : "") });
                    else setTerrainError(derivKind === "aspect" ? { info: true, text: tr("Aspect on the terrain: the direction each slope faces, clockwise from grid north (red north, yellow-green east, cyan south, blue-magenta west; grey flat).") } : null); // #1626 — the previous product's message was left showing
                    if (hid) setTerrainError((prev) => ({ info: true, text: (prev?.text ? prev.text + " " : "") + hid.trim() })); // #1764
                    setHillshadeOpen(false);
                  }}
                >{tr("Generate")}</button>
              </div>
            )}

            {/* TASKS.csv #237 sub-item (2) — the other half of the original "no raster derivatives
                (contours, hillshade)" finding. Marching squares over the same terrain grid; output
                lands as ordinary BOUNDARY polylines (not a raster) since contours are genuinely
                vector data, and that pipeline already gives them colour, opacity and drape-on-terrain
                for free. One boundary per contour level so individual levels can be styled/hidden. */}
            <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0, background: contourOpen ? "var(--color-selected-bg)" : undefined }} onClick={() => { if (!contourOpen && !contourTyped) { const r = terrainRange(terrain); if (r) setContourInterval(niceContourInterval(r[0], r[1])); } setContourOpen((v) => !v); }}>{/* #2462 — the interval from the relief */}
              <Waypoints size={14} />{" "}{tr("Generate contours…")}</button>
            {contourMsg && ( /* #1759 */
              <div style={{ marginTop: 6, padding: "6px 8px", fontSize: "var(--font-size-sm)", borderRadius: 6, background: typeof contourMsg === "object" && contourMsg.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", color: typeof contourMsg === "object" && contourMsg.info ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{typeof contourMsg === "object" ? contourMsg.text : contourMsg}</div>
            )}
            {contourOpen && (
              <div style={{ marginTop: 6, padding: "8px 9px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }} title={tr("Vertical spacing between contour lines, in the DEM's own elevation units (metres).")}>{tr("Interval (m)")}</span>
                  <NumberInput value={contourInterval} onChange={(v) => { setContourTyped(true); setContourClamped(v < MIN_CONTOUR_INTERVAL ? v : null); setContourInterval(Math.max(MIN_CONTOUR_INTERVAL, v)); } /* #3926 — still raised to the smallest interval, with its note (#2462) */} style={numInput} />
                </div>
                {contourClamped != null && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", margin: "-2px 0 6px" }}>{tr("{v} m was raised to {min} m, the smallest interval.", { v: contourClamped, min: MIN_CONTOUR_INTERVAL })}</div>}{/* #2462 */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }} title={tr("Colour of the contour lines (all levels are one boundary).")}>{tr("Colour")}</span>
                  <input type="color" value={contourColor} onChange={(e) => setContourColor(e.target.value)} style={{ width: 30, height: 20, padding: 0, border: "1px solid var(--color-border-light)", borderRadius: 3, background: "none", cursor: "pointer" }} />
                </div>
                <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }}
                  onClick={() => {
                    setContourMsg(null);
                    const { levels, truncated, min, max } = contourTerrain(terrain, { interval: contourInterval });
                    if (!levels.length) {
                      setContourMsg(tr("No contours generated — the terrain spans {v}–{v2} m, so an interval of {contourInterval} m doesn't cross it anywhere. Try a smaller interval.", { v: Number.isFinite(min) ? min.toFixed(1) : "?", v2: Number.isFinite(max) ? max.toFixed(1) : "?", contourInterval }));
                      return;
                    }
                    // TASKS.csv #1466 (review #1352) — one boundary holding every level (each line at its own height), not one per level: 28
                    // entries for the Silvertip soil terrain flooded the Boundaries list and every area picker. A line that does not close on
                    // itself is flagged open, so area pickers leave it out.
                    const lines = [], closed = [], lineLevels = [];
                    levels.forEach(({ level, polylines }) => polylines.forEach((pl) => {
                      lines.push(pl.map((p) => ({ ...p, z: level })));
                      const a = pl[0], b = pl[pl.length - 1];
                      closed.push(pl.length > 3 && Math.hypot(a.x - b.x, a.y - b.y) < 1e-6);
                      lineLevels.push(level);
                    }));
                    // TASKS.csv #2462 — the same terrain at the same interval again replaces its contours (each repeat added an identical boundary)
                    const same = (boundaries || []).filter((b) => b.contourInterval === contourInterval && b.contourTerrain === terrain.name);
                    same.forEach((b) => removeBoundary(b.id));
                    addBoundary({ contourTerrain: terrain.name, name: tr("{terrain} contours ({interval} m)", { terrain: terrain.name, interval: contourInterval }), polylines: lines, closedFlags: closed, contourLevels: lineLevels, contourInterval: contourInterval, useVertexZ: true, color: contourColor, drapeMode: "flat" }); // contourInterval: #1466, its index contours
                    setContourMsg({ info: true, text: tr(levels.length === 1 ? "Generated {levels} contour level ({contourInterval} m interval) as one boundary.{v2}" : "Generated {levels} contour levels ({contourInterval} m interval) as one boundary.{v2}", { levels: levels.length, contourInterval, v2: truncated ? tr(" Stopped at the 200-level cap — use a larger interval for full coverage.") : "" }) + (same.length ? tr(" It replaces the earlier contours of this terrain at this interval.") : "") }); // #2462
                    setContourOpen(false);
                  }}
                >{tr("Generate")}</button>
              </div>
            )}
          </div>
        )}
        </>) }]}
          fineTune={<AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="terrain" changes={changedOf([["DEM source CRS", demSourceEpsg, ""], ["Crop to the drillholes +", `${demCrop}|${demCropBuffer}`, "true|2000"], ["Online source", terrainSource, DEFAULT_TERRAIN_SOURCE], ["Smooth GEM-15's steps on flat ground", gemSmooth, false], ["Terrain detail", terrainDetail, 200]])}>
        {/* TASKS.csv #419 — for a DEM with no CRS tag or a wrong one */}
        <SourceCrsField
          label={tr("DEM source CRS")} value={demSourceEpsg} onChange={(c) => setDemSourceEpsg(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project) /* #2684 */}
          defaultText={tr("From the file's own CRS tag")}
          title={tr("Leave it on the file's tag; change it for a DEM with none or a wrong one (BC TRIM: BC Albers; CDEM: NAD83(CSRS) lon/lat).")}
        />
        {(collars || []).length > 0 && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={tr("Reads only each DEM tile's part around the drillholes, at the terrain grid's resolution: less memory, finer cells. Untick to import whole tiles.")}>
            <input type="checkbox" checked={demCrop} onChange={(e) => setDemCrop(e.target.checked)} />{" "}{tr("Crop to the drillholes +")}<NumberInput allowEmpty min={1000} step={500} value={demCropBuffer} onChange={(v) => setDemCropBuffer((v == null ? "" : String(v)))} style={{ ...numInput, width: 70, flex: "none" }} aria-label={tr("Crop buffer in metres")} /> m
          </label>
        )}
        {/* TASKS.csv #814 — online elevation model */}
        <div style={{ display: "flex", flexWrap: "wrap" /* #4294 (8) */, alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
          <span style={{ flexShrink: 0 }}>{tr("Online source")}</span>
          <select value={terrainSource} onChange={(e) => setTerrainSource(e.target.value)} style={{ ...numInput, width: "auto", flex: "1 1 200px" }} aria-label={tr("Online source")}
            title={tr("Copernicus GLO-30 (default): global ≈ 30 m, with forest. AWS Terrain Tiles: to ≈ 5 m, checked for cones. NRCan MRDEM-30: bare earth; HRDEM: 1 m lidar.")}>
            <option value="copernicus">{tr("Copernicus GLO-30 (≈ 30 m)")}</option>{/* TASKS.csv #3882 — the default, so first */}
            <option value="aws">{tr("AWS Terrain Tiles (SRTM / CDEM blend)")}</option>
            <option value="mrdem" disabled={outsideCanada && terrainSource !== "mrdem"}>{tr("NRCan MRDEM-30 (Canada, bare earth)")}</option>{/* TASKS.csv #815; disabled outside Canada: #2465 */}
            <option value="hrdem" disabled={outsideCanada && terrainSource !== "hrdem"}>{tr("NRCan HRDEM lidar (Canada, where flown)")}</option>
            <option value="gem15">{tr("Google GEM-15 (15 m, bare earth)")}</option>{/* TASKS.csv #3721 — experimental; gaps filled from GLO-30 and said */}
            <option value="gem15dsm">{tr("Google GEM-15 surface (15 m, trees and buildings)")}</option>
          </select>
        </div>
        {terrainSource === "gem15dsm" && <div data-gem-surface-note="" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", margin: "-2px 0 6px", lineHeight: 1.4 }}>{tr("Trees, buildings, cut blocks and flat snow or ice show as steps. GEM-15 bare earth has the same 15 m.")}</div>}{/* TASKS.csv #3946 */}
        {(terrainSource === "gem15" || terrainSource === "gem15dsm") && ( /* TASKS.csv #3950 — off by default */
          <label data-gem-smooth="" style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("Feathers straight steps on flat ground. Slopes, ridges and cliffs stay.")}>
            <input type="checkbox" checked={gemSmooth} onChange={(e) => setGemSmooth(e.target.checked)} />{tr("Smooth GEM-15's steps on flat ground")}
          </label>
        )}
        {/* TASKS.csv #796 — terrain detail */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
          <span style={{ flexShrink: 0 }}>{tr("Terrain detail")}</span>
          <select value={terrainDetail} onChange={(e) => setTerrainDetail(Number(e.target.value))} style={{ ...numInput, width: "auto", flex: 1 }} aria-label={tr("Terrain detail")}
            title={tr("Nodes along the terrain's longer side, for the next fetch or import. High and Very high are adaptive: more triangles where the ground is rough.")}>
            <option value={200}>{tr("Standard (200 nodes)")}</option>
            <option value={513}>{tr("High (513 nodes)")}</option>
            <option value={1025}>{tr("Very high (1,025 nodes)")}</option>
            <option value={2049}>{tr("Full (2,049 nodes)")}</option>{/* TASKS.csv #3251 — the fetch reads tiles to match (srtmFetch tileBudget) */}
          </select>
        </div>
        {terrainDetail > 200 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6, lineHeight: 1.4 }}>{tr("Finer ground for the next fetch or import: about {mb} MB in memory, {mb2} MB in the project file, up to a second to build.", { mb: terrainDetail > 1500 ? 40 : terrainDetail > 600 ? 9 : 2, mb2: terrainDetail > 1500 ? 22 : terrainDetail > 600 ? 6 : 1.5 })}</div>}
          </AdvancedFold>} />

        </>)}
        {geoPane === "boundaries" && (<>
        <TaskPaneHeader title="Boundaries" icon={RShapes} tone="data" />
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Boundaries (.ply / DXF / shapefile / GeoPackage)")}<InfoButton title={tr("Boundaries")} text={tr("Import boundaries (property lines, claims, grid extents) as 3D polylines: .ply, DXF, shapefile, GeoPackage, KML/KMZ, GPX, GeoJSON. A stated CRS is reprojected to the project's ({v}); none (or .ply, DXF) is taken as the project's: check where it lies.", { v: project?.crsSet === false ? tr("not chosen yet") : project?.epsg ?? "?" } /* #2289 */)} />
        </div>
        <SourceCrsField /* TASKS.csv #2684 — over the file's own CRS (.prj / GeoPackage); places a .ply / .dxf, which states none */
          value={boundarySource} onChange={(c) => setBoundarySource(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project)}
          defaultText={tr("From the file (.prj / GeoPackage), else the project CRS")}
          title={tr("Change it only for a missing or wrong .prj, or a .ply / .dxf on a mine grid. KML, GPX and GeoJSON are lon/lat.")}
        />
        <button className="gs-btn gs-btn--block" onClick={() => boundaryInput.current.click()}>
          <Waypoints size={14} />{" "}{tr("Import boundary (.ply / .dxf / .zip / .shp / .gpkg / .kml / .gpx / .geojson)…")}</button>
        <input
          ref={boundaryInput}
          type="file"
          accept=".ply,.dxf,.zip,.shp,.prj,.dbf,.shx,.cpg,.gpkg,.kml,.kmz,.gpx,.geojson,.json" /* .prj .dbf .shx .cpg: #2121 */
          multiple
          style={{ display: "none" }}
          onChange={(e) => { importBoundaries(e.target.files); e.target.value = ""; }}
        />
        {boundaryError && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: boundaryError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${boundaryError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: boundaryError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {boundaryError.text}<Detail n={boundaryError} />
          </div>
        )}
        {nonClaimBoundaries.map((b) => (
          <div key={b.id} style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => updateBoundary(b.id, { visible: b.visible === false })} style={{ cursor: "pointer", color: b.visible !== false ? "var(--color-accent)" : "var(--color-text-disabled)", flexShrink: 0 }}>
                {b.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</div>
              <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }} title={b.partNames?.some(Boolean) ? b.partNames.filter(Boolean).join(", ") : undefined}>{tr("{v} part(s)", { v: b.polylines?.length || 0 })}</span>
              {polylinesBox(b.polylines) && <Crosshair role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Zoom the plan to \"{name}\"", { name: b.name })} title={tr("Zoom the plan to \"{name}\"", { name: b.name })} onClick={() => requestPlanZoom(polylinesBox(b.polylines))} />}{/* TASKS.csv #2657 */}
              <Trash2 aria-label={tr("Remove boundary \"{name}\"", { name: b.name })} title={tr("Remove boundary \"{name}\"", { name: b.name })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: b.name }))) removeBoundary(b.id); }} />
            </div>
            {b.attributes?.length > 0 && ( /* TASKS.csv #3478 — the source's attributes, as a claim keeps them: the columns, and the first feature's values */
              <div style={{ marginTop: 4, color: "var(--color-text-faint)", fontSize: "var(--font-size-sm)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                title={b.attributes.slice(0, 12).map((a, i) => `${i + 1}: ${Object.entries(a || {}).slice(0, 12).map(([k, v]) => `${k}=${v}`).join(", ")}`).join("\n")}>
                {tr("{n} feature(s); attributes: {cols}", { n: b.attributes.length.toLocaleString(), cols: [...new Set(b.attributes.flatMap((a) => Object.keys(a || {})))].slice(0, 6).join(", ") })}
              </div>
            )}
            {isAreaBoundary(b) && (() => { // TASKS.csv #3469 — a closed boundary has an area too, as a claim does (on the ground where the grid's scale factor matters, #3468)
              const cp = closedPartsOf(b), ga = groundArea(boundaryAreaHectares(cp.polylines), cp.polylines, project?.crsSet !== false ? project?.epsg : null), f = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }); // #3827 — only the parts the file closed are areas
              return <div style={{ marginTop: 4, color: "var(--color-text-faint)", fontSize: "var(--font-size-sm)" }}>{ga.groundHa != null && f(ga.groundHa) !== f(ga.gridHa) /* TASKS.csv #3837 (5) — one figure when the two agree at this precision */ ? tr("Area {v} ha on the ground ({g} ha on the map grid)", { v: f(ga.groundHa), g: f(ga.gridHa) }) : tr("Area {v} ha", { v: f(ga.gridHa) })}{cp.open > 0 ? " · " + tr("{n} open line(s) not counted", { n: cp.open }) : ""}</div>;
            })()}
            {b.partNames?.some(Boolean) && ( /* TASKS.csv #2673 — the parts' names as labels in the 3D view (hovering a part names it anyway) */
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5, cursor: "pointer", color: "var(--color-text-caption)", fontSize: "var(--font-size-sm)" }}>
                <input type="checkbox" checked={!!b.partLabels} onChange={(e) => updateBoundary(b.id, { partLabels: e.target.checked })} />{tr("Label the parts (3D view and Maps plan)")}
              </label>
            )}
            {b.partNames?.some(Boolean) && ( /* TASKS.csv #1767 — the parts' own names, from the file */
              <div style={{ marginTop: 5, color: "var(--color-text-caption)", fontSize: "var(--font-size-sm)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={[...new Set(b.partNames.filter(Boolean))].join(", ")}>{tr("Parts: {names}", { names: [...new Set(b.partNames.filter(Boolean))].join(", ") })}</div>
            )}
            {b.useVertexZ ? ( /* TASKS.csv #1630 — a contour set is drawn at its own levels: 'Drape' and 'Elev. 0' did nothing */
              <div style={{ marginTop: 7, color: "var(--color-text-caption)" }}>{tr("Drawn at its own levels (each contour at its elevation).")}</div>
            ) : (<>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, cursor: terrain ? "pointer" : "default", opacity: terrain ? 1 : 0.45 }}>
              <input type="checkbox" checked={b.drapeMode === "terrain"} disabled={!terrain}
                onChange={(e) => updateBoundary(b.id, { drapeMode: e.target.checked ? "terrain" : "flat" })} />
              <span style={{ color: "var(--color-text-caption)" }}>{tr("Drape on terrain{v}", { v: !terrain ? tr(" (import a DEM in Terrain first)") : "" })}</span>
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, opacity: b.drapeMode === "terrain" ? 0.4 : 1 }}>
              <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Elev.")}</span>
              <NumberInput value={Math.round(b.elevation * 10) / 10 /* #4290 (10): 558.5 showed 559 */} disabled={b.drapeMode === "terrain"} onChange={(v) => updateBoundary(b.id, { elevation: v })} style={numInput} />
            </div>
            </>)}
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
              <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Colour")}</span>
              <input type="color" value={b.color || "#e2a63c"} onChange={(e) => updateBoundary(b.id, { color: e.target.value })} style={{ width: 26, height: 22, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent" }} />
            </div>
            <LineWidthSelect value={b.lineWidth} onChange={(lineWidth) => updateBoundary(b.id, { lineWidth })} />{/* #5230 */}
            {(b.contourLevels || []).length > 0 && ( /* TASKS.csv #1466 / #1622 — a contour layer's labels in the 3D View */
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, cursor: "pointer" }}
                title={tr("Labels the index contours in StrixViewer and on the Maps plan (every fifth of a regular series, every chosen level); the others are drawn fainter.")}>
                <input type="checkbox" checked={b.contourLabels !== false} onChange={(e) => updateBoundary(b.id, { contourLabels: e.target.checked })} />
                <span style={{ color: "var(--color-text-caption)" }}>{tr("Label index contours")}</span>
              </label>
            )}
          </div>
        ))}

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
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Web layers (WMS / WFS)")}<InfoButton title={tr("Web layers")} text={tr("Add a layer from an OGC service URL, as in QGIS: a WMS layer (bedrock geology, airborne mag) as a raster drape, a WFS layer (claims) as a Map layer or boundary lines.")} />
        </div>
        <button className="gs-btn gs-btn--block" onClick={async () => {
          // #615 — a web map is fetched for wherever the project CRS puts the data: choose it first when it never was
          if (project?.crsSet === false) { if (await ensureProjectCrs(project, tr("Web map layers are downloaded for the place your coordinates point to, so the project needs its coordinate system first."))) setWebLayerModalOpen(true); return; }
          setWebLayerDefaultBbox(await defaultSrtmBboxLonLat()); setWebAreaOptions(await buildFetchAreas()); setWebLayerModalOpen(true); // #3954
        }}>
          <Globe size={14} />{" "}{tr("Add web layer (WMS / WFS)…")}</button>
        {/* TASKS.csv #2005 — Macrostrat's world geologic map (CC BY 4.0) for the project area, and the units at its centre */}
        <button className="gs-btn gs-btn--block" onClick={openMacrostrat /* #3287 — shared with the Maps ribbon's button */} title={tr("Macrostrat's compilation of geologic maps (CC BY 4.0) for the project area, and the map units at its centre with their original maps")}>
          <Globe size={14} />{" "}{tr("Macrostrat geology…")}</button>
        {macrostratOpen && <React.Suspense fallback={null}><MacrostratModal onClose={() => setMacrostratOpen(false)} addRaster={addRaster} addMapLayer={addMapLayer} /* #2012 */ projectEpsg={project?.epsg} bboxLonLat={webLayerDefaultBbox} areaOptions={webAreaOptions} /* #3954 */ /></React.Suspense>}

        </>)}
        {geoPane === "claims" && (<>
        <TaskPaneHeader title="Mineral claims / tenure" icon={RFlag} tone="data" />
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Mineral claims / tenure")}<InfoButton title={tr("Mineral claims / tenure")} text={tr("Import claims (.ply, DXF, shapefile, GeoPackage, KML/KMZ, GPX, GeoJSON), one per feature: tenure number, status, expiry, area; status sets the colour. A stated CRS is reprojected; none (or .ply, DXF) is taken as the project's: check where it lies.")} />
        </div>
        <SourceCrsField /* TASKS.csv #2684 — over the file's own CRS (.prj / GeoPackage); places a .ply / .dxf, which states none */
          value={boundarySource} onChange={(c) => setBoundarySource(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project)}
          defaultText={tr("From the file (.prj / GeoPackage), else the project CRS")}
          title={tr("Change it only for a missing or wrong .prj, or a .ply / .dxf on a mine grid. KML, GPX and GeoJSON are lon/lat.")}
        />
        <button className="gs-btn gs-btn--block" onClick={() => claimInput.current.click()}>
          <Flag size={14} />{" "}{tr("Import claim boundary (.ply / .dxf / .zip / .shp / .gpkg / .kml / .gpx / .geojson)…")}</button>
        <input
          ref={claimInput}
          type="file"
          accept=".ply,.dxf,.zip,.shp,.prj,.dbf,.shx,.cpg,.gpkg,.kml,.kmz,.gpx,.geojson,.json" /* .prj .dbf .shx .cpg: #2121 */
          multiple
          style={{ display: "none" }}
          onChange={(e) => { importClaims(e.target.files); e.target.value = ""; }}
        />
        {claimMsg && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: claimMsg.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${claimMsg.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: claimMsg.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {claimMsg.text}<Detail n={claimMsg} />
          </div>
        )}
        {claims.length === 0 && (
          <div style={{ marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("No claims imported yet.")}</div>
        )}
        {claims.map((c) => (
          <div key={c.id} style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => updateBoundary(c.id, { visible: c.visible === false })} style={{ cursor: "pointer", color: c.visible !== false ? (c.color || "#3ca65e") : "var(--color-text-disabled)", flexShrink: 0 }}>
                {c.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
              </div>
              <input
                value={c.name} onChange={(e) => updateBoundary(c.id, { name: e.target.value })}
                style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", color: "var(--color-text)", fontSize: "var(--font-size-base)", padding: 0 }}
              />
              {polylinesBox(c.polylines) && <Crosshair role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Zoom the plan to \"{name}\"", { name: c.name })} title={tr("Zoom the plan to \"{name}\"", { name: c.name })} onClick={() => requestPlanZoom(polylinesBox(c.polylines))} />}{/* TASKS.csv #2657 */}
              <Trash2 aria-label={tr("Remove claim \"{name}\"", { name: c.name })} title={tr("Remove claim \"{name}\"", { name: c.name })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove claim \"{name}\"?", { name: c.name }))) removeBoundary(c.id); }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
              <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Tenure #")}</span>
              <input value={c.tenureNumber || ""} placeholder={tr("e.g. the tenure or tenement number")} /* #2465 — not a BC-style number everywhere */ onChange={(e) => updateBoundary(c.id, { tenureNumber: e.target.value })} style={{ ...numInput, flex: 1 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
              <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Status")}</span>
              <select
                value={c.status || "active"}
                onChange={(e) => updateBoundary(c.id, { status: e.target.value, color: claimStatusColor(e.target.value) })}
                style={{ ...numInput, flex: 1 }}
              >
                <option value="active">{tr("Active")}</option>
                <option value="pending">{tr("Pending")}</option>
                <option value="expired">{tr("Expired")}</option>
              </select>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
              <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Expiry")}</span>
              <input type="date" value={c.expiryDate || ""} onChange={(e) => updateBoundary(c.id, { expiryDate: e.target.value })} style={{ ...numInput, flex: 1 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: "var(--font-size-sm)", color: "var(--color-text-faint)" }}>
              <span style={{ width: 60, flexShrink: 0 }}>{tr("Area")}</span>
              <span>{(() => { // #3468 — the grid area, and the ground area where the scale factor makes them differ
                const cp = closedPartsOf(c), ga = groundArea(boundaryAreaHectares(cp.polylines), cp.polylines, project?.crsSet !== false ? project?.epsg : null), f = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
                return ga.groundHa != null && f(ga.groundHa) !== f(ga.gridHa) /* #3837 (5) */ ? tr("{v} ha on the ground ({g} ha on the map grid)", { v: f(ga.groundHa), g: f(ga.gridHa) }) : tr("{v} ha", { v: f(ga.gridHa) });
              })()}</span>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, cursor: terrain ? "pointer" : "default", opacity: terrain ? 1 : 0.45 }}>
              <input type="checkbox" checked={c.drapeMode === "terrain"} disabled={!terrain}
                onChange={(e) => updateBoundary(c.id, { drapeMode: e.target.checked ? "terrain" : "flat" })} />
              <span style={{ color: "var(--color-text-caption)" }}>{tr("Drape on terrain{v}", { v: !terrain ? tr(" (import a DEM in Terrain first)") : "" })}</span>
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, opacity: c.drapeMode === "terrain" ? 0.4 : 1 }}>
              <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Elev.")}</span>
              <NumberInput value={Math.round(c.elevation * 10) / 10 /* #4290 (10) */} disabled={c.drapeMode === "terrain"} onChange={(v) => updateBoundary(c.id, { elevation: v })} style={{ ...numInput, flex: 1 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
              <span style={{ color: "var(--color-text-faint)", width: 60, flexShrink: 0 }}>{tr("Colour")}</span>
              <input type="color" value={c.color || claimStatusColor(c.status)} onChange={(e) => updateBoundary(c.id, { color: e.target.value })} style={{ width: 26, height: 22, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent" }} />
            </div>
          </div>
        ))}

        {/* User question: "do you think we can increase the 100,000 3d budget? Is it gonna make GeoStrix
            crash?" — this budget (voxel.js's MAX_CELLS) was picked from THIS DEV SANDBOX's own render
            timing (no real GPU here, so it's a conservative guess, not a hard technical ceiling on
            Matt's actual machine) — see voxel.js's header comment. #1074: it CAN run out of memory
            (~0.4 GB per million cells, #661), so it stops at MAX_BLOCK_MODEL_BUDGET (2 million).
            Made adjustable here so Matt can raise
            it and see how his own hardware handles it, applies to both the OMF and UBC import sections
            below (both already accepted a maxCells parameter, just previously always the same
            hardcoded default). */}
        </>)}
        {geoPane === "em" && (<>{/* TASKS.csv #3400 — EM: which kind of EM survey, each with its help page */}
          <TaskPaneHeader title="Electromagnetic surveys (EM)" icon={Radio} tone="data" onClose={() => setGeoPane(null)} />
          {/* TASKS.csv #4070 part 2 (side 2) — one question; the intro and each kind's line cut short (the ? beside each opens its Help page) */}
          <StepPane id="em" label={tr("EM")} steps={[{ key: "kind", label: tr("EM"), question: tr("Which kind of EM survey?"), body: [
            { label: tr("TEM line data: channels, decays, decay constant…"), text: tr("Along lines (SkyTEM, Workbench, .xyz, CSV): decays and decay constant."), go: () => setGeoPane("tem"), help: "tem-lines" }, // #1986 step 1
            { label: tr("Borehole EM…"), text: tr("Channels down a hole and the decay at a depth."), go: () => setGeoPane("bhem"), help: "borehole-em" }, // #4064
            { label: tr("FDEM 1D: ground loop-loop (DUALEM, GEM-2)…"), text: tr("Conductivity with depth under each sounding (1D)."), go: () => setGeoPane("fdem"), help: "fdem-1d" },
            { label: tr("TEM: one channel as points…"), text: tr("One channel in a table, as a point survey."), go: () => { setMethodHint("tem"); setGeoPane("points"); }, help: "point-survey" },
          ].map((o) => (
            <div key={o.help} style={{ padding: "8px 10px", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 8, background: "var(--color-bg)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button className="gs-btn gs-btn--block" style={{ flex: 1, minWidth: 0, marginBottom: 0 }} type="button" onClick={o.go}>{o.label}</button>
                <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" onClick={() => openHelp(o.help)} aria-label={tr("Help: {name}", { name: o.label })} title={tr("Help for this tool (F1, works offline)")}>?</button>
              </div>
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45, marginTop: 5 }}>{o.text}</div>
            </div>
          ))}]} />
        </>)}
        {geoPane === "mt" && (<Suspense fallback={null}><MtSoundingsPane layers={layers} setLayers={setLayers} geophysSurveys={geophysSurveys} updateGeophysSurvey={updateGeophysSurvey} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} pendingFiles={mtDrop} onPendingDone={() => setMtDrop(null)} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1989 */}
        {geoPane === "tem" && (<Suspense fallback={null}><TemPane setLayers={setLayers} updateGeophysSurvey={updateGeophysSurvey} addRaster={addRaster} addBoundary={addBoundary} rasters={rasters} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1986 step 1 */}
        {geoPane === "bhem" && (<Suspense fallback={null}><BoreholeEmPane collars={collars} customLayers={customLayers} setCustomLayers={setCustomLayers} pendingFiles={bhemDrop} onPendingDone={() => setBhemDrop(null)} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #4064 */}
        {geoPane === "fdem" && (<Suspense fallback={null}><FdemPane layers={layers} setLayers={setLayers} geophysSurveys={geophysSurveys} updateGeophysSurvey={updateGeophysSurvey} project={project} setEpsg={setEpsg} projectIsEmpty={projectIsEmpty} pendingFiles={fdemDrop} onPendingDone={() => setFdemDrop(null)} onClose={() => setGeoPane(null)} /></Suspense>)}{/* TASKS.csv #1986 */}
        {geoPane === "logs" && (<Suspense fallback={null}><DownholeLogsPane layers={layers} customLayers={customLayers} assays={assays} assayElements={assayElements} onClose={() => setGeoPane(null)} onEstimate={() => goToModule("modelling")} /></Suspense>)}{/* TASKS.csv #1425 */}
        {geoPane === "budget" && (<>
        <TaskPaneHeader title="3D view cell budget" icon={RSettings2} tone="view" />
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5, marginTop: 10 }}>{tr("This limits block models only (OMF and UBC imports). Point surveys and rasters are not cut down by it.")}</div>{/* TASKS.csv #3442 (7) */}
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>{tr("3D view cell budget")}<InfoButton title={tr("3D view cell budget")} text={tr("A large OMF / UBC block model is averaged down to this many cells for the 3D view. Higher: more detail, slower, about 0.4 GB per million cells (up to {max}). New imports only; kept on this computer.", { max: MAX_BLOCK_MODEL_BUDGET.toLocaleString() })} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
          <NumberInput
            allowEmpty min={MIN_CELL_BUDGET} max={MAX_BLOCK_MODEL_BUDGET} step={10000}
            value={voxelCellBudget ?? MAX_CELLS}
            onChange={(v) => setVoxelCellBudget(v)} // #3926 — empty: the default, as before; outside the limits: refused with a plain line (was clamped silently on leaving the box, #1074)
            style={{ ...numInput, width: 100 }}
          />
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{tr("cells (default {MAX_CELLS})", { MAX_CELLS: MAX_CELLS.toLocaleString() })}</span>
          {voxelCellBudget != null && (
            <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setVoxelCellBudget(null)} style={{ cursor: "pointer", color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)", marginLeft: "auto" }}>{tr("Reset to default")}</span>
          )}
        </div>
        {/* TASKS.csv #2969 — what the number costs and what it does, where it is set (the pane said only 'cells (default 100,000)') */}
        <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", lineHeight: 1.45, marginBottom: 12 }}>{tr("A model of {cells} cells takes about {gb} GB while open. Larger models are merged into bigger blocks on import; the message says how much.", { cells: clampCellBudget(voxelCellBudget ?? MAX_CELLS).toLocaleString(), gb: (clampCellBudget(voxelCellBudget ?? MAX_CELLS) * 0.4e-6).toFixed(2) })}</div>

        </>)}
        {geoPane === "omf" && (<>
        <TaskPaneHeader title="Open Mining Format (.omf)" icon={RPackage} tone="data" />
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Open Mining Format (.omf)")}<InfoButton title={tr("Open Mining Format (.omf)")} text={tr("Import an .omf project (Geosoft, Leapfrog and others): point sets, line sets, surfaces and block models, each shown its own way. OMF v1 only; v2 files are reported.")} />
        </div>
        {/* TASKS.csv #1596 — keep the native cells where the holes are instead of coarsening the whole district */}
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", marginBottom: 6, flexWrap: "wrap", color: collars.length ? "var(--color-text)" : "var(--color-text-muted)" }}
          title={tr("A block model over the cell budget is coarsened to fit. Cropping it to the drilled area first keeps its own cell size there.")}>
          <input type="checkbox" checked={omfCrop.on && collars.length > 0} disabled={!collars.length} onChange={(e) => setOmfCrop((p) => ({ ...p, on: e.target.checked }))} />
          {tr("Crop block models to the drillholes +")}
          <NumberInput allowEmpty min={0} step={100} value={omfCrop.buffer} onChange={(v) => setOmfCrop((p) => ({ ...p, buffer: (v == null ? "" : String(v)) }))} style={{ width: 64 }} aria-label={acrossLabel(tr("Crop buffer around the drillholes (m)"))} disabled={!collars.length} /> {mapUnit()}
        </label>
        <button className="gs-btn gs-btn--block" onClick={() => omfInput.current.click()} disabled={omfBusy}>
          {omfBusy ? <Loader2 size={14} className="spin" /> : <Box size={14} />} {omfBusy ? tr("Reading…") : tr("Import OMF (.omf)…")}
        </button>
        <input
          ref={omfInput}
          type="file"
          accept=".omf"
          style={{ display: "none" }}
          onChange={(e) => { importOmf(e.target.files[0]); e.target.value = ""; }}
        />
        {/* TASKS.csv #1993 — Geoscience ANALYST: points, curves, surfaces, block models and 2D grids (read only); drillholes later */}
        <button className="gs-btn gs-btn--block" style={{ marginTop: 6 }} onClick={() => geoh5Input.current.click()} disabled={omfBusy} title={tr("A Geoscience ANALYST workspace: its points, curves, surfaces, block models and 2D grids are read. Drillholes and other objects are listed as not read.")}>
          {omfBusy ? <Loader2 size={14} className="spin" /> : <Box size={14} />} {omfBusy ? tr("Reading…") : tr("Import Geoscience ANALYST (.geoh5)…")}
        </button>
        <input ref={geoh5Input} type="file" accept=".geoh5" style={{ display: "none" }} onChange={(e) => { importOmf(e.target.files[0]); e.target.value = ""; }} />
        {omfError && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: omfError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${omfError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: omfError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {omfError.text}<Detail n={omfError} />
          </div>
        )}
        {omfChoices?.choices.map((c) => {
          const others = c.attributes.filter((a) => a !== c.shown), pick = omfPick[c.volume] ?? others[0];
          return (
            <div key={c.volume} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
              <select value={pick} onChange={(e) => setOmfPick((p) => ({ ...p, [c.volume]: e.target.value }))} aria-label={tr("Another attribute of \"{volume}\"", { volume: c.volume })} title={c.volume} style={{ ...numInput, flex: 1, minWidth: 0 }}>
                {others.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <button className="gs-btn" style={{ flexShrink: 0 }} onClick={() => importOmf(omfChoices.file, { attribute: pick, volume: c.volume, volumesOnly: true })} disabled={omfBusy}>{tr("Add as a block model")}</button>
            </div>
          );
        })}
        {omfObjects.map((o) => (
          <div key={o.id} style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => updateOmfObject(o.id, { visible: o.visible === false })} style={{ cursor: "pointer", color: o.visible !== false ? "var(--color-accent)" : "var(--color-text-disabled)", flexShrink: 0 }}>
                {o.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.name}</div>
              <span style={{ color: "var(--color-text-muted)", flexShrink: 0, textTransform: "capitalize" }}>{o.kind}</span>
              <Trash2 aria-label={tr("Remove \"{name}\"", { name: o.name })} title={tr("Remove \"{name}\"", { name: o.name })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: o.name }))) removeOmfObject(o.id); }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
              <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Colour")}</span>
              <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(o.color) ? o.color : "#5a9bd4"} onChange={(e) => updateOmfObject(o.id, { color: e.target.value })} style={{ width: 26, height: 22, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent" }} />
            </div>
          </div>
        ))}

        </>)}
        {geoPane === "voxel" && (<>
        <TaskPaneHeader title="Voxel / block models" icon={RBox} tone="data" />
        <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Block models")}<InfoButton title={tr("Voxel / block models")} text={tr("Import a UBC-GIF tensor mesh (the .msh with its .mod / .con / .den, together) or a block-model CSV (centroid, cell size, value: Datamine, Micromine, Surpac, Vulcan, Leapfrog). Shown as coloured blocks with a cut-off.")} />
        </div>
        <button className="gs-btn gs-btn--block" onClick={() => ubcInput.current.click()} disabled={voxelBusy}>
          {voxelBusy ? <Loader2 size={14} className="spin" /> : <Box size={14} />} {voxelBusy ? (voxelProgress ? tr("Reading… {voxelProgress} values", { voxelProgress: voxelProgress.toLocaleString() }) : tr("Reading…")) : tr("Import UBC mesh + model…")}
        </button>
        <input
          ref={ubcInput}
          type="file"
          accept=".msh,.mesh,.mod,.con,.den,.sus,.res,.chg,.sen,.inv,.txt" /* .mesh / .inv: #4078 */
          multiple
          style={{ display: "none" }}
          onChange={(e) => { importUBC(e.target.files); e.target.value = ""; }}
        />
        <button className="gs-btn gs-btn--block" onClick={() => blockModelInput.current.click()}>
          <Upload size={14} />{" "}{tr("Import block model CSV…")}</button>
        <input
          ref={blockModelInput}
          type="file"
          accept=".csv"
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files[0]; importBlockModelCSV(f); e.target.value = ""; }}
        />
        <button className="gs-btn gs-btn--block" onClick={() => sgridInput.current.click()} disabled={voxelBusy} /* TASKS.csv #2726 */
          title={tr("A GOCAD stratigraphic grid: select the .sg file together with its points file and its property files (names like model__points@@, model__Density@@).")}>
          <Box size={14} />{" "}{tr("Import GOCAD SGrid (.sg + its side files)…")}</button>
        <input
          ref={sgridInput}
          type="file"
          multiple
          style={{ display: "none" }}
          onChange={(e) => { importSgrid(e.target.files); e.target.value = ""; }}
        />
        {voxelError && (
          <div style={{ marginTop: 8, padding: "8px 10px", background: voxelError.info ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${voxelError.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: voxelError.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>
            {voxelError.text}<Detail n={voxelError} />
          </div>
        )}
        {voxelModels.length > 0 && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("The column names the CSV export writes for the block centres and sizes")}>
            {tr("CSV column names")}
            <select value={bmNames} onChange={(e) => setBmNames(e.target.value)} style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)" }} aria-label={tr("Block-model CSV column names")}>
              <option value="datamine">{tr("XC, YC, ZC, XINC… (Datamine, Vulcan, Surpac, Leapfrog)")}</option>
              <option value="micromine">{tr("EAST, NORTH, RL, _EAST… (Micromine)")}</option>
            </select>
          </label>
        )}
        {voxelModels.length > 0 && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("The export's parameters and not-a-resource statement, as # lines above the CSV header or a text file in a .zip (Micromine, Datamine, Vulcan don't skip # lines).")}>
            {tr("Provenance notes")}
            <select value={bmStamp} onChange={(e) => setBmStamp(e.target.value)} style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)" }} aria-label={tr("Provenance notes")}>
              <option value="auto">{tr("automatic (beside the CSV for Micromine names)")}</option>
              <option value="inline">{tr("in the CSV (# lines above the header)")}</option>
              <option value="beside">{tr("beside the CSV (.zip with a _provenance.txt)")}</option>
            </select>
          </label>
        )}
        {voxelModels.some((m) => m.params?.set) && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("A model estimated with other elements in one run exports their values as extra columns on the same blocks (CSV columns, VTK and OMF arrays)")}>{/* #3014 part c */}
            <input type="checkbox" checked={bmWithSet} onChange={(e) => setBmWithSet(e.target.checked)} />{tr("Exports carry the other elements of a model's set")}
          </label>
        )}
        {voxelModels.map((v) => (
          <React.Fragment key={v.id}><DrawnWrongNote of={v} />{/* #5393 */}<VoxelModelRow withSet={bmWithSet} /* #3014 part c */ epsg={stampEpsg(project)} /* #1052 */ others={voxelModels} /* #1808 */ model={v} onUpdate={updateVoxelModel} onRemove={removeVoxelModel} onEvaluate={evaluateOnHoles} onExportPackage={exportModelPackage} onShell={(m, opts = {}) => { goToModule("viewer"); requestModuleAction("voxel-shell", { id: m.id, model: m, largestOnly: !!opts.largestOnly }); }} /* #1780; largestOnly: #1840 */ onTerrain={terrainFromModelTop} /* #1806 */ onReciprocal={reciprocalCopy} /* #3809 */ getEpsg={() => ensureExportCrs(project)} /* #1021 */ csvNames={bmNames} stampChoice={bmStamp} /></React.Fragment>
        ))}

        <div style={{ marginTop: 16, fontSize: "var(--font-size-base)", color: "var(--color-text-caption)", lineHeight: 1.6 }}>
          {/* #1434 — the .grd bullet went: Geosoft and Surfer .grd grids are read since v0.1.99 (Raster tab) */}
          <div style={{ color: "var(--color-text)", marginBottom: 6 }}>{tr("Not read yet:")}</div>
          <div>{tr("• Geosoft voxel (.geosoft_voxel): proprietary, no public spec. Export it from Oasis montaj as a CSV and use \"Import block model CSV…\" above.")}</div>
        </div>
        </>)}
      </div>

      {bmPending && (
        <BlockModelMappingModal fileName={bmPending.fileName} headers={bmPending.headers} rows={bmPending.rows} numeric={bmPending.numeric} rowCount={bmPending.rows.length}
          guess={bmPending.guess} maxCells={effectiveMaxCells} onImport={importMappedBlockModel} onClose={() => setBmPending(null)} />
      )}
      <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      {!embedded && (<div
        className="ge-main"
        style={{ display: show3d ? "none" : "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 14, color: "var(--color-text-muted)", border: dragOver ? "2px dashed var(--color-info)" : "2px dashed transparent", borderRadius: 8 }}
      >
        {/* TASKS.csv #309 — this used to be a 40px faint icon over a TWELVE-LINE centre-aligned
            paragraph of format reference (GeoTIFF/GXF/.ply/.dxf/.xyz/UBC), which the design review
            called "close to unreadable as a block, and reference material rather than an invitation
            to do anything". The reference text is NOT deleted — it is good and specific — it moves
            behind the InfoButton progressive-disclosure component this module already uses eight
            times elsewhere, so it is one click away instead of being the whole screen. What's left
            is the shared EmptyState card the other three data tabs now use. */}
        <div className="ge-geo-results" ref={setResultSlot} />{/* #1199 */}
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

// TASKS.csv #27/#28 — one row per loaded voxel/block model. The threshold slider is debounced locally
// (a plain useState for the displayed value, only pushed to the store — which triggers ViewerModule's
// full InstancedMesh rebuild, real work for a model with tens of thousands of cells — after 150ms of
// no further dragging) rather than updating the store on every native `input` event a range slider
// fires continuously during a drag, which would otherwise rebuild the whole 3D mesh on every pixel of
// movement.
// TASKS.csv #411 — see blockModelExport.js
async function exportBlockModelCSV(whole, epsg, names = "datamine", stampChoice = "auto") {
  const model = writtenModel(whole); // #5863
  const csv = await blockModelCsvText(model, names); // names: #979; #1041 — written straight from the cells, in chunks
  const stamp = stampLines({ tool: "Block model export", version: APP_VERSION, epsg, params: blockModelParamLines(model, names) }); // #529 — version + CRS; names: the value column as the CSV names it (#4677)
  const base = safeFileName(model.name || "block_model", "block_model").slice(0, 80); // TASKS.csv #1214 — "45.5m" read 455m
  if (stampPlacement(stampChoice, names) === "beside") { // #1061 — a clean CSV and its notes, in one .zip
    const { buildZip } = await import("../lib/shapefile.js");
    const enc = new TextEncoder();
    const zip = buildZip(stampBeside(csv, stamp, base).map((f) => ({ name: f.name, data: enc.encode(f.text) })));
    saveFile({ suggestedName: `${base}.zip`, threeD: false, filters: [{ name: "Zip (CSV + provenance)", extensions: ["zip"] }], content: zip });
    return;
  }
  saveFile({ suggestedName: `${base}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(csv, stamp), encoding: "text" });
}
// TASKS.csv #798 — the block model as a VTK file for ParaView / PyVista (lib/vtkExport.js)
async function exportBlockModelVTK(model, epsg) {
  const { blockModelToVtk } = await import("../lib/vtkExport.js");
  const { bytes } = blockModelToVtk(writtenModel(model), `v${APP_VERSION} | EPSG:${epsg ?? "?"}${model.property ? `, ${model.property}` : ""}${model.params?.coarsenedFrom ? ` | block-averaged ${model.params.coarsenedFrom.factors.join("x")} on import` : ""}`); // #1095
  saveFile({ suggestedName: `${String(model.name || "block_model").replace(/[^\w\- ]/g, "").slice(0, 80)}.vtk`, threeD: true, filters: [{ name: "VTK (legacy)", extensions: ["vtk"] }], content: bytes /* #1040 bytes */ });
}
// TASKS.csv #711 — what an imported volume's values can be (the units the rest of the app uses)
// TASKS.csv #1779 (review #1646, Kodiak) — chargeability in both conventions: the integral Mx in ms (SJ Geophysics and many contractors:
// "Mx (in ms): calculated apparent chargeability") beside mV/V; the legend, the section key and the exports carry whichever is chosen
const VOXEL_PROPERTIES = ["Conductivity (S/m)", "Resistivity (ohm·m)", "Chargeability (mV/V)", "Chargeability (ms)", "Susceptibility (SI)", "Susceptibility (×10⁻³ SI)" /* #2667 — KT-10 / KT-20 / SM-30 logs */, "Density (g/cc)", "Density contrast (g/cc)"];
// TASKS.csv #1178 — a conductivity cutoff read "0" with 5,765 cells hidden: three significant figures, whatever the size
export const sigFigs = (v) => (Number.isFinite(v) ? (v === 0 ? "0" : Number(v.toPrecision(3)).toLocaleString(undefined, { maximumSignificantDigits: 3 })) : "—");
// #1593 — the 3D View's palette link opens one card's legend
const OPEN_LEGEND_EVENT = "geostrix-open-voxel-legend";
let pendingLegend = null; // { id, at }
// TASKS.csv #2871 (GSC review B23) — the Point survey Source CRS, for the app session: the tab remounts when it is left (changing the project CRS
// from another tab, say) and the box was back on 'Same as project', so the next longitude / latitude import went in as degrees again
function useOpenLegendRequest(model, open) {
  useEffect(() => {
    const id = String(model.id);
    if (pendingLegend && pendingLegend.id === id && Date.now() - pendingLegend.at < 5000) { pendingLegend = null; open(); }
    const on = (e) => { if (e.detail?.id === id) { pendingLegend = null; open(); } };
    window.addEventListener(OPEN_LEGEND_EVENT, on);
    return () => window.removeEventListener(OPEN_LEGEND_EVENT, on);
  }, [model.id]);
}
function VoxelModelRow({ withSet = false /* #3014 part c */, others = null, model, onUpdate, onRemove, onEvaluate, onExportPackage, getEpsg, csvNames = "datamine", stampChoice = "auto", epsg = null, onShell = null, onTerrain = null, onReciprocal = null /* #3809 */ }) {
  const [askPrompt, promptEl] = usePrompt(); // TASKS.csv #1779 — window.prompt throws in Electron
  const [gtOpen, setGtOpen] = useState(false); // TASKS.csv #1052
  const [displayOpacity, setDisplayOpacity] = useState(model.opacity ?? 0.85);
  const [legendOpen, setLegendOpen] = useState(false);
  useOpenLegendRequest(model, () => setLegendOpen(true)); // #1593
  const opacityDebounceRef = useRef(null);
  // Opacity is debounced the same way as threshold — ViewerModule's voxel effect rebuilds the whole
  // InstancedMesh on ANY model field change (same brute-force-rebuild approach the raster/terrain
  // effects already use), so a bare onChange here would rebuild a model that could be tens of
  // thousands of instances on every pixel of a drag.
  const onOpacityInput = (v) => {
    setDisplayOpacity(v);
    if (opacityDebounceRef.current) clearTimeout(opacityDebounceRef.current);
    opacityDebounceRef.current = setTimeout(() => onUpdate(model.id, { opacity: v }), 150);
  };
  // TASKS.csv #404 — estimated / support-index models were labelled "CSV"; they now say what they are,
  // and hovering the label shows the parameters that produced them.
  // #1842 — a model of named units (solids from surfaces, a GemPy block) is not a CSV and its codes are not grades
  const categorical = !!model.valueLabels;
  const sourceLabel = categorical && (model.source === "surfaces" || model.source === "gempy") ? tr("Modelled units") : model.source === "ubc" ? "UBC" : model.source === "omf" ? "OMF" : model.source === "simpeg" ? "SimPEG" : model.source === "res3dinv" ? "Res3DInv" /* #4078 */
    : String(model.source || "").startsWith("estimate-") ? tr("Estimate") : String(model.source || "").startsWith("support-index-") ? tr("Support index")
    : model.source === "kriging-variance" ? tr("Kriging variance") : model.source === "geoml" ? "geoML" : model.source === "calc" ? tr("Calculated") /* #3596 */ : "CSV"; // #1418 — kriging variance / geoML were "CSV"
  const p = model.params;
  const paramsTitle = p && p.tool === "Grade estimation"
    ? `${p.tool}: ${p.element}, ${p.method}, ${p.cellSizeM} m cells, search ${p.searchRadiusM} m${p.searchRadiusWasUnlimited ? " (unlimited)" : ""}, ${p.minSamples}-${p.maxSamples} samples, min ${p.minHoles} holes, ${p.composited ? `${p.compositeLengthM} m composites (min coverage ${Math.round((p.minCoverage || 0) * 100)}%)` : "raw intervals"}, cap ${p.capValue ?? "none"}, QAQC ${p.includeQAQC ? "included" : "excluded"}${p.domain ? `, domain ${p.domain}${p.restrictToDomain ? " (restricted)" : ""}` : ""}${p.searchTrend?.name ? `, trend "${p.searchTrend.name}"${p.searchTrend.ellipsoidM ? ` (ellipsoid ${p.searchTrend.ellipsoidM.map((v) => +Number(v).toFixed(2)).join(" : ")})` : ""}` : ""}${p.samplesFrom && p.samplesFrom !== "every hole" ? `, samples from the ${p.samplesFrom}` : ""}${p.gridFrom ? `, grid: ${p.gridFrom}` : ""}, desurvey ${p.desurveyMethod}, ${p.samplePoints} sample points, ${p.generatedAt}${p.value ? `. Values: ${p.value}` : ""}. Not a Mineral Resource estimate.`
    : undefined;
  return (
    <div data-voxel-id={model.id} /* #1417 — the 3D View's link scrolls here */ style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
      {promptEl}
      <div style={{ color: "var(--color-text)", overflowWrap: "anywhere", lineHeight: 1.3, marginBottom: 3 }}>{model.name}</div>{/* #1178: seven icons squeezed it to one letter */}<NarrowRangeNote of={model} />
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onUpdate(model.id, { visible: model.visible === false })} aria-label={tr("Show or hide {name}", { name: model.name })} aria-pressed={model.visible !== false} title={tr("Show or hide {name}", { name: model.name })} /* #2969 */ style={{ cursor: "pointer", color: model.visible !== false ? "var(--color-accent)" : "var(--color-text-disabled)", flexShrink: 0 }}>
          {model.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
        </div>
        <div style={{ flex: 1 }} />
        <span title={paramsTitle} style={{ color: "var(--color-text-muted)", flexShrink: 0, cursor: paramsTitle ? "help" : undefined }}>{sourceLabel} · {model.cells.length.toLocaleString()}</span>
        <Palette role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: legendOpen ? "var(--color-info)" : "var(--color-text-secondary)", flexShrink: 0 }} onClick={() => setLegendOpen((v) => !v)} title={tr("Edit colour legend / range / classification")} aria-label={tr("Edit colour legend / range / classification")} aria-expanded={legendOpen} /* #2969 */ />
        {/* TASKS.csv #323 — the model's value along every drillhole, as a downhole layer (strip log, 3D, CSV) */}
        {onEvaluate && <ArrowDownToLine role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Evaluate block model \"{name}\" onto the drillholes", { name: model.name })} title={tr("Evaluate onto drillholes: the model's value in every cell each hole crosses, as a downhole layer to compare with the logs")} onClick={() => onEvaluate(model)} />}
        {/* TASKS.csv #328 — UBC mesh/model, .obs data, GeoTIFF depth slices and provenance.txt in one zip */}
        {onExportPackage && <PackageOpen role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Export block model \"{name}\" for other software", { name: model.name })} title={tr("Export for other software (zip): UBC mesh + model, .omf (Leapfrog, Micromine, Datamine), .obs observed / predicted data, GeoTIFF depth slices, provenance.txt")} onClick={() => onExportPackage(model)} />}
        {/* TASKS.csv #1052 — grade-tonnage table / curve at cutoffs and an entered density */}
        {/* #1201 — a tonnage of conductivity is not a resource figure: not offered on a physical-property model */}
        {offersGradeTonnage(model, { categorical, geophysProperty: (p) => VOXEL_PROPERTIES.includes(p) }) /* #1577, #1592 — lib/gradeTonnage.js */ && <Scale role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Grade-tonnage table for \"{name}\"", { name: model.name })} title={tr("Grade-tonnage table for \"{name}\"", { name: model.name })} onClick={() => setGtOpen(true)} />}
        {/* TASKS.csv #411 — block model out for estimation/mine-planning software */}
        <Download role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Export block model \"{name}\" as CSV", { name: model.name })} title={csvNames === "micromine" ? tr("Export as block-model CSV (EAST, NORTH, RL, _EAST, _NORTH, _RL, value: Micromine names)") : tr("Export as block-model CSV (XC, YC, ZC, XINC, YINC, ZINC, value)")} onClick={async () => { const e = await getEpsg(); if (e) exportBlockModelCSV(withSet ? withSetColumns(model, others) : model, e, csvNames, stampChoice); }} />
        <Box role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} aria-label={tr("Export block model \"{name}\" as VTK", { name: model.name })} title={tr("Export as VTK for ParaView / PyVista (empty blocks are NaN)")} onClick={async () => { const e = await getEpsg(); if (e) exportBlockModelVTK(withSet ? withSetColumns(model, others) : model, e); }} />{/* TASKS.csv #798 */}
        <Trash2 aria-label={tr("Remove block model \"{name}\"", { name: model.name })} title={tr("Remove block model \"{name}\"", { name: model.name })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: model.name }) + " " + tr("Undo does not bring a block model back."))) onRemove(model.id); }} />
      </div>
      {/* TASKS.csv #711 — an OMF / UBC volume names no property or unit, so the legend, inspector and exports could only
          show the attribute name: the user says what the values are (stored as model.property). */}
      {!categorical && ( // #1786 — every block model of values (a CSV import too), not only OMF / UBC
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
          <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Values are")}</span>
          <select value={model.params?.declaredGrade && !model.property ? "__grade" /* #2667 */ : VOXEL_PROPERTIES.includes(model.property) ? model.property : model.property ? "__other" : ""} aria-label={tr("What the values of \"{name}\" are", { name: model.name })}
            onChange={async (e) => { const v = e.target.value;
              // TASKS.csv #2667 — a grade: its element and unit (Grade-tonnage then offered on a CSV model); a property chosen after one drops it
              if (v === "__grade") { askPrompt(tr("Which element and unit are the values? (e.g. Cu ppm, Au g/t, Fe %)"), model.params?.declaredGrade ? `${model.params.element} ${model.params.unit}` : "", (txt) => { const g = parseGradeLabel(txt); if (g) onUpdate(model.id, { property: null, propertyChosen: true, params: { ...(model.params || {}), element: g.element, unit: g.unit, declaredGrade: true } }); }); return; }
              if (model.params?.declaredGrade) { const { element: _e, unit: _u, declaredGrade: _d, ...rest } = model.params; onUpdate(model.id, { params: rest }); }
              if (v === "__other") { askPrompt(tr("What are the values (property and unit)?"), model.property || "", (other) => { if (other && other.trim()) onUpdate(model.id, { property: other.trim(), propertyChosen: true }); }); return; }
              // TASKS.csv #3809 (Scottie Gold) — 'Resistivity' on a conductivity model (a .con, 0.0000086 to 11.1 S/m) only renamed it: asked first, with the 1 / x copy named
              const flip = (/^Conductivity/.test(model.property || "") && /^Resistivity/.test(v)) || (/^Resistivity/.test(model.property || "") && /^Conductivity/.test(v));
              if (flip && !await askConfirm(tr("These values are {from}; choosing {to} only renames them. To convert, use 'As {to2} (1 / x)' beside this list, which makes a copy. Rename anyway?", { from: model.property, to: v, to2: /^Resistivity/.test(v) ? tr("resistivity") : tr("conductivity") }))) return;
              onUpdate(model.id, { property: v || null, propertyChosen: true }); }}
            style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)", padding: "2px 4px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, color: "var(--color-text)" }}>
            {/* TASKS.csv #2067 (review #2013) — an estimate knows its element and unit (params): said here, not set as property, which would
                rename its export column (lib/blockModelExport.js) */}
            <option value="">{!model.property && model.params?.element && !model.params?.declaredGrade ? (model.params.unit ? tr("{el} ({unit}), from the estimate", { el: isGeomlSpread(model) ? `${model.params.element} P90 − P10` : model.params.element, unit: gradeUnitLabel(model.params.element, model.params.unit) /* #3286 (3) */ }) : tr("{el}, from the estimate", { el: isGeomlSpread(model) ? `${model.params.element} P90 − P10` : model.params.element })) : tr("Not stated (the file names no unit)")}</option>
            {VOXEL_PROPERTIES.map((v) => <option key={v} value={v}>{tr(v)}</option>)}
            <option value="__grade">{model.params?.declaredGrade ? tr("{el} ({unit}), a grade", { el: model.params.element, unit: model.params.unit }) : tr("A grade (element, unit)…")}</option>{/* #2667 */}
            <option value="__other">{model.property && !VOXEL_PROPERTIES.includes(model.property) ? model.property : tr("Other…")}</option>
          </select>
          {onReciprocal && /^(Conductivity|Resistivity)/.test(model.property || "") && <button className="gs-btn gs-btn--sm" style={{ flexShrink: 0 }} type="button" onClick={() => onReciprocal(model)} title={tr("Adds a copy of this model at 1 / x (S/m conductivity to ohm·m resistivity, and back); the model itself is unchanged.")}>{/^Conductivity/.test(model.property) ? tr("As resistivity (1 / x)") : tr("As conductivity (1 / x)")}</button>}{/* TASKS.csv #3809 */}
        </div>
      )}
      {/* TASKS.csv #1780 (review #1646, Kodiak) — the one-sided "value >= cutoff" slider could only hide the conductors on a resistivity
          model: the same Min / Max range the Targeting sidebar has (typed values, log steps on a model whose values span decades),
          and the range as a closed solid */}
      <UnmeasuredChoice model={model} onUpdate={onUpdate} />{/* #5863 */}
      <VoxelRangeRow compact model={model} onUpdate={onUpdate} onShell={onShell} others={others} />{/* others: #1808 */}
      <div style={{ marginTop: 2, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Range {min} to {max}", { min: sigFigs(model.min), max: sigFigs(model.max) })}</div>
      {/* TASKS.csv #1806 (review #1646, Kodiak) — an inversion mesh carries the topography as its air / ground boundary: a terrain from it,
          offline, for the samples with no elevation, the sections' profile and the clip at topography */}
      {onTerrain && (model.source === "ubc" || model.source === "omf" || model.source === "simpeg") && (
        <button className="gs-btn gs-btn--block gs-btn--sm" style={{ marginTop: 6, marginBottom: 0 }} type="button" onClick={() => onTerrain(model)} title={tr("Uses each column's top cell as a terrain, as fine as the mesh: samples without elevation sit on it and sections follow it.")}>{tr("Terrain from the model's top (offline)")}</button>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
        <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Opacity")}</span>
        <input type="range" min={0.1} max={1} step={0.05} value={displayOpacity} onChange={(e) => onOpacityInput(Number(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
      </div>
      {legendOpen && <VoxelLegendEditor model={model} onUpdate={onUpdate} />}
      {gtOpen && <GradeTonnageModal model={model} epsg={epsg} onClose={() => setGtOpen(false)} />}
    </div>
  );
}

// User request (after seeing a real OMF block-model import): "Can we also import the colour legend.
// And we will need it on the layers panel. There we should be able to edit the colours, ranges,
// classify, etc." — this is the layers-panel legend editor. It works on model.stops (an ordered
// {value,color} list — imported straight from the OMF file's own ScalarColormap when present, see
// omf.js's convertColormap / GeophysicsModule's importOmf) plus model.colorMode ("continuous", the
// default, interpolates between bracketing stops the same way the source OMF gradient would;
// "discrete" steps to the nearest lower stop's color, i.e. classic classified/choropleth symbology).
// A model with no stops yet (a fresh UBC/CSV import, or an OMF file with no embedded legend) falls
// back to the original 2-color magColor gradient in the 3D view (see layers.js's colorForVoxelValue)
// until the user either classifies it here or the next OMF import brings its own legend in.
function VoxelLegendEditor({ model, onUpdate }) {
  const [method, setMethod] = useState("equal");
  const [classCount, setClassCount] = useState(5);
  const [classNote, setClassNote] = useState(""); // #1430
  // User request: "Can we have some gradient colour pallets options for the voxels legends? Get some
  // that are typically used in geophysics and name them with the suggested geophysical survey type
  // use." — see layers.js's PALETTES for the actual named ramps (Geosoft-style spectrum, rainbow,
  // resistivity/IP, viridis, diverging blue-white-red for residual/anomaly grids, grayscale). This
  // picker drives both the Classify action below (colors its generated stops) and the standalone
  // "Recolor with this palette" button (re-themes the model's EXISTING stop values/positions, e.g. an
  // OMF-imported legend, without re-running classification).
  // TASKS.csv #1788 — the palette the model's colours came from (model.palette), else 'The model's own colours' when it has stops: the
  // dropdown read 'Viridis' over a cream-to-plum legend
  const [palette, setPalette] = useState(() => (model.palette && PALETTES[model.palette] ? model.palette : (model.stops || []).length ? "__own" : "viridis")); // #382 — was the isoluminant blue-red
  const stops = model.stops || [];
  const top = (model.colorMode === "discrete" && countedRange(model)?.[1]) || model.max; // TASKS.csv #5882 — where the last class ends
  const shown = useMemo(() => readableValues([...stops.map((s) => s.value), top]), [stops, top]); // #1422 — the stops (and the max) as read
  // #1790; TASKS.csv #2969 — at layers.js rangeText's precision (the units of the larger end, #2402), as the Stretch beside it reads: the
  // boxes said 53000 / 53200 beside '2–98 % of the points (52,986 to 53,168)'
  const rangeShown = useMemo(() => { const m = Math.max(Math.abs(model.min), Math.abs(model.max)); return readableValues([model.min, model.max], Math.max(3, m >= 1 ? Math.floor(Math.log10(m)) + 1 : 3)); }, [model.min, model.max]);

  const recolour = (patch) => onUpdate(model.id, greyAfter(model, patch)); // #5863
  const setStops = (next, extra = {}) => recolour({ stops: next, ...extra });

  const updateStop = (i, patch) => {
    const next = stops.map((s, idx) => (idx === i ? { ...s, ...patch } : s));
    setStops(next);
  };
  const removeStop = (i) => setStops(stops.filter((_, idx) => idx !== i));
  const addStop = () => {
    const mid = stops.length ? stops[stops.length - 1].value : model.max;
    setStops([...stops, { value: mid, color: "#5a9bd4" }].sort((a, b) => a.value - b.value));
  };
  const recolorWithPalette = () => {
    if (!stops.length) return;
    if (!PALETTES[palette]) return; // #1788 — 'the model's own colours' is not a palette to recolour with
    const colors = paletteColorsHex(palette, stops.length);
    setStops(stops.map((s, i) => ({ ...s, color: colors[i] })), { palette }); // #1788 — remembered for the dropdown
  };
  // TASKS.csv #1781 (review #1646, Kodiak) — classes from the cells SHOWN: air and the cells outside the Min / Max range left out (a
  // quantile class 1 was 'to -1', the air slab; with a cutoff of 8 every visible cell fell in the top class). Log needs positive
  // values; Jenks on more than 50,000 values runs on an even sample (2.8 s on 380,250 cells froze the window).
  const shownValues = () => {
    const s = sortedShownValues(model) || [];
    const lo = Number.isFinite(model.threshold) ? model.threshold : -Infinity, hi = Number.isFinite(model.rangeMax) ? model.rangeMax : Infinity;
    let v = Array.from(s).filter((x) => x >= lo && x <= hi && (method !== "log" || x > 0));
    if (method === "jenks" && v.length > 50000) { const k = v.length / 50000; v = Array.from({ length: 50000 }, (_, i) => v[Math.floor(i * k)]); }
    return v;
  };
  const applyClassify = () => {
    const breaks = classifyBreaks(shownValues(), classCount, method);
    setClassNote(classCountNote(breaks, classCount, method));
    if (!breaks.length) return;
    const own = stops.map((s) => s.color); // #1788 — classes in the model's own colours when no palette is chosen
    const colors = PALETTES[palette] || !own.length ? paletteColorsHex(PALETTES[palette] ? palette : "viridis", breaks.length) : breaks.map((_, i) => own[Math.round((i * (own.length - 1)) / Math.max(1, breaks.length - 1))]);
    setStops(breaks.map((v, i) => ({ value: v, color: colors[i] })), { colorMode: "discrete" });
  };
  const resetToDefault = () => { const d = defaultModelLegend(model); setStops(d.stops, { colorMode: d.colorMode }); }; // #2400 — continuous again, and a log model's own log ramp

  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--color-border)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Range")}</span>
        {/* TASKS.csv #1790 (review #1646, Kodiak) — read as '14.9', not '14.915215962069169' (stored values kept until edited, #1422) */}
        <StopValueInput value={model.min} shown={rangeShown[0]} onCommit={(v) => onUpdate(model.id, { min: v, stretch: "minmax" })} style={{ ...numInput, width: 70 }} ariaLabel={tr("Range minimum of \"{name}\"", { name: model.name ?? tr("Geophysics points") /* #2871 */ })} />
        <span style={{ color: "var(--color-text-muted)" }}>{tr("to")}</span>
        <StopValueInput value={model.max} shown={rangeShown[1]} onCommit={(v) => onUpdate(model.id, { max: v, stretch: "minmax" })} style={{ ...numInput, width: 70 }} ariaLabel={tr("Range maximum of \"{name}\"", { name: model.name ?? tr("Geophysics points") })} />
      </div>
      {!stops.length && ( // TASKS.csv #1812 — the default gradient's stretch
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
          <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Stretch")}</span>
          <select value={model.stretch === "minmax" ? "minmax" : "p2-98"} onChange={(e) => onUpdate(model.id, { stretch: e.target.value === "minmax" ? "minmax" : null })} style={{ ...numInput, flex: 1 }} aria-label={tr("Colour stretch of \"{name}\"", { name: model.name ?? tr("Geophysics points") })}>
            <option value="p2-98">{(() => { const r = voxelStretch({ ...model, stretch: null }); const pts = model.id === "geophys_pts"; /* #2247 */ const lim = r ? rangeText(r[0], r[1], true) : null; /* #2402 — the limits at the Range boxes' precision ('57400 to 57500' for 57,407 to 57,530) */ return r ? (pts ? tr("2–98 % of the points ({lo} to {hi})", { lo: lim[0], hi: lim[1] }) : tr("2–98 % of the cells ({lo} to {hi})", { lo: lim[0], hi: lim[1] })) : pts ? tr("2–98 % of the points") : tr("2–98 % of the cells"); })()}</option>
            <option value="minmax">{tr("The range above (min to max)")}</option>
          </select>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
        <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Style")}</span>
        <select value={model.colorMode || "continuous"} onChange={(e) => recolour({ colorMode: e.target.value })} style={{ ...numInput, flex: 1 }}>
          <option value="continuous">{tr("Continuous gradient")}</option>
          <option value="discrete">{tr("Classified (stepped)")}</option>
        </select>
      </div>

      <div style={{ marginTop: 8 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Colour legend {v}", { v: stops.length ? tr(stops.length === 1 ? "({n} stop)" : "({n} stops)", { n: stops.length }) /* #1116 */ : tr("(default gradient — no custom stops yet)") })}
        </div>
        {stops.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : "#5a9bd4"} onChange={(e) => updateStop(i, { color: e.target.value })} style={{ width: 24, height: 20, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent", flexShrink: 0 }} />
            <StopValueInput value={s.value} shown={shown[i]} onCommit={(v) => updateStop(i, { value: v })} style={{ ...numInput, flex: 1 }} ariaLabel={tr("Value of colour stop {n}", { n: i + 1 })} />
            {model.colorMode === "discrete" && (
              <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", width: 60, flexShrink: 0 }}>
                {i < stops.length - 1 ? tr("to {v}", { v: shown[i + 1] }) : tr("to {max} (max)", { max: shown[stops.length] })}
              </span>
            )}
            <Trash2 aria-label={tr("Remove this colour stop")} title={tr("Remove this colour stop")} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-muted)", flexShrink: 0 }} onClick={() => removeStop(i)} />
          </div>
        ))}
        {/* User report: "the values never got to the max value" — each stop's own number IS its class's
            LOWER bound (standard equal-interval/quantile convention), so the topmost stop's number is
            naturally short of the true max by one class-width — that's correct, not a bug, but it reads
            as broken with nothing showing the top class actually still reaches the real max. The "to …"
            captions above make each row's actual covered range explicit instead of a bare number. */}
        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
          <button className="gs-btn" style={{ flex: 1 }} onClick={addStop}><Plus size={12} />{" "}{tr("Add stop")}</button>
          {stops.length > 0 && (
            <button className="gs-btn" style={{ flex: 1 }} onClick={resetToDefault}>{tr("Reset to default")}</button>
          )}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Colour palette")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <select value={palette} onChange={(e) => setPalette(e.target.value)} style={{ ...numInput, flex: 1 }} title={PALETTES[palette]?.label}>
            {/* #1433 — the short name in the list (the full description widened the sidebar to 488 px); the full text on hover */}
            {palette === "__own" && <option value="__own">{tr("The model's own colours")}</option>}{/* #1788 */}
            {Object.entries(PALETTES).map(([key, p]) => <option key={key} value={key} title={p.label}>{paletteShortName(key)}</option>)}
          </select>
          {stops.length > 0 && PALETTES[palette] && (
            <button className="gs-btn" onClick={recolorWithPalette} title={tr("Re-colour the existing stops with this palette, keeping their current values")}>{tr("Recolour")}</button>
          )}
        </div>
        <div style={{ display: "flex", gap: 2, marginTop: 4, height: 10, borderRadius: 3, overflow: "hidden" }}>
          {(PALETTES[palette] ? paletteColorsHex(palette, 24) : stops.map((s) => s.color)).map((c, i) => <div key={i} style={{ flex: 1, background: c }} />)}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Classify")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...numInput, flex: 1 }}>
            <option value="equal">{tr("Linear (equal interval)")}</option>
            <option value="log">{tr("Log-linear")}</option>
            <option value="quantile">{tr("Histogram equalization (quantile)")}</option>
            <option value="normal">{tr("Normal distribution")}</option>
            <option value="lognormal">{tr("Log-normal distribution (positive values)")}</option>{/* #1594 */}
            {/* TASKS.csv #291 — QGIS parity: natural breaks minimizes within-class variance, the
                right default for the clustered background + anomalous tail real survey data has. */}
            <option value="jenks">{tr("Natural breaks (Jenks)")}</option>
          </select>
          <NumberInput min={2} max={64} step={1} value={classCount} onChange={(v) => setClassCount(Math.round(v))} style={{ ...numInput, width: 44, flex: "none" }} /* #1433 */ />
          <button className="gs-btn" onClick={applyClassify}>{tr("Apply")}</button>
        </div>
        {classNote && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginTop: 3 }}>{classNote}</div>} {/* #1430 */}
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 3, lineHeight: 1.4 }}>{(model.id === "geophys_pts" /* #2247 — the editor is shared with point surveys */ ? tr("Generates {classCount} classes from this survey's point values and switches to classified (stepped) styling.", { classCount }) : tr("Generates {classCount} classes from this model's actual cell values and switches to classified (stepped) styling.", { classCount }))}</div>
      </div>
    </div>
  );
}

const pBtn ={ display: "flex", alignItems: "center", gap: 7, width: "100%", padding: "8px 10px", marginBottom: 6, background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, color: "var(--color-text)", fontSize: "var(--font-size-base)", cursor: "pointer" };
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
