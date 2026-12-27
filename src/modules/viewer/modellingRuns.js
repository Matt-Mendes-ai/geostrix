// TASKS.csv #697 — the modelling run functions, moved out of useModelling.js so their ~45 kB loads on the first
// model run instead of at startup. Bodies unchanged: each run reads the context snapshot it was started with
// (exactly what the old useCallback closures saw), and mcRef is the hook's live ref (#599).
import * as THREE from "three";
import { inputsElsewhere, oldInputsLine } from "../../lib/oldInputs.js"; // TASKS.csv #5401
import { layerStamp } from "../../lib/layerStamp.js"; // TASKS.csv #2388
import { unitSourceRows } from "../../lib/unitSource.js"; // TASKS.csv #5278
import { assayStamp } from "../../lib/assayStamp.js"; // TASKS.csv #3686
import { rowsByHole, holeRowsOfCodes, firstFromByHole } from "../../lib/rowsByHole.js"; // TASKS.csv #2906; holeRowsOfCodes / firstFromByHole: #3387
import { isNotRecorded } from "../../lib/notRecorded.js"; // TASKS.csv #3267
import { interbeds, planeDipDeg, planeMisfitM, looksLikeFlatPile, runsLieFlat } from "../../lib/pileTops.js"; // TASKS.csv #2927; #3262; #3263
import { stackCellCheck, medianStackThickness } from "../../lib/stackResolution.js"; // TASKS.csv #2905; medianStackThickness: #2922
import { suspectElevationIds } from "../../lib/collarElevationTrust.js"; // TASKS.csv #2918 (the #3004 rule)
import { invalidCounts, columnsText, nothingLeftParts } from "../../lib/modellingNothingLeft.js"; // TASKS.csv #4024
import { estimateOrientationFromPoints } from "../../lib/viewer/contactOrientation.js"; // TASKS.csv #3766 — a least-spread plane, out of ViewerModule
import { trendRatioText, trendBasis, trendScales } from "../../lib/trend.js"; // TASKS.csv #2423; basis / scales: #3062
import { flatSearchTrend } from "../../lib/estimationShape.js"; // TASKS.csv #3062
import { trendCellM, trendCellText } from "../../lib/trendCell.js"; // TASKS.csv #3010
import { limitCutText } from "../../lib/shellWithheld.js"; // TASKS.csv #5721
import { trendBodyReach } from "../../lib/trendBodyReach.js"; // TASKS.csv #2780
import { buildMeshQuery } from "../../lib/meshQuery.js"; // TASKS.csv #2376
import { modelGround, boxTallerThanDrilling, groundAtInFrame } from "../../lib/modelGround.js"; // TASKS.csv #2470; groundAtInFrame: #2634
import { roundVolume } from "../../lib/volumeCheck.js"; // TASKS.csv #2530
import { taskSlot, rampProgress } from "../../lib/taskSlot.js"; // TASKS.csv #2379; rampProgress: #2383
import { landed, isProjectGone, noJob } from "../../lib/projectJobs.js"; // TASKS.csv #3953 — a run delivers only into the project it started in
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5340
import { stackOrderFromHoles, stackRepeats } from "../../lib/stackOrderFromHoles.js"; // TASKS.csv #2382; repeats: #2532
import { foldedLayers } from "../../lib/foldedLayers.js"; // TASKS.csv #5244
import { foldAxis } from "../../lib/foldTrend.js"; // TASKS.csv #5251
import { setFoldOffer, nextFoldOffer } from "../../lib/viewer/foldOffer.js";
import { runOwner, landAway, asShown, OWN_SURFACE_TYPES } from "../../lib/interpretations.js"; // TASKS.csv #5322
import { stackRerunHide, hideForRun, showHiddenBy } from "../../lib/viewer/stackRerun.js"; // TASKS.csv #5253 // TASKS.csv #5251, #5252
import { isOverturnedValue } from "../../lib/layers.js"; // TASKS.csv #5244
import { rockWithoutRows, unloggedDrilling } from "../../lib/unloggedGaps.js"; // TASKS.csv #2380
import { stackOrderAtHoles } from "../../lib/stackOrderAtHoles.js"; // TASKS.csv #2376
import { intensityRank, INTENSITY_SCALE } from "../../lib/intensityVocab.js"; // TASKS.csv #2230
import { baselineNotice, oneHoleDipNotice } from "../../lib/modelCheckBaseline.js"; // TASKS.csv #1687
import { desurveyHole } from "../../lib/desurvey.js";
import { missOverHalfCell, restrictRowsToHoles, checkedHoleCount } from "../../lib/modelArea.js"; // TASKS.csv #1546; restrictRowsToHoles, checkedHoleCount: #2059
import { sanitizeMesh } from "../../lib/meshSanitize.js";
import { niceNumber } from "../../lib/auto/autoCommon.js"; // TASKS.csv #3876
import { checkAgainstLogs, unitVolumes, resampleWarpedBlock, capBlockAtGround, modelledAsTally /* #3262 */ } from "../../lib/modelCheck.js";
import { problemReportInfo } from "../../lib/desktop.js"; // problemReportInfo: #3215 (the total memory)
import { pythonImplicitModel } from "../../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { makeRng, perturbPoints, perturbOrientation, pointsToMeshDistance, spreadSummary, spreadColor, SPREAD_NOT_REPRODUCED } from "../../lib/surfaceSpread.js";
import { colorForLithology, colorForAlteration, colorForStructure, minMax, roleForLithology, groupMcodeRole } from "../../lib/layers.js";
import { computeMeshVolume } from "../../lib/volumetrics.js";
import { MAX_BLOCKS, SUPPORT_COLORS, NUMERIC_CELL_DEFAULT, gradeShellBudgetNote, shellBudgetsFor } from "../../lib/estimationMeta.js"; // shellBudgetsFor: #3581 // gradeShellBudgetNote: #2223 // NUMERIC_CELL_DEFAULT: #1416; // budget: #625 // #552 — the estimator itself loads in the run functions
import { compositeDownhole, rawSampleIntervals, capAudit, capAuditText, gradeUnitLabel, resolvedSegments } from "../../lib/geochem.js"; // capAudit: #533; rawSampleIntervals: #571; resolvedSegments: #2634
import { assayIndicatorInGaps } from "../../lib/assayInGaps.js"; // TASKS.csv #2634
import { excludeQAQC } from "../../lib/qaqc.js";
import { belowDetection, MOSTLY_BELOW } from "../../lib/floorShare.js";
import { belowCutoffText } from "../../lib/belowDetectionText.js"; // TASKS.csv #4215 — a shell at the detection limit
import { errorNotice, notice, appendNotice, infoNotice, withCode, asFailure } from "../../lib/notices.js"; // infoNotice: #2047; withCode: #4034; describeError: #5214
import { describeError, runFailure } from "../../lib/describeError.js"; // TASKS.csv #5287 (lazy-only since #5214): a run's failure, what failed, how to go on, the raw words behind More
import { outcropBeddingRows } from "../../lib/viewer/outcropBedding.js"; // TASKS.csv #5243
import { checkStackInputs, sameFieldOf, anyFix, isSingularError } from "../../lib/gempyInputCheck.js"; // TASKS.csv #3986
import { inputCheckNotice, singularCause } from "../../lib/gempyInputWords.js"; // TASKS.csv #3986
import { noCollarsNotice } from "../../lib/noCollars.js"; // TASKS.csv #1841 — what is waiting for collars
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import { filterBySearchSupport, anisoWarpPoint, invScales, anisoWarpDirection, medianCollarSpacing, autoHaloParams, autoBodyParams, bodyCellPastRuns, seamCells /* #2384 */, mergedRuns, splitIntervalForSampling, spatialClusters } from "../../lib/viewer/geomathModelling.js"; // TASKS.csv #3590
import { intervalEndIndex, intervalStartIndex, upperContactOf, mergeTouchingIntervals, depthIndexAt } from "../../lib/viewer/intervals.js";
import { codedRuns, topsForCode, codeInfo, withPileOrder, effectiveCode, inTargetUnit, startsBelowNonUnit, startsBelowOverburden, overburdenBases, collarCover, isLeftOutUnit, pileRank, runsUnderOlder, invertedTops } from "../../lib/modellingCodes.js"; // TASKS.csv #599; #1367; #1684; #3997
import { coverAdvice } from "../../lib/auto/autoUnits.js"; // TASKS.csv #3997
import { samplesInsideShell } from "../../lib/shellSupport.js"; // TASKS.csv #1735
import { clipMesh } from "../../lib/clipMesh.js";
import { sceneAboveGround, groundPastEdge } from "../../lib/cutAtGround.js"; // TASKS.csv #5292; groundPastEdge: #5295
import { holeCounts } from "../../lib/intervalBox.js"; // TASKS.csv #1337
import { thinStructurePicks } from "../../lib/viewer/orientationThin.js"; // TASKS.csv #765
import { autoReachM, orientationsNearContacts, contactFit, tooFewContacts, octreeCellM } from "../../lib/viewer/contactFit.js"; // TASKS.csv #1170, #1171; octreeCellM: #2624
import { contactCoverage } from "../../lib/contactCoverage.js"; // TASKS.csv #3152 — the contacts the cut mesh still covers
import { axisResolution, blockCellsM } from "../../lib/modelResolution.js"; // TASKS.csv #2624
import { faultFromIndex, surfacePackages, unitPackage, contactSurface, contactPackage, movePointsToUnconformities } from "../../lib/viewer/stackPackages.js"; // TASKS.csv #1309
import { makeEnsembleCounter, quantile, gridValuesToCells } from "../../lib/ensembleProbability.js"; // TASKS.csv #757
import { sequentialStops } from "../../lib/inversion.js"; // TASKS.csv #757
import { terrainGrid, unitRaster, mapAgreement } from "../../lib/predictedMap.js"; // TASKS.csv #758 // TASKS.csv #568
import { sectionGrid, pickSections, packUnits, sectionZRange } from "../../lib/modelSection.js"; // TASKS.csv #759
import { smoothClusteredSpec } from "../../lib/contactSmoothing.js"; // TASKS.csv #761
import { pickReport } from "../../lib/pickDiagnostics.js"; // TASKS.csv #762
import { fitToMap, orientationsNear, mapUnitColour, overlapNote } from "../../lib/mapFit.js"; // TASKS.csv #3989
import { gempyLimitCheck, mapContactStep, MAP_CONTACT_STEP_M, plainEngineError, thinForWork, gempyWork, GEMPY_WORK_BUDGET, gempyRate, recordGempyRate, gempyPeakGB, GEMPY_RAM_SHARE, GEMPY_ASSUMED_RAM_GB } from "../../lib/gempyLimits.js"; // TASKS.csv #3162
import { findOnTraceWorld, findOnTrace, traceOfHole /* #2931 */, interceptId, SOFT_NUGGET, MODEL_EXTENT_PAD_M, guessSurfaceType } from "../../lib/viewer/modelHelpers.js"; import { pointInDomain } from "../../lib/viewer/faultSide.js";
import { t as tr } from "../../lib/i18n.js"; // TASKS.csv #786
import { nextShellColour } from "../../lib/shellColour.js";
import { newShellColour } from "../../lib/gradeRamp.js"; // TASKS.csv #5706
import { capFieldAtGround, sumInsideShell } from "../../lib/groundCap.js"; // TASKS.csv #803; sumInsideShell: #3580 (a)
import { explicitInterfacePoints } from "../../lib/explicitUnits.js"; // TASKS.csv #867
import { pinchOutPoints } from "../../lib/pinchOut.js"; // TASKS.csv #1030
import { fisherStats } from "../../lib/stereonet.js"; // TASKS.csv #1066
import { captureInputs, implicitRequestRecord, withSolveFacts } from "../../lib/gempyInputs.js"; // TASKS.csv #1101; implicitRequestRecord: #2640
import { inversionCheck, FOLD_CONTACT_TYPES, meshMeanDipDeg, STEEP_DIP_DEG, FOLD_EXPLAIN, FOLD_EXPLAIN_FOLDED } from "../../lib/topology.js"; // TASKS.csv #2058 — the fold-back check in the run's own notice; the steep test and the one explanation: #3777
import { shellBudgetAdvice, sharePct } from "../../lib/shellBudget.js"; // TASKS.csv #2223
import { findNumericSource, sourceAssays, logPoints, unlogGrid } from "../../lib/numericSources.js"; // TASKS.csv #1741 — a log or a numeric layer field as the grade-shell source
import { askConfirm, askChoice } from "../../lib/confirmDialog.js"; // TASKS.csv #3957; askChoice: #3994
import { holesOrderPlan, movesText } from "../../lib/holesOrder.js"; // TASKS.csv #3994
import { setLastShellCells } from "../../lib/lastShellCells.js"; // TASKS.csv #3932 batch 3
import { spacingStep, unestimatedStep, noneInsideNotice } from "./runNextSteps.js"; // TASKS.csv #5217 B4
import { arrMin, arrMax } from "../../lib/arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
import { sheetPoints } from "../../lib/faultSheetPoints.js"; // TASKS.csv #5258
import { fig } from "../../lib/metreUnits.js"; // TASKS.csv #5334
import { veinMissM } from "../../lib/paneSteps.js"; // TASKS.csv #5586
import { volumeWithheld } from "../../lib/paneSteps.js"; // TASKS.csv #5540
import { extractMapContacts } from "../../lib/mapLayers.js"; // TASKS.csv #5924

// TASKS.csv #803 — the interpolated grid intersected with "below the terrain" (lib/groundCap.js), so a grade shell or
// alteration envelope that reaches the surface closes ON the ground instead of in the air. toReal: grid frame ->
// real (east, north, up) when the grid is anisotropy-warped. Returns { values, capped } (values unchanged when off).
// TASKS.csv #2634 — groundAt: (x, y) in the GRID's frame -> the ground in that frame (lib/modelGround.js groundAtInFrame), or null for no cut
function groundCappedGrid(grid, iso, groundAt, toReal = null) {
  if (!groundAt) return { values: grid.values, capped: 0 };
  return capFieldAtGround(grid.values, grid.nx, grid.ny, grid.nz, grid.origin, grid.cellSize, iso, groundAt, { toReal });
}

// TASKS.csv #2782 — the layer an envelope was built from, as saved in its provenance (project data: English)
const SOURCE_NAME = { litho: "Lithology", alt: "Alteration", vein: "Veins", weath: "Weathering" };
// the rasters a run makes, by their provenance (a rerun replaces its own): #758's predicted map, #3989's 'where it differs' overlay
const PREDICTED_TOOL = "GemPy implicit model evaluated on the terrain";
const DIFFER_TOOL = "Model from map: where the model's unit at the ground is not the mapped one";

// TASKS.csv #3082 (6) — three grade shells run with the same element, cutoff, trend and holes were all named alike in the list and in 'New version of':
// a name already in use gets the cell size, then a number
export function distinctShellName(label, taken, cellM = null) {
  const used = new Set(taken || []);
  if (!used.has(label)) return label;
  const withCells = Number.isFinite(cellM) && cellM > 0 ? `${label}, ${+Number(cellM).toFixed(2)} m cells` : label;
  if (!used.has(withCells)) return withCells;
  let n = 2;
  while (used.has(`${withCells} #${n}`)) n++;
  return `${withCells} #${n}`;
}
// TASKS.csv #2640 Stage 2 — a fitted record (lib/structFit.js recordWithFit) as the specs a model run takes: the run's frame (project less the
// record's origin), each surface '<name> (fitted)' (its meshName too, so a fault's offsets follow), its codes the original name, the hole ids and
// nuggets kept. Pure (exported for the test).
export function fittedModelSpecs(record) {
  const o = record?.origin || { x: 0, y: 0, z: 0 };
  const inRun = (p) => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z });
  const nameOf = (s) => s.meshName || s.name;
  const fitted = (n) => `${n} (fitted)`;
  return (record?.surfaces || []).map((s) => ({
    label: fitted(s.name || nameOf(s)), meshName: fitted(nameOf(s)), codes: [nameOf(s)],
    points: (s.points || []).map((p) => ({ ...inRun(p), ...(p.hole_id != null ? { hole_id: p.hole_id } : {}), ...(Number.isFinite(p.nugget) ? { nugget: p.nugget } : {}) })),
    orientations: (s.orientations || []).map((q) => ({ ...inRun(q), dip: q.dip, azimuth: q.azimuth })),
    ...(s.package != null ? { package: s.package } : {}),
    ...(s.fault ? { fault: true, type: "fault", color: colorForStructure("FLT"), ...(Array.isArray(s.offsets) ? { offsets: s.offsets.map(fitted) } : {}) } : { type: "stratigraphic_contact", color: colorForLithology(nameOf(s)) }),
  }));
}
export function createModellingRuns(ctx, mcRef) {
  const {
    activeInterceptSetRef,
    alterationCellSize,
    alterationSearchRadius,
    alterationReachLimit,
    trendWarp, // TASKS.csv #650 — (tool) => { enabled, basis, scales, params } from the trend that model uses
    apiToScene,
    assayElements,
    assays,
    unitLitho, unitField, // TASKS.csv #2378 — the Lithology rows with the unit from the chosen field (all holes), and that field
    customLayers, // TASKS.csv #1739 — a vein's logged angle to core axis may sit on a custom interval layer
    surfaceStructures, // TASKS.csv #5243 — outcrop structures (useModelling adds it)
    logValidRange, // TASKS.csv #3116 — the built-in logs' range / despike (useModelling adds it)
    clipToDomainBoundary,
    clipToTopo,
    limitToContacts, // TASKS.csv #1335
    contactReachM,
    collars,
    desurveyMethod,
    domains,
    excludedIntercepts,
    filterRowsByDomain,
    filterRowsBySearchEllipsoid,
    fitBox,
    getProjectToken,
    startProjectJob, // TASKS.csv #3953 (the store's, via useModelling)
    implicitGroupRef,
    implicitMeshesRef,
    implicitSurfacesRef, // TASKS.csv #5253 — the surfaces before a stack run, for hiding its earlier run's
    importStateRef,
    includeSectionContacts,
    explicitSurfaces, // TASKS.csv #811
    interceptInActiveSet,
    isSameProject,
    layers,
    modelArea, visibleHoles, // TASKS.csv #2059
    lithoGroups,
    modellingCodes, // TASKS.csv #599
    mapConstraint,
    mapContactWorldPoints,
    modelAbortControllerRef,
    modelDomainId,
    modelResolution,
    numericCapValue,
    numericCellSize,
    numericCellHeight, numericFlatReach, // TASKS.csv #3062
    numericMaxBlocks, // TASKS.csv #625
    setNumericBudgetHint, // TASKS.csv #625
    // setNumericCellSize: no longer written by a run (#3651: the box keeps the user's cell; the run's is said as numericBudgetHint.ranAt)
    numericCloseShell,
    numericCompositeLength,
    numericCutoff,
    numericIncludeQAQC,
    numericMethod,
    numericVariogram, // TASKS.csv #1015
    numericMinCoverage,
    numericMinHoles,
    numericPadding,
    numericSearchRadius,
    numericSymbol,
    numericUseComposites,
    orientTypes,
    originRef,
    thinPicks, thinWindowM, // TASKS.csv #765
    orientationReachM, // TASKS.csv #1170 — 0 = automatic
    smoothClusters, // TASKS.csv #761
    surfaceDetail, // TASKS.csv #766
    addVoxelModel, // TASKS.csv #757
    addRaster, mapLayers, rasters, removeRaster, // TASKS.csv #758
    addMapLayer, removeMapLayer, updateMapLayer, // TASKS.csv #5202 — the incrop lines; update: #5248
    updateRaster, // TASKS.csv #3989 — the 'where it differs' overlay shown or hidden from the fit card
    resolveLithoTarget,
    sceneToApi,
    searchEllipsoid,
    sections,
    setAlterationBusy,
    setImplicitBusy,
    setImplicitSurfaces: setImplicitSurfacesRaw, // #2535 — wrapped below
    setLastLithBlock,
    setLastImplicitRequest, // TASKS.csv #2640 — added by useModelling (the store's)
    setNotices,
    setNumericBusy,
    setTaskProgress,
    setVeinBusy,
    softIntercepts,
    stackFaults,
    stackFaultOffsets, // TASKS.csv #1054
    stackRelation,
    stackBreaks, // TASKS.csv #1309
    setStackUnits, // TASKS.csv #3994 — 'Use the holes' order' puts the stack in it
    structureRowsToOrientations,
    surfaceOrientationsNear,
    survey,
    terrainForClipRef,
    tracesRef,
    veinCellSize,
    veinDip,
    veinDipDir,
    veinSearchRadius,
  } = ctx;
  // TASKS.csv #2535 (review #2486) — every surface a run adds records which holes fed it in its Parameters used (the grade shell's did, #2059)
  const areaParam = () => (modelArea === "checked" ? (() => { const a = checkedHoleCount(ctx.collars || [], visibleHoles); return `holes checked in the Holes list (${a.checked} of ${a.all})`; })() : "whole property");
  const setImplicitSurfaces = (u) => setImplicitSurfacesRaw((prev) => { const next = typeof u === "function" ? u(prev) : u; const had = new Set(prev || []); return (next || []).map((sf) => (had.has(sf) || !sf?.params || sf.params.modelArea ? sf : { ...sf, params: { ...sf.params, modelArea: areaParam() } })); });
  const ownTask = (label) => taskSlot(setTaskProgress, label); // TASKS.csv #2379 — a short tool never covers a cancellable run's progress
  // TASKS.csv #3953 — every run is a job of the project it started in: `await landed(job)` right before it changes the scene or the project; false
  // = its project was closed or replaced (cancelled, and the store said so), so the run stops; its project in another tab: it waits for that tab
  const beginJob = (label, cancel) => (startProjectJob ? startProjectJob({ label, cancel }) : noJob(label));
  // TASKS.csv #3963 — a notice a run pushes BEFORE its job lands (after an await, maybe another project is shown by then) goes to the tab of its own project: the shown
  // tab's list when it is that one, that tab's stash when it is open in another, nowhere once it is closed (the banner said so)
  const noticesOf = (job) => (u) => (ctx.setNoticesFor && job?.key != null ? ctx.setNoticesFor(job.key, u) : setNotices(u));

  // TASKS.csv #5322 — a run's own surfaces, block and stamp go to the interpretation it was started in, not to the one shown when it lands
  const owner = runOwner(ctx.interpretationsNow, ctx.startedIn);
  const ownerGone = (label) => setNotices((p) => [...p, asFailure(notice("\"{label}\" was not added: its interpretation was deleted.", { label }))]);
  const fileAway = (o) => landAway({ setImplicitSurfaces, meshes: implicitMeshesRef.current, setInterpretations: ctx.setInterpretations, ...o });

  const runSurfaceStack = async (rawSpecs, stackOpts = {}) => {
    // TASKS.csv #2640 Stage 2 — a run that replays another (the structure fit's '(fitted)' version) gives its extent, resolution and range, and no
    // trend, so it differs from the run it replays only by its points (the app's settings may have changed since). Every other caller gives none
    // of these, and the run is as before.
    const replay = stackOpts.replay || null;
    const rangeAsked = replay ? (Number(replay.rangeMultiplier) > 0 ? Number(replay.rangeMultiplier) : 0) : ctx.rangeMultiplier;
    // TASKS.csv #650 — the trend chosen for geology models; #679 — structural surfaces have their own slot
    const trendTool = stackOpts.trendTool || "implicit";
    // TASKS.csv #2905 — a layer-cake stack (lib/layerCake.js): elevation grids built here instead of the GemPy solve; the same clipping,
    // contact fit, model check, volumes and sections follow. It works in plan (E / N) and takes no trend.
    const cakeRun = stackOpts.engine === "layercake";
    const tw = replay ? { enabled: false } : trendWarp(trendTool), anisotropy = cakeRun ? { enabled: false } : tw; // replay: #2640 — no trend
    // TASKS.csv #5251 — a fold trend with a vertical axial plane (the data-only default) runs at its own range (x0.5, #5249) when the range is Auto
    const rangeMultiplier = !(Number(rangeAsked) > 0) && anisotropy.enabled && anisotropy.trend?.fold?.range > 0 ? anisotropy.trend.fold.range : rangeAsked;
    if (cakeRun && tw.enabled) setNotices((p) => [...p, notice("The layer-cake builds each top as an elevation grid in plan, so the geology trend is not used for it.")]);
    if (cakeRun && stackOpts.pinchFor) rawSpecs = rawSpecs.map((sp) => (stackOpts.pinchFor.get(sp.meshName)?.length ? { ...sp, points: [...sp.points, ...stackOpts.pinchFor.get(sp.meshName)] } : sp)); // #1030
    const trendWord = trendTool === "structural" ? "structural trend" : "geology trend";
    const relation = stackOpts.relation === "onlap" ? "onlap" : "erode";
    const traces = tracesRef.current;
    // TASKS.csv #187 — bug fix: a real user hit "Stratigraphic stack (DACT, VCL, SED) failed:
    // [object Object],[object Object],[object Object]" (fixed the unreadable-error half of this in
    // desktopJobs.js's pythonImplicitModel (desktop.js's until #4712) / pythonInterpolate — FastAPI's 422 `detail` is an array of
    // {loc,msg,type} objects, not a string, and used to be handed straight to a template string).
    // This half addresses the likely CAUSE of a validation error in the first place: any point or
    // orientation carrying a non-finite x/y/z/dip/azimuth (e.g. a bad/blank cell surviving CSV
    // import as a string, or a hole trace gap producing an unexpected value) serializes through
    // JSON.stringify as `null` for that field, which FastAPI's `float` type rejects — one 422 entry
    // per bad field, i.e. exactly the "3 items" shape seen in the report for a 3-unit stack. Rather
    // than letting that reach the sidecar as an inscrutable per-field validation error, filter each
    // spec's points/orientations to finite values here, with a clear notice about what got dropped
    // and why — same "explain, don't silently degrade" pattern used for the search-ellipsoid/domain
    // filters elsewhere in this function's callers.
    const isFiniteNum = (v) => typeof v === "number" ? Number.isFinite(v) : Number.isFinite(Number(v)) && String(v).trim() !== "";
    const specs = [];
    const unitOfLabel = (l) => rawSpecs.find((s) => s.label === l)?.meshName ?? null; // TASKS.csv #4034 — the unit a surface's label ("Top of X") stands for, for the guide's Next
    const why = []; // TASKS.csv #4024 — why each unit was left out, said by the 'Nothing left to model' message (the notices above sit behind 'Show all')
    rawSpecs.forEach((spec) => {
      const badPoints = spec.points.length;
      const colPts = invalidCounts(spec.points, ["x", "y", "z"], isFiniteNum), colOri = invalidCounts(spec.orientations, ["x", "y", "z", "dip", "azimuth"], isFiniteNum);
      const points = spec.points.filter((p) => isFiniteNum(p.x) && isFiniteNum(p.y) && isFiniteNum(p.z)).map((p) => ({ ...p, x: Number(p.x), y: Number(p.y), z: Number(p.z) }));
      const badOrientations = spec.orientations.length;
      const orientations = spec.orientations.filter((o) => isFiniteNum(o.x) && isFiniteNum(o.y) && isFiniteNum(o.z) && isFiniteNum(o.dip) && isFiniteNum(o.azimuth))
        .map((o) => ({ ...o, x: Number(o.x), y: Number(o.y), z: Number(o.z), dip: Number(o.dip), azimuth: Number(o.azimuth) }));
      const droppedPoints = badPoints - points.length, droppedOrientations = badOrientations - orientations.length;
      if (droppedPoints || droppedOrientations) {
        const parts = [];
        if (droppedPoints) parts.push(tr("{droppedPoints} point(s)", { droppedPoints }));
        if (droppedOrientations) parts.push(tr("{droppedOrientations} orientation(s)", { droppedOrientations }));
        setNotices((p) => [...p, asFailure(notice("\"{label}\": dropped {parts} with a missing or non-numeric value in {columns} before sending to the sidecar — check the source CSV for blank or non-numeric cells in those columns.", { label: spec.label, parts: parts.join(" and "), columns: columnsText(colPts, colOri) }))]);
      }
      if (!points.length) { why.push(badPoints ? { kind: "invalid", label: spec.label, n: badPoints, columns: columnsText(colPts) } : { kind: "empty", label: spec.label }); setNotices((p) => [...p, notice("\"{label}\": no usable points left after removing invalid ones — skipped.", { label: spec.label })]); return; }
      // #2905: a layer-cake needs none; #3986: a surface with none is kept for the input check below, which gives it the nearest measured one
      specs.push({ ...spec, points, orientations });
    });
    // TASKS.csv #3162 — more units or faults than the engine takes in one model: said before the run, with what can be done here, instead
    // of the engine's validation text after it (a 13-unit Model from map stack on Mount Raymond). The layer-cake has no such limit.
    const overLimit = cakeRun ? null : gempyLimitCheck(specs);
    if (overLimit) {
      const parts = [];
      if (overLimit.overSurfaces) parts.push(stackOpts.fromMap
        ? tr("Set the role of units you can spare to 'other (left out)', or build two models over parts of the order: GemPy takes at most {max} units, and this order has {n} stratigraphic ones.", { max: overLimit.maxSurfaces, n: overLimit.surfaces })
        : tr("Merge neighbouring units with Litho groups, take units out of the stack, or use the Layer-cake method (Flat-lying; it needs units logged in holes): GemPy takes at most {max} units, and this stack has {n}.", { max: overLimit.maxSurfaces, n: overLimit.surfaces }));
      if (overLimit.overFaults) parts.push(tr("GemPy takes at most {max} faults in one model, and this run has {n}: leave out the ones that offset the units least.", { max: overLimit.maxFaults, n: overLimit.faults }));
      setNotices((p) => [...p, withCode(errorNotice(tr("Not run: {why}", { why: parts.join(" ") })), "limit", { overSurfaces: !!overLimit.overSurfaces, surfaces: overLimit.surfaces, maxSurfaces: overLimit.maxSurfaces, overFaults: !!overLimit.overFaults, faults: overLimit.faults, maxFaults: overLimit.maxFaults, fromMap: !!stackOpts.fromMap })]); // code: #4034
      return;
    }
    // TASKS.csv #2918 (review #2876, WA iron) — two collars at elevation 0 on a 440 m plateau made the whole-field box 1,063 m tall (cells
    // of 212 m) and their contacts sat 440 m under the rest. Holes whose collar elevation is suspect (#3004's rule: 0 m on raised ground,
    // or a stray far from every other collar) are left out of the run, contacts and drilled column, and named before the solve.
    const held = []; // TASKS.csv #3085 — the pre-solve notices, said after the layer-cake question (taken, the run restarts and would say them twice)
    const suspectZ = suspectElevationIds(collars || []);
    if (suspectZ.size) { // #2918's notices are held too (#3085), so a taken layer-cake offer says them once
      let dropped = 0;
      specs.forEach((s) => { const n = s.points.length; s.points = s.points.filter((p) => !(p.hole_id != null && suspectZ.has(p.hole_id))); dropped += n - s.points.length; s.nOnSuspect = n - s.points.length; });
      const zOf = new Map((collars || []).map((c) => [c.hole_id, c.z]));
      held.push(notice("Left out of this run: {n} hole(s) whose collar elevation looks like a missing value ({list}), with {k} contact(s) on them. Their contacts would sit at that elevation and stretch the model box; fix the collar RL and re-import the collars to use them.", { n: suspectZ.size, list: [...suspectZ].slice(0, 5).map((id) => `${id} (${Math.round(zOf.get(id))} m)`).join(", ") + (suspectZ.size > 5 ? " …" : ""), k: dropped }));
      for (let k = specs.length - 1; k >= 0; k--) if (!specs[k].points.length) { why.push({ kind: "suspect", label: specs[k].label, n: specs[k].nOnSuspect || 0, holes: suspectZ.size }); held.push(notice("\"{label}\": no usable points left after removing invalid ones — skipped.", { label: specs[k].label })); specs.splice(k, 1); }
    }
    // TASKS.csv #3986 — the inputs checked for what makes GemPy's matrix singular, fixed where it can be, and said (lib/gempyInputCheck.js)
    const ptsBefore = new Map(specs.map((sp) => [sp.label, sp.points.length]));
    const inputCheck = checkStackInputs(specs, { needOrientation: !cakeRun, sameField: sameFieldOf({ cakeRun, relation }) }); // sameField: #5157
    specs.splice(0, specs.length, ...inputCheck.specs);
    inputCheck.fixes.dropped.forEach((d) => why.push({ kind: "tooFew", label: d.label, before: ptsBefore.get(d.label) ?? d.n, after: d.n }));
    // TASKS.csv #4024 — a unit whose orientations were all invalid (and none to borrow) is not dropped: its dip is estimated from its own contacts, as a run with no structure picks does
    for (let k = specs.length - 1; k >= 0; k--) if (!cakeRun && !specs[k].orientations.length) {
      const e = estimateOrientationFromPoints(specs[k].points);
      specs[k].orientations = [e]; specs[k].orientationEstimated = true;
      held.push(notice("\"{label}\": no usable orientation was left after removing invalid ones, so its dip was estimated from its contact points (≈ {dip}°/≈ {azimuth}°).", { label: specs[k].label, dip: Math.round(e.dip), azimuth: Math.round(e.azimuth) }));
    }
    if (anyFix(inputCheck.fixes)) held.push(inputCheckNotice(inputCheck.fixes));
    if (!specs.length) { setNotices((p) => [...p, ...held, withCode(describeError({ ...nothingLeftParts(why), next: why.length ? tr("Add contacts for those units or choose others, then run again.") : null }), "nothing-left", { reasons: why.map((r) => ({ ...r, unit: unitOfLabel(r.label) })) })]); return; } // code: #4034 // ...held: #2918's, said before it
    // TASKS.csv #762 — the picks themselves, before the solve (GemPy's condition number was measured blind to most of this)
    // TASKS.csv #2539 (review #2486) — an orientation the run estimated itself (no structure pick) is not a pick to 'fix or exclude': worded apart
    // #5244 — on folded layers a top cut twice down a hole is the fold, which the run has already said: not a pick to fix
    const pickIssues = specs.map((sp) => { let r = pickReport(sp, { origin: originRef.current }); if (r?.conflicts && stackOpts.folded) r = r.duplicates || r.close || r.orientations ? { ...r, conflicts: 0 } : null; return r && { ...r, estimated: !!sp.orientationEstimated }; }).filter(Boolean);
    if (pickIssues.length) {
      const onlyEstimate = pickIssues.every((r) => r.estimated && !r.duplicates && !r.close && !r.conflicts);
      held.push(notice(onlyEstimate ? "Pick check before solving — {v} The run goes ahead as it is." : "Pick check before solving — {v} The run goes ahead as it is: fix or exclude these in the Contact picks table if they are wrong.", { v: pickIssues.map((r) => [
        `${r.label}:`,
        r.duplicates ? tr(" {duplicates} pick(s) repeated at the same spot ({duplicateExamples}{v}) — GemPy honours every copy, which only slows and stiffens the solve;", { duplicates: r.duplicates, duplicateExamples: r.duplicateExamples.join(", "), v: r.duplicates > 3 ? "…" : "" }) : "",
        r.close ? tr(" {n} pair(s) of picks under 0.5 m apart down the hole ({examples}{v}): close structures (veinlets of one interval) or a near-repeat; GemPy honours each, stiffening the solve;", { n: r.close, examples: r.closeExamples.join(", "), v: r.close > 3 ? "…" : "" }) : "", // #2048
        r.conflicts ? tr(" {conflicts} pair(s) of picks nearly on top of each other but far apart in elevation ({conflictExamples}{v}), forcing a near-vertical surface: a unit that is not one layer (a steep body or stacked sheets: model it as a closed body in Modelling codes, or as Veins / dykes), a mis-picked contact, a repeat by a fold or fault, or interbeds of neighbouring units in a flat pile (one surface through each hole's first top: the Strat. stack's Layer-cake method, or the Explicit surface's 'Add the logged tops');" /* #3777 — the steep reading first, and not 'usually' interbeds: the run's own repeat notice (#2234) says which it is */, { conflicts: r.conflicts, conflictExamples: r.conflictExamples.join("; "), v: r.conflicts > 3 ? "…" : "" }) : "",
        r.orientations && r.estimated ? tr(" the dip estimated from the contacts (no structure pick used) differs by over 45° from the plane through nearby contacts ({orientationExamples}): a fold, a change of dip or two contact populations. Not a pick to fix: a structural trend from a unit's tops (Model settings) or real structure picks guide the surface better;", { orientationExamples: r.orientationExamples.join(", ") }) /* #2539 */
          : r.orientations ? tr(" {orientations} of {orientationsTotal} orientation(s) differ by more than 45° from the plane through the contacts around them ({orientationExamples}{v}) — GemPy bends the surface between the two;", { orientations: r.orientations, orientationsTotal: r.orientationsTotal, orientationExamples: r.orientationExamples.join(", "), v: r.orientations > 3 ? "…" : "" }) : "",
      ].join("")).join(" ").replace(/;(?=\s|$)/g, ".") }));
    }
    const clipDomain = clipToDomainBoundary ? domains.find((d) => d.id === modelDomainId) : null;
    const clipTerrain = clipToTopo ? terrainForClipRef.current : null; // #358
    // TASKS.csv #2470 (review #2325, WA uranium) — the ground the surfaces and the block are cut at: the terrain, or with none the collar
    // surface (unless the collars look drilled from underground); every top was drawn above the collars somewhere, Top of QA up to RL 805
    const ground = clipToTopo ? modelGround(clipTerrain, collars, survey, { fallbackZ: stackOpts.groundFallbackZ }) : { ground: null }; // groundFallbackZ: #2410
    const clipGround = ground.ground;
    const cutGround = groundPastEdge(clipGround); // TASKS.csv #5295 — what the surfaces and the block are cut at: past the terrain, its edge's ground
    // TASKS.csv #1335 — each surface's contacts, how far past them it may run, and (below) a model box sized to them
    const reachLib = limitToContacts ? await import("../../lib/contactReach.js") : null;
    const reachOf = new Map();
    if (reachLib) specs.forEach((s) => { if (!s.fault && !s.params?.faultEvidence) reachOf.set(s.meshName, reachLib.contactFootprint(s.points, contactReachM)); }); // faultEvidence: #4006, a Faults-pane fault has its own extent
    // Extent spans every hole trace (not just these surfaces' own points) so the modelled surface(s)
    // cover the whole property, with ~15% padding on each side. Computed in API (east/north/up)
    // space to match the points/orientations above. #1335 — unless the surfaces stop near their own contacts: then only
    // their own points count, and the same grid gives cells that much finer.
    const allApiPts = traces.filter((t) => !suspectZ.has(t.hole_id) /* #2918 */).flatMap((t) => t.pts).map(sceneToApi);

    // TASKS.csv #86 — when anisotropy is enabled, EVERY api-space coordinate that crosses the sidecar
    // boundary (extent corners, interface points, orientation positions+directions) gets warped by the
    // same transform before the request, and every returned mesh vertex gets un-warped after — see the
    // anisoWarp*/anisoScales module functions' own comments for why. `center` is the centroid of all
    // hole-trace points (not just this run's own control points) so the warp is anchored consistently
    // across different tools/runs rather than drifting per-request.
    const anisoBasis = anisotropy.enabled ? anisotropy.basis : null;
    const anisoScl = anisotropy.enabled ? anisotropy.scales : null;
    const anisoCenter = anisotropy.enabled && allApiPts.length
      ? { x: allApiPts.reduce((s, p) => s + p.x, 0) / allApiPts.length, y: allApiPts.reduce((s, p) => s + p.y, 0) / allApiPts.length, z: allApiPts.reduce((s, p) => s + p.z, 0) / allApiPts.length }
      : null;
    // TASKS.csv #318 — the extent must also contain this run's own control points and orientations, not
    // only the hole traces. Drillhole-derived ones always lie on a trace so this changes nothing for
    // them, but a mapped surface contact (or a drawn section contact, #98) can run kilometres past the
    // drilling: measured on the Orion map, 129 contact points reached 2.4 km south of a 4-hole extent
    // and every one of the 12 outcrop orientations sat outside it. The anisotropy centre above stays
    // anchored on the traces, as its comment requires.
    const extentApiPts = [...(reachLib ? [] : allApiPts), ...specs.flatMap((s) => [...s.points, ...s.orientations, ...(s.boxPts || [])])]; // boxPts: #4006, a fault from map traces reaches down dip
    const warpedApiPts = anisotropy.enabled ? extentApiPts.map((p) => anisoWarpPoint(p, anisoCenter, anisoBasis, anisoScl)) : extentApiPts;

    const xs = warpedApiPts.map((p) => p.x), ys = warpedApiPts.map((p) => p.y), zs = warpedApiPts.map((p) => p.z);
    // Never pads more than MODEL_EXTENT_PAD_M past the actual data on any axis, however large the
    // property's own span is — was previously an uncapped 15% of span, which is what let the modelled
    // extent balloon far past real drillhole data on a widely-spread property (see MODEL_EXTENT_PAD_M's
    // own comment for why that produced self-wrapping surfaces).
    const xr = minMax(xs), yr = minMax(ys), zr = minMax(zs); // not Math.min/max(...) — see layers.js's minMax comment
    // #1335 — the box holds the margin too, in the solve's frame when a trend warps it
    const reachBoxM = reachOf.size ? Math.max(...[...reachOf.values()].map((f) => f.margin)) * (anisotropy.enabled ? Math.max(anisoScl.major, anisoScl.semiMajor, anisoScl.minor) : 1) : 0;
    const longestSpan = Math.max(xr.max - xr.min, yr.max - yr.min, zr.max - zr.min);
    const pad = (lo, hi) => { const span = Math.max(1, hi - lo); const p = reachLib ? reachLib.reachPad(span, longestSpan, reachBoxM, MODEL_EXTENT_PAD_M) : Math.min(span * 0.15, MODEL_EXTENT_PAD_M); return [lo - p, hi + p]; };
    // replay: TASKS.csv #2640 Stage 2 — the replayed run's box (the record's), so the box, its pads and its notices are that run's
    const [xmin, xmax] = replay ? replay.extent.slice(0, 2) : pad(xr.min, xr.max);
    const [ymin, ymax] = replay ? replay.extent.slice(2, 4) : pad(yr.min, yr.max);
    // TASKS.csv #2377 — z padded from the drilled column, not the lateral span / margin; with a trend (anisotropy warps the axes) or no
    // traces, as before. #2528 — the column of the traces inside this box only (the project's whole column made 1,183 m of box for 20 m holes)
    // #2616 — the column of the Model area's holes only, each trace cut at the hole's logged end (a survey can run past it)
    const lenOf = new Map((collars || []).map((c) => [c.hole_id, Number(c.length)]));
    const colPts = reachLib?.clipTrace ? traces.filter((t) => modelArea !== "checked" || !(visibleHoles && visibleHoles[t.hole_id] === false)).flatMap((t) => reachLib.clipTrace(t.pts.map(sceneToApi), lenOf.get(t.hole_id)).map((p) => ({ ...p, hole: t.hole_id }))).filter((p) => !suspectZ.has(p.hole) /* #2918 */) : allApiPts;
    const colHit = reachLib?.drilledColumn ? reachLib.drilledColumn(colPts, { xmin, xmax, ymin, ymax }) : null;
    const colR = colHit || zr, vPad = !anisotropy.enabled && reachLib?.verticalPad ? reachLib.verticalPad(zr.max - zr.min, colR.max - colR.min, MODEL_EXTENT_PAD_M) : null;
    const [zmin, zmax] = replay ? replay.extent.slice(4, 6) : vPad != null ? [Math.min(zr.min, colR.min) - vPad, Math.max(zr.max, colR.max) + vPad] : pad(zr.min, zr.max);
    const extent = [xmin, xmax, ymin, ymax, zmin, zmax];
    // TASKS.csv #2229 (review #2174, WA gold) — how far the box actually reaches past the data on each axis (the reach notice gave only the clip
    // distance: '91 m past its contacts' for a box ~297 m past them, 2.48 km2 for a 0.41 km2 footprint)
    const boxPadM = { x: xr.min - xmin, y: yr.min - ymin, z: zr.min - zmin };
    // TASKS.csv #2624 — the lithology block's counts follow the box's shape at the Resolution slider's total (n^3): 96 x 96 x 5 cells of
    // 135 x 135 x 30 m on a 13 x 13 km x 150 m box, where 36 x 36 x 36 gave 361 x 361 x 4 m. The surfaces' mesh (Surface detail) is not changed.
    const resolution = axisResolution(extent, modelResolution);
    if (replay) resolution.splice(0, 3, ...replay.resolution); // TASKS.csv #2640 Stage 2 — the replayed run's cells

    // TASKS.csv #52 (a) — a named function now, because the sensitivity realisations below must go
    // through exactly the same warp as the base request (perturbation happens in real metres/degrees
    // BEFORE it, so a stated sigma always means what it says).
    const warpForSidecar = (s) => (anisotropy.enabled
      ? {
          ...s,
          points: s.points.map((p) => anisoWarpPoint(p, anisoCenter, anisoBasis, anisoScl)),
          orientations: s.orientations.map((o) => {
            const pos = anisoWarpPoint(o, anisoCenter, anisoBasis, anisoScl);
            const dir = anisoWarpDirection(o.dip, o.azimuth, anisoBasis, anisoScl);
            return { ...o, x: pos.x, y: pos.y, z: pos.z, dip: dir.dip, azimuth: dir.azimuth };
          }),
        }
      : s);
    // TASKS.csv #756 — every logged litho interval's midpoint, in the frame the model is solved in (warped with a trend),
    // evaluated EXACTLY by GemPy in the same solve: the model check and the modelled-unit layer read these, not the
    // block cell a midpoint falls in (one cell is 50-110 m on a real extent at 36^3)
    const evalRows = [];
    traces.forEach((t) => {
      if (modelArea === "checked" && visibleHoles?.[t.hole_id] === false) return; // TASKS.csv #2535 — the model check scores the Model area's holes
      if (suspectZ.has(t.hole_id)) return; // TASKS.csv #2918 — nor a hole whose collar elevation is suspect
      (rowsByHole(unitLitho || importStateRef.current.layers?.litho || []).get(t.hole_id) || []).forEach((r) => { // #2378 — the unit as the tools read it; #2905 — the hole's rows (a scan of 150,455 per hole)
        if (r.hole_id !== t.hole_id || !Number.isFinite(r.from) || !Number.isFinite(r.to) || r.to <= r.from) return;
        const p = findOnTrace(t.pts, (r.from + r.to) / 2);
        if (!p) return;
        const api0 = sceneToApi(p);
        const api = anisotropy.enabled ? anisoWarpPoint(api0, anisoCenter, anisoBasis, anisoScl) : api0;
        evalRows.push({ row: r, hole_id: t.hole_id, x: api.x, y: api.y, z: api.z });
      });
    });
    // TASKS.csv #758 — the predicted geological map: terrain nodes over the data's own padded footprint (real space),
    // evaluated in the same solve, in the frame the model is solved in
    const mapTerrain = terrainForClipRef.current;
    const o0 = originRef.current;
    const rxMap = minMax(extentApiPts.map((q) => q.x)), ryMap = minMax(extentApiPts.map((q) => q.y));
    const [mx0, mx1] = pad(rxMap.min, rxMap.max), [my0, my1] = pad(ryMap.min, ryMap.max);
    const mapGrid = mapTerrain ? terrainGrid(mapTerrain, [mx0 + o0.x, my0 + o0.y, mx1 + o0.x, my1 + o0.y], { maxPts: 20000, minSpacing: 25 }) : null;
    const mapApi = mapGrid ? mapGrid.nodes.map((n) => { const a = { x: n.x - o0.x, y: n.y - o0.y, z: n.z - o0.z }; return anisotropy.enabled ? anisoWarpPoint(a, anisoCenter, anisoBasis, anisoScl) : a; }) : [];
    // TASKS.csv #759 — the most recent saved cross-sections, a vertical grid each over the depths of the holes near the
    // line (nodes above the ground left out), evaluated in the same solve so the section window can draw the model
    // behind the holes
    const rzSec = minMax(extentApiPts.map((q) => q.z));
    const [sz0, sz1] = pad(rzSec.min, rzSec.max);
    const groundAt = mapTerrain ? (x, y) => terrainGroundAt(mapTerrain, x, y) : null; // TASKS.csv #927
    const secPick = pickSections(sections);
    const tracePts = secPick.sections.length ? traces.flatMap((t) => t.wx.map((x, i) => ({ x, y: t.wy[i], z: t.wz[i] }))) : [];
    const secGrids = secPick.sections.map((sc) => {
      const A = { x: sc.ax, y: sc.ay }, B = { x: sc.bx, y: sc.by };
      const [zl, zh] = sectionZRange(tracePts, A, B, Number(sc.corridor) || 100, sz0 + o0.z, sz1 + o0.z);
      return { sc, grid: sectionGrid(A, B, zl, zh, { maxPts: secPick.perSection, minSpacing: 2, groundAt }) };
    })
      .filter((g) => g.grid?.nodes.length);
    const secApi = secGrids.flatMap(({ grid }) => grid.nodes.map((n) => { const a = { x: n.x - o0.x, y: n.y - o0.y, z: n.z - o0.z }; return anisotropy.enabled ? anisoWarpPoint(a, anisoCenter, anisoBasis, anisoScl) : a; }));
    const evalAll = [...evalRows.map((q) => [q.x, q.y, q.z]), ...mapApi.map((q) => [q.x, q.y, q.z]), ...secApi.map((q) => [q.x, q.y, q.z])];
    const evalPts = evalAll.length && evalAll.length <= 200000 ? evalAll : null;
    // TASKS.csv #3162 follow-up — Model from map over GemPy's work budget (lib/gempyLimits.js: its time is the data rows times the block,
    // check and mesh points it evaluates): the map's contact points and orientations thinned evenly, said before the run. Mount Raymond
    // (13 tops, 4,016 points, 262 orientations) passed 15 minutes; 410 / 88 took 350 s on a busy CPU.
    const workOpts = { blockCells: resolution[0] * resolution[1] * resolution[2], evalPts: evalPts?.length || 0, relation };
    // the "full detail" choice (Model from map): nothing thinned, and the run says how much more work that is than a default run
    let overWork = stackOpts.fromMap && !cakeRun && stackOpts.fullDetail ? gempyWork(specs, workOpts) / GEMPY_WORK_BUDGET : 0;
    if (overWork > 1) {
      const n = (k) => specs.filter((x) => !x.fault).reduce((t, x) => t + x[k].length, 0);
      held.push(notice("Full detail: GemPy gets all {p} contact points and {o} orientations, about {x} times the work of a default run (which is sized for a few minutes), so this run may take a long time. The 15-minute stop is off for it: Cancel on the status bar stops it.", { p: n("points").toLocaleString(), o: new Set(specs.filter((x) => !x.fault).flatMap((x) => x.orientations.map((q) => `${q.x},${q.y},${q.z},${q.dip},${q.azimuth}`))).size.toLocaleString(), x: overWork < 10 ? overWork.toFixed(1) : Math.round(overWork) }));
    }
    if (stackOpts.fromMap && !cakeRun && !stackOpts.fullDetail) {
      const tw = thinForWork(specs, workOpts);
      if (tw) {
        tw.specs.forEach((s, i) => { specs[i] = s; });
        held.push(notice("To keep GemPy's run to a few minutes, {p} of the map's {pAll} contact points and {o} of its {oAll} orientations were used, spread evenly (contacts logged in holes are all kept). GemPy's time grows with the data times the points it evaluates: the lithology block ({b} cells), the model check and map points ({e}) and the meshes of {s} surfaces. A lower Resolution (Model settings) or fewer units leaves more of the data in.",
          { p: tw.after.points.toLocaleString(), pAll: tw.before.points.toLocaleString(), o: tw.after.orientations.toLocaleString(), oAll: tw.before.orientations.toLocaleString(), b: (resolution[0] * resolution[1] * resolution[2]).toLocaleString(), e: (evalPts?.length || 0).toLocaleString(), s: specs.filter((x) => !x.fault).length }));
      }
    }
    // TASKS.csv #761 — Model settings "Smooth clustered contacts": a per-point nugget on the contacts that sit in a cluster
    // (KDE over each surface's points in the solve frame, lib/contactSmoothing.js); faults are left exact. The sensitivity
    // realisations get the same treatment so they vary around the same model.
    const smoothReports = [];
    const smoothForSidecar = (s, report) => {
      if (!smoothClusters || s.fault) return s;
      const r = smoothClusteredSpec(s);
      if (report) smoothReports.push({ label: s.label, meshName: s.meshName, smoothed: r.report.smoothed, total: r.report.total, skipped: r.report.skipped || null });
      return r.spec;
    };
    const sidecarSpecs = specs.map((s) => smoothForSidecar(warpForSidecar(s), true));
    if (smoothReports.length) {
      held.push(notice("Smooth clustered contacts (Model settings): {v}. A smoothed point is fitted loosely, so a tight cluster of picks no longer bends the surface; it also loses detail if the cluster was accurate (a drill fan).", { v: smoothReports.map((r) => (r.skipped ? tr("{label}: not applied ({skipped})", { label: r.label, skipped: r.skipped }) : tr("{label}: {smoothed} of {total} contact points smoothed", { label: r.label, smoothed: r.smoothed, total: r.total }))).join("; ") }));
    }

    // TASKS.csv #1189 — it still runs: the geologist may want the plane; it just must not pass for a modelled contact
    const thinSpecs = specs.filter((s) => !s.fault && tooFewContacts(s.points));
    if (thinSpecs.length) held.push(withCode(notice("Too few contacts to shape a surface: {list}. Fewer than three, or all in a line, so its shape comes from the structure picks alone.", { list: thinSpecs.map((s) => tr("{label} ({n})", { label: s.label, n: s.points.length })).join(", ") }), "too-few-contacts", { units: thinSpecs.map((s) => s.meshName) })); // code: #4034
    // TASKS.csv #3986 — a stack's name is its count (the run's notices, the status bar, the finished banner), not every unit and fault in one line
    // across the window; the names are behind More when it fails
    const nFaults = specs.filter((s) => s.fault).length, stackNames = specs.map((s) => s.meshName).join(", ");
    const label = specs.length === 1 ? specs[0].label : `Stratigraphic stack (${specs.length - nFaults} units${nFaults ? `, ${nFaults} faults` : ""})`;
    const totalPoints = specs.reduce((s, x) => s + x.points.length, 0);
    const totalOrientations = specs.reduce((s, x) => s + x.orientations.length, 0);

    setImplicitBusy(true);
    { // #2624 — the box, the block's three cell sizes and the mesh cell, said before the solve
      const cm = blockCellsM(extent, resolution).map((v) => Math.round(v * 10) / 10), lvl = surfaceDetail || 4;
      // TASKS.csv #2905 — units thinner than the vertical cell: said before a solve that cannot place them apart
      const thin = specs.length > 1 && !cakeRun ? stackCellCheck(specs, cm[2]) : null;
      const flat = thin && stackOpts.offerCake ? (await import("../../lib/layerCake.js")).stackIsFlat(specs) : null;
      if (flat?.flat) {
        setImplicitBusy(false);
        const cake = await askConfirm(tr("The tops are near-flat (steepest {d}°) and the units about {t} m thick, thinner than the {dz} m vertical cell, which one GemPy field cannot separate. A layer-cake builds each top from the thicknesses, in seconds. Run the stack as a layer-cake? (Cancel runs GemPy.)", { d: flat.steepest.toFixed(1), t: Math.round(thin.thick * 10) / 10, dz: cm[2] }));
        if (cake === null) return; // #5435 taken down
        if (cake) {
          return runSurfaceStack(rawSpecs, { ...stackOpts, engine: "layercake", offerCake: false });
        }
        setImplicitBusy(true);
      }
      if (held.length) setNotices((p) => [...p, ...held]); // #3085
      setNotices((p) => [...p, notice(anisotropy.enabled ? "Model box {bx} x {by} x {bz} (in the structural trend's frame): the lithology block is {nx} x {ny} x {nz} cells of {dx} x {dy} x {dz} (model check fallback, volumes, Add as block model); the surface mesh cells are about {m} ({level})." : "Model box {bx} x {by} x {bz} m: the lithology block is {nx} x {ny} x {nz} cells of {dx} x {dy} x {dz} m (model check fallback, volumes, Add as block model); the surface mesh cells are about {m} m ({level}).", { bx: Math.round(extent[1] - extent[0]), by: Math.round(extent[3] - extent[2]), bz: Math.round(extent[5] - extent[4]), nx: resolution[0], ny: resolution[1], nz: resolution[2], dx: cm[0], dy: cm[1], dz: cm[2], m: Math.round(octreeCellM(extent, lvl)), level: lvl >= 6 ? tr("Very fine") : lvl === 5 ? tr("Fine") : tr("Standard") })]);
      // TASKS.csv #3776 — the box against the drilling: its vertical padding (a share of the drilled relief) reaches this far above the highest drilled point and below the deepest hole end, where no hole tests the model
      if (vPad != null && colHit && !anisotropy.enabled) {
        const upM = zmax - colR.max, downM = colR.min - zmin;
        if (upM > 50 || downM > 50) setNotices((p) => [...p, notice("The model box runs {up} m above the highest drilled point and {down} m below the deepest hole end ({drilled} m drilled): the rock in those parts is not tested by any hole, and a unit volume counts it.", { up: Math.round(upM), down: Math.round(downM), drilled: Math.round(colR.max - colR.min) })]);
      }
      // TASKS.csv #2922 (Matt's decision 2026-11-12: (a) keep #2624's cubic cells) — the vertical cell against the units' thickness, said before
      // every stack run, not only when the units are thinner than it
      const unitT = specs.length > 1 && !cakeRun && !thin ? medianStackThickness(specs) : null;
      if (unitT > 0) setNotices((p) => [...p, notice("The vertical cell is {dz} m against the units' median thickness of {t} m (the median drop from one top to the next in a hole): about {n} cells across a unit.", { dz: cm[2], t: Math.round(unitT * 10) / 10, n: (unitT / cm[2]).toFixed(1) })]);
      if (thin) setNotices((p) => [...p, notice("Warning: the units are about {t} m thick (the median drop from one top to the next in a hole), thinner than the model's vertical cell of {dz} m. One field cannot place them apart, so the surfaces may fold back or come out of order. For a flat-lying pile, an Explicit surface per unit from its logged tops follows the picks exactly (3D Modelling > Explicit surface); a smaller vertical cell (Model settings) costs a much longer solve.", { t: thin.thick.toFixed(1), dz: thin.dz })]);
    }
    // TASKS.csv #3198 follow-up — a drillhole stack or surface over GemPy's work budget (lib/gempyLimits.js) is asked about before it runs: its
    // picks are logged contacts, not thinned silently as a map's sampled lines are. After the layer-cake offer above, which is quicker still.
    if (!stackOpts.fromMap && !cakeRun) {
      const x = gempyWork(specs, workOpts) / GEMPY_WORK_BUDGET;
      if (x > 1) {
        const solid = specs.filter((q) => !q.fault);
        const rt = gempyRate(), mins = Math.max(1, Math.round((gempyWork(specs, workOpts) * rt.rate) / 60)); // #3215 — the time on this computer
        const how = rt.runs ? tr("by this computer's last {n} GemPy run(s)", { n: rt.runs }) : tr("at the rate measured on a busy desktop (no GemPy run timed on this computer yet)");
        const gb = gempyPeakGB(specs, workOpts); // #3215 — a drillhole stack has no point budget: its memory is said too
        // Main (2026-11-13): over 70 % of this computer's memory the run is refused, as the unit limit is (a 76 GB request would freeze or swap
        // a modest computer); 16 GB assumed where the memory cannot be read (the browser build)
        const info = await problemReportInfo().catch(() => null), ramGB = info?.memoryGB?.total > 0 ? info.memoryGB.total : null;
        if (gb > GEMPY_RAM_SHARE * (ramGB || GEMPY_ASSUMED_RAM_GB)) {
          setImplicitBusy(false);
          setNotices((p) => [...p, errorNotice(tr("Not run: needs about {g} GB of memory; this computer has {ram} GB{assumed}. Use fewer units, a smaller Model area or the Layer-cake method (Flat-lying).", { g: Math.round(gb), ram: Math.round(ramGB || GEMPY_ASSUMED_RAM_GB), assumed: ramGB ? "" : tr(" (assumed: the computer's memory could not be read)") }))]);
          return;
        }
        const words = { g: gb < 10 ? gb.toFixed(1) : Math.round(gb), warn: "", m: mins.toLocaleString(), how, x: x < 10 ? x.toFixed(1) : Math.round(x), p: solid.reduce((t, q) => t + q.points.length, 0).toLocaleString(), o: new Set(solid.flatMap((q) => q.orientations.map((r) => `${r.x},${r.y},${r.z},${r.dip},${r.azimuth}`))).size.toLocaleString(), s: solid.length, b: workOpts.blockCells.toLocaleString() };
        if (!await askConfirm(tr("This GemPy run is about {x} times a few-minute run ({p} contact points, {o} orientations, {s} surfaces, {b} cells): about {m} minutes {how} and {g} GB of memory{warn}. The 15-minute stop is off: Cancel on the status bar stops it. Fewer units, a smaller Model area or a lower Resolution (Model settings) shorten it. Run it?", words))) {
          setImplicitBusy(false);
          setNotices((p) => [...p, asFailure(notice("Not run: about {x} times the work of a run sized for a few minutes ({p} contact points, {o} orientations, {s} surfaces, a block of {b} cells): about {m} minutes {how}, and about {g} GB of memory{warn}. Fewer units, a smaller Model area or a lower Resolution (Model settings) shorten it.", words))]);
          return;
        }
        overWork = x;
      }
    }
    setNotices((p) => [...p, notice(specs.length > 1 ? "Running {label} ({totalPoints} points, {totalOrientations} orientations across {specs} surfaces){v2}…" : "Running {label} ({totalPoints} points, {totalOrientations} orientations across {specs} surface){v2}…", { label, totalPoints, totalOrientations, specs: specs.length, v2: anisotropy.enabled ? tr(", with the {trendWord} \"{v}\"", { trendWord, v: anisotropy.params?.trend || tr("unnamed") }) : "" })]);
    // The sidecar call is one opaque round-trip with no real progress ticks to report, so this is a
    // "fake but honest" ramp: creeps toward 90% while waiting (never claiming completion it hasn't
    // reached), jumps to 100% on an actual response, and clears shortly after — enough for the
    // status bar to show "something is happening and roughly how far along" for a run that can take
    // several seconds, without pretending to know GemPy's actual internal progress.
    // TASKS.csv #231 — a real cancel button for a run that can take 80s+: an AbortController whose
    // signal threads through to the fetch in desktop.js, wired to a "Cancel" action on the status
    // bar's taskProgress display (App.jsx's StatusBar) via onCancel below.
    const abortController = new AbortController();
    modelAbortControllerRef.current = abortController;
    setTaskProgress?.({ label, pct: 8, onCancel: () => abortController.abort("user-cancelled") });
    const job = beginJob(label, () => abortController.abort("project-closed")); // TASKS.csv #3953
    // TASKS.csv #2383 (review #2325, WA uranium) — the ramp read 90 % from 18 s into an eleven-minute run. After 10 s it is no longer a
    // guess at a percentage: an indeterminate bar with the time elapsed (rampProgress, lib/taskSlot.js)
    const rampStarted = Date.now();
    const rampTimer = setInterval(() => {
      setTaskProgress?.((cur) => (cur && cur.label === label ? rampProgress(cur, (Date.now() - rampStarted) / 1000) : cur));
    }, 500);
    const solveStartedAt = performance.now(); // TASKS.csv #52 (a) — the measured per-run cost that budgets the sensitivity ensemble
    const projectToken = getProjectToken(); // #466
    // #5465 — a solve that throws leaves the list of running tasks and the status line: either would hold the language for good
    const crashed = (e) => { clearInterval(rampTimer); job.end?.(); setImplicitBusy(false); modelAbortControllerRef.current = null; setTaskProgress?.(null); throw e; };
    // TASKS.csv #2640 — the GemPy request as sent, kept in the store for the session (the Geophysics panel reads it)
    // #3633 — with the relation, packages, fault offsets, range multiplier and detail the run sends; the solve's precision and range are added below
    const requestRecord = !cakeRun ? implicitRequestRecord({ tool: label, extent, resolution, trendFrame: anisotropy.enabled, origin: originRef.current, specs, sent: sidecarSpecs, relation, rangeMultiplier, surfaceDetail, packages: stackOpts.packages }) : null;
    if (requestRecord) setLastImplicitRequest?.(requestRecord);
    const res = cakeRun ? await (async () => { // #2905; #3085 — in a worker, its progress on the status bar (one grid per top)
      clearInterval(rampTimer);
      const { runLayerCake } = await import("../../lib/layerCakeClient.js");
      const r = await runLayerCake(specs.filter((sp) => !sp.fault), extent, resolution, { evalPts, faults: specs.filter((sp) => sp.fault), onProgress: (done, total) => setTaskProgress?.({ label, pct: Math.round(8 + (90 * done) / total) }) }); // faults: #3086
      return r.error ? { ok: false, error: r.error } : { ok: true, surfaces: r.surfaces, block: r.block, evaluated: r.evaluated, cake: r };
    })().catch(crashed) : await pythonImplicitModel(
      extent,
      sidecarSpecs.filter((s) => !s.fault).map((s) => ({ name: s.meshName, points: s.points, orientations: s.orientations, ...(s.package != null ? { package: s.package } : {}) })),
      // TASKS.csv #271 (relation) / #274 (rangeMultiplier — omitted when 0/Auto, see desktop.js)
      // TASKS.csv #356 — ask for the lithology block (model check + volumes) unless anisotropy warps the
      // model space, where block coordinates no longer match hole positions directly.
      { resolution: resolution, relation, rangeMultiplier: rangeMultiplier || 0, signal: abortController.signal, returnBlock: true, // #679 — with a trend too: the check and volumes work in the warped frame (below)
        faults: sidecarSpecs.filter((s) => s.fault).map((s) => ({ name: s.meshName, points: s.points, orientations: s.orientations, ...(s.offsets ? { offsets: s.offsets } : {}) })), // #360; offsets: #1054
        ...(evalPts ? { evaluateAt: evalPts } : {}), surfaceDetail, ...(overWork > 1 ? { maxMinutes: 0 } : {}) }, // #756; surfaceDetail: #766; maxMinutes: #3198 follow-up (full detail)
    ).catch(crashed);
    clearInterval(rampTimer);
    const baseSolveSeconds = (performance.now() - solveStartedAt) / 1000;
    if (requestRecord && res.ok && isSameProject(projectToken)) setLastImplicitRequest?.(withSolveFacts(requestRecord, res)); // #3633
    if (!cakeRun && res.ok) recordGempyRate(baseSolveSeconds, gempyWork(specs, workOpts)); // #3215 — this computer's rate, for the next estimate
    setImplicitBusy(false);
    modelAbortControllerRef.current = null;
    // TASKS.csv #3953 — into the project that started it, only: shown now, at once; open in another tab, when that tab is shown; closed, never
    // #5466 — waiting for its tab, it is no longer running: off the status line (its Cancel did nothing); the note says where the result is
    if (job.isLive && !job.isLive()) setTaskProgress?.((cur) => (cur && cur.label === label ? null : cur));
    if (!(await landed(job))) { setTaskProgress?.((cur) => (cur && cur.label === label ? null : cur)); return; }
    if (res.ok && owner.gone()) { setTaskProgress?.(null); ownerGone(label); return; }
    // TASKS.csv #5252 — the fold trend offer belongs to this run: a GemPy stack that solved offers its girdle axis (none without one); a
    // layer-cake (asked for, or switched to by the thin-units question, which re-runs with these options) clears it; a failed or cancelled
    // solve leaves the last result, and its offer, as they were
    if (stackOpts.foldOffer && (cakeRun || res.ok)) setFoldOffer((o) => nextFoldOffer(o, stackOpts.foldOffer, !cakeRun));
    if (!res.ok) {
      setTaskProgress?.(null);
      // #3986 — a singular matrix: one short line with the likely cause; the stack's names and the engine's words behind More
      setNotices((p) => [...p, res.cancelled ? notice("Cancelled.") /* #5866: the line above still read "Running …" */ : isSingularError(res.error) ? withCode(errorNotice(tr("GemPy could not solve this model (singular matrix): {cause}", { cause: singularCause(inputCheck.risks) }), `${stackNames}: ${plainEngineError(res.error)}`), "singular", { kind: inputCheck.risks?.[0]?.kind || null, unit: unitOfLabel(inputCheck.risks?.[0]?.label), other: unitOfLabel(inputCheck.risks?.[0]?.other) }) // code: #4034
        : describeError(runFailure(tr("{label} failed.", { label }), res.error, { names: specs.length > 1 ? stackNames : null, word: plainEngineError /* #3162 */ }))]); // #5287
      return;
    }
    // TASKS.csv #466 — the model came back after a switch to another project (tab change, Open, New). Its
    // surfaces are in the ORIGINAL project's local frame and belong to it; adding them here would put them
    // in the wrong project, at the wrong place. Not added; said plainly.
    if (!isSameProject(projectToken)) {
      setTaskProgress?.(null);
      setNotices((p) => [...p, asFailure(notice("{label} finished after you switched to another project, so its result was NOT added here (it belongs to the project it was started from, in another frame). Switch back and run it again there.", { label }))]);
      return;
    }
    setTaskProgress?.({ label, pct: 100 });
    setTimeout(() => setTaskProgress?.((cur) => (cur && cur.label === label ? null : cur)), 1000);

    const cakeNotice = () => { // #2905 — said after the model check: right after the solve the next six notices pushed it out of view
      const rp = res.cake.report, g = res.cake.grid;
      const th = rp.units.filter((u) => u.thickness).map((u) => tr("{unit} {m} m in {n} holes{z}", { unit: u.unit, m: u.thickness.median.toFixed(1), n: u.thickness.holes, z: u.thickness.zeroHoles ? tr(" (absent in {k})", { k: u.thickness.zeroHoles }) : "" })).join(", ");
      const cut = rp.clamped.map((c) => tr("{unit} at {pct}% of the grid", { unit: c.unit, pct: Math.max(1, Math.round((100 * c.nodes) / c.of)) })).join(", ");
      const bl = rp.blocks; // #3086 — the fault blocks
      const blocks = bl ? tr(" Faults {list}: {b} blocks, each its own layer-cake ({picks} picks).", { list: bl.faults.join(", "), b: bl.blocks, picks: bl.picks.join(" / ") })
        + (rp.faultTips?.length ? tr(" Ending at their extent: {list}.", { list: rp.faultTips.join(", ") }) : "") // #5264 — a rerun of an older finite fault changes here
        + (bl.fromAll.some((f) => !f.from) ? tr(" Too few picks in a block, so from all the picks (not offset): {list}.", { list: [...new Set(bl.fromAll.filter((f) => !f.from).map((f) => f.unit))].join(", ") }) : "")
        + (bl.fromAll.some((f) => f.from) ? tr(" Moved from the next block by the fault's step (too few picks): {list}.", { list: [...new Set(bl.fromAll.filter((f) => f.from).map((f) => f.unit))].map((u) => `${u} (${bl.fromAll.filter((f) => f.from && f.unit === u).map((f) => tr("{step} m, measured {dist} m from the next block's picks", { step: Math.abs(f.stepM), dist: f.distM })).join("; ")})`).join("; ") }) : "") : ""; // #5265; #5283: the distance
      const links = (rp.faultLinksIgnored?.length ? tr(" Not offset, with no evidence on one side: {list}.", { list: rp.faultLinksIgnored.map((l) => `${l.fault} → ${l.faults.join(", ")}`).join("; ") }) : "") // #4830; #5264: a fault the layer-cake cuts is two planes
        + (rp.faultsSplit?.some((s) => s.movedM != null) ? tr(" Carried across the fault that cuts it, by its step: {list}.", { list: rp.faultsSplit.filter((s) => s.movedM != null).map((s) => `${s.by} → ${s.fault} (${Math.abs(s.movedM)} m)`).join("; ") }) : ""); // #5275
      const leftOut = links + (rp.faultsConflicting?.length ? tr(" Fault readings disagree, not used: {list}.", { list: rp.faultsConflicting.join(", ") }) : "") // #4835
        + (rp.faultsLeftOut?.length ? tr(" Faults left out (no dip, points in a line): {list}.", { list: rp.faultsLeftOut.join(", ") }) : "");
      return notice("Layer-cake: each package's first top gridded through its picks ({nx} x {ny} nodes of {cell} m), each lower top the one above minus the unit's thickness. Median thickness: {th}.{cut}", { nx: g.nx, ny: g.ny, cell: Math.round(g.cell * 10) / 10, th: th || "—", cut: (cut ? tr(" Held under the top above (an unconformity cutting the units under it, or picks above it): {list}.", { list: cut }) : "") + blocks + leftOut });
    };
    const byName = Object.fromEntries((res.surfaces || []).map((s) => [s.name, s]));
    const ownIds = []; // #5322
    const newMeshes = [], addedLabels = []; // addedLabels: #5157 — the notice names what it counts
    const missing = [];
    const unwarpScl = anisotropy.enabled ? invScales(anisoScl) : null;
    const unwarpVerts = (verts) => (anisotropy.enabled
      ? verts.map(([x, y, z]) => { const w = anisoWarpPoint({ x, y, z }, anisoCenter, anisoBasis, unwarpScl); return [w.x, w.y, w.z]; })
      : verts);
    let ensembleBase = null; // TASKS.csv #52 (a)
    const nonFinite = []; // TASKS.csv #314
    const badFaces = []; // TASKS.csv #4636 — triangles whose vertex numbers are not in the surface's vertex list
    const reachNotes = []; // TASKS.csv #1335
    const incropSrc = []; // TASKS.csv #5202 — each top's mesh before the near-contacts trim and the ground cut, for its incrop line
    const folds = []; // TASKS.csv #2058 — contact surfaces of this run that fold back over themselves
    const orderSurfs = []; // TASKS.csv #2376 — the stack's surfaces as drawn, youngest first, for the order check below
    const groundMemo = new Map(); // #2905 — the ground at a vertex's E / N, once per run
    const runId = `gempy_${Date.now()}`; // TASKS.csv #1101 — the surfaces of one run (a stack) share it, for "Model inputs"
    specs.forEach((spec, specIndex) => {
      let surf = byName[spec.meshName];
      if (!surf || !surf.vertices?.length) { missing.push(spec.label); return; }
      // TASKS.csv #3238 — a surface back with vertices but no triangles was named in 'Added … surfaces' and added nothing, with no notice: said like the other no-mesh cases
      if (!surf.faces?.length) { missing.push(`${spec.label} (GemPy returned vertices but no triangles)`); return; }
      // TASKS.csv #314 — NaN from GemPy arrives as null with HTTP 200: drop what touches it, and say so.
      // TASKS.csv #4636 — and drop triangles whose vertex numbers are not in the list (the cleaned faces were used only when a vertex was bad)
      const clean = sanitizeMesh(surf.vertices, surf.faces);
      if (clean.badVertices || clean.droppedFaces) {
        if (!clean.vertices.length) { missing.push(`${spec.label} (GemPy returned no finite vertices)`); return; }
        if (!clean.faces.length) { missing.push(`${spec.label} (GemPy returned no usable triangles)`); return; }
        if (clean.badVertices) nonFinite.push(`${spec.label}: ${clean.badVertices} of ${surf.vertices.length} vertices were not numbers, ${clean.droppedFaces} triangle(s) removed`);
        else badFaces.push(`${spec.label}: ${clean.invalidFaces} of ${surf.faces.length} triangle(s)`);
        surf = { ...surf, vertices: clean.vertices, faces: clean.faces };
      }
      const apiVerts = unwarpVerts(surf.vertices);
      let sceneVerts = apiVerts.map(apiToScene);
      // TASKS.csv #88 — boundary constraint: GemPy fit / extrapolated across the whole extent regardless of which
      // control points fed it (#89 only restricted the INPUT, not the output), so the surface is clipped to the domain.
      // TASKS.csv #568 — CUT at the boundary (lib/clipMesh.js), not by dropping every triangle with a vertex outside:
      // that left a stair-stepped edge at the model's cell size that never met the fault.
      let faces = surf.faces;
      if (clipDomain) {
        const c = clipMesh(sceneVerts, faces, (v) => !pointInDomain(v, clipDomain, implicitMeshesRef.current));
        sceneVerts = c.verts; faces = c.faces;
        if (!faces.length) { missing.push(`${spec.label} (entirely clipped by domain "${clipDomain.name}")`); return; }
      }
      // TASKS.csv #1335 — a level set runs to the walls of the box wherever the field crosses it, data or not
      const reach = reachOf.get(spec.meshName);
      const preReach = { verts: sceneVerts, faces }; // #3152 — the mesh before each cut, to say which one removed it over a contact
      if (reach) {
        const c = clipMesh(sceneVerts, faces, (v) => reach.isOutside(sceneToApi(v)));
        sceneVerts = c.verts; faces = c.faces;
        if (!faces.length) { missing.push(`${spec.label} (no part of it lies near its own contacts)`); return; }
        reachNotes.push(tr("{label}: {m} m past the outline of its {n} contact point(s), measured in their best-fit plane", { label: spec.label, m: Math.round(reach.margin), n: spec.points.length })); // #3045: the rule applied (lib/contactReach.js), not a distance from each contact
      }
      // TASKS.csv #358 — the model extent's top is the highest control point plus padding, and GemPy
      // extrapolates up to it, so dipping contacts used to stand up into the air above the ground (in 3D,
      // in exports, in any volume). The part above the terrain surface is removed (#5295: past the terrain's
      // footprint, above its edge's ground). #568 — cut at the ground line (was: every
      // triangle whose centroid was above it dropped, leaving a saw-tooth that stopped short of the surface).
      let topoClipped = 0;
      const preGround = { verts: sceneVerts, faces }; // #3152
      // #5202 — the top as modelled (after a domain clip, before the near-contacts trim): an incrop lies up-dip of the drilling, where the trimmed
      // surface is gone (synthetic coal: only 1 of 6 tops kept a line); the same field as the predicted geological map
      if (clipGround && !spec.fault) incropSrc.push({ unit: spec.label, color: spec.color || colorForLithology(spec.meshName), ...preReach });
      if (clipGround) {
        // TASKS.csv #5292 / #5295 — the box can reach past the terrain: past its edge a fault or a top is cut at that edge (each stood up to the box top
        // there). #2905: the memo is shared by the run's surfaces (and the incrop lines, which read it only over the terrain)
        const above = sceneAboveGround(cutGround, originRef.current, { memo: groundMemo });
        const c = clipMesh(sceneVerts, faces, above);
        sceneVerts = c.verts; faces = c.faces;
        topoClipped = c.removed + c.split;
        if (!faces.length) { missing.push(`${spec.label} (lies entirely above the terrain surface)`); return; }
      }
      // TASKS.csv #4006 — a fault built in the Faults pane ends where its evidence ends (an ellipse around it) or at another fault: keepInside
      // tests a WORLD point; the cut is at the boundary, as the others
      if (typeof spec.keepInside === "function") {
        const o = originRef.current;
        const c = clipMesh(sceneVerts, faces, (v) => { const a = sceneToApi(v); return !spec.keepInside({ x: a.x + o.x, y: a.y + o.y, z: a.z + o.z }); });
        sceneVerts = c.verts; faces = c.faces;
        if (!faces.length) { missing.push(`${spec.label} (nothing of it lies inside its extent)`); return; }
      }
      // TASKS.csv #3045 — the clips above keep every input vertex: only those a kept triangle uses go into the mesh (its vertex count, the
      // exports, the checks below)
      if (sceneVerts.length && faces.length) {
        const remap = new Int32Array(sceneVerts.length).fill(-1), kept = [];
        faces = faces.map((f) => f.map((k) => { if (remap[k] < 0) { remap[k] = kept.length; kept.push(sceneVerts[k]); } return remap[k]; }));
        sceneVerts = kept;
      }
      // TASKS.csv #1171 — how far the mesh as drawn passes from the contact points it was fitted through. Not when it was clipped to a
      // domain, whose outside contacts it no longer reaches on purpose.
      // TASKS.csv #3152 (WA iron, #2928 (5)) — the fit over the contacts the kept mesh lies over or under: Top of TNAM had no mesh at 32 of its
      // 159 contacts after its cuts, and the line counted all 159 (those 32 measured against the nearest kept part, metres to the side)
      const contactPts = clipDomain ? null : spec.points.map((p) => apiToScene([p.x, p.y, p.z])).map((q) => [q.x, q.y, q.z]);
      const cover = contactPts ? contactCoverage(contactPts, sceneVerts.map((v) => [v.x, v.y, v.z]), faces, [...(clipGround ? [{ cut: "ground", ...preGround }] : []), ...(reach ? [{ cut: "reach", ...preReach }] : [])]) : null;
      const fit = clipDomain ? null : contactFit(cover?.left ? contactPts.filter((_, i) => cover.covered[i]) : contactPts, sceneVerts.map((v) => [v.x, v.y, v.z]), faces);
      if (cover?.left) {
        const why = [cover.byCut.ground ? tr("{n} where the part of it above the ground was cut away", { n: cover.byCut.ground }) : null, cover.byCut.reach ? tr("{n} past its contacts' outline", { n: cover.byCut.reach }) : null, cover.never ? tr("{n} where the model's surface never ran", { n: cover.never }) : null].filter(Boolean).join("; ");
        setNotices((p) => [...p, notice("\"{label}\": {k} of its {n} contact point(s) have no surface above or below them ({why}); its fit is measured over the other {m}.", { label: spec.label, k: cover.left, n: contactPts.length, why, m: contactPts.length - cover.left })]);
      }
      if (fit) setNotices((p) => [...p, notice(fit.worst > 10 ? "\"{label}\" misses its {n} contact point(s) by {typical} m typically and {worst} m at worst, with mesh cells of about {cell} m. A finer Surface detail shrinks the cells; Surface query shows it hole by hole.{v}" : "\"{label}\" passes within {worst} m of its {n} contact point(s), with mesh cells of about {cell} m.", { label: spec.label, n: fit.n, typical: Math.round(fit.typical * 10) / 10, worst: Math.round(fit.worst * 10) / 10, cell: Math.round(fit.cell), v: missOverHalfCell(fit) ? tr(" The typical miss is over half a cell: model a smaller area first (Model settings › Holes).") : "" })]); // v: TASKS.csv #1546
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(sceneVerts.flatMap((v) => [v.x, v.y, v.z]), 3));
      geo.setIndex(faces.flat());
      geo.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ color: spec.color, side: THREE.DoubleSide, transparent: true, opacity: 0.75 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { tip: `${spec.label}\n${sceneVerts.length} vertices${clipDomain ? ` (clipped to "${clipDomain.name}")` : ""}${topoClipped ? " (cut at topography)" : ""}` };
      implicitGroupRef.current?.add(mesh);
      const id = `impl_${Date.now()}_${spec.meshName}`;
      implicitMeshesRef.current[id] = mesh;
      newMeshes.push(mesh); addedLabels.push(spec.label); if (OWN_SURFACE_TYPES.has(spec.type)) ownIds.push(id);
      // TASKS.csv #3119 — the mesh's positions and its query (lib/meshQuery.js), built once for the fold check and the order check below
      // (each built its own: 12 builds after a six-unit stack)
      let meshQ = null;
      const meshQuery = () => {
        if (meshQ) return meshQ;
        const pos = new Float32Array(sceneVerts.length * 3), idx = Uint32Array.from(faces.flat());
        sceneVerts.forEach((v, i) => { pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; });
        return (meshQ = { positions: pos, indices: idx, query: buildMeshQuery(pos, idx) });
      };
      if (specs.length > 1 && !spec.fault) orderSurfs.push({ label: spec.label, package: spec.package, verts: sceneVerts, faces, meshQuery }); // #2376; meshQuery: #3119
      if (stackOpts.ensemble && specs.length === 1) ensembleBase = { spec, mesh, id, sceneVerts, faces };
      // TASKS.csv #83 — `type` starts from each tool's own guess (see guessSurfaceType/the inline
      // guesses at each spec's construction site above); `relationships` starts empty — declared
      // afterward in the Modelling tab's surface list, since a relationship needs another surface to
      // already exist to point at.
      // TASKS.csv #276 — until now only the numeric grade-shell tool attached a `params` block, so every
      // GemPy-generated surface exported to OBJ/DXF/glTF carried the #269 provenance HEADER with no
      // actual parameters in it. These are exactly the settings that change the shape of the surface
      // being exported, including #274's effective potential-field range as GemPy itself reported it.
      const params = {
        tool: cakeRun ? "stratigraphic stack (layer-cake)" /* #2905 */ : specs.length > 1 ? "stratigraphic stack (GemPy)" : "implicit surface (GemPy)",
        surface: spec.meshName, sourcePoints: spec.points.length, orientations: spec.orientations.length,
        relation, resolution, blockCellM: blockCellsM(extent, resolution).map((v) => Math.round(v * 10) / 10), // #2624 — per axis, from the box's shape
        ...(stackOpts.unitAbove && spec.type !== "fault" ? { unitAbove: stackOpts.unitAbove } : {}), // #4123 — the stack's youngest unit (no top of its own) lies above this contact
        ...(unitField ? { unitsFrom: unitField } : {}), // #2378 — the Lithology field the units were read from
        lithoStamp: layerStamp(unitSourceRows(importStateRef.current.layers ?? layers, unitField) ?? layers.litho), /* unitSourceRows: #5278 — the layer the units came from */ // #2388 — the log: 'source changed' when it is replaced or edited. #3265 — the project's whole log, as the badge compares with: `layers` here is the Model area's rows (and the unit field's values, #2378), whose stamp never matched
        surfaceDetail: cakeRun ? null : res.surfaceDetail ?? 4, ...(res.cake ? { cakeGridCellM: Math.round(res.cake.grid.cell * 10) / 10 } : {}), // #766; #2905 — GemPy's octree level for the mesh (4 = its floor)
        gempyRange: res.rangeUsed ?? null, gempyRangeDefault: res.rangeDefault ?? null, engineDtype: res.precision ?? "float64", // engineDtype: #767 (an older engine solved in float64)
        gempyRangeMultiplier: rangeMultiplier || null, gempyCO: res.cO ?? null,
        anisotropy: anisotropy.enabled ? anisotropy.params : null,
        searchEllipsoid: searchEllipsoid.enabled ? { ...searchEllipsoid } : null,
        domain: clipDomain ? clipDomain.name : (domains.find((d) => d.id === modelDomainId)?.name || null),
        clippedToDomain: !!clipDomain,
        ...(reach ? { limitedToContacts: { marginM: Math.round(reach.margin), automatic: !(contactReachM > 0) } } : {}), // #1335
        clippedToTopography: clipGround ? { terrain: clipGround.name, trianglesRemoved: topoClipped } : false, // #358; #2470 — "collar surface" with no terrain
        // TASKS.csv #52 (c) — WHICH picks fed this surface, by name. Without it two surfaces modelled
        // from the same logged code (upper vs lower basalt) would carry identical provenance and be
        // indistinguishable a month later.
        interceptSet: activeInterceptSetRef.current ? { name: activeInterceptSetRef.current.name, intercepts: (activeInterceptSetRef.current.ids || []).length } : null,
        extent: extent.map((v) => Math.round(v)),
        extentOrigin: [originRef.current.x, originRef.current.y, originRef.current.z].map((v) => Math.round(v * 1000) / 1000), // #1378 — the extent in project coordinates = extent + this
        // TASKS.csv #318 — a mapped surface contact that fed this run, if any (set by runImplicitModel).
        ...(spec.params?.surfaceMapContact ? { surfaceMapContact: spec.params.surfaceMapContact } : {}),
        ...(spec.params?.orientationsAveraged ? { orientationsAveraged: spec.params.orientationsAveraged } : {}), // #765
        ...(spec.params?.picksNearContacts ? { picksNearContacts: spec.params.picksNearContacts } : {}), // #1170
        ...(spec.package != null ? { package: spec.package } : {}), // #1309
        ...(spec.params?.faultEvidence ? { faultEvidence: spec.params.faultEvidence } : {}), // #4006 — what the Faults pane built it from, and its extent
        ...(fit ? { contactFit: { points: fit.n, typicalMissM: +fit.typical.toFixed(2), worstMissM: +fit.worst.toFixed(2), meshCellM: Math.round(fit.cell) } } : {}), // #1171
        ...(cover?.left ? { contactsWithoutSurface: { left: cover.left, of: contactPts.length, byCut: cover.byCut, never: cover.never } } : {}), // #3152 — left out of contactFit
        ...(smoothReports.find((r) => r.meshName === spec.meshName) ? { clusteredContactsSmoothed: (({ smoothed, total, skipped }) => ({ smoothed, of: total, ...(skipped ? { skipped } : {}), method: "KDE (Scott, in the contacts' plane), nugget on points >= 2x even density and >= 0.5 of the max (von Harten et al. 2021)" }))(smoothReports.find((r) => r.meshName === spec.meshName)) } : {}), // #761
        generatedAt: new Date().toISOString(),
        solveSeconds: Math.round(baseSolveSeconds * 10) / 10, // #2383 — what this run cost, for the next one of its size
        // TASKS.csv #1101 — the points and orientations this run sent for this surface (world, unwarped, with nuggets)
        runId, inputs: captureInputs(spec, sidecarSpecs[specIndex], originRef.current),
        builtFrom: stackOpts.fromMap ? "map" : "holes", // TASKS.csv #5393
        ...(stackOpts.incropStack?.key ? { stack: stackOpts.incropStack.key } : {}), // TASKS.csv #5253 — the Strat. stack it came from
        ...(res.faultOffsets ? { faultOffsets: res.faultOffsets } : {}), // #1054 — which units each fault offset in this run
        ...((how) => (how ? { meshedBy: how } : {}))(res.remeshed?.split?.includes(spec.meshName) ? "GeoStrix, broken at the faults that offset it" : res.remeshed?.filled?.includes(spec.meshName) ? "GeoStrix: GemPy's own mesh had a hole" : null), // #5528, #5529
      };
      setImplicitSurfaces((p) => [...p, { id, name: spec.label, visible: true, vertexCount: sceneVerts.length /* #3045: the kept vertices */, faceCount: faces.length, type: spec.type || "other", relationships: [], params }]);
      // TASKS.csv #2058 (review #2013) — the same one-elevation-per-location check as Check relationships, said by the run itself: an
      // implicit 'Top of VANSS' folded back at 1 of 16 locations and only Check relationships reported it
      if (FOLD_CONTACT_TYPES.has(spec.type)) {
        const mq = meshQuery(), dipDeg = meshMeanDipDeg(mq.positions, mq.indices, "y"); // TASKS.csv #3777 — a steep contact has two elevations at one location: not tested, as in Check relationships
        const inv = dipDeg != null && dipDeg >= STEEP_DIP_DEG ? { sampled: 0 } : inversionCheck(mq, { up: "y" }); // #3119 — the query shared with the order check
        if (inv.sampled && inv.fraction > 0.05) folds.push(tr("\"{name}\" folds back over itself at {folded} of {sampled} sampled locations.", { name: spec.label, folded: inv.folded, sampled: inv.sampled }));
      }
    });
    // TASKS.csv #5253 — a new run of a Strat. stack hides (never deletes) what an earlier run of the same stack left showing; each keeps
    // hiddenByRun so the notice's Undo and Ctrl+Z (surfaceUndo.js) bring it back
    const away = owner.away(); // #5322 — another interpretation is shown: filed there, and what this run replaces is looked for there
    const hidPrev = stackOpts.incropStack?.key && addedLabels.length ? stackRerunHide(away ? asShown(away, implicitSurfacesRef?.current) : implicitSurfacesRef?.current, { key: stackOpts.incropStack.key, runId, names: addedLabels }) : [];
    if (away) fileAway({ to: away, surfaceIds: ownIds, hidden: hidPrev });
    else if (hidPrev.length) {
      for (const id of hidPrev) if (implicitMeshesRef.current[id]) implicitMeshesRef.current[id].visible = false;
      setImplicitSurfaces((p) => hideForRun(p, hidPrev, runId));
    }
    // TASKS.csv #5202 — incrop lines: where each top meets the ground (lib/incropLines.js, loaded only here), one Maps line layer; a rerun replaces its own
    if (incropSrc.length && addMapLayer) {
      const ic = await import("../../lib/incropLines.js"), o = originRef.current, [gx0, gy0, gx1, gy1] = clipGround.bbox;
      const groundAt = (x, y) => { // the clip's own memo: the same E / N keys
        if (x < gx0 || x > gx1 || y < gy0 || y > gy1) return NaN;
        const gk = `${x}|${y}`; let g = groundMemo.get(gk); if (g === undefined) groundMemo.set(gk, (g = clipGround.at(x, y))); return g;
      };
      const name = `Incrop lines (${incropSrc.map((s) => s.unit).join(", ")})`;
      const layer = ic.incropLayer(incropSrc.map((s) => ({ unit: s.unit, color: s.color, lines: ic.incropLines(s.verts.map((v) => [v.x + o.x, -v.z + o.y, v.y + o.z]), s.faces, groundAt) })), { name, stack: stackOpts.incropStack?.key });
      // #5248 — a rerun of the same stack updates its own layer (found by the stack, not the name), keeping the user's style
      const r = layer ? ic.incropRerun(mapLayers, layer, { stackKey: stackOpts.incropStack?.key, stackUnits: stackOpts.incropStack?.units }) : null;
      if (r) {
        r.remove.forEach((id) => removeMapLayer?.(id));
        if (r.update && updateMapLayer) updateMapLayer(r.update.id, r.update.patch);
        else { if (r.update) removeMapLayer?.(r.update.id); addMapLayer(layer); }
        setNotices((p) => [...p, notice(r.update && updateMapLayer ? "Incrop lines updated in Maps: {list}." : "Incrop lines added to Maps: {list}.", { list: layer.categories.map((c) => c.label).join(", ") })]);
      }
    }
    if (folds.length) setNotices((p) => [...p, notice("{list} {why} Check relationships lists it again with the other checks.", { list: folds.join(" "), why: tr(stackOpts.folded ? FOLD_EXPLAIN_FOLDED : FOLD_EXPLAIN) })]); // #2058; #5244: folded layers; #3777 — the reading once, after the list
    // TASKS.csv #512 — onlap stacks share one scalar field, so the sidecar sends each repeated pick once
    // TASKS.csv #1054 — what each fault offset, as GemPy applied it, and the limit no choice here can lift
    if (res.faultOffsets && Object.keys(res.faultOffsets).length) setNotices((p) => [...p, notice("Faults as solved: {list}. Each fault runs through the whole model box (GemPy here cannot end a fault).", { list: Object.entries(res.faultOffsets).map(([f, u]) => tr("{fault} offsets {units}", { fault: f, units: u.length ? u.join(", ") : tr("nothing") })).join("; ") })]);
    if (res.remeshed?.ramped?.length) setNotices((p) => [...p, notice("Drawn as a ramp through the fault: {list}.", { list: res.remeshed.ramped.join(", ") })]); // #5528 — rare: the fault's step could not be read from the solution
    if (res.orientationsDeduplicated > 0) setNotices((p) => [...p, notice("{orientationsDeduplicated} repeated orientation(s) were given to GemPy once rather than once per unit: in an onlap stack every unit shares one field, so the copies added solve time but no information.", { orientationsDeduplicated: res.orientationsDeduplicated })]);
    if (reachNotes.length) setNotices((p) => [...p, appendNotice(notice("Surfaces stop near their own contacts: {list}. For the solver the model box reaches {px} m (east-west), {py} m (north-south) and {pz} m (vertically) past these contacts, so its cells are {cell} m; the surfaces are cut back to the distances above. It was sized to these contacts, not to every hole in the project. Model settings changes the distance or fills the box.", { list: reachNotes.join("; "), px: Math.round(boxPadM.x), py: Math.round(boxPadM.y), pz: Math.round(boxPadM.z), cell: Math.round(Math.max(...blockCellsM(extent, resolution))) /* #2624: the shaped block */ }) /* box pads, cells: #2229 */,
      vPad != null && colHit ? " " + tr("Its height follows the drilling under it ({area}): RL {top} ({topHole}) to RL {bottom} ({bottomHole}), each hole to its logged depth.", { area: modelArea === "checked" ? tr("the holes checked in the Holes list") : tr("every hole in the box"), top: Math.round(colHit.max + (originRef.current?.z || 0)), topHole: colHit.maxHole ?? "?", bottom: Math.round(colHit.min + (originRef.current?.z || 0)), bottomHole: colHit.minHole ?? "?" }) /* project RL: + the scene origin, as extentOrigin (#1378) */ : "") /* #2616 */]);
    if (missing.length) setNotices((p) => [...p, asFailure(notice("GemPy returned no mesh for: {missing} (try adding more points or a wider spread of orientations for those).", { missing: missing.join(", ") }))]);
    // TASKS.csv #2376 (review #2325, WA uranium) — the stack's surfaces cannot cross (one field), but their order is the field's level at
    // each one's own contacts and can come out unlike the order given: said from the surfaces as drawn, at every collar they reach
    if (orderSurfs.length > 1) {
      let yLo = Infinity, yHi = -Infinity;
      const surfaces = orderSurfs.map((o) => {
        for (const v of o.verts) { if (v.y < yLo) yLo = v.y; if (v.y > yHi) yHi = v.y; }
        return { label: o.label, package: o.package, q: o.meshQuery().query }; // #3119 — the fold check's query, or built here once
      });
      const holes = traces.filter((t) => t.pts?.length && (modelArea !== "checked" || visibleHoles?.[t.hole_id] !== false)).map((t) => ({ x: t.pts[0].x, z: t.pts[0].z })); // the Model area's holes: #2905 (293 counted on a 228-hole area)
      const ord = stackOrderAtHoles(surfaces, holes, { yLo: yLo - 10, yHi: yHi + 10 });
      const checked = Math.max(0, ...ord.pairs.map((q) => q.of));
      if (ord.outOfOrder.length) {
        const list = ord.outOfOrder.map((q) => tr("{older} lies above {younger} at {above} of {of} holes (by up to {worst} m)", { older: q.older, younger: q.younger, above: q.above, of: q.of, worst: q.worstM.toFixed(1) })).join("; ");
        setNotices((p) => [...p, notice("Out of order at the collars: {list}. A stack is one field, so its surfaces cannot cross, but each is that field's level at its own contacts, and here they came out in a different order from the one given. A model box too coarse for the units' thickness is a usual cause (the contact fit above says how far each surface misses its picks); one Explicit surface per unit, from its logged tops, follows the picks exactly.", { list })]);
      } else if (checked) setNotices((p) => [...p, infoNotice(tr("In order at the collars: each surface of the stack lies below the one above it at the {n} collars both reach.", { n: checked }))]);
    }
    // TASKS.csv #2470 — with no terrain: the collar surface was used, or why not
    if (ground.kind === "collars") setNotices((p) => [...p, notice("No terrain is loaded, so the surfaces and the block were cut at the collar surface: the ground interpolated between the {n} collars, inside their footprint. A terrain (Maps > Terrain) gives the real ground.", { n: ground.collars })]);
    else if (ground.why === "underground") setNotices((p) => [...p, notice("No terrain is loaded and the collars look drilled from underground, so nothing was cut at the ground: the surfaces may run above it.")]);
    { const tall = boxTallerThanDrilling(extent, traces); if (tall) setNotices((p) => [...p, notice("The model box is {r} times as tall as the drilling in it ({box} m against {drill} m), so most of each unit volume is rock no hole reached.", { r: tall.ratio.toFixed(1), box: Math.round(tall.boxM), drill: Math.round(tall.drillM) })]); }
    if (nonFinite.length) setNotices((p) => [...p, notice("GemPy returned some invalid (NaN) vertices — the surface is shown without the triangles that used them, so it may have holes: {nonFinite}. Usually too few points / orientations for the extent or resolution.", { nonFinite: nonFinite.join("; ") })]); // #314
    if (badFaces.length) setNotices((p) => [...p, asFailure(notice("GemPy returned triangles that point at missing vertices; they were left out: {badFaces}.", { badFaces: badFaces.join("; ") }))]); // #4636
    // TASKS.csv #356 — model vs logs, and unit volumes, from the lithology block. Every logged interval of a
    // modelled unit (by its code / group codes) is sampled at its midpoint in the model; the report says
    // what share of the logged metres the model puts in the same unit, per unit and the worst holes.
    // Volumes are INSIDE the model extent only (a box around the data), so they are not unit sizes in the
    // ground, and nothing here is a resource.
    // TASKS.csv #593 — the block was asked for but did not come back (an older engine, or the sync fallback before
    // it forwarded the request): say why the model check, volumes and "Add as block model" are missing
    if (!res.block) setNotices((p) => [...p, asFailure(notice("The Python engine did not return the model's lithology block, so the model check, unit volumes and \"Add as block model\" are not available for this run. Updating GeoStrix (its engine is bundled) brings them back."))]);
    // TASKS.csv #1684 — a "Base of X" run (one overburden_base surface): GemPy's block labels the volume UNDER a surface with
    // that surface's unit, but here the unit lies ABOVE its base and what lies below is not modelled, so the labels are
    // swapped before the model check, the volumes, the sections and "Add as block model" read them
    const baseRun = specs.length === 1 && specs[0].type === "overburden_base";
    const bodyRun = specs.length === 1 && (specs[0].type === "dyke" || specs[0].type === "breccia_body"); // #5588: all under its top, to the box floor, is not the body: no volume for it
    if (res.block && baseRun) res.block = { ...res.block, labels: [specs[0].meshName, ...res.block.labels.slice(1).map(() => null)] };
    if (res.block) {
      const codeToUnit = new Map();
      specs.forEach((sp) => { if (!sp.mcode) (sp.codes || [sp.meshName]).forEach((c) => codeToUnit.set(c, sp.meshName)); });
      // TASKS.csv #599 — units modelled from modelling codes are checked interval by interval against each
      // interval's own code (DACT1 / DACT2 both come from logged DACT: the logged code can't tell them apart)
      const mcodeUnits = new Set(specs.filter((sp) => sp.mcode).map((sp) => sp.meshName));
      const unitOfRow = (r) => { if (mcodeUnits.size) { const ec = effectiveCode(r, mcRef.current, mcodeGroupOf); if (mcodeUnits.has(ec)) return ec; } return codeToUnit.get(r.value); };
      // TASKS.csv #756 — the exact unit at each midpoint when the engine evaluated them (same numbering as the block);
      // a midpoint outside the model box keeps no unit, so it counts as "outside the model" as before
      const exact = Array.isArray(res.evaluated) && res.evaluated.length === evalRows.length + mapApi.length + secApi.length;
      if (exact) {
        const [x0, x1, y0, y1, z0, z1] = res.block.extent;
        evalRows.forEach((q, i) => { if (q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1 && q.z >= z0 && q.z <= z1) q.modelled = res.block.labels[res.evaluated[i] - 1] ?? null; });
      }
      // TASKS.csv #679 — with a trend the midpoints are already in the warped frame the block was solved in
      const samples = [];
      evalRows.forEach((q) => {
        const unit = unitOfRow(q.row);
        if (unit == null) return;
        samples.push({ hole_id: q.hole_id, x: q.x, y: q.y, z: q.z, metres: q.row.to - q.row.from, logged: unit, ...("modelled" in q ? { modelled: q.modelled } : {}) });
      });
      const chk = checkAgainstLogs(res.block, samples);
      // TASKS.csv #679 — a warped block's cells are tilted boxes in real space, which a block model (axis-aligned cells)
      // and the modelled-unit layer (which samples the block at real positions) can't use as they are: resample it onto
      // an axis-aligned real-space grid over the data's own padded box first
      let lbBlock = res.block;
      if (anisotropy.enabled) {
        const rx = minMax(extentApiPts.map((q) => q.x)), ry = minMax(extentApiPts.map((q) => q.y)), rz = minMax(extentApiPts.map((q) => q.z));
        const realExtent = [...pad(rx.min, rx.max), ...pad(ry.min, ry.max), ...pad(rz.min, rz.max)];
        lbBlock = resampleWarpedBlock(res.block, realExtent, (q) => anisoWarpPoint(q, anisoCenter, anisoBasis, anisoScl));
      }
      // TASKS.csv #1029 — no rock above the ground: the block model / unit volumes block, and the block the unit volumes
      // are counted on (the solved one: through the unwarp when a trend stretched it), are cut at the terrain, as the
      // surfaces are (#358, the same "clip to topography" choice)
      let volBlock = res.block, airCut = 0;
      if (clipGround) {
        const o = originRef.current;
        const groundOf = cutGround.at; // #2470 — the terrain, or the collar surface; #5295: past the terrain, its edge
        const real = (q) => ({ x: q.x + o.x, y: q.y + o.y, z: q.z + o.z });
        const unwarp = anisotropy.enabled ? ((u) => (q) => real(anisoWarpPoint(q, anisoCenter, anisoBasis, u)))(invScales(anisoScl)) : real;
        // TASKS.csv #3119 — with no trend the two are the same block in the same frame: cut once (each cut asked the ground at every
        // column: 9,216 lookups twice on WA iron)
        const same = lbBlock === res.block && unwarp === real;
        const lc = capBlockAtGround(lbBlock, groundOf, real);
        lbBlock = lc.block;
        const vc = same ? lc : capBlockAtGround(res.block, groundOf, unwarp);
        volBlock = vc.block; airCut = vc.cut;
      }
      // TASKS.csv #817 — the ground above the youngest modelled top. It was labelled after specs[0], which is a FAULT whenever
      // faults are solved with the stack (they come first): "above the top of Fault Thrust Fault 1". Now the first
      // non-fault surface; and a model from the map names it as the youngest map unit itself (stackOpts.aboveUnit), so the
      // predicted map scores it against that unit instead of leaving it grey and unscored (Perk-Rocky: andesite, 23 km2).
      const topSpec = specs.find((sp) => !sp.fault) || specs[0];
      const aboveUnit = stackOpts.aboveUnit || null;
      const aboveText = aboveUnit || (baseRun ? topSpec.meshName : `above the top of ${topSpec.meshName} (not modelled)`); // baseRun: #1684 (the unit is above its base)
      const unitSpecs = specs.filter((sp) => !sp.fault);
      // TASKS.csv #2917 (review #2876, WA iron) — the unit under the run's LAST top has no modelled base: it is everything down to the box
      // floor ('TNAM 26.8 Mm3' for a 0.7-0.8 Mm3 strand). Said as such; the floor's RL in real space (none with a trend's warped frame).
      const lowestOpen = !baseRun && unitSpecs.length ? { unit: unitSpecs[unitSpecs.length - 1].meshName, top: unitSpecs[unitSpecs.length - 1].label, floorRL: anisotropy.enabled ? null : Math.round(res.block.extent[4] + originRef.current.z) } : null;
      // TASKS.csv #759 — each evaluated section's units (packed), keyed by section id with the line it was evaluated on
      const secResults = {};
      if (exact && secGrids.length) {
        const [bx0, bx1, by0, by1, bz0, bz1] = res.block.extent;
        const aboveSec = aboveText; // #817
        let off = evalRows.length + mapApi.length;
        secGrids.forEach(({ sc, grid }) => {
          const units = grid.nodes.map((_, k) => {
            const q = secApi[off - evalRows.length - mapApi.length + k];
            if (!(q.x >= bx0 && q.x <= bx1 && q.y >= by0 && q.y <= by1 && q.z >= bz0 && q.z <= bz1)) return null;
            const id = res.evaluated[off + k];
            return id <= 1 ? aboveSec : res.block.labels[id - 1] ?? null;
          });
          off += grid.nodes.length;
          secResults[sc.id] = { ax: sc.ax, ay: sc.ay, bx: sc.bx, by: sc.by, grid: { len: grid.len, z0: grid.z0, z1: grid.z1, nx: grid.nx, ny: grid.ny, dl: grid.dl, dz: grid.dz, ij: Int32Array.from(grid.nodes, (n) => n.j * grid.nx + n.i) }, units: packUnits(units) };
        });
        setNotices((p) => [...p, notice(secGrids.length > 1 ? "Modelled units evaluated exactly on {secGrids} saved cross-sections ({v2}; {secApi} points in the same solve): open a section to see them behind the logged holes. Other sections show the model read from its block (coarser)." : "Modelled units evaluated exactly on {secGrids} saved cross-section ({v2}; {secApi} points in the same solve): open a section to see them behind the logged holes. Other sections show the model read from its block (coarser).", { secGrids: secGrids.length, v2: secGrids.map(({ sc, grid }) => `${sc.name} every ${Math.round(grid.dl)} m`).join(", "), secApi: secApi.length.toLocaleString() })]);
      }
      // TASKS.csv #5231 — a layer-cake's units are the slabs between its gridded tops: 'Add unit volumes' builds those (unitVolumes.slabShell), not
      // the block grid's cells, with the ground at each node when the run is cut at it (as the block is, #1029)
      const { refineSlabs, slabFactor } = cakeRun && res.cake?.slabs ? await import("../../lib/layerCake.js") : {}; // on use, as the run's own
      const cakeSlabs = cakeRun && res.cake?.slabs && !anisotropy.enabled ? (() => {
        const sl = res.cake.slabs, o = originRef.current;
        // on nodes at the block size, not the cake's own (half the hole spacing): the ground cut a seam at those steps (#5231 follow-up)
        const ground = clipGround ? (x, y) => { const v = cutGround.at(x + o.x, y + o.y); return Number.isFinite(v) ? v - o.z : NaN; } : null;
        return refineSlabs(sl, slabFactor(sl, res.block.extent, res.block.resolution), ground);
      })() : null;
      // TASKS.csv #5524 — a GemPy run's units the same way, between its own surfaces: the block's cells are 20-50 m, a cover or a seam is not. Not where
      // the layers turn over (one height per place no longer holds) nor with a trend (the block is solved in a stretched frame): the cells, with their +/-
      const runSlabs = cakeSlabs || (cakeRun || anisotropy.enabled ? null : await (async () => {
        const o = originRef.current, { slabsFromSurfaces } = await import("../../lib/surfaceSlabs.js");
        return slabsFromSurfaces({ block: res.block, surfaces: res.surfaces, names: baseRun ? [specs[0].meshName] : null, ground: clipGround ? (x, y) => { const v = cutGround.at(x + o.x, y + o.y); return Number.isFinite(v) ? v - o.z : NaN; } : null }).slabs || null;
      })());
      const youngest = stackOpts.unitAbove && !res.block.labels.includes(stackOpts.unitAbove) ? { unit: stackOpts.unitAbove, ground: !!clipGround } : null; // #5524 (#4123) — it has no top of its own
      setLastLithBlock({ ...(lowestOpen ? { openBelow: lowestOpen } : {}) /* #2917 — for 'Add unit volumes' */, ...(baseRun ? { belowBase: topSpec.meshName } : {}) /* #5498 */, ...(youngest ? { youngest } : {}) /* #5524 */, interp: owner.id() /* #5322 */, ...(runSlabs ? { slabs: runSlabs } : {}) /* #5231, #5524 */, ...(Object.keys(secResults).length ? { sections: secResults, aboveLabel: aboveText } : {}), ...(exact ? { intervals: evalRows.filter((q) => "modelled" in q).map((q) => ({ hole_id: q.hole_id, from: q.row.from, to: q.row.to, logged: q.row.value, modelled: q.modelled })) } : {}), block: lbBlock, ...(clipTerrain ? { cutAtTerrain: clipTerrain.name || "terrain" } : {}), units: specs.map((sp) => ({ name: sp.meshName, label: sp.meshName, color: sp.color })), origin: { ...originRef.current }, when: new Date().toLocaleTimeString(), title: `${unitSpecs.length > 1 ? `stack ${unitSpecs.map((sp) => sp.meshName).join(" over ")}` : unitSpecs[0]?.label || unitSpecs[0]?.meshName || ""}${unitSpecs.length < specs.length ? `, ${specs.length - unitSpecs.length} fault(s)` : ""}`, structural: trendTool === "structural", /* #1554 — "stack" only for several units; a structure run offers no unit volumes */ matchedPct: chk.total ? Math.round((100 * chk.matched) / chk.total) : null });
      // TASKS.csv #679 — the trend's scales multiply to 1 (trendScales: iso / max * iso / int * iso / min), so a warped
      // cell has the volume of its real-space parallelepiped; dividing by the product keeps that true if it ever isn't
      const warpDet = anisotropy.enabled ? anisoScl.major * anisoScl.semiMajor * anisoScl.minor : 1;
      const loggedMetres = new Map(chk.units.map((u) => [u.unit, u.logged])); // #1189 — no logged metres: no volume to quote
      // #1684 — the overburden above its base reaches the top of the model box unless a terrain caps it: no volume to quote then
      // TASKS.csv #5524 — the figures 'Add unit volumes' gives: it read 2.9 Mm³ from the cells where the same model's solid was 3.79
      const uv = await import("../../lib/unitVolumes.js"), volLb = { block: volBlock, youngest, slabs: runSlabs }, vu = uv.volumeUnits(volLb);
      const cellBand = runSlabs ? null : uv.blockUnitStats({ ...volBlock, labels: volBlock.labels.map((l, i) => l ?? vu.find((u) => u.at === i)?.label ?? null) }).units;
      const counts = runSlabs ? vu.map((u) => ({ name: u.label, volume: uv.slabVolume(volLb, u) })) : unitVolumes({ ...volBlock, labels: volBlock.labels.map((l, i) => l ?? vu.find((u) => u.at === i)?.label ?? null) }).map((v) => ({ ...v, band: (cellBand[v.name]?.bandM3 || 0) / warpDet }));
      const vols = counts.filter((v) => v.name && !(Math.round(loggedMetres.get(v.name) ?? 1) === 0) && !(baseRun && !clipGround) && !(bodyRun && v.name === lowestOpen?.unit)).map((v) => ({ ...v, volume: v.volume / warpDet })); // #1029 — below the ground
      const pct = (a, b) => (b > 0 ? `${Math.round((100 * a) / b)}%` : "—");
      const fmtVol = (v) => fig(v >= 1e9 ? `${(v / 1e9).toFixed(2)} km³` : `${(v / 1e6).toFixed(1)} Mm³`);
      const thickMiss = new Map((res.cake?.report?.thicknessMiss || []).map((m) => [m.unit, m.worst])); // TASKS.csv #5233 — as the grid gives it at the picks
      const perUnit = chk.units.map((u) => `${u.unit} ${pct(u.matched, u.logged)} of ${Math.round(u.logged)} m${thickMiss.has(u.unit) ? tr(", thickness within {m} m", { m: thickMiss.get(u.unit).toFixed(2) }) : ""}${u.mostOftenModelledAs !== undefined && u.matched < u.logged ? ` (otherwise mostly modelled as ${u.mostOftenModelledAs ?? (baseRun ? "below its base" : "above the modelled tops")})` : ""}`).join("; "); // baseRun: #1684
      const worst = chk.holes.filter((h) => h.logged >= 5).slice(0, 3).map((h) => `${h.hole_id} ${pct(h.matched, h.logged)}`).join(", ");
      // TASKS.csv #1190 — a trend tripled a "unit volume" because the padded box of the stretched points is a much bigger volume: say so, so two runs are not compared by it
      if (anisotropy.enabled) {
        // TASKS.csv #2617 (re-test of #2528) — the box the same data get WITHOUT a trend, by the same padding rules as that branch (reachPad
        // across, verticalPad on the drilled column), not the bare data span no run uses ('0.0 km³'); both in Mm³ under 1 km³, with the direction
        const volNT = reachLib?.noTrendBoxVolume ? reachLib.noTrendBoxVolume(extentApiPts, { column: colHit /* real space; colR may be the warped range */, reachM: reachOf.size ? Math.max(...[...reachOf.values()].map((f) => f.margin)) : 0, capM: MODEL_EXTENT_PAD_M })
          : (() => { const r = (k) => { const v = extentApiPts.map((q) => q[k]); return Math.max(1, arrMax(v) - arrMin(v)); }; const pp = (sp) => Math.min(sp * 0.15, MODEL_EXTENT_PAD_M); return ["x", "y", "z"].reduce((acc, k) => acc * (r(k) + 2 * pp(r(k))), 1); })(); // no contact reach: the plain 15 % pad
        const volT = ((extent[1] - extent[0]) * (extent[3] - extent[2]) * (extent[5] - extent[4])) / warpDet;
        setNotices((p) => [...p, notice(volT >= volNT ? "With a trend the model box is about {a}, larger than the {b} the same data get without one (the same padding rules), so a unit's volume cannot be compared between the two runs." : "With a trend the model box is about {a}, smaller than the {b} the same data get without one (the same padding rules), so a unit's volume cannot be compared between the two runs.", { a: fmtVol(volT), b: fmtVol(volNT) })]);
      }
      if (res.cake) setNotices((p) => [...p, cakeNotice()]); // #2905
      if (chk.total > 0) setNotices((p) => [...p, notice("Model check{v}: the model puts {v2} of {v3} logged metres of the modelled units in the unit they were logged as. By unit: {perUnit}.{v4}{v5} Unit volumes inside the model box ({v6}) are bounded by that box and are not resource figures.{v8}{v7}", { v8: clipGround ? (clipGround.kind === "terrain" ? tr(" They and the lithology block are cut at the terrain ({cells} cells above the ground left out).", { cells: airCut.toLocaleString() }) : tr(" They and the lithology block are cut at the collar surface ({cells} cells above it left out).", { cells: airCut.toLocaleString() })) : "" /* #2470 */, v: exact ? tr(" (each interval's midpoint evaluated exactly)") : tr(" (read from the {modelResolution}³ block)", { modelResolution }), v2: pct(chk.matched, chk.total), v3: Math.round(chk.total), perUnit, v4: worst ? tr(" Least reproduced holes: {worst}.", { worst }) : "", v5: chk.outside ? tr(" {v} m fell outside the model extent.", { v: Math.round(chk.outside) }) : "", v6: vols.length ? vols.map((v) => (lowestOpen && v.name === lowestOpen.unit ? (lowestOpen.floorRL != null ? tr("below {top}, to the box floor at RL {rl}: {vol}", { top: lowestOpen.top, rl: lowestOpen.floorRL, vol: fmtVol(v.volume) }) : tr("below {top}, to the box floor: {vol}", { top: lowestOpen.top, vol: fmtVol(v.volume) })) : `${v.name} ${fmtVol(v.volume)}${v.band ? ` ± ${fmtVol(v.band)}` : ""}`)).join(", ") : baseRun ? tr("none: {unit} lies above its base and nothing caps it without a terrain", { unit: specs[0].meshName }) : tr("none"), v7: anisotropy.enabled ? tr(" With the {trendWord} \"{v}\" the model is solved in a stretched frame; the check, volumes and \"Add as block model\" all account for it.", { trendWord, v: anisotropy.params?.trend || tr("unnamed") }) : "" })]);
      { const bn = baselineNotice(chk); if (bn) setNotices((p) => [...p, bn]); } // #1687 — what a trivial model would score
      // TASKS.csv #3262 — the other side: the logged metres of other rock the model puts inside a modelled unit
      if (chk.total > 0) {
        const others = evalRows.filter((q) => unitOfRow(q.row) == null).map((q) => ({ x: q.x, y: q.y, z: q.z, metres: q.row.to - q.row.from, ...("modelled" in q ? { modelled: q.modelled } : {}) }));
        const tally = modelledAsTally(res.block, samples, others), worst = tally.units[0];
        if (worst && tally.otherIn >= 0.1 * tally.otherTotal && worst.otherIn > 0) setNotices((p) => [...p, notice("Model check, the other side: the model also puts {m} of the {total} logged metres of other rock inside the modelled units. Of the {called} m it calls {unit}, {share} % were logged as {unit}: its volume overstates the unit by as much.", { m: Math.round(tally.otherIn).toLocaleString(), total: Math.round(tally.otherTotal).toLocaleString(), called: Math.round(worst.called).toLocaleString(), unit: worst.unit, share: Math.round((100 * worst.loggedAs) / worst.called) })]);
      }
      // TASKS.csv #758 — the predicted geological map, and how it compares with the mapped geology
      if (mapGrid && exact && addRaster) {
        const [bx0, bx1, by0, by1, bz0, bz1] = res.block.extent;
        const off = evalRows.length;
        // id 1 (label null) is the ground ABOVE the youngest modelled top: younger rock this model does not include -
        // real ground, drawn in grey and named, not left blank (found live on Harry: 56% of the nodes looked empty)
        const aboveLabel = aboveText; // #817
        let outsideBox = 0;
        const mapUnits = mapApi.map((q, k) => {
          if (!(q.x >= bx0 && q.x <= bx1 && q.y >= by0 && q.y <= by1 && q.z >= bz0 && q.z <= bz1)) { outsideBox++; return null; }
          const id = res.evaluated[off + k];
          return id <= 1 ? aboveLabel : res.block.labels[id - 1] ?? null;
        });
        const colorOfUnit = new Map([...specs.map((sp) => [sp.meshName, sp.color || colorForLithology(sp.meshName)]), ...(baseRun ? [] : [[aboveLabel, aboveUnit ? stackOpts.aboveColor || colorForLithology(aboveUnit) : "#d4d4d4"]])]); // a base run's cover is above its base and keeps its own colour: it was painted grey // aboveColor: #3989, the map's
        const px = unitRaster(mapGrid, mapUnits, (u) => colorOfUnit.get(u) || colorForLithology(u));
        const cv = document.createElement("canvas");
        cv.width = mapGrid.nx; cv.height = mapGrid.ny;
        cv.getContext("2d").putImageData(new ImageData(px, mapGrid.nx, mapGrid.ny), 0, 0);
        const covered = mapUnits.filter((u) => u != null && (aboveUnit || baseRun || u !== aboveLabel)).length;
        const aboveN = baseRun ? 0 : mapUnits.filter((u) => u === aboveLabel).length;
        const agreements = (mapLayers || []).filter((l) => l.styleField && l.geomType !== "line" && l.geomType !== "polyline" && l.geomType !== "point") // #817: the importer names line layers "polyline"
          .map((l) => mapAgreement(mapGrid, mapUnits, l, [...unitSpecs.map((sp) => sp.meshName), ...(aboveUnit ? [aboveUnit] : [])])).filter((a) => a && a.mappedNodes); // #817: faults are not map units
        const cellM = Math.round((mapGrid.dx + mapGrid.dy) / 2);
        const mapName = `Predicted geology (${[...(aboveUnit ? [aboveUnit] : []), ...unitSpecs.map((sp) => sp.meshName)].join(" over ")})`; // #817: units only
        (rasters || []).filter((r) => r.name === mapName && r.provenance?.tool === PREDICTED_TOOL).forEach((r) => removeRaster?.(r.id)); // a rerun replaces it (#3989: it read includes("#758"), which no tool string had: every rerun added a copy)
        addRaster({
          name: mapName, bbox: mapGrid.bbox, dataUrl: cv.toDataURL("image/png"), drapeMode: "terrain", opacity: 0.8,
          provenance: { tool: PREDICTED_TOOL /* TASKS.csv #758 */, cellM, nodes: mapGrid.nodes.length, nodesWithAUnit: covered, nodesAboveYoungestTop: aboveN, nodesOutsideModel: outsideBox, units: specs.map((sp) => sp.meshName), terrain: mapTerrain.name || "terrain",
            note: baseRun ? tr("the model's unit at the ground, evaluated at each node in the same solve; blank below the base and outside the model box") : tr("the model's unit at the ground, evaluated at each node in the same solve; grey where the ground is above the youngest modelled top; blank outside the model box"), agreement: agreements.map((a) => ({ layer: a.layer, field: a.field, overall: a.overall, units: a.units.map((u) => ({ unit: u.unit, pct: u.pct, nodes: u.nodes })) })) },
        });
        // TASKS.csv #3989 — Model from map: the fit against the run's own map layer, for the panel's card, and where the model differs from it
        // (an overlay draped on the terrain, hidden until the card's toggle shows it; a rerun replaces it)
        if (stackOpts.mapLayer && stackOpts.onFit) {
          const fit = fitToMap(mapGrid, mapUnits, stackOpts.mapLayer, stackOpts.mapField, [...unitSpecs.map((sp) => sp.meshName), ...(aboveUnit ? [aboveUnit] : [])]);
          if (fit) {
            const dName = `Where the model differs from the map (${stackOpts.mapLayer.name || stackOpts.mapField})`;
            (rasters || []).filter((r) => r.name === dName && r.provenance?.tool === DIFFER_TOOL).forEach((r) => removeRaster?.(r.id));
            const dc = document.createElement("canvas");
            dc.width = mapGrid.nx; dc.height = mapGrid.ny;
            dc.getContext("2d").putImageData(new ImageData(fit.px, mapGrid.nx, mapGrid.ny), 0, 0);
            const rid = addRaster({ name: dName, bbox: mapGrid.bbox, dataUrl: dc.toDataURL("image/png"), drapeMode: "terrain", opacity: 0.9, visible: false, provenance: { tool: DIFFER_TOOL, cellM, differ: fit.differ, compared: fit.compared, overall: fit.overall /* #4037: the guide's step 7 */ } });
            stackOpts.onFit({ overall: fit.overall, units: fit.units, unscored: fit.unscored, differ: fit.differ, compared: fit.compared, overlapNodes: fit.overlapNodes, cellM, show: (on) => updateRaster?.(rid, { visible: !!on }) });
          }
        }
        const pctTxt = (v) => (v == null ? "—" : `${Math.round(100 * v)}%`);
        const agreeTxt = agreements.length
          ? agreements.map((a) => ` Against the mapped geology "${a.layer}" (field ${a.field}): the model agrees on ${pctTxt(a.overall)} of the mapped ground where it has a unit of the same name — ${a.units.filter((u) => u.inModel).slice(0, 6).map((u) => `${u.unit} ${pctTxt(u.pct)}${u.pct != null && u.pct < 0.5 && u.modelledAs[0] ? ` (mostly modelled as ${u.modelledAs[0].unit})` : ""}`).join(", ") || "no mapped unit shares a name with a model unit"}.${a.unmatchedMapUnits.length ? ` Mapped units with no model unit of that name (not scored): ${a.unmatchedMapUnits.slice(0, 6).join(", ")}${a.unmatchedMapUnits.length > 6 ? "…" : ""}.` : ""}${a.overlapNodes ? ` ${overlapNote(a.overlapNodes)}` : ""}`).join("")
          : " No mapped geology polygons with a unit field are loaded, so there is nothing to compare it with.";
        setNotices((p) => [...p, baseRun ? notice("Predicted geology added to Maps: {unit} on {covered} of {nodes} terrain nodes.", { unit: aboveLabel, covered: covered.toLocaleString(), nodes: mapGrid.nodes.length.toLocaleString() }) : aboveUnit
          ? notice("Predicted geological map added to Maps / rasters (draped on the terrain): the model's unit at the ground surface, every {cellM} m over {nodes} terrain nodes: {covered} in a modelled unit ({aboveN} of them in {unit}, the youngest, above the top of {meshName}){v}.{agreeTxt}", { cellM, nodes: mapGrid.nodes.length.toLocaleString(), covered: covered.toLocaleString(), aboveN: aboveN.toLocaleString(), unit: aboveUnit, meshName: topSpec.meshName, v: outsideBox ? tr(", {outsideBox} outside the model box (blank)", { outsideBox: outsideBox.toLocaleString() }) : "", agreeTxt })
          : notice("Predicted geological map added to Maps / rasters (draped on the terrain): the model's unit at the ground surface, every {cellM} m over {nodes} terrain nodes: {covered} in a modelled unit, {aboveN} above the top of {meshName} (younger rock this model does not include, grey){v}.{agreeTxt} A model can match every hole and still contradict the outcrop — this is the check for that.", { cellM, nodes: mapGrid.nodes.length.toLocaleString(), covered: covered.toLocaleString(), aboveN: aboveN.toLocaleString(), meshName: topSpec.meshName, v: outsideBox ? tr(", {outsideBox} outside the model box (blank)", { outsideBox: outsideBox.toLocaleString() }) : "", agreeTxt })]);
      } else if (!mapTerrain && exact) {
        setNotices((p) => [...p, notice("No terrain is loaded, so no predicted geological map was made (it needs the ground surface to evaluate the model on).")]);
      }
    }
    if (newMeshes.length) {
      // TASKS.csv #274 — the effective potential-field range is now part of what a run reports. Without
      // it, two runs of the same job that came back looking different had no visible reason why.
      const rangeNote = res.rangeUsed != null
        ? tr(" Interpolation: {v}, potential-field range {rangeUsed}{v2}.", { v: specs.length > 1 ? (stackOpts.packages > 1 ? tr("{n} conformable packages, each truncating the ones below", { n: stackOpts.packages }) : relation === "erode" ? tr("erosional (each unit truncates those below)") : tr("conformable (one shared field: units keep a thickness everywhere)")) : tr("single surface"), rangeUsed: res.rangeUsed.toFixed(3), v2: res.rangeDefault != null && Math.abs(res.rangeUsed - res.rangeDefault) > 1e-9 ? tr(" (GemPy's own default {rangeDefault} x {rangeMultiplier})", { rangeDefault: res.rangeDefault.toFixed(3), rangeMultiplier }) : tr(" (GemPy's own default)") })
        : "";
      // TASKS.csv #1337 — which holes a code's contacts come from, so a hole nobody meant to include is seen. Here, not where the
      // points are gathered: only the last few notices are on screen once a run ends.
      specs.filter((s) => s.contactHoles?.length).forEach((s) => setNotices((p) => [...p, notice("{unitName}: contacts come from these holes: {list}.", { unitName: s.meshName, list: [...s.contactHoles.slice(0, 30).map(([h, n]) => `${h} (${n})`), ...(s.contactHoles.length > 30 ? [tr("+{n} more", { n: s.contactHoles.length - 30 })] : [])].join(", ") })]));
      setNotices((p) => [...p, notice(newMeshes.length > 1 ? "Added {newMeshes} surfaces: {v2}.{rangeNote}" : "Added {newMeshes} surface: {v2}.{rangeNote}", { newMeshes: newMeshes.length, v2: addedLabels.map((l) => `"${l}"`).join(", "), rangeNote })]);
      // TASKS.csv #5253 — one line, its Undo the only action: the earlier run's surfaces shown again, this run's kept
      if (away) setNotices((p) => [...p, notice("The model is in \"{name}\", where its run started.", { name: away.name })]);
      else if (hidPrev.length) setNotices((p) => [...p, { ...notice("Hid {n} surface(s) of this stack's last run.", { n: hidPrev.length }), action: { label: tr("Undo"), run: () => setImplicitSurfaces((q) => { const r = showHiddenBy(q, [runId], { clear: true }); for (const id of r.ids) if (implicitMeshesRef.current[id]) implicitMeshesRef.current[id].visible = true; return r.list; }) } }]);
      // Fit the camera to all newly-created meshes together (not just one) — without this, a
      // successful run can be visually indistinguishable from a silent failure: the mesh is added to
      // the scene but the camera doesn't move, so unless it happens to land inside the current view
      // the user sees nothing change and assumes the button did nothing.
      const box = new THREE.Box3();
      newMeshes.forEach((m) => box.expandByObject(m));
      if (!away) fitBox(box);
    }
    // ---------- TASKS.csv #52 (a) — spread across N realisations ----------
    // Re-runs the SAME model (same extent, resolution, range, relation, anisotropy) with its interface
    // points and orientations perturbed by the sigmas the user typed, and measures, for every vertex of
    // the base surface, how far each realisation's surface lies from it. See lib/surfaceSpread.js's
    // header for why this is a sensitivity spread and not a "confidence": no posterior, no invented prior.
    // Budgeted by the MEASURED cost of the base run just made, not by an assumption — #52's first gate.
    if (stackOpts.ensemble && ensembleBase) {
      const ens = stackOpts.ensemble;
      const { spec: bSpec, sceneVerts: bVerts } = ensembleBase;
      // ADAPTIVE, not a cap computed up front. The first version divided the budget by the base run's
      // time, but the base run is the COLD one: measured on the Harry sample (DACT, 88 points, 317
      // orientations, 36^3) it took 120.6 s against 92.7 s for each warm realisation after it, so an
      // up-front cap under-ran the budget by ~25%. Now each realisation starts only if the average so far
      // (the base run's time until there is one) says it will finish inside the budget.
      const n = Math.max(1, Math.floor(ens.n));
      const estPerRun = Math.max(0.2, baseSolveSeconds);
      if (ens.budgetS < 3 * estPerRun * 0.7) {
        setNotices((p) => [...p, notice("Sensitivity not run: the base run took {estPerRun} s, so a {budgetS} s budget cannot fit even 3 realizations, and a spread from 1-2 runs means nothing. Raise the time budget, or lower the model resolution.", { estPerRun: estPerRun.toFixed(1), budgetS: ens.budgetS })]);
        return;
      }
      setNotices((p) => [...p, notice("Sensitivity: running up to {n} realizations of \"{label}\" within {budgetS} s (the base run took {estPerRun} s; the first run is usually the slowest).", { n, label: ensembleBase.spec.label, budgetS: ens.budgetS, estPerRun: estPerRun.toFixed(1) })]);
      const seed = Number.isFinite(ens.seed) ? ens.seed : (Date.now() % 2147483647);
      const rng = makeRng(seed);
      const ac = new AbortController();
      modelAbortControllerRef.current = ac;
      job.cancel = () => ac.abort("project-closed"); // TASKS.csv #3953 — closing the project stops the realizations
      setImplicitBusy(true);
      // Only vertices that belong to at least one triangle are ON the surface. GemPy's vertex list also
      // carries orphans no face references (and domain clipping leaves more), and a distance measured
      // from an orphan is meaningless. That was a real bug, found by a control run: with both sigmas
      // at 1e-9 (inputs identical to far below float precision) the median and p90 spread were 0.0 m,
      // but the MAX was 85 m. Traced to Harry DACT's vertex 4 — zero incident faces, identical in every
      // realisation, 85 m from the surface in all of them. Excluded, the control run is clean.
      const onSurface = new Uint8Array(bVerts.length);
      ensembleBase.faces.forEach((f) => { onSurface[f[0]] = 1; onSurface[f[1]] = 1; onSurface[f[2]] = 1; });
      const measured = [];
      for (let v = 0; v < bVerts.length; v++) if (onSurface[v]) measured.push(v);
      const basePts = measured.map((v) => [bVerts[v].x, bVerts[v].y, bVerts[v].z]);
      const ext = extent;
      const maxDist = Math.hypot(ext[1] - ext[0], ext[3] - ext[2], ext[5] - ext[4]) * 0.25;
      const distances = [];
      let failed = 0;
      let counter = null, blockMeta = null, airCells = null; // TASKS.csv #757 (airCells: #1029) — each realisation's lithology block, counted per cell
      const tStart = performance.now();
      let budgetStopped = false;
      for (let i = 0; i < n; i++) {
        if (ac.signal.aborted || job.gone) break; // #5467 — its project closed: no further solve (the close does not call a landed job's cancel)
        const spent = (performance.now() - tStart) / 1000;
        const avg = i ? spent / i : estPerRun;
        if (spent + avg > ens.budgetS) { budgetStopped = true; break; }
        setTaskProgress?.({ label: `Sensitivity ${i + 1}/${n}: ${bSpec.label}`, pct: Math.round(4 + (92 * i) / n), onCancel: () => ac.abort("user-cancelled") });
        const perturbed = {
          ...bSpec,
          points: perturbPoints(bSpec.points, ens.sigmaPos, rng),
          orientations: bSpec.orientations.map((o) => perturbOrientation(o, ens.sigmaDeg, rng)),
        };
        const w = smoothForSidecar(warpForSidecar(perturbed)); // #761
        const r = await pythonImplicitModel(
          ext,
          [{ name: bSpec.meshName, points: w.points, orientations: w.orientations }],
          { resolution: resolution, relation, rangeMultiplier: rangeMultiplier || 0, signal: ac.signal, returnBlock: true, surfaceDetail }, // returnBlock: #757; surfaceDetail: #1055 — the base mesh's triangulation, or the spread mixes in mesh-level difference
        );
        if (!r.ok) { if (r.cancelled) break; failed++; continue; }
        if (r.block?.ids?.length) { // #757
          if (!counter) {
            counter = makeEnsembleCounter(r.block.ids.length, r.block.labels.length); blockMeta = r.block;
            // TASKS.csv #1029 — the cells above the ground (same box every realisation), left out of P(), entropy and the volumes
            if (clipGround) { // #2470
              const o = originRef.current, real = (q) => ({ x: q.x + o.x, y: q.y + o.y, z: q.z + o.z });
              const toWorld = anisotropy.enabled ? ((u) => (q) => real(anisoWarpPoint(q, anisoCenter, anisoBasis, u)))(invScales(anisoScl)) : real;
              const cap = capBlockAtGround({ ...r.block, ids: new Int32Array(r.block.ids.length).fill(1) }, cutGround.at, toWorld);
              airCells = [];
              cap.block.ids.forEach((id, i) => { if (id === 0) airCells.push(i); });
            }
          }
          let ids = r.block.ids;
          if (airCells?.length) { ids = Int32Array.from(ids); for (const i of airCells) ids[i] = 0; }
          counter.add(ids);
        }
        const out = (r.surfaces || []).find((x) => x.name === bSpec.meshName);
        if (!out?.vertices?.length) { distances.push(basePts.map(() => Infinity)); continue; }
        const rVerts = unwarpVerts(out.vertices).map(apiToScene).map((v) => [v.x, v.y, v.z]);
        distances.push(pointsToMeshDistance(basePts, rVerts, out.faces, { maxDist }));
      }
      const cancelled = ac.signal.aborted;
      setImplicitBusy(false);
      modelAbortControllerRef.current = null;
      setTaskProgress?.(null);
      if (!(await landed(job))) return; // TASKS.csv #3953 — the spread goes to the project the run belongs to
      if (owner.gone()) { ownerGone(label); return; }
      const spreadTo = owner.away(), madeVox = [], addOwn = (m) => madeVox.push(addVoxelModel(spreadTo ? { ...m, visible: false } : m)); // #5322
      const elapsed = (performance.now() - tStart) / 1000;
      if (distances.length < 3) {
        const few = asFailure(notice("Sensitivity for \"{label}\" {v} after {distances} usable realization(s){v2} — at least 3 are needed, so no spread was produced.", { label: bSpec.label, v: cancelled ? tr("cancelled") : tr("stopped"), distances: distances.length, v2: failed ? tr(" ({failed} failed in GemPy)", { failed }) : "" }));
        setNotices((p) => [...p, cancelled ? infoNotice(few.text) /* #5866: not in red */ : few]);
        return;
      }
      const summary = spreadSummary(distances); // over the ON-SURFACE vertices only (see `measured`)
      const { stats } = summary;
      // Scatter back onto the full vertex buffer so it stays aligned with the mesh; orphans get null.
      const rms = new Array(bVerts.length).fill(null);
      const missing = new Uint16Array(bVerts.length);
      measured.forEach((v, k) => { rms[v] = summary.rms[k]; missing[v] = summary.missing[k]; });
      // Colour scale runs to the 90th percentile so one extreme corner doesn't wash out the rest — but
      // never below the position sigma itself (or 0.1 m): a control run with sigma ~0 has a p90 of ~0,
      // and a scale that tops out at 0 m painted every vertex that moved at all as "moves a lot".
      const scaleMax = Math.max(stats.p90 || 0, ens.sigmaPos || 0, 0.1);
      // The share of the surface that moved further than the contacts themselves were moved — i.e. where
      // the model AMPLIFIES the stated input uncertainty rather than damping it. Typically far from data.
      const ampThreshold = Math.max(ens.sigmaPos || 0, 0.01);
      let amplified = 0, counted = 0;
      for (let v = 0; v < rms.length; v++) { if (rms[v] == null || missing[v]) continue; counted++; if (rms[v] > ampThreshold) amplified++; }
      const amplifiedPct = counted ? (100 * amplified) / counted : 0;
      const geo = ensembleBase.mesh.geometry.clone();
      const colors = new Float32Array(rms.length * 3);
      for (let v = 0; v < rms.length; v++) {
        const c = rms[v] == null ? [1, 1, 1] : missing[v] ? SPREAD_NOT_REPRODUCED : spreadColor(rms[v] / scaleMax);
        colors[v * 3] = c[0]; colors[v * 3 + 1] = c[1]; colors[v * 3 + 2] = c[2];
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const smesh = new THREE.Mesh(geo, mat);
      const fmt = (v) => (v == null ? "n/a" : v < 10 ? v.toFixed(1) : Math.round(v).toString());
      const perPick = bSpec.points.filter((q) => Number.isFinite(q.sigma)).length;
      const name = `Spread: ${bSpec.label} (${distances.length} realizations)`;
      smesh.userData = { tip: `${name}\nRMS distance each realization's surface lies from this one, under the input sigmas you entered\nmedian ${fmt(stats.median)} m, 90th pct ${fmt(stats.p90)} m` };
      implicitGroupRef.current?.add(smesh);
      ensembleBase.mesh.visible = false; // the spread copy sits exactly on it; showing both z-fights
      const sid = `impl_${Date.now()}_spread`;
      implicitMeshesRef.current[sid] = smesh;
      setImplicitSurfaces((p) => [
        ...p.map((x) => (x.id === ensembleBase.id ? { ...x, visible: false } : x)),
        {
          id: sid, name, visible: true, vertexCount: rms.length, faceCount: ensembleBase.faces.length,
          type: "sensitivity", relationships: [],
          // Per-vertex RMS spread (0.1 m), aligned with the mesh's vertex order — stored beside the mesh so
          // the colouring survives a save/reload (the hydrate effect rebuilds it from this).
          spread: rms.map((v, k) => (v == null || missing[k] ? null : Math.round(v * 10) / 10)),
          spreadScaleMax: scaleMax,
          params: {
            tool: "sensitivity spread (GemPy realizations)",
            of: bSpec.label, realisations: distances.length, realisationsRequested: ens.n, failedRealisations: failed, cancelled, stoppedByTimeBudget: budgetStopped, timeBudgetS: ens.budgetS, baseRunSeconds: +baseSolveSeconds.toFixed(1),
            pointSigmaM: ens.sigmaPos, orientationSigmaDeg: ens.sigmaDeg, perPickSigmas: perPick,
            seed, secondsPerRealisation: +(elapsed / Math.max(1, distances.length + failed)).toFixed(2),
            spreadMedianM: stats.median, spreadP90M: stats.p90, spreadMaxM: stats.max, verticesNotReproduced: stats.verticesNotReproduced,
            pctMovedMoreThanPositionSigma: +amplifiedPct.toFixed(1),
            measure: "per-vertex RMS of the distance from this surface to each realization's surface",
            generatedAt: new Date().toISOString(),
          },
        },
      ]);
      setNotices((p) => [...p, notice("Spread for \"{label}\": {distances} realizations{v}{v2}, {v3} s each. With the contacts moved by ±{sigmaPos} m{v4} and orientations by ±{sigmaDeg}°, the surface moved a median {v5} m, 90th percentile {v6} m, max {v7} m; {v8}% of it moved further than the contacts themselves were moved ({ampThreshold} m). Colour: pale = barely moves, dark = moves {v9} m or more{v10}. This is the spread under the uncertainty you entered — not a probability, and only as meaningful as those sigmas.", { label: bSpec.label, distances: distances.length, v: cancelled ? tr(" (cancelled early)") : budgetStopped ? tr(" (time budget reached before {n})", { n }) : "", v2: failed ? tr(", {failed} failed in GemPy", { failed }) : "", v3: (elapsed / Math.max(1, distances.length)).toFixed(1), sigmaPos: ens.sigmaPos, v4: perPick ? tr(" ({perPick} pick(s) using their own uncertainty_m)", { perPick }) : "", sigmaDeg: ens.sigmaDeg, v5: fmt(stats.median), v6: fmt(stats.p90), v7: fmt(stats.max), v8: amplifiedPct < 0.05 && amplified > 0 ? "<0.1" : amplifiedPct.toFixed(1), ampThreshold, v9: fmt(scaleMax), v10: stats.verticesNotReproduced ? tr("; grey = {verticesNotReproduced} vertices where at least one realization produced no surface nearby", { verticesNotReproduced: stats.verticesNotReproduced }) : "" })]);

      // ---------- TASKS.csv #757 — where the GEOLOGY is uncertain: share of realisations with the unit per cell, and the
      // information entropy (0 = every realisation agrees), as block models; plus the unit's volume in every realisation
      if (counter && counter.runs >= 3 && addVoxelModel) {
        const er = counter.result();
        const [bx0, bx1, by0, by1, bz0, bz1] = blockMeta.extent;
        const [bnx, bny, bnz] = blockMeta.resolution;
        const cellVol = ((bx1 - bx0) / bnx) * ((by1 - by0) / bny) * ((bz1 - bz0) / bnz);
        const warpDetE = anisotropy.enabled ? anisoScl.major * anisoScl.semiMajor * anisoScl.minor : 1;
        // With a trend the blocks are in the warped frame: read them at the centres of an axis-aligned real-space grid
        // (the same resampling #679 uses for the block model), through an index map, so every value keeps its cell
        let outExtent = blockMeta.extent, outRes = blockMeta.resolution, map = null;
        if (anisotropy.enabled) {
          const rx = minMax(extentApiPts.map((q) => q.x)), ry = minMax(extentApiPts.map((q) => q.y)), rz = minMax(extentApiPts.map((q) => q.z));
          const realExtent = [...pad(rx.min, rx.max), ...pad(ry.min, ry.max), ...pad(rz.min, rz.max)];
          const idx = Int32Array.from({ length: blockMeta.ids.length }, (_, i) => i + 1);
          const rs = resampleWarpedBlock({ ...blockMeta, ids: idx }, realExtent, (q) => anisoWarpPoint(q, anisoCenter, anisoBasis, anisoScl));
          outExtent = rs.extent; outRes = rs.resolution; map = rs.ids;
        }
        const o = originRef.current;
        const hMax = Math.log2(Math.max(2, blockMeta.labels.length));
        const common = { tool: "sensitivity ensemble (GemPy realizations), #757", of: bSpec.label, realisations: er.runs, pointSigmaM: ens.sigmaPos, orientationSigmaDeg: ens.sigmaDeg, seed,
          note: tr("Shares of realizations under the sigmas entered: a sensitivity ensemble, not a posterior probability."), generatedAt: new Date().toISOString() };
        const volLines = [];
        blockMeta.labels.forEach((label, k) => {
          if (label == null) return;
          const cells = gridValuesToCells(outExtent, outRes, er.prob[k], o, (v) => v > 0, map);
          if (cells.length) addOwn({ name: `P(${label}): share of ${er.runs} realizations`, source: "gempy-ensemble", cells, min: 0, max: 1, colorMode: "continuous", stops: sequentialStops(0, 1), params: { ...common, value: `share of realizations in which the cell is ${label} (0-1)` } });
          const vols = er.volumesCells.map((per) => (per[k] * cellVol) / warpDetE);
          const q = (x) => quantile(vols, x);
          const fmtV = (v) => fig(!Number.isFinite(v) ? "n/a" /* #1114 — the quantile is NaN when empty */ : v >= 1e9 ? `${(v / 1e9).toFixed(2)} km³` : `${(v / 1e6).toFixed(1)} Mm³`);
          volLines.push(`${label} P10 ${fmtV(q(0.1))}, P50 ${fmtV(q(0.5))}, P90 ${fmtV(q(0.9))}`);
        });
        const hCells = gridValuesToCells(outExtent, outRes, er.entropy, o, (v) => v > 0, map);
        if (hCells.length) addOwn({ name: `Entropy (bits): ${bSpec.label}, ${er.runs} realizations`, source: "gempy-ensemble", cells: hCells, min: 0, max: hMax, colorMode: "continuous", stops: sequentialStops(0, hMax), params: { ...common, value: `information entropy of the unit across realizations (0 = all agree, ${hMax.toFixed(2)} = maximal disagreement)` } });
        const uncertainShare = er.entropy.reduce((n, v) => n + (v > 0 ? 1 : 0), 0) / er.entropy.length;
        setNotices((p) => [...p, notice("Where the geology is uncertain ({runs} realizations): added \"P(...)\" (share of realizations with the unit, per cell) and \"Entropy\" block models; {v}% of the model box changes unit between realizations. Unit volume inside the box across realizations: {volLines}. Shares of realizations under the sigmas you entered, not probabilities in the strict sense.", { runs: er.runs, v: (100 * uncertainShare).toFixed(1), volLines: volLines.join("; ") })]);
      }
      if (spreadTo) fileAway({ to: spreadTo, surfaceIds: [sid], voxelIds: madeVox, hidden: [ensembleBase.id] });
    }
  };

  // Thin single-surface wrapper for the three single-unit tools below.
  const runSurfaceModel = (spec, opts) => runSurfaceStack([spec], opts);
  // TASKS.csv #2640 Stage 2 — the model the structure fit found, run through the same path as any model run (runSurfaceStack: the request, the
  // clipping, the model check, the lithology block, the record, the notices) as a version of its own beside the original: every surface named
  // '<name> (fitted)', so nothing of the original run is replaced. The specs come from the fitted record (lib/structFit.js recordWithFit: the run
  // as it was sent with the fitted heights), in the run's own frame (the record keeps project coordinates; a run's specs are those less its
  // origin). A unit's codes stay its original name, so the model check reads the same logged codes.
  const runFittedModel = async (record) => {
    if (!record?.surfaces?.length) return;
    const specs = fittedModelSpecs(record);
    // the record's own box, cells and range (its extent is in the run's frame already), so '(fitted)' differs from the original only by the moved points
    const replay = Array.isArray(record.extent) && record.extent.length === 6 && Array.isArray(record.resolution) && record.resolution.length === 3
      ? { extent: record.extent.map(Number), resolution: record.resolution.map(Number), rangeMultiplier: record.rangeMultiplier ?? null } : null;
    await runSurfaceStack(specs, { relation: record.relation === "onlap" ? "onlap" : "erode", packages: Number(record.packages) > 0 ? Number(record.packages) : 1, ...(replay ? { replay } : {}) });
  };

  // Shared by the single-unit litho tool and the stratigraphic stack tool below: gathers a unit's
  // interface points (litho interval tops across every hole) and an orientation (real structure
  // picks if available, an estimate from the points' own shape otherwise). Returns null (with a
  // notice) if there's nothing to model — callers decide whether that aborts the whole run (single
  // tool) or just skips that one unit (stack tool, which shouldn't fail the whole stack because one
  // unit had no data).
  // TASKS.csv #84 — builds the inspectable "boundary intercepts" table for the modal: every litho/alt
  // interval top, resolved to a real 3D position along its hole's desurveyed trace (same findOnTrace
  // used everywhere else — never a straight-hole assumption). Read-only/derived, not its own stored
  // list — see interceptId's comment for why.

  // TASKS.csv #176 — `target` is either a raw litho code string (original behavior, unchanged for
  // that case) or a lithology-group object {id, name, color, codes} from store.lithoGroups. Matt:
  // "sometimes a basalt can be logged as andesite in one hole, or a siltstone can be logged as
  // greywacke" — matching by exact string (`r.value === unitName`, the old code) meant two logging
  // conventions for one real unit produced two separate, incomplete surfaces. A group matches any
  // interval (and any drawn section contact) whose code is IN its code set, so every convention's
  // intervals feed ONE surface, named/colored by the group itself.
  // TASKS.csv #599 — a modelling-code target ({kind: "mcode", name}) takes its contacts from the coded runs:
  // only where the code starts directly below a younger stratigraphic unit (lib/modellingCodes.js), never at
  // a hole start, below an unlogged gap, below casing / overburden or below an intrusion / cross-cutting body
  // (#495). Roles default from the code (#496's old four-code table) and are set in the code list.
  const mcodeDefaultRole = (name) => groupMcodeRole(name, lithoGroups); // #1369: veins cross-cut, no recovery is ignored; #2052: a group from its codes
  const mcodeGroupOf = (v) => (lithoGroups || []).find((g) => (g.codes || []).includes(v))?.name || null;
  // TASKS.csv #1684 — a stack unit's role, whatever kind of target names it (the same rule the surface type uses below)
  const unitRoleOf = (target) => {
    if (!target) return null;
    if (typeof target === "object" && target.kind === "mcode") return codeInfo(modellingCodes, target.name, mcodeDefaultRole).role;
    if (typeof target === "object") { const roles = new Set((target.codes || []).map(roleForLithology)); return roles.size === 1 ? [...roles][0] : "stratigraphic"; }
    return roleForLithology(target);
  };
  // TASKS.csv #1684 (review #1645, Copley) — an overburden unit is modelled from its logged BASES (where it ends on a logged unit:
  // the one contact every hole shares), as "Base of OVB", not from its collars. `underOverburden`: in a stack, the unit directly
  // below the overburden takes the contacts under it as its tops (that contact IS the base of overburden); `extraBases` are the
  // overburden bases resting on OTHER units, added to that same top so it is the whole erosional surface.
  const gatherLithoSurfaceSpec = (target, traces, { silent = false, mapConstraint: mapC = null, pileOrder = null, underOverburden = false, extraBases = null, stackPile = null, folded = false /* #5244 */ } = {}) => {
    const isMcode = typeof target === "object" && target !== null && target.kind === "mcode";
    const isGroup = typeof target === "object" && target !== null && !isMcode;
    const unitName = isGroup || isMcode ? target.name : target;
    const codes = new Set(isGroup ? (target.codes || []) : [unitName]); // for an mcode: the code itself (drawn section contacts are tagged with it)
    // TASKS.csv #810 — a drawn section contact may be tagged with the group's own name as well as a member code
    const sectionTags = new Set([...codes, unitName]);
    // TASKS.csv #810 — Matt: "picking contacts in the 3d view and assinging a modelling code but also implicit modelling is
    // not following them". A raw-code or group target read only the logged code, so an interval re-coded in the
    // Modelling codes pane was ignored. Now an interval's OVERRIDE (only an explicit assignment, never the default
    // group mapping) decides: re-coded INTO this unit it counts, re-coded AWAY from it it does not. Without
    // assignments nothing changes.
    const assign = modellingCodes?.assign || {};
    const hasAssign = !isMcode && Object.keys(assign).length > 0;
    let assignedIn = 0, assignedOut = 0;
    const inUnit = (r) => (hasAssign ? inTargetUnit(r, codes, unitName, assign) : codes.has(r.value));
    const domain = domains.find((d) => d.id === modelDomainId);
    const points = [];
    let mcodeInfo = null, mcodeLogged = null;
    // TASKS.csv #354 — only real tops: a row whose interval above (same hole) is also one of `codes`
    // continues the unit. For a lithology GROUP that also drops the internal AND/BAS boundaries between
    // member codes, which are not contacts of the grouped unit either.
    // #810 — with assignments, "the row above is the same unit" must use the same rule, so index in / out tokens
    const IN = "\u0000in", idxRows = hasAssign ? (layers.litho || []).map((r) => ({ hole_id: r.hole_id, from: r.from, to: r.to, value: inUnit(r) ? IN : "" })) : layers.litho;
    const contCodes = hasAssign ? new Set([IN]) : codes;
    const litEnds = intervalEndIndex(idxRows);
    const litStarts = intervalStartIndex(idxRows); // #569 — for up-holes
    let splitsSkipped = 0, upHolePicks = 0, belowRoleSkipped = 0, underOvbSkipped = 0; // underOvbSkipped: #1684
    // TASKS.csv #2527 (review #2486, WA lithium) — a raw code's interval with nothing logged above it is no contact: at the hole's first logged
    // depth it is the collar (bench holes collared in pegmatite: 180 of 254 'Top of P'), after an unlogged start or a gap it is unknown. The
    // Modelling-codes branch (topsForCode) and the Explicit surface tool already left them out; this branch took every start.
    let holeStartSkipped = 0, gapSkipped = 0;
    // TASKS.csv #5239 — a folded pile: a younger unit logged under an older one is a pick of the older unit's top (lib/modellingCodes.js)
    let invertedUsed = 0;
    const pushInverted = (run, byHole) => {
      const r = run.rows[0], t = byHole.get(run.hole_id);
      if (!t || excludedIntercepts.includes(interceptId("litho", r)) || !interceptInActiveSet(interceptId("litho", r))) return;
      const p = findOnTrace(t.pts, run.from), q = findOnTrace(t.pts, run.to);
      if (!p || (q && q.y > p.y) || (domain && !pointInDomain(p, domain, implicitMeshesRef.current))) return; // up-hole: the raw path takes that contact at the deeper end already
      const api = sceneToApi(p);
      if (softIntercepts.includes(interceptId("litho", r))) api.nugget = SOFT_NUGGET;
      api.srcCode = run.above.rows[run.above.rows.length - 1].value; // the code of this unit, above the contact
      api.hole_id = t.hole_id; api.contactMd = run.from;
      const pickSigma = r.uncertainty_m == null || r.uncertainty_m === "" ? NaN : Number(r.uncertainty_m);
      if (Number.isFinite(pickSigma) && pickSigma >= 0) api.sigma = pickSigma;
      points.push(api); invertedUsed++;
    };
    const firstFrom = firstFromByHole(layers.litho || []); // #3387 — kept per log, not rebuilt per unit
    const isOverburdenUnit = unitRoleOf(target) === "overburden"; // #1684
    // #1367 — the logged codes around each depth, for the roles of what sits right above an interval (raw values, not IN tokens)
    const rawEnds = isMcode ? null : intervalEndIndex(layers.litho), rawStarts = isMcode ? null : intervalStartIndex(layers.litho);
    const pushBase = (b, byHole) => { // #1684 — one overburden base as an interface point
      const t = byHole.get(b.hole_id);
      if (!t || excludedIntercepts.includes(interceptId("litho", b.row)) || !interceptInActiveSet(interceptId("litho", b.row))) return false;
      const p = findOnTrace(t.pts, b.md);
      if (!p || (domain && !pointInDomain(p, domain, implicitMeshesRef.current))) return false;
      const api = sceneToApi(p);
      if (softIntercepts.includes(interceptId("litho", b.row))) api.nugget = SOFT_NUGGET;
      api.srcCode = b.row.value; api.hole_id = t.hole_id; api.contactMd = b.md;
      points.push(api);
      return true;
    };
    if (isOverburdenUnit) {
      // #1684 — the base of the overburden: where it ends on a logged unit, in every hole
      const runs = codedRuns(layers.litho, modellingCodes, mcodeGroupOf);
      const mine = (run) => run.code === unitName || codes.has(run.code) || run.rows.every((r) => inUnit(r));
      const { bases, skipped: bs } = overburdenBases(runs, modellingCodes, mcodeDefaultRole, mine);
      const byHole = new Map(traces.map((t) => [t.hole_id, t]));
      let used = 0;
      bases.forEach((b) => { if (pushBase(b, byHole)) used++; });
      if (isMcode) { mcodeInfo = codeInfo(withPileOrder(modellingCodes, pileOrder), unitName, mcodeDefaultRole); mcodeLogged = new Set(runs.filter(mine).flatMap((x) => x.rows.map((r) => r.value))); }
      if (!silent || bs.holeEnd) setNotices((p) => [...p, notice("Base of {unitName}: {n} contact(s) where it ends on a logged unit ({below}). Its top is the ground at the collars and is not modelled.{v}", { unitName, n: used, below: [...new Set(bases.map((b) => b.below))].join(", ") || "—", v: bs.holeEnd ? tr(" {k} hole(s) end inside it or have an unlogged gap under it: no base there.", { k: bs.holeEnd }) : "" })]);
    }
    if (isMcode && !isOverburdenUnit) {
      // a stack's own order is the pile order for codes the code list hasn't placed
      const mc = withPileOrder(modellingCodes, pileOrder); // roles of every code kept (the first version dropped unplaced codes' roles)
      const runs = codedRuns(layers.litho, mc, mcodeGroupOf);
      const { tops, skipped } = topsForCode(runs, unitName, mc, mcodeDefaultRole, { underOverburden }); // underOverburden: #1684
      mcodeInfo = codeInfo(mc, unitName, mcodeDefaultRole);
      mcodeLogged = new Set(runs.filter((x) => x.code === unitName).flatMap((x) => x.rows.map((r) => r.value)));
      const byHole = new Map(traces.map((t) => [t.hole_id, t]));
      tops.forEach((run) => {
        const r = run.rows[0], t = byHole.get(run.hole_id);
        if (!t || excludedIntercepts.includes(interceptId("litho", r)) || !interceptInActiveSet(interceptId("litho", r))) return;
        const p = findOnTrace(t.pts, run.from);
        if (!p || (domain && !pointInDomain(p, domain, implicitMeshesRef.current))) return;
        const api = sceneToApi(p);
        if (softIntercepts.includes(interceptId("litho", r))) api.nugget = SOFT_NUGGET;
        api.srcCode = r.value;
        api.hole_id = t.hole_id; // #762 — named in the pick check
        api.contactMd = run.from; // #1684 — so a #1309 unconformity can take the contact
        const pickSigma = r.uncertainty_m == null || r.uncertainty_m === "" ? NaN : Number(r.uncertainty_m);
        if (Number.isFinite(pickSigma) && pickSigma >= 0) api.sigma = pickSigma;
        points.push(api);
      });
      const why = [skipped.belowRole ? `${skipped.belowRole} below casing or an intrusion / cross-cutting unit` : null, skipped.holeStart ? `${skipped.holeStart} at a hole start` : null,
        skipped.gap ? `${skipped.gap} below an unlogged gap` : null, skipped.olderAbove ? `${skipped.olderAbove} below an OLDER unit (overturned, repeated or up-hole)` : null].filter(Boolean);
      underOvbSkipped = skipped.underOverburden; // #1684: said below, with the route to that surface
      const infoOf = (c) => codeInfo(mc, c, mcodeDefaultRole);
      invertedTops(runs, unitName, (c) => infoOf(c).order, { isLayer: (c) => infoOf(c).role === "stratigraphic" }).forEach((run) => pushInverted(run, byHole));
      if (!silent || why.length) setNotices((p) => [...p, notice("{unitName}: {tops} contact(s) where it starts below a younger stratigraphic unit.{v}", { unitName, tops: tops.length, v: why.length ? tr(" Not used as contacts: {why}.", { why: why.join("; ") }) : "" })]);
    }
    const usePile = !!stackPile && !hasAssign && !isMcode && !isOverburdenUnit, pileRankOf = usePile ? pileRank(stackPile.names) : null; // #5239
    const underOlder = new Set(usePile ? runsUnderOlder(stackPile.runs, unitName, pileRankOf).map((run) => interceptId("litho", run.rows[0])) : []);
    if (!isMcode && !isOverburdenUnit) traces.forEach((t) => {
      const zAt = (md) => findOnTrace(t.pts, md)?.y; // scene y = elevation
      // #3387 — without assignments only the unit's own codes count (inUnit is codes.has(value)): read those rows, not all of the hole's
      (hasAssign ? rowsByHole(layers.litho).get(t.hole_id) || [] : holeRowsOfCodes(layers.litho, t.hole_id, codes)).filter((r) => !isNaN(r.from)).forEach((r) => { // #2906 — the hole's rows, not a scan of the whole log per hole
        const isIn = inUnit(r);
        if (hasAssign && isIn !== codes.has(r.value)) { if (isIn) assignedIn++; else assignedOut++; }
        if (!isIn) return;
        // TASKS.csv #569 — the upper contact is at `to` in a rising (up-hole) interval
        const top = upperContactOf(r, zAt, { startIndex: litStarts, endIndex: litEnds, codes: contCodes });
        if (top.continues) { splitsSkipped++; return; }
        if (!top.upHole && underOlder.has(interceptId("litho", r))) return; // #5239: a pick of the older unit's top
        // #1367 — under a fault, breccia, vein, dyke, no recovery or casing the start is not a top (the roles of Modelling codes)
        const aboveVals = top.upHole ? depthIndexAt(rawStarts, r.hole_id, r.to) : depthIndexAt(rawEnds, r.hole_id, r.from); // #2931
        if (!top.upHole && !(aboveVals && aboveVals.length)) { if (Number(r.from) <= (firstFrom.get(r.hole_id) ?? Infinity) + 1e-6) holeStartSkipped++; else gapSkipped++; return; } // #2527
        if (startsBelowNonUnit(aboveVals, modellingCodes, mcodeGroupOf, mcodeDefaultRole, { underOverburden })) { if (startsBelowOverburden(aboveVals, modellingCodes, mcodeGroupOf, mcodeDefaultRole)) underOvbSkipped++; else belowRoleSkipped++; return; } // #1684
        // TASKS.csv #84 — a boundary intercept the user has explicitly reviewed and excluded (via the
        // Contact picks table) never feeds a modelling run, same as if the row didn't exist.
        if (excludedIntercepts.includes(interceptId("litho", r))) return;
        // TASKS.csv #52 (c) — and, when a named intercept set is active, only the picks IN it. This is
        // what lets one repeated unit be modelled as the several surfaces it really is (#61): the upper
        // basalt and the lower basalt are the same logged code, so without this every pick of that code
        // across the property is forced onto one surface no matter how many times the unit repeats.
        if (!interceptInActiveSet(interceptId("litho", r))) return;
        const p = findOnTrace(t.pts, top.md);
        if (p && (!domain || pointInDomain(p, domain, implicitMeshesRef.current))) {
          if (top.upHole) upHolePicks++;
          const api = sceneToApi(p);
          if (softIntercepts.includes(interceptId("litho", r))) api.nugget = SOFT_NUGGET;
          // TASKS.csv #275 — which logged code this point came from, so the group coherence check below
          // can say WHICH codes make up each spatial cluster. Rides along on the point object the same
          // way #88's nugget does; the sidecar's pydantic models ignore fields they don't declare.
          api.srcCode = r.value;
          api.hole_id = t.hole_id; // #762 — named in the pick check
          if (!top.upHole) api.contactMd = top.md; // #1030 — for the pinch-out rule (the sidecar ignores it)
          // TASKS.csv #52 (a) — a per-pick uncertainty the geologist recorded (an `uncertainty_m` column
          // mapped as an extra number field on import) overrides the run's global sigma for this pick in
          // a sensitivity run. Rides along like srcCode; the sidecar ignores fields it doesn't declare.
          const pickSigma = r.uncertainty_m == null || r.uncertainty_m === "" ? NaN : Number(r.uncertainty_m);
          if (Number.isFinite(pickSigma) && pickSigma >= 0) api.sigma = pickSigma;
          points.push(api);
        }
      });
    });
    if (usePile) { const byHole = new Map(traces.map((t) => [t.hole_id, t])); invertedTops(stackPile.runs, unitName, pileRankOf).forEach((run) => pushInverted(run, byHole)); } // #5239
    if (invertedUsed && !silent) setNotices((p) => [...p, notice("{unitName}: {n} contact(s) with a younger unit under it (an overturned or repeated limb) added to its top.", { unitName, n: invertedUsed })]); // #5239; a stack says it once
    // TASKS.csv #98 — drawn cross-section contacts as extra interface points. Each contact point
    // carries real-world x/y/z (store.jsx's `sections` comment); gatherLithoSurfaceSpec's own `points`
    // are origin-relative api coords (see sceneToApi above), so each contact point is converted the
    // same way here (subtract originRef.current) before joining the same array — from GemPy's side
    // these are indistinguishable from a litho-interval-derived point, which is exactly the point: a
    // contact tagged with the same unit name + "this is its upper contact" IS an interface point for
    // that surface, no separate matching step. Domain-filtered the same way litho points are, so a
    // contact drawn outside the active modelling domain doesn't leak into a run scoped to exclude it.
    // TASKS.csv #3997 — the cover (it starts most holes at the collar) has almost no top: say so and the route that works (its base); with
    // fewer than three tops left the run stops rather than draw a slab through them
    if (!silent && !isOverburdenUnit) {
      const cc = collarCover(codedRuns(layers.litho, isMcode ? modellingCodes : null, isMcode || isGroup ? mcodeGroupOf : null), unitName);
      if (cc.cover) { const few = points.length < 3; setNotices((p) => [...p, withCode((few ? errorNotice : infoNotice)(coverAdvice(unitName, cc)), "cover", { unit: unitName })]); if (few) return null; } // code: #4034
    }
    if (holeStartSkipped || gapSkipped) setNotices((p) => [...p, notice("{unitName}: {a} interval start(s) at a hole start and {b} below an unlogged gap were not used as contacts: a top needs a logged unit above it.", { unitName, a: holeStartSkipped, b: gapSkipped })]); // #2527
    if (splitsSkipped && !silent) setNotices((p) => [...p, notice("{unitName}: {splitsSkipped} interval start(s) inside the unit (the row above in the same hole is the same {v}) were not used as contacts.", { unitName, splitsSkipped, v: isGroup ? tr("group") : tr("unit") })]);
    // TASKS.csv #1371 (review #1352) — one surface forced through several tops of the same hole (SSZ24-PAD34-001 gave 6, a 199 m
    // worst miss): the holes are named, inside a stack too, with what splits them
    { const per = new Map(); points.forEach((p) => { if (p.hole_id != null) per.set(p.hole_id, (per.get(p.hole_id) || 0) + 1); });
      const multi = [...per].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
      // TASKS.csv #5244 — in folded layers (the stack found them) a unit crossed twice by a hole is one folded surface: neither advice applies
      if (multi.length && !folded) setNotices((p) => [...p, notice("{unitName}: {n} hole(s) give more than one top of this one surface ({list}), so it is forced through all of them. A repeated unit is several surfaces: split it with Modelling codes (Auto-number or Connect) or an intercept set.", { unitName, n: multi.length, list: multi.slice(0, 6).map(([h, k]) => `${h} ${k}`).join(", ") + (multi.length > 6 ? ", …" : "") })]);
      // TASKS.csv #2234 (review #2174, WA gold) — a unit repeated in most of its holes (a steep monzonite: 57 holes, 75 near-vertical pick pairs) is
      // not a layer: one 'top of' surface folds back over itself; the closed-body and vein tools model it as a body
      // TASKS.csv #2927 (review #2876, WA iron) — on a near-flat pile whose repeats are split by the same neighbours (SONAM / ONAM / SONAM, 2 m
      // interbeds), they are interbeds, not a steep body: said so, with the route that takes one top per hole
      if (folded) { /* #5244: folded layers, said once by the stack */ } else if (per.size >= 4 && multi.length / per.size >= 0.25) {
        const first = new Map(); points.forEach((p) => { if (p.hole_id != null && !(first.get(p.hole_id)?.z >= p.z)) first.set(p.hole_id, p); });
        const dip = planeDipDeg([...first.values()]);
        const unitVals = isMcode ? mcodeLogged : codes, byH = rowsByHole(layers.litho || []);
        // #3262 — flat on average is not a pile: the first tops must also lie close to that plane, and the unit must not cut across
        const runs = unitVals ? [...per.keys()].flatMap((h) => (byH.get(h) || []).filter((r) => unitVals.has(r.value) && r.to > r.from).map((r) => r.to - r.from)).sort((a, b) => a - b) : [];
        const pile = looksLikeFlatPile({ dip, misfit: planeMisfitM([...first.values()]), medianRunM: runs.length ? runs[Math.floor(runs.length / 2)] : 0, role: unitRoleOf(target) });
        const ib = pile && unitVals ? interbeds(multi.map(([h]) => h), (h) => byH.get(h), (v) => unitVals.has(v)) : [];
        const split = ib.filter((q) => q.holes >= 0.5 * ib.of).slice(0, 3);
        if (split.length) setNotices((p) => [...p, notice("{unitName} repeats in {p} % of the holes that log it, interbedded with {list} (in {n} of those {m} holes), and its first tops lie near flat (dipping {d}°): thin beds of its neighbours in a flat pile, not a steep body. One surface through each hole's first top is what the Strat. stack's Layer-cake method and the Explicit surface's 'Add the logged tops' build.", { unitName, p: Math.round((100 * multi.length) / per.size), list: split.map((q) => q.code).join(", "), n: split[0].holes, m: ib.of, d: dip.toFixed(1) })]);
        else setNotices((p) => [...p, notice("{unitName} repeats in {p} % of the holes that log it: it behaves like a steep body or a set of sheets, not one layer. A closed body (Modelling codes › Closed body) or Veins / dykes models it as a body.", { unitName, p: Math.round((100 * multi.length) / per.size) })]);
      } }
    // #1367 — said inside a stack too: it changes which picks the surface follows
    if (belowRoleSkipped) setNotices((p) => [...p, notice("{unitName}: {n} interval start(s) right under a fault, breccia, vein, dyke, no-recovery or casing interval were not used as tops (roles in Modelling codes).", { unitName, n: belowRoleSkipped })]);
    // #1684 — the contact under overburden is the base of overburden, an erosional surface: not this unit's top on its own
    if (underOvbSkipped) setNotices((p) => [...p, notice("{unitName}: {n} interval start(s) directly under overburden were not used as its top: that contact is the base of overburden. Model the overburden unit itself for \"Base of …\", or put both in a Strat. stack, where the unit under the overburden takes it as its top.", { unitName, n: underOvbSkipped })]);
    if (extraBases?.length) { // #1684 — the stack: this unit's top is the base of overburden, wherever the overburden rests on another unit too
      const byHole = new Map(traces.map((t) => [t.hole_id, t]));
      let used = 0;
      extraBases.forEach((b) => { if (pushBase(b, byHole)) used++; });
      setNotices((p) => [...p, notice("Top of {unitName} is the base of {ovb} in this stack: {n} contact(s) where {ovb} rests on {others} were added to it, so it is the whole erosional surface.", { unitName, ovb: extraBases[0].above, n: used, others: [...new Set(extraBases.map((b) => b.below))].join(", ") })]);
    }
    if (upHolePicks && !silent) setNotices((p) => [...p, notice("{unitName}: {upHolePicks} contact(s) are in holes drilled upward there — the unit's top was taken at the interval's deeper end (to), which is the higher one.", { unitName, upHolePicks })]); // #569
    // #810 — always said, even inside a stack (silent): it changes which picks the surface follows
    if (assignedIn || assignedOut) setNotices((p) => [...p, notice("{unitName}: modelling-code assignments followed: {assignedIn} interval(s) re-coded into it used, {assignedOut} logged as it but re-coded to another code left out.", { unitName, assignedIn, assignedOut })]);
    let sectionContactCount = 0;
    // TASKS.csv #810 — drawn contacts left out because the option is off are counted and said, not dropped silently
    if (!includeSectionContacts) {
      const n = (sections || []).reduce((k, s) => k + (s.contacts || []).filter((c) => c.isUpperContact && c.target !== "explicit" && sectionTags.has(c.unit)).length, 0);
      if (n) setNotices((p) => [...p, notice("{unitName}: {n} drawn cross-section contact(s) were NOT used — tick \"Include drawn cross-section contacts\" to add them.", { unitName, n })]);
    }
    if (includeSectionContacts) {
      const o = originRef.current;
      (sections || []).forEach((s) => {
        (s.contacts || []).forEach((c) => {
          if (!sectionTags.has(c.unit) || !c.isUpperContact || c.target === "explicit") return; // target: #1193;  #176 — any member code's contact feeds the group (#810: or the group's name)
          (c.points || []).forEach((cp) => {
            const api = { x: cp.x - o.x, y: cp.y - o.y, z: cp.z - o.z, srcCode: c.unit }; // srcCode: TASKS.csv #275
            const scenePt = { x: api.x, y: api.z, z: -api.y }; // inverse of sceneToApi, for the domain check
            if (domain && !pointInDomain(scenePt, domain, implicitMeshesRef.current)) return;
            points.push(api);
            sectionContactCount++;
          });
        });
      });
      if (sectionContactCount) { // #810 — said inside a stack too
        setNotices((p) => [...p, notice("Included {sectionContactCount} drawn cross-section contact point(s) for \"{unitName}\" as extra interface points.", { sectionContactCount, unitName })]);
      }
    }

    // TASKS.csv #867 — Matt: an explicit surface whose Unit matches the unit being modelled "feeds it automatically": its
    // picks, its section lines and its lines drawn on section images are interface points of this unit's top. Only an
    // UPPER contact is this unit's top; a lower contact (the unit's base) is the top of whatever lies below, so it is
    // left out and said. Same api conversion and domain filter as the section contacts above.
    {
      const o = originRef.current;
      const { used, lower } = explicitInterfacePoints(explicitSurfaces || [], sections || [], sectionTags, { sectionLinesTaken: includeSectionContacts });
      const near = (a) => points.some((b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.z - b.z) < 0.5); // a pick on a logged top the run already has: coincident interface points can make the solve singular
      let outOfArea = 0; // #2535
      for (const u of used) {
        let n = 0;
        for (const wp of u.points) {
          if (modelArea === "checked" && wp.hole_id && visibleHoles?.[wp.hole_id] === false) { outOfArea++; continue; } // #2535 — a pick seeded on a hole outside the Model area
          const api = { x: wp.x - o.x, y: wp.y - o.y, z: wp.z - o.z, srcCode: `explicit:${u.name}` };
          if (domain && !pointInDomain({ x: api.x, y: api.z, z: -api.y }, domain, implicitMeshesRef.current)) continue;
          if (near(api)) continue;
          points.push(api); n++;
        }
        if (n) setNotices((p) => [...p, notice("Included {n} point(s) of the explicit surface \"{name}\" (its picks and lines) as interface points of \"{unitName}\".", { n, name: u.name, unitName })]);
      }
      for (const name of lower) setNotices((p) => [...p, notice("The explicit surface \"{name}\" is the LOWER contact of \"{unitName}\", so it was not used as its top.", { name, unitName })]);
      if (outOfArea) setNotices((p) => [...p, notice("Left out {n} explicit-surface pick(s) on holes outside the Model area (the holes checked in the Holes list).", { n: outOfArea })]);
    }

    // TASKS.csv #318 — a mapped surface contact as extra interface points: the contact trace draped on
    // the terrain, thinned to one point per ~25 m so a long, densely digitized trace doesn't outvote the
    // drillholes by sheer count. Same api-coordinate conversion and domain filter as the section
    // contacts above. The orientations that go with it are added further down.
    const mapPts = mapC ? mapContactWorldPoints(mapC, 25) : [];
    if (mapPts.length) {
      const o = originRef.current;
      let used = 0;
      mapPts.forEach(([x, y, z]) => {
        const api = { x: x - o.x, y: y - o.y, z: z - o.z, srcCode: "surface map" };
        if (domain && !pointInDomain({ x: api.x, y: api.z, z: -api.y }, domain, implicitMeshesRef.current)) return;
        points.push(api);
        used++;
      });
      if (!silent) setNotices((p) => [...p, notice("Included {used} point(s) along the mapped {units} contact as extra interface points for \"{unitName}\".", { used, units: mapC.units.join(" | "), unitName })]);
    } else if (mapC && !silent) { // TASKS.csv #5924 — it was left out without a word, and recorded as used
      const layer = mapLayers?.find((l) => l.id === mapC.layerId), why = layer && extractMapContacts(layer, layer.styleField, { tolerance: mapC.tolerance || 2 }).tooLarge;
      setNotices((p) => [...p, ...(why ? [asFailure(why === "map" ? notice("Map too large: check its coordinates.") : notice("Tolerance too large for this map."))] : []), asFailure(notice("Mapped contact {units} not used: it gives no points.", { units: mapC.units.join(" | ") }))]);
    }

    if (!points.length) {
      if (!silent) setNotices((p) => [...p, domain ? asFailure(notice("No lithology intervals for \"{unitName}\" fall inside domain \"{name}\" — nothing to model.", { unitName, name: domain.name }))
        : underOvbSkipped ? notice("{unitName} has no top of its own: every start is the cover's base.", { unitName, n: underOvbSkipped }) // TASKS.csv #4218 — the reason, as the last word
        : asFailure(notice("No lithology intervals found for \"{unitName}\" — nothing to model.", { unitName }))]);
      return null;
    }
    // TASKS.csv #85 — drop control points too isolated (along the declared structural trend) to trust.
    const supportedPoints = filterBySearchSupport(points, searchEllipsoid);
    if (searchEllipsoid.enabled && supportedPoints.length < points.length && !silent) {
      setNotices((p) => [...p, notice("Search ellipsoid: excluded {v} of {points} \"{unitName}\" point(s) with fewer than {minSamples} neighbour(s) inside the ellipsoid.", { v: points.length - supportedPoints.length, points: points.length, unitName, minSamples: searchEllipsoid.minSamples })]);
    }
    if (!supportedPoints.length) {
      if (!silent) setNotices((p) => [...p, asFailure(notice("All \"{unitName}\" points were excluded by the search ellipsoid — widen its ranges or lower the minimum neighbour count.", { unitName }))]);
      return null;
    }
    points.length = 0; points.push(...supportedPoints);

    // TASKS.csv #275 — spatial-coherence check on a GROUP's merged codes (raw single codes are exempt:
    // one code modelled on its own producing two clusters is a genuine geological statement — the unit
    // crops out in two places — not a possible data-entry mistake). Link distance is 2.5x the median
    // collar spacing, i.e. "points in neighbouring holes count as connected": below the real hole
    // spacing everything is disconnected, far above it nothing ever is. Warn, never block — a merge
    // spanning two clusters can be perfectly correct, and only the geologist can say. What the notice
    // has to do is make sure the choice was actually SEEN.
    // The rule is deliberately NOT "the group's points form more than one cluster". That was the first
    // version and it was useless: measured against the real 37-hole Harry dataset, a SINGLE code's own
    // top picks (DACT, 88 points) already form 5 clusters at any sane link distance, because drilling
    // happens in fans and sections, not in a continuous blanket. Every group would have warned.
    // What actually distinguishes a mistaken merge is SEGREGATION: two of the group's codes that never
    // once turn up in the same cluster. On the same real data, every genuine code pair tested
    // (DACT+VCL, DACT+SED, CAS+MINT, FINT+VCL, DACT+VCL+FINT, CAS+BSL) has zero segregated pairs at both
    // 2.5x and 4x hole spacing, while a synthetic merge of DACT with a body 3 km away is caught with the
    // separation reported. Zero false positives on the real dataset was the bar this had to clear to be
    // worth showing at all.
    if (isGroup && points.length > 2) {
      const codeCounts = {};
      points.forEach((p) => { if (p.srcCode) codeCounts[p.srcCode] = (codeCounts[p.srcCode] || 0) + 1; });
      // A code contributing one or two intervals is noise (a single mis-logged run), not a second body.
      const liveCodes = Object.keys(codeCounts).filter((c) => codeCounts[c] >= 3);
      if (liveCodes.length > 1) {
        const linkDist = Math.max(25, (medianCollarSpacing(collars) || 60) * 2.5);
        const clusters = spatialClusters(points, linkDist);
        const weightedCentroid = (cs) => {
          const n = cs.reduce((s, c) => s + c.size, 0) || 1;
          return { x: cs.reduce((s, c) => s + c.centroid.x * c.size, 0) / n, y: cs.reduce((s, c) => s + c.centroid.y * c.size, 0) / n, z: cs.reduce((s, c) => s + c.centroid.z * c.size, 0) / n };
        };
        const segregated = [];
        for (let i = 0; i < liveCodes.length; i++) {
          for (let j = i + 1; j < liveCodes.length; j++) {
            const a = liveCodes[i], b = liveCodes[j];
            if (clusters.some((c) => c.codes.includes(a) && c.codes.includes(b))) continue; // they do occur together somewhere
            const ca = weightedCentroid(clusters.filter((c) => c.codes.includes(a)));
            const cb = weightedCentroid(clusters.filter((c) => c.codes.includes(b)));
            segregated.push({ a, b, sep: Math.round(Math.sqrt((ca.x - cb.x) ** 2 + (ca.y - cb.y) ** 2 + (ca.z - cb.z) ** 2)) });
          }
        }
        // Deliberately NOT gated on `silent`: that flag exists to keep the stack tool from repeating
        // routine per-unit information, but this is a correctness warning about the surface the user is
        // about to get, and a stack run is exactly where a bad group would otherwise slip past unseen.
        if (segregated.length) {
          const pairs = segregated.slice(0, 3).map((s) => `${s.a} vs ${s.b} (≈ ${s.sep} m apart)`).join(", ");
          setNotices((p) => [...p, notice("Group \"{unitName}\" may merge unrelated bodies: {v} appear near each other anywhere in the data — {pairs}{v2}. One surface will still be fitted across the gap. Check the group's code list; if they really are one unit in two places, ignore this.", { unitName, v: segregated.length === 1 ? tr("these codes never") : tr("some of its codes never"), pairs, v2: segregated.length > 3 ? tr(", and others") : "" })]);
        }
      }
    }

    // TASKS.csv #231 (Leapfrog-specialist audit finding: "every structure pick with ANY dip/azimuth in
    // the whole project gets fed as an orientation constraint to whatever surface is being modelled" --
    // confirmed live, 317 orientations fed into one 88-point run, dominated by unrelated picks) --
    // filterRowsBySearchEllipsoid already existed and was already used by the Structural tool below,
    // but was never applied here or in the alteration tool's identical block, so with no domain built
    // (the default "Whole property" case) every CON-type pick anywhere on the property fed every single
    // surface's orientations regardless of distance. Same spatial-relevance filter the interface points
    // just above already get, now applied to orientations too.
    // TASKS.csv #361 — only the chosen structure types (see orientTypes), never a silent fall-back to all.
    const useTypes = new Set(orientTypes);
    let structRows = (layers.structure || []).filter((s) => useTypes.has(String(s.value)) && s.dip != null && s.azimuth != null && !isNaN(s.dip) && !isNaN(s.azimuth));
    const picksAtStart = structRows.length; // captured: the updater below can run after the thinning replaces structRows
    // TASKS.csv #3264 (review #3195, Galore Creek) — the base of overburden is an erosion surface: 36 bedding and intrusive-contact picks
    // measured in core 116 to 496 m below it (dips 20-82°) bent it 4.1 m off its 14 contacts typically, 18.5 m at worst (0.26 / 2.55 m
    // without them). An overburden unit takes no orientation from bedrock structure picks: its dip is estimated from its own contacts.
    const ovbSkipped = isOverburdenUnit ? structRows.length : 0;
    if (ovbSkipped) structRows = [];
    if (!silent && structRows.length) setNotices((p) => [...p, notice("Orientations for \"{unitName}\" from structure type(s) {v} ({structRows} pick(s) before spatial filtering). Change which types count as contacts under Contact orientations.", { unitName, v: [...useTypes].join(", "), structRows: picksAtStart })]);
    structRows = filterRowsByDomain(structRows, traces, (s) => s.depth, pointInDomain);
    const preSearchCount = structRows.length;
    structRows = filterRowsBySearchEllipsoid(structRows, traces, (s) => s.depth);
    if (searchEllipsoid.enabled && structRows.length < preSearchCount && !silent) {
      setNotices((p) => [...p, notice("Search ellipsoid: excluded {v} of {preSearchCount} structure orientation(s) with fewer than {minSamples} neighbour(s) inside the ellipsoid.", { v: preSearchCount - structRows.length, preSearchCount, minSamples: searchEllipsoid.minSamples })]);
    }
    // TASKS.csv #765 — picks averaged per hole in depth windows (lib/viewer/orientationThin.js): far fewer gradient
    // constraints for GemPy (its time grows ~linearly with them) and the oriented-core scatter averaged out
    let thinNote = null;
    if (thinPicks && structRows.length > 1) {
      const t = thinStructurePicks(structRows, { windowM: thinWindowM || 50 });
      if (t.after < t.before) { thinNote = { picks: t.before, orientations: t.after, windowM: thinWindowM || 50 }; structRows = t.rows; }
    }
    if (thinNote && !silent) setNotices((p) => [...p, notice("\"{unitName}\": {picks} structure picks averaged into {orientations} orientations (per hole, {windowM} m windows; Model settings > Picks).", { unitName, picks: thinNote.picks, orientations: thinNote.orientations, windowM: thinNote.windowM })]);
    let orientations = structureRowsToOrientations(structRows, traces);
    // TASKS.csv #1170 — only the picks near this unit's own contacts steer its surface
    const reachM = orientationReachM > 0 ? orientationReachM : autoReachM(medianCollarSpacing(collars));
    const nearPicks = orientationsNearContacts(orientations, points, reachM);
    orientations = nearPicks.kept;
    if (nearPicks.total && !silent) setNotices((p) => [...p, notice("\"{unitName}\": {kept} of {total} structure pick(s) lie within {reachM} m of its contacts and steer this surface (Model settings > Picks).", { unitName, kept: nearPicks.kept.length, total: nearPicks.total, reachM })]);
    // #3264 — the automatic reach (twice the median collar spacing) can be wider than the drilling: then it filters nothing, and says so
    if (nearPicks.total > 1 && nearPicks.kept.length === nearPicks.total && !(orientationReachM > 0) && !silent) setNotices((p) => [...p, notice("The automatic reach ({reachM} m, twice the median collar spacing) kept every pick: set a shorter one under Model settings > Picks to use only the picks close to \"{unitName}\".", { reachM, unitName })]);
    // TASKS.csv #318 — outcrop measurements of the chosen types within the search radius of the mapped
    // contact, as orientations at their own (terrain) position. Only when a map contact is in play: a
    // bedding reading 3 km from anything being modelled has no business steering this surface.
    let mapReadings = 0;
    if (mapC && mapPts.length) {
      const o = originRef.current;
      const near = surfaceOrientationsNear(mapPts, mapC); mapReadings = near.length;
      near.forEach((m) => orientations.push({ x: m.x - o.x, y: m.y - o.y, z: m.z - o.z, dip: m.dip, azimuth: m.dipDir }));
      if (!silent) setNotices((p) => [...p, near.length ? notice("Added {near} outcrop measurement(s) ({classes}) within {radius} m of the mapped contact as orientations.", { near: near.length, classes: mapC.classes.join(", "), radius: mapC.radius }) : notice("No outcrop measurements of the chosen types lie within {radius} m of the mapped contact — none added as orientations.", { radius: mapC.radius })]);
    }
    let orientationEstimated = false; // TASKS.csv #2539 — the orientation below is the run's own estimate, not a pick
    if (!orientations.length) {
      // No structure/contact data to draw an orientation from — estimate one from the shape of the
      // litho points themselves instead of blocking the run. Less accurate than a real structure
      // pick, but lets the tool interpolate a surface from contacts alone, which is the point.
      const est = estimateOrientationFromPoints(points);
      // TASKS.csv #3780 (#3766) — an ASSIGNED geology trend's plane is the user's own statement of the structure: it is the run's orientation, in place of the contacts' plane
      // (which stays in the notice beside it, so a gap between them is seen). Only a trend with a dip and a dip direction.
      const gtAssigned = est.fit === "plane" ? trendWarp("implicit") : null;
      const usesTrend = !!(gtAssigned?.enabled && Number.isFinite(gtAssigned.trend?.dip) && Number.isFinite(gtAssigned.trend?.dipAzimuth));
      orientations = [usesTrend ? { ...est, dip: gtAssigned.trend.dip, azimuth: gtAssigned.trend.dipAzimuth, fit: "assigned trend" } : est];
      orientationEstimated = true;
      { const oh = !silent && oneHoleDipNotice(points, unitName); if (oh) setNotices((p) => [...p, oh]); } // #1687
      if (!silent && ovbSkipped) setNotices((p) => [...p, notice("Base of {unitName}: the {n} bedrock structure pick(s) were not used — the base of overburden is an erosion surface, not bedding or a contact. Its dip was estimated from its contact points (≈ {dip}°/≈ {azimuth}°).", { unitName, n: ovbSkipped, dip: Math.round(est.dip), azimuth: Math.round(est.azimuth) })]); // #3264
      else if (!silent && nearPicks.total) setNotices((p) => [...p, notice("No structure pick within {reachM} m of the \"{unitName}\" contacts: its dip was estimated from the contact points (≈ {dip}°/≈ {azimuth}°).", { reachM, unitName, dip: Math.round(est.dip), azimuth: Math.round(est.azimuth) })]);
      // TASKS.csv #2233 (review #2174) — picks loaded but no type chosen under Contact orientations is not "no structure picks found"
      else if (!silent && !picksAtStart && (layers.structure || []).some((r) => r.dip != null && r.azimuth != null)) { const loaded = (layers.structure || []).filter((r) => r.dip != null && r.azimuth != null); setNotices((p) => [...p, notice("No structure type is chosen as a contact orientation ({n} oriented pick(s) of {t} type(s) are loaded): the dip of \"{unitName}\" was estimated from its contact points (≈ {dip}°/≈ {azimuth}°). Tick a type under Model settings > Contact orientations to use the picks.", { n: loaded.length, t: new Set(loaded.map((r) => String(r.value))).size, unitName, dip: est.dip.toFixed(0), azimuth: est.azimuth.toFixed(0) })]); }
      else if (!silent) setNotices((p) => [...p, notice("No structure picks found — estimated a single dip/azimuth (≈ {dip}°/≈ {azimuth}°) from the shape of the \"{unitName}\" contact points: the orientation comes from the contacts alone.", /* #2928 (6): no 'import a structure CSV' on a project with none */ { dip: est.dip.toFixed(0), azimuth: est.azimuth.toFixed(0), unitName })]);
      // TASKS.csv #3766 — the estimate is the plane of least spread of the points (not an elevation-on-map regression, which flattened a steep unit); when a geology trend is assigned, the two are said side by side
      { const gt = !silent && est.fit === "plane" ? gtAssigned : null;
        if (gt?.enabled) setNotices((p) => [...p, notice(usesTrend ? "\"{unitName}\": the contact points lie on a plane dipping {dip}° towards {azimuth}°; the assigned geology trend \"{name}\" dips {tdip}° towards {taz}°. The run uses the assigned trend's plane as the orientation." : "\"{unitName}\": the contact points lie on a plane dipping {dip}° towards {azimuth}°; the assigned geology trend \"{name}\" dips {tdip}° towards {taz}°. The run uses the contact plane as the orientation.", { unitName, dip: est.dip.toFixed(0), azimuth: est.azimuth.toFixed(0), name: gt.trend.name, tdip: Math.round(gt.trend.dip), taz: Math.round(gt.trend.dipAzimuth) })]); }
    }
    // TASKS.csv #241 — the surface's type now comes from the source litho unit's own role
    // (roleForLithology, src/lib/layers.js) instead of always being hardcoded "stratigraphic_contact",
    // so a surface generated from e.g. "FLT" or a dyke code is correctly tagged fault/dyke rather than
    // silently mislabeled as an ordinary stratigraphic top.
    // TASKS.csv #176 — for a group, the role is the members' shared role when they all agree; if they
    // disagree it falls back to "stratigraphic" (the same default an unlisted raw code already gets)
    // rather than guessing from one member.
    let role;
    if (isMcode) role = mcodeInfo.role === "overburden" ? "overburden" : mcodeInfo.role === "stratigraphic" ? "stratigraphic" : "dyke"; // #599: intrusion / cross-cutting -> a cross-cutting surface type
    else if (isGroup) { const roles = new Set([...codes].map(roleForLithology)); role = roles.size === 1 ? [...roles][0] : "stratigraphic"; }
    else role = roleForLithology(unitName);
    const type = role === "overburden" ? "overburden_base" : role === "fault" ? "fault" : role === "dyke" || role === "vein" ? "dyke" : role === "breccia" ? "breccia_body" : "stratigraphic_contact"; // vein: #1369, a tabular cross-cutting body
    // A group's own assignable color drives its surface/legend; falls back to the first member's
    // per-code color if none set. Raw intervals in the 3D log keep their individual code colors.
    const color = isMcode ? (mcodeInfo.color || colorForLithology([...(mcodeLogged || [])][0] || unitName)) : isGroup ? (target.color || colorForLithology([...codes][0])) : colorForLithology(unitName);
    return { ...(mapReadings || points.some((q) => q.srcCode === "surface map") ? { mapUsed: true } : {}) /* #5924 */, label: isOverburdenUnit ? `Base of ${unitName}` : `Top of ${unitName}` /* #1684 */, meshName: unitName, ...(invertedUsed ? { invertedUsed } : {}) /* #5239 */, ...(orientationEstimated ? { orientationEstimated: true } : {}) /* #2539 */, ...(isMcode ? { contactHoles: holeCounts(points) } : {}), /* #1337 */ points, orientations, color, type, codes: isMcode ? [...mcodeLogged] : [...codes], sectionTags: [...sectionTags] /* #810 */, ...(isMcode ? { mcode: true } : {}), params: { ...(thinNote ? { orientationsAveraged: thinNote } : {}), ...(nearPicks.total ? { picksNearContacts: { kept: nearPicks.kept.length, of: nearPicks.total, withinM: reachM, automatic: !(orientationReachM > 0) } } : {}) } }; // codes: #356 model check (logged codes); mcode: #599
  };

  // TASKS.csv #810 — drawn upper contacts whose unit tag matches no unit of this run: name them, so a contact tagged
  // with the logged code while the run models a modelling code (or the reverse) is not ignored without a word
  const noteUnmatchedDrawnContacts = (specs) => {
    if (!includeSectionContacts) return;
    const tags = new Set([...specs.flatMap((s) => s.sectionTags || []), ...(explicitSurfaces || []).map((d) => d.name)]); // #811: an explicit surface's lines are its own
    const other = new Map();
    for (const s of sections || []) for (const c of s.contacts || []) if (c.isUpperContact && !tags.has(c.unit)) other.set(c.unit, (other.get(c.unit) || 0) + 1);
    if (other.size) setNotices((p) => [...p, asFailure(notice("Drawn cross-section contacts not used by this run (their unit matches none of its units): {v}. Re-tag them in the section window, or add that unit to the run.", { v: [...other].map(([u, n]) => `${u} ×${n}`).join(", ") }))]);
  };
  const runImplicitModel = async (unitName, runOpts = {}) => { // runOpts.ensemble — TASKS.csv #52 (a)
    if (!unitName) return;
    const traces = tracesRef.current;
    if (!traces.length) { setNotices((p) => [...p, noCollarsNotice(tr("the implicit model"), layers, assays)]); return; }
    // TASKS.csv #176 — a `group:<id>` pick resolves to its group object here; the raw-code path is untouched.
    const target = resolveLithoTarget(unitName);
    if (!target) { setNotices((p) => [...p, asFailure(notice("That lithology group no longer exists — pick another unit."))]); return; }
    if (isLeftOutUnit(modellingCodes, mcodeGroupOf, typeof target === "object" ? target.name : target)) { setNotices((p) => [...p, notice("Left out of the model: {codes}.", { codes: typeof target === "object" ? target.name : target })]); return; } // TASKS.csv #4026
    const spec = gatherLithoSurfaceSpec(target, traces, { mapConstraint });
    if (!spec) return;
    noteUnmatchedDrawnContacts([spec]);
    if (mapConstraint && spec.mapUsed) spec.params = { ...(spec.params || {}), surfaceMapContact: { units: mapConstraint.units, classes: mapConstraint.classes, radiusM: mapConstraint.radius } };
    // TASKS.csv #1191 / #1684 — an overburden unit's surface is its BASE (gatherLithoSurfaceSpec), typed overburden_base; the #1191
    // route through a stack did not work (the unit below never took the contact under overburden as its top)
    await runSurfaceModel(spec, runOpts.ensemble ? { ensemble: runOpts.ensemble } : undefined);
  };

  // Stratigraphic stack tool (TASKS.csv #52 follow-up): models several lithology units' top contacts
  // in ONE sidecar request instead of one at a time. This isn't just a convenience batch — sending
  // multiple surfaces together puts them in a single GemPy StructuralGroup, which fits them as
  // ordered iso-surfaces of one shared scalar field, guaranteeing the resulting surfaces don't cross
  // each other (the "hard rule" a stratigraphic pile has to obey). `unitNames` order matters: GemPy
  // treats the first entry as youngest and works down, so this expects the user's list to already be
  // arranged youngest (shallowest) to oldest (deepest) — the stack panel's UI enforces that ordering.
  // Deliberately litho-only, not structure/vein/dyke picks: cross-cutting features violate the very
  // non-crossing assumption this tool exists to enforce, so they're excluded from this tool by scope
  // (model them with the Structural tool instead, which has no such constraint) rather than trying to
  // half-support fault-cuts-through-stack modelling as a first pass — noted as a real follow-up (#52).
  const runStackModel = async (unitNamesAll, { method = "gempy", orderAsked = false } = {}) => { // orderAsked: the order was settled (#3994), do not ask again
    if (!unitNamesAll || unitNamesAll.length < 2) return;
    // TASKS.csv #4026 — a unit left out of the model (Modelling codes) is not in the stack, and the run says so where it would have been
    const leftOutNames = unitNamesAll.map((u) => resolveLithoTarget(u)).filter((t) => t && isLeftOutUnit(modellingCodes, mcodeGroupOf, typeof t === "object" ? t.name : t)).map((t) => (typeof t === "object" ? t.name : t));
    const unitNames = leftOutNames.length ? unitNamesAll.filter((u) => { const t = resolveLithoTarget(u); return !(t && leftOutNames.includes(typeof t === "object" ? t.name : t)); }) : unitNamesAll;
    if (leftOutNames.length) setNotices((p) => [...p, notice("Left out of the model: {codes}.", { codes: leftOutNames.join(", ") })]);
    if (unitNames.length < 2) return;
    const cake = method === "layercake"; // TASKS.csv #2905
    // TASKS.csv #3086 — the layer-cake takes the stack's faults (a cake per fault block, lib/layerCake.js); it refused them before
    const traces = tracesRef.current;
    if (!traces.length) { setNotices((p) => [...p, noCollarsNotice(tr("the stratigraphic stack"), layers, assays)]); return; }

    const specs = [];
    const skipped = [];
    // TASKS.csv #599 — the stack's own top-to-bottom order is the pile order for its modelling codes
    const pileOrder = unitNames.filter((u) => typeof u === "string" && u.startsWith("mcode:")).map((u) => u.slice(6));
    const specKey = new Map(); // TASKS.csv #1054 — stack unit key -> its spec, for a fault's "offsets units from ... down"
    const breakAt = new Set(); // TASKS.csv #1309 — index of the last gathered spec above each marked unconformity
    // TASKS.csv #1684 — overburden in a stack: not a surface of its own (its base would coincide with the next unit's top in one
    // field); the unit directly below it takes every contact under the overburden as its top, the base of overburden
    const targets = unitNames.map((u) => resolveLithoTarget(u));
    const ovbAt = targets.findIndex((t) => unitRoleOf(t) === "overburden");
    let ovbBases = null;
    if (ovbAt >= 0) {
      const ovb = targets[ovbAt], ovbName = typeof ovb === "object" ? ovb.name : ovb, ovbCodes = new Set(typeof ovb === "object" && !ovb.kind ? ovb.codes || [] : [ovbName]);
      const runs = codedRuns(layers.litho, modellingCodes, mcodeGroupOf);
      ovbBases = overburdenBases(runs, modellingCodes, mcodeDefaultRole, (run) => run.code === ovbName || ovbCodes.has(run.code) || run.rows.every((r) => ovbCodes.has(r.value))).bases;
      const next = targets[ovbAt + 1], nextName = next ? (typeof next === "object" ? next.name : next) : null;
      setNotices((p) => [...p, nextName
        ? notice("{ovb}: not a surface of its own in the stack. Its base is the top of {next}, the unit under it: the contact every hole shares.", { ovb: ovbName, next: nextName })
        : notice("{ovb}: nothing in the stack below it, so its base is not modelled here. Model {ovb} on its own with the Implicit tool for \"Base of {ovb}\".", { ovb: ovbName })]);
    }
    // TASKS.csv #3997 — the youngest unit when it is the cover (it starts most holes at the collar): its few tops would put a slab in the
    // stack, so with fewer than three it is left out as one that needs none; and it is said that its base is the surface to model
    // TASKS.csv #5244 — units that repeat down the holes with bedding dipping both ways (or marked overturned) are folded layers, not a steep
    // body, interbeds or veins: said once, and the advice that reads the repeats otherwise is left out (lib/foldedLayers.js). Raw codes and
    // groups only (a modelling code already splits a repeated unit); not for the layer-cake, which has no fold to offer
    const fold = (() => {
      if (cake || targets.some((t) => t && typeof t === "object" && t.kind === "mcode")) return null;
      const kOf = new Map();
      targets.forEach((t, k) => { if (t) (typeof t === "object" ? t.codes || [] : [t]).forEach((c) => { if (!kOf.has(c)) kOf.set(c, k); }); });
      const useTypes = new Set(orientTypes);
      const planes = [
        ...(layers.structure || []).filter((s) => useTypes.has(String(s.value))).map((s) => ({ dip: s.dip, dipDir: s.azimuth, overturned: s.overturned === true || isOverturnedValue(s.overturned) })),
        ...outcropBeddingRows(surfaceStructures).map((r) => ({ dip: r.dip, dipDir: r.dipDir })),
      ];
      const reps = stackRepeats(layers.litho || [], kOf, targets.length), f = foldedLayers(reps, planes);
      return f.folded ? { ...f, holes: reps.holes, repeating: reps.repeating, axis: foldAxis(planes) /* #5251 */ } : null;
    })();
    // TASKS.csv #5251 — with a bedding girdle, a fold trend is on offer in the Strat. stack pane (lib/foldTrend.js); never applied unasked.
    // #5252: handed to the run, which sets it once its solve lands (a layer-cake clears it)
    const offerKey = `stack:${[...unitNamesAll].sort().join("|")}`;
    // #5271: a strong girdle alone (few holes repeat) is said without the repeats
    if (fold) setNotices((p) => [...p, fold.by === "girdle" ? notice("Folded layers: bedding dips both ways about one fold axis. Conformable, one surface per unit, models them.")
      : fold.by === "dips" ? notice("Folded layers: units repeat down {r} of {h} holes and bedding dips both ways. Conformable, one surface per unit, models them.", { r: fold.repeating, h: fold.holes })
      : notice("Folded layers: units repeat down {r} of {h} holes and {n} bedding picks are overturned. Conformable, one surface per unit, models them.", { r: fold.repeating, h: fold.holes, n: fold.overturned })]);
    const coverAt = unitNames.findIndex((_, i) => i !== ovbAt), coverT = coverAt >= 0 ? targets[coverAt] : null;
    const coverCC = coverT ? collarCover(codedRuns(layers.litho, coverT.kind === "mcode" ? modellingCodes : null, typeof coverT === "object" ? mcodeGroupOf : null), typeof coverT === "object" ? coverT.name : coverT) : null;
    // TASKS.csv #5239 — the stack's own pile (youngest first) for raw-code and group units: a younger unit logged under an older one is a
    // pick of the older unit's top. Runs keyed by stack unit (a group's codes are one unit); a code outside the stack keeps its own name.
    const pileNames = targets.map((t, i) => (i === ovbAt || !t || (typeof t === "object" && t.kind === "mcode") ? null : typeof t === "object" ? t.name : t));
    const unitOfValue = new Map();
    targets.forEach((t, i) => { if (pileNames[i]) (typeof t === "object" ? t.codes || [] : [t]).forEach((c) => { if (!unitOfValue.has(c)) unitOfValue.set(c, pileNames[i]); }); });
    const stackPile = pileNames.filter(Boolean).length > 1 ? { names: pileNames.filter(Boolean), runs: codedRuns(layers.litho, null, (v) => unitOfValue.get(v) || null) } : null;
    unitNames.forEach((u, i) => {
      // TASKS.csv #176 — stackUnits carries `group:<id>` keys verbatim; resolve to the group object
      // only here, at the point the spec is actually gathered.
      const target = targets[i];
      if (i === ovbAt) return; // #1684
      const under = ovbAt >= 0 && i === ovbAt + 1; // #1684
      const myCodes = under ? new Set(typeof target === "object" && !target.kind ? target.codes || [] : [typeof target === "object" ? target.name : target]) : null;
      const extraBases = under ? ovbBases.filter((b) => !myCodes.has(b.below) && !myCodes.has(b.row.value) && !(typeof target === "object" && !target.kind && mcodeGroupOf(b.row.value) === target.name)) : null;
      let spec = target ? gatherLithoSurfaceSpec(target, traces, { silent: true, pileOrder, underOverburden: under, extraBases, stackPile, folded: !!fold }) : null;
      if (spec && i === coverAt && coverCC?.cover && spec.points.length < 3) spec = null; // #3997
      if (spec) { specs.push(spec); specKey.set(u, spec); } else skipped.push(target && typeof target === "object" ? target.name : target || "(deleted group)");
      if (stackBreaks?.includes(u) && specs.length) breakAt.add(specs.length - 1);
    });
    breakAt.delete(specs.length - 1); // nothing below it
    const movedPicks = specs.reduce((n, x) => n + (x.invertedUsed || 0), 0); // #5239
    if (movedPicks) setNotices((p) => [...p, notice("{n} contact(s) with a younger unit under an older one (an overturned or repeated limb) were given to the older unit's top.", { n: movedPicks })]);
    // TASKS.csv #2381 (review #2325, WA uranium) — a break above the LAST unit: that unit's top is the unconformity and follows the upper
    // package's field (#1309), so no package starts below it. The run said "1 conformable package(s)" and then ran erosional. Left out, said.
    const noPackageBelow = [...breakAt].filter((b) => b >= specs.length - 2);
    if (noPackageBelow.length) {
      noPackageBelow.forEach((b) => breakAt.delete(b));
      const lastUnit = specs[specs.length - 1]?.meshName;
      setNotices((p) => [...p, notice("The unconformity marked above the last unit ({unit}) was left out: the top of the unit under an unconformity follows the units above it, so with nothing under {unit} no package starts there. To fit the top of {unit} on its own, model it with the Implicit surface tool or as an Explicit surface from its logged tops.", { unit: lastUnit })]);
    }
    // TASKS.csv #1370 (review #1352, Silvertip) — the youngest unit of a stack needs no top of its own: on Silvertip the Earn clastics
    // start under overburden or at a hole start in every hole, and the stack's model is the top of McDame (Earn's base) down.
    // Skipped, it is said as such; the rest are still the ones the run cannot use.
    const youngestAt = unitNames.findIndex((_, i) => i !== ovbAt);
    const youngestName = youngestAt >= 0 ? (targets[youngestAt] && typeof targets[youngestAt] === "object" ? targets[youngestAt].name : targets[youngestAt]) : null;
    const youngestSkipped = youngestAt >= 0 && !specKey.has(unitNames[youngestAt]) && !!targets[youngestAt];
    const otherSkipped = youngestSkipped ? skipped.slice(1) : skipped; // overburden is never in skipped, so the youngest is first
    if (youngestSkipped) setNotices((p) => [...p, notice("{unit}: no top contacts it can use (the notes above say why). As the youngest unit of the stack it needs none: the stack is modelled from the top of the unit below it down.", { unit: youngestName })]);
    if (coverCC?.cover && coverCC.onto.length > 1) setNotices((p) => [...p, withCode(infoNotice(coverAdvice(youngestName, coverCC, { stack: true })), "cover", { unit: youngestName })]); // code: #4034 // #3997: on several rocks (on one, it is a layer like the rest)
    if (otherSkipped.length) setNotices((p) => [...p, asFailure(notice("Skipping from the stack (no top contacts it can use — no intervals, or every start is at a hole start or under casing, overburden, a cross-cutting or an older unit; the notes above say which): {skipped}.", { skipped: otherSkipped.join(", ") })) /* #1370 */]);
    // one surface left because the youngest unit needs no top, or because overburden's base is folded into the unit under it (#1684):
    // that contact is still a model — a stack of one is the same solve (runSurfaceModel is runSurfaceStack([spec]))
    const oneContactOk = specs.length === 1 && (youngestSkipped || ovbAt >= 0);
    if (oneContactOk) setNotices((p) => [...p, notice("One contact to model: {surface}. The stack has no second surface to keep it from crossing, so it is solved on its own.", { surface: ovbAt >= 0 && targets[ovbAt + 1] ? tr("{surface} (the base of {ovb})", { surface: specs[0].label, ovb: typeof targets[ovbAt] === "object" ? targets[ovbAt].name : targets[ovbAt] }) : youngestSkipped ? tr("{surface} (the base of {unit})", { surface: specs[0].label, unit: youngestName }) : specs[0].label })]);
    if (specs.length < 2 && !oneContactOk) { setNotices((p) => [...p, asFailure(notice("Need at least 2 units with data to model a stack — add more units or check your lithology import."))]); return; }
    noteUnmatchedDrawnContacts(specs);
    let packages = 0; // TASKS.csv #1309
    if (breakAt.size) {
      const moved = movePointsToUnconformities(specs, layers.litho || [], breakAt);
      const pk = surfacePackages(specs.length, breakAt);
      specs.forEach((s, k) => { s.package = pk[k]; });
      packages = new Set(pk).size;
      const list = moved.flatMap((n, k) => (n ? [tr("{n} to the top of {unit}", { n, unit: specs[k].meshName })] : [])).join(", ");
      setNotices((p) => [...p, notice("{packages} conformable package(s): {list}. Each is one field and truncates those below; the top of the unit under each unconformity is the unconformity. {moved}", { packages, list: pk.map((_, k) => k).filter((k) => k === 0 || pk[k] !== pk[k - 1]).map((k) => pk.flatMap((q, j) => (q === pk[k] ? [specs[j].meshName] : [])).join(" + ")).join(" | "), moved: list ? tr("Contacts moved onto it, where a younger unit lies directly on an older one: {list}.", { list }) : "" })]);
    }
    // TASKS.csv #1030 — a unit absent between its neighbours in a hole: in an erosional stack the contact between them is
    // also the missing unit's top, so it pinches out there; a conformable stack (one shared field) cannot do that
    let pinchFor = null; // #2905 — for a layer-cake taken up from the offer: its tops pinch out
    if (!breakAt.size && specs.length >= 3) {
      const po = pinchOutPoints(specs, layers.litho || []);
      if (po.absent.length) {
        const list = po.absent.map((a) => tr("{unit} absent in {n} hole(s)", { unit: a.unit, n: a.holes })).join(", ");
        pinchFor = new Map(po.add.map((pts, k) => [specs[k].meshName, pts]));
        if (stackRelation === "erode" || cake) {
          pinchFor = null;
          po.add.forEach((pts, k) => { if (pts.length) specs[k].points.push(...pts); });
          setNotices((p) => [...p, notice("Pinch-outs: {list}. Where a younger unit lies directly on an older one with these missing, that contact was also given to their tops, so they thin to nothing there.", { list })]);
        } else setNotices((p) => [...p, notice("{list}, between their neighbours. A conformable stack is one shared field: every unit keeps a thickness everywhere, so these cannot pinch out and are modelled where the logs have none. Choose Erode to let them pinch out.", { list })]);
      }
    }
    // TASKS.csv #360 — faults that offset the stack, solved in the same GemPy run (FAULT groups)
    const faultSpecs = [], faultKey = new Map(), faultWarnings = [], randomFaults = []; // randomFaults: #1543
    // TASKS.csv #5258 (study #5256) — the units' box (world): a Faults-pane fault takes points on its own sheet inside it, so they do not grow the solve's box
    const unitPts = specs.flatMap((s) => s.points || []), oW = originRef.current;
    const unitBox = unitPts.length ? { xmin: arrMin(unitPts.map((p) => p.x)) + oW.x, xmax: arrMax(unitPts.map((p) => p.x)) + oW.x, ymin: arrMin(unitPts.map((p) => p.y)) + oW.y, ymax: arrMax(unitPts.map((p) => p.y)) + oW.y, zmin: arrMin(unitPts.map((p) => p.z)) + oW.z, zmax: arrMax(unitPts.map((p) => p.z)) + oW.z } : null;
    stackFaults.forEach((key) => {
      const f = gatherFaultSpec(key, traces, unitBox);
      if (f.spec) { faultSpecs.push(f.spec); faultKey.set(key, f.spec); } else setNotices((p) => [...p, asFailure(notice("Fault \"{v}\" left out: {why}", { v: key.replace("|", " — "), why: f.why }))]);
      faultWarnings.push(...(f.warnings || [])); // #1372 — said after the run: the run's own messages pushed them out of the last six
      if (f.spec && f.random) randomFaults.push(f.random);
    });
    if (faultSpecs.length) setNotices((p) => [...p, notice("The stack is offset by {faultSpecs} fault(s) solved in the same model: {v}.", { faultSpecs: faultSpecs.length, v: faultSpecs.map((f) => f.meshName).join(", ") })]);

    // TASKS.csv #1054 — what each fault offsets: every unit (GemPy's default) or the units from a chosen one down, and the
    // faults listed after it that it also displaces. Sent as names; the sidecar maps them to GemPy's fault relations.
    const blockedFaults = []; // #4831
    stackFaults.forEach((key, i) => {
      const cfg = (stackFaultOffsets || {})[key], spec = faultKey.get(key);
      if (!spec || !cfg || (!cfg.from && !(cfg.faults || []).length)) return;
      const { from = 0, blocked } = cfg.from && specKey.has(cfg.from) ? faultFromIndex(specs, specKey.get(cfg.from), stackRelation) : {};
      if (blocked) blockedFaults.push({ fault: spec.meshName, unit: specKey.get(cfg.from).meshName, above: blocked });
      const later = stackFaults.slice(i + 1);
      spec.offsets = [...specs.slice(Math.max(0, from)).map((s) => s.meshName), ...(cfg.faults || []).filter((k) => later.includes(k) && faultKey.has(k)).map((k) => faultKey.get(k).meshName)];
    });
    if (blockedFaults.length) { // TASKS.csv #4831 — GemPy would offset the whole package, the younger unit with it: not run
      setNotices((p) => [...p, ...blockedFaults.map((b) => notice("{fault}: {unit} shares a package with {above}. Mark an unconformity between them, or choose another unit.", b))]);
      return;
    }
    // TASKS.csv #5261 (study #5256) — under Erode (a GemPy series per top) or packages (one per package), a fault offsets only the series with
    // picks on both of its sides, as Model from map (#4021): a top with every pick on one side of a fault took an unconstrained offset there
    // and, the youngest erosional surface, cut away the units below (73 % of logged metres on the study, 96 % with this). "Faults as solved"
    // then lists what each fault offsets
    if (faultSpecs.length && !cake && (breakAt.size || stackRelation === "erode")) {
      const { stackOffsetsBySides } = await import("../../lib/faultSides.js");
      const groups = breakAt.size ? [...new Set(specs.map((s) => s.package))].map((k) => specs.filter((s) => s.package === k)) : specs.map((s) => [s]);
      const sides = stackOffsetsBySides(faultSpecs, groups);
      const dropped = faultSpecs.filter((f) => sides[f.meshName]);
      // #5270: and a series whose picks the fault splits as the faults before it do (its column adds nothing: singular), in the same list
      for (const f of dropped) { f.offsets = sides[f.meshName].offsets; f.offsetsDropped = [...sides[f.meshName].oneSided, ...(sides[f.meshName].sameBlocks || [])]; } // the run record keeps both, so a replay matches
      if (dropped.length) setNotices((p) => [...p, ...dropped.flatMap((f) => { const sd = sides[f.meshName]; return [
        ...(sd.oneSided.length ? [notice("{fault} does not offset {tops}: under 3 picks on one side.", { fault: f.meshName, tops: sd.oneSided.join(", ") })] : []),
        ...(sd.sameBlocks?.length ? [notice("{fault} does not offset {tops}: no blocks of its own there.", { fault: f.meshName, tops: sd.sameBlocks.join(", ") })] : [])]; })]);
    }
    // TASKS.csv #1543 (review #1497, Lawyers) — what the picks say about a fault is known now: said before the solve too (it came 173 s
    // later), and a fault whose picks are no more aligned than random planes is asked about once, so minutes of GemPy can be saved
    if (faultWarnings.length) setNotices((p) => [...p, ...faultWarnings]);
    if (randomFaults.length && !await askConfirm(tr("{list}: the picks are no more aligned than random planes, so the fault surface from them is not a real plane. Run the stack anyway?", { list: randomFaults.map((r) => `\"${r.name}\" (k = ${Number(r.k).toFixed(1)})`).join(", ") }))) {
      setNotices((p) => [...p, notice("Stack run cancelled before solving: check the fault picks on the Stereonet, or give each structure its own name / ID.")]);
      return;
    }
    // TASKS.csv #2382 (review #2325, WA uranium) — the order typed here, checked against the holes before a run of minutes: a pair the holes
    // log the other way up (in 2/3 of the 3+ holes that have both) is said, with the order the holes give, and the run asks to go ahead
    {
      const kOf = new Map();
      specs.forEach((s, k) => (s.codes || [s.meshName]).forEach((c) => { if (!kOf.has(c)) kOf.set(c, k); }));
      const ord = stackOrderFromHoles(layers.litho || [], kOf, specs.length);
      if (ord.conflicts.length && !orderAsked) {
        const list = ord.conflicts.slice(0, 4).map((q) => tr("{older} is logged above {younger} in {against} of {of} holes that have both", { older: specs[q.older].meshName, younger: specs[q.younger].meshName, against: q.against, of: q.of })).join("; ");
        // TASKS.csv #3994 (Matt, Century) — three answers, not two: the order the holes give is one click away. The plan changes as little as it can: units the holes never show together keep
        // their place, a contradiction is not forced (lib/holesOrder.js); a marked unconformity is kept by unit, so it goes with its unit.
        const disp = (u) => specKey.get(u)?.meshName || String(u).replace(/^mcode:/, "");
        const plan = holesOrderPlan(layers.litho || [], unitNames, (u) => (specKey.get(u) ? specKey.get(u).codes || [specKey.get(u).meshName] : []));
        const holesOrder = plan.order.map(disp).join(", ");
        const unsettled = plan.contradictions.length ? "\n\n" + tr("The holes do not settle {list}: those stay as you set them.", { list: plan.contradictions.slice(0, 3).map((c) => c.units.map(disp).join(" / ")).join("; ") }) : "";
        const answer = await askChoice(tr("The stack's order does not match the holes: {list}. Down the holes the order is {order} (youngest first).", { list, order: holesOrder }) + unsettled,
          [{ label: "Cancel", value: "cancel" }, { label: "Run as it is", value: "asis" }, { label: "Use the holes' order", value: "holes", primary: true }]);
        if (answer === "holes" && !plan.same && typeof setStackUnits === "function") {
          setStackUnits(plan.order);
          setNotices((p) => [...p, notice("Stack put in the order the holes give (youngest first): {order}. Moves: {moves}. A marked unconformity went with its unit.", { order: holesOrder, moves: movesText(plan, disp).join(", ") })]);
          return runStackModel(plan.order, { method, orderAsked: true }); // every package, break and order-dependent step is gathered again from the new order
        }
        if (answer !== "asis" && answer !== "holes") {
          setNotices((p) => [...p, withCode(notice("Stack run cancelled before solving: the holes give the order {order} (youngest first). 'Use the holes' order' over the stack's units puts them in it; then run again.", { order: holesOrder }), "order", { order: plan.order }) /* #2926; code: #4034 */]);
          return;
        }
        setNotices((p) => [...p, notice("Run in the order given, although the holes give {order} (youngest first): {list}.", { order: holesOrder, list })]);
      }
      // TASKS.csv #2532 — units that come back down the holes are not layers: said before the run, which asks to go ahead
      const rep = stackRepeats(layers.litho || [], kOf, specs.length);
      if (!fold && rep.holes >= 3 && rep.repeating >= rep.holes / 2) { // #5244: not asked of folded layers
        const units = rep.byUnit.map((c, k) => [c, k]).filter(([c]) => c > 0).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([c, k]) => tr("{unit} in {n}", { unit: specs[k].meshName, n: c })).join(", ");
        if (!await askConfirm(tr("In {r} of {h} holes logging two or more of these units, a unit returns after another (up to {m} times in one hole: {units}). Surfaces will cut through alternating units; Veins / dykes or Modelling codes model them. Run the stack anyway?", { r: rep.repeating, h: rep.holes, m: rep.maxRuns, units }))) {
          setNotices((p) => [...p, notice("Stack run cancelled before solving: in {r} of {h} holes a unit comes back after another ({units}).", { r: rep.repeating, h: rep.holes, units })]);
          return;
        }
      }
    }
    // TASKS.csv #5248 — the stack's own units (as listed, not only the tops built) name its incrop layer, so a rerun finds it
    const stackUnitNames = [...new Set(unitNames.map((u, i) => { const t = targets[i]; return t && typeof t === "object" ? t.name : String(t ?? u).replace(/^mcode:/, ""); }))];
    await runSurfaceStack([...faultSpecs, ...specs], { relation: breakAt.size ? "erode" : stackRelation, packages, foldOffer: { key: offerKey, axis: fold?.axis || null } /* #5252 */, incropStack: { key: `stack:${[...stackUnitNames].sort().join("|")}`, units: stackUnitNames }, ...(youngestSkipped ? { unitAbove: youngestName } : {}) /* #4123 */, ...(cake ? { engine: "layercake" } : { offerCake: true /* #3086: the cake takes faults */, pinchFor }), ...(fold ? { folded: true } : {}) /* #5244 */ }); // TASKS.csv #271; #1309; #2905
    if (faultWarnings.length) setNotices((p) => [...p, ...faultWarnings]);
    // TASKS.csv #5243 — outcrop bedding stations are not orientations of the stack (#5245, #5250: they worsen it); the run says so instead of
    // ignoring them silently. #5254: they do count toward the fold check (#5244) and its axis (#5251), which the notice says
    if (!cake) { const outcropBed = outcropBeddingRows(surfaceStructures).length; if (outcropBed) setNotices((p) => [...p, notice("{n} outcrop bedding measurement(s) were used only to find folds and their axis, not in the surfaces.", { n: outcropBed })]); }
  };

  // TASKS.csv #817 — a stratigraphic model from the surface geology ALONE (no drillholes needed). Matt: "I wanna have a
  // way to import surface geology (maps and structural measuments) and build a 3d model out of it". `p`:
  //   layer / field: the geology map (polygons) and its unit attribute; order: the stratigraphic units, youngest first
  //   (suggested by lib/pileOrder.js, edited by the geologist); bedding / planes: orientations in world coordinates
  //   ({ x, y, dip, dipDir } - outcrop measurements and contact dips fitted from the draped traces); faults: [{ name,
  //   line: [[x, y]], dip, dipDir }]; relation: "onlap" | "erode".
  // Every contact between two units of the order is draped on the terrain (a point every 25 m) and becomes interface
  // points of the top of the OLDER unit. TASKS.csv #1030 — with units of the order missing between the two (A on C, no
  // B): in an erosional stack the points also go to the tops of the missing units, which then pinch out there; in a
  // conformable one (one shared field) they cannot, and only the older unit's top gets them. (It used to give them to
  // the unit directly below the younger one only - B, which is not there - and say that B pinched out.) The youngest unit's top is the ground: no surface. Units not in the order (intrusions,
  // breccias, hornfels...) are left out of the stack and named. Then the ordinary stack run: same solve, model check,
  // predicted geological map scored against the loaded map (#758).
  const runMapModel = async (p) => {
    const terrain = terrainForClipRef.current;
    if (!terrain) { setNotices((q) => [...q, asFailure(notice("A model from the map needs a terrain: the contacts and measurements are placed on the ground surface. Fetch or import one first (Maps > Terrain)."))]); return; }
    const order = (p.order || []).filter(Boolean);
    if (order.length < 2) { setNotices((q) => [...q, asFailure(notice("Put at least two stratigraphic units in the order to model."))]); return; }
    const o = originRef.current;
    // TASKS.csv #927 — on the ground; #2410 — where the terrain has no data, at the map layer's own elevation (its Elev.), counted, not skipped
    const planZ = Number.isFinite(Number(p.layer?.elevation)) ? Number(p.layer.elevation) : null;
    let onPlan = 0;
    const ground = (x, y) => { const g = terrainGroundAt(terrain, x, y); if (Number.isFinite(g) || planZ == null) return g; onPlan++; return planZ; };
    const api = (x, y, z) => ({ x: x - o.x, y: y - o.y, z: z - o.z });
    const thin = (line, step) => {
      const out = [line[0]];
      let acc = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let t = step - acc;
        while (t <= L) { out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += step; }
        acc = L - (t - step);
      }
      return out;
    };
    const { pointInRings, featureCategoryValue } = await import("../../lib/mapLayers.js");
    const { contacts, tooLarge } = extractMapContacts(p.layer, p.field);
    if (tooLarge) { setNotices((q) => [...q, asFailure(notice("Map too large: check its coordinates."))]); return; } // TASKS.csv #5886 — not "no shared contact"
    const rank = new Map(order.map((u, i) => [u, i]));
    const pointsOf = new Map(order.map((u) => [u, []]));
    const mapRelation = p.relation || stackRelation, pinched = new Set(), unpinched = new Set(); // #1030
    // TASKS.csv #1309 — unconformities the geologist marked, as indices into the order; the last unit has nothing below it
    const breaks = new Set((p.breaks || []).map((u) => rank.get(u)).filter((i) => i !== undefined && i < order.length - 1));
    let offTerrain = 0, unused = 0, lateral = 0;
    // TASKS.csv #4001 — facies of one formation and one age side by side: their contact is a lateral boundary, not a top (it fed one facies' top
    // and made Erosional singular where it met the unit above)
    const faciesKey = new Map();
    (p.facies || []).forEach((g, k) => g.forEach((u) => faciesKey.set(u, k)));
    const sideBySide = (a, b) => faciesKey.has(a) && faciesKey.get(a) === faciesKey.get(b);
    const topsOfContact = (ry, ro) => (breaks.size ? [order[contactSurface(ry, ro, breaks)]] : mapRelation === "erode" ? order.slice(ry + 1, ro + 1) : [order[ro]]); // #1030; #1309
    // TASKS.csv #3162 — the sampling step: 25 m, or longer on a big map so the points stay within GemPy's means (lib/gempyLimits.js)
    let usedM = 0;
    for (const c of contacts) {
      const [a, b] = c.units;
      if (!rank.has(a) || !rank.has(b) || sideBySide(a, b)) continue;
      const n = topsOfContact(Math.min(rank.get(a), rank.get(b)), Math.max(rank.get(a), rank.get(b))).length;
      for (const line of c.lines) for (let i = 1; i < line.length; i++) usedM += n * Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    }
    const stepM = mapContactStep(usedM);
    for (const c of contacts) {
      const [a, b] = c.units;
      if (!rank.has(a) || !rank.has(b)) { unused++; continue; }
      if (sideBySide(a, b)) { lateral++; continue; } // #4001
      const ry = Math.min(rank.get(a), rank.get(b)), ro = Math.max(rank.get(a), rank.get(b));
      const tops = topsOfContact(ry, ro);
      if (!breaks.size && ro > ry + 1) tops.slice(0, -1).forEach((u) => pinched.add(u));
      if (!breaks.size && ro > ry + 1 && mapRelation !== "erode") order.slice(ry + 1, ro).forEach((u) => unpinched.add(u));
      for (const line of c.lines) for (const [x, y] of thin(line, stepM)) { // stepM: #3162
        const z = ground(x, y);
        if (!Number.isFinite(z)) { offTerrain++; continue; }
        for (const surface of tops) pointsOf.get(surface).push({ ...api(x, y, z), srcCode: `${a}|${b}` });
      }
    }
    // TASKS.csv #1718 — the drillholes' logged contacts: the same tops as a map contact between those two units, at the contact's
    // depth on the hole's trace; an intercept excluded in the Contact picks table stays out
    let holeN = 0, holeHoles = 0, holeGaps = 0, holeNoTrace = 0, holeExcluded = 0, holeOutside = 0;
    // TASKS.csv #3045 (#2973's leftover) — only the holes collared inside the map's area: a 2 km map took the logged contacts of a 21 km field,
    // and the model box with them
    const [mbx0, mby0, mbx1, mby1] = p.layer?.bbox || [];
    const mapHoles = Number.isFinite(mbx0) ? new Set((collars || []).filter((c) => Number(c.x) >= mbx0 && Number(c.x) <= mbx1 && Number(c.y) >= mby0 && Number(c.y) <= mby1).map((c) => c.hole_id)) : null;
    if (p.holeCodes && Object.values(p.holeCodes).some(Boolean)) {
      const { holeContacts } = await import("../../lib/holeMapContacts.js");
      const hc = holeContacts(layers.litho || [], p.holeCodes, (u) => rank.has(u));
      const traces = tracesRef.current || [];
      const used = new Set();
      for (const c of hc.contacts) {
        if (excludedIntercepts.includes(interceptId("litho", c.row))) { holeExcluded++; continue; }
        if (mapHoles && !mapHoles.has(c.hole_id)) { holeOutside++; continue; } // #3045
        const t = traceOfHole(traces, c.hole_id);
        const q = t?.pts?.length ? findOnTrace(t.pts, c.depth) : null;
        if (!q) { holeNoTrace++; continue; }
        const ry = Math.min(rank.get(c.upper), rank.get(c.lower)), ro = Math.max(rank.get(c.upper), rank.get(c.lower));
        const tops = breaks.size ? [order[contactSurface(ry, ro, breaks)]] : mapRelation === "erode" ? order.slice(ry + 1, ro + 1) : [order[ro]];
        for (const surface of tops) pointsOf.get(surface).push({ ...sceneToApi(q), srcCode: `${c.upper}|${c.lower}`, hole_id: c.hole_id, depth: c.depth });
        holeN++; used.add(c.hole_id);
      }
      holeHoles = used.size; holeGaps = hc.gaps;
    }
    // TASKS.csv #1309 — a measurement steers the package its rock is in: a fitted contact dip by its contact, bedding by the map unit under it
    const mapOrientationPackage = (m) => {
      if (m.younger != null && rank.has(m.younger) && rank.has(m.older)) return contactPackage(Math.min(rank.get(m.younger), rank.get(m.older)), Math.max(rank.get(m.younger), rank.get(m.older)), breaks); // the order may have been changed since the dip was fitted
      const f = (p.layer.features || []).find((q) => pointInRings([m.x, m.y], q.parts || [q.geometry]));
      const u = f ? featureCategoryValue(f, p.field) : null;
      return rank.has(u) ? unitPackage(rank.get(u), breaks) : -1;
    };
    const orientations = [...(p.bedding || []), ...(p.planes || [])].map((m) => ({ m, z: ground(m.x, m.y) })).filter(({ m, z }) => Number.isFinite(z) && [m.dip, m.dipDir].every(Number.isFinite))
      .map(({ m, z }) => ({ ...api(m.x, m.y, z), dip: m.dip, azimuth: m.dipDir, ...(breaks.size ? { pkg: mapOrientationPackage(m) } : {}) }));
    // TASKS.csv #2409 (review #2325, WA uranium) — a buried, flat deposit has no outcrop measurement: with logged contacts in use, each top gets
    // an orientation fitted from its own contact points (a least-squares plane), instead of the run refusing
    if (!orientations.length && holeN < 3) { setNotices((q) => [...q, asFailure(notice("No orientations on the terrain: import outcrop measurements (bedding) or fetch a terrain that covers the map so contact dips can be fitted."))]); return; }
    const fittedTops = [];
    const specs = [], empty = [];
    const surfPkg = new Map(surfacePackages(order.length, breaks).map((k, i) => [order[i], k])), estimatedIn = new Set(); // #1309
    // TASKS.csv #3989 — each top takes the measurements near its OWN contacts (within NEAR_M, the nearest MAX_NEAR), the nearest few where none
    // is that near (and the run says which): every top took the whole map's set (1,492 orientations on a 13-top map, a solve past 15 minutes,
    // a dip from across the sheet bending a top where it is mapped)
    const NEAR_M = 2000, MAX_NEAR = 24, farTops = [];
    const nearOf = (u, pts, set) => { const r = orientationsNear(pts, set, { radiusM: NEAR_M, maxN: MAX_NEAR }); if (!r.near) farTops.push(u); return r.orientations; };
    const oriFor = (u, pts) => { // #1309 — this package's measurements; none: a dip from its own contact points, and the run says so
      if (!orientations.length) { const e = estimateOrientationFromPoints(pts); fittedTops.push({ u, n: pts.length, dip: e.dip, az: e.azimuth }); return [e]; } // #2409
      if (!breaks.size) return nearOf(u, pts, orientations); // #3989
      const k = surfPkg.get(u), own = orientations.filter((q) => q.pkg === k);
      if (own.length) return nearOf(u, pts, own); // #3989
      estimatedIn.add(u);
      return [estimateOrientationFromPoints(pts)];
    };
    const unitColour = (u) => mapUnitColour(p.layer, p.field, u) || colorForLithology(u); // #3989 — the map's own colour for the unit
    order.slice(1).forEach((u) => {
      const pts = pointsOf.get(u);
      if (!pts.length) { empty.push(u); return; }
      specs.push({ label: `Top of ${u}`, meshName: u, points: pts, orientations: oriFor(u, pts), ...(breaks.size ? { package: surfPkg.get(u) } : {}), color: unitColour(u), type: "stratigraphic_contact", codes: [u], params: { mapModel: { layer: p.layer.name, field: p.field, order, contactPoints: pts.length } } });
    });
    if (specs.length < 1) { setNotices((q) => [...q, asFailure(notice("None of the units below the youngest one shares a contact with a unit above it on the map, so there is nothing to model. Check the order."))]); return; }
    if (fittedTops.length) setNotices((q) => [...q, notice("No outcrop orientation: {n} orientation(s) fitted from the logged contacts, a least-squares plane through each top's contact points ({list}). A buried deposit with no bedding builds this way; outcrop measurements replace them.", { n: fittedTops.length, list: fittedTops.map((f) => `${f.u}: ${f.n} points, dip ${f.dip.toFixed(1)}° toward ${Math.round(f.az)}°`).join("; ") })]); // #2409
    // TASKS.csv #3989 — a fault's trace every FAULT_STEP_M (a short one in at least 4 steps), its end kept, and its dip about every km (2 to 8):
    // it was every 25 m with a dip every 8th point, and the work budget does not thin faults (thinForWork), so on Mount Raymond the six picked
    // faults (127 km) alone were ~5,100 points and ~640 orientations: past the 15-minute stop whatever the contacts were thinned to
    // (measured on Mount Raymond: 250 m solves in about 3 minutes, fit 10 %; 1 km gave the map's contacts more room, 280 points not 165, and
    // fit 6 %: the faults' share is not what limits the fit, so the finer traces stay)
    const FAULT_STEP_M = 250;
    const faultSpecs = (p.faults || []).map((f) => {
      let len = 0;
      for (let i = 1; i < (f.line || []).length; i++) len += Math.hypot(f.line[i][0] - f.line[i - 1][0], f.line[i][1] - f.line[i - 1][1]);
      const trace = thin(f.line, Math.max(25, Math.min(FAULT_STEP_M, len / 4)));
      const end = f.line?.[f.line.length - 1];
      if (end && Math.hypot(end[0] - trace[trace.length - 1][0], end[1] - trace[trace.length - 1][1]) > 1) trace.push(end);
      const pts = trace.map(([x, y]) => ({ x, y, z: ground(x, y) })).filter((q) => Number.isFinite(q.z));
      if (pts.length < 2 || !Number.isFinite(f.dip) || !Number.isFinite(f.dipDir)) return null;
      const nOri = Math.max(2, Math.min(8, Math.round(len / 1000)));
      const at = new Set(Array.from({ length: nOri }, (_, k) => Math.round((k * (pts.length - 1)) / (nOri - 1))));
      const or = pts.filter((_, i) => at.has(i)).map((q) => ({ ...api(q.x, q.y, q.z), dip: f.dip, azimuth: f.dipDir }));
      return { label: `Fault: ${f.name}`, meshName: `Fault ${f.name}`, points: pts.map((q) => api(q.x, q.y, q.z)), orientations: or, color: colorForStructure("FLT"), type: "fault", fault: true };
    }).filter(Boolean);
    // TASKS.csv #4021 — each fault offsets only the tops with contact points on both of its sides: a top with all its points on one side gave
    // that fault's drift a zero column and made the solve singular (Mount Raymond, Erosional: a series per top). Sent as the fault's offsets (#1054);
    // the solve's own "Faults as solved" notice then lists what each fault offsets
    if (faultSpecs.length) {
      const { faultOffsetsBySides } = await import("../../lib/faultSides.js");
      const sides = faultOffsetsBySides(faultSpecs, specs);
      for (const f of faultSpecs) f.offsets = sides[f.meshName].offsets;
    }
    const left = (p.leftOut || []).filter(Boolean);
    setNotices((q) => [...q, appendNotice(notice("Model from the map: {v} surface(s) from {n} contact point(s) and {m} orientation(s){f}.{e}{l}", {
      v: specs.length, n: specs.reduce((s, x) => s + x.points.length, 0).toLocaleString(), m: orientations.length,
      f: faultSpecs.length ? tr(", with {k} fault(s)", { k: faultSpecs.length }) : "",
      e: empty.length ? tr(" No map contact reaches the top of: {u} (they are not modelled).", { u: empty.join(", ") }) : "",
      l: left.length ? tr(" Left out of the stack (not stratigraphic): {u}.", { u: left.join(", ") }) : "",
    }), (pinched.size ? tr(" Pinched out where the map shows them missing between their neighbours: {u}.", { u: [...pinched].join(", ") }) : "")
      + (unpinched.size ? tr(" Missing between their neighbours in places, but a conformable stack cannot pinch them out (choose Erosional for that): {u}.", { u: [...unpinched].join(", ") }) : "")
      + (estimatedIn.size ? tr(" No measurement in the package of: {u}. Dip estimated from contact points.", { u: [...estimatedIn].join(", ") }) : "") // #1309
      + (farTops.length ? tr(" No measurement within {km} km of the contacts of: {u}. They take the nearest ones.", { km: NEAR_M / 1000, u: farTops.join(", ") }) : "") // #3989
      + (holeN ? tr(" {h} of the contact points are logged contacts in {k} drillhole(s).", { h: holeN, k: holeHoles }) : p.holeCodes ? tr(" No logged contact between two units of the order was found in the drillholes.") : "") // #1718
      + (holeGaps ? tr(" {g} logged contact(s) left out: over {m} m unlogged or not used between the two units.", { g: holeGaps, m: 10 }) : "")
      + (holeExcluded ? tr(" {g} logged contact(s) excluded in the Contact picks table.", { g: holeExcluded }) : "")
      + (holeOutside ? tr(" {g} logged contact(s) in holes collared outside the map's area were left out: the model stands on the map.", { g: holeOutside }) : "") /* #3045 */
      + (holeNoTrace ? tr(" {g} logged contact(s) on holes with no trace were skipped.", { g: holeNoTrace }) : "")
      + (stepM > MAP_CONTACT_STEP_M ? tr(" The map's contacts were sampled every {s} m, not every {s0} m, to keep about {n} points: GemPy's memory grows with the square of the points ({n0} at {s0} m).", { s: stepM, s0: MAP_CONTACT_STEP_M, n: Math.round(usedM / stepM).toLocaleString(), n0: Math.round(usedM / MAP_CONTACT_STEP_M).toLocaleString() }) : "") // #3162
      + (offTerrain ? tr(" {k} contact point(s) beyond the terrain were skipped.", { k: offTerrain }) : "") + (onPlan ? tr(" {k} contact point(s) and measurement(s) off the terrain's data were placed at the map layer's elevation (RL {z}), where the surfaces are also cut.", { k: onPlan, z: Math.round(planZ) }) : "") /* #2410 */ + (unused ? tr(" {k} contact(s) involve units outside the order.", { k: unused }) : "") + (lateral ? tr(" {k} contact(s) between facies of one formation and age are lateral, not tops: left out.", { k: lateral }) : "") /* #4001 */)]); // appendNotice: #821
    await runSurfaceStack([...faultSpecs, ...specs], { fromMap: true /* #3162 */, mapLayer: p.layer, mapField: p.field, onFit: p.onFit, aboveColor: unitColour(order[0]) /* #3989 */, fullDetail: !!p.fullDetail /* #3198 follow-up */, relation: breaks.size ? "erode" : p.relation || stackRelation, aboveUnit: order[0], packages: new Set(specs.map((s) => s.package)).size, ...(planZ != null ? { groundFallbackZ: planZ } : {}) }); // #2410 // #1309
  };

  const gatherFaultSpec = (key, traces, unitBox = null) => {
    const [type, id] = key.split("|");
    if (type === "surf") { // TASKS.csv #4006 — a fault built in the Faults pane: the points and orientations it was solved from (world, kept on it)
      const s = (ctx.generatedSurfaces || []).find((x) => x.id === id), inp = s?.params?.inputs, o = originRef.current;
      if (!inp?.points?.length || !inp?.orientations?.length) return { why: tr("the fault surface is no longer in the project, or it keeps no inputs.") };
      if (inputsElsewhere(s)) return { why: oldInputsLine() }; // TASKS.csv #5401
      // TASKS.csv #5258 (study #5256) — and points on the sheet built: one from one pick was left out (under two points), one from two came back bent
      const onSheet = sheetPoints(s.vertices || s.positions, unitBox).map(([x, y, z]) => ({ x: x - o.x, y: y - o.y, z: z - o.z, sheet: true })); // sheet: #5264, not its evidence
      const fe = s.params?.faultEvidence, ext = fe?.extent === "finite" ? { extent: { kind: "finite", marginM: Number(fe.marginM) || 0 } } : {}; // TASKS.csv #5264 — the layer-cake tapers it to 0 at its tips
      return { warnings: [], spec: { label: `Fault: ${String(s.name).replace(/^Fault:\s*/i, "")}` /* #4221 — it read 'Fault: Fault: Fault 1' */, meshName: s.name, points: [...inp.points.map(([x, y, z]) => ({ x: x - o.x, y: y - o.y, z: z - o.z })), ...onSheet], orientations: inp.orientations.map(([x, y, z, dip, azimuth]) => ({ x: x - o.x, y: y - o.y, z: z - o.z, dip, azimuth })), color: colorForStructure("FLT"), type: "fault", fault: true, ...ext } };
    }
    const rows = (layers.structure || []).filter((s) => String(s.value) === type && (s.structure_id || "") === id && Number.isFinite(s.dip) && Number.isFinite(s.azimuth));
    const points = [];
    rows.forEach((s) => {
      const t = traceOfHole(traces, s.hole_id);
      const p = t ? findOnTrace(t.pts, s.depth) : null;
      if (p) points.push({ ...sceneToApi(p), hole_id: s.hole_id, depth: s.depth }); // #1225 — so the pick check names them; the sidecar ignores fields it doesn't declare
    });
    const orientations = structureRowsToOrientations(rows, traces);
    if (!points.length || !orientations.length) return { why: "its picks could not be placed on the hole traces." };
    // TASKS.csv #1372 (review #1352, Silvertip) — five unrelated "Fault" picks in three pads were solved as one fault plane in silence
    // (the Structures tool warns on the same picks), and the fault was named "Fault Fault". The same checks as runStructuralModel:
    // picks no more aligned than random planes (#1066), and picks of several holes with no ID. "<type> (all picks)" without an ID.
    const name = id ? `${type} — ${id}` : tr("{type} (all picks)", { type });
    const warnings = [], fs = rows.length >= 4 ? fisherStats(rows) : null, holes = new Set(rows.map((s) => s.hole_id)).size;
    if (fs?.noPreferred) warnings.push(notice("Warning: the {n} \"{name}\" picks show no preferred orientation (k = {k}, at the level of random planes), so their dips do not define one surface. Check them on the Stereonet, or give each structure its own name/ID.", { n: rows.length, name, k: fs.k.toFixed(1) }));
    if (!id && holes > 1) warnings.push(notice("All {rows} \"{structType}\" picks ({holes} holes) are modelled as ONE surface. If they belong to different {v}, map a structure name/ID column when importing the structure file and each will be modelled on its own.", { rows: rows.length, structType: type, holes, v: tr("faults") }));
    return { warnings, random: fs?.noPreferred ? { name, k: fs.k } : null, spec: { label: `Fault: ${name}`, meshName: /fault|flt|shear/i.test(type) ? name : `Fault ${name}`, points, orientations, color: colorForStructure(type), type: "fault", fault: true } }; // random: #1543
  };

  // Structural modelling tool: models a surface from one structure-plane type (e.g. a fault or shear
  // pick's "value"), self-referentially — each pick's own position feeds the interface point AND its
  // own dip/azimuth feeds the orientation at that point. Unlike the litho/alteration tools, this
  // doesn't need a separate structure-layer lookup, since the structure picks ARE the thing being
  // modelled here.
  const runStructuralModel = async (structType, opts = {}) => { // opts.rows: TASKS.csv #3919 — the guided Faults tool's declustered picks (a quick first model)
    if (opts.faultSpecs) { // TASKS.csv #4006 — the Faults pane's faults, from every kind of evidence (api frame), each solved as its own fault surface
      if (!tracesRef.current.length && opts.faultSpecs.some((s) => s.needsHoles)) { setNotices((p) => [...p, noCollarsNotice(tr("the fault model"), layers, assays)]); return; }
      for (const spec of opts.faultSpecs) await runSurfaceModel(spec, { trendTool: "structural" });
      return;
    }
    if (!structType) return;
    const traces = tracesRef.current;
    if (!traces.length) { setNotices((p) => [...p, noCollarsNotice(tr("the structural model"), layers, assays)]); return; }

    let rows = (opts.rows || layers.structure || []).filter((s) => String(s.value).toUpperCase() === String(structType).toUpperCase() && s.dip != null && s.azimuth != null && !isNaN(s.dip) && !isNaN(s.azimuth));
    if (!rows.length) { setNotices((p) => [...p, asFailure(notice("No \"{structType}\" structure picks with dip/azimuth found — nothing to model.", { structType }))]); return; }
    const domain = domains.find((d) => d.id === modelDomainId);
    rows = filterRowsByDomain(rows, traces, (s) => s.depth, pointInDomain);
    if (!rows.length) { setNotices((p) => [...p, asFailure(notice("No \"{structType}\" picks fall inside domain \"{v}\" — nothing to model.", { structType, v: domain?.name }))]); return; }
    const preEllipsoid = rows.length;
    rows = filterRowsBySearchEllipsoid(rows, traces, (s) => s.depth);
    if (searchEllipsoid.enabled && rows.length < preEllipsoid) {
      setNotices((p) => [...p, notice("Search ellipsoid: excluded {v} of {preEllipsoid} \"{structType}\" pick(s) with fewer than {minSamples} neighbour(s) inside the ellipsoid.", { v: preEllipsoid - rows.length, preEllipsoid, structType, minSamples: searchEllipsoid.minSamples })]);
    }
    if (!rows.length) { setNotices((p) => [...p, asFailure(notice("All \"{structType}\" picks were excluded by the search ellipsoid — widen its ranges or lower the minimum neighbour count.", { structType }))]); return; }

    // TASKS.csv #362 — one surface per named structure. Picks carrying a structure_id are modelled per ID;
    // picks without one form their own group. Without any IDs, all picks of the type are still one surface
    // (the only thing possible), but the notice now says so instead of implying it is one fault.
    const byId = new Map();
    rows.forEach((s) => { const k = s.structure_id || ""; if (!byId.has(k)) byId.set(k, []); byId.get(k).push(s); });
    const named = [...byId.keys()].filter(Boolean);
    if (!named.length) {
      const holes = new Set(rows.map((s) => s.hole_id)).size;
      if (holes > 1) setNotices((p) => [...p, notice("All {rows} \"{structType}\" picks ({holes} holes) are modelled as ONE surface. If they belong to different {v}, map a structure name/ID column when importing the structure file and each will be modelled on its own.", { rows: rows.length, structType, holes, v: /flt|fault|shear/i.test(structType) ? tr("faults") : tr("structures") })]);
    } else {
      setNotices((p) => [...p, notice("Modelling {named} named \"{structType}\" structure(s) separately: {named2}{v}.", { named: named.length, structType, named2: named.join(", "), v: byId.has("") ? tr(", plus {n} pick(s) with no name as one more surface", { n: byId.get("").length }) : "" })]);
    }
    // TASKS.csv #2048 (review #2013, 3D Modelling) — Woodjam's 47 VEIN_Uniq stockwork picks (2 holes, k = 3.4) were solved as ONE GemPy
    // surface for 15 s with the 'no preferred orientation' warning only afterwards; the stack has asked first since #1543. A group whose
    // picks are as scattered as random planes, or that a hole cuts more than 2.5 times (a vein set), is asked about before the solve.
    const setLike = [...byId].map(([id, group]) => {
      const fs = group.length >= 4 ? fisherStats(group) : null, holes = new Set(group.map((s) => s.hole_id)).size, perHole = group.length / Math.max(1, holes);
      const why = [fs?.noPreferred ? tr("no preferred orientation (k = {k})", { k: Number(fs.k).toFixed(1) }) : null, group.length >= 4 && perHole > 2.5 ? tr("{n} picks per hole", { n: perHole.toFixed(1) }) : null].filter(Boolean);
      return why.length ? `"${id ? `${structType} — ${id}` : structType}" (${group.length} picks, ${why.join(", ")})` : null;
    }).filter(Boolean);
    if (setLike.length && !await askConfirm(tr("{list}: these picks behave like a vein set or fabric, not one surface. Model them anyway?", { list: setLike.join("; ") }))) {
      setNotices((p) => [...p, notice("Structure model cancelled before solving. For a vein set, its mean plane can be a structural trend (Stereonet > Add as trend), or give each structure its own name / ID.")]);
      return;
    }
    // TASKS.csv #83 — a "structure" layer covers contacts, faults, shear zones, foliation, veins all
    // under one layer type (see sample_data's structure.csv), so this tool's own picked structType
    // string is the best available signal for a starting-guess surface type — refined further by
    // guessSurfaceType's regex, overridable by the user afterward regardless.
    for (const [id, group] of byId) {
      const name = id ? `${structType} — ${id}` : named.length ? `${structType} — unnamed` : structType;
      const points = [];
      group.forEach((s) => {
        const t = traceOfHole(traces, s.hole_id);
        if (!t) return;
        const p = findOnTrace(t.pts, s.depth);
        if (p) points.push({ ...sceneToApi(p), hole_id: s.hole_id, depth: s.depth }); // #1548 — the pick check names the hole and depth, as for faults (#1225)
      });
      const orientations = structureRowsToOrientations(group, traces);
      if (!points.length || !orientations.length) { setNotices((p) => [...p, notice("Couldn't locate \"{name}\" picks along the hole traces.", { name })]); continue; }
      // TASKS.csv #1066 — the same orientation check as the Stereonet: picks no more aligned than random planes still
      // run (the user asked for them), but the result is not presented as a structure the picks define
      const fs = group.length >= 4 ? fisherStats(group) : null;
      if (fs?.noPreferred) setNotices((p) => [...p, notice("Warning: the {n} \"{name}\" picks show no preferred orientation (k = {k}, at the level of random planes), so their dips do not define one surface. Check them on the Stereonet, or give each structure its own name/ID.", { n: group.length, name, k: fs.k.toFixed(1) })]);
      await runSurfaceModel({ label: `Structure: ${name}`, meshName: name, points, orientations, color: colorForStructure(structType), type: guessSurfaceType(`Structure: ${structType}`, structType) }, { trendTool: "structural" }); // #679 — its own trend slot
    }
  };

  // Alteration modelling tool. TASKS.csv #272 — REWRITTEN (Leapfrog-specialist review).
  //
  // What this used to do, and why it was wrong: it gathered the alteration intervals' TOP contacts and
  // pushed them through runSurfaceModel — i.e. the same directed, single-polarity, one-sided-contact
  // GemPy machinery the stratigraphic/structural tools use. That machinery models a surface with a
  // coherent "younger above, older below" polarity, fitted through top picks only. An alteration halo
  // has no such polarity: it's a closed 3D envelope around a mineralising conduit whose base is as much
  // part of the body as its top, and it can wrap around, pinch and swell in any direction. The old code
  // did return *a* surface (so nothing looked broken), but it was a draped contact through the tops of
  // the altered intervals, not a halo — a geologist comparing it to the same data in Leapfrog would not
  // recognise the result.
  //
  // What it does now: treats "is this rock altered with this assemblage?" as a 0/1 INDICATOR sampled
  // along every hole that has any alteration logging (1 inside a target-assemblage interval, 0 inside
  // any other logged alteration interval), interpolates that indicator onto a regular grid with the same
  // estimateDenseGrid used by the numeric grade-shell tool, and extracts the 0.5 iso-surface with
  // marching cubes. That produces a genuinely closed envelope with no assumed up-direction — the
  // standard implicit construction for this kind of body, and the fix direction #272 asked for. No
  // GemPy/sidecar involvement any more, so it also runs offline and in a few hundred ms.
  //
  // Deliberate consequences worth knowing: (a) the structure layer no longer feeds this tool, because a
  // dip/azimuth constraint is meaningless for a closed envelope; (b) the search ellipsoid's
  // minimum-neighbour filter no longer applies (it exists to drop under-supported CONTACT picks), but
  // the anisotropy trend IS honoured, by warping into the same normalized space runSurfaceStack uses;
  // (c) the model domain still restricts which sample points are used.
  // TASKS.csv #1333 — the same envelope for a modelling code ("mcode:NAME"): 1 inside the intervals with that code, 0 in every
  // other logged lithology interval, so several intervals per hole make one closed unit, which a surface through tops cannot.
  // bodyOpts: a modelling code's own settings, TASKS.csv #1340 — { iso, largest, search, cell }; a code is a rock unit, so it follows the geology trend
  // TASKS.csv #1574 (review #1497, Lawyers) — source: { layer: "alt" | "custom:<id>", field, min }: the halo can be built from a
  // categorical custom layer (Lawyers' Silicification log, 2,753 intervals) and only from the intervals whose numeric field
  // (intensity 1-3) is at or above a value; null = the Alteration layer as before
  const runAlterationModel = (target, bodyOpts = {}, source = null) => {
    if (!target) return;
    const isCode = String(target).startsWith("mcode:");
    // TASKS.csv #4210 — "points:<id>": a point log's numeric field (target), altered at or above source.min (lib/pointFlagHalo.js)
    const pointSrc = !isCode && source?.layer?.startsWith("points:") ? (customLayers || []).find((c) => String(c.id) === source.layer.slice(7)) || null : null;
    const pointMin = pointSrc ? (Number.isFinite(Number(source.min)) && source.min !== "" && source.min != null ? Number(source.min) : 1) : null;
    const customSrc = !isCode && source?.layer?.startsWith("custom:") ? (customLayers || []).find((c) => String(c.id) === source.layer.slice(7)) || null : pointSrc;
    const minField = !isCode && source?.field && Number.isFinite(Number(source.min)) ? { field: source.field, min: Number(source.min), vocab: !!source.vocab, label: source.minLabel || null } : null; // vocab, label: #2230
    const anisotropy = trendWarp(isCode ? "implicit" : "alteration"); // TASKS.csv #650
    const searchSetting = isCode ? bodyOpts.search || 0 : alterationSearchRadius, cellSetting = isCode ? bodyOpts.cell || 0 : alterationCellSize;
    let altValue = isCode ? String(target).slice(6) : target, sourceKey = isCode ? "litho" : source?.layer === "vein" ? "vein" : source?.layer === "litho" ? "litho" : "alt"; // vein: #2050; litho: #2226
    if (!isCode && source?.layer === "weath") sourceKey = "weath"; // TASKS.csv #2529 — the Weathering layer as an envelope (top of fresh rock, oxide zone)
    const isTargetRow = (r) => (isCode ? effectiveCode(r, modellingCodes, mcodeGroupOf) === altValue : String(r.value) === String(altValue) && (!minField || (minField.vocab ? (intensityRank(r[minField.field]) ?? -1) : Number(r[minField.field])) >= minField.min)); // minField: #1574; vocab (letters ranked): #2230
    const traces = tracesRef.current;
    if (!traces.length) { setNotices((p) => [...p, noCollarsNotice(isCode ? tr("the unit body") : tr("the alteration model"), layers, assays)]); return; }

    const domain = domains.find((d) => d.id === modelDomainId);
    const o = originRef.current;
    // TASKS.csv #2782 (split from #2540) — one name for the body of a code whatever the route: 'Envelope: P' from Lithology, a custom layer,
    // Weathering (#2529) or Modelling codes (it was 'Unit body: P' and 'Alteration halo: Rock2 P'); an Alteration code stays a halo, a vein set
    // its envelope. The intensity floor stays in the name (it defines the body); the source layer is a setting (params.sourceLayer), and
    // repeats are told apart by the settings that differ (lib/viewer/surfaceLabels.js).
    const head = sourceKey === "vein" ? "Vein set envelope" : sourceKey === "alt" && !customSrc ? "Alteration halo" : "Envelope";
    const label = `${head}: ${altValue}${minField ? ` (${minField.field} ≥ ${minField.vocab ? (minField.label || minField.min) : minField.min})` : pointSrc ? ` (≥ ${pointMin})` : ""}`; // #1574; vein: #2050; points: #4210
    setAlterationBusy(true);
    ownTask(label).set(20); // #2379
    const job = beginJob(label); // TASKS.csv #3953
    const jobNotices = noticesOf(job); // TASKS.csv #3963 — its notices before it lands go to its own project
    // Deferred exactly like runNumericModel (see its comment) so the busy state paints before the
    // synchronous grid pass — a timer, not rAF, because rAF never fires in a hidden window.
    setTimeout(async () => {
      try {
        const { marchingCubes } = await import("../../lib/marchingCubes.js"); // #476 — loaded on first use
        const { samplePointsFromIntervals } = await import("../../lib/estimation.js"); // #552 — on demand
        const { runEstimation } = await import("../../lib/estimationClient.js"); // #520 — the grid runs in a worker
        const srcRows = customSrc ? (modelArea === "checked" ? restrictRowsToHoles(customSrc.rows || [], visibleHoles) /* #2535 — a custom layer is not in the area-restricted layers */ : customSrc.rows) : null;
        const altRows = ((pointSrc ? (await import("../../lib/pointFlagHalo.js")).pointFlagIntervals(srcRows, altValue, pointMin) /* #4210 */ : customSrc ? srcRows : layers[sourceKey]) || []).filter((r) => r.hole_id != null && r.from != null && r.to != null && !isNaN(r.from) && !isNaN(r.to) && Number(r.to) > Number(r.from)); // customSrc: #1574
        // TASKS.csv #52 (c) — an active intercept set restricts the TARGET picks only. The zeros (every
        // other logged alteration interval) are what close the envelope (#272), so filtering those by a
        // set the user built to describe the target would open the halo up instead of narrowing it.
        const targetRows = altRows.filter((r) => isTargetRow(r) && !excludedIntercepts.includes(interceptId(sourceKey, r)) && interceptInActiveSet(interceptId(sourceKey, r)));
        if (!targetRows.length) throw new Error(isCode ? tr("No intervals have the code \"{altValue}\" — nothing to model.", { altValue }) : tr("No alteration intervals found for \"{altValue}\" — nothing to model.", { altValue }));

        // Auto parameters come from the spacing of the holes that actually carry alteration logging,
        // not every collar in the project — a regional hole 5 km away shouldn't set the halo's scale.
        const loggedHoles = new Set(altRows.map((r) => r.hole_id));
        const auto = autoHaloParams(collars.filter((c) => loggedHoles.has(c.hole_id)), tracesRef.current || null); // traces: #2228 — fans share a collar
        if (auto.fromTraces && !(searchSetting > 0 && cellSetting > 0)) jobNotices((p) => [...p, notice("Auto cell and search from the hole spacing along the traces ({t} m at depth): the collars of these holes cluster ({c} m apart: fans drilled from shared sites), so their spacing says nothing about the rock between the holes.", { t: Math.round(auto.spacing), c: auto.collarSpacing != null ? auto.collarSpacing.toFixed(2) : "?" })]);
        // TASKS.csv #1683 — a unit body's auto cell and search come from the code's own logged runs (an alteration halo keeps the
        // hole-spacing rule: it is a halo around the holes, not a logged body)
        // TASKS.csv #2530 (review #2486, WA lithium) — a Lithology or Weathering code set as an envelope is a logged body too: the same rule as
        // Closed body of a unit (15 m search there), not the halo's hole-spacing rule (60 m), which gave the same pegmatite 4.85 Mm³ against 0.53
        const loggedBody = isCode || sourceKey === "litho" || sourceKey === "weath";
        const codeRuns = loggedBody ? mergedRuns(targetRows) : [];
        const autoB = loggedBody ? autoBodyParams(codeRuns.map((r) => r.to - r.from), auto) : auto;
        let radius = searchSetting > 0 ? searchSetting : autoB.radius, radiusRaisedFrom = null;
        const cs = cellSetting > 0 ? cellSetting : autoB.cell;

        // Indicator intervals: 1 inside the target assemblage, 0 inside any other logged alteration.
        // The zeros are what CLOSE the envelope — without a "definitely not altered" sample between two
        // altered holes, an indicator interpolation has nothing pulling it back below 0.5.
        const subLen = Math.max(0.5, cs / 2);
        const intervals = [];
        let notRecordedM = 0; // #3267
        altRows.forEach((r) => {
          const isTarget = isTargetRow(r);
          if (!isTarget && isNotRecorded(r.value)) { notRecordedM += Math.max(0, Number(r.to) - Number(r.from)) || 0; return; } // #3267 — 'NR' is unknown, as a blank row, not a zero
          if (isTarget && excludedIntercepts.includes(interceptId(sourceKey, r))) return; // #84 — reviewed-out intercepts never model
          if (isTarget && !interceptInActiveSet(interceptId(sourceKey, r))) return; // #52 (c) — target picks outside the active set
          splitIntervalForSampling(Number(r.from), Number(r.to), subLen).forEach((seg) => {
            intervals.push({ hole_id: r.hole_id, from: seg.from, to: seg.to, avgGrade: isTarget ? 1 : 0 });
          });
        });
        if (notRecordedM > 0) jobNotices((p) => [...p, notice("{m} m coded as not recorded (NR, not logged, unknown) were left out as unknown, not counted as outside \"{code}\".", { m: Math.round(notRecordedM).toLocaleString(), code: altValue })]); // #3267
        // TASKS.csv #2380 (review #2325, WA uranium) — logged rock with no alteration row: unknown (as before) or, when asked, unaltered (a 0).
        // Said either way, with the metres, so a halo that grew through such gaps (SIL: 715 Mm³ from 2 m silcrete rows) is explained.
        const gaps = !isCode && sourceKey === "alt" && !customSrc ? rockWithoutRows(layers.litho || [], altRows) : null;
        if (gaps && gaps.metres > 0) {
          if (bodyOpts.unloggedZero) gaps.rows.forEach((r) => splitIntervalForSampling(r.from, r.to, subLen).forEach((seg) => intervals.push({ hole_id: r.hole_id, from: seg.from, to: seg.to, avgGrade: 0 })));
          jobNotices((p) => [...p, bodyOpts.unloggedZero
            ? notice("{m} m of logged rock in {n} hole(s) with no alteration row counted as unaltered (0), so the halo closes there.", { m: Math.round(gaps.metres).toLocaleString(), n: gaps.holes })
            : notice("{m} m of logged rock in {n} hole(s) has no alteration row and counted as unknown, not unaltered, so nothing pulls the halo in there. If this log records alteration only where seen, tick \"Count logged rock with no alteration row as unaltered\".", { m: Math.round(gaps.metres).toLocaleString(), n: gaps.holes })]);
        }
        // TASKS.csv #2531 (review #2486) — a unit body: the drilled metres with no rock code are unknown (as before) or, when asked, outside the
        // unit (a 0), so selectively logged grade-control holes close the body; said either way, with the share of the drilling
        if (isCode && !customSrc) {
          // TASKS.csv #2920 (WA iron review) — the Model area's holes only: every hole outside it was counted as a hole with no log (6,165 of them)
          const holesHere = new Set((tracesRef.current || []).filter((t) => modelArea !== "checked" || visibleHoles?.[t.hole_id] !== false).map((t) => t.hole_id));
          const un = unloggedDrilling(collars.filter((c) => !holesHere.size || holesHere.has(c.hole_id)), altRows, () => true); // any lithology row covers its metres: a blank-code row is already an outside (0) sample above
          if (un.metres > 0.5) {
            // TASKS.csv #2634 — where the log is blank and the hole is assayed for the chosen element, the assay decides: at or above the typed
            // cut-off inside the unit, below it outside (lab grades, QC inserts out); the blank metres no assay covers keep the #2531 rule
            const aSym = bodyOpts.assaySymbol, aCut = Number(bodyOpts.assayCutoff);
            const aUnit = (assayElements.find((e) => e.symbol === aSym) || {}).unit || "ppm";
            const ai = aSym && aCut > 0 ? assayIndicatorInGaps(un.rows, resolvedSegments(excludeQAQC(assays), aSym, aUnit, Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit]))), aCut) : null;
            if (ai) {
              ai.inside.forEach((r) => splitIntervalForSampling(r.from, r.to, subLen).forEach((seg) => intervals.push({ hole_id: r.hole_id, from: seg.from, to: seg.to, avgGrade: 1 })));
              ai.outside.forEach((r) => splitIntervalForSampling(r.from, r.to, subLen).forEach((seg) => intervals.push({ hole_id: r.hole_id, from: seg.from, to: seg.to, avgGrade: 0 })));
              jobNotices((p) => [...p, notice("Where the log is blank, {sym} decided: {a} m at or above {cut} {unit} counted as inside {code}, {b} m below it as outside, in {n} hole(s).", { sym: aSym, a: Math.round(ai.insideM).toLocaleString(), cut: aCut, unit: gradeUnitLabel(aSym, aUnit), code: altValue, b: Math.round(ai.outsideM).toLocaleString(), n: ai.holes })]);
            }
            if (bodyOpts.unloggedOutside) (ai ? ai.rest : un.rows).forEach((r) => splitIntervalForSampling(r.from, r.to, subLen).forEach((seg) => intervals.push({ hole_id: r.hole_id, from: seg.from, to: seg.to, avgGrade: 0 })));
            jobNotices((p) => [...p, bodyOpts.unloggedOutside
              ? notice("{m} of {d} m drilled in {n} hole(s) have no rock code ({nl} hole(s) with no log at all): counted as outside {code}, so the body closes there.", { m: Math.round(ai ? Math.max(0, un.metres - ai.insideM - ai.outsideM) : un.metres).toLocaleString() /* #2634: less the assay-decided metres */, d: Math.round(un.drilled).toLocaleString(), n: un.holes, nl: un.noLog, code: altValue })
              : notice("{m} of {d} m drilled in {n} hole(s) have no rock code ({nl} hole(s) with no log at all): counted as unknown, not outside {code}, so nothing stops the body there. If these holes were logged only where the unit is (grade-control drilling), tick \"Treat unlogged metres as outside\".", { m: Math.round(ai ? Math.max(0, un.metres - ai.insideM - ai.outsideM) : un.metres).toLocaleString() /* #2634: less the assay-decided metres */, d: Math.round(un.drilled).toLocaleString(), n: un.holes, nl: un.noLog, code: altValue })]);
          }
        }
        const { points: worldPts, dropped } = samplePointsFromIntervals(intervals, collars, survey, desurveyHole, desurveyMethod); // #135
        if (!worldPts.length) throw new Error(isCode ? tr("No sample points could be placed in 3D — check that the logged holes have collars.") : tr("No alteration sample points could be placed in 3D — check that the logged holes have collars."));

        // World -> api (east, north, up, origin-relative) — the space every spatial control in this
        // module (domain test, anisotropy warp) already speaks.
        let pts = worldPts.map((p) => ({ ...p, x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }));
        if (domain) {
          const before = pts.length;
          pts = pts.filter((p) => pointInDomain(apiToScene([p.x, p.y, p.z]), domain, implicitMeshesRef.current));
          if (pts.length < before) jobNotices((q) => [...q, notice(isCode ? "Domain \"{name}\": excluded {v} of {before} sample point(s) outside the domain." : "Domain \"{name}\": excluded {v} of {before} alteration sample point(s) outside the domain.", { name: domain.name, v: before - pts.length, before })]);
        }
        const insideCount = pts.filter((p) => p.value >= 0.5).length;
        if (!insideCount) throw new Error(domain
          ? tr("No \"{altValue}\" intervals fall inside domain \"{name}\" — nothing to model.", { altValue, name: domain.name })
          : tr("No \"{altValue}\" sample points could be placed — nothing to model.", { altValue }));

        // TASKS.csv #86 — same normalized-space trick runSurfaceStack uses: warp every point into the
        // space where the declared anisotropy ellipsoid is a sphere, grid/isosurface there with an
        // isotropic search, then un-warp the resulting mesh vertices. An isotropic interpolator in
        // warped space IS an anisotropic one in real space.
        const basis = anisotropy.enabled ? anisotropy.basis : null;
        const scl = anisotropy.enabled ? anisotropy.scales : null;
        // TASKS.csv #2780 (DECISION 2026-11-12) — under a trend, the runs' automatic reach is the reach ACROSS the layer, times the trend's ratio
        // along it (at least the hole spacing); said, with the old reach, since a saved body differs from a rebuilt one
        if (anisotropy.enabled && isCode && autoB.fromRuns && !(searchSetting > 0)) {
          const tr2780 = trendBodyReach(autoB.radius, scl, autoB.spacing);
          if (tr2780) {
            radius = tr2780.alongM;
            const m1 = (v) => +v.toFixed(1);
            jobNotices((p) => [...p, notice(tr2780.bySpacing ? "\"{label}\": under the trend \"{trend}\" ({ratio}) the automatic search now reaches {along} m along the layer (the {s} m hole spacing, so a node between two holes reaches one) and {across} m across it (by the trend's ratio; the logged runs of {code} alone give {runs} m). Before, the runs' reach was the long axis: {oldAlong} m along and {oldAcross} m across. A body of {code} saved earlier was built with the old reach and differs from one built now." : "\"{label}\": under the trend \"{trend}\" ({ratio}) the automatic search now reaches {across} m across the layer (from the logged runs of {code}) and {along} m along it (that times the trend's ratio). Before, the runs' reach was the long axis: {oldAlong} m along and {oldAcross} m across. A body of {code} saved earlier was built with the old reach and differs from one built now.", { runs: m1(tr2780.runsAcrossM), label, trend: anisotropy.params?.trend || "", ratio: trendRatioText(anisotropy.params), code: altValue, across: m1(tr2780.acrossM), along: m1(tr2780.alongM), s: m1(autoB.spacing || 0), oldAlong: m1(tr2780.oldAlongM), oldAcross: m1(tr2780.oldAcrossM) })]);
          }
        }
        const center = anisotropy.enabled
          ? { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length, z: pts.reduce((s, p) => s + p.z, 0) / pts.length }
          : null;
        const gridPts = anisotropy.enabled ? pts.map((p) => anisoWarpPoint(p, center, basis, scl)) : pts;

        // Grid extent: the ALTERED points' own box (the zeros only need to be inside the search radius
        // of it, not inside it), padded by the search radius so the envelope has room to close outside
        // the outermost altered sample instead of being cut flat at it.
        const inside = gridPts.filter((p) => p.value >= 0.5);
        const xr = minMax(inside.map((p) => p.x)), yr = minMax(inside.map((p) => p.y)), zr = minMax(inside.map((p) => p.z));
        const pad = anisotropy.enabled ? radius * scl.major : radius; // #656 — the search reach, in the warped grid's units
        const bounds = { xmin: xr.min - pad, xmax: xr.max + pad, ymin: yr.min - pad, ymax: yr.max + pad, zmin: zr.min - pad, zmax: zr.max + pad };
        // Keep the grid under estimation.js's MAX_BLOCKS by coarsening rather than throwing: the auto
        // cell size is derived from hole spacing, which says nothing about how BIG the padded box is.
        let cell = cs;
        const cellsAt = (c) => Math.max(1, Math.round((bounds.xmax - bounds.xmin) / c)) * Math.max(1, Math.round((bounds.ymax - bounds.ymin) / c)) * Math.max(1, Math.round((bounds.zmax - bounds.zmin) / c));
        let coarsened = false;
        while (cellsAt(cell) > MAX_BLOCKS * 0.75) { cell *= 1.5; coarsened = true; }
        // TASKS.csv #2384 (Matt's decision 2026-11-11) — a thin, wide unit whose cubic cell would pass its thickest run gets a cell height of its
        // own (from the median logged run) and a plan cell from the hole spacing, counted on that grid; not under a geology trend (its warped frame)
        const cellsAt3 = (c, cz) => Math.max(1, Math.round((bounds.xmax - bounds.xmin) / c)) * Math.max(1, Math.round((bounds.ymax - bounds.ymin) / c)) * Math.max(1, Math.round((bounds.zmax - bounds.zmin) / cz));
        const seam0 = isCode && !anisotropy.enabled && !(cellSetting > 0) ? seamCells(cell, autoB, cellsAt3, MAX_BLOCKS * 0.75) : null;
        // TASKS.csv #3263 — flat cells only for runs that line up along a near-flat layer (lib/pileTops.js runsLieFlat); steep sheets and
        // phases met by inclined holes keep cubic cells (and #2047's warning when a cube passes the thickest run), said so
        const lieFlat = seam0 ? runsLieFlat(inside, autoB.medianRunM, codeInfo(modellingCodes, String(target).slice(6), mcodeDefaultRole).role) : null;
        const seam = seam0 && lieFlat.flat ? seam0 : null;
        if (seam0 && !seam) jobNotices((p) => [...p, notice("\"{label}\": {code} is logged in thin runs, but they do not line up along a flat layer between the holes (they lie {m} m off their best-fitting plane, which dips {dip}°), so the cells stay cubic ({cube} m): flat cells would spread each run sideways into a plate.", { label, code: String(target).slice(6), m: Math.round(lieFlat.misfit), dip: Number.isFinite(lieFlat.dip) ? Math.round(lieFlat.dip) : "—", cube: Math.round(cell * 10) / 10 })]);
        const cubicWouldBe = cell;
        let cellZ = cell;
        if (seam) { cell = seam.dxy; cellZ = seam.dz; coarsened = seam.coarsened; }
        const cellText = cellZ !== cell ? `${cell} × ${cell} × ${cellZ}` : cell; // what every message and the parameters say
        if (radius < 1.5 * cell) { radiusRaisedFrom = radius; radius = 1.5 * cell; } // #1683 — a search under a cell and a half finds nothing at most nodes
        // TASKS.csv #2047 — say it before the run, not after two minutes: the coarsened cell is thicker than any logged run of the code
        const past = isCode && !seam ? bodyCellPastRuns(cell, autoB, coarsened) : null;
        if (seam) { const km = (a) => +((a.max - a.min) / 1000).toFixed(1); jobNotices((p) => [...p, notice(seam.why === "median" ? "\"{label}\": {code} is logged in thin runs (median {med} m, {max} m at most) over {w} × {h} km, so one cubic cell would be {cube} m, thicker than the median run. The grid uses {dx} × {dx} × {dz} m cells instead: the height from the logged runs, the plan from the {s} m hole spacing. Between holes the search is still a sphere. To flatten it along the layer: Model settings › Set a trend… › New trend; in 'Plane from' pick 'Tops of a logged unit (best-fit plane)' › {code}; then under 'Used by' choose that trend for 'Geology models (implicit surfaces, stacks)' (the GemPy implicit and stack runs follow it too). A seam may fit better as paired hangingwall / footwall surfaces: Veins / dykes." : "\"{label}\": {code} is logged in thin runs (median {med} m, {max} m at most) over {w} × {h} km, so one cubic cell would be {cube} m, thicker than any run. The grid uses {dx} × {dx} × {dz} m cells instead: the height from the logged runs, the plan from the {s} m hole spacing. Between holes the search is still a sphere. To flatten it along the layer: Model settings › Set a trend… › New trend; in 'Plane from' pick 'Tops of a logged unit (best-fit plane)' › {code}; then under 'Used by' choose that trend for 'Geology models (implicit surfaces, stacks)' (the GemPy implicit and stack runs follow it too). A seam may fit better as paired hangingwall / footwall surfaces: Veins / dykes.", { label, code: altValue, /* #2749: the steps named */ med: +autoB.medianRunM.toFixed(1), max: +autoB.maxRunM.toFixed(1), w: km(xr), h: km(yr), cube: +cubicWouldBe.toFixed(1), dx: seam.dxy, dz: seam.dz, s: Math.round(autoB.spacing) })]); } // #2384 — said before the run
        if (past) {
          const km = (a) => +((a.max - a.min) / 1000).toFixed(1);
          const msg = tr("\"{label}\": the grid limit needs {cell} m cells, not {cs} m: thicker than any logged run of {code} ({max} m), so the body may be missing or misplaced. The runs span {w} × {h} km: model a smaller area first.", { label, cs: +cs.toFixed(1), cell: cellZ !== cell ? cellText : +cell.toFixed(1) /* #2384 */, code: altValue, max: +past.maxRunM.toFixed(1), w: km(xr), h: km(yr) });
          if (!(await askConfirm(`${msg}

${tr("OK runs it anyway; Cancel stops here.")}`))) { const stop = new Error(msg); stop.stopped = true; throw stop; }
        }
        if (isCode && autoB.fromRuns && !(searchSetting > 0) && !(cellSetting > 0)) jobNotices((p) => [...p, notice("\"{label}\": auto settings from the {n} logged run(s) of {code} (median {med} m, {max} m at most): {cs} m cells and a {r} m search{v}. The body follows the logged intervals; a larger search joins holes, but what it puts between them is an assumption.", { label, n: autoB.runs, code: altValue, med: +autoB.medianRunM.toFixed(1), max: +autoB.maxRunM.toFixed(1), cs: +cs.toFixed(1), r: Math.round(autoB.radius), v: coarsened ? tr(" (coarsened to {cell} m cells to stay under the grid limit, the search raised to {r2} m)", { cell: cellZ !== cell ? cellText : +cell.toFixed(1) /* #2384 */, r2: Math.round(radius) }) : "" })]);

        // TASKS.csv #520 — the grid runs in a worker: progress + Cancel on the status bar, the window keeps painting
        const ac = new AbortController();
        job.cancel = () => ac.abort(); // TASKS.csv #3953 — closing its project stops the worker
        const grid = await runEstimation("dense", gridPts, {
          bounds, cellSize: { dx: cell, dy: cell, dz: cellZ /* #2384 */ }, method: "idw2",
          searchRadius: anisotropy.enabled ? radius * scl.major : radius, minSamples: 1, maxSamples: 16, minHoles: 1, // #656 — major semi-axis = radius
        }, { signal: ac.signal, onProgress: (f) => ownTask(label).set(20 + 60 * f, () => ac.abort()) });
        if (!(await landed(job))) { ownTask(label).clear(); setAlterationBusy(false); return; } // TASKS.csv #3953 — its notices and body in its own project
        if (!grid.estimated) throw new Error(isCode ? tr("No grid cell had a sample within the search radius — increase the search radius.") : tr("No grid cell had an alteration sample within the search radius — increase the search radius."));
        // noData: "outside" — a no-data cell reads as "not altered", which is what lets the envelope
        // close against the edge of the informed region instead of leaving an open shell.
        // TASKS.csv #803 — closed at the terrain surface when "Cut at topography" is on
        const altUnwarp = anisotropy.enabled ? invScales(scl) : null;
        const iso = isCode && bodyOpts.iso > 0 && bodyOpts.iso < 1 ? bodyOpts.iso : 0.5; // #1339
        // TASKS.csv #2634 — this grid is origin-relative: the ground is looked up in its frame (it was looked up at origin-relative x, y, so a
        // body or halo was never cut); with no terrain, the collar surface (as the GemPy cut, #2470), unless the collars look drilled from underground
        const altG = clipToTopo ? modelGround(terrainForClipRef.current, collars, survey) : null, altGround = altG?.ground || null;
        // TASKS.csv #3580 — the collar surface raised over the logged samples (a drilled sample is never air), within a real cell of them
        const altCellReal = Math.max(cell, cellZ) / (anisotropy.enabled ? Math.min(scl.major, scl.semiMajor, scl.minor) : 1);
        const altLift = altGround?.kind === "collars" ? (await import("../../lib/groundNotBelowSamples.js")).groundNotBelowSamples(groundAtInFrame(altGround, o), pts, { reachM: altCellReal, marginM: altCellReal / 2, collars, originZ: o.z }) : null;
        const altCap = groundCappedGrid(grid, iso, altLift ? altLift.at : groundAtInFrame(altGround, o), anisotropy.enabled ? (q) => anisoWarpPoint(q, center, basis, altUnwarp) : null);
        if (altLift?.lifted) setNotices((p) => [...p, notice("The collar surface ran below {n} of the samples \"{label}\" was built from (rock the holes went through, in steep ground between collars): the cut was raised over them, so they stay in it. A terrain (Maps > Terrain) gives the real ground.", { n: altLift.lifted.toLocaleString(), label })]);
        // TASKS.csv #2711 (split from #2634) — the cut closes within a cell of the ground: 37-43 m cells on Harry kept up to a cell of air
        if (altCap.capped && cellZ >= 10) setNotices((p) => [...p, notice("\"{label}\" is cut at the ground on {z} m tall cells, so its top follows the ground only to within about a cell: up to {z} m of air kept, or of rock lost, where it meets the surface. A smaller cell height follows the ground closer.", { label, z: +(+cellZ).toFixed(1) })]);
        if (altCap.capped && altGround?.kind === "collars") setNotices((p) => [...p, notice("No terrain loaded: \"{label}\" is cut at the ground interpolated between {n} collars. Load one in Maps > Terrain.", { label, n: altG.collars })]); // #2634
        // TASKS.csv #5590 (Matt, 2026-12-24) — nothing of a halo or body farther than three quarters of the hole spacing from a sample inside the
        // unit, unless switched off. Not on cells wider than that: they cannot hold the limit, and it would leave nothing.
        const haloSupport = await import("../../lib/haloSupport.js"); // #1740; on demand
        const toRealAlt = anisotropy.enabled ? (q) => anisoWarpPoint(q, center, basis, altUnwarp) : null;
        const limitAsked = (bodyOpts.reachLimit ?? alterationReachLimit) !== false && auto.spacing > 0;
        const reachM = limitAsked && altCellReal < haloSupport.REACH_SPACINGS * auto.spacing ? haloSupport.REACH_SPACINGS * auto.spacing : null;
        if (limitAsked && !reachM) setNotices((p) => [...p, notice("\"{label}\": the {c} m cells are too coarse for the {d} m reach limit, so it was not applied.", { label, c: +altCellReal.toFixed(1), d: +(haloSupport.REACH_SPACINGS * auto.spacing).toFixed(1) })]);
        const reach = reachM ? haloSupport.clipToReach(altCap.values, grid.nx, grid.ny, grid.nz, grid.origin, grid.cellSize, iso, pts.filter((p) => p.value >= 0.5), reachM, { toReal: toRealAlt }) : null;
        const searched = reach?.cut > 0 ? altCap.values : null; // #5590: what the search drew, for the withholding below
        // TASKS.csv #5721 — how much of it the limit cut away between holes that all hit the unit: said where the result names the limit
        const runsOf = searched ? Map.groupBy(mergedRuns(intervals.filter((r) => r.avgGrade === 1)), (r) => r.hole_id) : null;
        const cutShare = searched ? (await import("../../lib/cutBetweenHoles.js")).cutBetweenHoles(searched, reach.values, {
          nx: grid.nx, ny: grid.ny, nz: grid.nz, origin: grid.origin, spacing: grid.cellSize, iso, reach: reachM, toReal: toRealAlt, level: altCellReal,
          holes: (tracesRef.current || []).filter((t) => loggedHoles.has(t.hole_id)).map((t) => ({ pts: t.pts.map((p, i) => ({ md: p.md, x: t.wx[i] - o.x, y: t.wy[i] - o.y, z: t.wz[i] - o.z })), runs: runsOf.get(t.hole_id) || [] })),
        }) : null;
        if (reach) altCap.values = reach.values; // what the mesh and every check below read
        const mc = marchingCubes(altCap.values, grid.nx, grid.ny, grid.nz, iso, {
          origin: grid.origin, spacing: grid.cellSize, noData: "outside",
        });
        if (!mc.faces.length) throw new Error(isCode ? tr("The interpolated \"{altValue}\" indicator never reaches {iso} — no body to extract (try a lower Inside at or a smaller cell size).", { altValue, iso }) + (autoB.maxRunM && cell > autoB.maxRunM ? " " + tr("The {cell} m cells are larger than the thickest logged run of {code} ({max} m), and a body cannot be thinner than a cell: use a smaller cell over fewer holes (a domain or an intercept set).", { cell: cellZ !== cell ? cellText : +cell.toFixed(1) /* #2384 */, code: altValue, max: +autoB.maxRunM.toFixed(1) }) : "") : tr("The interpolated \"{altValue}\" indicator never crosses 0.5 — no envelope to extract (try a larger search radius or a smaller cell size).", { altValue }) + ((() => { const m = targetRows.reduce((t, r) => t + (Number(r.to) - Number(r.from)), 0); return m < cell ? " " + tr("\"{altValue}\" is logged over only {m} m ({n} interval(s)), less than one {cell} m cell, so no cell can be half altered. A smaller cell, or a code logged over more length, makes a halo.", { altValue, m: +m.toFixed(1), n: targetRows.length, cell: cellZ !== cell ? cellText : +cell.toFixed(1) /* #2384 */ }) : ""; })())); // #1421 — POT: one 0.5 m interval in 21 m cells
        // TASKS.csv #1683 — does the body contain the sample points of the code it was built from? (the nearest grid node of each
        // inside point against the indicator field the body is the iso-surface of). Fewer than half inside: it is not the unit,
        // and its volume is withheld.
        const contain = samplesInsideShell(gridPts, grid, altCap.values, iso); // #1740 — halos too (unit bodies since #1683)
        const withheld = !!(isCode && contain && contain.above > 0 && contain.inside < contain.above / 2);
        const haloMisses = !isCode && contain && contain.above > 0 && contain.inside < contain.above / 2;
        // #1339 — said on every run: separate bodies from one unit are a finding, and a dropped body is data left out
        const { meshBodies, keepLargestBody } = await import("../../lib/meshBodies.js"); // on demand: the startup budget
        const bodies = isCode ? meshBodies(mc.faces) : { count: 1 };
        if (bodyOpts.largest && bodies.count > 1) { const k = keepLargestBody(mc.vertices, mc.faces); mc.vertices = k.vertices; mc.faces = k.faces; }

        // api (un-warp if needed) -> scene, the same apiToScene every other surface in this module uses.
        const unwarp = anisotropy.enabled ? invScales(scl) : null;
        const pos = new Float32Array(mc.vertices.length * 3);
        mc.vertices.forEach(([ax, ay, az], i) => {
          const a = anisotropy.enabled ? anisoWarpPoint({ x: ax, y: ay, z: az }, center, basis, unwarp) : { x: ax, y: ay, z: az };
          const s = apiToScene([a.x, a.y, a.z]);
          pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z;
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setIndex(mc.faces.flat());
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: isCode ? (codeInfo(modellingCodes, altValue).color || colorForLithology(altValue)) : colorForAlteration(altValue), side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
        const vol = computeMeshVolume(geo);
        // TASKS.csv #1740 — the share of the envelope farther than 50 m (or a cell) from every sample point: search, not logs
        const { farFromSamples } = haloSupport;
        const farLogs = farFromSamples(altCap.values, grid.nx, grid.ny, grid.nz, grid.origin, grid.cellSize, iso, pts, Math.max(50, cell), { toReal: toRealAlt });
        // TASKS.csv #2757 (from #2384) — the share more than ONE HOLE SPACING from every logged interval: beyond the drilling. #1740's
        // distance is the larger of 50 m and the cell, and a coarse plan cell (180.7 m on WA uranium's LIG, holes 76 m apart) hid that
        // 7.6 of the body's 14.1 Mm³ lay beyond the drilling
        const beyondSp = auto.spacing > 0 ? farFromSamples(altCap.values, grid.nx, grid.ny, grid.nz, grid.origin, grid.cellSize, iso, pts, auto.spacing, { toReal: toRealAlt }) : null;
        // TASKS.csv #4205 (Kendal review) — a halo half or more of which is far from every logged interval (the #1740 count) is the search's shape, not the logs':
        // drawn faint and with no volume, as a unit body that misses its own samples is (#1683). 5 holes at 3 sites: 99 % far, 1.4 billion m³ printed.
        // #5590 — judged on what the search drew, before the limit: the limit trims the far part, and a halo that was the search's shape would
        // otherwise print a volume (the root sample's thin surface layer: 15,000 m³ for about 140,000 logged)
        const drawn = searched ? farFromSamples(searched, grid.nx, grid.ny, grid.nz, grid.origin, grid.cellSize, iso, pts, farLogs.dist, { toReal: toRealAlt }) : farLogs;
        const farWithheld = !isCode && !withheld && !!drawn.inside && drawn.share >= 0.5;
        // TASKS.csv #5720 — one logged hole: no hole spacing, so no reach limit was applied and nothing bounds the body but the search
        const oneHole = !withheld && !(auto.spacing > 0), noVolume = withheld || oneHole || farWithheld;
        if (farWithheld) { mesh.material.opacity = 0.25; mesh.material.depthWrite = false; }
        // Same honesty rule as the grade shell (#257): if part of the boundary is the search-radius
        // wall rather than a real 0/1 alteration boundary, the enclosed volume is a parameter choice.
        const closure = mc.closingVertices > 0 || reach?.cut > 0 ? "artificial" : "natural"; // #5590: the limit closes it too
        // TASKS.csv #276 — provenance for this surface, so the panel and every export can stamp it.
        const params = {
          tool: isCode ? "unit body (indicator envelope)" : "alteration halo (indicator envelope)", target: altValue, isoLevel: iso,
          sourceLayer: customSrc ? customSrc.name : isCode ? "Modelling codes" : SOURCE_NAME[sourceKey] || sourceKey, // #2782
          ...(pointSrc ? { pointReadings: { field: altValue, alteredAtLeast: pointMin } } : {}), // #4210
          ...(minField ? { intensityFloor: { field: minField.field, atLeast: minField.vocab ? (minField.label || minField.min) : minField.min, ...(minField.vocab ? { rank: minField.min, scale: INTENSITY_SCALE } : {}) } } : {}), // #2230 ...(bodies.count > 1 ? { bodies: bodies.count, keptLargestOnly: !!bodyOpts.largest } : {}), // #1339
          method: "idw2", searchRadiusM: radius, searchRadiusAuto: !(searchSetting > 0),
          ...(anisotropy.enabled ? { searchEllipsoidM: [1, scl.major / scl.semiMajor, scl.major / scl.minor].map((f) => Math.round(radius * f * 10) / 10) } : {}), // #656
          cellSizeM: cellText, ...(seam ? { cellHeightM: cellZ, cellHeightFrom: "the median logged run" } : {}), cellSizeAuto: !(cellSetting > 0), cellSizeCoarsened: coarsened,
          paddingM: pad, closure, holeSpacingM: auto.spacing, cutAtTopography: altCap.capped ? `${altGround?.name || "terrain"}: ${altCap.capped} grid node(s) capped` : false,
          anisotropy: anisotropy.enabled ? anisotropy.params : null,
          domain: domain ? domain.name : null,
          interceptSet: activeInterceptSetRef.current ? { name: activeInterceptSetRef.current.name, intercepts: (activeInterceptSetRef.current.ids || []).length } : null, // TASKS.csv #52 (c)
          samplePoints: pts.length, alteredSamplePoints: insideCount, cellsEstimated: grid.estimated,
          ...(reach ? { reachLimitM: Math.round(reachM * 10) / 10, reachCut: reach.cut > 0 } : {}), // #5590
          ...(cutShare && !noVolume ? { reachCutBetween: +cutShare.toFixed(3) } : {}), // #5721
          ...(farWithheld && farLogs.share < 0.5 ? { shareFarBeforeLimit: +drawn.share.toFixed(3) } : {}), // #5695 — the share that withheld it, where the row below shows less
          ...(reach && reachM <= farLogs.dist ? {} : { farFromLogs: { share: +farLogs.share.toFixed(3), beyondM: farLogs.dist } }), // #1740; #5590: not when the limit makes it 0 by itself
          ...(beyondSp && !reach /* #5590: the reach limit leaves nothing that far, so no 0 % is recorded */ ? { beyondDrilling: { share: +beyondSp.share.toFixed(3), holeSpacingM: Math.round(auto.spacing) } } : {}), // #2757
          ...(contain ? { samplesInside: { inside: contain.inside, of: contain.above }, volumeWithheld: withheld } : {}), // #1683
          ...(oneHole ? { volumeWithheld: true, volumeWithheldWhy: "one" } : farWithheld ? { volumeWithheld: true, volumeWithheldWhy: "far" } : vol.watertight && !withheld ? { volumeM3: roundVolume(vol.volumeM3) } : {}), // #4205 — the Result step and the guided card read it
          ...(isCode && autoB.fromRuns ? { loggedRuns: { n: autoB.runs, medianM: +autoB.medianRunM.toFixed(2), maxM: +autoB.maxRunM.toFixed(2) } } : {}),
          ...(radiusRaisedFrom != null ? { searchRaisedFromM: Math.round(radiusRaisedFrom * 10) / 10 } : {}),
          generatedAt: new Date().toISOString(),
        };
        if (!(await landed(job))) { ownTask(label).clear(); setAlterationBusy(false); return; } // TASKS.csv #3953 — again, right before the delivery (the imports above take a moment)
        mesh.userData = { tip: `${label}\n${mc.vertices.length} vertices, ${mc.faces.length} faces\nindicator envelope, ${cellZ !== cell ? cellText : cell.toFixed(1)} m cells, ${Math.round(radius)} m search${oneHole || withheld ? "\n(no volume)" /* #5720 */ : farWithheld ? `\n${tr("No volume (far from the logs)")}` /* #4205 */ : vol.watertight ? `\n${fig(roundVolume(vol.volumeM3).toLocaleString())} m³ enclosed (about)` : "\n(open envelope)"}` };
        implicitGroupRef.current?.add(mesh);
        const id = `impl_${Date.now()}_alt_${altValue}`;
        implicitMeshesRef.current[id] = mesh;
        setImplicitSurfaces((p) => [...p, { id, name: label, visible: true, vertexCount: mc.vertices.length, faceCount: mc.faces.length, type: isCode ? "unit_body" : "alteration_envelope", /* #1340 */ relationships: [], closure, params }]);
        setNotices((p) => [...p, notice(isCode ? "Added \"{label}\": {insideCount} of {pts} sample point(s) inside the code{v} → {nx}×{ny}×{nz} grid ({cell} m cells{v2}, {v3} m search{v4}) → {vertices} vertices / {faces} faces{v5}. Closed indicator envelope, not a draped contact." : "Added \"{label}\": {insideCount} altered of {pts} indicator sample point(s){v} → {nx}×{ny}×{nz} grid ({cell} m cells{v2}, {v3} m search{v4}) → {vertices} vertices / {faces} faces{v5}. Closed indicator envelope, not a draped contact.", { label, insideCount, pts: pts.length, v: dropped ? tr(", {dropped} unplaceable", { dropped }) : "", nx: grid.nx, ny: grid.ny, nz: grid.nz, cell: cellZ !== cell ? cellText : cell.toFixed(1) /* #2384 */, v2: coarsened ? tr(", coarsened to stay under the grid limit") : "", v3: Math.round(radius), v4: anisotropy.enabled ? tr(", anisotropy applied") : "", vertices: mc.vertices.length.toLocaleString(), faces: mc.faces.length.toLocaleString(), v5: oneHole || withheld ? "" /* #5720: said below */ : farWithheld ? tr(", no volume (far from the logs)") /* #4205 */ : vol.watertight ? tr(", closed (about {volumeM3} m³)", { volumeM3: fig(roundVolume(vol.volumeM3).toLocaleString()) }) : tr(", open") })]); // about: #2530, two significant figures
        // TASKS.csv #2530, #5724 — a check on the order of the volume, by hand: the unit's logged metres times the area each hole stands for; none where the drilling gives no honest one
        if (vol.watertight && loggedBody && !noVolume /* #5720: it prints the envelope's */) {
          const { handVolume } = await import("../../lib/handVolume.js"), by = Map.groupBy(survey || [], (q) => q.hole_id);
          const hc = handVolume(codeRuns, (collars || []).filter((c) => loggedHoles.has(c.hole_id) && [c.x, c.y, c.z].every(Number.isFinite)).map((c) => ({ hole_id: c.hole_id, pts: desurveyHole(c, by.get(c.hole_id) || [], desurveyMethod) })));
          if (hc) setNotices((p) => [...p, notice("A hand check on \"{label}\": {m} vertical m of it logged in {n} hole(s), times the {a} m² each hole stands for (twice the middle triangle between the holes), is about {v} m³. The envelope's {e} m³ follows its {cell} m cells and {r} m search.", { label, m: Math.round(hc.metres).toLocaleString(), n: hc.holes, a: Math.round(hc.areaM2).toLocaleString(), v: fig(roundVolume(hc.m3).toLocaleString()), e: fig(roundVolume(vol.volumeM3).toLocaleString()), cell: cellZ !== cell ? cellText : cell.toFixed(1) /* #2384 */, r: Math.round(radius) })]);
        }
        if (!(auto.spacing > 0)) setNotices((p) => [...p, notice("One hole gives no spacing: no reach limit, no volume.")]); // #5720; #5721: also where its volume is withheld for missing its samples
        const sayBeyond = !!(beyondSp && beyondSp.inside && beyondSp.share >= 0.05); // #2757
        if (sayBeyond) setNotices((p) => [...p, (beyondSp.share >= 0.5 ? errorNotice : notice)(tr("\"{label}\": {p}% of its volume is over one hole spacing ({s} m) from any logged interval: the {r} m search, not logged rock.", { label, p: Math.round(beyondSp.share * 100), s: Math.round(auto.spacing), r: Math.round(radius) }) + ` ${spacingStep(auto.spacing, cell)}`.trimEnd())]);
        // #1740's line too when its distance is shorter than the spacing (it then also counts the gaps between holes)
        if (farLogs.inside && (!sayBeyond || farLogs.dist < 0.9 * auto.spacing)) { // #1740 — half or more of it far from the logs: a warning, not a grey note
          const farText = tr("\"{label}\": {p}% of its volume is over {d} m from any logged interval: the {r} m search, not logged rock.", { label, p: Math.round(farLogs.share * 100), d: Math.round(farLogs.dist), r: Math.round(radius) }) + ` ${spacingStep(farLogs.dist, cell)}`.trimEnd();
          if (farLogs.share >= 0.005) setNotices((p) => [...p, farLogs.share >= 0.5 ? errorNotice(farText) : notice(farText)]); // #5590: the limit can leave none, and "0%" said nothing
        }
        if (farWithheld && !oneHole && farLogs.share < 0.5) setNotices((p) => [...p, errorNotice(tr("\"{label}\": no volume. Most of what the search drew is over {d} m from any logged interval.", { label, d: Math.round(drawn.dist) }))]); // #5590
        if (haloMisses) setNotices((p) => [...p, describeError({ what: tr("\"{label}\" holds only {n} of the {m} {code} sample points it was built from: the indicator reached {iso} away from the logs, so the envelope is mostly not where {code} was logged.", { label, n: contain.inside, m: contain.above, code: altValue, iso }), next: tr("A smaller cell or a shorter search may bring more of them inside.") })]); // #1740
        else if (contain) setNotices((p) => [...p, withheld
          ? errorNotice(tr("\"{label}\" holds only {n} of the {m} {code} sample points it was built from, so it is NOT that unit; its volume and tonnage are withheld. The indicator reached {iso} away from the logs ({cell} m cells, {r} m search): try a smaller cell and a shorter search.", { label, n: contain.inside, m: contain.above, code: altValue, iso, cell: cellZ !== cell ? cellText : +cell.toFixed(1) /* #2384 */, r: Math.round(radius) }))
          : notice("\"{label}\" contains {n} of the {m} sample points of {code} it was built from{v}.", { label, n: contain.inside, m: contain.above, code: altValue, v: contain.inside < contain.above ? tr(" ({k} outside: logged intervals the body does not reach)", { k: contain.above - contain.inside }) : "" })]); // #1683
        if (bodies.count > 1) setNotices((p) => [...p, bodyOpts.largest
          ? notice("\"{label}\": threshold {iso}. Kept the largest of {n} separate bodies, {p} % of the triangles; the other {m} were left out.", { label, iso, n: bodies.count, p: Math.round(bodies.largestShare * 100), m: bodies.count - 1 })
          : notice(anisotropy.enabled /* TASKS.csv #2538 (review #2486): with a trend on, 'a geology trend can join them' was wrong (23 bodies with it, 16 without) */
            ? "\"{label}\": threshold {iso} gives {n} separate bodies under the structural trend; the largest has {p} % of the triangles. The trend's ratios shorten the search across its plane, which can split a body: compare a run without the trend. A lower \"Inside at\" can join them, but can also add small separate bodies around isolated holes (Modelling codes)."
            : "\"{label}\": threshold {iso} gives {n} separate bodies; the largest has {p} % of the triangles. A lower \"Inside at\" or a geology trend can join them, but a lower threshold can also add small separate bodies around isolated holes (Modelling codes).", { label, iso, n: bodies.count, p: Math.round(bodies.largestShare * 100) })]);
        if (reach?.cut > 0) setNotices((p) => [...p, notice("\"{label}\" stops at the {d} m reach limit.", { label, d: +reachM.toFixed(1) /* #5726 */ }), ...(limitCutText(params) ? [notice(limitCutText(params))] : [])]); // #5590; #5721
        // #5590 — a thin lens or sheet: the limit leaves it small; Veins / dykes takes the same rock code (the flat-cell notice #2384 says so already)
        if ((isCode || sourceKey === "litho") && codeRuns.length && !seam) {
          const mids = samplePointsFromIntervals(codeRuns.map((r) => ({ hole_id: r.hole_id, from: (r.from + r.to) / 2, to: (r.from + r.to) / 2 + 0.01, avgGrade: 1 })), collars, survey, desurveyHole, desurveyMethod).points;
          if (haloSupport.thinSheet(codeRuns, auto.spacing, planeMisfitM(mids), loggedHoles.size)) setNotices((p) => [...p, notice("\"{label}\" is thin against the hole spacing: Veins / dykes may fit it better.", { label })]);
        }
        // TASKS.csv #5681 — a thin layer at the hole tops (weathering): the halo is mostly outvoted, and the tool for it is a surface at its base
        if (!seam && !pointSrc && haloSupport.topLayer(mergedRuns(targetRows), altRows, auto.spacing)) setNotices((p) => [...p, notice("\"{label}\" is a thin layer at the tops of the holes: model its base as an Explicit surface.", { label })]);
        if (closure === "artificial" && !(reach?.cut > 0)) setNotices((p) => [...p, notice(isCode ? "\"{label}\" closes partly against the search-radius boundary rather than a logged interval of another code, so its extent there reflects the {v} m search radius, not the data." : "\"{label}\" closes partly against the search-radius boundary rather than a logged alteration boundary, so its extent there reflects the {v} m search radius, not the data.", { label, v: Math.round(radius) })]);
        fitBox(new THREE.Box3().setFromObject(mesh));
      } catch (e) {
        if (!isProjectGone(e)) setNotices((p) => [...p, e?.cancelled ? notice(isCode ? "Unit body cancelled." : "Alteration halo cancelled.") : e?.stopped ? infoNotice(tr("Unit body not built: {v}", { v: e.message })) /* #2047 */ : describeError(isCode ? runFailure(tr("Unit body failed."), e) : runFailure(tr("Alteration halo failed."), e))]); // #5287
      }
      ownTask(label).clear(); // #2379 — only this tool's entry
      setAlterationBusy(false);
      job.end(); // TASKS.csv #3953 — done (or failed): a later close has nothing to cancel
    }, 40);
  };

  // TASKS.csv #144 — vein/dyke hangingwall–footwall modelling.
  //
  // Why this is its own tool and not a call into the stack/structural machinery: a vein intercept gives
  // TWO contacts of ONE structure (the from-depth and the to-depth of the logged interval) plus a true
  // thickness between them. The stack tool refuses cross-cutting bodies by design, and the structural
  // tool fits a single self-referential surface, so neither can express "these two surfaces belong
  // together and must stay a consistent thickness apart". The construction — one midplane plus a
  // thickness field, offset by ±t/2 to get the pair — lives in src/lib/vein.js, which documents in full
  // why it was chosen over fitting the two contacts independently (short version: with a positive
  // thickness field the two surfaces CANNOT cross, so negative thickness is impossible by construction
  // rather than something to detect afterwards).
  //
  // Like the alteration halo (#272) this runs entirely in-app — no GemPy/sidecar. GemPy's stratigraphic
  // machinery models a scalar field with an assumed polarity and would have to be run twice, once per
  // contact, with nothing tying the two runs together — exactly the failure mode this row exists to
  // avoid.
  const runVeinModel = (veinPick, opts) => { // opts, from the guided card (#5589): { attitude: { dip, dipDir }, onNeedAttitude(why) }
    if (!veinPick) return;
    // TASKS.csv #2226 — 'litho:<code>': a vein logged as a lithology code
    // TASKS.csv #2533 — 'mcode:<name>': a single sheet split out in Modelling codes (cross-cutting), its rows by their effective code
    const isMcodeVein = String(veinPick).startsWith("mcode:");
    const veinLayer = String(veinPick).startsWith("litho:") || isMcodeVein ? "litho" : "vein", veinValue = veinLayer === "litho" ? String(veinPick).slice(6) : veinPick;
    const traces = tracesRef.current;
    if (!traces.length) { setNotices((p) => [...p, noCollarsNotice(tr("the vein model"), layers, assays)]); return; }
    const o = originRef.current;
    const domain = domains.find((d) => d.id === modelDomainId);
    const label = tr("Vein: {v}", { v: veinValue }); // #1974
    setVeinBusy(true);
    ownTask(label).set(20); // #2379
    const job = beginJob(label); // TASKS.csv #3953
    const jobNotices = noticesOf(job); // TASKS.csv #3963 — its notices before it lands go to its own project
    setTimeout(async () => {
      let logged = null, loggedUsable = false; // #1415 — read by the catch below; loggedUsable: #5002
      try {
        const { buildVeinModel } = await import("../../lib/vein.js"); // #144; loaded on first use (#476)
        const traceOf = new Map(traces.map((t) => [t.hole_id, t]));
        const ofVein = (r) => (isMcodeVein ? effectiveCode(r, modellingCodes, mcodeGroupOf) === veinValue : r.value === veinValue);
        const rows = (layers[veinLayer] || []).filter((r) => ofVein(r) && r.hole_id != null
          && r.from != null && r.to != null && !isNaN(r.from) && !isNaN(r.to) && Number(r.to) > Number(r.from)
          && !excludedIntercepts.includes(interceptId(veinLayer, r)) // #84 — reviewed-out intercepts never model
          && interceptInActiveSet(interceptId(veinLayer, r))); // #52 (c) — restricted to the active intercept set, if any
        if (!rows.length) throw new Error(tr("No \"{veinValue}\" intervals found — nothing to model.", { veinValue }));
        // TASKS.csv #354, #5649 — back-to-back or overlapping rows of this vein in one hole are one intercept (HW of the
        // first, FW at the deepest end), not several thin ones that the midplane/thickness fit would read as separate veins.
        const mergedRows = mergeTouchingIntervals(rows);
        if (mergedRows.length < rows.length) jobNotices((q) => [...q, notice("Vein \"{veinValue}\": {v} touching or overlapping row(s) merged into single intercepts.", { veinValue, v: rows.length - mergedRows.length })]);

        // Both contacts of every intercept, in world ENU (east, north, elevation) — the frame vein.js,
        // trueWidth.js and stereonet.js all speak, so no conversion happens inside the maths.
        const intercepts = [];
        let unplaceable = 0;
        mergedRows.forEach((r) => {
          const t = traceOf.get(r.hole_id);
          if (!t) { unplaceable++; return; }
          const a = findOnTraceWorld(t, Number(r.from));
          const b = findOnTraceWorld(t, Number(r.to));
          if (!a || !b) { unplaceable++; return; }
          intercepts.push({ holeId: r.hole_id, from: Number(r.from), to: Number(r.to),
            hw: { x: a[0], y: a[1], z: a[2] }, fw: { x: b[0], y: b[1], z: b[2] } });
        });
        if (!intercepts.length) throw new Error(tr("No vein intercepts could be located in 3D — check that the logged holes have collars and survey."));

        let used = intercepts;
        if (domain) {
          const inDomain = (p) => pointInDomain(apiToScene([p.x - o.x, p.y - o.y, p.z - o.z]), domain, implicitMeshesRef.current);
          used = intercepts.filter((i) => inDomain(i.hw) || inDomain(i.fw));
          if (used.length < intercepts.length) jobNotices((q) => [...q, notice("Domain \"{name}\": excluded {v} of {intercepts} vein intercept(s) outside the domain.", { name: domain.name, v: intercepts.length - used.length, intercepts: intercepts.length })]);
          if (!used.length) throw new Error(tr("No \"{veinValue}\" intercepts fall inside domain \"{name}\" — nothing to model.", { veinValue, name: domain.name }));
        }

        const dip = opts?.attitude ? opts.attitude.dip : veinDip === "" ? null : Number(veinDip);
        const dipDir = opts?.attitude ? opts.attitude.dipDir : veinDipDir === "" ? null : Number(veinDipDir);
        const typed = Number.isFinite(dip) && Number.isFinite(dipDir);
        // TASKS.csv #1415 — the oriented-core vein measurements at the intercepts: the attitude when the midpoints cannot fix
        // one, a check beside the fitted plane when they can
        const { loggedVeinAttitude, loggedMeanUsable } = await import("../../lib/veinOrientations.js");
        logged = typed ? null : loggedVeinAttitude(used, layers.structure, { veinValue });
        loggedUsable = loggedMeanUsable(logged); // #5002 — not a mean with no preferred orientation
        const fromLogs = loggedUsable ? `mean of ${logged.n} oriented-core vein measurement(s) at the intercepts` : null;
        const { coreAttitudeWins, coreOverrideSource } = await import("../../lib/veinOrientations.js"); // coreOverrideSource: #5008
        // one list's own model: the whole vein's, and each side's when built faults cut it (#5586; grid: the whole vein's Search and cells, lead:
        // the attitude a side takes when its own holes cannot fix one)
        const fitOf = (list, grid, lead) => {
          const size = grid || { cellSize: veinCellSize > 0 ? veinCellSize : 0, searchRadius: veinSearchRadius > 0 ? veinSearchRadius : 0 };
          let model;
          try {
            model = buildVeinModel(list, { ...size, ...(typed ? { dip, dipDir } : {}), ...(fromLogs ? { fallbackAttitude: { dip: logged.meanDip, dipDir: logged.meanDipDir, source: fromLogs } } : {}) });
          } catch (e) {
            if (!e.attitude || !lead) throw e;
            model = buildVeinModel(list, { ...size, dip: lead.dip, dipDir: lead.dipDir, attitudeSource: lead.attitudeSource });
          }
          // TASKS.csv #1575 (review #1497, Lawyers) — a well-defined core attitude more than 30° from the midpoint plane wins: the
          // walls are rebuilt on it and the notice says so (Vn1a: 81° / 228° from 109 measurements against a 1.7° / 255.5° midplane)
          const fitted0 = model.plane ? { dip: model.plane.dip, dipDir: model.plane.dipDir } : null;
          const coreWins = !typed && model.plane?.attitudeSource === "fitted to intercept midpoints" ? coreAttitudeWins(fitted0, logged) : null;
          if (coreWins) model = buildVeinModel(list, { ...size, dip: coreWins.dip, dipDir: coreWins.dipDir, attitudeSource: coreOverrideSource(coreWins, fitted0) });
          return { model, coreWins, fitted0 };
        };
        const whole = fitOf(used), model = whole.model;

        const toScene = (p) => apiToScene([p.x - o.x, p.y - o.y, p.z - o.z]);
        const makeMesh = (part, color, opacity) => {
          const pos = new Float32Array(part.positions.length * 3);
          part.positions.forEach((p, i) => { const s = toScene(p); pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z; });
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          geo.setIndex(part.faces.flat());
          geo.computeVertexNormals();
          return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity }));
        };

        // TASKS.csv #4014 (Matt: "same thing for dykes and veins unless they are folded") — flat walls unless the intercept midpoints read as
        // folded (lib/sheetedPlanes.js foldTest); parallel sheets of the set (a hole cuts each once) are each their own flat vein, on the
        // attitude the whole set was fitted with. A folded vein keeps the curved midplane, as before.
        const { sheetedPlanes, foldTest, normalOf } = await import("../../lib/sheetedPlanes.js");
        const midOf = (i) => ({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 });
        const usualM = model.grid.usualSearch; // TASKS.csv #5616 — of the whole vein: its flat sheets are rebuilt with this Search given, and say no usual one
        const sheetsOf = ({ model, coreWins, fitted0 }, list) => {
          const setN = normalOf(model.plane.dip, model.plane.dipDir);
          if (foldTest(list.map(midOf), setN).folded) return [{ model, used: list, coreWins, fitted0, folded: true }];
          const flat = (u, plane) => { const m = buildVeinModel(u, { cellSize: model.grid.cellSize, searchRadius: model.grid.searchRadius, dip: model.plane.dip, dipDir: model.plane.dipDir, attitudeSource: model.plane.attitudeSource, planar: true }); Object.assign(m.plane, plane); return m; };
          const gapM = Math.max(15, 4 * (model.thickness.trueMean || 0)); // sheets closer than this along the pole are one
          const sh = sheetedPlanes(list.map(midOf), { normal: setN, gapM, minPoints: 1 });
          const sheets = sh.ok ? sh.sets[0].sheets : [];
          if (sheets.length > 1) return sheets.map((s) => { const u = s.ids.map((i) => list[i]); return { model: flat(u, { rmsOffPlane: s.rms, planarity: null }), used: u, coreWins, fitted0 }; });
          return [{ model: flat(list, { rmsOffPlane: model.plane.rmsOffPlane, planarity: model.plane.planarity }), used: list, coreWins, fitted0 }];
        };
        // TASKS.csv #5587 — do the code's intercepts lie on two crossing planes? Asked of the whole set (of each side's, when a fault cuts it), said on each
        // sheet that is made; nothing is split
        const { twoVeins } = await import("../../lib/twoVeins.js");
        const twoOf = (list, m) => twoVeins(list.map((i) => ({ ...midOf(i), holeId: i.holeId })), { meanThickness: m.thickness.trueMean, normal: normalOf(m.plane.dip, m.plane.dipDir) });
        // TASKS.csv #5586 — built faults that cut this vein: each side is a vein of its own, ended on the fault (lib/veinFaults.js)
        const surfaces = implicitSurfacesRef?.current || [];
        const faults = surfaces.filter((s) => s.type === "fault" && !surfaces.some((x) => x.supersedes === s.id) && implicitMeshesRef.current[s.id]?.geometry);
        let cut = null, veinFaults = null;
        if (faults.length) {
          veinFaults = await import("../../lib/veinFaults.js");
          const inWorld = (geo) => {
            const pos = geo.attributes.position, positions = [];
            for (let i = 0; i < pos.count; i++) { const a = sceneToApi({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) }); positions.push(a.x + o.x, a.y + o.y, a.z + o.z); }
            return { positions, indices: geo.index ? geo.index.array : Array.from({ length: pos.count }, (_, i) => i) };
          };
          cut = veinFaults.faultBlocks(used, faults.map((s) => ({ ...inWorld(implicitMeshesRef.current[s.id].geometry), name: String(s.name).replace(/^Fault:\s*/i, "") })), model.plane.normal);
        }
        let pieces;
        if (cut) {
          let lead = null;
          pieces = cut.flatMap((b) => {
            const list = b.ids.map((i) => used[i]), own = fitOf(list, { cellSize: model.grid.cellSize, searchRadius: model.grid.searchRadius }, lead || model.plane);
            lead = lead || own.model.plane;
            const two = twoOf(list, own.model);
            return sheetsOf(own, list).map((p) => ({ ...p, two, model: veinFaults.cutVein(p.model, b.keep, b.by) }));
          });
        } else {
          const two = twoOf(used, model);
          pieces = sheetsOf(whole, used).map((p) => ({ ...p, two }));
        }
        const runs = pieces.map((p, k) => ({ ...p, label: pieces.length > 1 ? `${label} · ${tr("sheet {n}", { n: k + 1 })}` : label }));
        for (const r of runs) if (r.folded) jobNotices((q) => [...q, notice("\"{label}\" reads as folded: its walls follow the fold.", { label: r.label })]);
        if (runs.length > 1 && !runs.some((r) => r.folded)) jobNotices((q) => [...q, notice("\"{label}\": {n} flat sheets.", { label, n: runs.length })]);
        const landOne = async ({ model, label, used, coreWins, fitted0, two }) => { // one sheet: its own model, label and intercepts (the names shadow the whole run's)
        const th = model.thickness, ck = model.checks, pl = model.plane;
        const { coreAngleThickness } = await import("../../lib/veinCoreAngle.js"); // #1739
        const tca = coreAngleThickness(used, veinValue, [{ name: tr("Vein / dyke"), rows: layers.vein }, ...(customLayers || []).map((c) => ({ name: c.name, rows: c.rows }))]);
        // TASKS.csv #5585 — the solid's volume between the holes and past them, and the holes that go through it and logged no vein there
        const { veinVolumeParts, holeGroups, barrenHoles, veinPlaneHoles, patchyHoles, veinAboveGround } = await import("../../lib/veinExtent.js"), { isNotLogged } = await import("../../lib/notLogged.js");
        const parts = veinVolumeParts(model), hg = holeGroups(model), joinM = Math.ceil(hg.joinReach);
        const worldTraces = traces.map((t) => ({ hole_id: t.hole_id, pts: t.pts.map((p, i) => ({ md: p.md, x: t.wx[i], y: t.wy[i], z: t.wz[i] })) }));
        const holeRows = { veinRows: (layers[veinLayer] || []).filter(ofVein), loggedRows: [...(layers.litho || []), ...(layers.vein || [])].filter((r) => !isNotLogged(r.value)) };
        const { barren } = barrenHoles(model, worldTraces, { ...holeRows, used: new Set(used.map((i) => i.holeId)) });
        const patchy = patchyHoles(veinPlaneHoles(model, worldTraces, { ...holeRows, used })); // TASKS.csv #5621 — each sheet judged on its own (the study pooled a unit's sheets)
        const vg = groundPastEdge(modelGround(terrainForClipRef.current, collars, survey).ground), above = veinAboveGround(model, vg); // TASKS.csv #5591 — said, not cut
        const base = {
          tool: "vein/dyke (midplane + thickness field)", target: veinValue, ...(barren.length ? { barrenHoles: barren } : {}), ...(patchy ? { patchyUnit: true } : {}), ...(model.endedOnFaults?.length ? { endedOnFaults: model.endedOnFaults } : {}), ...(two ? { twoVeins: two.planes.map((p) => [Math.round(p.dip), Math.round(p.dipDir) % 360, p.holes]) } : {}), // #5587
          ...(above ? { aboveGroundPercent: Math.round(above.percent), aboveGroundUpToM: Math.round(above.upToM), aboveGroundOf: vg.kind === "collars" ? "collars" : vg.name } : {}),
          construction: "one midplane surface plus an interpolated TRUE-thickness field, offset by ±t/2 along the reference pole — the hangingwall and footwall are the same structure, so they cannot cross",
          attitudeSource: pl.attitudeSource, dip: pl.dip, dipDir: pl.dipDir, shape: pl.planar ? "planar" : "curved", // shape: #4014
          ...(coreWins ? { coreOverride: { measurements: coreWins.n, angleDeg: coreWins.angle, alpha95: coreWins.alpha95, fittedDip: fitted0.dip, fittedDipDir: fitted0.dipDir } } : {}), // #5008 — was stamped user-supplied
          rmsOffReferencePlaneM: pl.rmsOffPlane, planarityRatio: pl.planarity,
          intercepts: model.intercepts.length,
          trueThicknessMinM: th.trueMin, trueThicknessMaxM: th.trueMax, trueThicknessMeanM: th.trueMean,
          downholeThicknessMeanM: th.downholeMean, thicknessRefinedToLocalNormal: th.refined,
          trueThicknessFromCoreAngle: tca ? { column: tca.column, layer: tca.layer, intercepts: tca.n, minM: tca.min, maxM: tca.max, meanM: tca.mean, coveredM: +tca.coveredM.toFixed(2), lengthM: +tca.lengthM.toFixed(2) } : null, // #1739; coveredM: #5565
          cellSizeM: model.grid.cellSize, cellSizeAuto: !(veinCellSize > 0),
          searchRadiusM: model.grid.searchRadius, searchRadiusAuto: !(veinSearchRadius > 0),
          ...(usualM > 0 && model.grid.searchRadius >= 2 * usualM ? { searchUsualM: Number(usualM.toPrecision(2)) } : {}), // #5616
          gridCoarsened: model.grid.coarsened, informedNodes: model.grid.informedNodes,
          contactResidualRmsM: ck.contactResidualRms, contactResidualMaxM: ck.contactResidualMax,
          midplaneLooRmsM: ck.midplaneLooRms, midplaneLooMaxM: ck.midplaneLooMax, incoherentSheet: ck.incoherentSheet,
          minSeparationM: ck.minSeparation, nonCrossingByConstruction: true, pinchOut: ck.pinchOut,
          nominalHwFwLabels: ck.nominalLabels,
          domain: domain ? domain.name : null,
          interceptSet: activeInterceptSetRef.current ? { name: activeInterceptSetRef.current.name, intercepts: (activeInterceptSetRef.current.ids || []).length } : null, // TASKS.csv #52 (c)
          generatedAt: new Date().toISOString(),
        };
        if (!(await landed(job))) return; // TASKS.csv #3953 — the finally below clears its task (#4014: undefined, so the sheets stop)
        const stamp = (part, suffix, color, opacity, type, relationships = [], extra = {}) => {
          const mesh = makeMesh(part, color, opacity);
          const vol = computeMeshVolume(mesh.geometry);
          mesh.userData = { tip: `${label} — ${suffix}\n${part.positions.length} vertices, ${part.faces.length} faces` };
          implicitGroupRef.current?.add(mesh);
          const id = `impl_${Date.now()}_vein_${suffix}_${Math.random().toString(36).slice(2, 7)}`;
          implicitMeshesRef.current[id] = mesh;
          setImplicitSurfaces((p) => [...p, { id, name: `${label} — ${suffix}`, visible: true,
            vertexCount: part.positions.length, faceCount: part.faces.length, type,
            relationships, params: { ...base, ...extra, part: suffix } }]);
          return { id, vol };
        };
        // Footwall first, so the hangingwall can be created already declaring "is above" it — the
        // relationship #90's topology checker reads. The construction makes that true by definition;
        // declaring it means the checker can independently confirm it rather than take it on trust.
        // TASKS.csv #2050 (review #2013, 3D Modelling) — #1414 kept the walls of a 'vein' that is a vein set and left out only its solid:
        // Woodjam's qtz (75 intercepts in 7 holes, 10.7 per hole, midpoints 87.8 m RMS off one plane for a 0.13 m vein) still added a flat
        // 1.6° midplane pair across clusters 3-5 km apart, two meaningless surfaces in the project. Such a code now adds nothing.
        const setPerHole = used.length / Math.max(1, new Set(used.map((i) => i.holeId)).size);
        if ((pl.rmsOffPlane != null && pl.rmsOffPlane > 10 * Math.max(th.trueMean || 0, 0.5)) || setPerHole > 2.5) {
          setNotices((p) => [...p, asFailure(notice("\"{label}\": no surface, solid or volume was made: the intercepts do not behave like one vein (midpoints {v} m RMS off one plane for a {v2} m mean thickness, {v3} intercepts in {holes} hole(s), {v4} per hole). This code is a vein SET or stockwork: split it into single veins (Modelling codes: number it or connect intervals between holes, set the new codes cross-cutting, then model each here) or model the set as an envelope of where it occurs ({route}).", { route: veinLayer === "litho" ? tr("Alteration > Layer: Lithology, or Modelling codes > Build a closed body") : tr("Alteration > Layer: Veins, with its density as the floor when logged"), /* #2533 — a route that works for the layer the code is in */ label, v: pl.rmsOffPlane != null ? Number(pl.rmsOffPlane).toFixed(1) : "?", v2: Number(th.trueMean || 0).toFixed(2), v3: used.length, holes: new Set(used.map((i) => i.holeId)).size, v4: setPerHole.toFixed(1) }))]);
          return true; // #4014: the next sheet still lands
        }
        const fwSurf = stamp(model.footwall, "footwall", 0x3d8ecf, 0.75, "vein_footwall");
        // Only declared for a vein flat enough for "above" to mean something VERTICALLY, which is how
        // topology.js's sidedness check reads it. On a near-vertical vein the two walls barely overlap
        // in plan and "above" would be a meaningless (and possibly falsely violated) claim.
        const aboveRel = pl.dip <= 75 ? [{ relation: "above", targetId: fwSurf.id }] : [];
        stamp(model.hangingwall, "hangingwall", 0xe08a3c, 0.75, "vein_hangingwall", aboveRel);
        // TASKS.csv #1414 (review #1352) — a 'vein' that is a vein set makes no solid (its volume would mean nothing); since #2050 it stops
        // before the walls too (the check above), so what reaches here is one vein.
        const solidVol = stamp(model.solid, "solid", 0xb5477e, 0.45, "vein_solid", [], hg.n > 1 ? { holeGroups: hg.n, joinSearchM: joinM } : { volumeBetweenHolesM3: Math.round(parts.between), volumePastHolesM3: Math.round(parts.past) }).vol;

        const fmt = (n, d = 2) => Number(n).toFixed(d);
        setNotices((p) => [...p, notice("Added \"{label}\": {intercepts} paired intercept(s){v} → midplane {v2}° / {v3}° ({attitudeSource}), TRUE thickness {v4}–{v5} m (mean {v6} m; mean DOWNHOLE length {v7} m){v8} → {nu}×{nv} grid, {informedNodes} informed nodes, {v9} m cells, {v10} m search{v11}{v12}.", { label, intercepts: model.intercepts.length, v: unplaceable ? tr(", {unplaceable} unplaceable", { unplaceable }) : "", v2: fmt(pl.dip, 1), v3: fmt(pl.dipDir, 1), attitudeSource: pl.attitudeSource, v4: fmt(th.trueMin), v5: fmt(th.trueMax), v6: fmt(th.trueMean), v7: fmt(th.downholeMean), v8: th.refined ? tr(", thickness corrected to the local normal") : "", nu: model.grid.nu, nv: model.grid.nv, informedNodes: model.grid.informedNodes.toLocaleString(), v9: fmt(model.grid.cellSize, 1), v10: fmt(model.grid.searchRadius, 0), v11: model.grid.coarsened ? tr(" (coarsened to the grid limit)") : "", v12: !solidVol?.watertight ? "" : hg.n > 1 ? tr(". Solid {t} m³, on {n} hole groups farther apart than Search: {m} m joins them", { t: fig(solidVol.volumeM3.toLocaleString(undefined, { maximumFractionDigits: 0 })), n: hg.n, m: joinM }) : tr(". Solid {t} m³: {a} between the holes, {b} past them", Object.fromEntries([["t", solidVol.volumeM3], ["a", parts.between], ["b", parts.past]].map(([k, v]) => [k, fig(v.toLocaleString(undefined, { maximumFractionDigits: 0 }))]))) })]);
        // level: #5610 — "cannot cross" is good news; the wording test made it red
        setNotices((p) => [...p, { ...notice("\"{label}\": the walls stand half the thickness either side of one midplane, so they cannot cross (minimum thickness {v} m{v2}). They sit {v3} m RMS (max {v4} m) from the logged contacts: a check at the holes, not of the shape between them.{v5}", { label, v: fmt(ck.minSeparation, 3), v2: ck.pinchOut ? tr(" (it pinches out)") : "", v3: fmt(ck.contactResidualRms, 2), v4: fmt(ck.contactResidualMax, 2), v5: pl.rmsOffPlane != null ? tr(" The midpoints scatter {v} m RMS off one plane: {v2}°/{v3}° is a reference attitude.", { v: fmt(pl.rmsOffPlane, 1), v2: fmt(pl.dip, 0), v3: fmt(pl.dipDir, 0) }) : "" }), level: "info" }]);
        if (barren.length) setNotices((p) => [...p, { ...notice("\"{label}\" passes through {n} hole(s) that logged no vein there.", { label, n: barren.length }), more: barren.join(", ") }]); // TASKS.csv #5585
        if (above) setNotices((p) => [...p, vg.kind === "collars" ? notice("\"{label}\": about {v} % of it is above the ground between the collars, by up to {m} m. It is not cut there.", { label, v: Math.round(above.percent), m: Math.round(above.upToM) })
          : notice("\"{label}\": {v} % of it is above the terrain, by up to {m} m. It is not cut there.", { label, v: Math.round(above.percent), m: Math.round(above.upToM) })]);
        { const miss = veinMissM(base); if (miss != null) setNotices((p) => [...p, asFailure(notice("\"{label}\": its walls miss the logged vein by {m} m, more than its thickness.", { label, m: fmt(miss, 1) }))]); } // #5586
        // TASKS.csv #2534 — intercepts open at the collar or at the end of the hole: their thickness is a minimum, their wall there no contact
        {
          const { openIntercepts } = await import("../../lib/vein.js");
          const lenOf = (h) => { const c = collars.find((x) => x.hole_id === h); const t = traceOf.get(h); return Number(c?.length) > 0 ? Number(c.length) : t?.pts?.length ? t.pts[t.pts.length - 1].md : NaN; };
          const oi = openIntercepts(used, lenOf);
          if (oi.open) setNotices((p) => [...p, notice("\"{label}\": {open} of {of} intercept(s) start at the collar or end at the end of the hole ({c} at the collar, {e} at the end, {w} the whole hole): there the wall is the collar or the bit, not a contact, and the thickness is a minimum.{v}", { label, open: oi.open, of: oi.of, c: oi.atCollar, e: oi.atEnd, w: oi.whole, v: oi.open > oi.of / 2 ? tr(" Most intercepts are open, so the walls and volume are minimums.") : "" })]);
        }
        setNotices((p) => [...p, notice("A vein fitted from {intercepts} intercept(s) is an interpretation, not a measurement: away from the holes its shape, its thickness and its extent are the interpolation's, not the data's. Thickness between holes is interpolated, so a pinch-out or a swell that no hole cut will not appear.", { intercepts: model.intercepts.length })]);
        if (pl.attitudeSource === "fitted to intercept midpoints" && pl.planarity != null && pl.planarity > 0.15) setNotices((p) => [...p, notice("\"{label}\": the intercept midpoints are not very planar (out-of-plane spread is {v}% of their in-plane spread), so the fitted {v2}°/{v3}° reference attitude is a weak average — consider entering the vein's dip and dip direction instead.", { label, v: Math.round(pl.planarity * 100), v2: fmt(pl.dip, 0), v3: fmt(pl.dipDir, 0) })]);
        // A hole that logs one vein logs it ONCE. Many intercepts per hole means this code is a vein
        // SET (sheeted veinlets, a stockwork), and a single hangingwall/footwall pair is then the
        // envelope of the set at best — worth saying out loud, because the result still looks like a
        // confident single structure on screen.
        if (ck.midplaneLooRms != null) setNotices((p) => [...p, notice("\"{label}\": leave-one-out cross-validation — dropping each intercept and predicting it from the others misses by {v} m RMS (worst {v2} m) against a {v3} m search radius.{v4}", { label, v: fmt(ck.midplaneLooRms, 1), v2: fmt(ck.midplaneLooMax, 1), v3: fmt(model.grid.searchRadius, 0), v4: ck.incoherentSheet ? tr(" That is no better than guessing: these intercepts are NOT one continuous sheet.") : "" })]);
        const holeCount = new Set(used.map((i) => i.holeId)).size;
        if (holeCount && used.length / holeCount > 2.5) setNotices((p) => [...p, notice("\"{label}\": {used} intercepts in {holeCount} hole(s) — about {v} per hole. A single vein is cut once per hole, so this code is behaving like a vein SET or stockwork; the pair below is the average envelope of all of them, not one vein. To model one vein, log or filter it as its own code.", { label, used: used.length, holeCount, v: (used.length / holeCount).toFixed(1) })]);
        if (ck.nominalLabels) setNotices((p) => [...p, notice("\"{label}\" is near-vertical ({v}° dip), so \"hangingwall\" and \"footwall\" are nominal labels here — the two surfaces are simply the two walls of the structure.", { label, v: fmt(pl.dip, 0) })]);
        if (tca) setNotices((p) => [...p, { ...notice("\"{label}\": the logged angle to core axis ({column} in {layer}) on {n} of {of} intercept(s) gives a TRUE thickness of {a}–{b} m (mean {c} m), against a modelled mean of {d} m.", { label, column: tca.column, layer: tca.layer, n: tca.n, of: tca.of, a: fmt(tca.min), b: fmt(tca.max), c: fmt(tca.mean), d: fmt(th.trueMean) }), more: notice("The angle is logged over {c} of the {l} m of those intercepts.", { c: fmt(tca.coveredM), l: fmt(tca.lengthM) }).text }]); // #1739; more: #5565
        // TASKS.csv #1575 — said last: the attitude the walls stand on, and the way to model one prospect's vein
        if (coreWins) setNotices((p) => [...p, notice("\"{label}\": built on the oriented-core attitude {dip}° / {dipDir}° ({n} measurement(s) at the intercepts, α95 = {a}°), which is {angle}° from the plane fitted to the intercept midpoints ({fdip}° / {fdir}°). Midpoints spread across {holes} hole(s) do not define one vein; to model one prospect's vein, restrict the tool under Model settings › Domain.", { label, dip: fmt(coreWins.dip, 0), dipDir: fmt(coreWins.dipDir, 0), n: coreWins.n, a: fmt(coreWins.alpha95, 0), angle: fmt(coreWins.angle, 0), fdip: fmt(fitted0.dip, 0), fdir: fmt(fitted0.dipDir, 0), holes: new Set(used.map((i) => i.holeId)).size })]);
        // #1415 — last, so they are among the messages the sidebar keeps
        if (logged?.n && !coreWins) {
          const spread = logged.k != null ? tr(", k = {k}, α95 = {a}°", { k: logged.k.toFixed(1), a: logged.alpha95.toFixed(0) }) : tr(", one measurement only");
          if (pl.attitudeSource === fromLogs) setNotices((p) => [...p, notice("\"{label}\": attitude {dip}° / {dipDir}° from {n} oriented-core measurement(s) at the intercepts ({types}; {holes} hole(s); within {tol} m){spread}. The intercept midpoints alone could not fix it.", { label, dip: fmt(pl.dip, 0), dipDir: fmt(pl.dipDir, 0), n: logged.n, types: logged.types.join(", "), holes: logged.holes, tol: logged.tolM, spread })]);
          else if (pl.attitudeSource === "fitted to intercept midpoints") {
            const toN = (d, dd) => { const a = (d * Math.PI) / 180, b = (dd * Math.PI) / 180; return [Math.sin(b) * Math.sin(a), Math.cos(b) * Math.sin(a), Math.cos(a)]; };
            const [n1, n2] = [toN(pl.dip, pl.dipDir), toN(logged.meanDip, logged.meanDipDir)];
            const angle = (Math.acos(Math.min(1, Math.abs(n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]))) * 180) / Math.PI;
            setNotices((p) => [...p, notice("\"{label}\": the {n} oriented-core vein measurement(s) at the intercepts average {dip}° / {dipDir}°{spread}, {angle}° from the plane fitted to the midpoints.", { label, n: logged.n, dip: fmt(logged.meanDip, 0), dipDir: fmt(logged.meanDipDir, 0), spread, angle: fmt(angle, 0) })]);
          }
          if (logged.noPreferred) setNotices((p) => [...p, notice("Warning: the {n} \"{name}\" picks show no preferred orientation (k = {k}, at the level of random planes), so their dips do not define one surface. Check them on the Stereonet, or give each structure its own name/ID.", { n: logged.n, name: logged.types.join(", "), k: logged.k.toFixed(1) })]);
        }
        return true;
        };
        for (const r of runs) if (!(await landOne(r))) break; // #4014 — each sheet; false: the job no longer lands
        const meshes = Object.values(implicitMeshesRef.current);
        if (meshes.length) fitBox(new THREE.Box3().setFromObject(meshes[meshes.length - 1]));
      } catch (e) {
        if (e?.attitude) opts?.onNeedAttitude?.(e.message); // #5589: the card asks for it
        // #1415 — when the attitude was the problem, say whether the core had any vein measurements to offer
        const none = e?.attitude && logged && !logged.n ? ` ${tr("No oriented-core vein measurements within {tol} m.", { tol: logged.tolM })}`
          : e?.attitude && logged?.n && !loggedUsable ? ` ${tr("The core measurements disagree.")}` : ""; // #5002
        setNotices((p) => [...p, describeError(runFailure(tr("Vein model failed."), e, { also: none.trim() || null }))]); // #5287
      } finally { // #2050 — also after the early stop below
        ownTask(label).clear(); // #2379 — only this tool's entry
        setVeinBusy(false);
        job.end(); // TASKS.csv #3953
      }
    }, 40);
  };

  // TASKS.csv #142 — numeric (continuous-variable) implicit model: a grade-shell wireframe built
  // DIRECTLY from assay values, no GemPy/sidecar involved. Every other tool above keys off categorical
  // litho/alt/structure codes; this is the "Au > 1 g/t envelope" Leapfrog users expect. Pipeline, all
  // client-side and synchronous: (1) composite (optional, same compositeDownhole call as
  // GradeEstimationModal) -> (2) samplePointsFromIntervals desurveys every interval midpoint into world
  // space -> (3) estimateDenseGrid IDW/NN-interpolates a regular lattice (NaN where no sample is in
  // range) -> (4) marchingCubes extracts the cutoff iso-surface -> (5) world->scene via originRef.current
  // (scene x = east offset, y = elevation offset, z = -(north offset) — same map every other geometry in
  // this file uses) -> (6) registered into implicitMeshesRef/implicitSurfaces exactly like a GemPy
  // surface, so volume/tonnage (#140), OBJ/DXF/glTF export (#143), relationships and domain clipping all
  // work on it with no separate code path. Deferred via a short setTimeout so the busy state paints
  // before the (potentially few-hundred-ms) main-thread loop — same idea as GradeEstimationModal's
  // requestAnimationFrame deferral, but a timer rather than rAF because rAF never fires while the
  // window/tab is hidden (caught during #142's own live verification: the run sat on "Running…"
  // forever in a background preview tab), which would silently strand a run started right before
  // the user alt-tabs away.
  // TASKS.csv #3655 — the Grade shell pane's 'Search along the composites' plane' (on unless unticked; a per-user preference)
  const shellPlaneSearchOn = () => { try { return localStorage.getItem("geostrix.shellPlaneSearch") !== "0"; } catch { return true; } };
  // TASKS.csv #3673 — the Grade shell pane's Shell choice: an envelope (the default) or the tight shell; the envelope's probability (0.3-0.7)
  // "auto" (the default: per drilled area by its share of composites at the cut-off, lib/viewer/shellEnvelope.js chooseShell), "envelope", "tight"
  const shellModePref = () => { try { const m = localStorage.getItem("geostrix.shellMode"); return m === "envelope" || m === "auto" ? m : "tight"; } catch { return "tight"; } }; // default Tight: Matt, 2026-11-20
  const shellEnvelopeIso = () => { try { const v = Number(localStorage.getItem("geostrix.shellEnvelopeIso")); return v >= 0.3 && v <= 0.7 ? v : 0.5; } catch { return 0.5; } };
  // opts.cellFromData (TASKS.csv #3922): the cell the guided Grade model read from the drilling; at that cell an over-budget run refits, as
  // at the untouched default (#1416), and says so. (The pane's button passes its click event: no such field.)
  const runNumericModel = (opts) => {
    const cellFromData = Number(opts?.cellFromData) > 0 ? Number(opts.cellFromData) : null;
    const shellTrend = trendWarp("gradeShell"); // TASKS.csv #650
    // TASKS.csv #3062 — no trend: a flat search typed in the pane (the search radius across, the vertical reach up and down), as
    // Estimation's (#2418): a horizontal ellipsoid R x R x reach, run through the same warp a trend uses
    const flatT = !shellTrend.enabled ? flatSearchTrend(numericSearchRadius, numericFlatReach, tr("flat search")) : null;
    const anisotropy = flatT ? { enabled: true, flat: true, trend: flatT, basis: trendBasis(flatT), scales: trendScales(flatT), params: { trend: flatT.name, dip: 0, dipAzimuth: 0, pitch: 0, ratios: flatT.ratios } } : shellTrend;
    // TASKS.csv #1741 / #1708 — numericSymbol may name a downhole log or a numeric layer field ("log:magsusc", "custom:<id>:<field>"):
    // its rows stand in for the assays under one element, values as logged
    const numSrc = findNumericSource(numericSymbol, { layers, customLayers, logValidRange }); // logValidRange: #3116
    const srcData = numSrc ? sourceAssays(numSrc, { layers, customLayers }) : null;
    const symbol = numSrc ? numSrc.symbol : (numericSymbol || assayElements[0]?.symbol);
    if (!symbol) { setNotices((p) => [...p, asFailure(notice("No assay elements loaded — import assays before running the numeric model."))]); return; }
    if (!collars.length) { setNotices((p) => [...p, noCollarsNotice(tr("the numeric model"), layers, assays)]); return; }
    if (!Number.isFinite(numericCutoff)) { setNotices((p) => [...p, asFailure(notice("Enter a numeric cut-off grade."))]); return; }
    const elementUnits = Object.fromEntries((numSrc ? srcData.assayElements : assayElements).map((e) => [e.symbol, e.unit]));
    const unit = elementUnits[symbol] || "ppm";
    const unitL = gradeUnitLabel(symbol, unit); // TASKS.csv #2218 — what a person reads: 'Au > 1 g/t shell' (#1680); unit stays the stored one
    // TASKS.csv #2551 (review #2486) — and from the checked holes only (Model area), as Estimation's names say since #2069
    const shellArea = modelArea === "checked" ? checkedHoleCount(collars, visibleHoles) : null;
    // TASKS.csv #3673 — the envelope: with no trend, no flat search and no log read as log10 (the worker's path, below)
    const shellPref = shellModePref(), envelopeMode = shellPref !== "tight" && !anisotropy.enabled && !numSrc?.logScale, envIso = envelopeMode ? shellEnvelopeIso() : null;
    const shellTags = [envelopeMode ? (shellPref === "auto" ? `automatic, p ${envIso}` : `envelope p ${envIso}`) : "", anisotropy.flat ? `flat search ${numericSearchRadius} × ${Number(numericFlatReach)} m` /* #3062 */ : anisotropy.enabled && trendRatioText(anisotropy.params) ? `trend ${trendRatioText(anisotropy.params)}` : "", shellArea && shellArea.checked < shellArea.all ? `${shellArea.checked} checked holes` : ""].filter(Boolean);
    const shellName = (tags) => `${symbol} > ${numericCutoff} ${unitL} shell${tags.length ? ` (${tags.join(", ")})` : ""}`; // #2423 — shells under different trends are told apart
    const taskLabel = shellName(shellTags); // the task's name while it runs: the areas' kinds are not known yet
    setNumericBusy(true);
    ownTask(taskLabel).set(20); // #2379
    const job = beginJob(taskLabel); // TASKS.csv #3953 — Matt's grade shell finished into another project after its own was closed
    const jobNotices = noticesOf(job); // TASKS.csv #3963 — its notices before it lands go to its own project
    setTimeout(async () => {
      try {
        const { marchingCubes } = await import("../../lib/marchingCubes.js"); // #476 — loaded on first use
        const { samplePointsFromIntervals, summarizeSupport, supportBeyondReach } = await import("../../lib/estimation.js"); // #552 — on demand
        const { runEstimation } = await import("../../lib/estimationClient.js"); // #520 — the grid runs in a worker
        // TASKS.csv #266 — QC inserts (standards/blanks/duplicates) are excluded by default here, the
        // same as Best Intercepts / Compositing / Grade Statistics already do. They used to reach the
        // grade shell unfiltered; most got dropped downstream only because their synthetic hole_id has
        // no collar, which is luck rather than design — a field duplicate logged under its PARENT
        // hole's id was genuinely double-counted.
        // #2059 (review #2013, Woodjam) — Model area: the checked holes only, as the other modelling tools (#1546) read them. The
        // shell composited all 8 assayed holes and gridded the 5 x 4 km property (cell refitted from 10 to 40.5 m) for 3 checked holes.
        const inArea = modelArea === "checked";
        const area = inArea ? checkedHoleCount(collars, visibleHoles) : null;
        const srcRows = inArea ? restrictRowsToHoles(numSrc ? srcData.assays : assays, visibleHoles) : (numSrc ? srcData.assays : assays); // #1741
        if (inArea && !srcRows.some((r) => r?.hole_id != null)) throw new Error(tr("None of the {n} checked holes has {symbol} values. Check others, or set Holes to Whole property (Model settings).", { n: area.checked, symbol }));
        const srcAssays = numericIncludeQAQC ? srcRows : excludeQAQC(srcRows);
        // TASKS.csv #4215 (Kendal review, a regression of #3788 by another door) — an element mostly below detection, shelled at or below its limit: said
        const belowDl = numSrc ? null : belowDetection(srcAssays, symbol, unit, elementUnits);
        if (belowDl && belowDl.share >= MOSTLY_BELOW && belowDl.dl != null && numericCutoff <= belowDl.dl) jobNotices((q) => [...q, describeError({ what: `"${taskLabel}": ` + belowCutoffText(symbol, belowDl, unitL), next: belowDl.share < 1 ? tr("Set a cut-off above {dl} {unit}.", { dl: belowDl.dl, unit: unitL }) : null })]);
        // TASKS.csv #2417 / #2542 — the unsampled metres inside the sampled holes: not known (left out) or barren at a typed value; under
        // 60 % sampled the panel asks. Assay elements only (a downhole log or a layer field is read as logged).
        let unsFill = null, unsParams = null;
        if (!numSrc) {
          const { resolveUnsampled } = await import("../../components/UnsampledChoice.jsx");
          const u = resolveUnsampled("gradeShell", { assays: srcAssays, collars: inArea ? restrictRowsToHoles(collars, visibleHoles) : collars /* #3006 — the holes the run uses */, symbol, unit, elementUnits, logCtx: { layers, customLayers, logValidRange } }); // logCtx: a picked log, #2721
          if (!u.ready) throw Object.assign(new Error(tr("Choose how the unsampled metres inside the sampled holes are read (and, for barren, type their value) before running.")), { prompt: true }); // #3607 (1): a choice to make before the run, said as a prompt, not 'failed'
          unsFill = u.apply(srcAssays); unsParams = u.params(unsFill);
          if (unsFill.filledM > 0 && u.mode === "log") jobNotices((q) => [...q, notice("Unsampled metres read from the log \"{log}\" × {f} ({lu} to {u}, the factor you gave): {m} m in {n} hole(s) filled from its readings; {r} m had no reading and stay not known.", { log: unsParams.unsampledLog, f: unsParams.unsampledLogFactor, lu: unsParams.unsampledLogUnit, u: unsParams.unsampledUnit, m: unsParams.unsampledLogFilledM.toLocaleString(), n: unsParams.unsampledHolesFilled, r: unsParams.unsampledLogNoReadingM.toLocaleString() })]); // #2721
          else if (unsFill.filledM > 0) jobNotices((q) => [...q, notice(unsParams.unsampledValueByDefault ? "Unsampled metres read as barren by default: {m} m in {n} hole(s) filled at {v}, half the lowest grade." /* #3920 */ : "Unsampled metres read as barren: {m} m in {n} hole(s) filled at the value typed ({v}).", { m: unsParams.unsampledFilledM.toLocaleString(), n: unsParams.unsampledHolesFilled, v: `${unsParams.unsampledValue} ${unit}` })]);
        }
        const runAssays = unsFill ? unsFill.assays : srcAssays;
        let intervals, rawStats = null;
        if (numericUseComposites) {
          // TASKS.csv #259 — high-grade capping. compositeDownhole has always accepted capValue and
          // applied it per RAW sample before length-weighted averaging (the correct order), but only
          // CompositingModal ever passed it: the grade shell composited uncapped, so one bonanza Au
          // assay drove IDW² across its whole search neighbourhood.
          intervals = compositeDownhole(runAssays, symbol, unit, elementUnits, {
            length: numericCompositeLength, minCoverage: numericMinCoverage, // TASKS.csv #262 — was hardcoded 0.5
            capValue: Number.isFinite(numericCapValue) && numericCapValue > 0 ? numericCapValue : null,
          });
        } else {
          const cap = Number.isFinite(numericCapValue) && numericCapValue > 0 ? numericCapValue : null;
          // TASKS.csv #571 — duplicates / overlaps resolved, values in `unit`, as in compositing
          const raw = rawSampleIntervals(runAssays, symbol, unit, elementUnits, { capValue: cap });
          intervals = raw.intervals;
          rawStats = raw.stats;
        }
        const { points: rawPoints, dropped, clamped, beyondTrace } = samplePointsFromIntervals(intervals, collars, survey, desurveyHole, desurveyMethod); // #135
        if (!rawPoints.length) throw new Error(tr("No sample points could be placed in 3D — check that holes have collars and (ideally) survey data."));
        // TASKS.csv #273 — this tool used to ignore the model domain and the anisotropy trend entirely,
        // so a user who had set up either for the categorical tools silently got neither here. The
        // domain now restricts which samples inform the shell (same rule the categorical tools apply to
        // their control points), and the anisotropy trend is honoured by the same warp-grid-unwarp trick
        // runSurfaceStack/the alteration halo use. The search ellipsoid's minimum-neighbour filter is
        // still deliberately NOT applied: it exists to drop under-supported CONTACT picks, and dropping
        // isolated assay samples would quietly delete grade from a shell rather than improve it.
        const gradeDomain = domains.find((d) => d.id === modelDomainId);
        let points = rawPoints;
        if (gradeDomain) {
          const o0 = originRef.current;
          points = rawPoints.filter((p) => pointInDomain({ x: p.x - o0.x, y: p.z - o0.z, z: -(p.y - o0.y) }, gradeDomain, implicitMeshesRef.current));
          if (!points.length) throw new Error(tr("No assay sample points fall inside domain \"{name}\" — nothing to model.", { name: gradeDomain.name }));
          if (points.length < rawPoints.length) jobNotices((q) => [...q, notice("Domain \"{name}\": excluded {v} of {rawPoints} assay sample point(s) outside the domain.", { name: gradeDomain.name, v: rawPoints.length - points.length, rawPoints: rawPoints.length })]);
        }
        const above = points.filter((p) => p.value >= numericCutoff).length;
        if (!above) {
          // TASKS.csv #3781 — with a cap the refusal names it, and how many reach the cut-off uncapped (46 composites did at Scottie, under a 2.84 g/t cap and a 3 g/t cut-off)
          const capNow = Number.isFinite(numericCapValue) && numericCapValue > 0 ? numericCapValue : null;
          if (capNow != null) {
            const unc = numericUseComposites ? compositeDownhole(runAssays, symbol, unit, elementUnits, { length: numericCompositeLength, minCoverage: numericMinCoverage, capValue: null }).filter((iv) => iv.avgGrade != null && iv.avgGrade >= numericCutoff).length
              : rawSampleIntervals(runAssays, symbol, unit, elementUnits, { capValue: null }).intervals.filter((iv) => iv.avgGrade != null && iv.avgGrade >= numericCutoff).length;
            throw new Error(unc > 0 ? tr("None of the {points} sample points reach the {numericCutoff} {unit} cut-off once capped at {cap} {unit}: {n} reach it uncapped. Raise or clear the cap (Fine-tune), or lower the cut-off.", { points: points.length, numericCutoff, unit: unitL, cap: capNow, n: unc })
              : tr("None of the {points} sample points reach the {numericCutoff} {unit} cut-off, capped at {cap} {unit} or not — nothing to enclose. Lower the cut-off.", { points: points.length, numericCutoff, unit: unitL, cap: capNow }));
          }
          throw new Error(tr("None of the {points} sample points reach the {numericCutoff} {unit} cut-off — nothing to enclose. Lower the cut-off.", { points: points.length, numericCutoff, unit: unitL }));
        }

        // TASKS.csv #273/#86 — anisotropy: warp every sample into the space where the declared ellipsoid
        // is a sphere, grid and iso-surface there with the isotropic search this tool already does, then
        // un-warp the mesh vertices. World coordinates are (east, north, up), the same axis order
        // searchEllipsoidBasis/anisoWarpPoint are defined in, and the warp is centred on the samples'
        // own centroid, so it can be applied to world coordinates directly with no api round-trip.
        const gsBasis = anisotropy.enabled ? anisotropy.basis : null;
        const gsScl = anisotropy.enabled ? anisotropy.scales : null;
        const gsCenter = anisotropy.enabled
          ? { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length }
          : null;
        const gridPoints = anisotropy.enabled ? points.map((p) => anisoWarpPoint(p, gsCenter, gsBasis, gsScl)) : points;
        const holesOfPoints = new Set(points.map((p) => p.hole_id)); // #2757 — the hole spacing of the holes that carry the samples
        const logInfo = numSrc?.logScale ? logPoints(gridPoints) : null; // #1741 — susceptibility is interpolated as log10 values (a geometric mean)
        const envLib = envelopeMode ? await import("../../lib/viewer/shellEnvelope.js") : null; // #3673
        const estPoints = logInfo ? logInfo.points : gridPoints;

        // Grid extent: the sample points' own bounding box plus padding (not the collar box — assays
        // define where a grade shell can exist, and padding lets the shell close beyond the last hole).
        const xr = minMax(gridPoints.map((p) => p.x)), yr = minMax(gridPoints.map((p) => p.y)), zr = minMax(gridPoints.map((p) => p.z));
        const pad = Math.max(0, numericPadding);
        const bounds = { xmin: xr.min - pad, xmax: xr.max + pad, ymin: yr.min - pad, ymax: yr.max + pad, zmin: zr.min - pad, zmax: zr.max + pad };
        let cs = Math.max(0.5, numericCellSize); // let: #1416
        // TASKS.csv #3062 — the cell height on its own (blank = cubic), as Estimation's; under a structural trend the cell stays the cube in
        // its frame (#3010). cellOf(c): the grid's cell for a real E x N of c. In a flat search's warp E / N and Z scale apart (dip 0: the
        // warp stays axis-aligned), so the grid's cell is the typed one in real metres.
        let cz = !anisotropy.enabled || anisotropy.flat ? (Number(numericCellHeight) > 0 ? Math.max(0.25, Number(numericCellHeight)) : null) : null;
        const cellOf = (c) => (anisotropy.flat ? { dx: c * gsScl.major, dy: c * gsScl.major, dz: (cz ?? c) * gsScl.minor } : { dx: c, dy: c, dz: anisotropy.enabled ? c : cz ?? c });
        const boxBlocks = (b, c) => { const g = cellOf(c), n = (a, z, d) => Math.max(1, Math.round((z - a) / Math.max(0.01, d))); return n(b.xmin, b.xmax, g.dx) * n(b.ymin, b.ymax, g.dy) * n(b.zmin, b.zmax, g.dz); }; // gridBlockCount per axis
        const blocksOf = (c) => gridBoxes.reduce((s, b) => s + boxBlocks(b.bounds, c), 0); // #3580 (a): over the drilled clusters' boxes (gridBoxes, below)
        const fitOf = (budget, from) => { let c = Math.max(0.5, from); while (blocksOf(c) > budget && c < 1e5) c = Math.ceil((c * 1.02) * 2) / 2; return c; }; // cellToFit per axis
        let cellRefit = false; // #2063 — the budget chose the cell: a smaller one is not on offer
        let wantCell = NUMERIC_CELL_DEFAULT, neededAtDefault = null; // #2223 — the blocks the default cell would have needed
        // TASKS.csv #292 — the search radius is never allowed to be unbounded any more. An unlimited
        // search made every sample a candidate for every cell: measured at 62,500 cells x 5,000 points
        // that is 81 s of blocked main thread (250 s at the MAX_BLOCKS cap), versus 0.2 s with a real
        // radius and the new spatial index. "Unlimited" is capped to the grid's own diagonal, which is
        // a mathematical no-op (no cell can be further than the diagonal from any in-grid sample) for
        // small projects and a genuine bound for large ones.
        const gridDiagonal = Math.sqrt(
          (bounds.xmax - bounds.xmin) ** 2 + (bounds.ymax - bounds.ymin) ** 2 + (bounds.zmax - bounds.zmin) ** 2
        );
        const effectiveRadius = numericSearchRadius > 0 ? numericSearchRadius : gridDiagonal;
        // TASKS.csv #656 — the samples sit in the volume-keeping warp, where 1 m along the major axis is
        // scales.major m. Searching a sphere of R there reached R / scales.major (248 m for R 150 at 3:2:1) along
        // the trend; searching R * scales.major makes the major semi-axis R and the ellipsoid R x R*int/max x
        // R*min/max — the block model's (estimation.js withTrend), so the two tools search the same neighbourhood.
        const searchInGrid = numericSearchRadius > 0 && anisotropy.enabled ? numericSearchRadius * gsScl.major : effectiveRadius;
        const shellEllipsoidM = numericSearchRadius > 0 && anisotropy.enabled
          ? [1, gsScl.major / gsScl.semiMajor, gsScl.major / gsScl.minor].map((f) => Math.round(numericSearchRadius * f * 10) / 10)
          : null;
        // TASKS.csv #3580 (a) — one grid per drilled cluster, not one box round all of them (lib/viewer/shellBoxes.js): clusters more than twice
        // the search (or the pad) apart share no node, so each gets its own box; the block budget counts those boxes, so the cells can be finer.
        // Each box's run still gets every sample: its nodes take the values the single box gave them.
        // TASKS.csv #3922 — a Tight shell's grid only round the composites at or above the cut-off (plus the search and the pad, or a cell), inside
        // those boxes: nodes further from them stay below the cut-off, so the shell is the same and ground with no grade costs no block. An envelope
        // (its indicators reach further) keeps the drilled boxes. Rebuilt after a refit (the margin holds a cell).
        const boxLib = await import("../../lib/viewer/shellBoxes.js"), boxLink = 2 * Math.max(searchInGrid, pad);
        const drilledBoxList = boxLib.drilledBoxes(gridPoints, { bounds, padM: pad, linkM: boxLink });
        const boxesAt = (c) => (envelopeMode ? drilledBoxList : boxLib.gradeBoxes(gridPoints, numericCutoff, { bounds, padM: pad, linkM: boxLink, drilled: drilledBoxList, marginM: searchInGrid + Math.max(pad, ((g) => Math.max(g.dx, g.dy, g.dz))(cellOf(c))) }));
        let gridBoxes = boxesAt(cs);
        // TASKS.csv #625 — the block budget is the user's (200,000 by default, up to 5 million); checked here, before
        // the worker starts, so an over-budget run says which cell size WOULD fit (the pane offers it as a button)
        // TASKS.csv #3581 — up to 50 million, but only the budgets this computer's memory allows (the pane offers no others; a budget remembered on
        // a larger computer is brought down to the largest that fits here)
        const { fetchFits } = await import("../../lib/fetchMemory.js");
        const ramInfo = await problemReportInfo().catch(() => null), shellRamGB = ramInfo?.memoryGB?.total > 0 ? ramInfo.memoryGB.total : null;
        const shellBudgets = shellBudgetsFor((mb) => fetchFits(mb, shellRamGB)), maxBudget = shellBudgets[shellBudgets.length - 1];
        const blockBudget = Math.min(maxBudget, Math.max(MAX_BLOCKS, Number(numericMaxBlocks) || MAX_BLOCKS));
        // TASKS.csv #5521 — a body thinner than two of these cells (lib/viewer/thinBodyCells.js): the untouched default runs at the cells its thickness asks
        // for, within the budget; cells the user chose stay, and the Result step offers those
        const gsSampleSpacing = (await import("../../lib/sampleSpacing.js")).sampleSpacing(points)?.medianM; // #3654 (4), below
        // TASKS.csv #5852 — the untouched default cell is no coarser than the hole spacing (50 m cells over holes 25 m apart held no detail between them)
        const reachLib = await import("../../lib/viewer/shellReach.js"), cellBySpacing = numericCellSize === NUMERIC_CELL_DEFAULT && reachLib.defaultCellFor(cs, gsSampleSpacing) < cs;
        if (cellBySpacing) { cs = reachLib.defaultCellFor(cs, gsSampleSpacing); gridBoxes = boxesAt(cs); }
        let thinCells = null, thinRan = false;
        if (!envelopeMode) {
          const czSet = cz, tl = await import("../../lib/viewer/thinBodyCells.js"), byTrend = anisotropy.enabled && !anisotropy.flat; // byTrend: #5544, one cube in the trend's frame
          thinCells = byTrend ? tl.thinTrendCell(points, numericCutoff, anisotropy.trend, { cellM: cs, maxBlocks: Math.min(tl.THIN_MAX_BLOCKS, blockBudget), blocksOf: (c) => { gridBoxes = boxesAt(c); return blocksOf(c); } }) : tl.thinBodyCells(points, numericCutoff, { cellM: cs, spacingM: gsSampleSpacing, searchM: numericSearchRadius > 0 ? numericSearchRadius : 200, maxBlocks: Math.min(tl.THIN_MAX_BLOCKS, blockBudget), flat: !!anisotropy.flat, groups: drilledBoxList.map((g) => g.idx.map((i) => points[i])),
            blocksOf: (c, h) => { cz = h; gridBoxes = boxesAt(c); return blocksOf(c); } });
          cz = czSet;
          if (thinCells && thinCells.cell >= cs && (byTrend || thinCells.cellHeight >= (cz ?? cs))) thinCells = null; // already as fine
          if (thinCells && numericCellSize === NUMERIC_CELL_DEFAULT && cz == null) { cs = thinCells.cell; cz = thinCells.cellHeight ?? null; thinRan = true; }
          gridBoxes = boxesAt(cs);
        }
        let blocksNeeded = blocksOf(cs);
        // TASKS.csv #1416 (review #1352, Silvertip) — the untouched default (10 m) failed on Silvertip's three pads (2,152,305 blocks): as
        // Grade estimation does, it now runs at the cell size that fits the budget and says so; a cell size the user chose still stops here
        if (blocksNeeded > blockBudget && (numericCellSize === NUMERIC_CELL_DEFAULT || numericCellSize === cellFromData)) { // cellFromData: #3922
          let fit = fitOf(blockBudget, cs);
          // #3922 — the grade boxes' margin holds a cell: rebuilt at the new cell, and refitted again if they grew past the budget
          for (let k = 0; k < 4; k++) { gridBoxes = boxesAt(fit); if (blocksOf(fit) <= blockBudget) break; fit = fitOf(blockBudget, fit); }
          // built here, not inside the updater: that runs later, after cs and blocksNeeded are reassigned below
          const fitNotice = { ...(cellBySpacing || (numericCellSize === cellFromData && cellFromData !== NUMERIC_CELL_DEFAULT)
            ? notice("Cell size set to {fit} m: at the {cs} m read from your drilling this extent needs {n} blocks, over the {budget}-block budget. A finer cell needs a larger block budget in the Grade shell pane.", { fit, cs, n: blocksNeeded.toLocaleString(), budget: blockBudget.toLocaleString() })
            : notice("Cell size set to {fit} m: at the default {cs} m this extent needs {n} blocks, over the {budget}-block budget. A finer cell needs a larger block budget in the Grade shell pane.", { fit, cs, n: blocksNeeded.toLocaleString(), budget: blockBudget.toLocaleString() })), level: "info" };
          jobNotices((p) => [...p, fitNotice]);
          // TASKS.csv #3651 — the box keeps the default: a run at the refitted cell is said beside it (numericBudgetHint.ranAt), so a larger budget
          // picked afterwards gives smaller cells by itself (the 27.5 m refit stayed in the box and a 5,000,000 budget then still ran at 27.5 m)
          wantCell = cs; // #5852: the default, or the hole spacing's cell
          neededAtDefault = blocksNeeded; // #2223
          cs = fit; blocksNeeded = blocksOf(cs); cellRefit = true;
        }
        if (blocksNeeded > blockBudget) {
          const fit = fitOf(blockBudget, cs);
          const fitMax = fitOf(maxBudget, cs);
          setNumericBudgetHint?.({ needed: blocksNeeded, budget: blockBudget, cell: cs, fit, fitMax, maxBudget }); // maxBudget: #3581
          throw new Error(tr("At {cs} m cells this extent needs {blocksNeeded} blocks — over the {blockBudget}-block budget. {fit} m cells fit this budget{v}. Change either in the Grade shell pane.", { cs, blocksNeeded: blocksNeeded.toLocaleString(), blockBudget: blockBudget.toLocaleString(), fit, v: blockBudget < maxBudget ? tr("; with the largest budget ({MAX_BLOCK_BUDGET}) {fitMax} m cells fit", { MAX_BLOCK_BUDGET: maxBudget.toLocaleString(), fitMax }) : "" }));
        }
        setNumericBudgetHint?.(null);
        const ac = new AbortController(); // TASKS.csv #520 — worker + status-bar progress and Cancel
        job.cancel = () => ac.abort(); // TASKS.csv #3953 — closing its project stops the worker
        // TASKS.csv #2634 / #3580 — the ground the shell is cut at (a terrain, or the collar surface raised over the samples), and (#2757) the hole
        // spacing the beyond-drilling share is measured against: known before the estimate, as the worker's post-process needs them (#3580 (b))
        const gsG = clipToTopo ? modelGround(terrainForClipRef.current, collars, survey) : null, gsGround = gsG?.ground || null; // #2634: or the collar surface
        // TASKS.csv #3580 (Matt: "where min is present the grade shell doesn't model it") — the collar surface ran up to 189 m below Macpass's
        // composites (311 of 1,595 at/above 29.8 g/t), and the cut took them for air: raised over the samples, within a real cell of them
        const gsCellReal = ((c) => Math.max(c.dx, c.dy, c.dz))(cellOf(cs)) / (anisotropy.enabled ? Math.min(gsScl.major, gsScl.semiMajor, gsScl.minor) : 1);
        const gsLift = gsGround?.kind === "collars" ? (await import("../../lib/groundNotBelowSamples.js")).groundNotBelowSamples(groundAtInFrame(gsGround), points, { reachM: gsCellReal, marginM: gsCellReal / 2, collars }) : null;
        const gsGroundAt = gsLift ? gsLift.at : groundAtInFrame(gsGround);
        // TASKS.csv #3286 (2) — the spacing Estimation and this pane's search say (holeSpacingSummary: the typical distance from a site to the next);
        // the halo rule's own spacing gave 160 m beside Estimation's 200 m for the same 14 holes
        const gsCollars = collars.filter((c) => holesOfPoints.has(c.hole_id));
        // TASKS.csv #3654 (4) — the spacing at the samples, as the pane's search is taken from (#3580: lib/sampleSpacing.js): the share 'beyond
        // the drilling' was said against the 15 m between Tom West's collar sites beside a search from its 24 m between samples. The sites'
        // spacing stays the fallback (no two holes' samples within reach of each other).
        const gsSpacing = gsSampleSpacing > 0 ? gsSampleSpacing : (await import("../../lib/holeSpacing.js")).holeSpacingSummary(gsCollars)?.medianM || autoHaloParams(gsCollars, tracesRef.current || null).spacing;
        // TASKS.csv #3580 (b) — with no trend warp and no log values the cut, the iso-surface and the counts run in the worker after the estimate
        // (lib/viewer/shellPost.js): the window gets the mesh and the counts, not the grid. The ground goes per column of each box's lattice.
        const workerPost = !anisotropy.enabled && !logInfo;
        const shellPostLib = workerPost ? await import("../../lib/viewer/shellPost.js") : null;
        // TASKS.csv #3655 — with no trend, no flat search and a search radius, each drilled area is searched along the plane of its composites at
        // the cut-off (an ellipsoid of the search sphere's volume) and its shell kept within REACH_SHARE of that from them (lib/viewer/shellPlane.js);
        // an area with too few of them keeps the sphere. Off with the pane's tick (shellPlaneSearchOn).
        // TASKS.csv #3673 — each drilled area's shell: Automatic (the default) by the share of its composites at the cut-off, or the one the pane forces
        const boxChoice = gridBoxes.map((b) => (envLib && workerPost ? envLib.chooseShell(b.idx.map((k) => gridPoints[k]), numericCutoff, shellPref, { spacingM: gsSampleSpacing > 0 ? gsSampleSpacing : gsSpacing }) : { mode: "tight", share: null }));
        const envBox = boxChoice.map((c) => c.mode === "envelope"), anyEnv = envBox.some(Boolean);
        // TASKS.csv #3700 (1) — named for what it came out as: Automatic said 'automatic, p 0.5' on a shell whose areas were all tight (no probability used)
        const label = shellName(shellTags.map((t, i) => (i === 0 && envelopeMode && shellPref === "auto" ? (anyEnv ? (envBox.every(Boolean) ? `envelope p ${envIso}` : `envelope and tight, p ${envIso}`) : "tight") : t)));
        const indPoints = anyEnv ? envLib.indicatorPoints(gridPoints, numericCutoff) : null; // #3673: 1 at or above the cut-off
        const planeLib = workerPost && numericSearchRadius > 0 && shellPlaneSearchOn() && envBox.some((e) => !e) ? await import("../../lib/viewer/shellPlane.js") : null;
        // TASKS.csv #3782 — each area's plane tested against its drilling (its composites, grade ignored: lib/drillingPlane.js); the shape of the
        // drilling keeps the sphere, and is said below (planes0 / envSearch0 keep the test)
        const boxAll = (bi) => gridBoxes[bi].idx.map((k) => gridPoints[k]);
        const planes0 = gridBoxes.map((b, bi) => (planeLib && !envBox[bi] ? planeLib.shellPlaneSearch(boxAll(bi).filter((q) => q.value >= numericCutoff), numericSearchRadius, { allPts: boxAll(bi) }) : null));
        const planes = planes0.map((pl) => (pl?.trend ? pl : null));
        // TASKS.csv #3673 — the envelope's search per drilled area: the plane of its composites at the cut-off with ranges in sample spacings
        // (lib/viewer/shellEnvelope.js ENVELOPE_RANGES); an area with too few of them, a sphere of the middle range
        const envS = gsSampleSpacing > 0 ? gsSampleSpacing : gsSpacing;
        const atOfBox = (bi) => gridBoxes[bi].idx.map((k) => gridPoints[k]).filter((q) => q.value >= numericCutoff);
        const envSearch0 = anyEnv ? gridBoxes.map((b, bi) => (envBox[bi] ? envLib.envelopeSearch(atOfBox(bi), envS, { allPts: boxAll(bi) }) : null)) : null; // allPts: #3782
        const envSearch = envSearch0 ? envSearch0.map((e) => (e?.trend ? e : null)) : null;
        // #3580 (a) — one run per box, in turn, the progress shared by their blocks; a kriging variogram fitted in the first (every sample) is
        // given to the others, so all use the same one
        const grids = [], boxN = gridBoxes.map((b) => boxBlocks(b.bounds, cs)), boxTotal = boxN.reduce((s, x) => s + x, 0);
        // TASKS.csv #3876 (#3785) — a body only one hole's composites at the cut-off hold is kept within half the hole spacing of them (the distance at
        // which a neighbouring hole takes over), never under 1.5 cells (its own node stays) nor beyond the search; the worker path only (no warp)
        const oneHoleReach = workerPost && gsSpacing > 0 ? Math.round(Math.min(searchInGrid, Math.max(gsSpacing / 2, 1.5 * ((g) => Math.max(g.dx, g.dy, g.dz))(cellOf(cs))))) : 0;
        // TASKS.csv #5852 — an area with no plane (the drilling's own shape, too few composites, a structural trend, a flat search, a log) is kept within one hole
        // spacing of its composites at the cut-off, falling to their usual run as the spacing nears the search radius, never under 1.5 cells (lib/viewer/shellReach.js); an envelope (Smooth) too, since Matt's yes of 2026-12-26
        const gsBy = reachLib.reachMeasure(points, numericCutoff, { spacingM: gsSampleSpacing, searchM: numericSearchRadius, warped: anisotropy.enabled ? { points: gridPoints, searchM: searchInGrid, shortest: anisotropy.flat ? 1 : gsScl.major / Math.max(gsScl.major, gsScl.semiMajor, gsScl.minor) } : null });
        for (const pl of planes) if (pl) pl.reachM = reachLib.planeReachM(pl, gsBy, Math.max(cs, cz ?? cs)); // what its notice and its record say too
        const gsReach = reachLib.shellReachM(gsBy.limM, anisotropy.enabled && !anisotropy.flat ? cs / Math.min(gsScl.major, gsScl.semiMajor, gsScl.minor) : Math.max(cs, cz ?? cs));
        const gsLimitedAreas = gsReach > 0 ? planes.filter((pl, bi) => (!pl || gsBy.share === 1) && (envBox[bi] || gsReach < effectiveRadius)).length : 0, gsLimited = gsLimitedAreas > 0; // said and recorded when the search is the wider
        const reachOf = (bi) => { const pts = atOfBox(bi).map((q) => ({ x: q.x, y: q.y, z: q.z })), pl = planes[bi];
          if (pl && gsBy.share) return reachLib.planeReach(pts, pl, pl.reachM);
          return pl ? { points: pts, basis: pl.basis, scales: pl.scales, limM: pl.majorM * pl.reachShare } : reachLib.sphereReach(pts, gsReach, anisotropy.enabled ? { basis: gsBasis, scales: gsScl } : null); };
        for (let bi = 0, before = 0; bi < gridBoxes.length; before += boxN[bi], bi++) {
        const post = workerPost ? { keepCells: true /* #3932 batch 3: the shell's cells, for add_grade_shell_blocks */, iso: envBox[bi] ? envIso : numericCutoff, closeOutside: envBox[bi] ? true /* #3673: an envelope is closed */ : !!numericCloseShell, ground: gsGround ? await shellPostLib.groundColumns(gsGroundAt, gridBoxes[bi].bounds, cellOf(cs)) : null,
          inShellPoints: envBox[bi] ? atOfBox(bi).map((q) => ({ x: q.x, y: q.y, z: q.z, value: 1 })) : gridBoxes[bi].idx.map((k) => gridPoints[k]).filter((q) => q.value >= numericCutoff), farPoints: gsSpacing > 0 ? points : null, farDist: gsSpacing, // #3580 (b)
          bodies: { runPoints: boxAll(bi).map((q) => ({ x: q.x, y: q.y, z: q.z, value: q.value, hole_id: q.hole_id, from: q.from, to: q.to })), atPoints: atOfBox(bi).map((q) => ({ x: q.x, y: q.y, z: q.z, hole_id: q.hole_id })), cutoff: numericCutoff, farDist: gsSpacing, dropEmpty: true, oneHoleReachM: oneHoleReach }, // #3785; oneHoleReachM: #3876; dropEmpty: #5852
          reach: reachOf(bi), // #3655; #5852
          ...(envBox[bi] ? { envelope: { clean: { keepPoints: atOfBox(bi).map((q) => ({ x: q.x, y: q.y, z: q.z, hole_id: q.hole_id })) }, targetTriangles: envLib.ENVELOPE_TARGET_TRIANGLES, smooth: { iterations: 10 },
            gradePoints: gridBoxes[bi].idx.map((k) => { const q = gridPoints[k]; return { x: q.x, y: q.y, z: q.z, value: q.value, length: q.length }; }), cutoff: numericCutoff } } : {}) } : null; // #3673
        const g = await runEstimation("dense", envBox[bi] ? indPoints : estPoints, { // #3673: an envelope area's indicators
          ...(post ? { post } : {}),
          bounds: gridBoxes[bi].bounds, cellSize: cellOf(cs), method: numericMethod, // cellOf: #3062
          searchRadius: envBox[bi] ? envSearch[bi]?.majorM ?? envLib.ENVELOPE_RANGES.semi * envS : planes[bi] ? planes[bi].majorM : searchInGrid, minSamples: 1, maxSamples: envBox[bi] ? envLib.ENVELOPE_MAX_SAMPLES : 16, // #656; #3673
          ...(envSearch?.[bi] ? { trend: { basis: envSearch[bi].basis, scales: envSearch[bi].scales } } : planes[bi] ? { trend: { basis: planes[bi].basis, scales: planes[bi].scales } } : {}), // #3655 — the ellipsoid along the plane, on the real grid; #3673 the envelope's
          minHoles: envBox[bi] ? 1 : Math.max(1, numericMinHoles), // TASKS.csv #258; #3673: an envelope closes between holes, any one informs it
          support: true, // TASKS.csv #91/#92 — classify every grid node so the shell can be coloured by it
          maxBlocks: blockBudget, // TASKS.csv #625
          // TASKS.csv #1015 — an entered variogram (all three numbers), else fitted at run time. The range is entered in metres
          // along the trend's major axis, as reported (#935); the samples sit in the volume-keeping warp, where that is
          // range x scales.major
          ...(numericMethod === "ok" && grids[0]?.variogram && !planes.some(Boolean) ? { variogram: grids[0].variogram } /* #3580 (a): the first box's, for every box (#3655: not across planes, each fitted in its own frame) */
            : numericMethod === "ok" && numericVariogram && ["nugget", "sill", "range"].every((k) => numericVariogram[k] !== "" && Number.isFinite(Number(numericVariogram[k])))
            ? { variogram: { model: numericVariogram.model || "spherical", nugget: Number(numericVariogram.nugget), sill: Number(numericVariogram.sill), range: Number(numericVariogram.range) * (anisotropy.enabled ? gsScl.major : 1) } }
            : numericMethod === "ok" ? { variogram: { model: numericVariogram?.model || "spherical" } } : {}),
        }, { signal: ac.signal, onProgress: (f) => ownTask(taskLabel).set(20 + (60 * (before + f * boxN[bi])) / boxTotal, () => ac.abort()) });
        if (logInfo) unlogGrid(g); // #1741 — back to data units: the iso-surface at the cutoff is unchanged, each node a geometric mean
        grids.push(g);
        }
        if (!(await landed(job))) { ownTask(taskLabel).clear(); setNumericBusy(false); return; } // TASKS.csv #3953 — its notices and shell in its own project
        // #3580 (a) — `grid`: the largest box's (its cell, its dimensions in the notice, its variogram); gridSum: the counts over every box
        const grid = grids[0];
        const gridSum = { estimated: 0, skipped: 0, singleHoleCells: 0, supportCounts: grid.supportCounts ? {} : null, okCounts: grid.okCounts ? {} : null /* #4112 */ };
        for (const g of grids) {
          gridSum.estimated += g.estimated || 0; gridSum.skipped += g.skipped || 0; gridSum.singleHoleCells += g.singleHoleCells || 0;
          if (gridSum.supportCounts && g.supportCounts) for (const [k, v] of Object.entries(g.supportCounts)) gridSum.supportCounts[k] = (gridSum.supportCounts[k] || 0) + (Number(v) || 0);
          if (gridSum.okCounts && g.okCounts) for (const [k, v] of Object.entries(g.okCounts)) gridSum.okCounts[k] = (gridSum.okCounts[k] || 0) + (Number(v) || 0); // #4112
        }
        // TASKS.csv #935 — kriging with a trend runs in the volume-keeping warp, so the variogram is fitted (and its range
        // read) in units where 1 m along the major axis is scales.major m: a 115 m range along the trend printed as "70 m"
        // at 3:2:1. The warp is a uniform rescaling of the block model's (trendSearchScales: major = 1), so the weights are
        // the block model's; only the reported range was in the wrong unit. It is reported, and saved, in metres along
        // the trend's major axis, as the block model reports it.
        const gsVariogram = grid.variogram && anisotropy.enabled ? { ...grid.variogram, range: grid.variogram.range / gsScl.major, rangeAlong: "the trend's major axis (m)" } : grid.variogram;
        if (!gridSum.estimated) throw new Error(numericMinHoles > 1
          ? tr("No grid cell had samples from at least {numericMinHoles} distinct holes within the search radius — widen the search, or lower \"Min holes\".", { numericMinHoles })
          : tr("No grid cell had a sample within the search radius — widen it."));
        // TASKS.csv #803 — Matt: "I can't get my grade shell block model to end at surface, it's going above surface".
        // The grid is padded around the samples, so near the surface it reached into the air; with "Cut at topography"
        // on, the field is intersected with "below the terrain" and the shell closes on the ground (still watertight).
        const gsRealOf = anisotropy.enabled ? ((u) => (q) => anisoWarpPoint(q, gsCenter, gsBasis, u))(invScales(gsScl)) : null;
        // #3580 (a) — each box cut on its own; gsCap.capped: over all of them. #3580 (b): done in the worker when g.post came back
        const posts = grids.map((g) => g.post || null), viaWorker = posts.every(Boolean);
        // #5852 — the window's path (a trend, a log) takes the same limit and drops the same bodies
        const [{ reachCutField }, { dropEmptyBodies }] = viaWorker ? [{}, {}] : await Promise.all([import("../../lib/viewer/shellPlane.js"), import("../../lib/viewer/shellBodies.js")]);
        const within = viaWorker ? null : grids.map((g, gi) => { const lim = reachOf(gi); return lim ? { ...g, values: reachCutField(g.values, g, numericCutoff, lim).values } : g; });
        const gsCaps = viaWorker ? null : within.map((g) => groundCappedGrid(g, numericCutoff, gsGroundAt, gsRealOf)); // these grids are in world coordinates
        gsCaps?.forEach((c, gi) => { c.removed = dropEmptyBodies(c.values, grids[gi], numericCutoff, atOfBox(gi)); c.values = c.removed.values; });
        const gsRemoved = grids.reduce((t, g, gi) => { const r = viaWorker ? posts[gi].bodies?.removed : gsCaps[gi].removed; if (r) { t.bodies += r.bodies; t.volumeM3 += r.nodes * g.cellSize.dx * g.cellSize.dy * g.cellSize.dz; } return t; }, { bodies: 0, volumeM3: 0 });
        const gsCap = { capped: viaWorker ? posts.reduce((t, q) => t + q.capped, 0) : gsCaps.reduce((t, c) => t + c.capped, 0) };
        if (gsLift?.lifted) setNotices((p) => [...p, notice("The collar surface ran below {n} of the samples \"{label}\" was built from (rock the holes went through, in steep ground between collars): the cut was raised over them, so they stay in it. A terrain (Maps > Terrain) gives the real ground.", { n: gsLift.lifted.toLocaleString(), label })]);
        if (gsCap.capped && gsGround?.kind === "collars") setNotices((p) => [...p, notice("No terrain loaded: \"{label}\" is cut at the ground interpolated between {n} collars. Load one in Maps > Terrain.", { label, n: gsG.collars })]); // #2634
        // #3580 (a) — the iso-surface of each box, as one mesh (parts: each box's vertices, for the support colours)
        const mc = (await import("../../lib/viewer/shellBoxes.js")).mergeMeshes(viaWorker ? posts.map((q) => shellPostLib.meshOfPost(q)) : grids.map((g, gi) => marchingCubes(gsCaps[gi].values, g.nx, g.ny, g.nz, numericCutoff, {
          origin: g.origin, spacing: g.cellSize, noData: numericCloseShell ? "outside" : "skip",
        })));
        // TASKS.csv #2063 (review #2013, Woodjam) — say what the run found and what removed it: with Min holes 2 at a 50 m search on holes
        // 67-360 m apart no block round the 132 composites above 3000 ppm saw two holes, and the message blamed the cutoff, the radius and
        // a cell size the block budget had just chosen
        if (!mc.faces.length) {
          let hi = -Infinity; if (viaWorker) { for (const q of posts) if (q.hi > hi) hi = q.hi; } else for (const g of grids) for (const v of g.values) if (Number.isFinite(v) && v > hi) hi = v;
          const mh = Math.max(1, numericMinHoles), r = Math.round(effectiveRadius);
          const facts = " " + tr("{above} composite(s) are at or above the cut-off; {e} grid cell(s) were estimated, the highest at {hi} {unit}.", { above, e: gridSum.estimated.toLocaleString(), hi: Number.isFinite(hi) ? +hi.toPrecision(3) : "—", unit: unitL });
          // #2063 — cells above the cutoff with no estimated neighbour: the surface has nothing to close against (Woodjam: 36 cells, the highest 8,330 ppm)
          const isolated = hi >= numericCutoff && !numericCloseShell;
          const advice = " " + (isolated && !gsRemoved.bodies /* #5852: a body with none of the composites was removed; smaller cells hold them */ ? tr("The cells at or above the cut-off have no estimated neighbours to close a surface against: tick \"Close at the search radius\" (its volume is then an assumption), widen the search{v}.", { v: mh > 1 ? tr(", or lower Min holes from {k} to 1", { k: mh }) : "" })
            : mh > 1
            ? tr("Try Min holes 1 (one hole's grade, flagged in the result) or a wider search: with Min holes {k} a cell needs {k} holes within {r} m, so blocks around widely spaced high composites go unestimated.", { k: mh, r })
            : cellRefit ? tr("Try a lower cut-off or a larger search radius.") : tr("Try a lower cut-off, a larger search radius, or a smaller cell size."));
          throw new Error((gsRemoved.bodies || isolated ? tr("No {symbol} shell at {numericCutoff} {unit}: the grid has no surface to extract.", { symbol, numericCutoff, unit: unitL }) : tr("The interpolated {symbol} grid never crosses {numericCutoff} {unit} — no shell to extract.", { symbol, numericCutoff, unit: unitL })) + facts + advice);
        }
        // TASKS.csv #1735 (review #1645, Copley) — are the composites at/above the cutoff INSIDE the shell built to show them? With
        // Min holes 2 on holes 100-1,350 m apart, the blocks round the only Cu intercept had one hole and were not estimated, so
        // the "Cu > 1000 ppm" shell closed where two holes converge, 90-110 m away, and held no composite at all.
        // #3580 (a) — each box's own samples against its own grid (a sample is looked up at its nearest node, clamped into the grid)
        const inShell = { above: 0, inside: 0, outside: 0, noData: 0 };
        grids.forEach((g, gi) => { const r = viaWorker ? posts[gi].inShell : samplesInsideShell(gridBoxes[gi].idx.map((k) => gridPoints[k]), g, gsCaps[gi].values, numericCutoff); for (const k in inShell) inShell[k] += r[k]; });
        // TASKS.csv #2757 — the shell's share more than one hole spacing from every sample (real frame), as the unit body says it
        // TASKS.csv #3286 (2) — the spacing Estimation and this pane's search say (holeSpacingSummary: the typical distance from a site to the next);
        // the halo rule's own spacing gave 160 m beside Estimation's 200 m for the same 14 holes
        // #3580 (a) — over every box: the far share of all the inside nodes
        const gsBeyond = gsSpacing > 0 ? await (async () => {
          const { farFromSamples } = await import("../../lib/haloSupport.js"), toReal = anisotropy.enabled ? (q) => anisoWarpPoint(q, gsCenter, gsBasis, invScales(gsScl)) : null;
          let inside = 0, far = 0;
          grids.forEach((g, gi) => { const r = viaWorker ? posts[gi].far : farFromSamples(gsCaps[gi].values, g.nx, g.ny, g.nz, g.origin, g.cellSize, numericCutoff, points, gsSpacing, { toReal }); inside += r?.inside || 0; far += r?.far || 0; });
          return { inside, far, share: inside ? far / inside : 0, dist: gsSpacing };
        })() : null;

        const o = originRef.current;
        const pos = new Float32Array(mc.vertices.length * 3);
        const gsUnwarp = anisotropy.enabled ? invScales(gsScl) : null; // TASKS.csv #273 — undo the warp above
        mc.vertices.forEach((v, i) => {
          const [wx, wy, wz] = anisotropy.enabled
            ? (() => { const u = anisoWarpPoint({ x: v[0], y: v[1], z: v[2] }, gsCenter, gsBasis, gsUnwarp); return [u.x, u.y, u.z]; })()
            : v;
          pos[i * 3] = wx - o.x; pos[i * 3 + 1] = wz - o.z; pos[i * 3 + 2] = -(wy - o.y);
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setIndex(mc.faces.flat());
        geo.computeVertexNormals();
        // TASKS.csv #91 — per-vertex data-support colour, computed here and cached on the geometry as a
        // standard "color" attribute so the sidebar toggle is a one-line material flip rather than a
        // second interpolation pass. Every marching-cubes vertex lies on a grid EDGE, so it is looked up
        // at the nearest grid node — the same lattice the value it sits on came from, in the same
        // (possibly anisotropy-warped) space, since this runs on the pre-unwarp vertex `v`.
        // Green = interpolated (bracketed by composites from >= 2 holes), amber = extrapolated (a real
        // estimate, but all the informing data lies to one side), red = unsupported.
        const supColors = new Float32Array(mc.vertices.length * 3);
        const surfCounts = { interpolated: 0, extrapolated: 0, unsupported: 0 };
        if (viaWorker || grids.every((g) => g.supportCode)) {
          const rgb = {};
          Object.entries(SUPPORT_COLORS).forEach(([k, hex]) => { const c = new THREE.Color(hex); rgb[k] = [c.r, c.g, c.b]; });
          const clampI = (n, hi) => (n < 0 ? 0 : n > hi ? hi : n);
          const NAMES = ["unsupported", "extrapolated", "interpolated"];
          for (const part of mc.parts) { // #3580 (a) — each box's vertices in its own grid
            const grid = grids[part.gi];
            for (let i = part.start; i < part.end; i++) {
              const v = mc.vertices[i];
              let code; // #3580 (b): the worker looked each vertex up already
              if (viaWorker) code = posts[part.gi].vertexSupport[i - part.start];
              else {
                const gx = clampI(Math.round((v[0] - grid.origin.x) / grid.cellSize.dx), grid.nx - 1);
                const gy = clampI(Math.round((v[1] - grid.origin.y) / grid.cellSize.dy), grid.ny - 1);
                const gz = clampI(Math.round((v[2] - grid.origin.z) / grid.cellSize.dz), grid.nz - 1);
                code = grid.supportCode[gx + grid.nx * (gy + grid.ny * gz)];
              }
              const name = NAMES[code] || "unsupported";
              surfCounts[name]++;
              const c = rgb[name];
              supColors[i * 3] = c[0]; supColors[i * 3 + 1] = c[1]; supColors[i * 3 + 2] = c[2];
            }
          }
          geo.setAttribute("color", new THREE.BufferAttribute(supColors, 3));
        }
        const mat = new THREE.MeshLambertMaterial({ color: newShellColour(Object.values(implicitMeshesRef.current).map((m) => m?.material?.color?.getHex?.()), nextShellColour) /* #5536; #5706: pale neutral with one element shown */, side: THREE.DoubleSide, transparent: true, opacity: 0.45 /* #5706: the holes inside it show */ });
        const mesh = new THREE.Mesh(geo, mat);
        const vol = computeMeshVolume(geo);
        // TASKS.csv #257 - record HOW this shell closed. "artificial" means part of its boundary is the
        // search-radius wall (marching cubes placed vertices on no-data edges), not a grade boundary:
        // the enclosed volume is then a function of the search radius, not only of the data (volume
        // scales roughly as R^3 - 25 m radius gave 67,750 m3 on one sample point, 100 m gave 4,188,833).
        // The UI must not report that as a measured volume, and the old !watertight-only caution never
        // fired for it because an artificially closed shell IS watertight.
        const closure = (numericCloseShell || anyEnv) && mc.closingVertices > 0 ? "artificial" : "natural"; // envSearch: #3673, closed at the estimate's edge
        // TASKS.csv #270 (LOW-2) - mean interpolated grade of the cells the shell encloses. Without it
        // the only grade a user has to pair with the tonnage is the CUTOFF, which is exactly how
        // "X tonnes at Y g/t" gets quoted wrong. Cells are equal volume, so a plain mean over the
        // at/above-cutoff cells IS the volume-weighted mean.
        // TASKS.csv #1100 — with "cut at topography" the shell is drawn from the capped copy (#803): a node counts only when
        // it is inside the shell after the cap too (nodes in the air left out), at its own interpolated grade
        // #3580 (a) — one mean over every box's inside nodes
        const meanParts = viaWorker ? posts.map((q) => ({ sum: q.sum, n: q.n })) : grids.map((g, gi) => sumInsideShell(g.values, gsCaps[gi].values, numericCutoff));
        const meanN = meanParts.reduce((t, m) => t + m.n, 0);
        // TASKS.csv #3673 — an envelope's field is a probability: its grade inside is the composites' (length-weighted), with their median and share at the cut-off
        const envGrades = anyEnv && viaWorker ? (() => {
          const all = [], g = { n: 0, sum: 0, w: 0, atCut: 0 };
          for (const q of posts) { const e = q.envelope?.grades; if (!e) continue; g.n += e.n; g.sum += e.sum; g.w += e.w; g.atCut += e.atCut; for (const v of e.values) all.push(v); }
          all.sort((a, b) => a - b);
          return { ...g, median: all.length ? all[Math.floor(all.length / 2)] : null };
        })() : null;
        const tightMean = (() => { let su = 0, nn = 0; meanParts.forEach((m, i) => { if (!envBox[i]) { su += m.sum; nn += m.n; } }); return nn > 0 ? su / nn : null; })();
        const meanGradeInShell = anyEnv && envBox.every(Boolean) ? (envGrades?.w > 0 ? envGrades.sum / envGrades.w : null) : anyEnv ? null /* mixed: said per kind in the record */ : meanN > 0 ? meanParts.reduce((t, m) => t + m.sum, 0) / meanN : null;
        // TASKS.csv #3785 — the shell against its runs at the cut-off: along the holes, far from the composites at the cut-off, and the bodies one hole holds
        let alongHoles = null;
        if (viaWorker && posts.every((q) => q.bodies)) {
          const { medianOf } = await import("../../lib/viewer/shellBodies.js");
          const B = posts.map((q) => q.bodies), cellV = (gi) => grids[gi].cellSize.dx * grids[gi].cellSize.dy * grids[gi].cellSize.dz;
          const inMed = medianOf(B.map((b) => b.runs.insideRuns)), atMed = medianOf(B.map((b) => b.runs.atRuns));
          const ni = B.reduce((s, b) => s + b.runs.insideRuns.length, 0), na = B.reduce((s, b) => s + b.runs.atRuns.length, 0);
          if (inMed != null && atMed != null) {
            const vol = B.reduce((s, b, gi) => s + b.parts.nodes * cellV(gi), 0), oneV = B.reduce((s, b, gi) => s + b.parts.oneHole.nodes * cellV(gi), 0), oneK = B.reduce((s, b) => s + b.parts.oneHole.bodies, 0);
            const big = B.map((b, gi) => (b.parts.largestOneHole ? { v: b.parts.largestOneHole.nodes * cellV(gi), hole: b.parts.largestOneHole.hole } : null)).filter(Boolean).sort((x, y) => y.v - x.v)[0];
            const fi = B.reduce((s, b) => s + (b.farAt?.inside || 0), 0), ff = B.reduce((s, b) => s + (b.farAt?.far || 0), 0);
            const oneShare = vol > 0 ? oneV / vol : 0, r0 = (v) => (v >= 10 ? Math.round(v) : +v.toPrecision(2));
            const one = oneK && oneShare >= 0.01 ? tr(big?.hole != null ? " {p}% of its volume ({v} m³) is {k} bodies whose composites at the cut-off come from one hole (or none); the largest, {lv} m³, from {hole}." : " {p}% of its volume ({v} m³) is {k} bodies whose composites at the cut-off come from one hole (or none); the largest, {lv} m³, holds none.", { p: Math.round(100 * oneShare), v: fig(roundVolume(oneV).toLocaleString()), k: oneK, lv: fig(roundVolume(big?.v || 0).toLocaleString()), hole: big?.hole ?? "" }) : "";
            const far = fi > 0 && gsSpacing > 0 ? tr(" {p}% of its volume lies more than one sample spacing ({s} m) from every composite at the cut-off.", { p: Math.round((100 * ff) / fi), s: Math.round(gsSpacing) }) : "";
            // TASKS.csv #3876 (#3816 / #3785) — and the cell that would follow them: about the run, never under the composite length, with its cost
            const propose = atMed < cs ? Math.max(numericUseComposites ? Number(numericCompositeLength) || 0 : 0, niceNumber(atMed) || 0) : 0;
            const cell = atMed < cs ? tr(" At {cs} m cells against {at} m runs at the cut-off, the shell cannot be much thinner than a cell or two. A Cell size of about {p} m (this pane) would follow the runs, with about {k} times as many cells.", { cs, at: r0(atMed), p: propose, k: Math.max(1, Math.round((cs / propose) ** 3)) }) : "";
            // TASKS.csv #3876 (#3785) — what the one-hole reach took off
            const trimN = B.reduce((s, b, gi) => s + (b.trim?.nodes || 0) * cellV(gi), 0), trimK = B.reduce((s, b) => s + (b.trim?.bodies || 0), 0);
            const trimmed = trimK ? (trimK === 1 ? tr(" One body that only one hole's composites at the cut-off hold was kept within {r} m of them (half the hole spacing): {v} m³ less.", { r: oneHoleReach, v: fig(roundVolume(trimN).toLocaleString()) }) : tr(" {k} bodies that only one hole's composites at the cut-off hold were kept within {r} m of them (half the hole spacing): {v} m³ less.", { k: trimK, r: oneHoleReach, v: fig(roundVolume(trimN).toLocaleString()) })) : "";
            const loud = inMed >= 3 * atMed || oneShare >= 0.25;
            setNotices((p) => [...p, { ...notice("\"{label}\" along the holes: it runs {inside} m at a time (the median of {ni} crossings) where the composites at or above {cutoff} {unit} run {at} m (the median of {na} runs): {mIn} m of core inside it for {mAt} m at the cut-off.{far}{one}{trimmed}{cell}", { trimmed, label, inside: r0(inMed), ni: ni.toLocaleString(), cutoff: numericCutoff, unit: unitL, at: r0(atMed), na: na.toLocaleString(), mIn: Math.round(B.reduce((s, b) => s + b.runs.insideM, 0)).toLocaleString(), mAt: Math.round(B.reduce((s, b) => s + b.runs.atM, 0)).toLocaleString(), far, one, cell }), level: loud ? "warn" : "info" }]);
            alongHoles = { insideRunMedianM: r0(inMed), atCutoffRunMedianM: r0(atMed), insideM: Math.round(B.reduce((s, b) => s + b.runs.insideM, 0)), atCutoffM: Math.round(B.reduce((s, b) => s + b.runs.atM, 0)), farFromAtCutoffShare: fi > 0 ? +(ff / fi).toFixed(3) : null, oneHoleBodies: oneK, oneHoleVolumeShare: +oneShare.toFixed(3), ...(oneHoleReach > 0 ? { oneHoleReachM: oneHoleReach, oneHoleTrimmed: { bodies: trimK, volumeM3: roundVolume(trimN) } } : {}) }; // project data: English; oneHole*: #3876
          }
        }
        // TASKS.csv #270 (LOW-3) / #269 - the parameter block that produced this surface, kept ON the
        // surface so the panel can show it and every export can stamp it. A tonnage with no record of
        // the cutoff/method/radius/cell size/closure mode behind it can't be reproduced or audited.
        const params = {
          tool: "numeric grade shell", ...(numSrc ? {} : { assayStamp: assayStamp(assays) }) /* #3686 — the assays it read: 'assays changed' when they are replaced (a log source is not the assays) */, element: symbol, unit, cutoff: numericCutoff,
          method: numericMethod, searchRadiusM: effectiveRadius,
          searchRadiusWasUnlimited: !(numericSearchRadius > 0),
          ...(closure === "artificial" && !anyEnv ? { wallShare: +(mc.closingVertices / Math.max(1, mc.vertices.length)).toFixed(3), ...(mc.area > 0 ? { wallAreaShare: +(mc.wallArea / mc.area).toFixed(3) } : {}) } : {}), // TASKS.csv #4257 — the share of its vertices, and of its area, on the search-radius wall (lib/paneSteps.js volumeWithheld)
          ...(shellEllipsoidM ? { searchEllipsoidM: shellEllipsoidM } : {}), // #656 — semi-axes along the trend's axes
          cellSizeM: cs, ...(cz || anisotropy.flat ? { cellM: [cs, cs, cz ?? cs], ...(anisotropy.flat ? { flatSearch: { acrossM: numericSearchRadius, verticalM: Number(numericFlatReach) } } : {}) } : {}), // #3062
          ...(anisotropy.enabled && !anisotropy.flat ? { cellAlongTrendM: trendCellM(anisotropy.trend, cs).map((v) => Math.round(v * 10) / 10), cellSizeIs: "the cubic cell in the trend's volume-keeping frame; cellAlongTrendM is its size along the trend's long, intermediate and short axes" } : {}), paddingM: pad, closure, cutAtTopography: gsCap.capped ? `${gsGround?.name || "terrain"}: ${gsCap.capped} grid node(s) above or just below the ground capped` : false,
          composited: numericUseComposites, compositeLengthM: numericUseComposites ? numericCompositeLength : null,
          minCoverage: numericUseComposites ? numericMinCoverage : null, // TASKS.csv #262
          capValue: Number.isFinite(numericCapValue) && numericCapValue > 0 ? numericCapValue : null,
          minHoles: Math.max(1, numericMinHoles), includeQAQC: numericIncludeQAQC, ...(unsParams || {}), // #2417
          // TASKS.csv #273 — the shared controls this tool now honours, recorded like every other param.
          anisotropy: anisotropy.enabled ? anisotropy.params : null,
          shellMode: anyEnv ? (envBox.every(Boolean) ? "envelope" : "envelope and tight") : "tight", shellModeChoice: shellPref, // TASKS.csv #3673
          ...(envLib && workerPost ? { shellByArea: boxChoice.map((c, i) => ({ mode: c.mode, shareAtCutoff: c.share == null ? null : +c.share.toFixed(3), composites: gridBoxes[i].idx.length, ...(c.fragmentation ? { zoneM: +c.fragmentation.zoneM.toFixed(1), runM: +c.fragmentation.runM.toFixed(1), fragmentation: +c.fragmentation.ratio.toFixed(2) } : {}) })) } : {}),
          ...(anyEnv && !envBox.every(Boolean) && tightMean != null ? { meanGradeInTightAreas: tightMean } : {}),
          ...(anyEnv ? { envelope: { probability: envIso, indicatorAt: numericCutoff, rangesInSpacings: envLib.ENVELOPE_RANGES, sampleSpacingM: Math.round(envS * 10) / 10, maxSamples: envLib.ENVELOPE_MAX_SAMPLES,
            areas: envSearch.map((e) => (e ? { dip: +e.trend.dip.toFixed(1), dipAzimuth: +e.trend.dipAzimuth.toFixed(1), pitch: e.trend.pitch, ellipsoidM: e.axesM, composites: e.n, holes: e.holes } : null)),
            clean: posts.reduce((t, q) => { const cl = q?.envelope?.clean; if (cl) { t.partsDropped += cl.dropped; t.voidsFilled += cl.voids; } return t; }, { partsDropped: 0, voidsFilled: 0 }),
            coarsen: posts.reduce((m, q) => Math.max(m, q?.envelope?.coarsen || 1), 1), trianglesBeforeCoarsening: posts.reduce((t, q) => t + (q?.envelope?.trianglesFine || 0), 0), smoothing: "Taubin, 10 iterations",
            compositesInside: envGrades ? { n: envGrades.n, medianGrade: envGrades.median, shareAtCutoff: envGrades.n ? +(envGrades.atCut / envGrades.n).toFixed(3) : null } : null } } : {}),
          // TASKS.csv #3655 — the plane each drilled area was searched along (null: the sphere), and the reach the shell was kept within
          ...(planes.some(Boolean) ? { searchPlanes: planes.map((pl) => (pl ? { dip: +pl.trend.dip.toFixed(1), dipAzimuth: +pl.trend.dipAzimuth.toFixed(1), pitch: pl.trend.pitch, ratios: pl.trend.ratios, ellipsoidM: pl.axesM, reachM: pl.reachM, composites: pl.n, holes: pl.holes } : null)), searchPlaneNote: "an ellipsoid along the plane of each area's composites at the cut-off, with the volume of the searchRadiusM sphere; the shell kept within reachM of those composites" } : {}),
          // TASKS.csv #5852 — the limit of the areas with no plane, and the bodies removed for holding no composite at the cut-off
          ...(gsLimited ? { reachLimit: { fromCompositesAtCutoffM: +gsReach.toFixed(1), ...(gsBy.spacingM ? { holeSpacingM: +gsBy.spacingM.toFixed(1), ...(gsBy.share ? { towardsM: +gsBy.endM.toFixed(1) } : {}) } : { runAtCutoffM: +gsBy.runM.toFixed(1) }), areas: gsLimitedAreas } } : {}),
          ...(gsRemoved.bodies ? { bodiesRemoved: { bodies: gsRemoved.bodies, volumeM3: roundVolume(gsRemoved.volumeM3), why: "no composite at the cut-off in them" } } : {}),
          domain: gradeDomain ? gradeDomain.name : null,
          modelArea: inArea ? `holes checked in the Holes list (${area.checked} of ${area.all})` : "whole property", // #2059
          samplePoints: points.length, cellsEstimated: gridSum.estimated, ...(gsVariogram ? { variogram: gsVariogram } : {}), // #709; #935 — range in m along the trend
          singleHoleCells: gridSum.singleHoleCells, meanGradeInShell, ...(gridSum.okCounts ? { okCounts: gridSum.okCounts } : {}), // okCounts: #4112 — a kriged shell's negative weights, clamps, fallbacks
          ...(grids.length > 1 ? { drilledAreas: { grids: grids.length, nodes: boxTotal, wholeBoxNodes: boxBlocks(bounds, cs), note: "one grid per drilled cluster: the box round all the samples would have had wholeBoxNodes" } } : {}),
          ...(!envelopeMode ? { gradeAreas: { grids: gridBoxes.length, nodes: boxTotal, drilledNodes: drilledBoxList.reduce((n, b) => n + boxBlocks(b.bounds, cs), 0), note: "the grid only round the composites at or above the cut-off, within the search and the pad of them ; drilledNodes: the drilled clusters' boxes" } } : {}), // #3922
          ...(thinCells && !thinRan ? { thinCells } : {}), // #5521 — the cells its thickness asks for, when it ran at coarser ones
          compositesInShell: inShell, // #1735 — { above, inside, outside, noData }: the at/above-cutoff composites against the shell
          ...(alongHoles ? { alongHoles } : {}), // #3785
          ...(gsBeyond ? { beyondDrilling: { share: +gsBeyond.share.toFixed(3), holeSpacingM: Math.round(gsSpacing), spacingAt: gsSampleSpacing > 0 ? "samples" : "collars" } } : {}), // #2757; spacingAt: #3654 (4)
          // TASKS.csv #91/#92 — grid-wide classification, and the same classification restricted to the
          // shell's own surface. The second is the one that matters for a reported volume: it says what
          // fraction of the BOUNDARY is bracketed by data rather than carried out beyond it.
          supportCounts: gridSum.supportCounts, surfaceSupportCounts: surfCounts,
          generatedAt: new Date().toISOString(),
        };
        if (!(await landed(job))) { ownTask(taskLabel).clear(); setNumericBusy(false); return; } // TASKS.csv #3953 — again, right before the delivery (the imports above take a moment)
        mesh.userData = { tip: `${label}\n${mc.vertices.length} vertices, ${mc.faces.length} faces\n${numericMethod.toUpperCase()} on ${points.length} points, ${anisotropy.enabled ? `cells of about ${trendCellText(trendCellM(anisotropy.trend, cs))} m along the trend` : `${cs} m cells`}${volumeWithheld({ closure, params }) ? "\n(no volume: closed at its search or reach limit)" /* #5540 */ : vol.watertight ? `\n${fig(vol.volumeM3.toLocaleString(undefined, { maximumFractionDigits: 0 }))} m³ enclosed${closure === "artificial" ? " (artificially closed — see panel)" : ""}` : "\n(open shell)"}` };
        implicitGroupRef.current?.add(mesh);
        const id = `impl_${Date.now()}_numeric_${symbol}`;
        implicitMeshesRef.current[id] = mesh;
        setImplicitSurfaces((p) => [...p, { id, name: distinctShellName(label, p.map((x) => x.name), cs), visible: true, vertexCount: mc.vertices.length, faceCount: mc.faces.length, type: "mineralization_envelope", relationships: [], closure, params, surfaceSupportCounts: surfCounts, supportColored: false }]); // surfaceSupportCounts/supportColored: TASKS.csv #91
        // TASKS.csv #3932 batch 3 — this shell's own cells, kept for the session (the last shell only) so add_grade_shell_blocks can add them as a block model;
        // a trend-warped grid is not a block grid (said there), and the window's path (a log) finds them here
        try {
          const spl = !viaWorker && !anisotropy.enabled ? await import("../../lib/viewer/shellPost.js") : null;
          const insideOf = viaWorker ? (gi) => posts[gi].inside : spl ? (gi) => spl.insideCells(gsCaps[gi].values, grids[gi].values, numericCutoff) : null;
          setLastShellCells({ key: job.key, surfaceId: id, name: label, element: symbol, unit, cutoff: numericCutoff, warped: !!anisotropy.enabled,
            boxes: insideOf ? grids.map((g, gi) => { const c = insideOf(gi); return c ? { nx: g.nx, ny: g.ny, nz: g.nz, origin: g.origin, cellSize: g.cellSize, idx: c.idx, value: c.value, envelope: !!envBox[gi] } : null; }).filter(Boolean) : [] });
        } catch { setLastShellCells(null); }
        // TASKS.csv #3673 — the envelope said: what it is, the largest area's plane and ellipsoid, the clean-up, and the composites inside by grade
        // TASKS.csv #3673 — Automatic: which shell each drilled area got and the share of its composites at the cut-off that decided it (the largest areas)
        if (envLib && workerPost && shellPref === "auto") {
          const rows = boxChoice.map((c, i) => ({ ...c, n: gridBoxes[i].idx.length })).filter((r) => r.share != null).sort((x, y) => y.n - x.n);
          const shown = rows.slice(0, 6).map((r) => (r.fragmentation
            ? tr(r.mode === "envelope" ? "{n} composites, {pct} % at or above, zones {z} m of {r} m runs ({k}x): envelope" : "{n} composites, {pct} % at or above, zones {z} m of {r} m runs ({k}x): tight", { n: r.n.toLocaleString(), pct: Math.round(100 * r.share), z: Math.round(r.fragmentation.zoneM), r: Math.round(r.fragmentation.runM), k: +r.fragmentation.ratio.toFixed(1) })
            : tr(r.mode === "envelope" ? "{n} composites, {pct} % at or above: envelope" : "{n} composites, {pct} % at or above: tight", { n: r.n.toLocaleString(), pct: Math.round(100 * r.share) })));
          setNotices((p) => [...p, notice("\"{label}\", Automatic: an envelope where a third or more of a drilled area's composites are at or above {cutoff} {unit} and its zones at the cut-off are broken (along the holes, the zones with half or more of their composites at the cut-off are 3 or more times its runs at it: disseminated grade), the tight shell elsewhere. {list}{more}. Envelope or Tight in the Grade shell pane forces one.", { label, cutoff: numericCutoff, unit: unitL, list: shown.join("; "), more: rows.length > 6 ? tr("; {k} smaller area(s) more", { k: rows.length - 6 }) : "" })]);
        }
        if (anyEnv) {
          const used = envSearch.filter(Boolean).sort((x, y) => y.n - x.n), pl = used[0], P = params.envelope;
          setNotices((p) => [...p, notice("\"{label}\" is an envelope, as a domain is drawn: each composite counts 1 at or above {cutoff} {unit} and 0 below, interpolated {how}, and the surface is where that reaches {iso}, so it keeps the dilution between good intervals. {dropped} small part(s) held by one hole were dropped, {voids} void(s) filled, and the surface smoothed. Inside: {n} composites, median {med} {unit}, {pct} % at or above {cutoff} {unit}. The tight shell, which follows the composites, is a choice in the Grade shell pane.", {
            label, cutoff: numericCutoff, unit: unitL, iso: envIso,
            how: pl ? tr("along the plane of the composites at the cut-off ({dip}° towards {dir}°) within {a} × {b} × {c} m", { dip: Math.round(pl.trend.dip), dir: Math.round(pl.trend.dipAzimuth), a: pl.axesM[0], b: pl.axesM[1], c: pl.axesM[2] }) : tr("within {r} m", { r: Math.round(envLib.ENVELOPE_RANGES.semi * envS) }),
            dropped: P.clean.partsDropped.toLocaleString(), voids: P.clean.voidsFilled.toLocaleString(), n: (P.compositesInside?.n ?? 0).toLocaleString(), med: P.compositesInside?.medianGrade != null ? +P.compositesInside.medianGrade.toPrecision(3) : "—", pct: P.compositesInside?.shareAtCutoff != null ? Math.round(100 * P.compositesInside.shareAtCutoff) : "—" })]);
        }
        // TASKS.csv #3655 — the search said: the plane, the ellipsoid and the reach (the largest area's; the others counted)
        { const used = planes.map((pl, bi) => (pl ? { pl, bi } : null)).filter(Boolean).sort((a, b) => b.pl.n - a.pl.n);
          if (used.length) { const pl = used[0].pl, more = used.length - 1, sphere = planes.filter((q, bi) => !q && !envBox[bi] && !planes0[bi]?.drilling?.drilling && gridBoxes[bi].idx.some((k) => gridPoints[k].value >= numericCutoff)).length; // areas with composites at the cut-off but no plane (#3782: the drilling's planes are said apart)
            setNotices((p) => [...p, notice("\"{label}\" was searched along the plane of its {n} composites at or above {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes): an ellipsoid of {a} × {b} × {c} m, the volume of the {r} m search, and the shell is kept within {ra} × {rb} × {rc} m of them.{more}{sphere} Choose Tight in the Grade shell pane for the sphere.", { label, n: pl.n, cutoff: numericCutoff, unit: unitL, dip: Math.round(pl.trend.dip), dir: Math.round(pl.trend.dipAzimuth), holes: pl.holes, a: pl.axesM[0], b: pl.axesM[1], c: pl.axesM[2], r: numericSearchRadius, ra: pl.reachM[0], rb: pl.reachM[1], rc: pl.reachM[2], more: more ? " " + tr(more === 1 ? "One other drilled area had a plane of its own." : "{k} other drilled areas had planes of their own.", { k: more }) : "", sphere: sphere ? " " + tr(sphere === 1 ? "One area with too few composites at the cut-off for a plane kept the sphere." : "{k} areas with too few composites at the cut-off for a plane kept the sphere.", { k: sphere }) : "" })]);
          } }
        // TASKS.csv #5852 — the reach limit and the bodies removed, said
        if (gsLimited) setNotices((p) => [...p, { ...(gsBy.spacingM ? notice("\"{label}\" is kept within {r} m of its composites at the cut-off.", { label, r: Math.round(gsReach) })
          : notice("\"{label}\": no hole spacing inside the search, so it is kept within {r} m of its composites at the cut-off (usual run down the hole: {t} m).", { label, r: +gsReach.toFixed(1), t: +gsBy.runM.toFixed(1) })), level: "info" }]);
        if (gsRemoved.bodies) setNotices((p) => [...p, { ...notice("\"{label}\": bodies removed for holding no composite at the cut-off: {k} ({v} m³).", { label, k: gsRemoved.bodies.toLocaleString(), v: fig(roundVolume(gsRemoved.volumeM3).toLocaleString()) }), level: "info" }]);
        // TASKS.csv #3782 — the areas whose plane was the shape of the drilling (the largest said, the others counted), and the largest kept plane's test
        { const rej = gridBoxes.map((b, bi) => (planes0[bi]?.drilling?.drilling ? planes0[bi] : envSearch0?.[bi]?.drilling?.drilling ? envSearch0[bi] : null)).filter(Boolean).sort((x, y) => y.n - x.n);
          const dv = (d) => ({ all: d.all.n.toLocaleString(), adip: Math.round(d.all.dip), adir: Math.round(d.all.dipAzimuth), ang: Math.round(d.angleDeg), draw: Math.round(d.drawDeg), k: d.within, h: d.holes });
          if (rej.length) { const q = rej[0], more = rej.length - 1;
            setNotices((p) => [...p, notice("\"{label}\": the plane of the {n} composites at or above {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes) is the shape of the drilling: all {all} composites of the area, grade ignored, lie on {adip}° towards {adir}° ({ang}° away, where random draws of as many land up to {draw}° from it), and {k} of its {h} holes run within 30° of it, so they do not test its dip. That area was searched with the sphere instead.{more} Choose a structural trend for the grade shell (Model settings) to search along a plane.", { label, n: q.n, cutoff: numericCutoff, unit: unitL, dip: Math.round(q.rejected.dip), dir: Math.round(q.rejected.dipAzimuth), holes: q.holes, ...dv(q.drilling), more: more ? " " + tr(more === 1 ? "One other drilled area likewise." : "{k} other drilled areas likewise.", { k: more }) : "" })]); }
          const kept = [...planes, ...(envSearch || [])].filter((x) => x?.drilling).sort((x, y) => y.n - x.n)[0];
          if (kept) setNotices((p) => [...p, { ...notice("\"{label}\": its plane was tested against the drilling and kept: {ang}° from the plane of all {all} composites of the area, grade ignored ({adip}° towards {adir}°; random draws of as many land up to {draw}° from it), and {k} of its {h} holes run within 30° of it.", { label, ...dv(kept.drilling) }), level: "info" }]); }
        // #3580 (a) — said when the grid was split: the nodes it took against the single box's, and the cell that bought
        if (grids.length > 1) setNotices((p) => [...p, { ...notice("\"{label}\" was gridded over its {n} drilled areas only: {nodes} grid nodes at {cs} m instead of the {whole} of one box round all of them.", { label, n: grids.length, nodes: boxTotal.toLocaleString(), cs, whole: boxBlocks(bounds, cs).toLocaleString() }), level: "info" }]);
        setNotices((p) => [...p, notice("Added \"{label}\": {points} ({intervals}{v4}, {dropped} dropped{v5}, {above} at/above cut-off{v6}) → {nx}×{ny}×{nz} grid ({estimated} cells estimated, {skipped} outside the search radius{v7}{v8}) → {vertices} vertices / {faces} faces{v9}. Exploration target volume only — not a Mineral Resource.", { label, points: tr(points.length === 1 ? "{n} sample point" : "{n} sample points", { n: points.length }) /* #1116 */,
          intervals: numericUseComposites ? tr(intervals.length === 1 ? "{n} {len} m composite" : "{n} {len} m composites", { n: intervals.length, len: numericCompositeLength }) : tr(intervals.length === 1 ? "{n} raw interval" : "{n} raw intervals", { n: intervals.length }), v4: rawStats && (rawStats.duplicatesSkipped || rawStats.overlappingRows) ? tr(" after {duplicatesSkipped} exact duplicate(s) left out and {overlappingRows} overlapping row(s) resolved", { duplicatesSkipped: rawStats.duplicatesSkipped, overlappingRows: rawStats.overlappingRows }) : "", dropped, v5: beyondTrace ? tr(" ({beyondTrace} deeper than the hole's trace)", { beyondTrace }) : "", above, v6: clamped ? tr(clamped === 1 ? ", {clamped} negative grade clamped to zero" : ", {clamped} negative grades clamped to zero", { clamped }) : "", nx: grid.nx, ny: grid.ny, nz: grid.nz, estimated: gridSum.estimated.toLocaleString(), skipped: gridSum.skipped.toLocaleString(), v7: gridSum.singleHoleCells ? tr(", {singleHoleCells} informed by only ONE hole", { singleHoleCells: gridSum.singleHoleCells.toLocaleString() }) : "", v8: gsVariogram ? tr("; kriged with a {model} variogram {v}: nugget {v2}, sill {v3}, range {v4} m", { model: gsVariogram.model, v: gsVariogram.fitted ? tr("fitted to the samples") : tr("as entered"), v2: +gsVariogram.nugget.toPrecision(3), v3: +gsVariogram.sill.toPrecision(3), v4: Math.round(gsVariogram.range) }) + (anisotropy.enabled ? tr(" (along the trend \"{name}\")", { name: anisotropy.trend?.name || "" }) : "") : "" /* #935 */, vertices: mc.vertices.length.toLocaleString(), faces: mc.faces.length.toLocaleString(), v9: volumeWithheld({ closure, params }) ? tr(", closed at its limit: no volume") : vol.watertight ? tr(", closed ({volumeM3} m³)", { volumeM3: fig(Number(vol.volumeM3.toPrecision(3)).toLocaleString()) /* TASKS.csv #3082 (7) — 3 significant figures, as the Volume row and the Tonnage (#3284) */ }) : tr(", open ({openEdgeCount} open edges — shell reaches the edge of the estimated region)", { openEdgeCount: vol.openEdgeCount }) })]);
        // TASKS.csv #2223 — the refit above counted the whole box; say how little of it the search reaches, and the budget that keeps the
        // default cell (marching cubes needs every node, so the shell cannot budget on reachable blocks as Estimation does)
        const budgetAdvice = shellBudgetAdvice({ refit: cellRefit, neededAtDefault, estimated: gridSum.estimated, skipped: gridSum.skipped, budget: blockBudget, budgets: shellBudgets /* #3581 — those that fit here */ });
        if (budgetAdvice) setNotices((p) => [...p, { ...notice(budgetAdvice.budget
          ? "Only {p}% of the grid lies within the search radius of a sample, but the iso-surface needs every node of the box, so the block budget counts the empty part too (Estimation counts only reachable blocks). A {b}-block budget ({cost}) keeps the default {cs} m cells here."
          : "Only {p}% of the grid lies within the search radius of a sample, but the iso-surface needs every node of the box, so the block budget counts the empty part too (Estimation counts only reachable blocks). The default {cs} m cells need {n} blocks here, over the largest budget.",
        { p: sharePct(budgetAdvice.pct), b: budgetAdvice.budget?.toLocaleString(), cost: budgetAdvice.budget ? tr(gradeShellBudgetNote(budgetAdvice.budget)) : "", cs: wantCell, n: budgetAdvice.needed.toLocaleString() }), level: "info" }]);
        // TASKS.csv #2882 — the advice offered in the pane too, as a button (the over-budget hint's way, #625): that budget and the default cell
        if (cellBySpacing && !thinRan && !cellRefit) setNotices((p) => [...p, { ...notice("Cells {c} m: the holes are {s} m apart.", { c: cs, s: Math.round(gsSampleSpacing) }), level: "info" }]); // #5852
        if (thinRan) { setNotices((p) => [...p, { ...notice("Cells {c} m: the body above the cut-off is about {t} m thick.", { c: cz == null ? trendCellText(trendCellM(anisotropy.trend, cs)) : `${cs} × ${cs} × ${cz}`, t: thinCells.thickM }), level: "info" }]); } // #5521
        if (budgetAdvice?.budget || (cellRefit && !cellBySpacing)) setNumericBudgetHint?.({ ...(budgetAdvice?.budget ? { advice: true, budget: budgetAdvice.budget, cell: NUMERIC_CELL_DEFAULT } : {}), ...(cellRefit && !cellBySpacing /* #5852: said in the refit's notice */ ? { ranAt: cs, ranBudget: blockBudget } : {}) }); // ranAt: #3651
        if (gsBeyond && gsBeyond.inside && gsBeyond.share >= 0.05) setNotices((p) => [...p, (gsBeyond.share >= 0.5 ? errorNotice : notice)(tr("\"{label}\": {p}% of its volume is over one sample spacing ({s} m) from any sample, so its shape there comes from the search and the cells, not assayed rock.", { label, p: Math.round(gsBeyond.share * 100), s: Math.round(gsSpacing) }))]); // #2757
        // #2059 — which holes it was modelled from, when not all of them
        if (inArea && area.checked < area.all) setNotices((p) => [...p, notice("\"{label}\" was modelled from the {n} hole(s) checked in the Holes list (Model settings › Holes); the other {m} were left out.", { label, n: area.checked, m: area.all - area.checked })]);
        // TASKS.csv #1735 — said after the result, in numbers: a shell that holds none of its own composites is not where the grade is
        if (inShell.above && inShell.inside < inShell.above) {
          const mh = Math.max(1, numericMinHoles);
          if (inShell.inside === 0) setNotices((p) => [...p, noneInsideNotice({ label, above: inShell.above, outside: inShell.outside + inShell.noData, noData: inShell.noData, cutoff: numericCutoff, unit: unitL, minHoles: mh })]);
            // TASKS.csv #3010 (WA iron review) — two causes, each said for its own composites: blocks not estimated (Min holes, the search) and
            // blocks estimated BELOW the cutoff (a cell and a search that average a 2 m sample with its neighbours): 448 of the review's 464
            // were the second kind, all blamed on the first
            // TASKS.csv #3580 — a shell that misses most of them stays on screen (an error notice is not dismissed by itself): Matt's Macpass shell held
            // 731 of 1,595 and the grey note went by unread
          else setNotices((p) => [...p, { level: inShell.inside * 2 < inShell.above ? "error" : "info", text: [inShell.noData ? tr("\"{label}\" leaves {n} of its {above} composite(s) at/above {cutoff} {unit} outside the shell, on blocks the Min holes rule ({minHoles}) or the search radius left unestimated.", { label, n: inShell.noData, above: inShell.above, cutoff: numericCutoff, unit: unitL, minHoles: mh }) : "",
              inShell.noData ? unestimatedStep({ minHoles: mh, searchM: numericSearchRadius, envelope: anyEnv }) : "",
              inShell.outside ? tr("\"{label}\": {n} of its {above} composite(s) at/above {cutoff} {unit} sit on blocks estimated below it: the {cell} cells and the search dilute high samples thinner than a cell. A smaller cell (or one flatter across the bedding) keeps more.", { label, n: inShell.outside, above: inShell.above, cutoff: numericCutoff, unit: unitL, cell: anisotropy.enabled && !anisotropy.flat ? `${trendCellText(trendCellM(anisotropy.trend, cs))} m` : cz ? `${cs} × ${cs} × ${cz} m` : `${cs} m` }) : ""].filter(Boolean).join(" "), }]);
        }
        // TASKS.csv #533 — say what the cap did: samples cut and share of metal removed (on the same QC-excluded raw samples)
        if (Number.isFinite(numericCapValue) && numericCapValue > 0) setNotices((p) => [...p, `"${label}" ${capAuditText(capAudit(srcAssays, symbol, unit, elementUnits, numericCapValue), unitL)}.`]);
        // TASKS.csv #91/#92 — say what the model is actually supported by, for the whole grid and for
        // the shell surface itself, and point at the sidebar toggle that draws it.
        if (grid.supportCounts) setNotices((p) => [...p, { ...notice("\"{label}\" data support — grid: {v}. Shell surface vertices: {v2}. Only \"interpolated\" means the composites that produced that part of the shell bracket it on all three axes from at least two holes; everything else is grade carried outward from the data. Expand the surface in the list and use \"Colour by data support\" to see where. This is a geometric data-support measure, NOT a statistical confidence or a kriging variance.", { label, v: summarizeSupport(grid.supportCounts, { tool: "shell", beyond: supportBeyondReach(grid) /* #2066 */ } /* #2071 */).replace(/\.$/, ""), v2: summarizeSupport(surfCounts, { tool: "shell" }).replace(/\.$/, "") /* #1423 */ }), level: "info" /* #1418: the counts name "unsupported" cells, which read as an error */, ...(surfCounts.interpolated + surfCounts.extrapolated + surfCounts.unsupported > 0 ? { brief: tr("{p} % of the shell lies between holes.", { p: Math.round((100 * surfCounts.interpolated) / (surfCounts.interpolated + surfCounts.extrapolated + surfCounts.unsupported)) }) } : null) /* #5707 */ }]);
        // TASKS.csv #3673 — an envelope ends where its reach (from the sample spacing, not the Search box) runs out: said as a share of its surface
        if (closure === "artificial" && anyEnv) setNotices((p) => [...p, notice("\"{label}\": {pct} % of its surface is where the interpolation's reach ends (the edge of the drilling, {k} of {n} vertices), not a grade boundary: there its extent comes from the reach, not from assays.", { label, pct: Math.max(1, Math.round((100 * mc.closingVertices) / Math.max(1, mc.vertices.length))), k: mc.closingVertices.toLocaleString(), n: mc.vertices.length.toLocaleString() })]);
        else if (closure === "artificial") setNotices((p) => [...p, notice(planes.every((pl) => pl || (gsReach > 0 && gsReach < effectiveRadius)) ? "\"{label}\" was closed ARTIFICIALLY at its reach limit ({closingVertices} of its vertices sit there, not on a grade boundary). Its volume depends on that limit, not only on the data." /* #5852: the limit is the wall, so a wider search does not grow it */ : !(numericSearchRadius > 0) ? "\"{label}\" was closed ARTIFICIALLY at the edge of the grid ({closingVertices} of its vertices sit there, not on a grade boundary). With no search radius its volume depends on how far the grid reaches past the drilling. Read it as where grades might extend, not a measured volume." /* #1423 — no radius: the wall is the grid edge */ : "\"{label}\" was closed ARTIFICIALLY at the search-radius boundary ({closingVertices} of its vertices sit there, not on a grade boundary). Its volume depends on your search radius, not only on the data: doubling it can multiply the volume by up to eight (less where the shell's top and base are real grade boundaries, as in a flat body). Read it as where grades might extend, not a measured volume.", { label, closingVertices: mc.closingVertices.toLocaleString() })]);
        fitBox(new THREE.Box3().setFromObject(mesh));
      } catch (e) {
        if (!isProjectGone(e)) setNotices((p) => [...p, e?.cancelled ? notice("Numeric model cancelled.") : e?.prompt ? { text: e.message, level: "info" } /* #3607 (1) */ : describeError(runFailure(tr("Numeric model failed."), e))]); // #5287
      }
      ownTask(taskLabel).clear(); // #2379 — only this tool's entry
      setNumericBusy(false);
      job.end(); // TASKS.csv #3953
    }, 40);
  }; // anisotropy/domains/modelDomainId: TASKS.csv #273

  // TASKS.csv #5340 — the one way in for the panes, Ctrl+K, the guide, the AI tools and a re-run: a project not in metres builds nothing and says why
  const inMetres = (run) => (...args) => { const why = metresBlock(); if (!why) return run(...args); setNotices((p) => [...p, errorNotice(why)]); return undefined; };
  const all = { runAlterationModel, runImplicitModel, runNumericModel, runStackModel, runMapModel, runStructuralModel, runVeinModel, runFittedModel /* #2640 Stage 2 */ };
  return Object.fromEntries(Object.entries(all).map(([name, run]) => [name, inMetres(run)]));
}
