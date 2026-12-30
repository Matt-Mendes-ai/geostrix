// TASKS.csv startup split (side 3, 2026-11-13, Main's request) — the body of the 3D View's import pipeline, loaded on first use: it was 72 kB of
// the startup JavaScript (useImportPipeline.js, 1,363 lines, every import path, sample loader and special format). The hook in useImportPipeline.js keeps
// the React state (the store, useState / useRef, the module-action listener, the queue's useCallback) and calls makeImportPipeline(ctx, h) with the
// current render's values each time; the code below is the old hook body, unchanged except that processImportQueue is a plain function.
// TASKS.csv #445 step 3 — the viewer's import pipeline: file -> mapping dialog (openImportModal, importBrowserFile,
// openImportFromRows), the commit into the store (commitImportData, commitImport), the multi-file drag-and-drop
// queue (processImportQueue, handleDrop) and the sample-project loader, moved out of ViewerModule.jsx VERBATIM
// (by script; relative import paths re-based to this folder). ViewerModule calls this hook at the same point in
// its body as the code used to run, so React's hook order (the useState / useRef / useCallback inside) and every
// closure see exactly the same values as before. `ctx` = what the code reads from the component, listed by an
// eslint-scope analysis; the return = what the rest of ViewerModule uses.
import { dbImportRecord, upsertDbImport, dbImportFrom, dbLayersOf, findDbLayer, liveDbRecords, dbStamp } from "../../lib/dbImports.js"; // TASKS.csv #1963, #5409
import { pullAllRows } from "../../lib/useTablePull.js"; // TASKS.csv #1963
import { lonLatForCollars } from "../../lib/projectCrs.js"; // TASKS.csv #1235
import { degreesState } from "../../lib/degreeCoords.js"; // TASKS.csv #5593
import { featureCountText } from "../../lib/featureCount.js"; // TASKS.csv #1116
import { notice, noticeText, noticeLevel, appendNotice, asFailure, errorNotice } from "../../lib/notices.js";
import { tableZipFiles, expandTableZips } from "../../lib/tableZip.js"; // TASKS.csv #5755
import { describeError } from "../../lib/describeError.js"; // TASKS.csv #5214 / #5285 — lazy flows only // TASKS.csv #739 — caught errors show as errors whatever their wording
import { reprojectXY, pointTransform, turnGridBearing, bearingTurn, crsName, nadCsrsNote } from "../../lib/reproject.js"; // nadCsrsNote: #4159
import { guessEpsgFromPrjWkt } from "../../lib/reprojectMore.js"; // TASKS.csv #3590
import { surveyAzimuthDipAt, holeAttitudeAssumed } from "../../lib/desurvey.js"; // holeAttitudeAssumed: #2014
import { fillMissingCollarZ, settleAssumedZ, zOptional } from "../../lib/collarElevation.js"; // TASKS.csv #2169; zOptional: #3955
import { markSuspectElevations } from "../../lib/collarElevationTrust.js"; // TASKS.csv #3004 / #2896
import { terrainGroundAt } from "../../lib/viewer/geomath.js"; // #2169 — a collar with no elevation on the terrain
import { azimuthToGridOffset, wrap360, loadIgrf, detectAzimuthRef, importHasAzimuths } from "../../lib/azimuthRef.js"; // loadIgrf: #552; detectAzimuthRef: #1647
import { orientFromAlphaBeta, reorientAlphaBetaPicks } from "../../lib/coreOrientation.js";
import { fitSimilarity, parseControlPoints, transformImportRows } from "../../lib/localGrid.js";
import { importUnitPlan, readUnitRow, hasFeet, feetNames, convertedNote, askLine, unitRowNote } from "../../lib/headerUnits.js"; // TASKS.csv #5400
import { throughTieNote, untiedNote } from "../../lib/gridImport.js"; // TASKS.csv #5304
import { tieReaches } from "../../lib/rasterTie.js"; // TASKS.csv #5304
import { tieOf, fileToLocal, fileBearingToLocal } from "../../lib/localGridTie.js"; // TASKS.csv #2288; fileBearingToLocal: #4691
import { localGridAzimuthOffset } from "../../lib/localGridNorth.js"; // TASKS.csv #2491
import { untiedNorthOf, trueToUntiedGrid } from "../../lib/localGridDatum.js"; // TASKS.csv #2661
import { depthUnitOf } from "../../lib/depthUnitHint.js"; // TASKS.csv #3692
import { mineGridOf, isMineSource, mineSourceOf, collarsOnMineGrid, partsBox, mineBearingToProject, mineToProject, projectToMine } from "../../lib/mineGrid.js"; // mineBearingToProject, projectToMine: #4691; // TASKS.csv #2586; the mine-grid Source CRS: #2811
import { dipConventionFields, upwardHoles, statesNegativeDown, isDipMark } from "../../lib/dipSign.js"; // TASKS.csv #2886, #5739
import { codeColumnGuess } from "../../lib/valueGuess.js"; // TASKS.csv #2889
import { codeOverlap, otherCodeSystem } from "../../lib/codeOverlap.js"; // TASKS.csv #2893
import { recoveryColumns, recoveryPct } from "../../lib/recoveryCalc.js"; // TASKS.csv #2891
import { collarOut, depthOut, stationRead, intervalOut, customOut } from "../../lib/importRows.js"; // TASKS.csv #6033
import { logChannelsFor, defaultLogBin, logChannelRows, unitFromHeader, channelNoData, noDataText, logBinEstimate, needsBinning, logReadings, logRange, rangeText, assayIntervals } from "../../lib/downholeLogChannels.js"; // logRange: #3041; assayIntervals: #3039 // logReadings: #3038
import { logTableFits } from "../../lib/logOnRead.js"; // TASKS.csv #3038 // TASKS.csv #2160; no-data: #2332; logBinEstimate: #2885
import { sampleSource } from "../../lib/sampleCards.js"; // TASKS.csv #4094 — the GSQ samples' notice is their source line
import { loadSampleFiles, readSiblingFiles, sampleStatus } from "../../lib/desktop.js"; // sampleStatus: TASKS.csv #3100
import { sampleLithOnly, hasLithology } from "../../lib/sampleLithOnly.js"; // TASKS.csv #4039 — a sample with a lithology log opens showing Lithology only
const isXlsxName = (name) => /\.xlsx$/i.test(String(name || "")); // TASKS.csv #605 (same test as xlsx.js; the reader itself loads on demand, #552)
import { buildLayer, sameMapLayer } from "../../lib/mapLayerBuild.js"; // TASKS.csv #609; sameMapLayer: #2019
import { LONLAT_MAP_FILE, lonLatSourceName, lonLatMapLayers } from "../../lib/lonLatMapFile.js"; // TASKS.csv #4107 — a KML / GPX / GeoJSON as map layers
import { askAdoptCrs, metricCrsForExtent, placeIn, unsetProjectCrs } from "../../lib/adoptCrs.js"; // TASKS.csv #607; metricCrsForExtent: #4096
import { DROP_TABLE, DROP_DIRECT, DROP_LONLAT, DELIMITED, TEXT_FILE, textTables } from "../../lib/dropFormats.js"; // TASKS.csv #5652
import { rasterFileSet, ersDataOf, setErsData } from "../../lib/rasterSideFiles.js"; // TASKS.csv #2901 — a world file / .prj / Geosoft .xml dropped with its raster; #4066 — an ER Mapper header's data file
import { ersDataName } from "../../lib/erMapper.js";
import { sideFileCrs } from "../../lib/geosoftXml.js"; // TASKS.csv #2901; sideFileCrs: #4277 (a Geosoft .gi too)
import { requestProjectCrs } from "../../lib/projectCrsRequest.js"; // TASKS.csv #615
import { askCrsForRows, askCrsOfPoints, boxCorners, cellCornersXY, pickedTogether, pickOf } from "./importPipelineCrs.js"; // #615; samples and structures ask by it too: #6031; the rest: #6051
import { collarAlwaysKept, firstPerHole } from "../../lib/collarAttrs.js"; // TASKS.csv #2492 / #2190; firstPerHole: #2172
import { surveyAttitudeOf } from "../../lib/collarAttrExport.js"; // TASKS.csv #3875 - the attitude a re-imported table set took from its survey
import { surveyMethodKey, surveyMethodByHole, foldCaseVariants } from "../../lib/surveyMethod.js"; // TASKS.csv #2494
import { AZ_TARGETS, dipColOf, northKept, northFields, azimuthColumn } from "../../lib/viewer/kindFields.js"; // TASKS.csv #5997
import { holeTypeColumn, normalizeHoleType } from "../../lib/holeType.js"; // TASKS.csv #2161
import { dateColumnReader, withDateFields } from "../../lib/dateColumns.js"; // TASKS.csv #3075
import { loggedCodeSpellings, withLogColours } from "../../lib/logColours.js"; // TASKS.csv #3043
import { surveyIdsWithoutCollar, idList, noCollarText, collarIdMap, holeRows } from "../../lib/surveyCollarCheck.js"; // TASKS.csv #3202
import { eventNotes } from "../../lib/downholeEvents.js"; // TASKS.csv #2317
import { applyRowFilter, defaultRowFilter, overlapSummary, overlapWorthSaying } from "../../lib/importRowFilter.js"; // TASKS.csv #2330; overlap: #2391
import { rowFilterAlsoText } from "../../lib/viewer/importHelpers.js"; // TASKS.csv #5191
import { categoryColor /* #3043 */, LAYER_META, minMax } from "../../lib/layers.js";
import { isNullSentinel, TARGET_SCHEMAS, guessColumn, guessColumnExact, guessMapping, guessTargetFor, pointDensityFile, schemaSatisfied, num, replaceRowsByHole, keepDerivedPicks, isDerivedPick, replaceNote, replacedRows, EPSG_COL_ALIASES, diffCollarImport, mergeCollar, pickRankedCollarRows } from "../../lib/layersImport.js"; // TASKS.csv #3590
import { alterationStyleFromName, styledAltValue, isBlankCode, NO_CODE, blankCodeText, skipBlankValue, mineralListValue } from "../../lib/viewer/importHelpers.js"; // TASKS.csv #1511; isBlankCode: #2182; skipBlankValue: #2021
import { fillDownHoleIds, numberedSiblings, allCodesOf, normInterval, applyCustomFields, applyCollarCustomFields, normNumericInterval, normStructure, skippedRowsText, noHoleCount, noHoleText, strikeStats, loadRaster, looksLikeAssay, isSurfaceSampleTable, looksLikeSurfaceSamples /* #2268 */, parseVectorFile, groupShapefileParts, orderImportFiles } from "../../lib/viewer/importHelpers.js"; // groupShapefileParts / orderImportFiles: #600
import { looksLikeMineralLog } from "../../lib/mineralLog/table.js"; // TASKS.csv #5677
import { unreadableFormatAdvice } from "../../lib/unreadableFormats.js"; // TASKS.csv #603
import { looksLikeTextTable } from "../../lib/textTableSniff.js"; // TASKS.csv #3737
import { t as tr } from "../../lib/i18n.js"; // TASKS.csv #786
import { readFailure } from "../../lib/importErrors.js"; // TASKS.csv #5285 — a file that could not be read: what, what to do, the file and message behind More
import { layerOverlapOf } from "../../lib/viewer/layerOverlap.js"; // #1649
import { followIntercepts } from "../../lib/interceptMove.js"; // TASKS.csv #5324
import { requestModuleAction } from "../../lib/menuRequests.js"; // TASKS.csv #917; useModuleAction: #2019
import { densityNote } from "../../lib/densityNote.js"; // TASKS.csv #3529
import { densityRangeOf } from "../../lib/densityRange.js"; // TASKS.csv #3587
import { companionLayer, companionLayers, companionColumnsOf, companionPreset, companionsOn, placedRows, surveyMethodFields, columnsLeftOut, suscInstrumentFields, dialogExtraFields, queueExtraFields } from "../../lib/viewer/autoExtras.js"; // queueExtraFields: #3544 (C2) // suscInstrumentFields: #2668 // TASKS.csv #1501; surveyMethodFields: #2187
import { yearsAsNumbers } from "../../lib/collarYear.js"; // TASKS.csv #3545
import { attrTwinGroups } from "../../lib/attrTwins.js"; // TASKS.csv #3733
import { surveyGapsOfRows } from "../../lib/surveyGaps.js"; // TASKS.csv #3756 (1)
import { surfaceAttrColumns, surfaceAttrs } from "../../lib/geochemColumns.js"; // TASKS.csv #1504 — unmapped collar columns kept as attrs; #3159: geochemColumns, not geochem.js (the whole geochem library in startup)
import { rasterDrapeElevation, drapeElevationNote, planElevation } from "../../lib/drapeElevation.js"; // TASKS.csv #1505; planElevation: #2294
import { projectTargetEpsg } from "../../lib/projectTarget.js"; // TASKS.csv #2287 — no reprojection INTO the placeholder CRS
import { declaredCollarEpsg, epsgOfCell, crsCodeByName } from "../../lib/declaredCollarCrs.js";
import { listSupportedCrs } from "../../lib/crsDefs.js"; // TASKS.csv #4148 — a CRS cell holding words; #4096: a collar file with several codes in its epsg column
import { looksLikeUbcMesh } from "../../lib/leapfrogMsh.js"; // TASKS.csv #1991
import { UBC_MESH_NAME, UBC_MODEL_NAME, ubcLoneAdvice } from "../../lib/ubcFiles.js"; // TASKS.csv #4078
import { isRes3dinvText } from "../../lib/res3dinv.js"; // TASKS.csv #4078
import { isDcip2dMeshText } from "../../lib/ubc2d.js"; // TASKS.csv #4078 — a 2D mesh goes to DC / IP
import { perHoleJoinOf, perHoleAttrs } from "../../lib/perHoleJoin.js"; // TASKS.csv #2399
import { MACPASS_CREDIT } from "../../lib/sampleCredits.js"; // TASKS.csv #3496
import { isTable } from "../../lib/rowTable.js"; import { publishedLayers, layerWith } from "../../lib/tableFields.js"; // TASKS.csv #3140 step 2 — a big log layer held as columns
import { busyUntilQuiet } from "../../lib/busyUntilQuiet.js"; // TASKS.csv #3539
import { askConfirm } from "../../lib/confirmDialog.js"; // TASKS.csv #3957
import { ownLayerPlan } from "../../lib/ownTables.js"; // TASKS.csv #5765
import { sheetFile, fileShown } from "../../lib/shownName.js"; // TASKS.csv #4162
import { isFootCrs } from "../../lib/metreUnits.js"; // TASKS.csv #5334
import { newCustomLayerId } from "../../lib/customLayerId.js"; // TASKS.csv #5777
const blankText = (cols) => tr("Left out, with no value in any row: {cols}.", { cols: cols.join(", ") });
const assumedText = (n) => tr("{n} hole(s) have no azimuth, dip or survey: drawn as ASSUMED vertical (a dashed stick), flagged in Data QC", { n }); // written once (#6001)

// TASKS.csv #3496 — the sample files whose dip sign the sample itself states (negative = down, with real up-holes: positive dips), by File object: the queue
// goes in unseen on them although a dip is above 0 (#335 asks otherwise). Nothing a user drops is in it.
const STATED_DIPS = new WeakSet();
const STATED_AZ = new WeakSet(); // TASKS.csv #4094 — a sample survey whose azimuth_grid is the stated north: the other north columns beside it are kept, not asked about
const SAMPLE_FILES = new WeakSet(); // TASKS.csv #4153 — a bundled sample's files: a queued one is not stopped to ask its north (the user did not make the file)


// TASKS.csv #3205 — the per-mineral layers' rules (lib/perMineralColumns.js), loaded on demand before a commit that may need them (a Mineralization
// or Custom interval table): kept here, not in the import's data, which a database import saves as its choices
let perMineralLib = null;
// TASKS.csv #3140 step 2 — a big downhole log's layers are held as typed columns (a rowTable Table), not millions of row objects: measured on a
// 2.58 M-reading log, 412 MB of rows as objects against 111 MB as columns. The builder (rowTableBuild.js) is loaded before a big import commits
// (the commit itself is synchronous); a layer under LOG_TABLE_MIN rows keeps its rows (nothing to save, and nothing new to go wrong).
const LOG_TABLE_MIN = 20000;
let tableBuild = null;
// TASKS.csv #6041 / #6048 — a load that replaced earlier rows says so in the short message over the view too (gone: that sentence, "" with none), not only under Details
// TASKS.csv #6080 — one file into several layers: each layer with its column and rows, the rows with no hole ID once (the most any layer met), then each layer's own words behind More
const layersLoaded = (results, fileName) => {
  const list = results.map((r) => tr("{layer} from {col} ({n} rows)", { layer: tr(LAYER_META[r.target]?.label || r.target), col: r.col, n: r.n.toLocaleString() })).join("; ");
  const brief = tr("Loaded from {fileName}: {list}.", { fileName, list }) + [...new Set(results.map((r) => r.gone).filter(Boolean))].join("") + noHoleText(results.reduce((most, r) => Math.max(most, r.noHole), 0));
  const text = `${brief}\n${results.map((r) => r.text).join("\n")}`;
  return { text, level: noticeLevel(text), brief };
};
const loadedNotice = (first, gone, text) => (gone ? { text, level: noticeLevel(text), brief: first + gone } : text);
const loadPerMineral = async (target) => { if (!perMineralLib && (target === "mnlgy" || target === "custom" || target === "litho" /* a composition: #3052 */)) { try { perMineralLib = await import("../../lib/perMineralColumns.js"); } catch { /* offline chunk: the import goes on without the per-mineral layers */ } } };

// TASKS.csv #3211 — a custom interval layer's overlaps, counted for every one (the interval import says them only with a column that may explain them)
function customOverlapText(rows) {
  if (!rows.length || !rows.some((r) => Number.isFinite(r.from) && Number.isFinite(r.to))) return "";
  const o = overlapSummary(rows, { hole: "hole_id", from: "from", to: "to" }, []);
  return o.n ? " " + tr("{n} of the {total} interval(s) overlap another of the same hole, in {holes} hole(s): Data QC lists them.", { n: o.n.toLocaleString(), total: o.total.toLocaleString(), holes: o.holes }) : "";
}

