// TASKS.csv #5689 — 3D Modelling's side panel, the Tool part: the open tool's pane and the result blocks (moved from ModellingSidebar.jsx as they were)
import { retryLazy } from "../../lib/lazyRetry.js";
import React, { Suspense } from "react";
import { lazyModal, lazyPart } from "../../lib/lazyModal.jsx";
import { miniField } from "./ViewerParts.jsx";
import { pBtn, smallSel } from "../../lib/sidebarStyles.js";
import { isStaleStamp } from "../../lib/layerStamp.js";
import { terrainGroundAt } from "../../lib/viewer/geomath.js";

const ModellingPanes = retryLazy(() => import("./ModellingPanes.jsx"));
const MapModelPanel = retryLazy(() => import("../../components/MapModelPanel.jsx")); // TASKS.csv #817
const ExplicitSurfacePanel = retryLazy(() => import("../../components/ExplicitSurfacePanel.jsx")); // TASKS.csv #811 — loads when opened
const ModellingCodesPane = retryLazy(() => import("../../components/ModellingCodesPane.jsx")); // TASKS.csv #599 — modelling view only, so loaded on demand (#476 budget)
const PredictivePanel = retryLazy(() => import("../../components/PredictivePanel.jsx")); // TASKS.csv #638
const SurfaceGeologyProjection = lazyModal(() => import("../../components/SurfaceGeologyProjection.jsx")); // TASKS.csv #476 // TASKS.csv #318
const TrendsPanel = retryLazy(() => import("../../components/TrendsPanel.jsx")); // TASKS.csv #650
const GeomlResultBlock = lazyPart(() => import("../../components/GeomlResultBlock.jsx")); // TASKS.csv #4028 — a geoML run lands in a Result block
const LITH_RESULT_PANES = new Set(["settings", "implicit", "stack", "mapmodel", "explicit", "structural"]);
const ModelResultBlock = lazyPart(() => import("../../components/ModelResultBlock.jsx")); // TASKS.csv #3988; on use (#4264)
const SurfaceSolidsPanel = retryLazy(() => import("../../components/SurfaceSolidsPanel.jsx")); // TASKS.csv #802 — loads when opened (startup budget)

