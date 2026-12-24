// TASKS.csv #5349 — the 3D Modelling sidebar, loaded on use (startup size): ViewerModule's JSX moved as it was, the values it draws from handed in
import { withoutVolume } from "../../lib/solidCrossing.js";
import { retryLazy } from "../../lib/lazyRetry.js";
import React, { Suspense } from "react";
import { lazyModal, lazyPart } from "../../lib/lazyModal.jsx";
import { miniField } from "./ViewerParts.jsx";
import { pBtn, smallSel } from "../../lib/sidebarStyles.js";
import { isStaleStamp } from "../../lib/layerStamp.js";
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import { t as tr } from "../../lib/i18n.js";
import { Box, Check, ChevronDown, ChevronUp, Eye, EyeOff, GitCompare, GitFork, Maximize2, Ruler, ShieldAlert, X } from "../../components/icons.js";
import { linkDisabledReason, linkableOutline, outlineOptionText } from "../../lib/viewer/outlineLink.js";
import { SOLID_SURFACE_TYPES, surfaceMadeAt } from "../../lib/viewer/modelHelpers.js"; import { pointInDomain } from "../../lib/viewer/faultSide.js"; /* #5671 */
import { SOLID_IMPORT_EXTENSIONS } from "../../lib/solidImportMeta.js";
import { surfaceBaseLook } from "../../lib/surfaceStyle.js";
import { activateOnKey, iconAction } from "../../lib/a11y.js";
import AssayStaleBadge from "../../components/AssayStaleBadge.jsx";
import DrawnWrongNote from "../../components/DrawnWrongNote.jsx"; // TASKS.csv #5393
import { SUPPORT_COLORS } from "../../lib/estimationConsts.js";
import { isMetricProjectedEpsg } from "../../lib/crsDefs.js";
import { tx } from "../../lib/i18nRich.js";
import { PRECIOUS_METALS } from "../../lib/geochemColumns.js";
import { trendRatioText } from "../../lib/trend.js";
import { paramRows } from "../../lib/paramRows.js";
import NumberInput from "../../components/NumberInput.jsx";
import { candidatePredecessors } from "../../lib/surfaceLineage.js";
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5340
import { volumeWithheld } from "../../lib/paneSteps.js"; // TASKS.csv #5540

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
const StopeRunRows = lazyPart(() => import("./StopeRunRows.jsx")); // TASKS.csv #1968; #3961: lazy (mine design only)
const SURFACE_TYPES = [
  { key: "stratigraphic_contact", label: "Stratigraphic contact" },
  // TASKS.csv #241 — overburden is stratigraphically real (it does sit on top, in order) but
  // shouldn't be read as "basement rock" by anything downstream that cares about that distinction
  // (target-generation, true-width calcs against bedrock, etc), so it gets its own type rather than
  // being lumped under stratigraphic_contact like every other litho top.
  { key: "overburden_base", label: "Overburden (base of)" },
  { key: "intrusion_body", label: "Intrusion body" }, // TASKS.csv #821 — a closed body from the geological map
  { key: "fault", label: "Fault" },
  { key: "dyke", label: "Dyke (cross-cutting)" },
  { key: "breccia_body", label: "Breccia body (cross-cutting)" },
  { key: "mineralization_envelope", label: "Mineralization envelope" },
  { key: "geophysical_shell", label: "Geophysical anomaly shell" }, // TASKS.csv #1780 — a block model's value range as a solid
  { key: "alteration_envelope", label: "Alteration envelope" },
  { key: "unit_body", label: "Unit body (closed)" }, // TASKS.csv #1340 — a rock unit from its modelling code
  { key: "unit_volume", label: "Unit volume (closed)" }, // TASKS.csv #3283 (1) — 'Add unit volumes' solids (#2917) showed the first option, 'Stratigraphic contact'
  { key: "pit_shell", label: "Pit shell (conceptual)" }, // TASKS.csv #1341
  { key: "pit_design", label: "Pit design (benched)" }, // TASKS.csv #1874
  { key: "design_solid", label: "Design solid (from strings)" }, // TASKS.csv #1877
  { key: "stope", label: "Stope outline (from a block model)" }, // TASKS.csv #1879
  { key: "dump", label: "Dump / stockpile (from a footprint)" }, // TASKS.csv #1880
  { key: "development", label: "Development opening (a profile along a design line)" }, // TASKS.csv #1954
  { key: "clipped_solid", label: "Clipped solid (one side of a surface)" }, // TASKS.csv #1950
  { key: "boolean_solid", label: "Combined solid (intersection, union or difference)" }, // TASKS.csv #1951
  { key: "trimmed_surface", label: "Trimmed" }, // TASKS.csv #5359
  { key: "merged_ground", label: "Merged ground" }, // TASKS.csv #5358
  // TASKS.csv #144 — a vein/dyke is modelled as a PAIR of walls plus (optionally) the solid between
  // them, so the three parts get distinct types: they are not interchangeable, and the checker (#90)
  // reads "hangingwall is above footwall" off the relationship these are created with.
  { key: "vein_hangingwall", label: "Vein/dyke — hangingwall" },
  { key: "vein_footwall", label: "Vein/dyke — footwall" },
  { key: "vein_solid", label: "Vein/dyke — solid" },
  { key: "unconformity", label: "Unconformity (erosional)" },
  { key: "intrusive_contact", label: "Intrusive contact" },
  // TASKS.csv #148 — an imported solid (pit shell, stope design, another package's wireframe) is a
  // first-class entry in this same list, so it needs a type of its own. It is deliberately NOT one of
  // the geological types above: those describe something GeoStrix modelled from this project's data,
  // and an engineering design or a third-party wireframe is neither.
  { key: "imported", label: "Imported solid / design (not modelled here)" },
  { key: "explicit_surface", label: "Explicit surface (through hand-picked contacts)" }, // TASKS.csv #811
  // TASKS.csv #570 — a solid linked by hand from section outlines: explicit, not interpolated
  { key: "explicit_wireframe", label: "Explicit wireframe (linked section outlines)" },
  { key: "explicit_surface_kept", label: "Explicit surface — kept version (frozen)" }, // TASKS.csv #878
  { key: "other", label: "Other" },
];
const NarrowRangeNote = lazyPart(() => import("../../components/NarrowRangeNote.jsx")); // TASKS.csv #5344
const VeinParts = lazyPart(() => import("./panes/VeinParts.jsx")); // TASKS.csv #5585
const ClosureNote = lazyPart(() => import("./ClosureNote.jsx")); // TASKS.csv #1689; #3961: lazy (an artificially closed surface's card)
const SurfaceTonnage = lazyModal(() => import("./SurfaceTonnage.jsx")); // TASKS.csv #1690; #3159: lazy, it brought gradeTonnage.js into startup
const SculptPanel = lazyModal(() => import("../../components/SculptPanel.jsx")); // TASKS.csv #476 // TASKS.csv #145