// TASKS.csv #3535 — ids of the holes a collar file of a multi-file drop left without a survey while more files were queued (see reportDeferredAssumed)
const deferredAssumed = new Set();
export function makeImportPipeline(ctx, h) {
  const { noteFirstFile, viewerUiState, addVoxelModel, fillCodeDictionary, recordImportLeftOut, storeAssays, layerPicker, setLayerPicker, batchRowsRef, commitBusyRef, importQueueRef, importQueueTotalRef, importActiveRef, assayHandoffRef, surfaceHandoffRef, queueLogRef, sampleLoading, setSampleLoading, undoCheckpoint } = h;
  const {
    addBoundary,
    addRaster,
    startBatch, // TASKS.csv #5436
    buildDefer, // TASKS.csv #3544 — the queue holds the drillhole build until its end
    collars,
    goToModule,
    importModal,
    importSolidFile,
    importStateRef,
    project,
    setCollars,
    setCustomLayers,
    setCustomVisible,
    setDbModalOpen,
    setDragOver,
    setImportModal,
    setLayerVisible,
    setLayers,
    setNotices,
    setNumericRange,
    setSurvey,
    setTaskProgress,
    setVisibleHoles,
    connectDb = null, dbConnections = [], dbImports = [], setDbImports = null, // TASKS.csv #1963
    mode = null, // TASKS.csv #3046 (1)
  } = ctx;

  // TASKS.csv #3408 (#2399) — a per-hole table with no coordinates whose ids are all existing holes, one row each (a gamma log's calibration table), is a
  // Collars join, not a Custom layer: the guess says so, and the dialog's join note (#2399) follows. Only a Custom guess is changed.
  const perHoleTarget = (target, headers, rows) => {
    if (target !== "custom") return target;
    const m = guessMapping("collars", headers, rows);
    return m.hole_id && !(m.x && m.y) && perHoleJoinOf(rows, m, importStateRef.current?.collars || [])?.noXY ? "collars" : target;
  };

  // TASKS.csv #609 — a LINE or POLYGON shapefile (IP lines, claim outlines, a geology map) is map data, not a
  // drillhole table: it used to fall to the collar guess and open the mapping dialog. It goes to Map layers
  // (the Geophysics tab's panel) through the same builder, draped on the terrain when there is one.
  // TASKS.csv #607 — an empty project may take the file's declared CRS (lib/adoptCrs.js). Returns the CRS to import into.
  const adoptCrsIfEmpty = async (declared, fileName, box = null, pts = null) => { // pts: #5334 — its points, for a foot CRS's place
    const foot = isFootCrs(declared), at = !foot ? null : placeIn(declared, pts || (box ? [{ x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 }] : []));
    // async: the question is an in-app dialog now (#3957)
    const live = importStateRef.current;
    // TASKS.csv #2288 — a local-grid project (#2180) keeps its grid: a file's declared CRS is brought in through the tie, never adopted
    // (found live: an MGA collar file silently ended the local grid and set EPSG:28351 as the project CRS)
    if (live.project?.crsSet === false && live.project?.localGrid) return null;
    // TASKS.csv #4096 — a layer in latitude / longitude (box: its extent, in degrees) gives an unset project the metric CRS of its place, not degrees;
    // too big for one zone: as before (the declared CRS, and the degrees banner says what to do)
    const metric = live.project?.crsSet === false && live.setEpsg ? metricCrsForExtent(declared, box) : null;
    if (metric) {
      live.setEpsg(metric.code);
      importStateRef.current = { ...live, project: { ...live.project, epsg: metric.code, crsSet: true }, projectIsEmpty: false };
      setNotices((p) => [...p, notice("Project CRS set to {v} (EPSG:{d}) from {fileName}.", { v: metric.name, d: metric.code, fileName })]);
      return metric.code;
    }
    // TASKS.csv #615 — a project whose CRS was never chosen simply takes the file's declared one
    if (live.project?.crsSet === false && Number(declared) > 0 && crsName(declared) && live.setEpsg) {
      const d = (foot && unsetProjectCrs(declared, at, fileName)) || Number(declared); // #5334
      live.setEpsg(d);
      importStateRef.current = { ...live, project: { ...live.project, epsg: d, crsSet: true }, projectIsEmpty: false };
      if (!foot) /* said by unsetProjectCrs */ setNotices((p) => [...p, notice("Project CRS set to {v} (EPSG:{d}), the CRS {fileName} declares.", { v: crsName(d), d, fileName })]);
      return d;
    }
    const d = await askAdoptCrs({ isEmpty: live.projectIsEmpty, currentEpsg: live.project?.epsg, declaredEpsg: declared, fileName, at }); // #5436 taken down: below
    if (d === undefined) return undefined; // #5436 taken down
    if (!d || !live.setEpsg) { const t = projectTargetEpsg(live.project); return t == null ? null : Number(t); } // #4160 — not the placeholder
    live.setEpsg(d);
    // the rest of this import (and of a queued drop, until the next render refreshes the ref) sees it now
    importStateRef.current = { ...live, project: { ...live.project, epsg: d }, projectIsEmpty: false };
    setNotices((p) => [...p, notice("Project CRS set to {v} (EPSG:{d}) from {fileName}.", { v: crsName(d), d, fileName })]);
    return d;
  };

  const sendToMapLayers = async (file, parsed) => { // async: the CRS question may be asked first (#3957)
    const declared = parsed.declaredEpsg ?? guessEpsgFromPrjWkt(parsed.prjWkt); // declaredEpsg: a KML / GPX / GeoJSON's own CRS, in place of a .prj (#4107)
    if ((await adoptCrsIfEmpty(declared, file.name, partsBox((parsed.features || []).flatMap((f) => (f.parts?.length ? f.parts : [f.geometry || []]))))) === undefined) return false; // #5436 taken down
    const live = importStateRef.current;
    const sourceName = lonLatSourceName(file.name);
    let layer = buildLayer({ ...parsed, epsg: declared }, { sourceName, projectEpsg: projectTargetEpsg(live.project), tie: tieOf(live.project) /* #2320 */, mineGrid: mineGridOf(live.project), collars: live.collars /* #2586 */, qml: null, sourceOverride: null });
    if (!layer) { setNotices((p) => [...p, asFailure(notice("{name}: no usable line / polygon features.", { name: file.name }))]); return; }
    // TASKS.csv #3043 (from #2970) — a unit named like a logged lithology code takes the logs' colour for it (their legend's own, if it was
    // changed), as the Surface Geology import does: a map dropped here drew its units in a palette by file order
    if (!layer.styleBreaks && layer.categories?.length > 1) {
      const spell = loggedCodeSpellings(live.layers?.litho);
      if (spell.size) layer = { ...layer, categories: withLogColours(layer.categories, spell, (u) => categoryColor(viewerUiState?.legendOverride?.litho?.[u], LAYER_META.litho, u)) };
    }
    const twin = sameMapLayer(live.mapLayers, layer); // #2019 — the same file again: not a second copy
    if (twin) { setNotices((p) => [...p, notice("{name} is already in Map layers as \"{layer}\" ({features}): not added again.", { name: file.name, layer: twin.name, features: featureCountText(layer.features.length, layer.geomType) })]); return; }
    noteFirstFile?.(file.name, live.projectIsEmpty); live.addMapLayer({ ...layer, drapeMode: "terrain" }); // #1606 — flat until a terrain exists, then draped (was 'flat' for good when imported before one)
    setNotices((p) => [...p, notice("{name}: {features} added to Map layers (left panel; remove or hide it there), {crsNote}{v2}. Lines and polygons are map data, not drillhole tables.", { name: file.name, features: featureCountText(layer.features.length, layer.geomType) /* #1116 */, crsNote: layer.crsNote, v2: live.terrain ? tr(", draped on the terrain") : "" })]);
  };
  // one wording for a file the parser could not read (#4097: three places, one string)
  const unreadNotice = (file, err) => (err ? readFailure([{ file: fileShown(file), error: err }], { affected: null }) : describeError({ what: tr("{name} has no rows.", { name: fileShown(file) }), next: tr("Check it has a header row and data below, then import it again.") })); // #5285
  const isMapGeometry = (meta) => meta?.vector && meta.vector.geomType && meta.vector.geomType !== "point";
  // TASKS.csv #4097 — a point map file with no hole column (a survey's station shapefile, found live in #4056): its dialog offered Geophysics >
  // Point survey, which reads no shapefile, so nothing happened. It goes to Map layers as points, as Geological Mapping imports it.
  const importAsMapLayer = (file) => parseVectorFile(file, (data, err, meta) => {
    if (meta?.vector) { sendToMapLayers(file, meta.vector); return; }
    // TASKS.csv #4107 — a KML / KMZ / GPX / GeoJSON is a map file too (the dialog's "Add to Map layers" said "no rows found" for a KML it had just read)
    if (LONLAT_MAP_FILE.test(file.name)) { addLonLatFile(file); return; }
    setNotices((p) => [...p, unreadNotice(file, err)]);
  });
  // TASKS.csv #4127 — one reader for a KML / KMZ / GPX / GeoJSON as map layers: the dialog's button above, and a .gpx / .geojson dropped on the 3D View
  const addLonLatFile = async (file, batched = false) => {
    try {
      const gone = startBatch(); // #5436 — taken before the read: the project the file was dropped on
      const layers = await lonLatMapLayers(file);
      if (!layers.length) setNotices((p) => [...p, asFailure(notice("{name}: no usable line / polygon features.", { name: file.name }))]);
      for (const l of layers) { if (gone(batched) || await sendToMapLayers(file, l) === false) return false; }
      if (layers.damaged?.length) { const hurt = (await import("../../lib/gpxGeojson.js")).damagedSaid(layers.damaged); setNotices((p) => [...p, { text: `${file.name}: ${hurt.text}.`, level: "error", more: hurt.more }]); } // TASKS.csv #5418
    } catch (e) { setNotices((p) => [...p, unreadNotice(file, e?.message)]); }
  };
  // TASKS.csv #2019 — files dropped on the Maps tab that need this import (points, tables, layer pickers), with what Maps already did

  // TASKS.csv #5765 — a custom layer out of our own export: back as that layer, not guessed into another. One of that name already there is asked
  // about, never doubled. -> true when its rows went in
  // -> the id of the layer of that name to write over; undefined: there is none; false: it stays as it is; null: the question was taken down
  const sameNameLayer = async (name, fileName) => {
    const there = (importStateRef.current.customLayers || []).find((l) => l.name === name);
    if (!there) return undefined;
    const ok = await askConfirm(tr("A custom layer named {name} is already there.\n\nOK — replace its rows with this file's.\nCancel — keep it as it is; this file is not imported.", { name }));
    if (ok === null) return null; // another project was shown
    if (!ok) { setNotices((p) => [...p, notice("{fileName}: not imported: the layer “{name}” is already there.", { fileName, name })]); return false; }
    return there.id;
  };
  const importOwnLayer = async (file, headers, own) => {
    const id = await sameNameLayer(own.name, file.name);
    if (id === null || id === false) return false;
    undoCheckpoint?.();
    await commitImportData({ target: "custom", fileName: file.name, headers, allRows: own.rows, mapping: own.mapping, customFields: own.customFields, customName: own.name, layerSettings: own.settings, replaceId: id, unseen: true });
    return true;
  };
  // a file that looks like one of ours, with no provenance.txt naming it: the import window, filled in
  const ownWindow = (own) => (own ? { ownTable: true, mapping: own.mapping, customName: own.name, customFields: own.customFields } : {});
  const openImportModal = (file, forceTarget, chosenLayer = null) => {
    if (chosenLayer || !/\.zip$/i.test(file?.name || "")) { openOneFile(file, forceTarget, chosenLayer); return; }
    const here = startBatch(); // #5755 — a .zip of CSV tables holds several: they go the way files dropped together do
    tableZipFiles(file).then((tables) => { if (here()) return; if (tables) handleDrop({ preventDefault() {}, dataTransfer: { files: tables } }); else openOneFile(file, forceTarget, chosenLayer); },
      (err) => { if (!here()) setNotices((p) => [...p, unreadNotice(file, err)]); });
  };
  const openOneFile = (file, forceTarget, chosenLayer) => {
    const gone = startBatch(); // #5436
    // TASKS.csv #5465 — on the status line while it is read: a language change meanwhile took its mapping dialog with it without a word
    const reading = tr("Reading {name}…", { name: fileShown(file) });
    setTaskProgress?.({ label: reading, pct: 0, indeterminate: true });
    parseVectorFile(file, (data, err, meta) => {
      setTaskProgress?.((cur) => (cur?.label === reading ? null : cur));
      if (gone()) return; // #5436 — read for a project no longer shown
      // TASKS.csv #288 — a multi-layer .zip/.gpkg reports its layers instead of importing the first
      // one; put the picker up and come back through this same function with the chosen layer name.
      if (meta?.layerOptions) { setLayerPicker({ file, forceTarget, options: meta.layerOptions }); return; }
      if (err || !data || !data.length) { setNotices((p) => [...p, unreadNotice(file, err)]); return; }
      if (isMapGeometry(meta) && forceTarget !== "custom") { sendToMapLayers(file, meta.vector); return; } // #609
      const headers = meta?.headers || Object.keys(data[0]);
      const own = !forceTarget || forceTarget === "custom" ? ownLayerPlan(file, headers, data) : null; // #5765
      if (own?.named) { importOwnLayer(file, headers, own); return; }
      if (own) forceTarget = "custom";
      if (!forceTarget && looksLikeMineralLog(headers, data)) { requestModuleAction("mineral-log-open", { file }); return; } // #5677 — a core scanner's mineral table: its own dialog
      if (!forceTarget && (looksLikeAssay(headers, file.name, data) || looksLikeSurfaceSamples(headers, data))) { // file.name: #1105; data: #2185; soils: #2268
        assayHandoffRef.current.push(assayHandoffOf(file, data, headers, meta)); handOverAssays(); // #1350; #2016
        return;
      }
      const unitRow = withUnitRow(file, headers, data, meta); data = unitRow.rows; // #5400
      const target = forceTarget || perHoleTarget(guessTargetFor(headers, file.name, data), headers, data); // #605: the file name as a hint; data: #2884; perHoleTarget: #3408
      const ll = lonLatForCollars(target, guessMapping(target, headers, data), headers, data); // #1235
      const mapping0 = azColFor(target, headers, data, ll ? ll.mapping : guessMapping(target, headers, data)); // #426; #2015
      const codeGuess = codeColumnGuess(target, headers, data, mapping0), mapping = codeGuess ? { ...mapping0, value: codeGuess.col } : mapping0; // #2889 — no name matched: the file's one code column, said as a guess
      const perRowEpsgCol = guessColumn(headers, EPSG_COL_ALIASES);
      const comps = companionLayers(target, headers, data, mapping); // #5998
      setImportModal({ ...unitRow.extra, ...companionPreset(comps, { layers: importStateRef.current?.layers, rows: data, fileName: file.name, forced: !!forceTarget }), ...(codeGuess ? { valueGuess: codeGuess } : {}), ...((() => { const h = depthUnitOf(target, mapping, data, importStateRef.current?.collars); return h ? { depthUnitHint: h } : {}; })()) /* #3692 */, ...(!forceTarget && target === "custom" && pointDensityFile(headers, file.name, data) ? { pointDensity: true } : {}) /* #3665 */, ...azRefFor(target, headers, data), ...(target === "survey" ? { customFields: surveyMethodFields(headers, data) } : target === "magsusc" ? { customFields: suscInstrumentFields(headers, data) } /* #2668 */ : dialogExtraFields(target, headers, data, mapping, [perRowEpsgCol, ...companionColumnsOf(comps)]) /* #3525 */) /* #2187 */, file, fileName: file.name, headers, rowCount: meta?.logTable ? meta.logTable.n : data.length, sampleRows: data.slice(0, 5), allRows: data, ...(meta?.logTable ? { logTable: meta.logTable } : {}) /* #3038 */, target, mapping, ...(forceTarget ? {} : guardGuess(target, mapping, headers, data, file.name)), ...dipConventionFields(data, dipColOf(target, mapping)) /* #2886 */, perRowEpsgCol, sourceEpsg: ll ? ll.sourceEpsg : meta?.detectedEpsg ? String(meta.detectedEpsg) : "", ...ownWindow(own) });
      if (meta?.note) setNotices((p) => [...p, `${fileShown(file)}:${meta.note}`]);
    }, chosenLayer);
  };
  // TASKS.csv #288 — {file, forceTarget, options} while the layer picker is open, null otherwise.

  // TASKS.csv #289 (QGIS-specialist review) — the Browser panel's file filter used to be
  // `[".csv", ".zip", ".shp", ".gpkg"]`, so .tif/.gxf rasters and .dxf CAD files — both fully
  // supported elsewhere in this app (RasterModule/GeophysicsModule/dxf.js) — never appeared as
  // importable in the tree at all. A geologist used to QGIS's Browser, where the Browser IS the one
  // place you pull in ANY supported file, reaches for it here for an airborne grid or a surveyor's
  // DXF and simply doesn't find it, with no explanation. The dispatch below is purely that filter-list
  // gap being closed: each extension is routed to the handler that already exists for it, so a file
  // picked from the Browser behaves exactly like the same file imported from its own module's button.
  // TASKS.csv #6051 — a dropped file that names no CRS, in a project with none: undefined, another project is shown and nothing more is done
  const askDropCrs = (gone, file, points) => askCrsOfPoints(() => importStateRef.current.project || project, { gone, pick: pickOf(file), file: file.name, points });
  const importBrowserFile = async (file, filePath, side = {}) => { // filePath: the Browser panel's (#2725); side: { world, xml, prj } dropped with a raster (#2901)
    const name = (file?.name || "").toLowerCase();
    // Drape elevation default, the rule RasterModule / GeophysicsModule use (#1505: above the collars under it, stacked over an
    // earlier raster, or at the depth the file name says). The per-raster elevation control on the Maps tab moves it after.
    // TASKS.csv #2294 — DXF lines without their own z: the #2269 rule (the highest collar on a project drilled from underground)
    const liveNow = importStateRef.current, defaultElevation = planElevation({ collars: liveNow.collars || collars, survey: liveNow.survey || [], voxelModels: liveNow.voxelModels || [], surfaceSamples: liveNow.surfaceSamples || [] }).z;
    if (/\.(tiff?|gxf|grd|ers)$/.test(name)) { // grd: #1347; ers: #4066
      try {
        const live = importStateRef.current;
        const gone = startBatch(); // #5436 — the project the file was picked in
        const chooseProjectEpsg = async (src, cur) => (gone(true) ? cur : (await adoptCrsIfEmpty(src, file.name)) || cur); // #607; #5436 taken down: stopped after the read
        // TASKS.csv #2901 — the side files dropped with it, read as the raster pane, the Maps plan drop and the Geophysics tab read them
        const rasterLib = await loadRaster();
        // TASKS.csv #4066 — an ER Mapper header picked in the Browser panel: its data file (same name, no extension) is read from the same folder
        if (/\.ers$/.test(name) && filePath && !ersDataOf(file)) { const [dat] = await readSiblingFiles(filePath, [ersDataName(await file.text(), file.name)]); setErsData(file, dat); }
        const worldFile = side.world ? rasterLib.parseWorldFile(await side.world.text(), side.world.name) : null;
        const { sideCrs, unread } = await sideFileCrs(side); // #4277 — the .xml, the .prj, then a Geosoft .gi
        const { raster, msg, crsAssumed } = await rasterLib.buildRasterImport(file, { epsg: projectTargetEpsg(live.project || project), defaultElevation, chooseProjectEpsg, tie: tieOf(live.project || project) /* #2743 — a tied mine grid: through its tie, as Maps and Geophysics do (#2587) */, worldFile, sideCrs });
        if (crsAssumed) await askDropCrs(gone, file, boxCorners(raster.bbox));
        if (gone(side.batched)) return false; // #5436 — another project was shown while it was read or asked about
        const drape = rasterDrapeElevation({ collars: live.collars || collars, voxelModels: live.voxelModels || [], surfaceSamples: live.surfaceSamples || [], bbox: raster.bbox, rasters: live.rasters || [], fileName: file.name, stations: live.layers?.geophys_pts /* #2868 */ }); // #1505
        noteFirstFile?.(file.name, importStateRef.current.projectIsEmpty); addRaster({ ...raster, elevation: drape.z });
        setNotices((p) => [...p, notice("{msg} {v} Set its opacity (or a Source CRS, if it landed in the wrong place) on the Maps tab.", { msg, v: drapeElevationNote(drape) }), ...(unread ? [asFailure(notice("\"{file}\" not read.", { file: unread }))] : [])]); // unread: #4277
      } catch (err) { setNotices((p) => [...p, readFailure([{ file, error: err }])]); } // #739; #5285
      return;
    }
    // TASKS.csv #1992 — a GOCAD PLine (.pl): one boundary layer per PLine object, its vertices' own elevations kept
    // TASKS.csv #2725 — a GOCAD Voxet picked in the Browser panel: its PROP_FILE side files are read from the .vo's own folder
    if (/\.vo$/.test(name)) { await importVoxet(file, filePath ? (h) => readSiblingFiles(filePath, h.props.map((p) => p.file)) : [file], !!filePath); return; }
    if (/\.pl$/.test(name)) {
      try {
        const here = startBatch(); // #5487 — the boundaries go to the project they were read in; so does what is said of them
        const { parseGocad, gocadCrsText } = await import("../../lib/gocad.js");
        const objs = parseGocad(await file.text()), plines = objs.filter((o) => o.type.toLowerCase() === "pline" && o.lines.length);
        if (!plines.length) throw new Error(tr("no GOCAD PLine with segments in it"));
        if (await askDropCrs(here, file, plines.flatMap((o) => o.lines.flat())) === undefined) return false;
        for (const o of plines) addBoundary({ name: o.name, polylines: o.lines, closedFlags: o.lines.map(() => false), useVertexZ: true, elevation: defaultElevation });
        const crs = gocadCrsText(plines[0].crs), { gocadUnitText } = await import("../../lib/gocadUnits.js"); // #5684
        if (!here(true)) setNotices((p) => [...p, notice("Imported \"{name}\": {n} boundary layer(s), {lines} line(s), under Geophysics → Boundaries. Coordinates taken as the project's{v}.{w}", { name: file.name, n: plines.length, lines: plines.reduce((s, o) => s + o.lines.length, 0), v: crs ? tr(" (the file names \"{crs}\")", { crs }) : "", w: gocadUnitText(plines.map((o) => o.crs)) })]);
      } catch (err) { setNotices((p) => [...p, readFailure([{ file, error: err }])]); }
      return;
    }
    // TASKS.csv #4620 — a Surpac DTM picked in the Browser panel: its string file (named on its first line) is read from the same folder
    if (/\.dtm$/.test(name)) {
      let extras = side.files || [];
      if (filePath && !extras.length) { const { surpacDtmStrName } = await import("../../lib/surpacDtm.js"); const head = await file.slice(0, 1024).text(); extras = await readSiblingFiles(filePath, [surpacDtmStrName(head), file.name.replace(/\.dtm$/i, ".str")]); }
      importSolidFile(file, extras);
      return;
    }
    // TASKS.csv #4081 — a Surpac string file (.str): one boundary layer per string number, the points' own elevations kept
    if (/\.str$/.test(name)) {
      try {
        const here = startBatch(); // #5487 — the boundaries go to the project they were read in; so does what is said of them
        const { isSurpacStr, parseSurpacStr } = await import("../../lib/surpacStr.js");
        const text = await file.text();
        const r = isSurpacStr(text, file.name) ? parseSurpacStr(text, file.name.replace(/\.str$/i, "")) : null;
        if (!r?.specs.length) throw new Error(tr("no Surpac lines")); // not a Surpac file, or single points only
        if (await askDropCrs(here, file, r.specs.flatMap((sp) => sp.polylines.flat())) === undefined) return false;
        for (const sp of r.specs) addBoundary({ ...sp, elevation: defaultElevation });
        if (!here(true)) setNotices((p) => [...p, notice("Imported \"{name}\": {n} boundary layer(s), {lines} line(s), under Geophysics → Boundaries. Coordinates taken as the project's{v}.{w}", { name: file.name, n: r.specs.length, lines: r.segments, v: "", w: (r.noZ ? " " + tr("{n} point(s) with no elevation left out.", { n: r.noZ.toLocaleString() }) /* #5686 */ : "") + (r.spots ? " " + tr("{n} single point(s) skipped.", { n: r.spots }) : "") })]);
      } catch (err) { setNotices((p) => [...p, readFailure([{ file, error: err }])]); } // #739; #5285
      return;
    }
    if (/\.dxf$/.test(name)) {
      try {
        const here = startBatch(); // #5487 — the boundaries go to the project they were read in; so does what is said of them
        // TASKS.csv #408 — one boundary per DXF layer, keeping Z; a face-only DXF is a solid.
        const { dxfToBoundaries, dxfSkippedText } = await import("../../lib/dxf.js"); // #552 — on demand; dxfSkippedText: #550
        const { readDXF } = await import("../../lib/dxfEncode.js"), { dxfUnitNote } = await import("../../lib/dxfUnits.js"); // #5369, #5685
        const text = await readDXF(file), unitNote = dxfUnitNote(text), specs = dxfToBoundaries(text, file.name.replace(/\.dxf$/i, ""));
        if (await askDropCrs(here, file, specs.flatMap((sp) => sp.polylines.flat())) === undefined) return false;
        specs.forEach((sp) => addBoundary({ ...sp, elevation: defaultElevation }));
        const n3d = specs.filter((sp) => sp.useVertexZ).length;
        if (!here(true)) setNotices((p) => [...p, notice("Imported \"{name}\": {specs} boundary layer(s) ({v} string(s)){v2}, under Geophysics → Boundaries. Coordinates taken as the project's.{v3}{v4}", { name: file.name, specs: specs.length, v: specs.reduce((t, sp) => t + sp.polylines.length, 0), v2: n3d ? tr(", {n3d} with real 3D elevations", { n3d }) : "", v3: specs[0]?.dxfZerosDropped ? tr(" Every elevation is 0: read as a 2D plan.") : "", v4: dxfSkippedText(specs[0]?.dxfSkipped) ? ` ${dxfSkippedText(specs[0].dxfSkipped)[0].toUpperCase()}${dxfSkippedText(specs[0].dxfSkipped).slice(1)}.` : "" }), ...(unitNote ? [notice(unitNote)] : [])]); // #550
      } catch (err) {
        if (err.facesOnly) { importSolidFile(file); return; } // #408 — 3DFACE / polyface only: import as a solid
        setNotices((p) => [...p, readFailure([{ file, error: err }])]);
      }
      return;
    }
    openImportModal(file);
  };

  // same pipeline as CSV import, just fed from a database query result instead of a parsed file
  const openImportFromRows = async ({ headers, rows, sourceName, dbSource = null }) => { // dbSource: TASKS.csv #1963
    if (!rows.length) return;
    // TASKS.csv #917 — Matt: "the geochem module doesn't give me an option to import assays straight from the database".
    // An assay table (from the Browser panel or Connect to database) is handed to Geochem's assay dialog, which needs
    // the element checklist, instead of a notice telling the user to go there.
    // #952 — a long table (analyte + value columns, one row per element) has no element columns to count
    if (looksLikeAssay(headers, sourceName, rows) || (await import("../../lib/longAssays.js")).detectLongAssay(headers)) { // rows: #2185 — // on demand: off the startup bundle
      setDbModalOpen(false);
      requestModuleAction("import-assay-rows", { headers, rows, sourceName, dbSource });
      goToModule("geochem");
      setNotices((p) => [...p, isSurfaceSampleTable(headers, rows) // #975 — Geochem opens a surface-sample table in its surface import
        ? notice("{name} looks like a table of surface samples (coordinates, no from / to), so it opened in Geochem's surface-sample import, where you choose the elements.", { name: sourceName })
        : notice("{name} looks like an assay table, so it opened in Geochem's assay import, where you choose the elements.", { name: sourceName })]); // #995 — the tab switch is said
      return;
    }
    const target = perHoleTarget(guessTargetFor(headers, sourceName, rows), headers, rows); // #605; rows: #2884; #3408
    const ll = lonLatForCollars(target, guessMapping(target, headers, rows), headers, rows); // #1235
    const mapping0 = azColFor(target, headers, rows, ll ? ll.mapping : guessMapping(target, headers, rows)); // #426; #2015
    const codeGuess = codeColumnGuess(target, headers, rows, mapping0), mapping = codeGuess ? { ...mapping0, value: codeGuess.col } : mapping0; // #2889
    const perRowEpsgCol = guessColumn(headers, EPSG_COL_ALIASES), comps = companionLayers(target, headers, rows, mapping); // #5998
    setImportModal({ dbSource, ...companionPreset(comps, { layers: importStateRef.current?.layers, rows, fileName: sourceName }), ...(codeGuess ? { valueGuess: codeGuess } : {}), ...dialogExtraFields(target, headers, rows, mapping, [perRowEpsgCol, ...companionColumnsOf(comps)]) /* #3525 */, ...azRefFor(target, headers, rows), fileName: sourceName, headers, rowCount: rows.length, sampleRows: rows.slice(0, 5), allRows: rows, target, mapping, ...guardGuess(target, mapping, headers, rows, sourceName), ...dipConventionFields(rows, dipColOf(target, mapping)) /* #2886 */, perRowEpsgCol, ...(ll ? { sourceEpsg: ll.sourceEpsg } : {}) });
    setDbModalOpen(false);
  };

  // Does the actual import given a fully-resolved {target, mapping, allRows, dipConvention, fileName}
  // — split out from the modal's "Import" button handler so a multi-file drag-and-drop (see
  // handleDrop/processImportQueue below) can commit files it's confident about without ever opening
  // the modal, while still routing through the exact same logic or one that needs confirmation.
  // Returns false (and leaves the caller to show a notice) if required fields aren't mapped.
  // TASKS.csv #605 — the rows committed so far by the drop being drained (null outside a multi-file drop):
  // a later file of the SAME drop adds to them instead of replacing them by hole (replaceRowsByHole keepRows).
  const keepBatch = (rows) => { if (batchRowsRef.current) rows.forEach((r) => batchRowsRef.current.add(r)); return rows; };
  // TASKS.csv #5324 — the contact picks left out, soft or in a named set follow their interval into the re-imported log. -> how many found none
  const keepPicks = (layerKey, newRows) => {
    const P = importStateRef.current.picks, oldRows = importStateRef.current.layers?.[layerKey];
    if (!P || !oldRows?.length) return 0;
    const move = (lists) => followIntercepts(lists, layerKey, oldRows, newRows);
    const now = move({ excluded: P.excludedIntercepts, soft: P.softIntercepts, sets: P.interceptSets });
    if (now.excluded !== P.excludedIntercepts) P.setExcludedIntercepts((v) => move({ excluded: v }).excluded);
    if (now.soft !== P.softIntercepts) P.setSoftIntercepts((v) => move({ soft: v }).soft);
    if (now.sets !== P.interceptSets) P.setInterceptSets((v) => move({ sets: v }).sets);
    return now.lost;
  };
  // TASKS.csv #1647 — the north a file states for its azimuths (collars, survey, structures), pre-set in the dialog
  // TASKS.csv #1649 / #1502 (reviews #1645 Copley, #1497 Lawyers) — a guessed log layer that already holds rows from ANOTHER file for
  // the same holes: importing there replaces (or, in one drop, mixes into) the real log. Copley's QuickLog was pre-set to Alteration
  // (279 rows of the real log), SWIR_Halo to Veins; Lawyers' Vein Min was appended into Mineralization unseen.
  // -> { target, n, src, holes } or null.
  const layerOverlap = (target, mapping, rows, fileName) => layerOverlapOf(importStateRef.current.layers, target, mapping, rows, fileName); // #1649 — lib/viewer/layerOverlap.js (the hook reads it too)
  // the dialog's pre-set: such a guess is never committed unseen, and the dialog says what it replaces (#1649). TASKS.csv #2021 — it stays the
  // recognized layer (a corrected log re-imported under another name became a custom layer of an all-blank column), with the note and Custom
  // layer one choice away; the value never preselects a column that is blank on every row
  const guardGuess = (target, mapping, headers, rows, fileName) => {
    const ov = layerOverlap(target, mapping, rows, fileName);
    const m = skipBlankValue(mapping, headers, rows);
    return ov ? { target, mapping: m, guessNote: ov } : { target, mapping: m };
  };
  const keptNorth = (target) => northKept(importStateRef.current?.project, target);
  // a table with azimuths, no north stated in the file and none recorded: the dialog asks (a queued one opens it)
  const northToAsk = (target, mapping) => importHasAzimuths(target, mapping) && !keptNorth(target).azimuthRef;
  const azRefFor = (target, headers, rows) => northFields(target, headers, rows, importStateRef.current?.project);
  const azColFor = azimuthColumn;
  // TASKS.csv #2341 — the file's columns this import did not read, named in the notice ("Add one under Extra fields to keep it")
  const leftOutText = (data, rows, extra = []) => {
    const hdrs = data.headers?.length ? data.headers : Object.keys(rows?.[0] || {});
    const left = columnsLeftOut(hdrs, rows, [...Object.values(data.mapping || {}), ...(data.customFields || []).map((f) => f.column), data.perRowEpsgCol, data.rowFilter?.col, ...companionColumnsOf(companionsOn(companionLayers(data.target, hdrs, rows, data.mapping), data.companionsOff)) /* #5278, #5998 — read as other layers */, ...extra]);
    return left.length ? " " + tr("{n} column(s) of the file were not imported: {cols}. Add one under Extra fields in the import dialog to keep it.", { n: left.length, cols: left.slice(0, 8).join(", ") + (left.length > 8 ? ", …" : "") }) : "";
  };
  // TASKS.csv #3307 (Matt, 2026-11-13) — a Mineralization table logged as an amount per mineral (py_sum, sph_sum … or MN_CPY_pct …, no code column):
  // "mineralization should be categorized as minerals and values not just values"; "field Value should be Total Min … the total min field will add
  // them up". The one Mineralization layer (the default; #3205's one layer per mineral stays a choice): each interval's code is its dominant mineral
  // (or the chosen one), its value Total min, and every ticked mineral with its text companions (_dist, _morph) a field. Done here, before the
  // commit, so the dialog, a queued drop and a database reload all get it; a database import still records the dialog's own choices.
  const commitImportData = (data) => {
    // TASKS.csv #3052 — a composition (components summing to 100) on a Lithology, Mineralization or Custom import: the same rewrite, its code the
    // dominant component (MIXED under the threshold), its share kept as a field
    const tg = data?.target, plan = (tg === "mnlgy" || tg === "litho" || tg === "custom") && perMineralLib ? perMineralLib.mineralPlan(tg, data.headers || Object.keys(data.allRows?.[0] || {}), data.allRows || [], data.mapping || {}, data) : null;
    if (!plan || plan.mode !== "single" || (tg !== "mnlgy" && !plan.composition)) return commitImportDataRaw(data);
    const fileName = String(data.fileName ?? "").replace(/ \(\d+ more queued\)$/, "");
    const out = perMineralLib.singleMineralRows(data.allRows, data.mapping, plan, plan.colourBy);
    if (plan.composition) { // #3052
      if (!out.rows.length) { setNotices((p) => [...p, describeError({ what: tr("{fileName}: nothing was added: no interval has a share in the ticked components.", { fileName }), next: tr("Tick the columns that hold the components, then import it again.") })]); return false; }
      const comp = plan.composition, mixed = out.rows.filter((r) => r[perMineralLib.MIN_CODE_COL] === perMineralLib.MIXED).length;
      setNotices((p) => [...p, tr("{fileName}: {n} components summing to 100: each interval is coded by its dominant one, MIXED where none reaches {t} % ({mixed}); every component is kept as a field.", { fileName, n: plan.cols.length, median: comp.median, t: plan.mixedBelow, mixed: mixed.toLocaleString() })
        + (comp.off ? " " + tr("{n} interval(s) sum to more than 5 away from 100 ({holes}): check them in the file.", { n: comp.off.toLocaleString(), holes: comp.offHoles.join(", ") + (comp.offHoles.length >= 8 ? ", …" : "") }) : "")
        + (out.none ? " " + tr("{n} interval(s) with no component logged are not in the layer.", { n: out.none.toLocaleString() }) : "")
        + (plan.blank.length ? " " + blankText(plan.blank) : "") + noHoleText(out.noHole) /* #6080 */]);
      const own = (data.customFields || []).filter((f) => !out.customFields.some((g) => g.column === f.column) && !plan.cols.some((c) => c.col === f.column));
      return commitImportDataRaw({ ...data, allRows: out.rows, mapping: out.mapping, customFields: [...own, ...out.customFields], recordAs: data });
    }
    if (!out.rows.length) { setNotices((p) => [...p, describeError({ what: tr("{fileName}: nothing was added: no interval has an amount in the ticked mineral columns.", { fileName }), next: tr("Tick the mineral columns that hold amounts, then import it again.") })]); return false; }
    const codes = plan.cols.map((c) => perMineralLib.mineralCode(c.col));
    const lead = (tr("{fileName}: mineralization from {n} mineral column(s) ({list}), coloured by {by}; its value is Total min, their sum, and each mineral is kept as a field.", { fileName, n: plan.cols.length, list: plan.cols.map((c, k) => `${c.col} = ${codes[k]}`).join(", "), by: plan.colourBy === "dominant" ? tr("its dominant mineral") : perMineralLib.mineralCode(plan.colourBy) })
      + (out.none ? " " + tr("{n} interval(s) with none of them logged are not in the layer.", { n: out.none.toLocaleString() }) : "")
      + (out.outside ? " " + tr("{n} negative value(s) were left out.", { n: out.outside.toLocaleString() }) : "")
      + (plan.blank.length ? " " + blankText(plan.blank) : ""));
    if (!data.results) setNotices((p) => [...p, lead + noHoleText(out.noHole)]); // #6080
    const own = (data.customFields || []).filter((f) => !out.customFields.some((g) => g.column === f.column));
    return commitImportDataRaw({ ...data, allRows: out.rows, mapping: out.mapping, customFields: [...own, ...out.customFields], recordAs: data, resultLead: lead, resultNoHole: out.noHole, resultFrom: plan.cols.map((c) => c.col).join(", ") });
  };
  const commitImportDataRaw = async (data) => {
    const { target, mapping, allRows: allRowsIn, dipConvention, fileName: shownName, sourceEpsg, perRowEpsgCol, customFields, azimuthDate, betaRefLine, unseen = false, dbSource = null, reload = null } = data; // dbSource, reload: #1963 (reload: an object the collar diff is written to; no overwrite question)
    const hasAz = importHasAzimuths(target, mapping); // #5650 — a north choice left on a file with no bearings changes nothing
    const azimuthRef = hasAz ? data.azimuthRef : "", azimuthGridEpsg = hasAz ? data.azimuthGridEpsg : "";
    // TASKS.csv #1506 (review #1497) — the dialog's title carries the drop's queue count ("Min Domain.csv (10 more queued)"), and it
    // became the custom layer's name, each row's source (_src) and every notice: the bare file name from here on
    const fileName = String(shownName ?? "").replace(/ \(\d+ more queued\)$/, "");
    const intoEmpty = importStateRef.current.projectIsEmpty; // #5935
    // TASKS.csv #2330 — the row filter: the user's, else a Superseded / Current flag column's preset (also on a drop committed unseen)
    const rowFilter = data.rowFilter !== undefined ? data.rowFilter : defaultRowFilter(Object.keys(allRowsIn?.[0] || {}).length ? Object.keys(allRowsIn[0]) : (data.headers || []), allRowsIn, { qc: target !== "assays" }); // qc: #3207
    const { rows: filteredRows, dropped: rowsFiltered } = applyRowFilter(allRowsIn, rowFilter);
    // TASKS.csv #4149 — a downhole table whose ids match no collar: the ticked id map applied (1 -> RCKD-24-001), and what is still unmatched said, for every layer (the survey says its own, #3202)
    let allRows = filteredRows;
    if (target !== "collars" && target !== "survey" && mapping?.hole_id) {
      const liveCollars = importStateRef.current.collars || [];
      let nc = surveyIdsWithoutCollar(holeRows(allRows, mapping.hole_id, mapping), liveCollars, mapping.hole_id);
      const idMap = nc && data.mapCollarIds ? collarIdMap(nc.ids, liveCollars) : null;
      if (idMap) { allRows = allRows.map((r) => { const k = String(r[mapping.hole_id] ?? "").trim(); return idMap.map[k] ? { ...r, [mapping.hole_id]: idMap.map[k] } : r; }); nc = surveyIdsWithoutCollar(holeRows(allRows, mapping.hole_id, mapping), liveCollars, mapping.hole_id); }
      if (nc) setNotices((p) => [...p, `${fileName}: ${noCollarText(nc)}`]);
    }
    // TASKS.csv #2391 — an interval table whose rows overlap within a hole: say how many, and the column that probably marks the out-of-date ones
    if (mapping?.hole_id && mapping?.from && mapping?.to && target !== "assays") {
      const o = overlapSummary(allRows, { hole: mapping.hole_id, from: mapping.from, to: mapping.to }, Object.keys(allRows?.[0] || {}));
      if (overlapWorthSaying(o) && o.col) setNotices((p) => [...p, notice("{fileName}: {n} of {total} interval(s) overlap another of the same hole, in {holes} hole(s); {pct}% of them have {col} = {value}, which may mark the out-of-date rows: the import's row filter can leave them out.", { fileName, n: o.n.toLocaleString(), total: o.total.toLocaleString(), holes: o.holes, pct: Math.round(o.share * 100), col: o.col, value: o.value || "(blank)" })]);
    }
    if (rowsFiltered) setNotices((p) => [...p, appendNotice(notice("{fileName}: {n} row(s) left out by the row filter ({col} kept only where it is {values}).", { fileName, n: rowsFiltered.toLocaleString(), col: rowFilter.col, values: rowFilter.keep.map((v) => v || "(blank)").join(", ") }),
      rowFilterAlsoText(rowFilter))]); // also: #3207 follow-up; every one: #5191
    // TASKS.csv #2159 — the mapped columns' no-data codes (-999, -999.25, -9999, -99999), read as missing by num(): counted and said once
    {
      const cols = [...new Set(Object.values(mapping || {}).filter(Boolean))], hits = new Map();
      for (const r of allRows || []) for (const c of cols) { const v = r[c]; if (v != null && v !== "" && isNullSentinel(v)) hits.set(c, (hits.get(c) || 0) + 1); }
      if (hits.size) setNotices((p) => [...p, notice("{fileName}: {n} value(s) written as a no-data code (-999, -999.25, -9999, -99999) were read as missing: {cols}.", { fileName, n: [...hits.values()].reduce((a, b) => a + b, 0).toLocaleString(), cols: [...hits].map(([c, k]) => `${c} ${k.toLocaleString()}`).join(", ") })]);
    }
    // TASKS.csv #396 — convert azimuths measured from true or magnetic north to the project grid, per hole
    // location (declination and convergence vary across a property). Returns the rows plus a notice.
    const applyAzimuthRef = (rows, locate) => {
      // TASKS.csv #2179 (review #2174, WA mine grid) — with no project CRS chosen, true / magnetic north (and another CRS's grid north)
      // were converted with the PLACEHOLDER's grid convergence (EPSG:3156, British Columbia) for a Western Australian mine grid
      const crsUnset = (importStateRef.current.project || project)?.crsSet === false;
      const converting = (azimuthRef && azimuthRef !== "grid") || (azimuthGridEpsg && !isMineSource(azimuthGridEpsg) /* #2811 — the mine grid is handled by applyGridOf */ && target !== "collars");
      if (crsUnset && converting && rows.some((r) => Number.isFinite(r.azimuth))) {
        // TASKS.csv #2491 — a local grid tied to a CRS (#2288) knows its north: true / magnetic -> the tie CRS's grid -> the local grid
        const live = importStateRef.current.project || project, tie = tieOf(live);
        // TASKS.csv #2661 — an untied grid with its north typed (Maps > Project CRS > Local mine grid): a true bearing B is B - north
        const typedNorth = !tie ? untiedNorthOf(live) : null;
        if (typedNorth != null && azimuthRef === "true" && !(azimuthGridEpsg && target !== "collars")) {
          let fixed = 0;
          const out = rows.map((r) => { if (!Number.isFinite(r.azimuth)) return r; fixed++; return { ...r, azimuth: trueToUntiedGrid(r.azimuth, typedNorth) }; });
          return { rows: out, note: fixed ? tr(" {fixed} azimuth(s) converted from true north to the local grid's north, which the project gives as {deg}° from true north (east positive).", { fixed, deg: typedNorth }) : "", converted: fixed > 0 };
        }
        if (tie && (azimuthRef === "true" || azimuthRef === "magnetic") && !(azimuthGridEpsg && target !== "collars")) {
          let fixed = 0, example = null; const failed = new Set();
          const out = rows.map((r) => {
            if (!Number.isFinite(r.azimuth)) return r;
            const loc = locate(r);
            let o = null; try { o = loc ? localGridAzimuthOffset(azimuthRef, tie, loc.x, loc.y, azimuthDate) : null; } catch { o = null; }
            if (!o) { failed.add(r.hole_id); return r; }
            fixed++; if (!example) example = o;
            return { ...r, azimuth: wrap360(r.azimuth + o.offset) };
          });
          const sgn = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
          const note = (fixed ? tr(" {fixed} azimuth(s) converted from {north} to the local grid's north through its tie to EPSG:{epsg} (at the first hole: {parts}).", { fixed, north: azimuthRef === "magnetic" ? tr("magnetic north") : tr("true north"), epsg: tie.epsg, parts: [example.declination != null ? tr("declination {v}°", { v: sgn(example.declination) }) : "", tr("grid convergence {v}°", { v: sgn(example.convergence) }), tr("grid rotation {v}°", { v: sgn(example.rotationDeg) })].filter(Boolean).join(", ") }) : "")
            + (failed.size ? tr(" {size} hole(s) could not be converted (no collar location) and were left as-is: {v}.", { size: failed.size, v: [...failed].slice(0, 6).join(", ") }) : "");
          return { rows: out, note, converted: fixed > 0 };
        }
        if (tie && (!azimuthRef || azimuthRef === "grid")) return applyGridOf(rows, locate, tie); // TASKS.csv #5304
        if (live?.localGrid) return { rows, note: tr(" Tie the local grid (Maps > Coordinates) and import this file again: its north is not known, so the azimuths were left as in the file, from {north}.", { north: azimuthRef === "magnetic" ? tr("magnetic north") : azimuthRef === "true" ? tr("true north") : tr("another grid's north") }), crsUnset: true }; // #2491
        return { rows, note: tr(" Choose the project CRS (status bar) and import this file again: the azimuths were left as in the file, not turned to grid north."), crsUnset: true };
      }
      if (!azimuthRef || azimuthRef === "grid") return applyGridOf(rows, locate);
      const epsg = (importStateRef.current.project || project)?.epsg;
      const cache = new Map();
      let fixed = 0; const failed = new Set(); let example = null;
      const out = rows.map((r) => {
        if (!Number.isFinite(r.azimuth)) return r;
        const loc = locate(r);
        const key = loc ? `${Math.round(loc.x / 100)},${Math.round(loc.y / 100)}` : null; // 100 m cells: same offset to <0.01 deg
        let o = key ? cache.get(key) : null;
        if (key && o === undefined) { try { o = azimuthToGridOffset(azimuthRef, loc.x, loc.y, epsg, azimuthDate); } catch { o = null; } cache.set(key, o); }
        if (!o) { failed.add(r.hole_id); return r; }
        fixed++; if (!example) example = o;
        return { ...r, azimuth: wrap360(r.azimuth + o.offset) };
      });
      const what = azimuthRef === "magnetic" ? `magnetic north (IGRF-14 at ${azimuthDate}: declination ${example?.declination >= 0 ? "+" : ""}${example?.declination?.toFixed(2)}°, grid convergence ${example?.convergence >= 0 ? "+" : ""}${example?.convergence?.toFixed(2)}° at the first hole)` : `true north (grid convergence ${example?.convergence >= 0 ? "+" : ""}${example?.convergence?.toFixed(2)}° at the first hole)`;
      const note = (fixed ? tr(" {fixed} azimuth(s) converted from {what} to grid north.", { fixed, what }) : "")
        + (failed.size ? tr(" {size} hole(s) could not be converted (no collar location or project CRS) and were left as-is: {v}.", { size: failed.size, v: [...failed].slice(0, 6).join(", ") }) : "");
      return { rows: out, note };
    };
    // TASKS.csv #490 — survey / structure azimuths measured from the grid north of ANOTHER CRS (e.g. a survey
    // file from a contractor working in the neighbouring UTM zone). These files have no coordinates, so each
    // hole's collar (project CRS) is taken back into that CRS and the bearing is rebuilt in the project grid.
    function applyGridOf(rows, locate, tie = null) { // tie: TASKS.csv #5304 — the project is a local grid tied to a CRS, and the bearings come onto it through the tie
      const projEpsg = (importStateRef.current.project || project)?.epsg;
      const noCollarAzNote = (failed) => { const note = failed.size ? tr(" {size} hole(s) have no collar yet, so their azimuths were left as they are: {v}.", { size: failed.size, v: [...failed].slice(0, 6).join(", ") }) : ""; return note; }; // #4691: both paths (a notice)
      // TASKS.csv #2811 — 'Grid of' the local mine grid: a grid bearing is turned by the grid's rotation (as Surface Geology's structures, #2684); on
      // a project with no CRS its numbers are the project's own grid, nothing to turn; with no mine grid set up, left as they are and said
      if (target !== "collars" && isMineSource(azimuthGridEpsg)) {
        const ms = mineSourceOf(importStateRef.current.project || project);
        if (ms?.kind === "none") return { rows, note: tr(" Azimuths left as they are: the project has no mine grid to read them on (set one up under Maps > Project CRS).") };
        const rot = ms?.kind === "tie" ? Number(ms.mg?.tie?.rotationDeg) || 0 : 0;
        // TASKS.csv #4691 — the tie's CRS is not the project's (the project moved since): the convergence between the two at each hole too, through its collar
        const mg = ms?.kind === "tie" ? ms.mg : null, zones = !!(mg && Number(projEpsg) && Number(mg.tie.epsg) && Number(projEpsg) !== Number(mg.tie.epsg));
        if (!rot && !zones) return { rows, note: "" };
        const toMine = zones ? projectToMine(mg, projEpsg) : null;
        let fixed = 0, deg = -rot; const failed = new Set();
        const out = rows.map((r) => {
          if (!Number.isFinite(r.azimuth)) return r;
          if (!zones) { fixed++; return { ...r, azimuth: wrap360(r.azimuth - rot) }; }
          const loc = locate(r), [lx, ly] = loc && Number.isFinite(loc.x) && Number.isFinite(loc.y) ? toMine(loc.x, loc.y) : [NaN, NaN];
          if (!Number.isFinite(lx) || !Number.isFinite(ly)) { failed.add(r.hole_id); return r; }
          const a = mineBearingToProject(mg, projEpsg, lx, ly, r.azimuth);
          if (!fixed) deg = bearingTurn(r.azimuth, a);
          fixed++; return { ...r, azimuth: a };
        });
        return { rows: out, note: (fixed ? tr(" {fixed} azimuth(s) turned from the mine grid's north to the project grid ({deg}°).", { fixed, deg: deg.toFixed(2) }) : "") + noCollarAzNote(failed) };
      }
      if (target === "collars" || !azimuthGridEpsg || !projEpsg || (!tie && Number(azimuthGridEpsg) === Number(projEpsg))) return { rows, note: "" };
      const known = !tie || tieReaches(tie, azimuthGridEpsg), fwd = tie ? projectToMine({ tie }, azimuthGridEpsg) : pointTransform(azimuthGridEpsg, projEpsg), inv = tie ? mineToProject({ tie }, azimuthGridEpsg) : pointTransform(projEpsg, azimuthGridEpsg);
      if (!known || !fwd || !inv) return { rows, note: tr(" Azimuths left as they are: EPSG:{azimuthGridEpsg} isn't a CRS GeoStrix can convert.", { azimuthGridEpsg }) };
      let fixed = 0, maxTurn = 0; const failed = new Set();
      const out = rows.map((r) => {
        if (!Number.isFinite(r.azimuth)) return r;
        const loc = locate(r);
        if (!loc || !Number.isFinite(loc.x) || !Number.isFinite(loc.y)) { failed.add(r.hole_id); return r; }
        const [sx, sy] = inv(loc.x, loc.y);
        const a = turnGridBearing(fwd, sx, sy, r.azimuth);
        fixed++; maxTurn = Math.max(maxTurn, Math.abs(bearingTurn(r.azimuth, a)));
        return { ...r, azimuth: a };
      });
      const note = (fixed ? tr(" {fixed} azimuth(s) turned from the grid north of {v} to the project grid (up to {maxTurn}°).", { fixed, v: crsName(azimuthGridEpsg) || tr("EPSG:{azimuthGridEpsg}", { azimuthGridEpsg }), maxTurn: maxTurn.toFixed(2) }) : "")
        + noCollarAzNote(failed);
      return { rows: out, note };
    }
    if (AZ_TARGETS.has(target) && azimuthRef === "magnetic" && !/^\d{4}-\d{2}-\d{2}$/.test(azimuthDate || "")) { // AZ_TARGETS: #2895 — a magnetic choice left from another kind does not block a log
      setNotices((p) => [...p, asFailure(notice("{fileName}: magnetic azimuths need the survey date to work out the declination — nothing was imported.", { fileName }))]);
      return false;
    }
    if (AZ_TARGETS.has(target) && azimuthRef) importStateRef.current.setAzimuthNorth?.(target, azimuthRef, azimuthDate); // TASKS.csv #3588 (6) — kept with the project, read back in the Survey row's tooltip
    const liveCollarAt = (() => { const m = new Map((importStateRef.current.collars || []).map((c) => [c.hole_id, c])); return (r) => m.get(r.hole_id) || null; })();
    const schema = TARGET_SCHEMAS[target];
    const logChans = logChannelsFor(target, Object.keys(allRows[0] || {}), allRows, mapping, data.logChannels); // #2160 — the channels are the values
    // TASKS.csv #2891 — Recovery % with no Value column: computed from core loss (or recovered length) and the drilled run, unless declined
    const recCalc = target === "recovery" && !mapping.value && !data.recoveryCalcOff ? recoveryColumns(Object.keys(allRows[0] || {})) : null;
    // TASKS.csv #3205 — a log in visual per cent per mineral: one layer per ticked mineral column (and the opt-in sulphide total); no Value needed
    const minPlan = !logChans && perMineralLib ? perMineralLib.mineralPlan(target, data.headers || Object.keys(allRows[0] || {}), allRows, mapping, data) : null;
    // TASKS.csv #2399 — a per-hole table with no coordinates, every row an existing hole: its columns merged onto those holes' attributes
    const noXYJoin = target === "collars" && (!mapping.x || !mapping.y) ? perHoleJoinOf(allRows, mapping, importStateRef.current.collars || []) : null;
    if (noXYJoin?.noXY) {
      const add = perHoleAttrs(allRows, mapping.hole_id, isNullSentinel);
      setCollars((prev) => prev.map((c) => { const a = add.get(String(c.hole_id).trim()); return a && Object.keys(a).length ? { ...c, attrs: { ...(c.attrs || {}), ...a } } : c; }));
      setNotices((p) => [...p, notice("{fileName}: {cols} joined onto {n} hole(s) as per-hole values (Identify shows them on each hole); blanks and no-data codes left out.", { fileName, cols: noXYJoin.columns.slice(0, 8).join(", ") + (noXYJoin.columns.length > 8 ? "…" : ""), n: noXYJoin.n })]);
      return;
    }
    // TASKS.csv #5409 — the custom layers a database import makes are tagged with the table they came from, so a reload replaces them. A
    // custom import's record and layers share a slot, so two imports from one table stay two
    const dbSlot = !dbSource ? "" : reload ? data.dbSlot || "" : target === "custom" ? `s${Date.now().toString(36)}` : "";
    // one custom layer into the scene and the list; on a reload its rows go into the layer the last import made: the same id, so its
    // colour, visibility, group and place in the list stay (rows: the plain rows, for the stamp)
    let feetLooked = false; // #5750 — once an import, on its first layer
    const putCustomLayer = (layer, rows, part, visible) => {
      const fresh = isTable(layer.rows) ? publishedLayers([layer])[0] : layer;
      const tag = dbSource?.profile ? { from: dbImportFrom(target, dbSource), slot: dbSlot, part, stamp: dbStamp(rows) } : null;
      const added = tag ? layerWith(fresh, { fromDb: tag }) : fresh;
      if (reload && tag) {
        const patched = (l) => Object.defineProperty(layerWith(l, { notes: layer.notes, binM: layer.binM, fromDb: tag }), "rows", { ...Object.getOwnPropertyDescriptor(fresh, "rows"), enumerable: true, configurable: true });
        // #5729 — the old layer is looked for in the list being written, never in the view's copy of whatever is shown
        setCustomLayers((p) => { const old = findDbLayer(p, tag, layer.name); return old ? p.map((l) => (l.id === old.id ? patched(l) : l)) : [...p, added]; });
        if (!visible) sampleLithOnly.hideCustom(layer.id); // the view's sync hides it only if it was added: a key written here stayed in the project for a layer that wasn't
        return;
      }
      if (data.replaceId) { setCustomLayers((p) => p.map((l) => (l.id === data.replaceId ? Object.defineProperty(layerWith(l, data.layerSettings || {}), "rows", { ...Object.getOwnPropertyDescriptor(fresh, "rows"), enumerable: true, configurable: true }) : l))); return; } // #5765
      setCustomLayers((p) => [...p, added]); // its 3D group is made by the view's sync (#5718)
      setCustomVisible((p) => ({ ...p, [layer.id]: visible }));
      if (feetLooked) return;
      feetLooked = true;
      const { collars: holes, survey: stations } = importStateRef.current;
      import("../../lib/dataQC.js").then(({ importCheckSummary }) => {
        const msg = importCheckSummary(rows.map((r) => ({ hole_id: r.hole_id, to: r.to ?? r.depth })), holes, stations, `rows from ${fileName}`, null, { feetOnly: true });
        if (msg) setNotices((p) => [...p, msg]);
      }).catch(() => {});
    };
    // #3205 / #3307 — the per-mineral (or per-component) numeric layers of a plan in "layers" mode
    const makeMineralLayers = () => {
      // TASKS.csv #3205 (Matt's decision 2026-11-13) — one numeric interval custom layer per mineral column, in % (visual), named after the
      // column; an interval with no value of a mineral is not in its layer (not a 'blank code'); its style column rides along as text
      const { layers: mLayers, made, outside } = perMineralLib.perMineralLayers(allRows, mapping, minPlan, fileName, (cols) => tr("total of {cols}", { cols: cols.join(" + ") }));
      const showCustom = sampleLithOnly.shows("custom"); // #4039
      mLayers.forEach((l, k) => {
        putCustomLayer({ id: newCustomLayerId(), name: l.name, rows: l.rows, unit: perMineralLib.UNIT, notes: l.notes }, l.rows, l.name, k === 0 && showCustom); // #4039
      });
      if (!made.length) setNotices((p) => [...p, describeError({ what: tr("{fileName}: nothing was added: no interval has a per-cent value in the ticked columns.", { fileName }), next: tr("Tick the columns that hold per cent, then import it again.") })]);
      else setNotices((p) => [...p, tr("{fileName}: {n} layer(s) of visual per cent (one per mineral column) imported: {list}. The first is shown; the others are in the Layers list.", { fileName, n: made.length, list: made.join(", ") })
        + (minPlan.blank.length ? " " + blankText(minPlan.blank) : "")
        + (outside ? " " + tr("{n} value(s) below 0 or over 100 % were left out.", { n: outside.toLocaleString() }) : "")]);
    };
    const missing = schema.fields.filter((f) => f.required && !mapping[f.key] && !(zOptional(target) && f.key === "z" /* #3955 — placed on the terrain, or flagged */) && !(logChans && f.key === "value") && !(recCalc && f.key === "value") && !(minPlan && f.key === "value"));
    if (missing.length) { setNotices((p) => [...p, asFailure(notice("{fileName}: map required field(s) — {v}", { fileName, v: missing.map((f) => f.label).join(", ") }))]); return false; }
    // TASKS.csv #3052 — a composition imported as per-component layers keeps the code column it was mapped with (the strand code) as its own layer
    const compLayersMade = minPlan?.mode === "layers" && !!minPlan.composition && !!mapping.value && target !== "custom" && minPlan.cols.length > 0;
    if (compLayersMade) makeMineralLayers();
    // TASKS.csv #1963 — a table pulled from a database: its record (profile, schema, table, these choices) for "Reload from database"
    if (dbSource?.profile && setDbImports) {
      const rec = dbImportRecord({ ...(data.recordAs || data) /* #3307 — the dialog's choices, not the rows made from them */, ...(dbSlot ? { dbSlot } : {}) }, dbSource, target);
      const layersNow = importStateRef.current.customLayers; // #5409
      if (rec) setDbImports((prev) => upsertDbImport(!reload && target === "custom" ? liveDbRecords(prev, rec, layersNow) : prev, rec));
    }
    const flipDip = (raw) => (dipConvention === "neg_down" ? -raw : raw);
    // TASKS.csv #548 — alpha/beta picks were oriented from the survey present at THEIR import; a new survey or
    // collar for those holes re-derives them (logged dip / dip direction and calculator results are left alone).
    // TASKS.csv #4725 — the hole's direction on the project's desurvey method (its own trajectory), as everywhere else
    const attitudeOnMethod = () => { const m = (importStateRef.current.project || project)?.desurveyMethod; return (c, s, d) => surveyAzimuthDipAt(c, s, d, m); };
    const reorientAfter = (holeIds, newSurvey, newCollars, srcName) => {
      const st = importStateRef.current.layers?.structure;
      if (!st?.length) return;
      const survey = newSurvey || importStateRef.current.survey || [];
      const byHole = new Map();
      survey.forEach((sv) => { if (!byHole.has(sv.hole_id)) byHole.set(sv.hole_id, []); byHole.get(sv.hole_id).push(sv); });
      const cm = new Map((importStateRef.current.collars || []).map((c) => [c.hole_id, c]));
      (newCollars || []).forEach((c) => cm.set(c.hole_id, { ...(cm.get(c.hole_id) || {}), ...c }));
      const att = attitudeOnMethod(); // #4725
      const res = reorientAlphaBetaPicks(st, (h) => cm.get(h) || null, byHole, holeIds, att);
      if (!res.derived) return;
      if (res.changed || res.held) setLayers( /* held: #6012 */(p) => ({ ...p, structure: reorientAlphaBetaPicks(p.structure, (h) => cm.get(h) || null, byHole, holeIds, att).rows }));
      const moved = res.changed - res.newlyOriented, src = newSurvey ? "survey" : "collars";
      const said = [res.newlyOriented ? `oriented ${res.newlyOriented} alpha/beta structure pick(s) that had no hole direction until this ${src}` : "", moved ? `re-oriented ${moved} alpha/beta pick(s) from the new ${src} (largest change ${res.maxChangeDeg.toFixed(1)}°)` : ""].filter(Boolean).join("; ");
      if (said || res.failed.length) { const line = `${srcName}: ${said || tr("no alpha/beta pick changed")}${res.failed.length ? tr("; {failed} could not be oriented and have no dip: {v}{v2}", { failed: res.failed.length, v: res.failed.slice(0, 4).join("; "), v2: res.failed.length > 4 ? "; …" : "" }) : ""}.`; setNotices((p) => [...p, res.failed.length ? errorNotice(line) : line]); } // #5351
    };

    if (target === "collars") {
      const ranked = pickRankedCollarRows(allRows, mapping.hole_id, allRows.length ? Object.keys(allRows[0]) : []); // #600
      // TASKS.csv #1504 (review #1497, Lawyers) — the collar file's other columns (year, drill type, prospect, status, dates, comments)
      // were dropped without a word: kept as attrs (the surface-sample rule, #841: a column with up to 100 distinct values, or free text)
      const collarHdrs = Object.keys(allRows[0] || {}).filter((h) => !isDipMark(h)) /* #5739 */, attrMapping = { ...mapping, _epsg: perRowEpsgCol || null, ...Object.fromEntries((customFields || []).map((f, k) => [`_c${k}`, f.column])) };
      const attrCols = surfaceAttrColumns(collarHdrs, ranked.rows, attrMapping);
      // TASKS.csv #2492 — a second set of coordinate columns (GBMG_East / GBMG_North / GBMG_RL beside the MGA ones used) is kept with each
      // hole whatever its number of distinct values; the columns still left out are named in the notice (#2190: STARTDATE, ENDDATE)
      for (const c of collarAlwaysKept(collarHdrs, attrMapping)) if (!attrCols.includes(c)) attrCols.push(c); // and date columns: #2190
      // TASKS.csv #3875 (#3724 e) - our own exported collars.csv: attitude_from names the azimuth / dip that were the first survey station's. They are not stored as the collar's own, and the column is no collar field
      const attCol = collarHdrs.find((h) => String(h).trim().toLowerCase() === "attitude_from"), isSurveyAtt = (r) => (attCol ? surveyAttitudeOf(r[attCol]) : null);
      const attOnly = !!attCol && ranked.rows.every((r) => !String(r[attCol] ?? "").trim() || isSurveyAtt(r));
      if (attOnly) { const i = attrCols.indexOf(attCol); if (i >= 0) attrCols.splice(i, 1); }
      let fromSurveyAtt = 0;
      const notKept = collarHdrs.filter((h) => h && !attrCols.includes(h) && !Object.values(attrMapping).includes(h) && ranked.rows.some((r) => String(r[h] ?? "").trim() !== ""));
      // TASKS.csv #2161 — the drilling method normalized ("hole type": RC, Diamond (DD), RC + diamond tail, Aircore (AC), RAB...) beside the file's own column
      const htCol = holeTypeColumn(allRows.length ? Object.keys(allRows[0]) : []);
      const withHoleType = (a, r) => { const ht = htCol ? normalizeHoleType(r[htCol]) : null; return ht ? { attrs: { ...(a.attrs || {}), "hole type": ht } } : a; };
      // TASKS.csv #3075 (#2900 (8)) — a column of dates (ENDDATE '14-Nov-18') stored as ISO dates, with its year as a field of its own to filter and colour
      // by; numeric dates whose day and month cannot be told apart are kept as written, and said
      const dateReaders = new Map(), ambiguousDates = [];
      for (const c of attrCols) { const rd = dateColumnReader(ranked.rows.map((r) => r[c]), c); /* c: #4161 */ if (rd?.ambiguous) ambiguousDates.push(c); else if (rd) dateReaders.set(String(c).replace(/\s+/g, " ").trim(), rd); }
      const withDates = (a) => (dateReaders.size && a.attrs ? { attrs: withDateFields(a.attrs, dateReaders) } : a);
      let rows = ranked.rows.map((r) => applyCollarCustomFields({ // #5218: picked fields in attrs
        // TASKS.csv #337 — num(): a blank cell is missing (NaN), not 0 (a blank RL used to put the collar at sea level).
        hole_id: String(r[mapping.hole_id] ?? "").trim(), x: num(r[mapping.x]), y: num(r[mapping.y]), z: num(r[mapping.z]),
        azimuth: mapping.azimuth && !isSurveyAtt(r)?.azimuth ? num(r[mapping.azimuth]) : undefined, // #3875: not the survey's, when the table says it was
        dip: mapping.dip && !isSurveyAtt(r)?.dip ? flipDip(num(r[mapping.dip])) : undefined,
        length: mapping.length ? num(r[mapping.length]) : undefined,
        // Per-row source EPSG (TASKS.csv #205), carried alongside the row only long enough to drive
        // the reprojection pass below — stripped before the collar is stored.
        _rowEpsg: perRowEpsgCol ? epsgOfCell(r[perRowEpsgCol], crsName, (t) => crsCodeByName(t, listSupportedCrs())) : "", // #4148: the code in a sentence too
        ...withHoleType(withDates(surfaceAttrs(r, attrCols)), r), // #1504; hole type: #2161; dates: #3075
      }, r, customFields));
      if (attOnly) fromSurveyAtt = ranked.rows.filter((r) => isSurveyAtt(r)).length;
      rows = yearsAsNumbers(rows); // TASKS.csv #3545 (#3538) — a year field of whole years stored as numbers: 'Colour holes by' draws it as a ramp
      // TASKS.csv #337 — a collar without all three coordinates can't be placed; skip it and say which,
      // instead of the old behaviour of keeping it at z = 0.
      // TASKS.csv #2169 — a blank ELEVATION no longer skips the collar: it gets an assumed one after reprojection (fillMissingCollarZ below)
      const noCoords = rows.filter((r) => r.hole_id && !(Number.isFinite(r.x) && Number.isFinite(r.y))).map((r) => r.hole_id);
      rows = rows.filter((r) => !collarOut(r)); // lib/importRows.js (#6033): the rule the window counts by, here and in the other tables below
      const repeats = ranked.rankColumn ? { dropped: 0, holes: [] } : firstPerHole(rows); // TASKS.csv #2172 — a repeated hole id: the first row kept, counted
      if (repeats.dropped) rows = repeats.rows;
      if (fromSurveyAtt) setNotices((p) => [...p, tr("{fileName}: {n} hole(s) had an azimuth or dip taken from their survey (attitude_from): the survey gives them, not the collar.", { fileName, n: fromSurveyAtt })]); // #3875
      if (dateReaders.size) setNotices((p) => [...p, tr("{fileName}: {cols} read as dates (stored as year-month-day); each also has a year field, to filter and colour the holes by.", { fileName, cols: [...dateReaders.keys()].join(", ") })]); // #3075
      if (ambiguousDates.length) setNotices((p) => [...p, tr("{fileName}: {cols} kept as written: every date there could be day/month or month/day.", { fileName, cols: ambiguousDates.join(", ") })]); // #3075
      if (noCoords.length) setNotices((p) => [...p, asFailure(notice("{fileName}: {noCoords} collar(s) skipped — missing or non-numeric X or Y ({v}{v2}). Fix them in the file and re-import.", { fileName, noCoords: noCoords.length, v: noCoords.slice(0, 8).join(", "), v2: noCoords.length > 8 ? ", …" : "" }))]);
      // TASKS.csv #120 — on-the-fly reprojection for general vector layers. Collars are the primary
      // absolute-world-coordinate import in this app (every other layer is hole-relative and inherits
      // its position by desurveying against a collar+survey trace), so reprojecting here is what
      // actually lets a geologist combine a collar list pulled in a different UTM zone with the rest
      // of the project — same "reproject at import" approach parseDEMFiles already uses for rasters.
      //
      // TASKS.csv #205 — a per-row source-CRS column (e.g. a merged regional DB export spanning two
      // UTM zones, like 3157/3156) can't be handled by one global "Source CRS" reprojection pass over
      // the whole batch: each row needs to be reprojected FROM ITS OWN declared EPSG. Rows are grouped
      // by their own per-row EPSG value and each group is reprojected separately; a row with a missing
      // or unrecognized per-row value falls back to the single global `sourceEpsg` override exactly
      // like the pre-#205 behavior (and if that's also unset/unrecognized, its x/y is left as-is).
      let reprojectNote = "";
      // #607 — the file's one declared CRS (Source CRS, or a per-row EPSG column with a single value) may become
      // the project CRS when nothing is loaded yet
      // TASKS.csv #2811 — Source CRS 'Local mine grid (no CRS)': not a CRS to adopt or reproject from; the rows go through the mine grid below
      const mineSrc = isMineSource(sourceEpsg), srcEpsg = mineSrc ? "" : sourceEpsg;
      // TASKS.csv #4096 — several codes in the column: the one most rows use (the others are converted into it below), not none
      const declaredEpsg = declaredCollarEpsg(rows.map((r) => r._rowEpsg), srcEpsg);
      if (declaredEpsg && (await adoptCrsIfEmpty(declaredEpsg, fileName, null, rows)) === undefined) return null; // #5436 taken down
      const liveProject = importStateRef.current.project || project; // stale-closure fix, see liveCollars below
      // TASKS.csv #2288 — a local-grid project (#2180): rows that declare a CRS go INTO the grid through its tie; with no tie they stay as
      // they are (never 'reprojected' into the placeholder EPSG), and the notice says which
      const gridTie = liveProject?.crsSet === false && liveProject?.localGrid ? tieOf(liveProject) : null;
      // #2811 — rows read on the mine grid (no per-row EPSG of their own): through its tie into the project CRS, a grid azimuth turned by the
      // grid's rotation; a project with no CRS keeps the numbers (they are its own grid); no mine grid set up: kept, and said
      let mineNote = "";
      if (mineSrc) mineNote = collarsOnMineGrid(rows, liveProject, { gridAzimuths: !azimuthRef || azimuthRef === "grid" }).note; // lib/mineGrid.js
      if (liveProject?.crsSet === false && liveProject?.localGrid && (perRowEpsgCol || srcEpsg)) {
        let moved = 0, kept = 0, failed = 0;
        rows.forEach((r) => {
          if (mineSrc && !r._rowEpsg) return; // #2811 — read on the mine grid above
          const fromEpsg = Number(r._rowEpsg || srcEpsg) || null;
          if (!fromEpsg) { kept++; return; }
          if (!gridTie) { kept++; return; }
          const x0 = r.x, y0 = r.y, p = fileToLocal(gridTie, x0, y0, fromEpsg);
          if (!p) { failed++; return; }
          r.x = p.x; r.y = p.y; moved++;
          if (Number.isFinite(r.azimuth) && (!azimuthRef || azimuthRef === "grid")) r.azimuth = fileBearingToLocal(gridTie, x0, y0, fromEpsg, r.azimuth); // #4691: and the convergence to the tie's CRS
        });
        reprojectNote = gridTie
          ? throughTieNote(moved, gridTie.epsg, failed)
          : untiedNote(kept);
      } else if (liveProject?.epsg && (perRowEpsgCol || (srcEpsg && Number(srcEpsg) !== Number(liveProject.epsg)))) {
        // TASKS.csv #4096 — never INTO the placeholder of a project whose CRS is not set (#2287): such rows keep their numbers (said below)
        const toEpsg = projectTargetEpsg(liveProject);
        const groups = new Map(); // fromEpsg key ("" = fall back to global sourceEpsg) -> rows in that group
        rows.forEach((r) => {
          if (mineSrc && !r._rowEpsg) return; // #2811 — read on the mine grid above
          const key = r._rowEpsg || "";
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(r);
        });
        let reprojectedCount = 0, unreprojectedCount = 0, alreadyCount = 0, turned = 0, maxTurn = 0; // alreadyCount: #3535
        const okEpsgs = [], badEpsgs = [];
        // TASKS.csv #490 — a grid azimuth is relative to the SOURCE grid's north; turn it with the convergence
        // difference (true / magnetic azimuths are converted from the project-CRS location further down).
        const gridAz = !azimuthRef || azimuthRef === "grid";
        for (const [rowEpsgKey, groupRows] of groups) {
          const fromEpsg = rowEpsgKey || srcEpsg;
          if (fromEpsg && Number(fromEpsg) === Number(toEpsg)) { alreadyCount += groupRows.length; continue; } // #3535 — declared, and the project's own
          if (!fromEpsg) { unreprojectedCount += groupRows.length; continue; }
          if (!toEpsg) { unreprojectedCount += groupRows.length; if (!badEpsgs.includes(fromEpsg)) badEpsgs.push(fromEpsg); continue; } // #4096 — only an unknown code is left unadopted
          let groupFailed = 0;
          const T = gridAz ? pointTransform(fromEpsg, toEpsg) : null;
          groupRows.forEach((r) => {
            const p = reprojectXY(r.x, r.y, fromEpsg, toEpsg);
            if (!p) { groupFailed++; return; }
            if (T && Number.isFinite(r.azimuth)) {
              const a = turnGridBearing(T, r.x, r.y, r.azimuth);
              maxTurn = Math.max(maxTurn, Math.abs(bearingTurn(r.azimuth, a))); turned++;
              r.azimuth = a;
            }
            r.x = p.x; r.y = p.y;
          });
          if (groupFailed && !badEpsgs.includes(fromEpsg)) badEpsgs.push(fromEpsg);
          unreprojectedCount += groupFailed;
          const succeeded = groupRows.length - groupFailed;
          if (succeeded) { reprojectedCount += succeeded; if (!okEpsgs.includes(fromEpsg)) okEpsgs.push(fromEpsg); }
        }
        const parts = [];
        if (reprojectedCount) parts.push(tr("reprojected {reprojectedCount} row(s) from EPSG:{okEpsgs} to the project's EPSG:{toEpsg}", { reprojectedCount, okEpsgs: okEpsgs.join("/"), toEpsg }));
        if (alreadyCount) parts.push(tr("{n} row(s) have coordinates already in the project CRS (EPSG:{epsg}), so they were not changed", { n: alreadyCount, epsg: toEpsg })); // #3535
        if (unreprojectedCount) parts.push(tr("left {unreprojectedCount} row(s) unchanged{v}", { unreprojectedCount, v: badEpsgs.length ? tr(" (unrecognized EPSG:{badEpsgs})", { badEpsgs: badEpsgs.join("/") }) : tr(" (no source CRS given)") }));
        if (turned) parts.push(tr("turned {turned} grid azimuth(s) to the project grid (up to {maxTurn}°)", { turned, maxTurn: maxTurn.toFixed(2) }));
        reprojectNote = parts.length ? tr(" On import: {parts}.", { parts: parts.join("; ") }) : "";
        const nc = okEpsgs.map((e) => nadCsrsNote(e, toEpsg)).find(Boolean); // TASKS.csv #4159
        if (nc) reprojectNote += ` ${nc}`;
      }
      rows = rows.map(({ _rowEpsg, ...rest }) => rest);
      // TASKS.csv #2169 — collars with no elevation: the terrain at the collar, else the median collar elevation, else 0 m, flagged
      const terrainNow = importStateRef.current.terrain;
      const zFill = fillMissingCollarZ(rows, { existing: importStateRef.current.collars || [], groundAt: terrainNow && data.zFromTerrain !== false ? (x, y) => terrainGroundAt(terrainNow, x, y) : null, fixedZ: data.zFixedOn && data.zFixed != null && data.zFixed !== "" && Number.isFinite(+data.zFixed) ? +data.zFixed : null /* #4085: the dialog's fixed elevation, with no terrain */ }); // zFromTerrain: the dialog's "Elevation" choice, #3955
      rows = zFill.rows;

      // TASKS.csv #283 — this used to be a bare last-write-wins merge
      // (`new Map([...collars, ...rows].map(c => [c.hole_id, c]))`): re-dropping a collar file
      // silently replaced every matching hole's coordinates with no diff and no chance to say no,
      // which is quietly destructive when the file was grabbed from the wrong folder. Now the diff is
      // computed FIRST (diffCollarImport, layers.js — pure and unit-verified) and the user is only
      // interrupted when it would actually change something: a re-import of the identical file, or one
      // that only adds new holes, still commits straight through with no extra click.
      // BUG FIX (found verifying #407, 2026-09-23): commitImportData is reached from the multi-file queue
      // (processImportQueue, a useCallback created once), whose closure holds the FIRST render's `collars`
      // (usually []), so a multi-file drop merged against an empty list and REPLACED every existing collar
      // (the 37-hole sample became 2 holes after dropping a 2-hole collar file). Read the latest collars.
      const azc = applyAzimuthRef(rows, (r) => r); // #396 — collar's own (project-CRS) location
      rows = azc.rows;
      const liveCollars = importStateRef.current.collars || [];
      const diff = diffCollarImport(liveCollars, rows);
      let overwriteExisting = true;
      if (reload) { reload.changedHoles = diff.changed.length; reload.newHoles = diff.newHoles.length; } // #1963 — a reload takes the database's values and reports them
      if (diff.changed.length && !reload) {
        const preview = diff.changed.slice(0, 6).map((c) => {
          const moved = c.shift > 1e-6 ? ` — moves ${c.shift < 10 ? c.shift.toFixed(2) : c.shift.toFixed(0)} world units` : "";
          return `  • ${c.hole_id}: ${c.fields.join(", ")} differ${moved}`;
        }).join("\n");
        overwriteExisting = await askConfirm(
          tr("{fileName} contains {changed} hole(s) that already exist in this project with DIFFERENT values:\n\n{preview}", { fileName, changed: diff.changed.length, preview }) +
          `${diff.changed.length > 6 ? tr("\n  …and {v} more", { v: diff.changed.length - 6 }) : ""}\n\n` +
          tr("OK — overwrite those {changed} collar(s) with this file's values (the old ones are lost).\n", { changed: diff.changed.length }) +
          tr("Cancel — keep the existing collars and import only the {newHoles} new hole(s).", { newHoles: diff.newHoles.length }) +
          (hasFeet(unitPlanOf(data)) ? "\n\n" + convertedNote(feetNames(unitPlanOf(data))) : "") // #5400 — the old ones may be the same, read as metres
        );
        if (overwriteExisting === null) return null; // #5435 taken down
      }
      // #600 — merged field by field (mergeCollar): a value the file lacks never wipes the existing one, and
      // a value the existing collar lacks is filled in even when the overwrite was declined.
      const prevById = new Map(liveCollars.map((c) => [c.hole_id, c]));
      const applied = rows.map((r) => (prevById.has(r.hole_id) ? settleAssumedZ(mergeCollar(prevById.get(r.hole_id), r, overwriteExisting), r) : r)); // settleAssumedZ: #2169
      // TASKS.csv #3004 / #2896 — the shared elevation rule: collars whose file elevation is probably a missing value (0 m among collars on
      // raised ground, or a stray far from all the others) are marked zSuspect, kept where the file puts them, and named in the notice
      setCollars((prev) => markSuspectElevations(Array.from(new Map([...prev, ...applied].map((c) => [c.hole_id, c])).values())).collars);
      const zTrust = markSuspectElevations(Array.from(new Map([...liveCollars, ...applied].map((c) => [c.hole_id, c])).values()));
      const appliedIds = new Set(applied.map((r) => r.hole_id)), suspectHere = zTrust.ids.filter((id) => appliedIds.has(id));
      reorientAfter(new Set(applied.map((r) => r.hole_id)), null, applied, fileName); // #548 — a collar's az / dip orients a hole without a survey
      setVisibleHoles((prev) => ({ ...prev, ...Object.fromEntries(applied.map((r) => [r.hole_id, true])) }));
      // The specific accounting the finding asked for ("12 of 40 collars already existed; 3 had
      // different coordinates and were updated") rather than a bare "Loaded N collars".
      const parts = [];
      if (diff.newHoles.length) parts.push(tr("{newHoles} new", { newHoles: diff.newHoles.length }));
      if (diff.changed.length) parts.push(overwriteExisting ? tr("{changed} existing hole(s) updated with different values", { changed: diff.changed.length }) : tr("{changed} existing hole(s) left untouched (you chose not to overwrite)", { changed: diff.changed.length }));
      if (diff.filled.length) parts.push(tr("{filled} existing hole(s) completed with values they did not have ({v})", { filled: diff.filled.length, v: ((fs) => fs.slice(0, 8).join(", ") + (fs.length > 8 ? "…" : ""))([...new Set(diff.filled.flatMap((f) => f.fields))]) })); // #600; at most 8 names: #1655 (29 kept columns were all listed)
      if (diff.unchanged.length) parts.push(tr("{unchanged} already present and identical", { unchanged: diff.unchanged.length }));
      if (repeats.dropped) parts.push(tr("{n} row(s) shared a hole id with an earlier row of the file; the first was kept ({ids})", { n: repeats.dropped, ids: repeats.holes.slice(0, 6).join(", ") + (repeats.holes.length > 6 ? ", …" : "") })); // #2172
      if (ranked.dropped) parts.push(tr("{holes} hole(s) had several location records ({dropped} extra rows) — kept the lowest \"{rankColumn}\" for each: {holes2}{v}", { holes: ranked.holes.length, dropped: ranked.dropped, rankColumn: ranked.rankColumn, holes2: ranked.holes.slice(0, 5).join(", "), v: ranked.holes.length > 5 ? ", …" : "" }));
      if (attrCols.length) parts.push(tr("{n} more column(s) kept with each hole (Identify shows them): {cols}", { n: attrCols.length, cols: attrCols.slice(0, 8).join(", ") + (attrCols.length > 8 ? "…" : "") })); // #1504
      // TASKS.csv #3733 — attribute values that are one value spelled two ways ('D zone' / 'D Zone', 'South' / 'South Zone'): two classes in the hole filter and Grade statistics
      { const tw = attrTwinGroups(ranked.rows, attrCols).slice(0, 4); if (tw.length) parts.push(tr("Spell these the same in the file to merge them: {n} value(s) look like one value spelled two ways and stay separate classes: {list}", { n: tw.length, list: tw.map((g) => `${g.col}: ${g.values.map((v) => `'${v.value}' (${v.n})`).join(" / ")}`).join("; ") })); }
      if (notKept.length) parts.push(tr("{n} column(s) not imported, each with more than 100 different values (add one under Extra fields to keep it): {cols}", { n: notKept.length, cols: notKept.slice(0, 8).join(", ") + (notKept.length > 8 ? "…" : "") })); // #2492 / #2190
      // #2014 (review #2013, Woodjam) — 534 of 544 district collars had no azimuth / dip column and no survey: they were counted
      // ("Holes: 544") and never drawn, and this notice did not say so. They are now drawn as assumed vertical holes; say it here.
      const surveyedHoles = new Set((importStateRef.current.survey || []).map((sv) => sv.hole_id));
      const assumedVertical = applied.filter((c) => !surveyedHoles.has(c.hole_id) && holeAttitudeAssumed(c, []));
      // TASKS.csv #3535 — the survey of the same drop (a sample's four files, collars first) is not in yet: the 'no survey' lines would describe a half-loaded project and stay in the
      // list after the survey arrives. While files of this drop are still queued, the check waits for the end of the queue (deferredAssumed -> reportDeferredAssumed)
      const moreToCome = !!batchRowsRef.current && importQueueRef.current.length > 0;
      if (moreToCome) assumedVertical.forEach((c) => deferredAssumed.add(c.hole_id));
      if (assumedVertical.length && !moreToCome) parts.push(assumedText(assumedVertical.length));
      if (!surveyedHoles.size && assumedVertical.length < applied.length && !moreToCome) parts.push(tr("no survey loaded, so each hole is drawn straight from its collar azimuth, dip and length")); // #1504
      { // TASKS.csv #2169 — said in the notice, with how each was placed
        const zc = zFill.counts, how = [];
        if (zc.terrain) how.push(tr("{n} on the terrain", { n: zc.terrain }));
        if (zc.fixed) how.push(tr("{n} at {z} m (given)", { n: zc.fixed, z: +data.zFixed })); // #4085
        if (zc.median) how.push(tr("{n} at the median collar elevation ({z} m)", { n: zc.median, z: Math.round(zFill.medianZ) }));
        if (zc.zero) how.push(tr("{n} at 0 m (nothing else known)", { n: zc.zero }));
        if (how.length) parts.push(tr("{n} collar(s) had no elevation and were placed at an ASSUMED one ({how}), flagged in Data QC", { n: zc.terrain + zc.fixed + zc.median + zc.zero, how: how.join(", ") }));
        if (zc.kept) parts.push(tr("{n} hole(s) with no elevation in the file kept the one they already had", { n: zc.kept }));
      }
      { const up = upwardHoles(rows), list = up.slice(0, 5).join(", "); if (up.length) parts.push(up.length > 5 // #2886
        ? tr("{n} hole(s) point upward (a dip above horizontal: right for underground up-holes; for surface drilling, re-import with the other dip sign convention): {list} and {more} more", { n: up.length, list, more: up.length - 5 })
        : tr("{n} hole(s) point upward (a dip above horizontal: right for underground up-holes; for surface drilling, re-import with the other dip sign convention): {list}", { n: up.length, list })); }
      if (suspectHere.length) { // #2896 — said here and in Data QC
        const byId = new Map(applied.map((r) => [r.hole_id, r])), list = suspectHere.slice(0, 5).map((id) => `${id} (${Math.round(byId.get(id)?.z)} m)`).join(", ");
        parts.push(zTrust.range
          ? tr("Check {n} collar elevation(s) that look like a missing value, far from the others ({lo}–{hi} m): {list}. Placed as given, marked suspect in Data QC", { n: suspectHere.length, lo: Math.round(zTrust.range[0]), hi: Math.round(zTrust.range[1]), list: list + (suspectHere.length > 5 ? " …" : "") })
          : tr("{n} collar elevation(s) look like a missing value: {list}. They are placed as the file says, marked as suspect, and flagged in Data QC", { n: suspectHere.length, list }));
      }
      if (diff.duplicatesInFile.length) parts.push(tr("{duplicatesInFile} duplicate hole_id row(s) WITHIN the file itself (the last row of each hole won: {v})", { duplicatesInFile: diff.duplicatesInFile.length, v: [...new Set(diff.duplicatesInFile)].slice(0, 5).join(", ") }));
      if (mineNote) reprojectNote += mineNote; // #2811
      setNotices((p) => [...p, notice("Loaded {size} collars from {fileName}{v}.{reprojectNote}{note}", { size: new Set(rows.map((r) => r.hole_id)).size, fileName, v: parts.length ? ` — ${parts.join("; ")}` : "", reprojectNote, note: azc.note })]);
    } else if (target === "survey") {
      const svDropped = []; // #1070
      let all = allRows.map((r) => applyCustomFields({ hole_id: String(r[mapping.hole_id] ?? "").trim(), depth: num(r[mapping.depth]), azimuth: num(r[mapping.azimuth]), dip: flipDip(num(r[mapping.dip])), _src: fileName }, r, customFields)).filter((r, k) => {
        const why = depthOut(r); if (!why) return true;
        svDropped.push({ reason: why, example: allRows[k][mapping.depth] }); return false;
      });
      // TASKS.csv #3202 — ids with no collar (test pits, hand pits): left out unless the dialog's tick was cleared, and said either way; the counts
      // below (survey method, holes without a survey) are then over the holes that exist. With no collar loaded at all nothing is left out.
      const noCollar = surveyIdsWithoutCollar(all, importStateRef.current.collars);
      let noCollarNote = "";
      if (noCollar) {
        if (data.dropUncollared !== false) { const gone = new Set(noCollar.ids); all = all.filter((r) => !gone.has(r.hole_id)); noCollarNote = tr(" {n} hole id(s) in the file have no collar ({ids}): their {stations} station(s) were left out.", { n: noCollar.ids.length, ids: idList(noCollar.ids), stations: noCollar.stations }); }
        else noCollarNote = tr(" {n} hole id(s) in the file have no collar ({ids}): their {stations} station(s) were kept, and cannot be placed until a collar is loaded.", { n: noCollar.ids.length, ids: idList(noCollar.ids), stations: noCollar.stations });
      }
      // TASKS.csv #337/#339 — a station with a blank or non-numeric azimuth/dip used to be kept and turned
      // every coordinate below it into NaN (or, blank = 0, into a horizontal hole). Skip and report it.
      const bad = all.filter((r) => !stationRead(r));
      const azs = applyAzimuthRef(all.filter(stationRead), liveCollarAt); // #396
      // TASKS.csv #2494 — the method column's case variants folded (Gyro / GYRO), and each hole's survey measured or assumed
      const methodKey = surveyMethodKey(azs.rows), methodFold = methodKey ? foldCaseVariants(surveyMethodByHole(azs.rows, methodKey)?.values || new Map()) : new Map();
      const rows = methodFold.size ? azs.rows.map((r) => (methodFold.has(String(r[methodKey] ?? "").trim()) ? { ...r, [methodKey]: methodFold.get(String(r[methodKey]).trim()) } : r)) : azs.rows;
      const methodSum = methodKey ? surveyMethodByHole(rows, methodKey) : null;
      // TASKS.csv #336 — a hole's survey in this file REPLACES its earlier survey (with _src stamped so
      // the layer inspector can tell imports apart); undo restores the old one.
      const keep = batchRowsRef.current;
      const replaced = replaceRowsByHole(importStateRef.current.survey, rows, keep); // for the notice only (#582: replaced / appended)
      sayBelow(data, fileName, importStateRef.current.survey, replaced); // #5400
      // TASKS.csv #2187 — upward stations (internal dips are positive down) and the holes still without a survey, said in the notice
      let svExtraNote = "";
      {
        const up = rows.filter((r) => r.dip < 0), upHoles = new Set(up.map((r) => r.hole_id));
        if (up.length && !STATED_DIPS.has(data.file) /* #5457: a sample that states its signs is not asked */) svExtraNote += dipConvention === "pos_down" // #2886 — the sign that points up depends on the convention chosen
          ? tr(" {n} station(s) in {h} hole(s) point upward (a negative dip, read with positive = down): upholes, or a sign error in the file?", { n: up.length, h: upHoles.size })
          : tr(" {n} station(s) in {h} hole(s) point upward (a positive dip, read with negative = down): upholes, or a sign error in the file?", { n: up.length, h: upHoles.size });
        // TASKS.csv #3756 (1) — a stretch with no survey station (DH-23-299: 0 m, then 339 m) is said here too, not only when Data QC is opened
        const sg = surveyGapsOfRows(rows, new Map((importStateRef.current.collars || []).map((c) => [c.hole_id, Number(c.length)]))); // the lengths: #4153
        if (sg) svExtraNote += tr(" {n} hole(s) have a stretch with no survey station (the widest: {id}, {a}–{b} m): the path there is interpolated, not measured. Data QC lists them.", { n: sg.holes, id: sg.widest.hole_id, a: Math.round(sg.widest.from), b: Math.round(sg.widest.to) });
        const surveyed = new Set(replaced.rows.map((r) => r.hole_id)), cols = importStateRef.current.collars || [];
        const none = cols.filter((c) => !surveyed.has(c.hole_id)).map((c) => c.hole_id);
        if (cols.length && none.length) svExtraNote += tr(" {n} hole(s) still have no survey ({ids}).", { n: none.length, ids: none.slice(0, 5).join(", ") + (none.length > 5 ? " …" : "") });
      }
      setSurvey((prev) => replaceRowsByHole(prev, keepBatch(rows), keep, { identical: false }).rows); // #2799 — rows only
      // #2494 — the hole's survey method on its collar (an attr: the hole list's 'By a collar field' and 'Colour holes by' offer it)
      if (methodSum) setCollars((prev) => prev.map((c) => (methodSum.byHole.has(c.hole_id) ? { ...c, attrs: { ...(c.attrs || {}), "survey method": methodSum.byHole.get(c.hole_id) } } : c)));
      reorientAfter(new Set(rows.map((r) => r.hole_id)), replaceRowsByHole(importStateRef.current.survey, rows, keep, { identical: false }).rows, null, fileName); // #548
      // TASKS.csv #1268 — the same row check the interval layers get; a station has one depth
      import("../../lib/dataQC.js").then(({ importCheckSummary }) => {
        const msg = importCheckSummary(rows.map((r) => ({ hole_id: r.hole_id, from: r.depth, to: r.depth })), importStateRef.current.collars, null, `survey stations from ${fileName}`);
        if (msg) setNotices((p) => [...p, msg]);
      }).catch(() => {});
      // TASKS.csv #2491 — "converted to grid" only when they were: a refusal (no CRS, an untied local grid) says they were left as in the file
      const azNorth = (ref, res) => (ref === "true" || ref === "magnetic" ? (res.crsUnset ? tr(ref === "true" ? "true north, left as in the file" : "magnetic north, left as in the file") : tr(ref === "true" ? "true north, converted to grid" : "magnetic north, converted to grid")) : tr("grid north"));
      // TASKS.csv #6041 — old stations that went are in the short message over the view too, not only under Details
      const gone = replaced.replacedHoles.length ? replaceNote({ ...replaced, appendedHoles: [], identicalHoles: [] }, tr("survey")) : "";
      const first = tr("Loaded {rows} survey stations from {fileName}.", { rows: rows.length, fileName });
      setNotices((p) => [...p, loadedNotice(first, gone, first + leftOutText(data, allRows, [data.azimuthRefFrom, ...(data.azimuthRefAlso || []).map((a) => a.col)]) /* #2341 */
        + replaceNote(replaced, tr("survey"))
        + (bad.length ? tr(" Skipped {bad} station(s) with a missing or non-numeric azimuth/dip ({v}).", { bad: bad.length, v: [...new Set(bad.map((r) => `${r.hole_id}@${r.depth}`))].slice(0, 5).join(", ") }) : "")
        + skippedRowsText(svDropped, allRows.length) + noCollarNote /* #3202 */ + azs.note
        + (data.azimuthRefFrom && mapping.azimuth === data.azimuthRefFrom ? tr(" Azimuths read from the {col} column ({north}).", { col: mapping.azimuth, north: azNorth(azimuthRef, azs) }) : "") // #2015; magnetic: #2154
        + (data.azimuthRefFrom && mapping.azimuth !== data.azimuthRefFrom && azimuthRef ? tr(" North reference from the {col} column ({north}).", { col: data.azimuthRefFrom, north: azNorth(azimuthRef, azs) }) : "") // #2154 (AZIMUTHGRIDNAME)
        + svExtraNote
        + (methodSum ? tr(" {col}: {assumed} of {n} hole(s) have only assumed survey stations, {measured} measured; each collar now says which (filter, colour, Identify).", { col: methodSum.key, assumed: methodSum.assumed.length, n: methodSum.counted, measured: methodSum.measured }) + (methodSum.unread.length ? tr(" {n} more hole(s) have only {list} stations, a tool it does not class as measured or assumed (no survey method is set on them).", { n: methodSum.unread.length, list: methodSum.unreadWords.slice(0, 3).join(", ") }) : "") + (methodFold.size ? tr(" Spellings folded: {list}.", { list: [...methodFold].map(([a, b]) => `${a} → ${b}`).join(", ") }) : "") : "") // #2494
        + (unseen && !azimuthRef && !azimuthGridEpsg ? tr(" Azimuths taken as grid north: the file does not say which north (import it alone to choose true or magnetic north).") : ""))]); // #1647
    } else if (target === "structure") {
      // TASKS.csv #719 — no sign convention for structure dips: the "negative = down" radio is shown only for collars and
      // survey, so a minus sign here is a logging error (unknown, counted below), not a 45 degree plane
      const stDropped = []; // #1070
      let structRows = allRows.map((r) => ({ ...normStructure(r, mapping, customFields, null), _src: fileName })).filter((r, k) => {
        const why = depthOut(r); if (!why) return true;
        stDropped.push({ reason: why, example: allRows[k][mapping.depth] }); return false;
      });
      // TASKS.csv #427 — oriented-core alpha/beta -> true dip / dip direction, per pick, from the hole's
      // survey at that depth (desurvey.surveyAzimuthDipAt). Only for picks with no dip/dip direction of
      // their own; raw alpha/beta stay on the pick. Converted results are already grid-referenced (they
      // come from the hole's grid azimuths), so they skip the azimuth-reference step below.
      let abDone = 0; const abFailed = [];
      if (mapping.alpha && mapping.beta) {
        const surveyByHole = new Map();
        (importStateRef.current.survey || []).forEach((sv) => { if (!surveyByHole.has(sv.hole_id)) surveyByHole.set(sv.hole_id, []); surveyByHole.get(sv.hole_id).push(sv); });
        const attAt = attitudeOnMethod(); // #4725
        structRows = structRows.map((r) => {
          if (Number.isFinite(r.dip) && Number.isFinite(r.azimuth)) return r;
          if (!Number.isFinite(r.alpha) || !Number.isFinite(r.beta)) return r; // alpha-only stays unoriented
          const collar = liveCollarAt(r);
          const att = collar ? attAt(collar, surveyByHole.get(r.hole_id) || [], r.depth) : null;
          const o = att ? orientFromAlphaBeta({ alphaDeg: r.alpha, betaDeg: r.beta, holeAzDeg: att.azimuth, holeDipDeg: att.dip, useTop: betaRefLine === "top" }) : { error: "no collar/survey for this hole" };
          if (o.error) { abFailed.push(`${r.hole_id}@${r.depth} (${o.error})`); return { ...r, abRef: betaRefLine === "top" ? "top" : "bottom" }; } // #548 — oriented later, when its survey / collar arrives
          abDone++;
          return { ...r, dip: o.dipDeg, azimuth: o.dipDirDeg, orientedFrom: `alpha/beta, ${betaRefLine === "top" ? "top" : "bottom"}-of-hole line`, abRef: betaRefLine === "top" ? "top" : "bottom", _abGrid: true }; // #548 — abRef: re-derived when the survey changes
        });
      }
      const azst0 = applyAzimuthRef(structRows.filter((r) => !r._abGrid), liveCollarAt); // #396
      const azst = { rows: [...azst0.rows, ...structRows.filter((r) => r._abGrid).map(({ _abGrid, ...r }) => r)], note: azst0.note };
      // TASKS.csv #2188 — picks with an alpha and no beta are kept unoriented: counted with the others (they were silent)
      const alphaOnly = mapping.alpha ? structRows.filter((r) => Number.isFinite(r.alpha) && !Number.isFinite(r.beta) && !(Number.isFinite(r.dip) && Number.isFinite(r.azimuth))).length : 0;
      if (alphaOnly) setNotices((p) => [...p, notice("{fileName}: {n} pick(s) have an alpha angle and no beta: kept unoriented (the stereonet counts them; the core orientation calculator can orient them from a reference).", { fileName, n: alphaOnly })]);
      if (abDone || abFailed.length) setNotices((p) => [...p, notice("{fileName}: {abDone} pick(s) oriented from alpha/beta using each hole's survey, beta measured clockwise from the {v}-of-hole line looking down-hole{v2}.{v3}", { fileName, abDone, v: betaRefLine === "top" ? tr("top") : tr("bottom"), v2: unseen ? tr(" (assumed: the file was imported without the dialog; import it through Import CSV to choose the top-of-hole line)") : "", v3: abFailed.length ? tr(" {abFailed} could not be oriented and are shown as unoriented: {v}{v2}.", { abFailed: abFailed.length, v: abFailed.slice(0, 5).join("; "), v2: abFailed.length > 5 ? "; …" : "" }) : "" })]);
      const rows = azst.rows;
      if (azst.note) setNotices((p) => [...p, `${fileName}:${azst.note}`]);
      // TASKS.csv #426 — say how many orientations were out of range (dropped to unknown, not guessed).
      const negDip = mapping.dip ? allRows.filter((r) => { const d = num(r[mapping.dip]); return Number.isFinite(d) && d < 0; }).length : 0; // #719
      const badDip = mapping.dip ? allRows.filter((r) => { const d = num(r[mapping.dip]); return Number.isFinite(d) && (d < 0 || d > 90); }).length : 0;
      if (badDip) setNotices((p) => [...p, describeError({ what: tr("{fileName}: {badDip} structure dip(s) outside 0-90° were set to unknown{v}.", { fileName, badDip, v: negDip ? tr(" ({negDip} negative: a structure's dip is 0-90° below horizontal, so a minus sign is read as an error, not as \"down\")", { negDip }) : "" }), next: tr("Correct those dips and import it again.") })]); // #1232 — data was dropped: it stays until read
      { // TASKS.csv #584 — say what the strike column did
        const ss = strikeStats(allRows, mapping);
        if (ss.derived || ss.mismatches) setNotices((p) => [...p, `${fileName}:${ss.derived ? tr(" {derived} dip direction(s) derived from strike by the right-hand rule (dip direction = strike + 90°).", { derived: ss.derived }) : ""}${ss.mismatches ? tr(" Check the strike convention of {mismatches} row(s): their strike and dip direction are not 90° apart (right-hand rule); the dip direction was used.", { mismatches: ss.mismatches }) : ""}`]);
      }
      const keep = keepDerivedPicks(batchRowsRef.current); // #1234 — a pick worked out in the app is not the earlier file's data
      const replaced = replaceRowsByHole(importStateRef.current.layers?.structure, rows, keep);
      sayBelow(data, fileName, importStateRef.current.layers?.structure, replaced); // #5400
      setLayers((p) => ({ ...p, structure: replaceRowsByHole(p.structure, keepBatch(rows), keep, { identical: false }).rows })); // #2799 // TASKS.csv #336
      if (replaced.appendedHoles.length) setNotices((p) => [...p, `${fileName}:${replaceNote({ ...replaced, replacedHoles: [] }, tr("structure picks"))}`]); // #582
      { const holes = new Set(rows.map((r) => r.hole_id)), saved = (importStateRef.current.layers?.structure || []).filter((r) => isDerivedPick(r) && holes.has(r.hole_id)).length; if (saved) setNotices((p) => [...p, tr("{saved} pick(s) from the Core orientation calculator were kept in these holes.", { saved })]); } // #1234
      { const show = sampleLithOnly.shows("structure"); setLayerVisible((p) => ({ ...p, structure: show })); } // #4039 — asked now: the updater runs after the queue has ended
      { const first = tr("Loaded {rows} structure points from {fileName}.", { rows: rows.length, fileName }), gone = replacedRows(replaced); setNotices((p) => [...p, loadedNotice(first, gone, first + gone + skippedRowsText(stDropped, allRows.length))]); } // #1070, #6048
    } else if (minPlan?.mode === "layers" && !compLayersMade) { // #3307 — the one-layer mode is made in commitImportData
      makeMineralLayers();
    } else if (logChans) {
      // TASKS.csv #2160 (Matt's decision 2026-11-09) — a downhole log: one numeric layer per ticked channel, the unit from the column
      // name; binned (mean, min, max per bin) when chosen, which the dialog proposes when the readings would not fit
      const chans = logChans;
      const src = data.logTable || allRows, readings = logReadings(src); // #3038 — every reading of a log read into typed columns
      const binM = data.logBinM !== undefined ? data.logBinM : defaultLogBin(readings, chans.length, needsBinning(readings, chans.length) ? logBinEstimate(src, mapping) : null); // #2885 — the bin that fits, as the dialog shows
      const base = String(fileName).replace(/\.(csv|txt|las|xlsx?)$/i, "");
      const made = [], noUnit = []; // noUnit: #3076
      const showCustom = sampleLithOnly.shows("custom"); // #4039
      chans.forEach((col, k) => {
        const nd = data.logKeepNoData ? null : channelNoData(src, col, unitFromHeader(col)); // #2332 — no-data codes left out unless kept
        const rg = logRange(data.logRanges?.[col]); // #3041 — the range typed for the channel
        const out = logChannelRows(src, mapping, col, binM, nd?.values || null, rg, binM === "assay" ? assayIntervals(storeAssays) : null); // assay: #3039
        if (!out.rows.length) return;
        const unit = String(data.logUnits?.[col] ?? unitFromHeader(col)).trim(); // TASKS.csv #2952 — the unit typed beside the channel in the import (side 2, agreed with Main)
        const id = newCustomLayerId();
        // TASKS.csv #3076 (#2900 (10)) — 'downhole_logs: Density_Best' named no unit: the unit read or typed is in the name; a channel with none is said
        const name = `${base}: ${col}${unit && !String(col).toLowerCase().includes(unit.toLowerCase()) ? ` (${unit})` : ""}`;
        if (!unit) noUnit.push(col);
        const rowsOut = out.rows; for (const r of rowsOut) r._src = fileName; // #2885 — stamped in place, not a second copy of every row
        // TASKS.csv #2329 — a From / To log: each reading placed at its interval's middle, said in the layer's notes (project text: English)
        const mid = !mapping.depth && mapping.from && mapping.to ? `Each reading placed at the middle of its ${mapping.from}-${mapping.to} interval.` : "";
        const binNote = !out.binned ? "" : binM === "assay" ? `Binned on import to the assay sample intervals: mean of ${out.readings} reading(s) per sample, with its min and max (fields min, max, n); ${out.unsampled || 0} reading(s) in no sample were left out. Source: ${fileName}.` /* #3039 */ : `Binned on import to ${binM} m: mean of ${out.readings} reading(s), with each bin's min and max (fields min, max, n). Source: ${fileName}.`;
        const ndNote = (nd && out.dropped ? `Left out on import as no-data codes: ${out.dropped} value(s) (${noDataText(nd)}).` : "") + (out.outside ? `${nd && out.dropped ? " " : ""}Left out on import by the typed range: ${out.outside} value(s) ${rangeText(rg)}.` : ""); // #2332; range: #3041
        const layerOut = { id, name, rows: rowsOut, unit: unit || undefined, ...(out.binned ? { binM } : {}), ...(binNote || mid || ndNote ? { notes: [binNote, mid, ndNote].filter(Boolean).join(" ") } : {}) };
        // a big layer: its rows made into columns and the rows dropped; the layer the view holds is the store's own view of it (the rows a lazy getter), so a
        // reader that has not moved still reads rows, and the mirror to the store carries the Table (lib/tableFields.js, #3424)
        if (tableBuild && rowsOut.length >= LOG_TABLE_MIN) { const table = tableBuild(rowsOut); if (isTable(table)) layerOut.rows = table; }
        putCustomLayer(layerOut, rowsOut, col, k === 0 && showCustom); // #4039
        made.push(`${col}${unit ? ` (${unit})` : ""}: ${out.rows.length.toLocaleString()}${out.skipped ? ` (${out.skipped} without a number)` : ""}${out.dropped ? ` (${out.dropped.toLocaleString()} no-data value(s) left out: ${noDataText(nd)})` : ""}${out.outside ? ` (${out.outside.toLocaleString()} ${rangeText(rg)} left out)` : ""}`); // dropped: #2332; outside: #3041
      });
      if (noUnit.length) setNotices((p) => [...p, tr("{fileName}: no unit for {cols}: the column name gives none and none was typed, so the values are as logged with no unit.", { fileName, cols: noUnit.join(", ") })]); // #3076
      setNotices((p) => [...p, tr("{fileName}: {n} downhole log channel(s) imported as numeric layers{v}: {list}. The first is shown; the others are in the Layers list.", { fileName, n: made.length, v: binM === "assay" ? tr(", averaged over the assay sample intervals (mean, with min and max)") /* #3039 */ : binM ? tr(", averaged to {b} m bins (mean, with min and max)", { b: binM }) : tr(", every reading kept"), list: made.join("; ") })]);
    } else if (target === "custom") {
      // TASKS.csv #2338 (review #2325, WA uranium) — the custom route kept rows with a blank value (155 of geology_current.csv) and rows
      // with no interval and no depth (all 424 of a gamma calibration table: From only), said "Added ... (424 rows)" and drew nothing.
      // They are left out and counted as the built-in routes do (#2182); with nothing left to draw, nothing is added.
      const cDropped = [];
      const rows = [];
      for (const r of allRows) {
        const row = applyCustomFields({
          hole_id: String(r[mapping.hole_id] ?? "").trim(),
          from: mapping.from ? num(r[mapping.from]) : undefined, to: mapping.to ? num(r[mapping.to]) : undefined,
          depth: mapping.depth ? num(r[mapping.depth]) : undefined, value: r[mapping.value],
        }, r, customFields);
        // TASKS.csv #3211 (#3195, Galore Creek) — a reversed interval (To above From in depth) was kept without a word: left out and named
        const why = customOut(row);
        if (why) { cDropped.push({ reason: why, ...(why === "no interval" ? { example: row.hole_id } : why === "reversed" ? { example: `${row.hole_id} ${row.from}-${row.to}` } : {}) }); continue; }
        rows.push(row);
      }
      const layerName = String(data.customName || "").trim() || (mapping.value ? `${String(fileName).replace(DELIMITED, "")}: ${mapping.value}` : String(fileName).replace(DELIMITED, "")); // #2338
      if (!rows.length) {
        setNotices((p) => [...p, describeError({ what: tr("{fileName}: nothing added: no row has both a value and an interval (From and To) or a Depth to draw down the holes.{v}", { fileName, v: "" }), next: tr("Match From and To (or Depth) and the value column, then import it again."), details: { message: skippedRowsText(cDropped, allRows.length).trim() || null } })]);
      } else {
      // TASKS.csv #2317 — depth picks by code (regolith events): the layer says what the known codes stand for, and the notice where they go
      const evNotes = mapping.depth && !mapping.from && !mapping.to ? eventNotes(rows) : null;
      { const show = sampleLithOnly.shows("custom"); putCustomLayer({ id: data.replaceId || newCustomLayerId(), name: layerName, rows, ...(evNotes ? { notes: evNotes } : {}), ...(data.layerSettings || {}) /* #5765 */ }, rows, "", show); } // #4039
      setNotices((p) => [...p, evNotes
        ? notice("Added \"{fileName}\" as a layer of depth picks ({rows} rows, {codes}): drawn on the traces, and offered as picks in the Explicit surface tool (one per hole) for a surface such as the base of oxidation.", { fileName, rows: rows.length, codes: [...new Set(rows.map((r) => String(r.value ?? "").trim()).filter(Boolean))].slice(0, 8).join(", ") })
        : appendNotice(notice("Added \"{name}\" as a custom layer ({rows} rows).", { name: layerName, rows: rows.length }), skippedRowsText(cDropped, allRows.length) + customOverlapText(rows) + leftOutText(data, allRows))]); // #2338; overlaps: #3211; the columns left out, named: #4163
      }
    } else {
      // _src (source filename) is stamped on every row here — TASKS.csv #63: lets the layer inspector
      // (LayerInspector.jsx) break a layer down by which import it came from, since it's common to
      // build up one layer (e.g. lithology) from several CSVs (different holes, different field
      // seasons) and later want to pull just one of those back out without clearing the whole layer.
      const numeric = LAYER_META[target].numeric;
      // #1070 — what is left out, and why, goes into the notice
      const dropped = [];
      const { rows: filledRows, filled: idsFilled } = fillDownHoleIds(allRows, mapping); // #1665 — continuation rows with a blank hole id
      const sib = numeric ? null : numberedSiblings(Object.keys(allRows[0] || {}), mapping.value, mapping.extra); // #1650 — Min_Code1..n
      const altStyle = target === "alt" ? String(data.altStyle ?? alterationStyleFromName(fileName)).trim() : ""; // #1511 — 'Oxidation: Pchy'
      const styleCode = (v) => (altStyle && v != null && v !== "" ? styledAltValue(altStyle, v) : v);
      let codesKept = 0, codesRows = 0, blankRows = 0, blankTookNext = 0, blankKept = 0; // blank*: #2493
      const rows = filledRows.map((raw) => {
        const r = numeric ? normNumericInterval(raw, mapping, customFields) : normInterval(raw, mapping, customFields);
        if (recCalc) r.value = recoveryPct(raw, recCalc, mapping); // #2891
        let extra = 0; // #2874 — this row's count of codes beyond the drawn one
        if (sib) { const a = allCodesOf(raw, sib); if (a.extra) { r.all_codes = a.all; r.codes = a.codes; codesKept += a.extra; codesRows++; extra = a.extra; } } // codes: #1650
        if (altStyle) { r.value = styleCode(r.value); r.alt_style = altStyle; if (Array.isArray(r.codes)) r.codes = r.codes.map(styleCode); } // #1511
        if (target === "mnlgy" && !numeric) { const l = mineralListValue(r.value); if (l !== r.value) { r.as_logged = r.value; r.value = l; } } // #2022 — 'Py; Cpy' and 'Cpy; Py' are one class
        // #2182 — a blank code: the next numbered code if the row has one (Min_Code2), else the row is skipped and counted, not 'Unknown'
        // #2493 — or, when the dialog's "keep blank codes as (no code)" is ticked, kept as that explicit class (the log stays continuous)
        if (!numeric && r.hole_id /* #6080 */ && isBlankCode(raw[mapping.value])) { blankRows++; const next = Array.isArray(r.codes) ? r.codes.find((c) => !isBlankCode(c)) : null; if (next) { r.value = String(next).trim(); blankTookNext++; if (extra) { codesKept--; if (extra === 1) codesRows--; } /* #2874 — that code is drawn now, not 'not drawn' */ } else if (data.keepBlankCodes) { r.value = NO_CODE; blankKept++; } else r.value = null; }
        const why = intervalOut(r, numeric);
        if (why) { dropped.push({ reason: why, example: why === "no from" ? raw[mapping.from] : why === "no value" ? raw[mapping.value] : null }); return null; }
        return { ...r, _src: fileName };
      }).filter(Boolean);
      // TASKS.csv #336 — rows for a hole already in this layer replace that hole's earlier rows.
      const keep = batchRowsRef.current;
      const replaced = replaceRowsByHole(importStateRef.current.layers?.[target], rows, keep); // #582: replaced / appended
      sayBelow(data, fileName, importStateRef.current.layers?.[target], replaced); // #5400
      setLayers((p) => ({ ...p, [target]: replaceRowsByHole(p[target], keepBatch(rows), keep, { identical: false }).rows })); // #2799 — rows only
      const picksLost = keepPicks(target, replaced.rows); // #5324
      { const show = sampleLithOnly.shows(target) && !(target === "formation" && (data.companion || (importStateRef.current.layers?.litho || []).length)) /* #5278 — beside a lithology log it starts hidden (a sleeve over it) */; setLayerVisible((p) => ({ ...p, [target]: show })); } // #4039 — a lithology-led sample's other layers load hidden; asked now, the updater runs after the queue has ended
      // TASKS.csv #2493 — the rows the import left out, kept with the project for Data QC (lib/importLeftOut.js); this file's entry replaced
      recordImportLeftOut?.(target, fileName, dropped, allRows.length);
      const dictAdded = !numeric && fillCodeDictionary ? fillCodeDictionary(target, rows) : 0; // TASKS.csv #2163 — codes with no meaning yet take the description logged beside them
      if (numeric) { const vals = rows.map((r) => r.value); setNumericRange((p) => ({ ...p, [target]: minMax(vals) })); } // not Math.min/max(...) — see layers.js's minMax comment
      // TASKS.csv #540 — what is wrong with these rows, said now (Data QC loads on demand: not in the startup bundle)
      const liveAtImport = importStateRef.current;
      import("../../lib/dataQC.js").then(({ importCheckSummary, PLAUSIBLE_RANGE }) => {
        const msg = importCheckSummary(rows, liveAtImport.collars, liveAtImport.survey, `${LAYER_META[target].label} rows from ${fileName}`, (target === "sg" ? densityRangeOf(liveAtImport.project) : PLAUSIBLE_RANGE[target]) || null, { density: target === "sg" /* #3682 */ }); // the project's density range: #3587 // #1508 — and values no rock has
        if (msg) setNotices((p) => [...p, msg]);
      }).catch(() => {});
      const first = tr("Loaded {rows} rows into {label} from {fileName}.", { rows: rows.length, label: tr(LAYER_META[target].label), fileName }), gone = replacedRows(replaced), noHole = noHoleCount(dropped), { results } = data;
      const loaded = loadedNotice(first, gone, first
        + (target === "sg" ? densityNote(rows, customFields, tr).replace(/^(?=.)/, " ") : "") /* #3529 — this layer is the density the tonnes use, in t/m³ */
        + (recCalc ? " " + (recCalc.loss // #2891 — said: the file had no percentage
          ? tr("Recovery % computed from {loss} and {run}: (run − loss) / run × 100.", { loss: recCalc.loss, run: recCalc.drilled || tr("To − From") })
          : tr("Recovery % computed from {rec} and {run}: recovered / run × 100.", { rec: recCalc.recovered, run: recCalc.drilled || tr("To − From") })) : "")
        + gone + replaceNote({ ...replaced, replacedHoles: [] }, tr("rows")) + (picksLost ? " " + tr("Unmatched picks: {n}.", { n: picksLost }) : "") + skippedRowsText(blankRows ? dropped.filter((d) => d.reason !== "no code") : dropped, allRows.length, { noHole: !results }) /* #2900 (3) — blank codes are said once, by blankCodeText */ + leftOutText(data, allRows, [...(sib?.codes || []), ...(recCalc ? [recCalc.loss, recCalc.recovered, recCalc.drilled].filter(Boolean) : [])]) /* #2341; the columns Recovery % was computed from: #2891 */
        + (codesKept ? " " + tr("{n} more code(s) in {cols} on {m} interval(s) are not drawn (coloured by {first}); all are kept as all_codes, shown by Identify.", { n: codesKept, m: codesRows, cols: sib.codes.length > 1 ? `${sib.codes[0]}–${sib.codes[sib.codes.length - 1]}` : sib.codes[0], first: sib.first }) : "") // #1650; one column named once: #2153
        + (idsFilled ? " " + tr("Check {n} row(s) with a blank hole id: each took the hole id of the row above.", { n: idsFilled }) : "") // #1665
        + (blankRows ? " " + blankCodeText(mapping.value, blankRows, allRows.length - noHole, blankTookNext, blankKept) : "") // #2493 — always said
        + (dictAdded ? " " + (dictAdded === 1 ? tr("1 code took its meaning from the description logged beside it (the code dictionary in the layer's inspector, where it can be edited).") : tr("{n} codes took their meaning from the description logged beside them (the code dictionary in the layer's inspector, where they can be edited).", { n: dictAdded })) : "")); // #2163
      if (results) results.push({ target, n: rows.length, noHole: noHole + (data.resultNoHole || 0), col: data.resultFrom || mapping.value || recCalc?.recovered || recCalc?.loss || "", gone, text: [data.resultLead, noticeText(loaded)].filter(Boolean).join(" ") }); // #6080
      else setNotices((p) => [...p, loaded]);
    }
    noteFirstFile?.(fileName, intoEmpty);
    return true;
  };

  // TASKS.csv #615 — collar coordinates with no CRS of their own, into a project whose CRS was never chosen: ask
  // which CRS they are in BEFORE they are placed (a CSV can't say, and the placeholder used to be taken as the
  // answer). "Decide later" imports them anyway; the status bar keeps saying "CRS: not set".
  // TASKS.csv #5400 — feet or metres: one plan for the dialog, a queued drop and a database reload
  const unitPlanOf = (data) => { const live = importStateRef.current.project || project; return importUnitPlan(data, isFootCrs(data.sourceEpsg || (live?.crsSet === false ? null : live?.epsg))); };
  // a file's row of units, taken off; with any unit its reader states. A file with neither gets nothing added.
  const withUnitRow = (file, headers, data, meta) => {
    const row = readUnitRow(headers, data);
    if (row) setNotices((p) => [...p, unitRowNote(fileShown(file))]);
    const rowUnits = { ...meta?.units, ...row?.units };
    return { rows: row ? row.rows : data, extra: Object.keys(rowUnits).length ? { rowUnits } : {} };
  };
  // a big log read into typed columns, read again as rows
  const readInFull = async (data) => {
    setNotices((p) => [...p, notice("{fileName}: read again in full for this import: it was read for its log channels only.", { fileName: data.fileName })]);
    const { parseTableFile } = await import("../../lib/tabular.js");
    const t = await parseTableFile(data.file);
    const rows = (data.rowUnits && readUnitRow(t.headers, t.rows)?.rows) || t.rows;
    return { ...data, allRows: rows, rowCount: rows.length, logTable: undefined };
  };
  // TASKS.csv #5406 — every choice applied to a file's rows before they are committed: feet (#5400), the local mine grid and the elevation shift
  // (#412), and the north table a magnetic azimuth needs (#552). The dialog's Import, an import without a dialog and "Reload from database" all
  // come through here, so a new choice of that kind belongs here. The same object where there is nothing to do; null where nothing is to be
  // imported (said).
  const prepared = async (data) => {
    if (data.azimuthRef === "magnetic") { try { await loadIgrf(); } catch { /* offline chunk load failed: the conversion reports the holes it couldn't convert */ } } // #552
    const plan = unitPlanOf(data), feet = hasFeet(plan);
    const collarRows = data.target === "collars", gridOn = collarRows && data.localGridOn, zShift = collarRows ? Number(data.zShift) || 0 : 0;
    const out = data.logTable && (feet || data.rowUnits) ? await readInFull(data) : data;
    if (!feet && !gridOn && !zShift) return out;
    const live = () => importStateRef.current.project || project;
    let grid = null, from = null; // from: the CRS the control points' map coordinates are in
    const tie = gridOn && live()?.crsSet === false ? tieOf(live()) : null; // TASKS.csv #5304 — a tied local grid: from that CRS they go on through the tie
    if (gridOn) {
      try { grid = fitSimilarity(parseControlPoints(data.localGridText)); }
      catch (e) { setNotices((p) => [...p, describeError({ what: tr("Couldn't use the local grid."), affected: tr("Nothing was imported."), next: tr("Check the control points."), details: { file: data.fileName, message: e.message } })]); return null; } // #739
      // gridEpsg: kept with the choices, so a reload after the project's CRS changed still converts from the first import's
      if (data.sourceEpsg && !isMineSource(data.sourceEpsg) /* #2811 — the mine grid is no CRS; the transform maps from it */ && Number(data.sourceEpsg) !== Number(data.gridEpsg || live()?.epsg)) {
        setNotices((p) => [...p, asFailure(notice("{fileName}: a local-grid transform gives project coordinates directly — clear Source CRS (it is set to EPSG:{sourceEpsg}). Nothing was imported.", { fileName: data.fileName, sourceEpsg: data.sourceEpsg }))]);
        return null;
      }
      // TASKS.csv #2489 (review #2486, WA lithium) — the control points' map side is in some CRS, and on a project with none chosen (a
      // local-grid project, #2180) the notice said the collars moved 'to EPSG:3156', the placeholder, and nothing asked. Ask which CRS the
      // control points are in, with the collars where they would land as the check; none chosen, nothing is imported (as the tick says).
      if (live()?.crsSet === false && !(tie && (data.gridEpsg || (data.sourceEpsg && !isMineSource(data.sourceEpsg))))) {
        const xc = data.mapping?.x, yc = data.mapping?.y;
        const landed = transformImportRows(out.allRows, data.mapping, { units: plan.units, grid, zShift: 0 }).rows;
        const pts = xc && yc ? landed.map((r) => ({ x: parseFloat(String(r[xc])), y: parseFloat(String(r[yc])) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) : null;
        const chosen = await requestProjectCrs(tr("{fileName}: which coordinate system are the control points' map coordinates in? The collars are placed in it.", { fileName: data.fileName }), pts, null, { noLocalGrid: true }); // noLocalGrid: #2621
        if (!chosen) { setNotices((p) => [...p, asFailure(notice("{fileName}: the local-grid transform needs the coordinate system its control points are in, and none was chosen. Nothing was imported.", { fileName: data.fileName }))]); return null; }
        importStateRef.current = { ...importStateRef.current, project: { ...importStateRef.current.project, epsg: chosen, crsSet: true, localGrid: null } };
      }
      from = Number(data.gridEpsg || (!isMineSource(data.sourceEpsg) && data.sourceEpsg) || live()?.epsg) || null;
    }
    const t = transformImportRows(out.allRows, data.mapping, { units: plan.units, grid, zShift });
    // an old record has neither gridEpsg nor a Source CRS: if the project's CRS changed since, these numbers are in the old one, so a reload
    // that would move holes asks first (#5406)
    if (grid && data.reload && !data.gridEpsg && !(data.sourceEpsg && !isMineSource(data.sourceEpsg))) {
      const at = new Map((importStateRef.current.collars || []).map((c) => [String(c.hole_id), c]));
      const moves = t.rows.map((r) => { const c = at.get(String(r[data.mapping.hole_id] ?? "").trim()); return c ? Math.hypot(Number(r[data.mapping.x]) - c.x, Number(r[data.mapping.y]) - c.y) : 0; }).filter((d) => d > 1);
      const unit = isFootCrs(live()?.epsg) ? "ft" : "m", d = Math.round(moves.reduce((max, v) => Math.max(max, v), 0)).toLocaleString();
      if (moves.length && !(await askConfirm(tr("{table}: move {n} hole(s) by up to {d} {unit}? Check the CRS first.", { table: data.dbSource?.table, n: moves.length.toLocaleString(), d, unit })))) return null;
    }
    setNotices((p) => [...p, `${data.fileName}:${feet ? " " + convertedNote(feetNames(plan)) : ""}${grid ? tr(" {moved} collar(s) moved from the local grid to EPSG:{v} (scale {scale}, rotation {rotationDeg}° counter-clockwise from the local grid to the map, RMS {rmsM} m over {n} control points){v2}.", { moved: t.moved, v: from ?? live()?.epsg /* #2489: the CRS just chosen, never a placeholder */, scale: grid.scale.toFixed(6), rotationDeg: grid.rotationDeg.toFixed(3), rmsM: grid.rmsM.toFixed(2), n: grid.n, v2: t.turned ? tr("; {turned} azimuth(s) turned with the grid ({v}°)", { turned: t.turned, v: (-grid.rotationDeg).toFixed(3) }) : "" }) : ""}${zShift ? tr(" Elevations shifted by {zShift} m.", { zShift }) : ""}`]);
    // a project whose CRS changed since: the commit converts from the control points' own, as for any file with a Source CRS
    const moved = from && (from !== Number(live()?.epsg) || (tie && live()?.crsSet === false)) ? { sourceEpsg: String(from) } : {};
    return { ...out, allRows: t.rows, ...(grid ? { gridEpsg: from, ...moved } : {}) };
  };
  // converted from feet, but added under rows already loaded: those may be feet read as metres, so the holes are named
  const sayBelow = (data, fileName, prev, replaced) => {
    if (!replaced.appendedHoles.length || !hasFeet(unitPlanOf(data))) return;
    const added = new Set(replaced.appendedHoles), holes = new Set();
    for (const r of prev || []) if (added.has(r.hole_id) && (r.to ?? r.depth) > 1e-6) holes.add(r.hole_id);
    if (holes.size) setNotices((p) => [...p, notice("{fileName}: check earlier rows in {holes} are metres.", { fileName, holes: [...holes].slice(0, 8).join(", ") + (holes.size > 8 ? "…" : "") })]);
  };
  const askCrsForCollars = async (m) => {
    const live = importStateRef.current;
    if (m.target !== "collars" || live.project?.crsSet !== false || live.project?.localGrid || m.sourceEpsg || (m.perRowEpsgCol && (m.allRows || []).some((r) => epsgOfCell(r[m.perRowEpsgCol], crsName, (t) => crsCodeByName(t, listSupportedCrs())))) /* #4148: a column that names no CRS is no answer */ || m.localGridOn) return; // localGrid: #2180 — not asked again
    const chosen = await askCrsForRows({ file: String(m.fileName).replace(/ \(\d+ more queued\)$/, ""), headers: m.headers, rows: m.allRows, x: m.mapping?.x, y: m.mapping?.y, what: "collars" });
    if (chosen) importStateRef.current = { ...importStateRef.current, project: { ...importStateRef.current.project, epsg: chosen, crsSet: true } };
  };

  // Modal's "Import" button: commit whatever's currently in importModal state, then close it and
  // let the multi-file queue (if there is one) move on to the next file.
  // TASKS.csv #548 (found testing) — a second click on Import while the first was still awaiting (the CRS prompt,
  // the IGRF chunk) committed the SAME file again and advanced the queue once per click: four clicks imported the
  // collars four times and silently skipped the next three queued files (headers, survey). One commit at a time.
  const commitImport = async (at) => { // at: the window's content and the project as they were when Import was pressed (useImportPipeline, #5731)
    const file = at?.modal || importModal; // a tab switch takes the window down before it changes the project
    if (at?.gone?.(at.several)) return; // said here for one file; several: the queue said it as the switch was made
    if (!file || commitBusyRef.current) return;
    commitBusyRef.current = true;
    try { await commitImportOnce(file); } finally { commitBusyRef.current = false; }
  };
  const commitImportOnce = async (importModal) => {
    undoCheckpoint?.(); // TASKS.csv #3616 — the edit before this import is its own undo step, and each file of a drop is one (survey + density went in one Undo)
    const gone = startBatch(), queued = importActiveRef.current; // #5436 — the CRS picker, among others, is taken down when another project is shown
    const several = queued && importQueueTotalRef.current > 1; // #5731 — the queue says it for several files (with its counts), never for one: that one is said here
    await askCrsForCollars(importModal); // #615
    await loadPerMineral(importModal.target); // #3205
    if (gone(several)) return;
    if (!tableBuild && (importModal.logTable || (importModal.allRows?.length || 0) >= LOG_TABLE_MIN)) tableBuild = (await import("../../lib/rowTableBuild.js")).tableFromRows; // #3140 step 2
    // TASKS.csv #412 — feet and local mine grid are applied to the raw rows before the normal import.
    let modalData = importModal;
    // TASKS.csv #3038 — a big log read into typed columns stands for this import only as the log it was read as: the same hole and depth
    // columns, its channels, metres, no grid or shift, no row filter. Anything else reads the file again as rows, as before.
    const plan = unitPlanOf(importModal); // #5400
    if (plan.mode === "ask") { setNotices((p) => [...p, errorNotice(`${importModal.fileName}: ${askLine(plan)} ${tr("Nothing was imported.")}`)]); return; }
    const feet = hasFeet(plan);
    if (modalData.logTable) {
      const chans = logChannelsFor(modalData.target, modalData.headers, modalData.allRows, modalData.mapping, modalData.logChannels);
      const rf = modalData.rowFilter !== undefined ? modalData.rowFilter : defaultRowFilter(modalData.headers, modalData.allRows, { qc: modalData.target !== "assays" }); // qc: #3207
      const plain = !feet && !modalData.rowUnits && !(modalData.target === "collars" && modalData.localGridOn) && !Number(modalData.zShift);
      if (!(chans && plain && !rf?.col && logTableFits(modalData.logTable, modalData.mapping, chans))) {
        modalData = await readInFull(modalData);
      }
    }
    modalData = await prepared(modalData);
    if (!modalData || gone(several)) return;
    // #5765 — a layer of that name is asked about from the window too, never doubled in silence
    const over = modalData.ownTable && modalData.target === "custom" ? await sameNameLayer(String(modalData.customName || "").trim(), modalData.fileName) : undefined;
    if (over) modalData = { ...modalData, replaceId: over };
    // TASKS.csv #5278 — the file's other column (a Lithology table's Formation, a Formation table's Lithology) as that layer too, unless the dialog's box was cleared
    // TASKS.csv #5998 — and every other layer the dialog offered and left ticked
    const comps = importModal.logTable /* a log read for its channels only: nothing else was offered */ ? [] : companionsOn(companionLayers(modalData.target, modalData.headers, modalData.allRows, modalData.mapping), modalData.companionsOff);
    const results = comps.length ? [] : undefined; // TASKS.csv #6080 — several layers: one message, a result per layer
    modalData = { ...modalData, results };
    const done = over === null ? null : over === false ? false : await commitImportData(modalData); // awaited: the collar diff may ask first (an in-app dialog, #3957)
    if (done === null) { (several ? importQueueRef.current.gone : gone)?.(); dropQueue(); return; } // #5435 taken down: neither this file nor the ones waiting go into the project now shown
    for (const comp of done === false ? [] : comps) {
      await loadPerMineral(comp.target);
      const went = await commitImportData({ ...modalData, target: comp.target, mapping: comp.mapping, customFields: [], mineralMode: undefined, mineralCols: comp.mineralCols, mineralSum: undefined, mineralColourBy: undefined, unseen: true, companion: true });
      if (went === null) break;
    }
    if (results?.length) setNotices((p) => [...p, layersLoaded(results, String(modalData.fileName).replace(/ \(\d+ more queued\)$/, ""))]);
    const asked = (queueLogRef?.current || []).filter((e) => e.outcome === "asked").pop(); if (asked) asked.outcome = "imported"; if (asked && over === false) asked.outcome = "cancelled"; /* #5765 */ // #3071
    if (queued && done !== false) importQueueRef.current.gone?.took?.();
    if (importActiveRef.current && importModal.depthUnitHint?.kind === "feet" && /^(m|ft)$/.test(importModal.units)) importQueueRef.current.depthUnits = importModal.units; // #5771 — the answer holds for the drop's other files with the same hint
    setImportModal(null);
    processImportQueue();
  };

  // ---------- multi-file drag-and-drop (drop several CSVs on the viewport at once) ----------
  // Files this module is CONFIDENT about (guessTarget picked a specific known type, not the
  // "custom" fallback, and every required column was found by guessColumn) import immediately with
  // no dialog. Anything less certain — an unrecognized shape, a required column guessColumn
  // couldn't find — still opens the same mapping modal used for a single-file drop, one at a time,
  // so nothing gets imported wrong silently. The queue (importQueueRef) advances after each modal
  // commit/cancel and after each auto-import, until every dropped file has been handled.
  // TASKS.csv #229 — re-entrancy guard against a double-import: if handleDrop somehow fires twice for
  // one physical drop (nested drop zones, or the OS/Electron bridging a file drop through more than
  // one path), the second call used to overwrite importQueueRef.current with a fresh copy of the SAME
  // files mid-flight, while the first call's async parseVectorFile chain was still running — so when
  // that first chain's callback called processImportQueue() again, it resumed draining the SECOND
  // call's freshly-reset array from the top, re-importing files the first chain had already committed.
  // importActiveRef blocks a second queue from starting while one is already draining.
  // TASKS.csv #1350 — an assay file dropped here went no further than "import it from the Geochem module instead": a dead end
  // for someone who dropped the whole drill folder (42807Z). It is now handed to the Geochem assay import (which has the element
  // checklist) — at once for a single file, after the rest of the queue for a folder, so this view's own dialogs come first.
  // TASKS.csv #2016 (review #2013, Import) — a point shapefile / GeoPackage / KML of samples was handed to Geochem as its File, which read the
  // binary .shp as text ('0 elements recognized', NUL column names). Its rows are already read here: they go on with their headers and the
  // CRS of its .prj / SRS (a CSV or workbook still goes as the File, which Geochem reads itself).
  const assayHandoffOf = (file, rows, headers, meta) => {
    if (isSurfaceSampleTable(headers, rows)) surfaceHandoffRef.current.add(file.name); // #2268 — said as surface samples, where Geochem opens them
    return /\.(shp|zip|gpkg|kml|kmz)$/i.test(file.name) || meta?.vector
      ? { name: file.name, parsedTable: { headers, rows, sourceEpsg: meta?.detectedEpsg || null } }
      : file;
  };
  const handOverAssays = (depthUnits = null) => { // depthUnits: this drop's answer (#5771)
    const files = assayHandoffRef.current.splice(0);
    if (!files.length) return;
    goToModule("geochem");
    const surfaceOnly = files.every((f) => surfaceHandoffRef.current.has(f.name)); // #3046 (1) — surface samples dropped on Surface Geology: back there after the dialog
    requestModuleAction("import-assay-file", { files, returnTo: mode === "surface" && surfaceOnly ? "surface" : null, depthUnits }); // #1652 — all of them, in turn
    const surface = surfaceHandoffRef.current.has(files[0].name); surfaceHandoffRef.current.clear();
    setNotices((p) => [...p, surface ? notice("{name} looks like a table of surface samples (coordinates, no from / to, no hole ID), so it opened in Geochem's surface-sample import, where you choose the elements. Not samples? Cancel there and use + Add CSV layer in StrixViewer's sidebar (All tools) to import it as a layer.", { name: files[0].name }) /* #2268 */ : notice("{name} is assay data: it is open in the Geochem assay import, which asks which columns are elements. Not assays? Cancel there and use + Add CSV layer in StrixViewer's sidebar (All tools) to import it as a layer.", { name: files[0].name }), // the way out: #2185
      ...(files.length > 1 ? [notice("{n} more assay file(s) follow in the Geochem import, one after another: {list}.", { n: files.length - 1, list: files.slice(1).map((f) => fileShown(f)).join(", ") })] : [])]);
  };
  // TASKS.csv #5694 / #5699 — the other tabs' files of a drop that also had tables, handed over once its last window is closed. One tab can take
  // the screen (the last, as when they went at once; Geochem's assay import before any of them): the rest are asked for again
  const fileNames = (list) => list.slice(0, 4).map((f) => f.name).join(", ") + (list.length > 4 ? " …" : "");
  const dropAgain = (list, where) => notice("{names}: drop again in {where}.", { names: fileNames(list), where });
  const handOverTabs = (list, assaysOpen) => {
    const takes = assaysOpen ? null : list[list.length - 1];
    for (const x of list) if (x !== takes) setNotices((p) => [...p, dropAgain(x.files, x.where)]);
    if (takes) { goToModule(takes.module); requestModuleAction(takes.action, takes.payload); }
  };
  // TASKS.csv #4164 — the dialog's "Assays" answer to "What is this?": the file goes to the Geochem assay import (when a drop is running, at the queue's end, as any assay table)
  const importAsAssays = (file) => { assayHandoffRef.current.push(file); if (!importActiveRef.current) handOverAssays(); };
  // TASKS.csv #3071 (#2899) — a multi-file drop ended with no word on what became of each file (a cancelled dialog, a file handed to Geochem):
  // one summary notice per drop, by outcome, and the tab the queue leaves the user on when assays go on to the Geochem import
  const logQueue = (name, outcome) => { if (queueLogRef?.current) queueLogRef.current.push({ name, outcome }); };
  const queueSummary = () => {
    const log = queueLogRef?.current; if (queueLogRef) queueLogRef.current = null;
    if (!log || log.length < 2) return;
    const of = (o) => log.filter((e) => e.outcome === o).map((e) => e.name), list = (a) => a.slice(0, 6).join(", ") + (a.length > 6 ? ", …" : "");
    const parts = [
      [of("imported"), (a) => tr("imported {n}: {list}", { n: a.length, list: list(a) })],
      [of("map"), (a) => tr("map layers {n}: {list}", { n: a.length, list: list(a) })],
      [of("geochem"), (a) => tr("to the Geochem import {n}: {list}", { n: a.length, list: list(a) })],
      [of("cancelled"), (a) => tr("cancelled {n}: {list}", { n: a.length, list: list(a) })],
      [[...of("asked"), ...of("unread")], (a) => tr("not imported {n}: {list}", { n: a.length, list: list(a) })],
    ].filter(([a]) => a.length).map(([a, f]) => f(a));
    setNotices((p) => [...p, notice("{n} files dropped: {parts}.", { n: log.length, parts: parts.join("; ") }),
      ...(of("geochem").length ? [notice("The Geochem tab opens next, for the assay file(s).")] : [])]);
  };
  // TASKS.csv #3535 — the holes a collar file of a multi-file drop left without a survey, checked once the whole drop is in (after the stores have taken the last file)
  const reportDeferredAssumed = () => {
    if (!deferredAssumed.size) return;
    const ids = [...deferredAssumed]; deferredAssumed.clear();
    setTimeout(() => {
      const live = importStateRef.current, surveyed = new Set((live.survey || []).map((sv) => sv.hole_id)), byId = new Map((live.collars || []).map((c) => [c.hole_id, c]));
      const still = ids.filter((id) => byId.has(id) && !surveyed.has(id) && holeAttitudeAssumed(byId.get(id), []));
      if (still.length) setNotices((p) => [...p, assumedText(still.length)]);
    }, 150);
  };
  // TASKS.csv #5436 — the queue belongs to the project it started in. Another one shown: what waits is dropped, nothing is handed to Geochem, and the
  // next drop starts clean.
  const dropQueue = () => {
    importQueueRef.current = []; importActiveRef.current = false; importQueueTotalRef.current = 0; batchRowsRef.current = null;
    assayHandoffRef.current.splice(0); surfaceHandoffRef.current.clear(); deferredAssumed.clear(); if (queueLogRef) queueLogRef.current = null;
    sampleLithOnly.end(); buildDefer?.release?.(); setTaskProgress?.(null); setImportModal(null); setLayerPicker(null);
  };
  const processImportQueue = () => { // #3159 split: a plain function here; the hook keeps the useCallback
    const queue = importQueueRef.current;
    if (queue.gone?.(!(queue.length || assayHandoffRef.current.length || queue.later))) { dropQueue(); return; } // #5436
    const file = queue.shift();
    if (!file) sampleLithOnly.end(); // TASKS.csv #4039 — the sample's own tables are in: the user's imports show their layers as before
    if (!file && queue.later) { handOverTabs(queue.later, assayHandoffRef.current.length > 0); queue.later = null; } // #5694
    if (!file) { importActiveRef.current = false; batchRowsRef.current = null; buildDefer?.release?.() /* #3544: the held build runs once */; busyUntilQuiet(setTaskProgress, tr("Drawing the imported data…")) /* #3539: until the builds the commits started are done (was cleared at once) */; importQueueTotalRef.current = 0; queueSummary(); /* #3071 */ handOverAssays(queue.depthUnits); reportDeferredAssumed(); return; } // #1350; #3535
    const total = importQueueTotalRef.current || importQueueRef.current.length + 1;
    // TASKS.csv #3544 — a drop of two or more files: the 3D View builds once, after the last (it was built after each commit: on the Macpass
    // sample five builds, every hole desurveyed twice). A single file builds at once, as before. Each file restarts the hold's 30 s guard.
    if (total > 1) buildDefer?.hold?.();
    const doneCount = total - importQueueRef.current.length; // this file counts as "now processing"
    setTaskProgress?.({ label: tr("Importing files ({i}/{n}): {name}", { i: doneCount, n: total, name: fileShown(file) }), pct: Math.floor(((doneCount - 0.5) / total) * 100) }); // half-way through this file: under 100 while the last is read (#5465)
    parseVectorFile(file, (data, err, meta) => {
      if (queue.gone?.()) { if (importQueueRef.current === queue) dropQueue(); return; } // #5436 — another project was shown while it was read
      // TASKS.csv #288 — a multi-layer .zip/.gpkg in a multi-file drop opens the picker and pauses the
      // queue here; the picker's own onPick/onCancel resumes it (openImportModal -> mapping modal ->
      // commitImport/cancel -> processImportQueue), so the queue can't advance past an unanswered
      // question or double-import the same file.
      if (meta?.layerOptions) { logQueue(fileShown(file), "asked"); setLayerPicker({ file, forceTarget: queue.as, options: meta.layerOptions }); return; } // logQueue: #3071
      if (err || !data || !data.length) { logQueue(fileShown(file), "unread"); setNotices((p) => [...p, unreadNotice(file, err)]); processImportQueue(); return; }
      if (isMapGeometry(meta) && queue.as !== "custom") { logQueue(fileShown(file), "map"); sendToMapLayers(file, meta.vector).then((ok) => { if (ok !== false) queue.gone?.took?.(); processImportQueue(); }); return; } // #609; the queue goes on when this one is done (#3957)
      const headers = meta?.headers || Object.keys(data[0]);
      if (meta?.note) setNotices((p) => [...p, `${fileShown(file)}:${meta.note}`]);
      const own = !queue.as || queue.as === "custom" ? ownLayerPlan(file, headers, data) : null; // #5765
      if (own?.named) { importOwnLayer(file, headers, own).then((done) => { if (queue.gone?.()) { if (importQueueRef.current === queue) dropQueue(); return; } logQueue(fileShown(file), done ? "imported" : "cancelled"); if (done) queue.gone?.took?.(); processImportQueue(); }); return; }
      if (!queue.as && !own && looksLikeMineralLog(headers, data)) { logQueue(fileShown(file), "asked"); requestModuleAction("mineral-log-open", { file }); processImportQueue(); return; } // #5677
      if (!queue.as && !own && (looksLikeAssay(headers, file.name, data) || looksLikeSurfaceSamples(headers, data))) { // file.name: #1105; data: #2185; soils: #2268
        assayHandoffRef.current.push(assayHandoffOf(file, data, headers, meta)); // #1350 — to the Geochem import when the queue is done; #2016
        logQueue(fileShown(file), "geochem"); // #3071
        processImportQueue();
        return;
      }
      const unitRow = withUnitRow(file, headers, data, meta); data = unitRow.rows; // #5400
      const target = own ? "custom" : queue.as || perHoleTarget(guessTargetFor(headers, file.name, data), headers, data); // #605; data: #2884; #3408
      const schema = TARGET_SCHEMAS[target];
      const queueLl = lonLatForCollars(target, guessMapping(target, headers, data), headers, data); // #1235
      const mapping0 = azColFor(target, headers, data, queueLl ? queueLl.mapping : guessMapping(target, headers, data)); // #426; #2015
      const codeGuess = codeColumnGuess(target, headers, data, mapping0), mapping = codeGuess ? { ...mapping0, value: codeGuess.col } : mapping0; // #2889 — a guess: never 'exact', so the dialog opens
      const missingRequired = schema.fields.filter((f) => f.required && !mapping[f.key]).concat(schemaSatisfied(target, mapping) || !schema.oneOf ? [] : [{ key: "oneOf", label: "From / To or Depth" }]); // #605
      // TASKS.csv #335 — only commit unseen when every REQUIRED column matched a header exactly (not
      // just by substring), and — for tables with a dip — when every dip in the file is <= 0, i.e.
      // actually consistent with the "negative = down" convention this path assumes. A positive-down
      // export (Datamine style) used to be committed silently and plotted every hole pointing up.
      // #2015 — the survey's corrected azimuth column, picked from the file's own north columns, counts as an exact match
      const azColPicked = target === "survey" || target === "collars" ? detectAzimuthRef(headers, data)?.azimuthCol : null; // collars: #2154
      const exactRequired = schema.fields.filter((f) => f.required).every((f) => mapping[f.key] && (guessColumnExact(headers, f.aliases) === mapping[f.key] || (f.key === "azimuth" && azColPicked && mapping.azimuth === azColPicked)));
      const dipCol = schema.dipConvention || target === "survey" ? mapping.dip : null;
      const dipsAgree = !dipCol || STATED_DIPS.has(file) /* #3496 */ || statesNegativeDown(data, dipCol) /* #5739 */ || data.every((r) => { const d = Number(r[dipCol]); return r[dipCol] == null || r[dipCol] === "" || !Number.isFinite(d) || d <= 0; });
      // #1647 — a stated north: true is converted unseen; magnetic (needs a date) or a mix of norths opens the dialog
      const azSeen = importHasAzimuths(target, mapping) ? detectAzimuthRef(headers, data) : null; // #5650
      const azDetected = azSeen?.also && STATED_AZ.has(file) && azSeen.ref === "grid" ? { ...azSeen, also: undefined } : azSeen; // #4094 — a sample's stated grid north: the other north columns are kept, not asked about
      const azOk = !azDetected ? !northToAsk(target, mapping) || SAMPLE_FILES.has(file) /* #4153 */ : (!azDetected.mixed && azDetected.ref !== "magnetic" && !azDetected.hint && !azDetected.also); // hint (#2015): gyros only, no corrected column: asked; also (#2154): two azimuth columns, asked
      const guarded = guardGuess(target, mapping, headers, data, file.name); // #1649 — never unseen into another file's log
      // TASKS.csv #2893 — never unseen into a code layer whose codes this file shares none of (another code system: the dialog says so)
      const otherCodes = !LAYER_META[target]?.numeric && otherCodeSystem(codeOverlap(importStateRef.current.layers?.[target], placedRows(data, mapping) /* #5998 */, mapping.value, mapping.hole_id));
      const comps = own || SAMPLE_FILES.has(file) ? [] : companionLayers(target, headers, data, mapping).filter((c) => !c.known); // #5998 — it fills other layers too: the dialog offers them
      // TASKS.csv #5593 — degree-like x / y with no CRS saying so: never committed unseen
      const degreesUnasked = target === "collars" && ["ask", "untied"].includes(degreesState({ project: importStateRef.current.project || project, rows: data, mapping, sourceEpsg: queueLl?.sourceEpsg || meta?.detectedEpsg, perRowEpsgCol: guessColumn(headers, EPSG_COL_ALIASES) }));
      const confident = target !== "custom" && !guarded.guessNote && !degreesUnasked && !queue.as /* #5759: shown, as one file picked on that button is */ && missingRequired.length === 0 && exactRequired && dipsAgree && azOk && !otherCodes && !comps.length;
      // TASKS.csv #609 — the file's own CRS (.prj / GeoPackage) and a per-row EPSG column, as openImportModal passes
      // them: a queued shapefile used to be committed with no Source CRS, so its collars stayed in their own UTM
      // zone's numbers inside a project in another zone (~400 km from the same drop's reprojected map layers).
      // TASKS.csv #2899 — a queued survey gets the same pre-added instrument / method field as one dropped alone (#2187)
      const depthHint = depthUnitOf(target, mapping, data, importStateRef.current?.collars); // #5749
      const modalData = { ...(codeGuess ? { valueGuess: codeGuess } : {}), ...(target === "survey" ? { customFields: surveyMethodFields(headers, data) } : target === "magsusc" ? { customFields: suscInstrumentFields(headers, data) } /* #2668 */ : dialogExtraFields(target, headers, data, mapping, [guessColumn(headers, EPSG_COL_ALIASES), ...companionColumnsOf(comps)]) /* #3525 */), ...companionPreset(comps, { layers: importStateRef.current?.layers, rows: data, fileName: file.name, forced: !!queue.as }), ...azRefFor(target, headers, data), file, fileName: file.name, headers, rowCount: meta?.logTable ? meta.logTable.n : data.length, sampleRows: data.slice(0, 5), allRows: data, ...(meta?.logTable ? { logTable: meta.logTable } : {}) /* #3038 */, target, mapping, ...dipConventionFields(data, dipColOf(target, mapping)) /* #2886 */, ...unitRow.extra,
        ...(depthHint ? { depthUnitHint: depthHint, ...(queue.depthUnits ? { dropUnits: queue.depthUnits } : {}) /* #5771 */ } : {}), sourceEpsg: queueLl ? queueLl.sourceEpsg : meta?.detectedEpsg ? String(meta.detectedEpsg) : "", perRowEpsgCol: guessColumn(headers, EPSG_COL_ALIASES), ...guarded };
      Object.assign(modalData, ownWindow(own)); // #5765
      const ask = () => {
        const remaining = importQueueRef.current.length;
        logQueue(fileShown(file), "asked"); // #3071 — the dialog's Import or Cancel says which
        setImportModal({ ...modalData, fileName: remaining ? `${file.name} (${remaining} more queued)` : file.name, ...(file.shownName ? { shownName: remaining ? `${file.shownName} (${remaining} more queued)` : file.shownName } : {}) }); // shownName: #4162
      };
      // #5400 — a feet CRS and no unit in the header: the dialog asks. #5749 — and when depths going in as metres look like feet
      const unitMode = unitPlanOf(modalData).mode;
      if (confident && unitMode !== "ask" && !(unitMode === "m" && depthHint?.kind === "feet" && queue.depthUnits !== "m")) {
        // TASKS.csv #1501 — a log's other columns as extra fields, and a Geotech table's Recovery % as that layer too (collars keep
        // theirs as attrs, #1504; a survey has no others worth keeping)
        const comp = companionLayer(target, headers, data, mapping);
        const extras = target === "collars" ? [] : target === "survey" ? surveyMethodFields(headers, data) /* #2187 */ : queueExtraFields(target, headers, data, mapping, modalData, [modalData.perRowEpsgCol, comp?.column].filter(Boolean)); // #3544 (C2): the dialog's preset less these, not a second scan
        askCrsForCollars(modalData).then(() => new Promise((r) => setTimeout(r, 0)) /* #3544 (C1): the commit in its own task, not the parse's */).then(async () => {
          if (queue.gone?.()) { if (importQueueRef.current === queue) dropQueue(); return; } // #5436
          if (unitPlanOf(modalData).mode === "ask") { ask(); return; } // #5400 — the CRS chosen just now is in feet
          logQueue(fileShown(file), "imported"); // #3071
          const inMetres = await prepared(modalData); // #5400, #5406
          const results = comp ? [] : undefined; // #6080
          if (await commitImportData({ ...inMetres, customFields: extras, unseen: true, results }) === null) { queue.gone?.(); dropQueue(); return; } else queue.gone?.took?.(); // #615; unseen: #715 — no dialog, so its defaults are assumptions. null: #5435 taken down
          if (comp) await commitImportData({ ...inMetres, target: comp.target, mapping: { ...mapping, value: comp.column }, customFields: [], unseen: true, companion: true, results });
          if (results?.length) setNotices((p) => [...p, layersLoaded(results, fileShown(file))]);
          const said = [extras.length ? tr("kept {n} more column(s) with each row (Identify shows them): {cols}", { n: extras.length, cols: extras.slice(0, 8).map((f) => f.column).join(", ") + (extras.length > 8 ? "…" : "") }) : ""].filter(Boolean);
          if (said.length) setNotices((p) => [...p, `${fileShown(file)}: ${said.join("; ")}.`]);
          processImportQueue();
        });
      } else ask();
    });
  };

  // TASKS.csv #190/#191 — .zip (shapefile bundle) and .gpkg accepted here alongside .csv, matching
  // the file inputs' own accept="" lists below. A bare .shp (no surrounding .zip) is also accepted —
  // its .dbf / .prj / .cpg dropped in the SAME drop are paired with it by basename (groupShapefileParts, #600);
  // a .shp dropped alone imports coordinates only, and the notice says to bring its .dbf and .prj.
  // TASKS.csv #2632 — a GOCAD Voxet (.vo) dropped with its property side files: one block model per property it can read. -> the side files used
  const importVoxet = async (vo, allIn, fromFolder = false, batched = false) => { // allIn: the dropped files, or (header) => the side files (#2725)
    const used = [], gone = startBatch(); // #5436 — a big Voxet reads for seconds
    try {
      const vx = await import("../../lib/gocadVoxet.js"), vox = await import("../../lib/voxel.js"), { gocadUnitNotes } = await import("../../lib/gocadUnits.js");
      const h = vx.parseVoxetHeader(await vo.text()), n = h.n[0] * h.n[1] * h.n[2];
      // TASKS.csv #2692 — a rotated voxet is resampled onto an east / north / up lattice (each block the nearest voxet node), and says so
      const lattice = vx.isVoxetAligned(h) ? null : vx.alignedLattice(h), g = vx.voxetGrid(lattice ? lattice.header : h);
      const made = [], missing = [], failed = [], all = typeof allIn === "function" ? await allIn(h) : allIn;
      let coarse = null;
      for (const prop of h.props) {
        const f = vx.findPropFile(prop, all);
        if (!f) { missing.push(`${prop.name} (${prop.file || "?"})`); continue; }
        used.push(f.name);
        try {
          const vals = vx.readVoxetValues(new Uint8Array(await f.arrayBuffer()), prop, n);
          let { mesh, values } = lattice ? vx.voxetToUbc(lattice.header, vx.resampleVoxet(lattice, vals)) : vx.voxetToUbc(h, vals);
          const { fx, fy, fz } = vox.planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, vox.MAX_CELLS);
          if (fx > 1 || fy > 1 || fz > 1) { ({ mesh, values } = vox.coarsenUBCModel(mesh, values, fx, fy, fz, { log: vox.wantsLogMean(values, prop.name) })); coarse = { fx, fy, fz }; }
          const cells = vox.ubcMeshToCells(mesh, Array.from(values));
          if (!cells.length) { failed.push(tr("{name}: no value other than no-data", { name: prop.name })); continue; }
          const { min, max } = vox.cellValueRange(cells);
          const name = `${h.name || vo.name.replace(/\.vo$/i, "")} — ${prop.name}${prop.unit ? ` (${prop.unit})` : ""}`;
          if (!made.length && await askDropCrs(gone, vo, cellCornersXY(cells)) === undefined) return null; // once for its properties
          if (gone(batched)) return null;
          addVoxelModel({ name, source: "gocad", cells, min, max, property: prop.name, ...(prop.unit ? { unit: prop.unit } : {}), params: { tool: "GOCAD Voxet import", file: vo.name, nodes: [g.nx, g.ny, g.nz], nodeStepM: g.step.map((s) => +s.toFixed(4)), ...(lattice ? { resampledFrom: { nodes: h.n, rotationDeg: +lattice.rotationDeg.toFixed(2) } } : {}) /* #2692 */, ...(coarse ? { coarsenedBy: [coarse.fx, coarse.fy, coarse.fz] } : {}) } });
          made.push(`${prop.name} (${cells.length.toLocaleString()} blocks)`);
        } catch (err) { failed.push(err.message); }
      }
      const parts = [made.length ? tr("Imported the GOCAD Voxet \"{name}\" as {n} block model(s) ({list}): {nx} × {ny} × {nz} blocks of {dx} × {dy} × {dz} m, in the project's coordinates.", { name: h.name || vo.name, n: made.length, list: made.join(", "), nx: g.nx, ny: g.ny, nz: g.nz, dx: +g.step[0].toFixed(2), dy: +g.step[1].toFixed(2), dz: +g.step[2].toFixed(2) }) : "",
        made.length && lattice ? tr("The Voxet is rotated {deg}° in plan, so it was resampled onto {nx} × {ny} × {nz} east-north blocks of {dx} × {dy} × {dz} m, each from its nearest node.", { deg: +lattice.rotationDeg.toFixed(1), nx: g.nx, ny: g.ny, nz: g.nz, dx: +lattice.step[0].toFixed(2), dy: +lattice.step[1].toFixed(2), dz: +lattice.step[2].toFixed(2) }) : "",
        ...(made.length ? gocadUnitNotes([h]) : []), // #5684
        coarse ? tr("Averaged {fx} × {fy} × {fz} nodes into each block to fit the budget.", coarse) : "",
        missing.length ? (fromFolder ? tr("Not found beside the .vo in its folder, so not read: {list}.", { list: missing.join(", ") }) : tr("Not in the drop, so not read: {list}. Drop the .vo together with the files its PROP_FILE lines name.", { list: missing.join(", ") })) : "",
        failed.length ? tr("Could not read: {list}.", { list: failed.join("; ") }) : ""].filter(Boolean).join(" ");
      setNotices((p) => [...p, made.length ? parts : describeError({ what: tr("{name}: no block model made. {why}", { name: vo.name, why: parts || tr("The Voxet names no property.") }), next: missing.length ? null : tr("Export the Voxet again with a property, then drop it in.") })]);
    } catch (err) { setNotices((p) => [...p, readFailure([{ file: vo, error: err }])]); }
    return used;
  };
  // TASKS.csv #5759 — a layer's Add button took the first of several files and said nothing of the rest. They go the dropped files' way, each as that
  // layer; one file (or one loose shapefile's parts) goes as before
  // a .zip of tables picked there is its tables, as when dropped: one table goes in as the button's layer, several go as if dropped without a button
  // alone (TASKS.csv #6080): files picked at a tile of the New project window: one file is that tile's layer; several are each what they look like, as from its drop area
  const importPicked = (files, as, alone = false) => {
    if (alone) {
      const { files: grouped } = groupShapefileParts(files), name = grouped[0]?.name || "", assays = as === "assays";
      if (grouped.length === 1 && isXlsxName(name)) return handleDrop({ preventDefault() {}, dataTransfer: { files } }, as, true); // one sheet is the tile's, several are each what they look like
      if (assays && grouped.length === 1 && (DELIMITED.test(name) || TEXT_FILE.test(name))) return importAsAssays(grouped[0]);
      if (assays || grouped.length !== 1) return handleDrop({ preventDefault() {}, dataTransfer: { files } });
    }
    if (!files.some((f) => /\.zip$/i.test(f.name))) return pickFiles(files, as);
    const here = startBatch();
    return Promise.all(files.map((f) => (/\.zip$/i.test(f.name) ? tableZipFiles(f).catch(() => null) : null))).then((zips) => {
      if (!here()) return pickFiles(files.flatMap((f, i) => zips[i] || [f]), zips.some((t) => t?.length > 1) ? undefined : as); // a .zip that is no tables stays itself
    });
  };
  const pickFiles = (files, as) => {
    const grouped = groupShapefileParts(files).files;
    if (grouped.length > 1 || TEXT_FILE.test(grouped[0]?.name || "")) return handleDrop( /* .txt: #5999 */{ preventDefault() {}, dataTransfer: { files } }, as);
    if (grouped[0]) openImportModal(grouped[0], as);
  };
  const handleDrop = async (e, as, alone = false) => { // as: #5759, that button's layer; alone: #6080, only when it comes to one table
    e.preventDefault(); setDragOver(false);
    // TASKS.csv #5799 — let go on a layer's button: its files are that layer's, as when picked there (they were guessed, two on "+ Add CSV layer" as Lithology)
    const on = e.target?.closest?.("[data-drop-as]")?.dataset.dropAs;
    if (on) { const files = Array.from(e.dataTransfer.files || []); return files.some((f) => /\.zip$/i.test(f.name)) ? importPicked(files, on) : handleDrop({ preventDefault() {}, dataTransfer: { files } }, on); }
    const gone = startBatch(); // TASKS.csv #5436 — asked before each next file of this drop
    const dropped = Array.from(e.dataTransfer.files || []), zips = dropped.some((f) => /\.zip$|^provenance\.txt$/i.test(f.name)) ? await expandTableZips(dropped) : null; // #5755: a .zip of CSV tables is its tables
    if (zips?.errors.length) setNotices((p) => [...p, ...zips.errors.map(({ file, error }) => unreadNotice(file, error))]);
    const grouped = groupShapefileParts(zips ? zips.files : dropped); // #600: loose .shp + .dbf/.prj
    const texts = grouped.files.some((f) => TEXT_FILE.test(f.name)) ? await textTables(grouped.files) : null, isTable = (f) => DROP_TABLE.test(f.name) || !!texts?.has(f); // TASKS.csv #5999 — a .txt that is a table goes in as a .csv does
    pickedTogether(grouped.files); // #6051
    gone.expect?.(grouped.files.filter((f) => DROP_DIRECT.test(f.name) || isTable(f) || DROP_LONLAT.test(f.name) || /\.(vo|omf)$/i.test(f.name)).length); // #5436
    // TASKS.csv #2632 — GOCAD Voxets with their side files, read first; their side files are not 'unrecognized'
    const voFiles = grouped.files.filter((f) => /\.vo$/i.test(f.name)), voSide = new Set();
    for (const f of voFiles) { if (gone()) return; const used = await importVoxet(f, grouped.files, false, true); if (used) { used.forEach((name) => voSide.add(name)); gone.took?.(); } if (gone()) return; }
    // TASKS.csv #3895 — Open Mining Format: the same reader as 3D Modelling > OMF (viewer/omfImport.js, loaded on the first .omf)
    const lonLatFiles = grouped.files.filter((f) => DROP_LONLAT.test(f.name)); // TASKS.csv #4127 — to Map layers, as a KML's dialog button does (#4107); a .json is not taken for GeoJSON
    for (const f of lonLatFiles) { if (gone()) return; if (await addLonLatFile(f, true) !== false) gone.took?.(); if (gone()) return; }
    const omfFiles = grouped.files.filter((f) => /\.omf$/i.test(f.name));
    if (omfFiles.length) { const { importOmfFile } = await import("./omfImport.js"); for (const f of omfFiles) { if (gone()) return; await importOmfFile(f, { gone, project, cellBudget: h.voxelCellBudget, addOmfObject: h.addOmfObject, addVoxelModel, setNotices }).then((r) => { if (r?.added || !gone(true)) gone.took?.(); }); if (gone()) return; } }
    // TASKS.csv #600 (40958Z) — grids (.tif/.gxf), CAD lines / solids (.dxf) and .obj solids dropped here used to
    // be refused ("Only .csv … can be dropped") although the Browser panel and the Raster / 3D Modelling buttons
    // import them: they go to those same handlers (importBrowserFile / importSolidFile), outside the table queue.
    const dtmDropped = grouped.files.some((f) => /\.dtm$/i.test(f.name)); // TASKS.csv #4620 — a .str dropped with a .dtm is its points, not lines
    const dtmStrN = dtmDropped ? grouped.files.filter((f) => /\.str$/i.test(f.name)).length : 0;
    const direct = grouped.files.filter((f) => DROP_DIRECT.test(f.name) && !(dtmDropped && /\.str$/i.test(f.name))); // grd: #1347; ers: #4066 (its data file is paired by rasterFileSet); ts / gp / pl: GOCAD, #1992; str: Surpac, #4081
    // TASKS.csv #2901 — a world file / .prj / Geosoft .xml with the raster of the same name goes with it (a .prj or .xml with no .shp is among `unmatched`)
    const rasterSides = rasterFileSet([...grouped.files, ...grouped.unmatched]);
    const sideUsed = new Set(rasterSides.images.flatMap((i) => [i.world, i.xml, i.prj, i.data].filter(Boolean))); // data: an ER Mapper data file, #4066
    const sideOf = (f) => rasterSides.images.find((i) => i.file === f) || {};
    grouped.unmatched = grouped.unmatched.filter((f) => !sideUsed.has(f));
    const sideInFiles = grouped.files.filter((f) => sideUsed.has(f)).length;
    for (const f of direct) { if (gone()) return; if (/\.(obj|ts|gp)$/i.test(f.name)) importSolidFile(f); else if (/\.dtm$/i.test(f.name)) importSolidFile(f, grouped.files); else if (await importBrowserFile(f, undefined, { ...sideOf(f), batched: true }) === false) { gone(); return; } gone.took?.(); if (gone(f === direct.at(-1) && direct.length + sideInFiles === grouped.files.length /* #5487: the last thing dropped landed in its own project: nothing was left out */)) return; }
    // TASKS.csv #1992 — a GOCAD VSet (points with properties) is a point survey: read on the Geophysics tab
    const vsNames = grouped.files.filter((f) => /\.vs$/i.test(f.name)).map((f) => f.name);
    // TASKS.csv #1991 — a Leapfrog .msh is a solid; a UBC-GIF tensor mesh (also .msh, text 'NX NY NZ') is a block model mesh
    const mshAdvice = [];
    // TASKS.csv #3738 (Scottie Gold) — a UBC model file (.chg / .con / .mod / .den / .sus) dropped beside its .msh was '1 unrecognized file(s) skipped' with no name: the pair is named together
    // TASKS.csv #4078 — .res / .sen models too (SARIG's resistivity model is a .res), and a .mesh mesh (GSV's "3dip.mesh")
    const ubcModels = grouped.files.filter((x) => UBC_MODEL_NAME.test(x.name));
    const ubcMeshes = [], meshAdvised = new Set(), opening = new Map(); // opening: #5699, the notices that say "opened", with their files
    let leapfrogN = 0;
    for (const f of grouped.files.filter((x) => UBC_MESH_NAME.test(x.name))) {
      const head = new Uint8Array(await f.slice(0, 400).arrayBuffer());
      if (looksLikeUbcMesh(head)) { ubcMeshes.push(f); meshAdvised.add(f); mshAdvice.push(ubcModels.length ? notice("{name} with {models}: a UBC-GIF mesh and its model, opened in 3D Modelling > Block models.", { name: f.name, models: ubcModels.slice(0, 3).map((m) => m.name).join(", ") + (ubcModels.length > 3 ? " …" : "") }) : notice("{name}: a UBC-GIF mesh. Load it with its model file in 3D Modelling > Block models.", { name: f.name })); if (ubcModels.length) opening.set(mshAdvice[mshAdvice.length - 1], [f, ...ubcModels]); }
      else if (isDcip2dMeshText(new TextDecoder().decode(head))) { meshAdvised.add(f); mshAdvice.push(notice("{name}: a 2D UBC mesh. Open it with its model in DC / IP.", { name: f.name })); } // #4078
      else if (/\.msh$/i.test(f.name)) { importSolidFile(f); leapfrogN++; }
    }
    const ubcPaired = mshAdvice.length ? new Set(ubcModels) : new Set(); // read with the mesh: not 'unrecognized'
    // TASKS.csv #4078 — a Res3DInv inversion (.inv, by its first lines) carries its own blocks: Block models reads it
    const invFiles = [];
    for (const f of grouped.files.filter((x) => /\.inv$/i.test(x.name))) { try { if (isRes3dinvText(await f.slice(0, 4096).text())) invFiles.push(f); } catch { /* unreadable: left as skipped */ } }
    if (invFiles.length) { mshAdvice.push(notice("{names}: a Res3DInv inversion, opened in 3D Modelling › Block models.", { names: invFiles.slice(0, 4).map((f) => f.name).join(", ") + (invFiles.length > 4 ? " …" : "") })); opening.set(mshAdvice[mshAdvice.length - 1], invFiles); }
    // TASKS.csv #4078 — a model with no mesh beside it, or a Geosoft .con that is no model, is named with what it is
    const loneNamed = new Set();
    if (!ubcPaired.size) for (const f of ubcModels) { try { const a = ubcLoneAdvice(f.name, await f.slice(0, 4096).text()); if (a) { mshAdvice.push(notice(a)); loneNamed.add(f); } } catch { /* unreadable: left as skipped */ } }
    const ubcPairedN = ubcPaired.size;
    const mshCount = grouped.files.filter((x) => UBC_MESH_NAME.test(x.name)).length;
    let files = grouped.files.filter(isTable); // kml/kmz: #424, xlsx: #605, las: #492
    // TASKS.csv #603 — a closed format (Geosoft .gdb / .grd, .dwg, Access) gets the way out, not "unrecognized"
    const advised = grouped.files.map((f) => unreadableFormatAdvice(f.name)).filter(Boolean);
    advised.push(...mshAdvice);
    if (vsNames.length) advised.push(notice("{names}: GOCAD point sets are read as point surveys: drop them on the Geophysics tab, or use Geophysics > Point survey > Import survey.", { names: vsNames.slice(0, 4).join(", ") + (vsNames.length > 4 ? " …" : "") }));
    // TASKS.csv #1989 — MT / AMT soundings are read on the Geophysics tab, not here
    const ediNames = grouped.files.filter((f) => /\.edi$/i.test(f.name)).map((f) => f.name);
    if (ediNames.length) advised.push(notice("{names}: MT / AMT soundings are read on the Geophysics tab. Drop the .edi files there, or use Geophysics > MT / AMT.", { names: ediNames.slice(0, 4).join(", ") + (ediNames.length > 4 ? " …" : "") }));
    // TASKS.csv #1994 — a lidar point cloud (.laz, or a binary .las starting "LASF"; a LAS well log is text) goes to the Geophysics tab
    const lidarNames = [];
    for (const f of grouped.files.filter((x) => /\.(la[sz]|ply)$/i.test(x.name))) {
      const b = /\.laz$/i.test(f.name) ? null : new Uint8Array(await f.slice(0, 4).arrayBuffer());
      if (/\.ply$/i.test(f.name) ? b[0] === 0x70 && b[1] === 0x6c && b[2] === 0x79 /* #5298: a PLY point cloud */ : !b || (b[0] === 0x4c && b[1] === 0x41 && b[2] === 0x53 && b[3] === 0x46)) lidarNames.push(f.name);
    }
    if (gone()) return; // #5436 — nothing below goes to the project now shown
    if (lidarNames.length) files = files.filter((f) => !lidarNames.includes(f.name));
    // TASKS.csv #5694 / #5699 — with a table in the drop, its import window is on the 3D View: a file that belongs to another tab waits until
    // that window is closed (switching at once left it hidden). `later` lists those hand-offs, each with its "opened" notices
    const waits = files.length > 0, later = [];
    // TASKS.csv #3756 (2) — the pair is handed to 3D Modelling > Block models (its importer reads a mesh and its model(s) together), not only named; #4078: and a .inv
    const toBlocks = [...(ubcModels.length && ubcMeshes.length === 1 ? [ubcMeshes[0], ...ubcModels] : []), ...invFiles];
    if (toBlocks.length) later.push({ module: "modelling", action: "open-pane", payload: { pane: "blocks", ask: ["files", toBlocks] } /* #5944 */, files: toBlocks, where: `${tr("3D Modelling")} > ${tr("Block models")}`, said: opening });
    if (lidarNames.length) {
      const clouds = grouped.files.filter((f) => lidarNames.includes(f.name)); // Maps > Terrain reads the first
      const said = notice(lidarNames.length > 1 ? "{names}: lidar point clouds, read in Maps > Terrain one at a time. The first is open there; drop the others there after it." : "{names}: a lidar point cloud, opened in Maps > Terrain.", { names: fileNames(clouds) });
      advised.push(said);
      later.push({ module: "maps", action: "maps-lidar", payload: { file: clouds[0] }, files: [clouds[0]], where: tr("Maps > Terrain"), said: new Map([[said, clouds]]), opens: 1 });
    }
    // TASKS.csv #3212 (#3195, Galore Creek) — an .xyz point file (an IP line, a survey's points) was refused with a list of formats that named
    // neither the file nor where .xyz goes; the Geophysics tab reads it (a column picker). Handed to that tab's drop import, as lidar goes to Maps.
    const xyzFiles = grouped.files.filter((f) => /\.xyz$/i.test(f.name));
    if (xyzFiles.length) {
      const said = notice("{names}: XYZ point files are read on the Geophysics tab, which opens them now.", { names: fileNames(xyzFiles) });
      advised.push(said);
      later.push({ module: "geophysics", action: "geophysics-drop", payload: { files: xyzFiles }, files: xyzFiles, where: tr("Geophysics"), said: new Map([[said, xyzFiles]]) });
    }
    // TASKS.csv #5700 — one tab takes the screen (the last): what the others' notices say follows, with a table or without
    const takes = later[later.length - 1];
    let extra = 0; // notices beyond one per group, for the skipped count below
    for (const x of later) for (const [said, list] of x.said) {
      const at = advised.indexOf(said), n = x.opens || list.length;
      if (waits) {
        advised[at] = notice("{names}: waiting until this import is done.", { names: fileNames(list.slice(0, n)) });
        if (n < list.length) { advised.push(dropAgain(list.slice(n), x.where)); extra++; }
      } else if (x !== takes) advised[at] = dropAgain(list, x.where);
    }
    if (!waits && takes) { goToModule(takes.module); requestModuleAction(takes.action, takes.payload); }
    if (advised.length) setNotices((p) => [...p, ...advised]);
    const skipped = grouped.files.length - files.length - direct.length - (advised.length - extra) - voFiles.length - omfFiles.length /* #3895 */ - lonLatFiles.length /* #4127 */ - voSide.size /* #2632 */ - leapfrogN /* #1991: the Leapfrog meshes went to the solid import; #4078: counted as sent */ - dtmStrN /* #4620: read with their .dtm */ - Math.max(0, invFiles.length - 1) /* #4078: one notice for the .inv files */ - Math.max(0, vsNames.length - 1) /* #1992 */ - Math.max(0, ediNames.length - 1) /* #1989: one notice for all of them */ - Math.max(0, lidarNames.length - 1) /* #1994 */ - Math.max(0, xyzFiles.length - 1) /* #3212 */ - sideInFiles /* #2901: read with their raster */ - ubcPairedN /* #3738 */ + grouped.unmatched.length;
    // TASKS.csv #3738 — the skipped files are NAMED ('1 unrecognized file(s) skipped' said nothing a person could act on)
    const handledName = (f) => files.includes(f) || direct.includes(f) || lonLatFiles.includes(f) || voFiles.includes(f) || voSide.has(f.name) || /\.(msh|vs|edi|la[sz]|xyz|omf)$/i.test(f.name) || sideUsed.has(f) || ubcPaired.has(f) || meshAdvised.has(f) || invFiles.includes(f) || loneNamed.has(f) /* #4078 */ || (dtmDropped && /\.str$/i.test(f.name)) /* #4620 */ || !!unreadableFormatAdvice(f.name);
    const skippedNames = [...grouped.files.filter((f) => !handledName(f)), ...grouped.unmatched].map((f) => f.name);
    { // TASKS.csv #3737 — a skipped file that reads as a text table (.sur, .tx ...) is named as one, with the way in
      const tableLike = [];
      for (const f of grouped.files.filter((x) => !handledName(x) && !/\.(csv|tsv|xlsx|zip|shp|gpkg|kml|kmz|las|tiff?|gxf|grd|dxf|obj|ts|gp|pl|str)$/i.test(x.name))) { try { if (looksLikeTextTable(await f.slice(0, 4000).text())) tableLike.push(f.name); } catch { /* unreadable: left as skipped */ } }
      if (tableLike.length) setNotices((p) => [...p, asFailure(notice("{names}: looks like a text table. Rename it to .csv (comma, tab, semicolon or space separated) to import it here.", { names: tableLike.slice(0, 4).join(", ") + (tableLike.length > 4 ? " …" : "") }))]);
    }
    const skippedNotice = () => (skippedNames.length ? asFailure(notice("{skipped} unrecognized file(s) skipped: {names}.", { skipped: skippedNames.length, names: skippedNames.slice(0, 4).join(", ") + (skippedNames.length > 4 ? " …" : "") })) : asFailure(notice("{skipped} unrecognized file(s) skipped.", { skipped })));
    if (!files.length) {
      if (!direct.length && !advised.length && !mshCount && !voFiles.length && !omfFiles.length && !lonLatFiles.length) setNotices((p) => [...p, asFailure(notice("Not imported from this drop: {names}. Dropped here, StrixViewer reads .csv, .xlsx, .zip (shapefile), .shp, .gpkg, .kml / .kmz, .las logs, GeoTIFF / .gxf / .grd grids and .dxf / .obj files and Open Mining Format (.omf); point surveys (.xyz) open on the Geophysics tab.", { names: grouped.files.slice(0, 4).map((f) => f.name).join(", ") + (grouped.files.length > 4 ? " …" : "") }))]); // #3212 — the file named; an info, not a red notice left on screen
      else if (skipped) setNotices((p) => [...p, skippedNotice()]);
      return;
    }
    if (skipped) setNotices((p) => [...p, skippedNotice()]);
    // TASKS.csv #605 — an Excel workbook becomes one CSV per non-empty sheet ("Book - Sheet.csv"), queued like
    // dropped CSVs: same detection (the sheet name is the hint), same dialogs.
    if (files.some((f) => isXlsxName(f.name))) {
      const expanded = [];
      for (const f of files) {
        if (!isXlsxName(f.name)) { expanded.push(f); continue; }
        try {
          const { xlsxToCsvFilesAsync, mergedNote } = await import("../../lib/xlsx.js"); // #552; in a worker: #1671
          const sheets = await xlsxToCsvFilesAsync(new Uint8Array(await f.arrayBuffer()), f.name);
          setNotices((p) => [...p, notice("{name}: {sheets} sheet(s) with data — {v}. Each is imported like a CSV.", { name: f.name, sheets: sheets.length, v: sheets.map((s) => `${s.sheet} (${s.rows})`).join(", ") })]);
          gone.expect?.(sheets.length - 1);
          sheets.forEach((s) => expanded.push(sheetFile(s))); // #4162 — the key is the name, the workbook and sheet are what is shown
          { const m = sheets.find((x) => x.merged)?.merged; const mn = m ? mergedNote(m) : ""; if (mn) setNotices((p) => [...p, `${f.name}: ${mn}`]); } // TASKS.csv #4146 — the hole sheets read as one table, the QAQC / statistics sheets left out
        } catch (err) { setNotices((p) => [...p, readFailure([{ file: f, error: err }])]); }
      }
      files = expanded;
      if (!files.length) { handOverTabs(later, false); return; }
    }
    if (gone()) return; // #5436
    if (alone) { if (files.length > 1) as = undefined; else if (as === "assays") { importAsAssays(files[0]); return; } } // #6080
    if (files.length === 1 && !window.gsWatched?.delete(files[0].name) && !later.length /* #5694: the queue says when its window closed */) { openImportModal(files[0], as); return; } // #5232 phase 5: a watched survey file takes the queue's own path (auto-detect, ask only when unsure)
    // TASKS.csv #229 — ignore a second drop-queue start while one is still draining (see
    // importActiveRef's own comment above processImportQueue) instead of stomping the in-flight queue.
    if (importActiveRef.current && importQueueRef.current.gone?.(true)) dropQueue(); // #5436 — a queue left by another project
    if (importActiveRef.current) { setNotices((p) => [...p, asFailure(notice("Already importing a previous drop — please wait for it to finish before dropping more files."))]); return; }
    importActiveRef.current = true;
    batchRowsRef.current = new WeakSet(); // #605
    if (files.length > 1) setNotices((p) => [...p, notice("Importing {files} files — auto-detecting each one, will ask when unsure…", { files: files.length })]);
    importQueueTotalRef.current = files.length;
    if (queueLogRef) queueLogRef.current = []; // #3071 — a drop's files are summed up at its end (a sample project says its own)
    importQueueRef.current = Object.assign(await orderImportFiles(files), { gone, drop: dropQueue, later: later.length ? later : null, as }); // #600: collars, then surveys, then the rest; gone, drop: #5436
    processImportQueue();
  };

  // TASKS.csv #293 — "Load sample project" from the empty 3D View. The single highest-leverage
  // onboarding fix from the UX review: sample_data/ is now actually shipped in the installer (see
  // package.json's build.extraResources and main.js's sample-data-path handler), and this is the
  // in-app path to it, so a first-time user with no data of their own has something to look at
  // within one click instead of an empty grid.
  //
  // Deliberately reuses the multi-file drag-and-drop queue verbatim (importQueueRef +
  // processImportQueue) rather than a bespoke loader — the files are turned into real File objects
  // by loadSampleFiles(), so every confidence check, column guess and notice behaves exactly as if
  // the user had dragged these same CSVs onto the viewport. assay_wide.csv is intentionally NOT in
  // this list: assays belong to the Geochem module's own import path (looksLikeAssay would just
  // reject it here with a notice). Since TASKS.csv #1124 the caller loads them (lib/sampleHarry.js).
  // TASKS.csv #637 — two bundled sample projects; Woodjam's assays / ZTEM model / IP lines are loaded by the caller
  // (lib/sampleWoodjam.js) — only the drillhole tables go through this queue.
  const SAMPLES = {
    harry: {
      dir: "harry_property", epsg: 3156, crs: "NAD83(CSRS) / UTM zone 9N",
      files: ["collars.csv", "litho.csv", "alt.csv", "vein.csv", "mnlgy.csv", "geotech.csv", "magsusc.csv", "structure.csv"],
      notice: "Loading the Harry property sample project — 37 real drillholes from BC's public ARIS database (report #37584), with the interval layers synthesized around the real assay anomalies. See sample_data/harry_property/README.md for exactly what's real vs. synthetic. Their assays (assay_wide.csv) are loaded into the Geochem tab too.",
      // TASKS.csv #3100 — a copy downloaded from the BCGS drillhole database has the real tables only (the synthesized layers cannot be made again)
      optional: ["alt.csv", "vein.csv", "mnlgy.csv", "geotech.csv", "magsusc.csv", "structure.csv"],
      noticeDownloaded: "Loading the Harry property sample project — 37 real drillholes of BC assessment report #37584, downloaded from the BC Geological Survey's drillhole database: collars, lithology and assays (into the Geochem tab too). The interval layers synthesized in GeoStrix's own copy are not part of a download.",
    },
    woodjam: {
      dir: "woodjam", epsg: 26910, crs: "NAD83 / UTM zone 10N",
      files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "vein.csv", "mnlgy.csv", "geotech.csv", "magsusc.csv", "sg.csv", "structure.csv"],
      notice: "Loading the Woodjam sample project — 19 diamond drillholes from 2023 with their real logs, gyro surveys, oriented structures and assays, plus the 2023 IP lines and ZTEM 3D inversion, all from BC's public assessment report #41597. Nothing in it is synthesized (sample_data/woodjam/README.md).",
    },
    // TASKS.csv #1346 — ARIS 42807; its assays and rock / soil / stream samples are loaded by the caller (lib/sampleSilvertip.js)
    silvertip: {
      dir: "silvertip", epsg: 26909, crs: "NAD83 / UTM zone 9N",
      files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "breccia.csv", "vein.csv", "mnlgy.csv", "struct_zones.csv", "geotech.csv", "recovery.csv", "magsusc.csv", "structure.csv"],
      notice: "Loading the Silvertip sample project — 9 deep diamond drillholes from 2024 (to 1,323 m) with their logs, surveys, oriented structures and assays, plus 168 rock, 282 soil and 156 stream-sediment samples, all from BC's public assessment report #42807. Nothing in it is synthesized (sample_data/silvertip/README.md).",
    },
    // TASKS.csv #2168 — WAMEX report A87304 (Western Australia, CC BY 4.0); its assays and gamma log are loaded by the caller (lib/sampleWaUranium.js)
    wa_uranium: {
      dir: "wa_uranium", epsg: 28351, crs: "GDA94 / MGA zone 51",
      files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "weath.csv"], // weath.csv: TASKS.csv #2342 — the oxidation state as Weathering
      notice: "Loading the Western Australian palaeochannel-uranium sample project — 430 aircore and diamond drillholes from 2009-2010 with their lithology and alteration logs, multi-element assays and a downhole gamma / eU3O8 log, from the State's open-file WAMEX drillhole database (report A87304, CC BY 4.0). Nothing in it is synthesized (sample_data/wa_uranium/README.md).",
    },
    // TASKS.csv #3107 — its assays and other parts are loaded by the caller (lib/sampleWa.js)
    wa_iron: {
      dir: "wa_iron", epsg: 28350, crs: "GDA94 / MGA zone 50",
      files: ["collars.csv", "survey.csv", "litho.csv"],
      notice: "WA bedded iron (WAMEX report A119232): 147 shallow holes from 2018 on one block of a flat-lying iron deposit under cover, with strand logs, XRF assays, downhole density, gamma and magnetic-susceptibility logs, and Geoscience Australia's magnetic grid over it — nothing synthesized.",
    },
    // TASKS.csv #3107 — its assays and other parts are loaded by the caller (lib/sampleWa.js)
    wa_lead_zinc: {
      dir: "wa_lead_zinc", epsg: 28352, crs: "GDA94 / MGA zone 52",
      files: ["collars.csv", "survey.csv", "litho.csv", "weath.csv", "sg.csv"],
      notice: "WA lead-silver-zinc (WAMEX report A91581): 99 shallow holes from 2010 on a carbonate-hosted deposit in the east Kimberley, with lithology, weathering, assays and specific gravity — nothing synthesized.",
    },
    // TASKS.csv #3107 — its assays and other parts are loaded by the caller (lib/sampleWa.js)
    wa_zinc_copper: {
      dir: "wa_zinc_copper", epsg: 28350, crs: "GDA94 / MGA zone 50",
      files: ["collars.csv", "survey.csv", "litho.csv", "weath.csv", "alt.csv", "mnlgy.csv"],
      notice: "WA zinc-copper (WAMEX report A77713): 32 holes from 2007 on sulphide prospects in felsic volcanic rocks of the east Pilbara, with logs and assays, and 157 soil and 46 stream-sediment samples — nothing synthesized.",
      heightNote: "The company's collar RLs (stated as AHD) sit about 15-25 m below the public terrain; the source does not say why.", // TASKS.csv #3884 — the RLs are the company's, untouched
    },
    // TASKS.csv #3107 — its assays and other parts are loaded by the caller (lib/sampleWa.js)
    wa_gold: {
      dir: "wa_gold", epsg: 28351, crs: "GDA94 / MGA zone 51",
      files: ["collars.csv", "survey.csv", "litho.csv", "weath.csv", "alt.csv", "vein.csv", "structure.csv"],
      notice: "WA lode gold (WAMEX report A122506): 66 inclined holes from 2018-2019 on a gold prospect east of Kalgoorlie, with lithology, alteration, veining, oriented structures and 14,664 gold assays — nothing synthesized.",
    },
    // TASKS.csv #5457 — WAMEX report A124711, underground: upholes keep positive dips; the azimuth_true column is turned to grid north
    wa_wallaby: {
      dir: "wa_wallaby", epsg: 28351, crs: "GDA94 / MGA zone 51",
      files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "mnlgy.csv", "geotech.csv", "structure.csv"],
      notice: sampleSource("wa_wallaby"),
      dipsStated: ["survey.csv"],
    },
    // TASKS.csv #3496 — Fireweed Metals' Macpass drilling (Yukon), used with their permission; its assays are loaded by the caller (lib/sampleWa.js); credit: shown as its own notice
    yk_macpass: {
      dir: "yk_macpass", epsg: 26909, crs: "NAD83 / UTM zone 9N",
      files: ["collars.csv", "survey.csv", "sg.csv"], // sg.csv: the bulk density as the Specific gravity layer, with Method, Comment and the low-recovery flag as fields
      notice: "Macpass (Fireweed Metals Corp., Yukon): 559 holes drilled 1952-2023 on a zinc-lead-silver prospect, with down-hole surveys, 32,546 sampled intervals (Ag, Pb, Zn) and their bulk density — nothing synthesized.",
      credit: MACPASS_CREDIT,
      dipsStated: ["survey.csv"], // 19 up-hole stations of 10 underground holes: positive dips, negative = down everywhere else
    },
    // TASKS.csv #3107 — its geology, measurements and terrain are loaded by the caller (lib/sampleRegional.js)
    qc_rouyn_noranda: {
      dir: "qc_rouyn_noranda", epsg: 26917, crs: "NAD83 / UTM zone 17N",
      files: ["collars.csv", "survey.csv", "litho.csv"],
      notice: "Rouyn-Noranda (Quebec's SIGEOM, CC BY 4.0): the geology, 299 structural measurements and 280 historical drillholes with rock logs of a 7 km block of the Abitibi, on a terrain, inside the Blake River gravity sample — nothing synthesized.",
    },
    // TASKS.csv #2006 — a research dataset on a LOCAL grid (no CRS): the project keeps it as a local grid; its assays are loaded by the caller (lib/sampleWa.js)
    geomet: {
      dir: "geomet", localGrid: "GeoMet local mine grid", files: ["collars.csv", "survey.csv"],
      notice: "GeoMet (IMPA, UFMG and Vale S.A., CC BY 4.0): 118 inclined holes with 1,999 assays of 18 elements. The source has no collars or surveys: the collars and traces are RECONSTRUCTED from the samples' X, Y and Z (a hole's first sample is its collar, the hole runs in straight lines between samples) and the intervals are an assumption. The coordinates are a local grid with no coordinate system: there is no map backdrop and nothing to reproject.",
    },
    // TASKS.csv #3107 — its assays and other parts are loaded by the caller (lib/sampleWa.js)
    qld_century: {
      dir: "qld_century", epsg: 7854, crs: "GDA2020 / MGA zone 54",
      files: ["collars.csv", "survey.csv", "litho.csv"],
      notice: "Century (Geological Survey of Queensland, CC BY 4.0): 37 holes from 1992 on a shale-hosted zinc-lead-silver deposit, with lithology and assays, 730 soil samples and Geoscience Australia's magnetic grid — nothing synthesized.",
    },
    // TASKS.csv #4056 / #4094 — the five Geoscience Queensland open-file samples (CC BY 4.0); their assays and surface samples are loaded by the caller (lib/sampleWa.js)
    gsq_cloncurry: { dir: "gsq_cloncurry", azStated: ["survey.csv"], epsg: 28354, crs: "GDA94 / MGA zone 54", files: ["collars.csv", "survey.csv", "litho.csv", "magsus.csv", "sg.csv", "structure.csv"], notice: sampleSource("gsq_cloncurry") },
    gsq_carbo_creek: { dir: "gsq_carbo_creek", azStated: ["survey.csv"], epsg: 28354, crs: "GDA94 / MGA zone 54", files: ["collars.csv", "survey.csv", "litho.csv", "weath.csv", "veins.csv", "mineralisation.csv", "struct_zones.csv", "magsus.csv"], notice: sampleSource("gsq_carbo_creek") },
    gsq_altia_south: { dir: "gsq_altia_south", azStated: ["survey.csv"], epsg: 28354, crs: "GDA94 / MGA zone 54", files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "veins.csv", "sulphides.csv", "magsus.csv"], notice: sampleSource("gsq_altia_south") },
    gsq_black_mountain: { dir: "gsq_black_mountain", epsg: 20255, crs: "AGD66 / AMG zone 55", files: ["collars.csv", "survey.csv", "litho.csv"], notice: sampleSource("gsq_black_mountain") },
    gsq_edinburgh_park: { dir: "gsq_edinburgh_park", azStated: ["survey.csv"], epsg: 28355, crs: "GDA94 / MGA zone 55", files: ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "veins.csv", "magsus.csv"], notice: sampleSource("gsq_edinburgh_park") },
  };
  const loadSampleProject = async (which = "harry") => {
    if (sampleLoading || importActiveRef.current) return false;
    const S = SAMPLES[which] || SAMPLES.harry;
    setSampleLoading(true);
    try {
      const files = await loadSampleFiles(S.dir, S.files, { optional: S.optional || [] }); // optional: #3100
      for (const f of files) { SAMPLE_FILES.add(f); /* #4153 */ if (S.dipsStated?.includes(f.name)) STATED_DIPS.add(f); /* #3496 */ if (S.azStated?.includes(f.name)) STATED_AZ.add(f); /* #4094 */ }
      if (hasLithology(files.map((f) => f.name))) sampleLithOnly.begin(); // TASKS.csv #4039 — a sample with a lithology log opens showing Lithology only; the other layers load hidden (ended with its queue)
      const downloaded = S.noticeDownloaded && (await sampleStatus())[which] === "downloaded"; // #3100
      // TASKS.csv #617 — the sample's CRS is known: set it when the project's CRS was never chosen, instead of
      // stopping on #615's "which CRS are these collars in?" dialog
      const live = importStateRef.current;
      if (S.localGrid) { // TASKS.csv #2006 — a sample with no coordinate system: a local grid, so the CRS question is not asked and no reprojection is offered
        if (live.project?.crsSet === false && !live.project?.localGrid && live.setLocalGrid) {
          live.setLocalGrid(S.localGrid);
          importStateRef.current = { ...live, project: { ...live.project, localGrid: { name: S.localGrid } } };
          setNotices((p) => [...p, notice("This sample's coordinates are a local grid with no coordinate system: the project keeps them as a local grid ({name}).", { name: S.localGrid })]);
        }
      } else if (live.project?.crsSet === false && live.setEpsg) {
        live.setEpsg(S.epsg);
        importStateRef.current = { ...live, project: { ...live.project, epsg: S.epsg, crsSet: true } };
        setNotices((p) => [...p, notice("Project CRS set to {crs} (EPSG:{epsg}), the sample project's coordinate system.", { crs: S.crs, epsg: S.epsg })]);
      } else if (live.project?.epsg && Number(live.project.epsg) !== S.epsg) {
        setNotices((p) => [...p, notice("The sample project's coordinates are EPSG:{epsg} ({crs}), but this project is EPSG:{epsg2}: the holes will not line up with anything else in it. Load the sample into a new project.", { epsg: S.epsg, crs: S.crs, epsg2: live.project.epsg })]);
      }
      setNotices((p) => [...p, notice(downloaded ? S.noticeDownloaded : S.notice), ...(S.heightNote ? [notice(S.heightNote)] : []), ...(S.credit ? [S.credit] : [])]); // #786; credit: #3496 — the data owner's own words, not translated — the two SAMPLES notices are in the dictionaries; downloaded: #3100
      importActiveRef.current = true;
      batchRowsRef.current = new WeakSet(); // #605
      importQueueTotalRef.current = files.length;
      importQueueRef.current = Object.assign(files, { gone: startBatch(), drop: dropQueue }); // #5436
      importQueueRef.current.gone.expect?.(files.length);
      processImportQueue();
      return true;
    } catch (err) {
      sampleLithOnly.end(); // #4039
      setNotices((p) => [...p, describeError({ what: tr("Couldn't load the sample project."), next: tr("Try again."), details: { message: err.message } })]);
      return false;
    } finally {
      setSampleLoading(false);
    }
  };

  // #1649 — for the dialog: what importing this file as its CURRENT type would replace
  const importOverlap = (m) => (m ? layerOverlap(m.target, m.mapping, m.allRows || [], m.fileName) : null);
  // TASKS.csv #1963 — Matt: "the option on the 3d view to reload the imported layers from the database ... a reload data button.
  // That way I don't have to search for the schema in the database and load it again." Every recorded import is pulled again
  // through its saved profile (the live connection, or a new one: a remembered password connects without asking, #621) and
  // committed through the same dialog choices; assay tables go back through Geochem's commit. Says what each table gave.
  const reloadDbImports = async () => {
    const recs = dbImports || [];
    for (const rec of recs) await loadPerMineral(rec.target); // #3205 — a per-mineral import reloads as one
    if (!recs.length) { setNotices((p) => [...p, notice("Nothing to reload: no layer of this project was imported from a database yet (Browser panel > a database table, or Database on the ribbon).")]); return; }
    if (!connectDb) return;
    const lines = [];
    let assayRecs = 0;
    const gone = startBatch(); // #5436 — every record goes into the project the reload was asked in
    for (const rec of recs) {
      if (gone()) return;
      const src = rec.dbSource || {};
      const label = `${src.schema ? `${src.schema}.` : ""}${src.table}`;
      const profile = (dbConnections || []).find((p) => p.name === src.profile);
      if (!profile) { lines.push(tr("{table}: the connection profile \"{name}\" is not on this computer (Database > connect with that name, or reimport).", { table: label, name: src.profile })); continue; }
      const con = await connectDb(profile);
      if (gone()) return;
      if (!con.ok) { lines.push(`${label}: ${con.error || tr("could not connect")}`); continue; }
      setTaskProgress?.({ label: tr("Reloading {table}", { table: label }), pct: 5 });
      const pulled = await pullAllRows({ liveId: con.id, engine: profile.engine || "postgres", schema: src.schema, table: src.table, limit: src.limit, setTaskProgress, label: tr("Reloading {table}", { table: label }) });
      setTaskProgress?.(null);
      if (gone()) return;
      if (!pulled.ok) { lines.push(`${label}: ${pulled.error}`); continue; }
      if (!pulled.rows.length) { lines.push(tr("{table}: the table is empty now; its rows were left as they were.", { table: label })); continue; }
      if (rec.target === "assays") {
        assayRecs++;
        requestModuleAction("reload-assay-rows", { saved: rec.choices, rows: pulled.rows, headers: pulled.fields, dbSource: src });
        lines.push(tr("{table} → assays: {n} row(s) pulled, committed through Geochem's assay import with the saved elements and options.", { table: label, n: pulled.rows.length.toLocaleString() }));
        continue;
      }
      // #5409 — a custom layer changed since its import (a hole renamed or removed) is replaced only on a yes
      const mine = dbLayersOf(importStateRef.current.customLayers, rec);
      const edited = mine.filter((l) => l.fromDb.stamp !== dbStamp(l.rows));
      const replace = !edited.length || await askConfirm(tr("{name}: replace your edits?", { name: edited.map((l) => l.name).join(", ") }));
      if (gone()) return;
      if (!replace) { lines.push(`${label}: ${tr("Nothing was imported.")}`); continue; }
      const report = {};
      const data = await prepared({ ...rec.choices, target: rec.target, fileName: rec.fileName, allRows: pulled.rows, headers: pulled.fields, unseen: true, dbSource: src, reload: report }); // #5406
      if (gone()) return;
      if (!data) { lines.push(`${label}: ${tr("Nothing was imported.")}`); continue; }
      const ok = await commitImportData(data);
      if (ok === null) return; // #5435 taken down: the reload was the last project's
      lines.push(ok === false
        ? tr("{table} → {target}: the saved column mapping no longer fits the table (a column was renamed?) — reimport it once from the Browser panel.", { table: label, target: rec.target })
        : tr(rec.pulled > pulled.rows.length ? "{table} → {target}: {n} row(s) pulled{v} (the last pull had {before}){v2}." : "{table} → {target}: {n} row(s) pulled{v}{v2}.", // #5770
          { table: label, target: rec.target, n: pulled.rows.length.toLocaleString(), v: pulled.truncated ? tr(", the first {k} of {total}", { k: pulled.rows.length.toLocaleString(), total: pulled.total.toLocaleString() }) : "", before: rec.pulled?.toLocaleString(), v2: report.changedHoles != null ? tr("; {changed} existing hole(s) took the database's values, {fresh} new", { changed: report.changedHoles, fresh: report.newHoles }) : "" }));
    }
    if (assayRecs) goToModule("geochem");
    setNotices((p) => [...p, notice("Reloaded from the database: {lines}", { lines: lines.join(" · ") })]);
  };

  // cancelImport (#2660) is the hook's own: it reads the hook's drop-origin ref
  return { commitImport, handleDrop, importAsMapLayer, importAsAssays, importPicked, importBrowserFile, importOverlap, layerPicker, loadSampleProject, openImportFromRows, openImportModal, processImportQueue, sampleLoading, setLayerPicker, reloadDbImports };
}