export default function ModellingToolPart(props) {
  const {
    MODELLING_PANES, activeInterceptSet, activeInterceptSetId, addLithBlockModel, addLithoGroup, addModelledLayer, addStackUnit, addUnitVolumes,
    addVoxelModel, addWorldMeshSurface, alt_units, alterationBusy, alterationCellSize, alterationReachLimit, setAlterationReachLimit,
    alterationSearchRadius, alterationTarget, askPrompt, assayElements, assays, camState, cameraRef, clipToDomainBoundary, clipToTopo, collars,
    contactReachM, desurveyMethod, domains, emptyPaneHint, expandedLithoGroupId, explicitClickRef, explicitOverlayRef, explicitPickFor, explicitSnap,
    explicitSurfaces, explicitTrend, faultCandidates, implicitBusy, implicitGroupRef, implicitMeshesRef, implicitSurfaces, implicitTarget,
    includeSectionContacts, interceptSets, isLithoGroupKey, isMcodeKey, lastActivityRef, lastLithBlock, layerGroupsRef, limitToContacts,
    lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, lithoNow, litho_units, mapConstraint, mapLayers, mcConnectFrom, mcGroupOf,
    mcPickMode, mcSelected, mcodeDefaultRole, modelArea, modelDomainId, modelResolution, modellingCodeList, modellingCodes, moveStackUnit,
    numericBudgetHint, numericBusy, numericCapValue, numericCellHeight, numericCellSize, numericCloseShell, numericCompositeLength, numericCutoff,
    numericFlatReach, numericIncludeQAQC, numericMaxBlocks, numericMethod, numericMinCoverage, numericMinHoles, numericPadding, numericSearchRadius,
    numericSymbol, numericUseComposites, numericVariogram, orientTypes, orientTypesSel, orientationReachM, originRef, paneHeader, projectMapContact,
    rangeMultiplier, removeImplicitSurface, removeLithoGroup, removeStackUnit, removeVoxelModel, rendererRef, resolveLithoTarget, runAlterationModel,
    runImplicitModel, runMapModel, runNumericModel, runStackModel, runStructuralModel, runVeinModel, sceneRef, searchEllipsoid, sectionImages,
    sections, sensBudget, sensN, sensSigmaDeg, sensSigmaPos, setActiveInterceptSetId, setAlterationCellSize, setAlterationSearchRadius,
    setAlterationTarget, setClipToDomainBoundary, setClipToTopo, setContactReachM, setCoreOrientOpen, setDigitizeImageId, setExpandedLithoGroupId,
    setExplicitPickFor, setExplicitSnap, setExplicitSurfaces, setFenceOpen, setGradeEstOpen, setHoleFilter, setImplicitSurfaces, setImplicitTarget,
    setIncludeSectionContacts, setLimitToContacts, setMapConstraint, setMcConnectFrom, setMcPickMode, setMcSelected, setModelArea, setModelDomainId,
    setModelResolution, setModellingCodes, setNotices, setNumericBudgetHint, setNumericCapValue, setNumericCellHeight, setNumericCellSize,
    setNumericCloseShell, setNumericCompositeLength, setNumericCutoff, setNumericFlatReach, setNumericIncludeQAQC, setNumericMaxBlocks,
    setNumericMethod, setNumericMinCoverage, setNumericMinHoles, setNumericPadding, setNumericSearchRadius, setNumericSymbol, setNumericUseComposites,
    setNumericVariogram, setOrientTypesSel, setOrientationReachM, setRangeMultiplier, setSearchEllipsoid, setSensBudget, setSensN, 
    setSensSigmaDeg, setSensSigmaPos, setSmoothClusters, setStackAdd, setStackBreaks, setStackFaultOffsets, setStackFaults, setStackRelation,
    setStackUnits, setStereonetOpen, setStructuralTarget, setStructuralTrends, setSurfaceDetail, setSurfaceSolidsOpen, setTadpoleOpen, setThinPicks,
    setThinWindowM, setTrendPreviewId, setUnitField, setVariogramOpen, setVeinCellSize, setVeinDip, setVeinDipDir, setVeinSearchRadius, setVeinTarget,
    setVisibleHoles, smoothClusters, stackAdd, stackBreaks, stackFaultOffsets, stackFaults, stackRelation, stackUnits, struct_types, structuralTarget,
    structuralTrends, structurePicksWithHoleAttitude, structureTypes, surfaceDetail, surfaceSolidsBuilt, surfaceSolidsOpen, surfaceStructures,
    surfaceWorldMesh, survey, terrain, thinPicks, thinWindowM, toolPane, tracesRef, tracesSeq, trendFor, trendPreviewId, unitField, unitFields,
    unitLayersP, updateLithoGroup, veinBusy, veinCellSize, veinDip, veinDipDir, veinSearchRadius, veinTarget, vein_units, viewDragHookRef,
    visibleHoles, worldPointFromHits, unitColour,
  } = props;
  return <>
        {MODELLING_PANES.has(toolPane) && (
          <Suspense fallback={null}>
            <ModellingPanes {...{ setStackUnits, visibleHoles, setVisibleHoles, setHoleFilter, unitColour /* #5779 */, /* #2536 */ alterationReachLimit, setAlterationReachLimit, stackBreaks, setStackBreaks, orientationReachM, setOrientationReachM, /* #1170 */ tracesSeq, /* #888 */ explicitTrend, /* #881 */ camState, sectionImages, setDigitizeImageId, /* #824 */ runMapModel, MapModelPanel, viewDragHookRef, sceneRef, layerGroupsRef, /* #1333 */ cameraRef, rendererRef, explicitOverlayRef, ExplicitSurfacePanel, ModellingCodesPane, PredictivePanel, SurfaceGeologyProjection, TrendsPanel, activeInterceptSet, activeInterceptSetId, addLithoGroup, addStackUnit, alt_units, alterationBusy, alterationCellSize, alterationSearchRadius, alterationTarget, askPrompt, assayElements, assays, clipToDomainBoundary, clipToTopo, limitToContacts, setLimitToContacts, contactReachM, setContactReachM, collars, desurveyMethod, domains, emptyPaneHint, expandedLithoGroupId, explicitClickRef, explicitPickFor, explicitSnap, explicitSurfaces, faultCandidates, implicitBusy, implicitGroupRef, implicitMeshesRef, implicitSurfaces, implicitTarget, includeSectionContacts, interceptSets, isLithoGroupKey, isMcodeKey, lastActivityRef, layers: unitLayersP /* #3266 */, unitField, setUnitField, unitFields, /* #2378 */ lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, litho_units, mapConstraint, mapLayers, mcConnectFrom, mcGroupOf, mcPickMode, mcSelected, mcodeDefaultRole, miniField, modelDomainId, modelArea, setModelArea, /* #1546 */ modelResolution, modellingCodeList, modellingCodes, moveStackUnit, numericBudgetHint, numericBusy, numericCapValue, numericCellSize, numericCellHeight, setNumericCellHeight, numericFlatReach, setNumericFlatReach, /* #3062 */ numericCloseShell, numericCompositeLength, numericCutoff, numericIncludeQAQC, numericMaxBlocks, numericMethod, numericVariogram, setNumericVariogram, /* #1015 */ numericMinCoverage, numericMinHoles, numericPadding, numericSearchRadius, numericSymbol, numericUseComposites, orientTypes, orientTypesSel, originRef, paneHeader, projectMapContact, rangeMultiplier, removeImplicitSurface, removeLithoGroup, removeStackUnit, resolveLithoTarget, runAlterationModel, runImplicitModel, runNumericModel, runStackModel, runStructuralModel, runVeinModel, searchEllipsoid, sections, sensBudget, sensN, sensSigmaDeg, sensSigmaPos, setActiveInterceptSetId, setAlterationCellSize, setAlterationSearchRadius, setAlterationTarget, setClipToDomainBoundary, setClipToTopo, setCoreOrientOpen, setExpandedLithoGroupId, setExplicitPickFor, setExplicitSnap, setExplicitSurfaces, setFenceOpen, setGradeEstOpen, setImplicitSurfaces, setImplicitTarget, setIncludeSectionContacts, setMapConstraint, setMcConnectFrom, setMcPickMode, setMcSelected, setModelDomainId, setModelResolution, setModellingCodes, setNotices, setNumericBudgetHint, setNumericCapValue, setNumericCellSize, setNumericCloseShell, setNumericCompositeLength, setNumericCutoff, setNumericIncludeQAQC, setNumericMaxBlocks, setNumericMethod, setNumericMinCoverage, setNumericMinHoles, setNumericPadding, setNumericSearchRadius, setNumericSymbol, setNumericUseComposites, setOrientTypesSel, setRangeMultiplier, setSearchEllipsoid, setSensBudget, setSensN, setSensSigmaDeg, setSensSigmaPos, setSmoothClusters, setStackAdd, setStackFaults, setStackRelation, setStereonetOpen, setStructuralTarget, setStructuralTrends, setSurfaceDetail, setTadpoleOpen, setThinPicks, setThinWindowM, setTrendPreviewId, setVariogramOpen, setVeinCellSize, setVeinDip, setVeinDipDir, setVeinSearchRadius, setVeinTarget, smoothClusters, stackAdd, stackFaults, stackFaultOffsets, setStackFaultOffsets, /* #1054 */ stackRelation, stackUnits, struct_types, structuralTarget, structuralTrends, structurePicksWithHoleAttitude, structureTypes, surfaceDetail, surfaceStructures, survey, terrain, thinPicks, thinWindowM, toolPane, tracesRef, trendFor, trendPreviewId, updateLithoGroup, veinBusy, veinCellSize, veinDip, veinDipDir, veinSearchRadius, veinTarget, vein_units, worldPointFromHits , panel: props /* #5853 */, addWorldMeshSurface /* TASKS.csv #4103 — the Faults pane builds its planes through it; #4028 had dropped it from this list, so Build made nothing */ }} />
          </Suspense>
        )}{/* TASKS.csv #693 — loaded on demand */}
        {toolPane && <div className="ge-pane-end" role="separator" />}{/* #458 */}
        {/* TASKS.csv #356 — the last run's lithology block, on request (not added automatically: every run
            would otherwise leave another block model and layer behind). */}
        {(!toolPane || toolPane === "geoml") && <GeomlResultBlock addSurface={addWorldMeshSurface} addVoxelModel={addVoxelModel} removeSurface={removeImplicitSurface} removeVoxelModel={removeVoxelModel} sticky={!(surfaceSolidsOpen || (lastLithBlock && !toolPane))} pBtn={pBtn} />}{/* #4121: the geoML pane's (or none open); TASKS.csv #4028 — a geoML run's result: nothing is in the project until a button adds it */}
        {(surfaceSolidsOpen || (lastLithBlock && (!toolPane || LITH_RESULT_PANES.has(toolPane)))) && (/* #4121; TASKS.csv #3988 — the Result block: the last model, Build the blocks and the Add buttons together, pinned */
          <ModelResultBlock last={lastLithBlock} stale={!!lastLithBlock && isStaleStamp(lastLithBlock.lithoStamp, lithoNow)} onClose={() => setSurfaceSolidsOpen(false)} pBtn={pBtn}
            onUnitVolumes={addUnitVolumes} onBlockModel={addLithBlockModel} onModelledLayer={addModelledLayer}
            buildPanel={implicitSurfaces.length ? <Suspense fallback={null}><SurfaceSolidsPanel inline surfaces={implicitSurfaces} explicitDefs={explicitSurfaces || []} /* #830 */ worldMesh={surfaceWorldMesh} origin={originRef.current} terrain={terrain} sampleGround={(x, y) => terrainGroundAt(terrain, x, y)} collars={collars} survey={survey} /* #4123 */ onBuilt={surfaceSolidsBuilt} onError={(e) => setNotices((p) => [...p, e])} pBtn={pBtn} smallSel={smallSel} numInput={smallSel} /></Suspense> : null} />
        )}
  </>;
}