export default function ModellingSidebar(props) {
  const {
    MODELLING_PANES, RELATION_TYPES, acceptSurfaceVersion, activeInterceptSet, activeInterceptSetId, addDomain, addDomainConstraint, addLithBlockModel,
    addLithoGroup, addModelledLayer, addStackUnit, addSurfaceRelationship, addUnitVolumes, addVoxelModel, addWorldMeshSurface, alt_units,
    alterationBusy, alterationCellSize, alterationReachLimit, setAlterationReachLimit, alterationSearchRadius, alterationTarget, askPrompt, assayElements, assays, basicTools, boundaries,
    buildVeinSolid, camState, cameraRef, clipIn, clipToDomainBoundary, clipToTopo, collars, confirmRemoveSurface, contactReachM, countCollarsInDomain,
    crossCutBusy, cutterDraft, deleteDomain, desurveyMethod, domainConstraintDraft, domains, emptyPaneHint, expandedDomainId, expandedLithoGroupId,
    expandedSurfaceId, expandedSurfaceVolume, explicitClickRef, explicitOverlayRef, explicitPickFor, explicitSnap, explicitSurfaces, explicitTrend,
    exportImplicitSurface, faultCandidates, flipDomainConstraint, goToModule, implicitBusy, implicitGroupRef, implicitMeshesRef, implicitSurfaces,
    implicitTarget, importSolidFile, importSolidRef, includeSectionContacts, interceptSets, isLithoGroupKey, isMcodeKey, lastActivityRef,
    lastLithBlock, layerGroupsRef, layers, limitToContacts, linkWireframe, lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, lithoNow,
    litho_units, lodSeq, makeClippedSurface, makeOffsetSurface, mapConstraint, mapLayers, mcConnectFrom, mcGroupOf, mcPickMode, mcSelected,
    mcodeDefaultRole, modelArea, modelDomainId, modelResolution, modellingCodeList, modellingCodes, moveStackUnit, numericBudgetHint, numericBusy,
    numericCapValue, numericCellHeight, numericCellSize, numericCloseShell, numericCompositeLength, numericCutoff, numericFlatReach,
    numericIncludeQAQC, numericMaxBlocks, numericMethod, numericMinCoverage, numericMinHoles, numericPadding, numericSearchRadius, numericSymbol,
    numericUseComposites, numericVariogram, offsetIn, openRowMenu, orientTypes, orientTypesSel, orientationReachM, originRef, outlineNames, paneHeader,
    project, projectMapContact, rangeMultiplier, relationDraft, removeDomainConstraint, removeImplicitSurface, removeLithoGroup, removeStackUnit,
    removeSurfaceRelationship, removeVoxelModel, rendererRef, resolveLithoTarget, runAlterationModel, runCrossCut, runImplicitModel, runMapModel,
    runNumericModel, runStackModel, runStructuralModel, runTopologyCheck, runVeinModel, sceneRef, sculpt, searchEllipsoid, sectionImages, sections,
    sensBudget, sensN, sensOpen, sensSigmaDeg, sensSigmaPos, setActiveInterceptSetId, setAlterationCellSize, setAlterationSearchRadius,
    setAlterationTarget, setClipIn, setClipToDomainBoundary, setClipToTopo, setCompareVersionsFor, setContactReachM, setCoreOrientOpen, setCutterDraft,
    setDigitizeImageId, setDomainConstraintDraft, setExpandedDomainId, setExpandedLithoGroupId, setExpandedSurfaceId, setExplicitPickFor,
    setExplicitSnap, setExplicitSurfaces, setFenceOpen, setGradeEstOpen, setHoleFilter, setImplicitSurfaces, setImplicitTarget,
    setIncludeSectionContacts, setLimitToContacts, setMapConstraint, setMcConnectFrom, setMcPickMode, setMcSelected, setModelArea, setModelDomainId,
    setModelResolution, setModellingCodes, setNotices, setNumericBudgetHint, setNumericCapValue, setNumericCellHeight, setNumericCellSize,
    setNumericCloseShell, setNumericCompositeLength, setNumericCutoff, setNumericFlatReach, setNumericIncludeQAQC, setNumericMaxBlocks,
    setNumericMethod, setNumericMinCoverage, setNumericMinHoles, setNumericPadding, setNumericSearchRadius, setNumericSymbol, setNumericUseComposites,
    setNumericVariogram, setOffsetIn, setOrientTypesSel, setOrientationReachM, setRangeMultiplier, setRelationDraft, setSearchEllipsoid, setSensBudget,
    setSensN, setSensOpen, setSensSigmaDeg, setSensSigmaPos, setSmoothClusters, setSolidToolsFor, setStackAdd, setStackBreaks, setStackFaultOffsets,
    setStackFaults, setStackRelation, setStackUnits, setStereonetOpen, setStructuralTarget, setStructuralTrends, setStyleTarget, setSurfaceDensity,
    setSurfaceDetail, setSurfaceQueryOpen, setSurfaceSolidsOpen, setSurfaceSupersedes, setSurfaceType, setTadpoleOpen, setThinPicks, setThinWindowM,
    setToolPane, setTrendPreviewId, setUnitField, setVariogramOpen, setVeinCellSize, setVeinDip, setVeinDipDir, setVeinFw, setVeinHw,
    setVeinSearchRadius, setVeinTarget, setVisibleHoles, setWireframeEnds, setWireframeName, showSurfaces, smoothClusters, stackAdd, stackBreaks,
    stackFaultOffsets, stackFaults, stackRelation, stackUnits, staleSurfaces, stopeSurfaces, struct_types, structuralTarget, structuralTrends,
    structurePicksWithHoleAttitude, structureTypes, surfaceDetail, surfaceLabels, surfaceLineageInfo, surfaceSolidsBuilt, surfaceSolidsOpen,
    surfaceStructures, surfaceWorldMesh, survey, terrain, thinPicks, thinWindowM, toggleImplicitSurface, toggleSurfaceSupportColors, toolPane,
    topologyBusy, tracesRef, tracesSeq, trendFor, trendPreviewId, unitField, unitFields, unitLayersP, updateLithoGroup, veinBusy, veinCellSize,
    veinDip, veinDipDir, veinFw, veinHw, veinSearchRadius, veinTarget, vein_units, viewDragHookRef, visibleHoles, wireframeEnds, wireframeName,
    worldPointFromHits, zoomToImplicitSurface,
  } = props;
  return <>
        {MODELLING_PANES.has(toolPane) && (
          <Suspense fallback={null}>
            <ModellingPanes {...{ setStackUnits, visibleHoles, setVisibleHoles, setHoleFilter, /* #2536 */ alterationReachLimit, setAlterationReachLimit, stackBreaks, setStackBreaks, orientationReachM, setOrientationReachM, /* #1170 */ tracesSeq, /* #888 */ explicitTrend, /* #881 */ camState, sectionImages, setDigitizeImageId, /* #824 */ runMapModel, MapModelPanel, viewDragHookRef, sceneRef, layerGroupsRef, /* #1333 */ cameraRef, rendererRef, explicitOverlayRef, ExplicitSurfacePanel, ModellingCodesPane, PredictivePanel, SurfaceGeologyProjection, TrendsPanel, activeInterceptSet, activeInterceptSetId, addLithoGroup, addStackUnit, alt_units, alterationBusy, alterationCellSize, alterationSearchRadius, alterationTarget, askPrompt, assayElements, assays, clipToDomainBoundary, clipToTopo, limitToContacts, setLimitToContacts, contactReachM, setContactReachM, collars, desurveyMethod, domains, emptyPaneHint, expandedLithoGroupId, explicitClickRef, explicitPickFor, explicitSnap, explicitSurfaces, faultCandidates, implicitBusy, implicitGroupRef, implicitMeshesRef, implicitSurfaces, implicitTarget, includeSectionContacts, interceptSets, isLithoGroupKey, isMcodeKey, lastActivityRef, layers: unitLayersP /* #3266 */, unitField, setUnitField, unitFields, /* #2378 */ lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, litho_units, mapConstraint, mapLayers, mcConnectFrom, mcGroupOf, mcPickMode, mcSelected, mcodeDefaultRole, miniField, modelDomainId, modelArea, setModelArea, /* #1546 */ modelResolution, modellingCodeList, modellingCodes, moveStackUnit, numericBudgetHint, numericBusy, numericCapValue, numericCellSize, numericCellHeight, setNumericCellHeight, numericFlatReach, setNumericFlatReach, /* #3062 */ numericCloseShell, numericCompositeLength, numericCutoff, numericIncludeQAQC, numericMaxBlocks, numericMethod, numericVariogram, setNumericVariogram, /* #1015 */ numericMinCoverage, numericMinHoles, numericPadding, numericSearchRadius, numericSymbol, numericUseComposites, orientTypes, orientTypesSel, originRef, paneHeader, projectMapContact, rangeMultiplier, removeImplicitSurface, removeLithoGroup, removeStackUnit, resolveLithoTarget, runAlterationModel, runImplicitModel, runNumericModel, runStackModel, runStructuralModel, runVeinModel, searchEllipsoid, sections, sensBudget, sensN, sensOpen, sensSigmaDeg, sensSigmaPos, setActiveInterceptSetId, setAlterationCellSize, setAlterationSearchRadius, setAlterationTarget, setClipToDomainBoundary, setClipToTopo, setCoreOrientOpen, setExpandedLithoGroupId, setExplicitPickFor, setExplicitSnap, setExplicitSurfaces, setFenceOpen, setGradeEstOpen, setImplicitSurfaces, setImplicitTarget, setIncludeSectionContacts, setMapConstraint, setMcConnectFrom, setMcPickMode, setMcSelected, setModelDomainId, setModelResolution, setModellingCodes, setNotices, setNumericBudgetHint, setNumericCapValue, setNumericCellSize, setNumericCloseShell, setNumericCompositeLength, setNumericCutoff, setNumericIncludeQAQC, setNumericMaxBlocks, setNumericMethod, setNumericMinCoverage, setNumericMinHoles, setNumericPadding, setNumericSearchRadius, setNumericSymbol, setNumericUseComposites, setOrientTypesSel, setRangeMultiplier, setSearchEllipsoid, setSensBudget, setSensN, setSensOpen, setSensSigmaDeg, setSensSigmaPos, setSmoothClusters, setStackAdd, setStackFaults, setStackRelation, setStereonetOpen, setStructuralTarget, setStructuralTrends, setSurfaceDetail, setTadpoleOpen, setThinPicks, setThinWindowM, setTrendPreviewId, setVariogramOpen, setVeinCellSize, setVeinDip, setVeinDipDir, setVeinSearchRadius, setVeinTarget, smoothClusters, stackAdd, stackFaults, stackFaultOffsets, setStackFaultOffsets, /* #1054 */ stackRelation, stackUnits, struct_types, structuralTarget, structuralTrends, structurePicksWithHoleAttitude, structureTypes, surfaceDetail, surfaceStructures, survey, terrain, thinPicks, thinWindowM, toolPane, tracesRef, trendFor, trendPreviewId, updateLithoGroup, veinBusy, veinCellSize, veinDip, veinDipDir, veinSearchRadius, veinTarget, vein_units, worldPointFromHits , addWorldMeshSurface /* TASKS.csv #4103 — the Faults pane builds its planes through it; #4028 had dropped it from this list, so Build made nothing */ }} />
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
        <div className="ge-section-label" style={{ marginTop: 16 }}>{tr("Generated surfaces")}</div>
        {/* TASKS.csv #146 — query the generated surfaces rather than only look at them: how far is each
            hole from this surface, where does it pierce it, and how many downhole metres sit inside it.
            Lives here because every one of those questions is about a surface in this list. */}
        <button
          onClick={() => setSurfaceQueryOpen(true)}
          disabled={!implicitSurfaces.length}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length ? 1 : 0.5, cursor: implicitSurfaces.length ? "pointer" : "default" }}
          title={tr("Distance-to-surface / point-in-domain report — closest approach and pierce depths for every hole, downhole metres inside a closed shell, and a single-point distance/inside query")}
        ><Ruler size={14} />{" "}{tr("Distance / inside query…")}</button>
        {/* TASKS.csv #148 — overlay an imported solid (pit shell, stope design, someone else's
            wireframe) alongside the generated ones for an as-built vs. as-planned check. Sits in this
            section, not in a separate one, because an imported solid IS an entry in the list below —
            it gets the same show/hide, remove, query and export controls with no parallel code path. */}
        <button
          onClick={() => importSolidRef.current?.click()}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8 }}
          title={tr("Import a solid (pit shell, stope, wireframe): DXF, OBJ, Leapfrog .msh, GOCAD .ts or Surpac .dtm with its .str. Coordinates are used as-is.")}
        ><Box size={14} />{" "}{tr("Import solid (DXF / OBJ / MSH)…")}</button>
        {/* TASKS.csv #802 — solid blocks (unit volumes / a block model) from the surfaces in this list */}
        <button
          onClick={() => setSurfaceSolidsOpen((v) => !v)}
          disabled={!implicitSurfaces.length}
          aria-expanded={surfaceSolidsOpen}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length ? 1 : 0.5, cursor: implicitSurfaces.length ? "pointer" : "default" }}
          title={implicitSurfaces.length ? tr("Fill a grid of blocks with the units these surfaces bound (open: unit tops; closed: solids), then add them as closed solids or a block model") : tr("Build or import a surface first: an explicit surface, an implicit model or an imported solid.") /* TASKS.csv #863 */}
        ><Box size={14} />{" "}{tr("Solid blocks from surfaces…")}</button>
        {/* TASKS.csv #570 — explicit wireframe from outlines drawn on sections */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, alignItems: "center" }} title={tr("Draw an \"Outline (closed, for a solid)\" with the same name on two or more cross-sections; this links them into a closed solid.")}>
          <select value={linkableOutline(outlineNames, wireframeName) ? wireframeName : ""} onChange={(e) => setWireframeName(e.target.value)} disabled={!outlineNames.length} style={{ ...smallSel, flex: "1 0 100%", minWidth: 0 }} aria-label={tr("Section outlines to link")}>
            <option value="">{outlineNames.length ? tr("Section outlines…") : tr("No section outlines yet")}</option>
            {outlineNames.map((o) => <option key={o.name} value={o.name} disabled={!!o.single}>{outlineOptionText(o)}</option>)}
          </select>
          <select value={wireframeEnds} onChange={(e) => setWireframeEnds(e.target.value)} style={{ ...smallSel, width: 92, flexShrink: 0 }} aria-label={tr("Ends of the solid")} title={tr("How the solid ends past the first and last outline: flat, extended half a section spacing, or pinched out half a spacing beyond")}>{/* TASKS.csv #894 */}
            <option value="flat">{tr("Flat ends")}</option><option value="extend">{tr("Extend ½ spacing")}</option><option value="pinch">{tr("Pinch out")}</option>
          </select>
          <button onClick={() => linkWireframe(wireframeName)} disabled={!linkableOutline(outlineNames, wireframeName)} title={linkDisabledReason(outlineNames, wireframeName) || undefined} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "5px 8px", opacity: linkableOutline(outlineNames, wireframeName) ? 1 : 0.5 }}>{tr("Link into a solid")}</button>
        </div>
        {/* TASKS.csv #859 — vein solid from two surfaces */}
        <div style={{ display: "flex", gap: 6, marginBottom: 8, alignItems: "center", flexWrap: "wrap" }} title={tr("A vein or dyke as a closed solid between its hangingwall and footwall surfaces (any dip, vertical included), with its true thickness")}>
          <span style={{ fontSize: "var(--font-size-xs)", width: "100%" }}>{tr("Vein solid from two surfaces")}</span>
          {[[veinHw, setVeinHw, "Hangingwall…"], [veinFw, setVeinFw, "Footwall…"]].map(([v, set, ph]) => (
            <select key={ph} value={implicitSurfaces.some((x) => x.id === v) ? v : ""} onChange={(e) => set(e.target.value)} style={{ ...smallSel, flex: "1 0 40%", minWidth: 0 }} aria-label={tr(ph)}>
              <option value="">{tr(ph)}</option>
              {implicitSurfaces.filter((x) => (!SOLID_SURFACE_TYPES.has(x.type) && x.type !== "stope") || x.type === "imported").map((x) => <option key={x.id} value={x.id}>{surfaceLabels.get(x.id) ?? x.name}</option>)}{/* imported: a wall from another package */}
            </select>
          ))}
          <button onClick={buildVeinSolid} disabled={!veinHw || !veinFw || veinHw === veinFw} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "5px 8px", opacity: veinHw && veinFw && veinHw !== veinFw ? 1 : 0.5 }}>{tr("Make the solid")}</button>
        </div>
        <input
          ref={importSolidRef}
          type="file"
          accept={SOLID_IMPORT_EXTENSIONS}
          multiple /* TASKS.csv #4620 — a Surpac .dtm is picked with its .str */
          style={{ display: "none" }}
          onChange={(e) => { const fs = [...(e.target.files || [])], dtm = fs.some((f) => /\.dtm$/i.test(f.name)); for (const f of fs) if (!(dtm && /\.str$/i.test(f.name))) importSolidFile(f, fs); e.target.value = ""; }}
        />
        {/* TASKS.csv #90 — topological relationship checking. #83 let a surface DECLARE that it sits
            below / above / must not cross another one, but nothing ever checked the geometry against
            those declarations, so a run could produce a well-triangulated surface that cuts straight
            through a unit it is declared to sit under and the app said nothing. This is the checker:
            mesh-mesh intersection plus a vertical sidedness test (src/lib/topology.js), reported into
            the same notices/toast stream every modelling run already uses. */}
        <button
          onClick={runTopologyCheck}
          disabled={!implicitSurfaces.length || topologyBusy}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length && !topologyBusy ? 1 : 0.5, cursor: implicitSurfaces.length && !topologyBusy ? "pointer" : "default" }}
          title={tr("Check the generated surfaces against their declared relationships (expand a row to declare one): wrong crossings, the wrong side of a surface, contacts folding over themselves.")}
        ><ShieldAlert size={14} /> {topologyBusy ? tr("Checking relationships…") : tr("Check relationships")}</button>
        {implicitSurfaces.length === 0 && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 10, lineHeight: 1.4 }} title={tr("Generated surfaces save with the project, so a reported volume or tonnage can be reproduced.")}>{tr("None yet: build one with Implicit surface, Explicit surface or Grade shell above, or link section outlines into a solid.")}{/* #1694 — an instruction, not changelog notes */}</div>
        )}
        <StopeRunRows stopes={stopeSurfaces} onShow={showSurfaces} onOpen={() => { goToModule("minedesign"); setToolPane("stopes"); }} />{/* #1968 — one row per stope run */}
        {implicitSurfaces.filter((s) => s.type !== "stope").map((s) => {
          const expanded = expandedSurfaceId === s.id;
          const otherSurfaces = implicitSurfaces.filter((o) => o.id !== s.id);
          const stale = staleSurfaces.get(s.id); // TASKS.csv #878
          return (
            <div key={s.id} onContextMenu={(e) => openRowMenu(e, s.name, [ // TASKS.csv #635
              { label: s.visible ? "Hide" : "Show", onClick: () => toggleImplicitSurface(s.id) },
              { label: tr("Zoom to"), onClick: () => zoomToImplicitSurface(s.id) },
              { label: tr("Rename…"), onClick: () => askPrompt("Rename surface:", s.name, (n) => { if (n?.trim()) setImplicitSurfaces((p) => p.map((x) => (x.id === s.id ? { ...x, name: n.trim() } : x))); }) }, // #1374
              { label: expanded ? "Close type & relationships" : "Type & relationships…", onClick: () => setExpandedSurfaceId(expanded ? null : s.id) },
              { label: tr("Style (colour, opacity)…"), onClick: () => setStyleTarget({ key: `surface:${s.id}`, kind: "surface", label: s.name, surfaceId: s.id, defaults: { opacity: surfaceBaseLook(implicitMeshesRef.current[s.id]).opacity } }) }, // #636
              { label: tr("Solid tools: clip, combine, trim…"), onClick: () => setSolidToolsFor(s) }, // #1950 / #1951
              "-", { label: tr("Remove…"), onClick: async () => { if (await confirmRemoveSurface(s)) removeImplicitSurface(s.id); } }])}
              style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px" }}>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => toggleImplicitSurface(s.id)} aria-label={tr("Show or hide {name}", { name: surfaceLabels.get(s.id) ?? s.name })} aria-pressed={!!s.visible} style={{ cursor: "pointer", color: s.visible ? "var(--color-accent)" : "var(--color-text-disabled)" }}>{/* #2058 */}{s.visible ? <Eye size={14} /> : <EyeOff size={14} />}</div>
                <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={tr("{vertexCount} vertices, {faceCount} faces", { vertexCount: s.vertexCount, faceCount: s.faceCount })}>{surfaceLabels.get(s.id) ?? s.name}</div>
                {/* TASKS.csv #93 — version badge, only when this surface is actually part of a lineage,
                    so a project with no re-runs looks exactly as it did before. */}
                {(() => {
                  const info = surfaceLineageInfo.byId.get(s.id);
                  if (!info || info.lineage.length < 2) return null;
                  return (
                    <span
                      style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: s.accepted ? "#20512f" : "var(--color-text-secondary)", background: s.accepted ? "#eaf3ec" : "#e8eaee", border: `1px solid ${s.accepted ? "#c6e0cb" : "var(--color-border)"}`, borderRadius: 4, padding: "1px 4px" }}
                      title={s.accepted ? tr("Version {v} of {lineage} — marked as the version you are working from (a record of your choice, not a validation of the run)", { v: info.index + 1, lineage: info.lineage.length }) : tr("Version {v} of {lineage} of this surface", { v: info.index + 1, lineage: info.lineage.length })}
                    >v{info.index + 1}/{info.lineage.length}{s.accepted ? " ✓" : ""}</span>
                  );
                })()}
                {isStaleStamp(s.params?.lithoStamp, lithoNow) && <span style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "1px 4px" }} title={tr("Built from a lithology log that has changed since (replaced, re-imported or edited). Run it again to model the log as it is now.")}>{tr("source changed")}</span>}{/* #2388 */}
                <AssayStaleBadge params={s.params} />{/* TASKS.csv #3686 — a shell made from assays that have changed since (the badge reads the store itself) */}
                {/* TASKS.csv #83 — expand: the surface's geological type and relationships (#88 constraints, #90 topology) */}
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedSurfaceId(expanded ? null : s.id)} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} title={tr("Type & relationships")}>
                  {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
                <Maximize2 size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(() => zoomToImplicitSurface(s.id), tr("Zoom to surface \"{name}\"", { name: s.name }))} />
                <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(async () => { if (await confirmRemoveSurface(s)) removeImplicitSurface(s.id); }, tr("Remove surface \"{name}\"", { name: s.name }))} />
              </div>
              {stale && <div style={{ padding: "0 8px 6px", fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)" }}>{stale}</div>}
              <DrawnWrongNote of={s} />{/* #5393 */}
              {expanded && (
                <div style={{ padding: "0 8px 8px", borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>
                  {/* TASKS.csv #91/#92 — data-support display for surfaces that carry a classification. */}
                  {s.surfaceSupportCounts && (
                    <div style={{ marginBottom: 8 }}>
                      <button data-btn-own=""
                        onClick={() => toggleSurfaceSupportColors(s.id)}
                        style={{ width: "100%", padding: "5px 0", borderRadius: 5, fontSize: "var(--font-size-sm)", cursor: "pointer", border: "1px solid var(--color-border-light)", background: s.supportColored ? "#eef3ee" : "transparent", color: "var(--color-text-secondary)" }}
                      >
                        {s.supportColored ? tr("Show normal colours") : tr("Colour by data support")}
                      </button>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 5, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                        {["interpolated", "extrapolated", "unsupported"].map((k) => (
                          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <span style={{ width: 8, height: 8, borderRadius: 2, background: SUPPORT_COLORS[k], display: "inline-block" }} />
                            {(s.surfaceSupportCounts[k] || 0).toLocaleString()} {k}
                          </span>
                        ))}
                      </div>
                      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.45 }}>{tr("Counted over this surface's vertices. Green: its composites bracket it on all three axes from at least two holes. A data-support measure, not a confidence interval or kriging variance.")}</div>
                    </div>
                  )}
                  <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>{tr("Type")}<select value={s.type || "other"} onChange={(e) => setSurfaceType(s.id, e.target.value)} style={{ ...smallSel, width: "100%", marginTop: 3 }}>
                      {SURFACE_TYPES.map((t) => <option key={t.key} value={t.key}>{tr(t.label)}</option>)}{/* tr: TASKS.csv #893 */}
                    </select>
                  </label>
                  {/* TASKS.csv #804 — Matt: "I change the type of mineralization but it doesn't do anything". Say what it does. */}
                  <div style={{ fontSize: "var(--font-size-xs)", color: SOLID_SURFACE_TYPES.has(s.type) && expandedSurfaceVolume?.openEdgeCount > 0 ? "var(--color-warn-text)" : "var(--color-text-muted)", marginTop: -2, marginBottom: 8, lineHeight: 1.45 }}>
                    {SOLID_SURFACE_TYPES.has(s.type) && expandedSurfaceVolume?.openEdgeCount > 0 /* #4755 — open edges only, not a withheld volume */
                      ? tr("To get solids from contact surfaces, use \"Solid blocks from surfaces…\" above, then \"Add unit volumes (closed)\": this surface is open ({n} open edges), so it has no inside.", { n: expandedSurfaceVolume.openEdgeCount.toLocaleString() })
                      : tr("The type is a label, not a change to the mesh: \"Check relationships\" reads it, it decides which closed surfaces Grade estimation can restrict to, and it sets the role \"Solid blocks from surfaces\" proposes.")}
                  </div>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginBottom: 4 }}>{tr("Relationships to other surfaces")}</div>
                  {(s.relationships || []).length === 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("None declared.")}</div>}
                  {(s.relationships || []).map((r, i) => {
                    const target = implicitSurfaces.find((o) => o.id === r.targetId);
                    const relLabel = RELATION_TYPES.find((rt) => rt.key === r.relation)?.label || r.relation;
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)", marginBottom: 4 }}>
                        <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {relLabel} <span style={{ color: "var(--color-text-secondary)" }}>{target ? target.name : tr("(removed surface)")}</span>
                        </div>
                        <X size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => removeSurfaceRelationship(s.id, i), tr("Remove this relationship from surface \"{name}\"", { name: s.name }))} />
                      </div>
                    );
                  })}
                  {otherSurfaces.length > 0 ? (
                    <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                      <select value={relationDraft.relation} onChange={(e) => setRelationDraft((p) => ({ ...p, relation: e.target.value }))} style={{ ...smallSel, flex: 1 }}>
                        {RELATION_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                      <select value={relationDraft.targetId} onChange={(e) => setRelationDraft((p) => ({ ...p, targetId: e.target.value }))} style={{ ...smallSel, flex: 1 }}>
                        <option value="">{tr("— surface —")}</option>
                        {otherSurfaces.map((o) => <option key={o.id} value={o.id}>{surfaceLabels.get(o.id) ?? o.name}</option>)}
                      </select>
                      <button
                        onClick={() => { if (relationDraft.targetId) { addSurfaceRelationship(s.id, relationDraft.relation, relationDraft.targetId); setRelationDraft((p) => ({ ...p, targetId: "" })); } }}
                        className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "4px 8px" }}
                      >+</button>
                    </div>
                  ) : (
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Generate another surface to declare a relationship to it.")}</div>
                  )}

                  {/* TASKS.csv #52 (d) — CROSS-CUTTING. The stack tool excludes veins and dykes by
                      design (see #61), so a dyke and the contacts it cuts were previously two
                      unrelated meshes drawn through each other. This applies the cut. */}
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 10, marginBottom: 4, borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>{tr("Cross-cutting")}</div>
                  {otherSurfaces.length > 0 ? (
                    <>
                      <div style={{ display: "flex", gap: 4 }}>
                        <select value={cutterDraft} onChange={(e) => setCutterDraft(e.target.value)} style={{ ...smallSel, flex: 1 }}>
                          <option value="">{tr("— cut this surface with… —")}</option>
                          {otherSurfaces.map((o) => <option key={o.id} value={o.id}>{surfaceLabels.get(o.id) ?? o.name}</option>)}
                        </select>
                        <button
                          disabled={!cutterDraft || crossCutBusy}
                          onClick={() => runCrossCut(s.id, cutterDraft)}
                          className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "4px 8px", opacity: !cutterDraft || crossCutBusy ? 0.5 : 1, cursor: !cutterDraft || crossCutBusy ? "default" : "pointer" }}
                        >{crossCutBusy ? tr("Cutting…") : tr("Apply")}</button>
                      </div>
                      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.45 }}>{tr("A closed body removes the surface inside it; an open one (a fault) splits it in two, without displacement. Regenerating either undoes the cut.")}</div>
                    </>
                  ) : (
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Model a dyke, vein or fault to cut this surface with it.")}</div>
                  )}

                  {/* TASKS.csv #140 — volume/tonnage. Only meaningful for a genuinely closed solid, so a
                      non-watertight mesh (e.g. a clipped-open surface, a fault plane, a draped contact
                      sheet) still shows the raw divergence-theorem number but flags it rather than
                      presenting it with false confidence. */}
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 10, marginBottom: 4, borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>{tr("Volume & tonnage")}</div>{s.params?.shellOf && <NarrowRangeNote of={s} />}
                  {implicitMeshesRef.current[s.id]?.userData?.lod && lodSeq >= 0 && ( /* TASKS.csv #795 */
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Drawn with {n} of {m} triangles to keep the view smooth; volumes, sections and exports use the full mesh.", { n: Math.round(implicitMeshesRef.current[s.id].userData.lod.triangles).toLocaleString(), m: Math.round(implicitMeshesRef.current[s.id].userData.lod.full).toLocaleString() })}</div>
                  )}
                  {expandedSurfaceVolume ? (
                    <>
                      {/* TASKS.csv #268 — computeMeshVolume documents that it assumes scene units are
                          metres; the panel printed m³/t unconditionally. A project left in geographic
                          degrees, or in feet, produced a confidently-labelled number in the wrong unit
                          with no complaint. dataQC already warns about a missing EPSG; that warning
                          never reached here. */}
                      {isMetricProjectedEpsg(project?.epsg) !== true ? (
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-icon-strong)", lineHeight: 1.45, marginBottom: 6 }}>
                          {tr("{v} Set a projected, metre-based CRS (Project settings) to report m³ or tonnes: volume and tonnage assume metres. The mesh is unaffected.", { v: project?.epsg
                            ? tr("This project's CRS (EPSG:{epsg}) isn't a projected, metre-based system — or isn't one GeoStrix can confirm as one.", { epsg: project.epsg })
                            : tr("No CRS is set for this project.") })}</div>
                      ) : s.params?.volumeWithheld ? ( /* TASKS.csv #1683 — a unit body that does not contain the intervals it was built from */
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-icon-strong)", lineHeight: 1.45, marginBottom: 6 }}>
                          {s.params.volumeWithheldWhy === "far" /* #4205 */ ? tr("No volume (far from the logs)") /* the shares: the Alteration pane's Result step */
                            : tr("Rebuild this body with a smaller cell and a search near the logged intervals: it holds only {n} of the {m} {code} sample points it was built from, so no volume or tonnage.", { n: s.params.samplesInside?.inside ?? 0, m: s.params.samplesInside?.of ?? 0, code: s.params.target })}</div>
                      ) : volumeWithheld(s) ? ( /* TASKS.csv #5540 — the pane's rule (#4257): the row printed 11.2 Mm³ and 17.9 Mt where the pane said Withheld */
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-icon-strong)", lineHeight: 1.45, marginBottom: 6 }}>{tr("Closed at the search radius: no volume.")}</div>
                      ) : (
                      <>
                      {expandedSurfaceVolume.watertight && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 4 }}>{tr("Volume:")}{" "}<strong title={`${Math.round(expandedSurfaceVolume.volumeM3).toLocaleString()} m³`}>{Number(expandedSurfaceVolume.volumeM3.toPrecision(3)).toLocaleString()} m³</strong>{/* title: #3284 */}{expandedSurfaceVolume.unchecked && ` (${tr("unchecked")})`}
                      </div>}{/* #1229 */}
                      {expandedSurfaceVolume.watertight && s.type === "vein_solid" && <VeinParts params={s.params} volumeM3={expandedSurfaceVolume.volumeM3} />}{/* #5585 */}
                      {/* TASKS.csv #257 — an ARTIFICIALLY closed shell is watertight, so the old
                          !watertight-only caution never fired for the single most misleading case in
                          the whole tool. Closure mode is recorded on the surface at generation time. */}
                      {s.closure === "artificial" && <ClosureNote type={s.type} params={s.params} /* #2693 */ />}{/* #1689 — worded for the kind of body */}
                      {/* TASKS.csv #263 — the watertight test is a manifold test, not a connectivity
                          test: two disjoint balloons 200 m apart are each closed and report as one
                          volume. Union-find over the indexed mesh says how many bodies there really are. */}
                      {expandedSurfaceVolume.componentCount > 1 && (
                        <div style={{ fontSize: "var(--font-size-xs)", color: "#a5691f", marginBottom: 6, lineHeight: 1.45 }}>{expandedSurfaceVolume.watertight ? tx("This shell is {bodies} totalling {vol} m³, not one continuous body.", { bodies: <strong>{tr("{n} separate bodies", { n: expandedSurfaceVolume.componentCount })}</strong>, vol: <span title={`${Math.round(expandedSurfaceVolume.volumeM3).toLocaleString()} m³`}>{Number(expandedSurfaceVolume.volumeM3.toPrecision(3)).toLocaleString()}</span> }) /* #3284 — the Volume line's figure */ : tr("This shell is {n} separate pieces, not one continuous body.", { n: expandedSurfaceVolume.componentCount }) /* #2219 */}</div>
                      )}
                      {/* TASKS.csv #4755 — closed (no open edge) but its volume withheld (#4697: its faces cannot all be turned one way): said
                          plainly, not "open (0 open edges)" */}
                      {!expandedSurfaceVolume.watertight && !expandedSurfaceVolume.openEdgeCount && expandedSurfaceVolume.triangleCount > 0 && (
                        <div style={{ fontSize: "var(--font-size-xs)", color: "#a5691f", marginBottom: 6 }} title={expandedSurfaceVolume.crossing ? tr("Surfaces cross.") : tr("Its faces can't all point one way.")}>{tr("No volume (no inside)")}</div>
                      )}
                      {!expandedSurfaceVolume.watertight && expandedSurfaceVolume.openEdgeCount > 0 && (
                        <div style={{ fontSize: "var(--font-size-xs)", color: "#a5691f", marginBottom: 6, lineHeight: 1.4 }}>{tr("{v} It may be a single contact or fault sheet, clipped to a modelling domain, or a shell reaching the estimated region's edge (closed there only with \"Close shell artificially\").", { v: tr(expandedSurfaceVolume.openEdgeCount === 1 ? "This surface isn't a closed solid ({n} open edge)." : "This surface isn't a closed solid ({n} open edges).", { n: expandedSurfaceVolume.openEdgeCount }) })}</div>
                      )}
                      {/* TASKS.csv #270 (LOW-2) — a tonnage with no grade beside it invites quoting the
                          CUTOFF as the grade. Report the interpolated mean inside the shell instead. */}
                      {s.params?.meanGradeInShell != null && (
                        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 4 }}>{tr("Mean interpolated grade inside the shell:")}{" "}<strong title={String(s.params.meanGradeInShell)}>{Number(s.params.meanGradeInShell.toPrecision(4)).toLocaleString()} {PRECIOUS_METALS.has(s.params.element) && s.params.unit === "ppm" ? "g/t" : s.params.unit}</strong>{/* 4 significant figures: #3284 */}
                          <span style={{ color: "var(--color-text-muted)" }}>{" "}{tr("— not a resource grade (no dilution, no recovery, no declustering; it is the mean of the interpolated cells at or above the {cutoff} cut-off).", { cutoff: s.params.cutoff })}</span>
                        </div>
                      )}
                      {expandedSurfaceVolume.watertight && <SurfaceTonnage s={s} volumeM3={expandedSurfaceVolume.volumeM3} sgRows={layers.sg} traces={tracesRef.current} geometry={implicitMeshesRef.current[s.id]?.geometry} onDensity={(d, from) => setSurfaceDensity(s.id, d, from)} smallSel={smallSel} />}{/* #1690; open: no tonnage, #2219 */}
                      </>
                      )}
                      {/* TASKS.csv #270 (LOW-3) — the parameter block that produced this surface, so a
                          number can be reproduced and audited rather than re-derived from memory. */}
                      {s.params && (
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 8, lineHeight: 1.5 }}>
                          <div style={{ color: "var(--color-text-muted)", marginBottom: 2 }}>{tr("Parameters used")}</div>
                          {/* BUG FIXED HERE, found by live verification for TASKS.csv #52 (d): this line
                              formatted the NUMERIC grade-shell parameter block unconditionally, for every
                              surface that had any params at all. A vein/dyke (#144) or a GemPy stack
                              surface has no `cellsEstimated`, so expanding its row threw
                              "Cannot read properties of undefined (reading 'toLocaleString')" and the
                              whole 3D view went to the error boundary. Reproduced against the Harry
                              sample: build a vein, expand its row, crash. The numeric line now renders
                              only for the surfaces it describes; everything else gets its own parameter
                              block printed generically, which is strictly more than it had before. */}
                          {s.params.cellsEstimated != null && s.params.element ? (
                            <>{tr("{el} cut-off {cutoff} {unit} · {method} · search {search} m{unlimited} · {cell} m cells · pad {pad} m · {samples} · cap {cap} · min {minHoles} hole(s) · QC {qc} · closure {closure} · {points} sample points · {cells} cells estimated{single}", {
                              el: s.params.element, cutoff: s.params.cutoff, unit: s.params.unit, method: String(s.params.method).toUpperCase(), search: Math.round(s.params.searchRadiusM),
                              unlimited: s.params.searchRadiusWasUnlimited ? tr(" (unlimited)") : "", cell: s.params.cellSizeM, pad: s.params.paddingM,
                              samples: s.params.composited ? tr("{n} m composites", { n: s.params.compositeLengthM }) : tr("raw intervals"), cap: s.params.capValue == null ? tr("none") : s.params.capValue,
                              minHoles: s.params.minHoles, qc: s.params.includeQAQC ? tr("included") : tr("excluded"), closure: s.params.closure, points: s.params.samplePoints,
                              cells: s.params.cellsEstimated.toLocaleString(), single: s.params.singleHoleCells ? tr(" ({n} from a single hole)", { n: s.params.singleHoleCells.toLocaleString() }) : "" })}{s.params.anisotropy && trendRatioText(s.params.anisotropy) ? tr(" · trend \"{name}\" {ratios}{ell}", { name: s.params.anisotropy.trend || "", ratios: trendRatioText(s.params.anisotropy), ell: s.params.searchEllipsoidM ? tr(", ellipsoid {e} m", { e: s.params.searchEllipsoidM.join(" × ") }) : "" }) : ""}{/* #2423 */}{s.params.domain ? tr(" · inside \"{solid}\"", { solid: s.params.domain }) : ""}{s.params.modelArea ? tr(" · model area: {area}", { area: s.params.modelArea }) : ""}{/* #2783 — the restricting solid and the Model area the params record */}</>
                          ) : (
                            <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "1px 8px" }}>{/* #3993: minmax(0, ...) so a long unbroken value can't widen the panel */}
                              {paramRows(expandedSurfaceVolume?.crossing ? withoutVolume(s.params) : s.params).map(({ key: k, label, text }) => ( /* #1378 */
                                <React.Fragment key={k}>
                                  <div style={{ color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>{tr(label)}</div>
                                  {/* Objects (the #52 (c) intercept-set stamp, the #52 (d) truncation log) are
                                      printed rather than skipped: a parameter block that quietly omits half of
                                      what produced the surface is worse than a slightly ugly one. */}
                                  <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>{text}</div>
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                          <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{tr("Generated {when}. Saved with the project, so this record — and the surface it describes — survives a restart; the mesh export carries the same stamp.", { when: surfaceMadeAt(s.params)?.toLocaleString() ?? tr("at an unrecorded time") })}</div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("No mesh geometry found for this surface.")}</div>
                  )}

                  {/* TASKS.csv #145 — manual sculpting of this surface, plus its hand-edit provenance.
                      Placed directly under the volume/tonnage block on purpose: an edit changes the
                      enclosed volume, and the number it changes is the one immediately above. */}
                  {/* TASKS.csv #879 — an explicit surface is rebuilt from its picks on every edit, which would silently undo a
                      sculpt while its hand-edit stamp stayed: it is edited through its picks instead */}
                  {s.type === "explicit_surface"
                    ? <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 6 }}>{tr("Explicit surfaces are not sculpted (a rebuild would undo it): edit picks in the Explicit surface pane.")}</div>
                    : <SculptPanel surface={s} sculpt={sculpt} pBtn={pBtn} smallSel={smallSel} />}
                  {s.closure !== "closed" && !["unit_volume", "vein_solid", "explicit_wireframe"].includes(s.type) && ( // TASKS.csv #895 — an offset copy (open surfaces; an imported sheet too)
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }} title={tr("A copy of this surface moved along its normal (a true thickness, positive = its upper side) or vertically, e.g. a hangingwall from a footwall plus the vein's width.")}>
                      <span style={{ flexShrink: 0 }}>{tr("Offset copy")}</span>
                      <NumberInput allowEmpty step={1} value={offsetIn[s.id]?.d === "" ? null : offsetIn[s.id]?.d ?? null} placeholder="m" onChange={(v) => setOffsetIn((p) => ({ ...p, [s.id]: { ...p[s.id], d: v == null ? "" : String(v) } }))} style={{ ...smallSel, width: 56 }} aria-label={tr("Offset distance (m)")} />
                      <select value={offsetIn[s.id]?.mode || "normal"} onChange={(e) => setOffsetIn((p) => ({ ...p, [s.id]: { ...p[s.id], mode: e.target.value } }))} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Offset direction")}>
                        <option value="normal">{tr("along its normal")}</option><option value="vertical">{tr("vertically")}</option>
                      </select>
                      <button onClick={() => makeOffsetSurface(s)} disabled={!(Number(offsetIn[s.id]?.d) !== 0 && Number.isFinite(Number(offsetIn[s.id]?.d))) || (offsetIn[s.id]?.mode !== "vertical" && !!metresBlock())} title={offsetIn[s.id]?.mode !== "vertical" ? metresBlock() || undefined : undefined} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "3px 7px" }}>{tr("Make")}</button>
                    </div>
                  )}
                  {(boundaries || []).length > 0 && ( // TASKS.csv #895 — a copy cut to a project boundary
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }} title={tr("A copy of this surface cut to the inside of a project boundary in plan, exactly at the boundary. The original is unchanged.")}>
                      <span style={{ flexShrink: 0 }}>{tr("Clip to")}</span>
                      <select value={clipIn[s.id] || ""} onChange={(e) => setClipIn((p) => ({ ...p, [s.id]: e.target.value }))} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Boundary to clip to")}>
                        <option value="">{tr("Boundary…")}</option>
                        {boundaries.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      <button onClick={() => makeClippedSurface(s)} disabled={!clipIn[s.id]} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "3px 7px" }}>{tr("Make")}</button>
                    </div>
                  )}

                  {/* TASKS.csv #93 — VERSIONS. Re-running a tool already produces a second surface; this
                      is where the user says the second one is a re-run OF the first, which is what makes
                      the two comparable and what "accept" then chooses between. Linking never moves or
                      copies a mesh — it writes one id — so it costs nothing at save time. */}
                  {(() => {
                    const info = surfaceLineageInfo.byId.get(s.id);
                    const chain = info ? info.lineage : [s];
                    const vNum = info ? info.index + 1 : 1;
                    const cands = candidatePredecessors(implicitSurfaces, s.id);
                    return (
                      <>
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 10, marginBottom: 4, borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>{tr("Version {n} of {total}", { n: vNum, total: chain.length })}
                          {s.accepted && <span style={{ color: "#20512f", background: "#f1f7f2", border: "1px solid #c6e0cb", borderRadius: 4, padding: "1px 5px", marginLeft: 6 }}>{tr("accepted")}</span>}
                        </div>
                        <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
                          <span style={{ flexShrink: 0 }}>{tr("New version of")}</span>
                          <select
                            value={s.supersedes || ""}
                            onChange={(e) => setSurfaceSupersedes(s.id, e.target.value)}
                            style={{ ...smallSel, flex: 1, minWidth: 0 }}
                            title={tr("Record that this run replaces an earlier one. Both runs stay in the project — this only links them so they can be compared.")}
                          >
                            <option value="">{tr("— nothing (this is an original run) —")}</option>
                            {cands.map((c) => <option key={c.id} value={c.id}>{surfaceLabels.get(c.id) ?? c.name}</option>)}
                          </select>
                        </label>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            onClick={() => setCompareVersionsFor(s.id)}
                            disabled={chain.length < 2}
                            className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)", opacity: chain.length < 2 ? 0.5 : 1, cursor: chain.length < 2 ? "default" : "pointer" }}
                            title={chain.length < 2 ? tr("Link this surface to an earlier run first") : tr("Compare this version against another run of the same surface: volume delta, how far the surface moved, and which parameters changed")}
                          ><GitCompare size={12} />{" "}{tr("Compare versions…")}</button>
                          <button
                            onClick={() => acceptSurfaceVersion(s.id)}
                            className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }}
                            title={tr("Mark this run as the version you work from. The other versions are hidden, not deleted; it is not a check that this run is correct.")}
                          ><Check size={12} /> {s.accepted ? tr("Accepted") : tr("Accept this version")}</button>
                        </div>
                        {chain.length > 1 && (
                          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.45 }}>{tr("Each version keeps its own mesh and parameters and costs space in the project file. Delete one with the × on its row.")}</div>
                        )}
                      </>
                    );
                  })()}

                  {/* TASKS.csv #143 — export to a standard mesh format, at real-world project coordinates
                      (not GeoStrix's internal scene-space), for handoff to other software. */}
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 10, marginBottom: 4, borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>{tr("Export mesh")}</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button onClick={() => exportImplicitSurface(s.id, "obj")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("Wavefront OBJ — universal, human-readable")}>{tr("OBJ")}</button>
                    <button onClick={() => exportImplicitSurface(s.id, "dxf")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("AutoCAD DXF (3DFACE) — Vulcan/Surpac/Datamine and most mining software read this")}>{tr("DXF")}</button>
                    <button onClick={() => exportImplicitSurface(s.id, "glb")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("glTF Binary — modern standard, keeps normals, good for Blender/web viewers")}>{tr("glTF")}</button>
                    <button onClick={() => exportImplicitSurface(s.id, "vtk")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("VTK (legacy) — opens in ParaView and PyVista")}>{tr("VTK")}</button>
                    <button onClick={() => exportImplicitSurface(s.id, "omf")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("Open Mining Format v1 — Leapfrog, Datamine, Vulcan, Micromine and Geosoft read it")}>{tr("OMF")}</button>
                    <button onClick={() => exportImplicitSurface(s.id, "ts")} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("GOCAD TSurf (.ts) — Leapfrog, SKUA-GOCAD and most 3D geology software import it")}>{tr("TSurf")}</button>{/* #3149 */}
                  </div>
                  {s.params?.inputs && ( /* TASKS.csv #1101 */
                    <button onClick={() => exportImplicitSurface(s.id, "inputs")} className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0, padding: "5px 6px", fontSize: "var(--font-size-sm)" }} title={tr("This GemPy run's interface points and orientations, as GemPy's surface_points.csv and orientations.csv (world coordinates, with nuggets), to check or rebuild the model in GemPy or Leapfrog")}>{tr("Model inputs (GemPy CSV)")}</button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {(!basicTools || domains.length > 0) && (<>
        <div className="ge-section-label" style={{ marginTop: 16 }}>{tr("Domains")}</div>
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 8, lineHeight: 1.4 }}>{tr("A domain is one or more faults plus a side of each (AND), so it can lie between two faults. Pick fault surfaces below; with none, or a deleted one, it matches everything. Saved with the project.")}</div>
        {(() => { const faultSurfaces = implicitSurfaces.filter((s) => s.type === "fault"); return (
        <>
        {domains.length === 0 && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 8, lineHeight: 1.4 }}>{tr("None yet.")}</div>
        )}
        {domains.map((d) => {
          const expanded = expandedDomainId === d.id;
          return (
            <div key={d.id} style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px" }}>
                <GitFork size={14} style={{ color: "var(--color-text-secondary)", flexShrink: 0 }} />
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedDomainId(expanded ? null : d.id)} style={{ cursor: "pointer", flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={tr(d.constraints.length === 1 ? "{constraints} constraint" : "{constraints} constraints", { constraints: d.constraints.length })}>{d.name}</div>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedDomainId(expanded ? null : d.id)} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }}>
                  {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
                <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => deleteDomain(d.id), tr("Delete domain \"{name}\"", { name: d.name }))} />
              </div>
              {expanded && (
                <div style={{ padding: "0 8px 8px", borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginBottom: 4 }}>{tr("Fault-side constraints")}</div>
                  {d.constraints.length === 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("None declared — matches the whole property.")}</div>}
                  {d.constraints.map((c, i) => {
                    const fault = implicitSurfaces.find((s) => s.id === c.faultId);
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)", marginBottom: 4 }}>
                        <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {fault ? fault.name : tr("(deleted fault)")} <span style={{ color: "var(--color-text-secondary)" }}>{tr("— side {v}", { v: c.side === 1 ? "A" : "B" })}</span>
                        </div>
                        <button onClick={() => flipDomainConstraint(d.id, i)} title={tr("Flip side")} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "3px 7px", fontSize: "var(--font-size-xs)" }}>{tr("Flip")}</button>
                        <X size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => removeDomainConstraint(d.id, i), tr("Remove this fault constraint from domain \"{name}\"", { name: d.name }))} />
                      </div>
                    );
                  })}
                  {faultSurfaces.length > 0 ? (
                    <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                      <select value={domainConstraintDraft.faultId} onChange={(e) => setDomainConstraintDraft((p) => ({ ...p, faultId: e.target.value }))} style={{ ...smallSel, flex: 1 }}>
                        <option value="">{tr("— fault surface —")}</option>
                        {faultSurfaces.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                      <select value={domainConstraintDraft.side} onChange={(e) => setDomainConstraintDraft((p) => ({ ...p, side: Number(e.target.value) }))} style={{ ...smallSel, width: 68 }}>
                        <option value={1}>{tr("Side A")}</option>
                        <option value={-1}>{tr("Side B")}</option>
                      </select>
                      <button
                        onClick={() => { if (domainConstraintDraft.faultId) { addDomainConstraint(d.id, domainConstraintDraft.faultId, domainConstraintDraft.side); setDomainConstraintDraft((p) => ({ ...p, faultId: "" })); } }}
                        className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "4px 8px" }}
                      >+</button>
                    </div>
                  ) : (
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("No fault surfaces yet — generate one with the Structural tool above and set its type to \"Fault\".")}</div>
                  )}
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 8 }}>{tr("{n} of {total} collars fall inside this domain (collar-only estimate — the modelling tools above classify each control point individually).", { n: countCollarsInDomain(d, pointInDomain), total: collars.length })}</div>
                </div>
              )}
            </div>
          );
        })}
        </>
        ); })()}
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => askPrompt("Domain name?", "", (name) => { if (name && name.trim()) setExpandedDomainId(addDomain(name.trim())); })} style={{ cursor: "pointer", padding: "8px 10px", background: "var(--color-bg-subtle)", border: "1px dashed var(--color-border-light)", borderRadius: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", textAlign: "center", marginBottom: 4 }}>{tr("+ Domain")}</div>
        </>)}
        </>;
}
