import { makeEta } from "../lib/runEta.js"; // TASKS.csv #3876
import React, { useEffect, useMemo, useRef, useState } from "react";
import { trendRatioText } from "../lib/trend.js"; // TASKS.csv #2423
import CompositeLengthNote from "./CompositeLengthNote.jsx"; // TASKS.csv #2549
import { belowDrilling } from "../lib/belowDrilling.js"; // TASKS.csv #2546
import { buildMeshQuery, isPointInsideMesh, isMeshClosed } from "../lib/meshQuery.js"; // TASKS.csv #517
import { meshVolume } from "../lib/unitVolumes.js"; // TASKS.csv #4232 (10)
import { validateSolidAsync } from "../lib/solidValidateClient.js"; // TASKS.csv #860, #3791 — the solid's check in a worker, kept for the session
import { compositeDownholeSliced, samplePointsSliced } from "../lib/compositeSliced.js"; // TASKS.csv #3105 — compositing in slices of holes; placing: #3111
import { nextTask } from "../lib/compactTable.js"; // TASKS.csv #6102 — a pause, not a timer: a minimized window's timers run about once a second
import { rawSampleIntervals, capAudit, lengthWeightedPercentile, gradeUnitLabel, resolvedSegments } from "../lib/geochem.js"; // gradeUnitLabel: #2218; // rawSampleIntervals: #571; lengthWeightedPercentile: #1573
import { useCapAudit } from "./CapAuditHint.jsx"; // TASKS.csv #533
import MetalAtRiskTable from "./MetalAtRiskTable.jsx"; // TASKS.csv #5779 — in view before the run
import EstimateCheck, { checkNotes } from "./EstimateCheck.jsx"; // TASKS.csv #1051
import GradeEstimationCrossVal from "./GradeEstimationCrossVal.jsx"; // TASKS.csv #4963 — the hole-out check
import { useEstimationHeights, HeightsNotes } from "./GradeEstimationHeights.jsx"; // TASKS.csv #5543
import { heightsText } from "./GradeEstimationHeightsRecord.jsx";
import { heightsStale } from "../lib/heightsPrint.js";
import { AlongField, AlongReachText, useAlong } from "./AlongSurface.jsx"; // TASKS.csv #5990
import { alongInText, alongName, alongReachText, notForTonnes, staleText } from "../lib/alongText.js";
import { alongStale } from "../lib/alongSurface.js";
import { alongPlan } from "../lib/alongPlan.js";
import { NEAR_UNSAMPLED_HOLES } from "../lib/unsampledFlags.js"; // TASKS.csv #3065
import { isNonMetal } from "../lib/nonMetal.js"; // TASKS.csv #3497
import { estimateCheck, swath } from "../lib/estimateCheck.js"; // TASKS.csv #3060 — worked out during the run
import { metalRecord } from "../lib/metalCarriers.js"; // TASKS.csv #3784
import { excludeQAQC, labAssays } from "../lib/qaqc.js"; // TASKS.csv #266
import { MAX_BLOCKS, ESTIMATION_METHODS, summarizeSupport, supportBeyondReach, retallyKeptCells, perHoleCap, unlimitedReach } from "../lib/estimation.js"; // retallyKeptCells: #2106
import { BLOCK_MODEL_BUDGETS, MAX_BLOCK_MODEL_BUDGET, blockModelBudgetNote, cellToFit, blockModelLattice, snapBoundsToLattice, overlapBox, blockModelExtent /* #2729 */, krigingVarianceLabel } from "../lib/estimationMeta.js"; // TASKS.csv #626; block-model budgets: #661
import { runEstimation } from "../lib/estimationClient.js"; // TASKS.csv #520 — off the UI thread
import { memberCapProposal } from "../lib/memberCaps.js"; // TASKS.csv #3271
import { isBlastHole } from "../lib/holeType.js"; // TASKS.csv #6117
import { setChoices, setOthers, newSetId, setRecord, memberName, domainNameSuffix, trimLikeSliced, isAir, filterSliced, memberSummary, MAX_SET_ELEMENTS, MEMBER_OWN_KEYS, memberMethodFor, sharesPrimarySearch, drilledRecord, meanRecord } from "../lib/estimateSet.js"; // TASKS.csv #3014 — several elements in one run
import { makeReachClient } from "../lib/blockReachClient.js"; // TASKS.csv #1416; in a worker: #1579
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #2552
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2552
import { sampledByHole, unsampledDrillPoints } from "../lib/insideSampling.js"; // TASKS.csv #2596
import { verticalReach } from "../lib/blockReach.js"; // TASKS.csv #2422 — a flat trend's vertical reach, as the estimator counts it
import { desurveyHole, pointOnTrace } from "../lib/desurvey.js"; // pointOnTrace: #3592
import { sampleSpacing } from "../lib/sampleSpacing.js"; // TASKS.csv #3592 — the spacing at the samples
import { volumeWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5540
import { levelCellHeight, followLevelHeight } from "../lib/viewer/thinBodyCells.js"; // TASKS.csv #5571
import { estimatePlane, gradeShellOf, ownShellFor, sameVolumeMajorM, ellipsoidAxesM } from "../lib/estimatePlane.js"; // TASKS.csv #3679 — the shell's search, for the estimate
import { classStops, visibleOnLattice, elementClasses, openFrom /* #5530 */ } from "../lib/viewer/modelLegendOnAdd.js"; // TASKS.csv #3596
import { sameLattice } from "../lib/densityFromModel.js"; // TASKS.csv #3596 — one model of a grid shown
import { gradeStops } from "../lib/inversion.js"; // TASKS.csv #702
import { LAYER_META } from "../lib/layers.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import PreviewPlan from "./PreviewPlan.jsx"; // TASKS.csv #5290 — the two live previews
import { usePreviewJob, PREVIEW_SLICE } from "../lib/usePreviewJob.js"; // TASKS.csv #5290
import { previewLevel, searchOutline, gradeStretch, levelCentre } from "../lib/searchPreview.js"; // TASKS.csv #5290
import { Field, Figures, MoreMenu, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { Cautions, NotAnEstimate, StaleLine, Stat, TuneGroup, TuneGroups, choiceBox, choiceRow, stats, wide } from "./windowParts.jsx";
import { Tick, amber, muted, num } from "../modules/viewer/panes/paneParts.jsx";
import UnsampledColumn from "../modules/viewer/panes/UnsampledColumn.jsx"; // the choice as the Grade shell pane draws it
import { usePrompt } from "./usePrompt.jsx";
import { volumeLines } from "./GradeEstimationVolumes.jsx";
import { volumeAbove, farShare, farShares, farRecord } from "../lib/estimateVolumes.js"; // TASKS.csv #5613, #6077
import { withheldText } from "../lib/shellWithheld.js"; // TASKS.csv #5720
import { withheldSolid } from "../lib/withoutFigures.js";
import ShellNotLimiting from "./ShellNotLimiting.jsx"; // TASKS.csv #5618, #5614
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune folds, with their changed count
import { infoNotice } from "../lib/notices.js"; // TASKS.csv #5866
import ErrorDetails from "./ErrorDetails.jsx"; // TASKS.csv #5287
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5287 — a failed run: what failed, how to go on, the raw words behind More
import { useStore } from "../lib/store.jsx";
import { pointInPolygon } from "../lib/pointInPolygon.js"; // TASKS.csv #1570 // TASKS.csv #135 — project desurvey method
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { trendBasis, trendSearchScales, describeTrend } from "../lib/trend.js"; // TASKS.csv #650
import { flatSearchTrend, flatSearchProposal, flatIsClear /* #5523 */ } from "../lib/estimationShape.js"; // TASKS.csv #2418
import { t as tr } from "../lib/i18n.js";
import GeochemCompositingNote from "./GeochemCompositingNote.jsx"; // TASKS.csv #2224
import CollarLevelsNote from "./CollarLevelsNote.jsx"; // TASKS.csv #2584 — the lowest collar used where collars stand on benches
import { holeSpacingSummary, zeroBlockAdvice, searchFromSpacingM } from "../lib/holeSpacing.js"; // TASKS.csv #1738; searchFromSpacingM: #2420
import { INTERPOLATED_RULE } from "../lib/samplesRound.js"; // TASKS.csv #6135
import { SPARSE_SITES } from "../lib/siteYardstick.js"; // TASKS.csv #4293
import { topCompositesWithoutBlocks } from "../lib/shellSupport.js"; // TASKS.csv #1735 // TASKS.csv #786
import { domainLayerChoices, foldDomainRows } from "../lib/domainLayers.js"; // TASKS.csv #1571; foldDomainRows: #2427
import { numericSourceChoices, sourceAssays, logPoints, sourceLabel } from "../lib/numericSources.js"; // TASKS.csv #1741 — a downhole log or a numeric layer field as the source
import DomainCaps from "./DomainCaps.jsx"; // TASKS.csv #1571
import { useCrossing } from "./useCrossing.js";
import { crossText } from "../lib/solidCrossing.js";
import { solidChoices } from "../lib/solidChoices.js"; // TASKS.csv #1578
import { lazyModal } from "../lib/lazyModal.jsx";
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2217
import { collarGroundRecord } from "../lib/collarLevelsText.js"; // TASKS.csv #3653 — the record's clause, as the dialog's note
import { stampEpsg } from "../lib/provenance.js"; // TASKS.csv #2195
import { assayStamps } from "../lib/assayStamp.js"; // TASKS.csv #3686
import { useUnsampled, unsampledResultLine, resolveUnsampled } from "./UnsampledChoice.jsx"; // resolveUnsampled: #3014 // TASKS.csv #2417 / #2542
const GradeTonnageModal = lazyModal(() => import("./GradeTonnageModal.jsx"), metresOnlyDialog(() => tr("Grade-tonnage"))); // TASKS.csv #1577 — from the result, not only from Geophysics

// TASKS.csv #117 — grade estimation into block models (not just display). Micromine-specialist AND
// Leapfrog-specialist audits both independently flagged this as the top 3D-Modelling gap: GeoStrix
// could import/display someone else's block model but had no in-app engine to populate one FROM the
// project's own composited assays — the actual "resource estimation" step both Micromine and Leapfrog
// Edge are built around. Depends on downhole compositing (#118, implemented alongside this) as its
// input — see lib/estimation.js's top comment for why kriging isn't offered here (needs a fitted
// variogram as a genuine prerequisite, not just a harder formula dropped into the same loop).
// checkedHoleIds (a Set, or null) and areaStrings (closed design strings): two more grid sources, TASKS.csv #1570
// TASKS.csv #1580 (review #1497, Lawyers) — the dialog's settings come back when it is reopened in the session, per project: a reopen
// started again on IDW, no cap, 50 m radius and an automatic cell. A value that no longer applies (an element, domain, volume or block
// model not in the project, a cap kept for another element) starts at its default.
import { lastEstimateSettings, estimateSettingsKey, onVariogramHandoff, storeEstimateSettings } from "../lib/estimateMemory.js"; // TASKS.csv #3273 — shared with the Variogram tool
import { CAP_WARN_PCT } from "../lib/capWarning.js"; // TASKS.csv #3783
import { floorElements, applyFloorModes } from "../lib/floorShare.js"; // TASKS.csv #3788
import { limitCounts, limitText, limitParams } from "../lib/limitCounts.js"; // TASKS.csv #5582
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the estimate belongs to the project it was run in
import { DRIFTS, driftLabel } from "./GradeEstimationDrift.jsx"; // TASKS.csv #4964
import { useMcpEstimate } from "./useMcpEstimate.js"; // TASKS.csv #3932 batch 3 — an AI app's build_grade_estimate runs this dialog
import { fig, mapUnit } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresOnlyDialog } from "../lib/metresOnlyLazy.js";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
export { estimateSettingsKey };
// TASKS.csv #3273 — a semivariance with separators (22,800,000, not 22800000)
const fmtSemi = (v) => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));
// TASKS.csv #4213 (Kendal review) — the blocks between holes whose samples surround them: the interpolated count less those estimated from one side
export const surroundedOf = (sc) => Math.max(0, (sc?.interpolated || 0) - Math.min(sc?.interpolated || 0, sc?.oneSided || 0));
export default function GradeEstimationModal({ modelArea = null /* #2544 */, assayStyle = null /* #3596: the holes' classes of each element */, assays: assaysProp, assayElements: assayElementsProp, layers, collars: allCollars, survey, onAddModel, onClose, onAddSurface = null /* #5990 */, volumeShells = [], trend: modelTrend = null, groundAt = null, groundSource = null, checkedHoleIds = null, areaStrings = [] }) { // groundAt: TASKS.csv #803; groundSource "terrain" | "collars": #1616
  const { desurveyMethod, voxelModels, project, customLayers = [], updateVoxelModel, startProjectJob, isSameProject, getProjectToken, generatedSurfaces /* #5543 */, terrain } = useStore(); // startProjectJob, isSameProject: #3953 // updateVoxelModel: #3596 // TASKS.csv #135 — estimation samples must sit on the same trace the 3D view draws; customLayers: #1571
  // TASKS.csv #1741 / #1708 (review #1645, Copley) — a numeric downhole log (mag susc, SG) or a numeric field of a custom layer (a SWIR
  // wavelength, a chalcopyrite %) is estimated like a grade: its rows become assay-shaped intervals under one "element"
  // TASKS.csv #4659 — the settings belong to the project this dialog was opened in (it can stay open while another is shown: File menu)
  const [openedKey] = useState(() => estimateSettingsKey(getProjectToken().key));
  const saved = useRef(lastEstimateSettings.get(openedKey) || null).current; // #1580
  const keep = (k, d, ok = () => true) => (saved && saved[k] !== undefined && ok(saved[k]) ? saved[k] : d);
  const [sourceKey, setSourceKey] = useState(() => keep("sourceKey", "assay", (k) => k === "assay" || numericSourceChoices({ layers, customLayers, models: false, logValidRange: project?.logValidRange }).some((x) => x.key === k))); // logValidRange: #3116
  const numericSources = useMemo(() => numericSourceChoices({ layers, customLayers, models: false /* #2397 — not a model of a model */, logValidRange: project?.logValidRange /* #3116 */ }), [layers, customLayers, project?.logValidRange]);
  const source = useMemo(() => numericSources.find((s) => s.key === sourceKey) || null, [numericSources, sourceKey]);
  // TASKS.csv #6117 (Matt's yes, 2026-12-31) — blast holes are left out unless asked for: they are sampled another way than core, and the model is checked against them
  const blastIds = useMemo(() => { const ids = new Set(allCollars.filter(isBlastHole).map((c) => c.hole_id)); return ids.size < allCollars.length ? ids : new Set(); }, [allCollars]);
  const [withBlast, setWithBlast] = useState(() => keep("withBlast", false)), noBlast = blastIds.size > 0 && !withBlast;
  const sourceData = useMemo(() => (source ? sourceAssays(source, { layers, customLayers }, noBlast ? { leaveOut: blastIds } : {}) : null), [source, layers, customLayers, noBlast, blastIds]);
  const collars = useMemo(() => (noBlast ? allCollars.filter((c) => !blastIds.has(c.hole_id)) : allCollars), [allCollars, blastIds, noBlast]);
  const assaysKept = useMemo(() => (noBlast ? assaysProp.filter((a) => !blastIds.has(a.hole_id)) : assaysProp), [assaysProp, blastIds, noBlast]);
  const assaysIn = sourceData ? sourceData.assays : assaysKept, assayElements = sourceData ? sourceData.assayElements : assayElementsProp;
  const [logValues, setLogValues] = useState(() => keep("logValues", false)); // log10 values: each block a geometric mean, the usual for susceptibility
  const assays = useMemo(() => labAssays(assaysIn), [assaysIn]), pxrfLeft = (assaysIn || []).length - assays.length; // #1673 — lab grades only
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  // TASKS.csv #1744 (review #1645) — only elements with a lab value (pXRF-only and empty columns cannot be estimated); #2552 / #2429 — it opens on
  // the element last used here, else the project's lead commodity (lib/preferredElement.js), not the file's first column
  const symbols = useMemo(() => { const all = assayElements.map((e) => e.symbol); if (sourceData) return all; const has = new Set(); for (const a of assays) for (const k in a.values || {}) if (Number.isFinite(a.values[k])) has.add(k); return all.filter((s) => has.has(s)); }, [assayElements, assays, sourceData]);
  const lead = useLeadCommodity();
  const [symbol, setSymbolRaw] = useState(() => keep("symbol", preferredElement(symbols, "grade", lead) || symbols[0] || "Au", (v) => sourceKey !== "assay" || symbols.includes(v)));
  const setSymbol = (v) => { setSymbolRaw(v); if (sourceKey === "assay") rememberElement("grade", v); }; // TASKS.csv #4232 (1) — one element remembered across the grade tools
  const unit = elementUnits[symbol] || "ppm";
  // TASKS.csv #3014 — other elements estimated in the same run, on the same grid, search and domain rule, added as a set (assays only)
  const [setPicked, setSetPicked] = useState(() => keep("setOthers", [], Array.isArray));
  const others = useMemo(() => (sourceKey === "assay" ? setOthers(setPicked, symbols, symbol) : []), [setPicked, symbols, symbol, sourceKey]);
  // TASKS.csv #3271 — each other element's top cut: its own P99 when its CV is over 150 % (the single-run rule), editable; empty = not capped
  const [memberCaps, setMemberCaps] = useState({});
  const [stage, setStage] = useState(null); // the element being run, while a set runs

  const [useComposites, setUseComposites] = useState(() => keep("useComposites", true));
  const [compositeLength, setCompositeLength] = useState(() => keep("compositeLength", 2));
  // TASKS.csv #262 — minCoverage was hardcoded at 0.5 here (and in the grade-shell tool), so a
  // half-missing-core composite silently counted as a full sample in the estimate with no way to
  // tighten it. Same control CompositingModal has always exposed, same 0.5 default (unchanged
  // behaviour until the user moves it).
  const [minCoverage, setMinCoverage] = useState(() => keep("minCoverage", 0.5));
  const [domainKey, setDomainKey] = useState(() => keep("domainKey", "", (k) => !k || domainLayerChoices(layers, customLayers, (x) => x).some((c) => c.key === k)));
  // TASKS.csv #1413 (review #1352) — a layer of numbers (Silvertip's RQD %) is not a domain: every distinct value became one
  // TASKS.csv #1571 (review #1497, Lawyers) — every categorical interval layer, custom layers included (Lawyers' Min Domain), is a domain choice
  const domainChoices = useMemo(() => domainLayerChoices(layers, customLayers, (k) => tr(LAYER_META[k].label)), [layers, customLayers]);
  const domainChoice = domainChoices.find((c) => c.key === domainKey) || null;
  const domainFold = useMemo(() => (domainChoice ? foldDomainRows(domainChoice.rows) : null), [domainChoice]); // #2427 — Dcb = DCB = DCb
  const domainRowsSel = domainFold ? domainFold.rows : null;
  const [capByDomain, setCapByDomain] = useState(() => (saved && saved.symbol === symbol && saved.domainKey === domainKey ? saved.capByDomain || {} : {})); // TASKS.csv #1571 — { domain value: cap }, blank = the global cap

  // TASKS.csv #265 — a collar with no recorded length used to silently contribute 300 m of grid depth
  // (`c.z - (c.length || 300)`), which combined with minSamples:1 and a 50 m search radius meant the
  // model estimated into rock no hole ever reached. Length-less collars are now excluded from the depth
  // bound entirely: the deepest survey station for that hole is used if there is one, and if NO collar
  // in the project has either, the run is refused rather than guessing.
  const surveyMaxDepth = useMemo(() => {
    const m = new Map();
    survey.forEach((sv) => {
      const d = Number(sv.depth);
      if (!Number.isFinite(d)) return;
      if (!m.has(sv.hole_id) || d > m.get(sv.hole_id)) m.set(sv.hole_id, d);
    });
    return m;
  }, [survey]);
  const collarDepth = (c) => {
    if (Number.isFinite(Number(c.length)) && Number(c.length) > 0) return Number(c.length);
    const sd = surveyMaxDepth.get(c.hole_id);
    return Number.isFinite(sd) && sd > 0 ? sd : null;
  };
  const collarsWithoutDepth = useMemo(() => collars.filter((c) => collarDepth(c) == null).length, [collars, surveyMaxDepth]);
  const collarBounds = useMemo(() => {
    if (!collars.length) return null;
    const xs = collars.map((c) => c.x), ys = collars.map((c) => c.y);
    const zs = collars.map((c) => { const d = collarDepth(c); return d == null ? null : c.z - d; }).filter((z) => z != null);
    const zTops = collars.map((c) => c.z);
    if (!zs.length) return null; // no collar has a length or a survey — nothing defensible to bound depth with
    return { xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys), zmin: arrMin(zs), zmax: arrMax(zTops) };
  }, [collars, surveyMaxDepth]);

  // TASKS.csv #521 — the grid used to be the COLLAR box in x / y and "collar z minus hole length" in z, as if every
  // hole were vertical: on Harry 93 of 3,650 composites (2.5%, 3 inclined holes) lay outside it, up to 111 m, and
  // were never estimated around, while z was padded 45 m below the deepest sample. Now the box of the desurveyed
  // traces of the holes that carry assays (the grade-shell tool already works from the samples' own box), with the
  // collar box only as the fallback when nothing can be desurveyed.
  // #1570 — the same box over a subset of the holes (the checked ones)
  const boundsOfHoles = (keep) => {
    const assayed = new Set(assays.map((a) => a.hole_id));
    const byHole = new Map();
    survey.forEach((s) => { if (!byHole.has(s.hole_id)) byHole.set(s.hole_id, []); byHole.get(s.hole_id).push(s); });
    let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity, holes = 0;
    for (const c of collars) {
      if (assayed.size && !assayed.has(c.hole_id)) continue;
      if (keep && !keep(c)) continue;
      let trace = [];
      try { trace = desurveyHole(c, byHole.get(c.hole_id) || [], desurveyMethod) || []; } catch { trace = []; }
      if (!trace.length) continue;
      holes++;
      for (const p of trace) {
        if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x; if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y;
        if (p.z < zmin) zmin = p.z; if (p.z > zmax) zmax = p.z;
      }
    }
    return holes && Number.isFinite(xmin) ? { xmin, xmax, ymin, ymax, zmin, zmax, holes } : null;
  };
  const traceBounds = useMemo(() => {
    const assayed = new Set(assays.map((a) => a.hole_id));
    const byHole = new Map();
    survey.forEach((s) => { if (!byHole.has(s.hole_id)) byHole.set(s.hole_id, []); byHole.get(s.hole_id).push(s); });
    let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity, holes = 0;
    const traces = [], traceOf = new Map(); // TASKS.csv #1416 — for the blocks within reach of the drilling; traceOf: hole -> trace, reused by the run (#3008)
    for (const c of collars) {
      if (assayed.size && !assayed.has(c.hole_id)) continue;
      let trace = [];
      try { trace = desurveyHole(c, byHole.get(c.hole_id) || [], desurveyMethod) || []; } catch { trace = []; }
      if (!trace.length) continue;
      traces.push(trace); traceOf.set(c.hole_id, trace);
      holes++;
      for (const p of trace) {
        if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x; if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y;
        if (p.z < zmin) zmin = p.z; if (p.z > zmax) zmax = p.z;
      }
    }
    return holes && Number.isFinite(xmin) ? { xmin, xmax, ymin, ymax, zmin, zmax, holes, traces, traceOf } : null;
  }, [assays, collars, survey, desurveyMethod]);

  const [padding, setPadding] = useState(() => keep("padding", 25));
  // TASKS.csv #2416 (review #2325, WA uranium) — the cell size is always a positive number: on a matched grid the over-budget button offered
  // 'Use null m blocks' and set it to null, and back on 'Fit to the drilling' the window died. A remembered null is read as the default too.
  const [cellSize, setCellSizeRaw] = useState(() => { const v = Number(keep("cellSize", 10)); return Number.isFinite(v) && v > 0 ? v : 10; });
  const setCellSize = (v) => setCellSizeRaw((p) => { const n = typeof v === "function" ? v(p) : v; return Number.isFinite(n) && n > 0 ? n : p; });
  // TASKS.csv #2418 — a cell height of its own (blank = cubic) and a flat search typed here (the vertical reach; blank = a sphere)
  const [cellHeight, setCellHeight] = useState(() => { const v = Number(keep("cellHeight", "")); return Number.isFinite(v) && v > 0 ? v : ""; });
  const [autoHeight, setAutoHeight] = useState(() => (saved?.heightAuto ? saved.cellHeight : null)), heightTyped = useRef(!!saved?.heightTyped); // #5571: the dialog's own height, or the user's
  const [heightsFrom, setHeightsFrom] = useState(() => keep("heightsFrom", "")); // TASKS.csv #5543 — "" = sea level; a surface no longer there is kept, and the run refused
  const [flatReach, setFlatReach] = useState(() => { const v = Number(keep("flatReach", "")); return Number.isFinite(v) && v > 0 ? v : ""; });
  // TASKS.csv #724 — the grid: "data" (the drilling's box + padding, as before), "model:<id>" (an existing block model's
  // cell size and origin, so the estimate's centroids coincide with it), or "origin" (the cell size above on a typed origin)
  // TASKS.csv #2425 (review #2325) — Model settings › Holes = the checked holes: the grid fits them too, as the Grade shell's does (#2059);
  // samples follow it since #2544. A remembered model match or origin still wins; a remembered 'data' box does not override the Model area.
  const areaChecked = modelArea === "checked" && checkedHoleIds?.size > 0 && collars.some((c) => !checkedHoleIds.has(c.hole_id));
  const [gridMode, setGridMode] = useState(() => keep("gridMode", areaChecked ? "checked" : "data", (g) => !(areaChecked && g === "data") && (!g.startsWith("model:") || (voxelModels || []).some((m) => m.id === g.slice(6)))));
  const [originE, setOriginE] = useState(() => keep("originE", "")); const [originN, setOriginN] = useState(() => keep("originN", "")); const [originZ, setOriginZ] = useState(() => keep("originZ", ""));
  const latticeModels = useMemo(() => (voxelModels || []).map((m) => ({ m, L: blockModelLattice(m) })).filter((x) => x.L), [voxelModels]);
  // TASKS.csv #626 — block budget, as the grade shell's (#625): a per-computer preference, 200,000 by default
  const [blockBudget, setBlockBudgetState] = useState(() => { try { return Math.min(MAX_BLOCK_MODEL_BUDGET, Number(localStorage.getItem("geostrix.estimateBlockBudget")) || MAX_BLOCKS); } catch { return MAX_BLOCKS; } });
  const setBlockBudget = (v) => { setBlockBudgetState(v); try { localStorage.setItem("geostrix.estimateBlockBudget", String(v)); } catch { /* private window */ } };
  const [method, setMethod] = useState(() => keep("method", "idw2"));
  // TASKS.csv #709 — ordinary kriging's variogram: blank = fitted to the composites at run time
  const sameElement = saved && saved.symbol === symbol; // a variogram and a cap belong to their element
  const [vgModel, setVgModel] = useState(() => (sameElement ? keep("vgModel", "spherical") : "spherical"));
  const [drift, setDrift] = useState(() => (sameElement ? keep("drift", "none") : "none")); // TASKS.csv #4964 — kriging with a drift
  const [vgNugget, setVgNugget] = useState(() => (sameElement ? keep("vgNugget", "") : "")), [vgSill, setVgSill] = useState(() => (sameElement ? keep("vgSill", "") : "")), [vgRange, setVgRange] = useState(() => (sameElement ? keep("vgRange", "") : ""));
  const [addedKv, setAddedKv] = useState(false);
  const [searchRadius, setSearchRadius] = useState(() => keep("searchRadius", 50));
  // #2418 — the model's structural trend when one is chosen for block estimation; otherwise the flat search typed in the dialog
  const flatTrend = !modelTrend ? flatSearchTrend(searchRadius, flatReach, tr("flat search")) : null;
  // TASKS.csv #3679 — otherwise along the plane of the samples at a cut-off (planeTrend, below), as the grade shell searches since #3655: a
  // per-user preference, on by default (lib/estimatePlane.js)
  const [planePref, setPlanePrefState] = useState(() => { try { return localStorage.getItem("geostrix.estimatePlaneSearch") !== "0"; } catch { return true; } });
  const setPlanePref = (on) => { setPlanePrefState(on); try { localStorage.setItem("geostrix.estimatePlaneSearch", on ? "1" : "0"); } catch { /* storage off */ } };
  const [minSamples, setMinSamples] = useState(() => keep("minSamples", 1));
  const [minHoles, setMinHoles] = useState(() => keep("minHoles", 2));          // TASKS.csv #258
  const [materialHoles, setMaterialHoles] = useState(() => keep("materialHoles", true)); // TASKS.csv #1573 — a second hole must carry at least 5 % of the weight
  const [maxSamples, setMaxSamples] = useState(() => keep("maxSamples", 16));
  const [maxPerHole, setMaxPerHole] = useState(() => keep("maxPerHole", 0)); // TASKS.csv #709 — 0 = no explicit cap
  const [hgMin, setHgMin] = useState(() => keep("hgMin", "")); // TASKS.csv #3816 — composites at or above this grade inform only the blocks within hgFactor of the search radius ("" = off)
  const [hgFactor, setHgFactor] = useState(() => keep("hgFactor", 0.5));
  const highGrade = hgMin !== "" && Number.isFinite(Number(hgMin)) && Number(hgFactor) > 0 && Number(hgFactor) < 1 ? { min: Number(hgMin), factor: Number(hgFactor) } : null;
  const [capValue, setCapValue] = useState(() => (sameElement ? keep("capValue", NaN) : NaN));        // TASKS.csv #259
  const capClearedFor = useRef(null); // TASKS.csv #1573 — the element whose default cap the user emptied: no refill
  const [capAuto, setCapAuto] = useState(() => (sameElement ? keep("capAuto", false) : false));
  const [includeQAQC, setIncludeQAQC] = useState(() => keep("includeQAQC", false)); // TASKS.csv #266
  const [restrictToDomain, setRestrictToDomain] = useState(() => keep("restrictToDomain", false)); // TASKS.csv #260
  const [noCodeAsDomain, setNoCodeAsDomain] = useState(() => keep("noCodeAsDomain", false)); // TASKS.csv #2541 — the samples with no code as a domain of their own
  const [classifySupport, setClassifySupport] = useState(() => keep("classifySupport", true)); // TASKS.csv #91/#92
  // TASKS.csv #517 — restrict to a closed modelled volume ("" = none). TASKS.csv #5613 (Matt: yes) — the element's grade shell no longer limits a new estimate
  // by itself (#3706): on a gradual body the limit held back a third of the grade (docs/ideas/estimate-shell-limit.md). One tick limits it, kept with the dialog's settings.
  const [shellId, setShellId] = useState(() => keep("shellId", "", (id) => !id || (volumeShells || []).some((v) => v.id === id))); // TASKS.csv #5613 — no limit unless chosen
  const gradeShell = useMemo(() => gradeShellOf(volumeShells, symbol), [volumeShells, symbol]);
  const gradeLimit = !!gradeShell && shellId === gradeShell.id;
  // TASKS.csv #1570 (review #1497, Lawyers) — the grid spanned the whole district even when the estimate was restricted to one solid
  // (Lawyers: 100 x 116 x 17 blocks of 53.5 m, 99 % empty, the 0.3 g/t shell holding 131 of them). Restricted, the grid is the
  // solid's box where it overlaps the drilling's (the solid's own box when they do not overlap), so a prospect gets small blocks.
  const shellBox = useMemo(() => {
    const sh = shellId ? (volumeShells || []).find((v) => v.id === shellId) : null;
    const pos = sh?.positions;
    if (!pos || pos.length < 9) return null;
    let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity;
    for (let i = 0; i + 2 < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; if (z < zmin) zmin = z; if (z > zmax) zmax = z;
    }
    return Number.isFinite(xmin) ? { xmin, xmax, ymin, ymax, zmin, zmax, name: sh.name } : null;
  }, [shellId, volumeShells]);
  const drillBox = traceBounds || collarBounds;
  // TASKS.csv #1570 (the open part) — two more grid sources: the box of the CHECKED holes (the sidebar's Holes list), and the box of
  // a closed design string (Mine Design › Strings), whose blocks outside the polygon are dropped after the run. Either gives one
  // prospect small blocks on a district-wide project (Lawyers: 53.5 m blocks over 5 x 6 km, 99 % empty).
  const checkedCount = checkedHoleIds ? collars.filter((c) => checkedHoleIds.has(c.hole_id)).length : collars.length;
  const checkedBounds = useMemo(() => (gridMode === "checked" && checkedHoleIds ? boundsOfHoles((c) => checkedHoleIds.has(c.hole_id)) : null), [gridMode, checkedHoleIds, assays, collars, survey, desurveyMethod]);
  const areaString = gridMode.startsWith("string:") ? (areaStrings || []).find((s) => s.id === gridMode.slice(7)) || null : null;
  const areaBox = useMemo(() => {
    if (!areaString || !drillBox) return null;
    const xs = areaString.vertices.map((q) => q[0]), ys = areaString.vertices.map((q) => q[1]);
    return { xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys), zmin: drillBox.zmin, zmax: drillBox.zmax, name: areaString.name };
  }, [areaString, drillBox]);
  const gridBox = shellBox ? (drillBox ? overlapBox(shellBox, drillBox) || shellBox : shellBox) : areaBox ? (overlapBox(areaBox, drillBox) || areaBox) : gridMode === "checked" && checkedBounds ? checkedBounds : drillBox;
  const unrestrictedBox = areaBox ? (overlapBox(areaBox, drillBox) || areaBox) : gridMode === "checked" && checkedBounds ? checkedBounds : drillBox; // TASKS.csv #3706 — the grid box before a restricting solid narrows it
  const [belowGround, setBelowGround] = useState(() => keep("belowGround", true)); // TASKS.csv #803 — drop blocks whose centre is above the terrain
  // TASKS.csv #2217 — with no terrain the "ground" is interpolated between the collars: not a ground at all when the holes were drilled from underground
  const underground = useMemo(() => (groundSource === "collars" ? collarsLookUnderground(collars, survey) : null), [groundSource, collars, survey]);
  const cutAtGround = belowGround && !underground?.underground;
  const [modelName, setModelName] = useState("");
  const [result, setResult] = useState(null); // { cells, blocksEstimated, blocksSkipped, grid, samplePointCount, droppedCount } | null
  const [error, setError] = useState("");
  // TASKS.csv #3273 — a weak automatic variogram fit stops the run and asks: inverse distance, or krige with it anyway
  const [weakFitAsk, setWeakFitAsk] = useState(null), weakFitAccepted = useRef(false), [rerun, setRerun] = useState(0);
  const weakOkMembers = useRef(new Set()), seenRerun = useRef(0); // #4857 — the set's elements answered 'krige anyway'; a run with a new rerun count came from an answer
  // the Variogram tool's 'Use this model in Estimation': what it sent, while the fields still hold it. TASKS.csv #4120 — state, so a model sent
  // while this dialog is open lands in it (it was read once from the stored settings, and the dialog's own close then overwrote the hand-off)
  const [vgSent, setVgSent] = useState(() => (sameElement && saved.vgFrom ? { from: saved.vgFrom, model: saved.vgModel, nugget: saved.vgNugget, sill: saved.vgSill, range: saved.vgRange, heights: saved.vgHeights } : null));
  const handoffTaken = useRef(saved?.handoffSeq || 0);
  const vgFromSaved = !!vgSent && vgSent.nugget === vgNugget && vgSent.sill === vgSill && vgSent.range === vgRange && vgSent.model === vgModel, vgFrom = vgFromSaved ? vgSent.from : "";
  useEffect(() => onVariogramHandoff((key, h) => {
    if (key !== openedKey || sourceKey !== "assay" || h.symbol !== symbol) return; // another element: kept for the next dialog on close
    handoffTaken.current = h.handoffSeq;
    setMethod("ok"); setVgModel(h.vgModel); setVgNugget(h.vgNugget); setVgSill(h.vgSill); setVgRange(h.vgRange); setDrift(h.vgDrift || "none"); // drift: #4964, the variogram is of its residuals
    setVgSent({ from: h.vgFrom, model: h.vgModel, nugget: h.vgNugget, sill: h.vgSill, range: h.vgRange, heights: h.vgHeights /* #5543 */ });
  }), [openedKey, sourceKey, symbol]);
  // TASKS.csv #4216 (Kendal review) — a variogram sent for Cu opened kriging with Cu's nugget, sill and range under Zn and Th (a sill of 32,070 ppm² on an element
  // with one value): the variogram and the kriging choice belong to their element. Changing the element keeps them for the one left and restores the next one's
  // own (or the default inverse distance: no variogram of another element is used)
  const vgByElement = useRef({});
  const switchElement = (next) => {
    if (next === symbol) return;
    vgByElement.current[symbol] = { method, vgModel, vgNugget, vgSill, vgRange, vgSent, drift };
    const own = vgByElement.current[next];
    if (own) { setMethod(own.method); setVgModel(own.vgModel); setVgNugget(own.vgNugget); setVgSill(own.vgSill); setVgRange(own.vgRange); setVgSent(own.vgSent); setDrift(own.drift || "none"); }
    else { if (method === "ok") setMethod("idw2"); setVgModel("spherical"); setVgNugget(""); setVgSill(""); setVgRange(""); setVgSent(null); setDrift("none"); }
    setSymbol(next);
  };
  const [running, setRunning] = useState(false);

  const qaqcExcludedCount = useMemo(() => assays.length - excludeQAQC(assays).length, [assays]);
  // TASKS.csv #2544 (review #2486) — 'Fit to the checked holes' moved the grid, but all 21,500 composites (aircore included) still informed every
  // run: the samples can come from the checked holes too, by default when Model area says so (the Grade shell's rule, #2059)
  const [samplesFrom, setSamplesFrom] = useState(() => (modelArea === "checked" && checkedHoleIds?.size ? "checked" : "all"));
  const sampleAssays = useMemo(() => (samplesFrom === "checked" && checkedHoleIds?.size ? assays.filter((a) => checkedHoleIds.has(a.hole_id)) : assays), [assays, samplesFrom, checkedHoleIds]);
  const srcAssaysRaw = useMemo(() => (includeQAQC ? sampleAssays : excludeQAQC(sampleAssays)), [sampleAssays, includeQAQC]);
  // TASKS.csv #3788 (Scottie Gold) — an element whose results mostly sit on the half-limit floor (86 % of the silver values were exactly 1 g/t) is modelled as if that were grade: the dialog says so
  // and offers to leave those values out or set them to a stated value; the default keeps them as low grades, as before. The treatment is applied once, here, to every reader of the samples.
  const floorSyms = useMemo(() => (sourceKey === "assay" ? [symbol, ...others].filter(Boolean) : []), [sourceKey, symbol, others]);
  const floorsFound = useMemo(() => floorElements(srcAssaysRaw, floorSyms, elementUnits), [srcAssaysRaw, floorSyms, elementUnits]);
  const [floorModes, setFloorModes] = useState({});
  const srcAssays = useMemo(() => applyFloorModes(srcAssaysRaw, floorsFound, floorModes), [srcAssaysRaw, floorsFound, floorModes]);
  // TASKS.csv #5582 — the '<' and '>' results the run takes at half the limit and at it, per element: said on the Data step, kept in each model's record
  const limits = useMemo(() => new Map(floorSyms.map((el) => {
    const m = floorModes[el], set = floorsFound.some((f) => f.symbol === el) && m?.mode === "set" && String(m.value ?? "").trim() !== "" ? Number(m.value) : null;
    return [el, limitCounts(srcAssays, el, elementUnits[el] || "ppm", elementUnits, set)];
  })), [floorSyms, srcAssays, elementUnits, floorsFound, floorModes]);
  const limitLines = [...limits].map(([el, c]) => [el, limitText(c)]).filter(([, text]) => text);
  const limitRecord = (el) => (limits.has(el) ? limitParams(limits.get(el)) : {});
  const memberProposals = useMemo(() => Object.fromEntries(others.map((el) => [el, memberCapProposal(srcAssays, el, elementUnits[el] || "ppm", elementUnits)])), [others, srcAssays, elementUnits]); // #3271
  const memberCapOf = (el) => (el in memberCaps ? memberCaps[el] : memberProposals[el]?.proposed ?? ""); // #3271
  // TASKS.csv #3164 (Matt, 2026-11-13) — a set member may use its own method (e.g. kriging for Au, IDW for Fe); "" = as the primary (the default)
  const [memberMethods, setMemberMethods] = useState(() => keep("memberMethods", {}, (v) => !!v && typeof v === "object" && !Array.isArray(v)));
  const memberMethodOf = (el) => memberMethodFor(memberMethods[el], method, ESTIMATION_METHODS.map((m) => m.id)); // TASKS.csv #3164
  // TASKS.csv #3006 (WA iron review) — with the samples from the checked holes, the holes the run uses are the checked ones: every unchecked hole
  // was a hole 'never assayed' (5,968 of them, 288,935 m written at 0 % Fe by the barren option, the composite mean 38.3 -> 1.78 %) and its
  // drilled metres 'unsampled drilling' nearer than a block's samples. A hole left out of the run is neither sampled nor unsampled.
  // TASKS.csv #3082 (4) — the settings the shown result was run with: when they change the result is greyed and says so (it stayed, with its
  // "Add as block model" button, under changed settings)
  const nonMetal = isNonMetal(symbol, { fromLog: sourceKey !== "assay" }); // TASKS.csv #3497 — value, not metal, for SiO2, a log, LOI
  const runSig = useRef(null), [resultSig, setResultSig] = useState(null);
  const runCollars = useMemo(() => (samplesFrom === "checked" && checkedHoleIds?.size ? collars.filter((c) => checkedHoleIds.has(c.hole_id)) : collars), [collars, samplesFrom, checkedHoleIds]);
  const levelCollars = useMemo(() => ((samplesFrom === "checked" || gridMode === "checked") && checkedHoleIds?.size ? collars.filter((c) => checkedHoleIds.has(c.hole_id)) : collars), [collars, samplesFrom, gridMode, checkedHoleIds]); // TASKS.csv #3082 (5) — the collar-bench note counts the holes the block is built from
  const uns = useUnsampled("estimate", { assays: srcAssays, collars: runCollars /* #3006 */, symbol, unit, elementUnits, layers, customLayers }); // TASKS.csv #2417 / #2542; layers / customLayers: a picked log, #2721
  // TASKS.csv #1738 (review #1645, Copley) — how far apart the holes are, under the radius and in a zero-block result
  // TASKS.csv #2062 (review #2013, Woodjam) — over the holes that carry the chosen element, not every collar: 534 district collars with no
  // assays made it '442 drill sites ... typically 82 m from the next' for an estimate informed by 8 holes in clusters 3-5 km apart
  const assayedHoles = useMemo(() => { const s = new Set(); for (const a of srcAssays) if (Number.isFinite(a.values?.[symbol])) s.add(a.hole_id); return s; }, [srcAssays, symbol]);
  const spacingCollars = useMemo(() => { const c = collars.filter((x) => assayedHoles.has(x.hole_id)); return c.length ? c : collars; }, [collars, assayedHoles]);
  const spacing = useMemo(() => holeSpacingSummary(spacingCollars), [spacingCollars]);
  // TASKS.csv #2420 (review #2325, WA uranium) — the search opens from the drilling: 2.5 x the typical site spacing (sites 77 m apart ->
  // 190 m), not 50 m beside a line saying the holes are 77 m apart (0.45 % of the grid estimated, 137 of the 294 highest composites with
  // no block). A remembered or typed radius is kept.
  // TASKS.csv #3592 (Fireweed rehearsal, Macpass Tom West) — and from the spacing AT THE SAMPLES (from a sample, the nearest sample of another hole,
  // lib/sampleSpacing.js, as the grade shell's since #3580), not between collar sites: Tom West's holes fan from 76 pads and stations 15 m apart,
  // so the search opened at 40 m against 24 m between the samples, and with Min holes 2 394 of the 735 blocks the holes pass through stayed
  // empty. The collar sites stay the fallback (no traces).
  const samplePoints = useMemo(() => { // #3679: with their values, for the plane
    const tof = traceBounds?.traceOf;
    if (!tof || !symbol) return null;
    const pts = [];
    for (const a of srcAssays) {
      if (!Number.isFinite(a.values?.[symbol]) || !Number.isFinite(a.from) || !Number.isFinite(a.to)) continue;
      const t = tof.get(a.hole_id), q = t && pointOnTrace(t, (a.from + a.to) / 2);
      if (q) pts.push({ hole_id: a.hole_id, x: q.x, y: q.y, z: q.z, value: a.values[symbol], from: a.from, to: a.to /* #5571 */ });
    }
    return pts;
  }, [traceBounds, srcAssays, symbol]);
  const samplesSpacing = useMemo(() => (samplePoints ? sampleSpacing(samplePoints) : null), [samplePoints]);
  const setCap = (v) => { const n = v == null ? NaN : v; capClearedFor.current = Number.isFinite(n) && n > 0 ? null : symbol; setCapAuto(false); setCapValue(n); };
  const capped = Number.isFinite(capValue) && capValue > 0;
  const shownUnit = gradeUnitLabel(symbol, unit);
  const capView = useCapAudit({ assays: srcAssays, symbol, unit, elementUnits, unitLabel: shownUnit /* #2218 */, capValue: capped ? capValue : null, onSetCap: (v) => setCap(Number(v.toPrecision(4))) }); // TASKS.csv #533 — P97.5 / P99 caps and what the cap removes
  // TASKS.csv #5990 — the search along a surface: the ore starts where the mineralized samples do, unless typed. Not with a trend, a flat search or heights
  const [oreTyped, setOreTyped] = useState(() => keep("oreTyped", null)), oreOwn = oreTyped?.symbol === symbol ? oreTyped.value : null, oreGrade = oreOwn ?? (capView?.oreFrom > 0 ? Number(capView.oreFrom.toPrecision(3)) : null);
  const samplesSeq = useRef({ of: null, n: 0 }); if (samplesSeq.current.of !== samplePoints) samplesSeq.current = { of: samplePoints, n: samplesSeq.current.n + 1 };
  const mayFollow = !modelTrend && !flatTrend && !(Number(flatReach) > 0) && !heightsFrom;
  const along = useAlong({ tool: "estimation", project: openedKey, enabled: mayFollow, plain: ["plane"], surfaces: generatedSurfaces, grade: oreGrade ?? undefined, samples: async () => samplePoints, samplesKey: samplesSeq.current.n, searchM: Number(searchRadius) || 0, el: symbol, unit: gradeUnitLabel(symbol, unit), onAdd: onAddSurface, ctx: { structures: layers?.structure, codeClasses: project?.structureCodeClasses } });
  const follow = mayFollow && along.on, vgUse = follow ? "exponential" : vgModel;
  const alongList = { ...along, value: along.value === "plane" && !planePref ? "sphere" : along.value, set: (v) => { if (v === "plane" || v === "sphere") setPlanePref(v === "plane"); along.set(v === "sphere" ? "plane" : v); } };
  const alongPending = mayFollow && along.pending, alongShape = !mayFollow ? null : along.preview || (follow && !along.pending ? along.geometry : null);
  const alongPicture = useMemo(() => (alongShape && samplePoints && oreGrade > 0 ? alongPlan(alongShape, samplePoints, oreGrade, along.preview ? 0 : Number(searchRadius) || 0) : null), [alongShape, samplePoints, oreGrade, searchRadius]);
  const settingsSig = JSON.stringify([sourceKey, logValues, symbol, setPicked, memberCaps, useComposites, compositeLength, minCoverage, domainKey, capByDomain, padding, cellSize, cellHeight, flatReach, gridMode, originE, originN, originZ, blockBudget, method, memberMethods, vgModel, vgNugget, vgSill, vgRange /* #4856 */, drift /* #4964 */, searchRadius, minSamples, minHoles, materialHoles, maxSamples, maxPerHole, hgMin, hgFactor, capValue, includeQAQC, withBlast, restrictToDomain, noCodeAsDomain, classifySupport, shellId, belowGround, samplesFrom, planePref /* #3679 */, heightsFrom /* #5543 */, follow && [along.value, along.acrossM] /* #5990 */]);
  const sigNow = useRef(settingsSig); sigNow.current = settingsSig;
  // TASKS.csv #3679 — the plane of the samples at the cut-off of the element's grade shell (else their 90th percentile), when no trend is
  // chosen and no flat search typed; the ellipsoid keeps the volume of the proposed sphere (below)
  const planeOn = planePref && !heightsFrom /* #5543 */ && !modelTrend && !flatTrend && !(Number(flatReach) > 0);
  const planeFit = useMemo(() => (planeOn && samplePoints?.length ? estimatePlane(samplePoints, gradeShell) : null), [planeOn, samplePoints, gradeShell]);
  const planeShape = useMemo(() => (planeFit?.trend ? { ...planeFit.trend, name: `Plane of ${symbol} >= ${planeFit.cutoff.value} (${Math.round(planeFit.trend.dip)}° → ${Math.round(planeFit.trend.dipAzimuth)}°)` /* project data stays English */ } : null), [planeFit, symbol]);
  const planeTrend = follow ? null /* #5990: the surface shapes the search */ : planeShape;
  const ellTrend = modelTrend || planeTrend; // an ellipsoid: the chosen trend, else the plane
  const trend = ellTrend || flatTrend;
  const searchFrom = samplesSpacing?.medianM > 0 ? { medianM: samplesSpacing.medianM, at: "samples" } : spacing?.medianM > 0 ? { medianM: spacing.medianM, at: "collars" } : null;
  // #3679 — under an ellipsoid the proposed radius is its long axis at the volume of the sphere from the spacing (Tom West: 60 m -> 134 m along
  // the plane, 134 x 72 x 22 m), not the sphere's radius along it (60 x 19 x 11 m)
  const sphereFromSpacing = searchFrom ? searchFromSpacingM(searchFrom.medianM) : null;
  // TASKS.csv #3684 — proposed again whenever it changes (another model area, element or 'Samples from') unless the radius was TYPED: a kept
  // radius was never re-proposed after the session's first run (Tom West's 60 m still in the box at Jason Main, whose spacing gives 110 m)
  const searchFromSpacing = follow ? along.suggestedM : sphereFromSpacing ? (ellTrend ? Math.round(sameVolumeMajorM(sphereFromSpacing, ellTrend.ratios)) : sphereFromSpacing) : null;
  const searchTouched = useRef(!!(saved && saved.searchTyped)); // #3684: typed in an earlier opening
  useEffect(() => { if (searchFromSpacing && !searchTouched.current) setSearchRadius(searchFromSpacing); }, [searchFromSpacing]);

  // TASKS.csv #259 — the selected element's coefficient of variation, the standard screen for "is this
  // distribution outlier-driven enough that estimating it uncapped will overstate grade?". Same
  // definition GradeStatistics uses (sample stdev / mean, as a percentage).
  const elementCV = useMemo(() => {
    const vals = srcAssays.map((a) => a.values?.[symbol]).filter((v) => Number.isFinite(v));
    if (vals.length < 3) return null;
    const mean = vals.reduce((t, v) => t + v, 0) / vals.length;
    if (!(mean > 0)) return null;
    const variance = vals.reduce((t, v) => t + (v - mean) ** 2, 0) / (vals.length - 1);
    return (Math.sqrt(variance) / mean) * 100;
  }, [srcAssays, symbol]);

  // TASKS.csv #1573 (review #1497, Lawyers) — a CV over 150 % starts CAPPED at P99 (the default run on Lawyers was uncapped: one
  // 52.8 g/t sample made a 13.3 g/t block); emptying the cap runs uncapped for that element, and the result says which
  useEffect(() => {
    if (!(elementCV > 150)) { setCapAuto(false); return; }
    if (!symbol || (Number.isFinite(capValue) && capValue > 0) || capClearedFor.current === symbol) return;
    const p99 = lengthWeightedPercentile(srcAssays, symbol, unit, elementUnits, 99);
    if (Number.isFinite(p99) && p99 > 0) { setCapValue(Number(p99.toPrecision(4))); setCapAuto(true); }
  }, [symbol, elementCV]); // the cap and the assays are read when the element or its CV changes, on purpose
  // TASKS.csv #3783 (Scottie Gold) — what the usual P99 cap costs: on nuggety gold it removed 66 % of the metal while the empty-cap advice said 'commonly the 97.5th-99th percentile': the two
  // cautions pointed at each other. The advice and the default's note now say the cost, and send the geologist to the metal-at-risk table for a cut near the break.
  const p99Removes = useMemo(() => {
    if (!symbol || !(elementCV > 150)) return null;
    const p99 = lengthWeightedPercentile(srcAssays, symbol, unit, elementUnits, 99);
    return Number.isFinite(p99) && p99 > 0 ? capAudit(srcAssays, symbol, unit, elementUnits, p99).pctMetalRemoved : null;
  }, [srcAssays, symbol, unit, elementUnits, elementCV]);
  const p99Heavy = p99Removes != null && p99Removes > CAP_WARN_PCT;
  const matched = gridMode.startsWith("model:") ? latticeModels.find((x) => x.m.id === gridMode.slice(6)) || null : null;
  const originOk = [originE, originN, originZ].every((v) => v !== "" && Number.isFinite(Number(v)));
  const cellDz = cellHeight > 0 ? cellHeight : cellSize; // #2418
  const lattice = matched ? matched.L : gridMode === "origin" && originOk ? { dx: cellSize, dy: cellSize, dz: cellDz, ox: Number(originE), oy: Number(originN), oz: Number(originZ) } : null;
  const cell3 = lattice ? { dx: lattice.dx, dy: lattice.dy, dz: lattice.dz } : { dx: cellSize, dy: cellSize, dz: cellDz };
  const padded = (box) => (box ? { xmin: box.xmin - padding, xmax: box.xmax + padding, ymin: box.ymin - padding, ymax: box.ymax + padding, zmin: box.zmin - padding, zmax: box.zmax + padding } : null); // #521 — the traces' box
  const dataBounds = padded(gridBox);
  // TASKS.csv #2729 — 'Match <model>': its extent too, so a by-product (#2598) lands on the same blocks
  const matchedExtent = useMemo(() => (matched ? blockModelExtent(matched.m) : null), [matched]);
  const onLattice = (b) => (b && lattice ? snapBoundsToLattice(b, lattice) : b); // #724
  const bounds = matchedExtent || onLattice(dataBounds), wholeBounds = matchedExtent || onLattice(padded(unrestrictedBox)); // #5613: wholeBounds, without the restricting solid
  const gridPreview = bounds ? {
    nx: Math.max(1, Math.round((bounds.xmax - bounds.xmin) / cell3.dx)),
    ny: Math.max(1, Math.round((bounds.ymax - bounds.ymin) / cell3.dy)),
    nz: Math.max(1, Math.round((bounds.zmax - bounds.zmin) / cell3.dz)),
  } : null;
  const totalBlocksPreview = gridPreview ? gridPreview.nx * gridPreview.ny * gridPreview.nz : 0;
  // TASKS.csv #1416 (review #1352, Silvertip) — the estimate keeps only the blocks a composite can reach (lib/blockReach.js), so the
  // budget counts the blocks within the search radius of the drill traces (composites lie on them: never fewer than the run's),
  // not the box: Silvertip's three pads ~1 km apart made a 2.3 M-block box of which a few per cent can be estimated
  const reachRadius = searchRadius > 0 ? searchRadius : null;
  // TASKS.csv #1579 (review #1497, Lawyers) — the reach count and the cell-fit searches run in a worker (lib/blockReach.worker.js): on
  // Lawyers (446 holes, a 5 x 6 km box) they froze the window 1.2-1.7 s when the dialog opened. Until the answer for the current
  // grid comes back the dialog says it is counting, and Run waits.
  const reachClient = useRef(null);
  if (!reachClient.current) reachClient.current = makeReachClient();
  useEffect(() => () => reachClient.current?.stop(), []);
  // TASKS.csv #2422 (review #2325) — the count is of the blocks the run can fill: a structural trend whose short axis is vertical reaches
  // only radius / minor up and down (the estimator's own verticalReach), and with 'Restrict to a modelled volume' only the samples
  // inside the solid inform the run, so only the trace parts inside it count (lib/reachSolid.js, in the reach worker). A flat search
  // typed here (#2418) keeps its vertical reach.
  const reachRz = flatTrend ? flatReach : ellTrend && reachRadius ? verticalReach(reachRadius, { basis: trendBasis(ellTrend), scales: trendSearchScales(ellTrend) }) : null; // #3679: the plane too
  const solidCache = useRef({ key: null, closed: false });
  const crossing = useCrossing(solidChoices(volumeShells).closed); // #5518
  const reachSolid = (() => {
    const sh = shellId ? (volumeShells || []).find((v) => v.id === shellId) : null;
    if (!sh?.positions || !sh?.indices) return null;
    const key = `${sh.id}:${sh.positions.length}:${sh.indices.length}`; // the parent rebuilds the arrays every render: a stable key
    if (solidCache.current.key !== key) { const closed = !!isMeshClosed(sh.positions, sh.indices)?.closed; solidCache.current = { key, closed, volumeM3: closed ? Math.abs(meshVolume(sh.positions, sh.indices)) : null }; }
    return solidCache.current.closed ? { key, positions: sh.positions, indices: sh.indices, name: sh.name, volumeM3: solidCache.current.volumeM3 } : null; // an open mesh is refused at Run
  })();
  const reachArgs = traceBounds?.traces?.length && reachRadius && bounds ? { traces: traceBounds.traces, bounds: { xmin: bounds.xmin, xmax: bounds.xmax, ymin: bounds.ymin, ymax: bounds.ymax, zmin: bounds.zmin, zmax: bounds.zmax }, cell3: { dx: cell3.dx, dy: cell3.dy, dz: cell3.dz }, radius: reachRadius, rz: reachRz, ...(ellTrend && !flatTrend ? { metric: { basis: trendBasis(ellTrend), scales: trendSearchScales(ellTrend) } } : {}) /* #2696: the tilted ellipsoid, as the estimator counts it; #3679 the plane's too */, ...(reachSolid ? { solid: reachSolid } : {}) /* #2422 */, fixedDz: cellHeight > 0 && !matched ? cellHeight : null /* #2418 */, budget: blockBudget, maxBudget: MAX_BLOCK_MODEL_BUDGET, from: cellSize, fitAllowed: !matched, ...(follow ? { surface: along.geometry } : {}) /* #5990 */ } : null;
  const reachKey = reachArgs ? JSON.stringify([reachArgs.bounds, reachArgs.cell3, reachRadius, reachArgs.rz, reachArgs.metric ?? null /* #2696 */, reachSolid?.key ?? null, reachArgs.fixedDz, blockBudget, cellSize, !!matched, traceBounds.traces.length, follow && [along.value, along.acrossM] /* #5990 */]) : null;
  const [reachState, setReachState] = useState(null); // { key, reach, tooBig, fitCell, fitCellMax }
  useEffect(() => {
    if (!reachArgs) return undefined;
    let live = true;
    const t = setTimeout(() => {
      const { promise, latest } = reachClient.current.request({ ...reachArgs, footprint: true /* #5290: the Blocks step's preview */ });
      promise.then((r) => { if (live && latest()) setReachState({ key: reachKey, ...r }); }).catch(() => { if (live && latest()) setReachState({ key: reachKey, reach: null, tooBig: false, failed: true }); });
    }, 120); // typing a cell size or radius sends one request, not one per key
    return () => { live = false; clearTimeout(t); };
  }, [reachKey, traceBounds]);
  const reachPending = !!reachArgs && reachState?.key !== reachKey;
  const reach = reachArgs && !reachPending && reachState && !reachState.failed ? { reach: reachState.reach, tooBig: reachState.tooBig } : null;
  const blocksInReach = reach ? (reach.tooBig ? Infinity : reach.reach) : totalBlocksPreview;
  const overLimit = !reachPending && blocksInReach > blockBudget; // #626; #1416 — the blocks in reach
  // TASKS.csv #2418 — the data's case for a flat search (near-vertical holes, a sampled span far shorter than the hole spacing), offered
  const sampledSpans = useMemo(() => {
    const m = new Map();
    for (const a of srcAssays) {
      const f = Number(a.from), t = Number(a.to);
      if (!Number.isFinite(a.values?.[symbol]) || !Number.isFinite(f) || !Number.isFinite(t)) continue;
      const p = m.get(a.hole_id); if (!p) m.set(a.hole_id, [f, t]); else { if (f < p[0]) p[0] = f; if (t > p[1]) p[1] = t; }
    }
    return [...m.values()].map(([f, t]) => t - f);
  }, [srcAssays, symbol]);
  const flatProposal = useMemo(() => (modelTrend || matched ? null : flatSearchProposal({ traces: traceBounds?.traces, spans: sampledSpans, spacingM: spacing?.medianM, compositeM: useComposites ? compositeLength : 2 })), [modelTrend, matched, traceBounds, sampledSpans, spacing, useComposites, compositeLength]);
  const proposalApplied = !!flatProposal && Number(flatReach) === flatProposal.reachV && Number(searchRadius) === flatProposal.radius && cellSize === flatProposal.cell && Number(cellHeight) === flatProposal.cellHeight;
  const cellLabel = matched || cell3.dz !== cell3.dx ? (cell3.dx === cell3.dy && cell3.dy === cell3.dz ? cell3.dx : `${cell3.dx}×${cell3.dy}×${cell3.dz}`) : cellSize; // #724 — names say the real block size; #2418 a cell height
  const fitCell = overLimit && bounds && !matched ? (reachArgs ? reachState?.fitCell ?? null : cellToFit(bounds, blockBudget, cellSize)) : null;
  const fitCellMax = overLimit && bounds && !matched && blockBudget < MAX_BLOCK_MODEL_BUDGET ? (reachArgs ? reachState?.fitCellMax ?? null : cellToFit(bounds, MAX_BLOCK_MODEL_BUDGET, cellSize)) : null;
  // TASKS.csv #1416 (review #1352) — the default 10 m cell could not run on Silvertip (2.3 M blocks over the budget, Run disabled): the
  // first time the grid is over the budget, before the cell size is touched, the cell that fits is filled in, and said
  // #1580 — a remembered cell is not refitted; TASKS.csv #3706 — only one the user TYPED or picked (cellTyped): a cell the dialog chose stays its own to fit when the grid changes
  // (turning the grade-shell default off brought back the whole grid with the shell's 10 m cell: 249,719 blocks over the budget, Run disabled, 'Use 11 m blocks' offered)
  const cellTyped = useRef(!!(saved && saved.cellTyped));
  const cellTouched = useRef(cellTyped.current);
  const [autoCell, setAutoCell] = useState(() => (saved && saved.cellAuto ? saved.cellSize : null)); // #3684 — a cell the dialog chose is still its own to refit when the search it proposes changes
  // TASKS.csv #2543 (review #2486) — the cell chosen for the budget did not fit it: 15 m 'for the 200,000-block budget' gave 202,924 blocks in
  // reach and Run stayed disabled (the worker's fit is checked at the new cell only after it is set). A cell the dialog chose is refitted
  // upward (never down, so it cannot oscillate) until the blocks in reach fit; a cell the user typed is left alone, as before.
  useEffect(() => {
    if (!fitCell) return;
    if (!cellTouched.current) { cellTouched.current = true; setAutoCell(fitCell); setCellSize(fitCell); return; }
    if (!cellTyped.current && (autoCell == null || cellSize === autoCell) && fitCell > cellSize) { setAutoCell(fitCell); setCellSize(fitCell); } // #3706: a cell the user never typed
  }, [fitCell]); // autoCell / cellSize read as they are when the fit changes
  // TASKS.csv #5523 — a clearly flat body (lib/estimationShape.js flatIsClear): the dialog starts from the flat search and cells, once, when nothing was typed or
  // remembered; the cell stays the dialog's own, so it is still grown to the block budget
  const flatStarted = useRef(!!saved), [flatByDefault, setFlatByDefault] = useState(false);
  const startFlat = () => { setAutoCell(null); searchTouched.current = true /* #3684: kept */; setSearchRadius(flatProposal.radius); setFlatReach(flatProposal.reachV); setCellSize(flatProposal.cell); setCellHeight(flatProposal.cellHeight); };
  const startCubic = () => { setFlatByDefault(false); setAutoCell(null); cellTouched.current = cellTyped.current = false; searchTouched.current = false; heightTyped.current = true /* #5571: cubic was asked for */; setFlatReach(""); setCellHeight(""); setCellSize(10); if (sphereFromSpacing) setSearchRadius(sphereFromSpacing); };
  const flatClear = flatIsClear(flatProposal, planeShape);
  // TASKS.csv #5543 — heights from the ground or a surface: a flat search and thin cells go with it (proved so), and what was there comes back with sea level
  const heights = useEstimationHeights({ from: heightsFrom, surfaces: generatedSurfaces, terrain, groundAt, groundSource, samples: heightsFrom ? samplePoints : null });
  const beforeHeights = useRef(null);
  const chooseHeights = (v) => {
    if (v && !heightsFrom) {
      beforeHeights.current = { flatReach, cellSize, cellHeight, autoCell, autoHeight };
      const comp = useComposites && Number(compositeLength) > 0 ? Number(compositeLength) : 2;
      if (!(Number(flatReach) > 0)) setFlatReach(Math.max(2, Math.round(1.5 * comp)));
      if (!cellTyped.current && !matched) { setAutoCell(null); setAutoHeight(null); if (spacing?.medianM > 0) setCellSize(Math.max(1, Math.round(spacing.medianM / 4))); setCellHeight(comp); }
    } else if (!v && heightsFrom) {
      const b = beforeHeights.current; beforeHeights.current = null;
      if (b) { setFlatReach(b.flatReach); if (!cellTyped.current) { setAutoCell(b.autoCell); setAutoHeight(b.autoHeight); setCellSize(b.cellSize); setCellHeight(b.cellHeight); } } else { startCubic(); heightTyped.current = false; }
    }
    setHeightsFrom(v);
  };
  useEffect(() => {
    if (!flatClear || flatStarted.current || heightsFrom || follow /* #5990 */) return;
    flatStarted.current = true;
    if (searchTouched.current || cellTyped.current || Number(flatReach) > 0 || Number(cellHeight) > 0) return;
    setFlatByDefault(true); startFlat();
  }, [flatClear]);
  // TASKS.csv #5571 — a thin body that lies level gets a cell height from its thickness at the grade shell's cut-off (E x N as they were, grown to the budget as before);
  // a clearly flat one starts from the flat search above instead
  const levelPlane = matched || flatClear || Number(flatReach) > 0 ? null : modelTrend || planeShape;
  const levelBody = useMemo(() => (levelPlane && samplePoints?.length ? levelCellHeight(samplePoints, gradeShell?.cutoff, levelPlane) : null), [levelPlane, gradeShell?.cutoff, samplePoints]);
  useEffect(() => {
    const next = matched ? null : followLevelHeight(levelBody?.cellHeight ?? null, { cellHeight, auto: autoHeight, typed: heightTyped.current || cellTyped.current });
    if (next) { setAutoHeight(next.auto); setCellHeight(next.cellHeight); }
  }, [levelBody?.cellHeight]); // the height read as it is when the proposal changes
  // #1570 — a restricting solid changes the box: a cell the dialog chose (not typed) is chosen again for it, 10 m when that fits
  useEffect(() => {
    if (!bounds || matched || heightsFrom /* #5543: its thin cells stay */ || cellTyped.current || (autoCell != null && cellSize !== autoCell)) return undefined; // #3706: a cell never typed is the dialog's to refit
    let live = true;
    const done = (c) => { if (live && c && c !== cellSize) { setAutoCell(c); setCellSize(c); } };
    if (!reachArgs) { done(cellToFit(bounds, blockBudget, 10)); return undefined; } // #1416 — 10 m when its blocks in reach fit
    const { promise } = reachClient.current.request({ ...reachArgs, fitAllowed: false, fit10: true }, "fit10"); // #2636: its own channel, so the count is not dropped
    promise.then((r) => done(r.fit10)).catch(() => {});
    return () => { live = false; };
  }, [shellBox, areaBox, checkedBounds]); // #1570: any change of the box's source

  // #1580 — what to restore next time: kept current every render, stored when the dialog closes
  const remember = useRef(null);
  if (estimateSettingsKey(getProjectToken().key) === openedKey) remember.current = { oreTyped /* #5990 */, heightsFrom /* #5543 */, vgHeights: vgFromSaved ? vgSent.heights : null, memberMethods /* #3164 */, sourceKey, logValues, symbol, useComposites, compositeLength, minCoverage, domainKey, noCodeAsDomain, capByDomain, padding, cellSize, cellHeight, flatReach, gridMode, originE, originN, originZ, cellAuto: autoCell != null && cellSize === autoCell /* #3684 */, cellTyped: cellTyped.current /* #3706 */, heightAuto: autoHeight != null && cellHeight === autoHeight, heightTyped: heightTyped.current /* #5571 */, method, vgModel, vgNugget, vgSill, vgRange, drift /* #4964 */, searchRadius, searchTyped: searchTouched.current /* #3684 */, minSamples, minHoles, materialHoles, maxSamples, maxPerHole, hgMin, hgFactor, capValue, capAuto, includeQAQC, withBlast, restrictToDomain, classifySupport, shellId, belowGround, setOthers: setPicked /* #3014 */, vgFrom, handoffSeq: handoffTaken.current /* #4120 */ };
  useEffect(() => () => { storeEstimateSettings(openedKey, remember.current); }, [openedKey]); // #4120: keeps a hand-off this dialog did not take
  // TASKS.csv #520 — the estimate runs in a worker: the window keeps repainting, shows progress and can be cancelled
  const [progress, setProgress] = useState(null); // 0..1 while running
  const runStartedAt = useRef(0); // TASKS.csv #3256 — the time left, from the run's own progress
  // after 5 % and 3 s, a straight-line estimate from the share done so far (an estimate, said as one)
  // TASKS.csv #3876 (#3791) — from the run's recent speed (lib/runEta.js), not the whole run's average, which a fast start fooled (1 min grew to 3)
  const etaRef = useRef(null);
  const timeLeft = (p) => { const now = performance.now() / 1000; if (!etaRef.current) return ""; etaRef.current.push(p, now); const left = etaRef.current.left(now); if (left == null) return ""; return left < 60 ? tr(" (about {s} s left)", { s: Math.max(5, Math.round(left / 5) * 5) }) : tr(" (about {m} min left)", { m: Math.round(left / 60) }); };
  const abortRef = useRef(null);
  // TASKS.csv #3953 — the project the shown result was estimated in: its Add buttons add it there only (the window stays open across a tab switch)
  const resultProject = useRef(null);
  const resultIsHere = () => {
    if (!resultProject.current || isSameProject?.(resultProject.current) !== false) return true;
    setError(tr("This estimate was made in another project. Show that project to add it, or run it again here."));
    return false;
  };
  const cancelRun = () => abortRef.current?.abort();
  const run = () => {
    setError(""); setResult(null); runSig.current = sigNow.current; setProgress(0); runStartedAt.current = performance.now(); etaRef.current = makeEta(runStartedAt.current / 1000); // #3256; #3876
    setWeakFitAsk(null); // #3273
    if (seenRerun.current === rerun) { weakFitAccepted.current = false; weakOkMembers.current.clear(); } // #4857 — answers carry over only to the runs they start
    seenRerun.current = rerun;
    if (metresBlock(project)) { setError(metresBlock(project)); return; } // TASKS.csv #5340
    if (!collars.length) { setError(tr("No collars loaded — nothing to estimate from.")); return; }
    // TASKS.csv #676 — with fewer samples than holes, no block can ever reach the hole rule (it just reported 0 blocks)
    // #4703 — nor can one with fewer samples allowed (Max samples, or the per-hole cap over every hole) than Min samples
    if (maxSamples < minHoles || Math.min(maxSamples, perHoleCap(maxSamples, minHoles, maxPerHole) * collars.length) < minSamples) { setError(tr("These sample limits leave no block to estimate. Check Min and Max samples, Max samples/hole and Min holes.")); return; }
    if (!bounds) { setError(tr("The grid has no depth: import hole lengths or surveys first.")); return; }
    // TASKS.csv #5543 — what heights from a surface cannot be combined with
    if (heights.on) {
      const no = heights.gone ? tr("That surface is gone. Choose again.") : modelTrend ? tr("Heights need no structural trend: clear it.")
        : method === "ok" && vgFromSaved && !(vgSent.heights && vgSent.heights.from === heightsFrom && vgSent.heights.print === heights.print) ? tr("This variogram was not made below \"{name}\": clear it.", { name: heights.name }) : null;
      if (no) { setError(no); setProgress(null); return; }
    }
    if (follow && method === "ok" && vgFromSaved) { setError(tr("This variogram was not made along \"{name}\": clear it.", { name: along.name })); setProgress(null); return; } // #5990
    const alongRun = follow ? along.run() : null;
    if (!uns.ready) { setError(tr("Choose how the unsampled metres inside the sampled holes are read (and, for barren, type their value) before running.")); setProgress(null); return; } // #2417
    setRunning(true);
    const job = startProjectJob ? startProjectJob({ label: `${symbol} estimate`, cancel: () => abortRef.current?.abort() }) : noJob(); // TASKS.csv #3953 — after the early stops above
    const stamped = sourceData ? null : assayStamps.whole(assaysProp); // TASKS.csv #6087 — in slices, of the project's assays (blast holes left out too: the badge compares with every row, #6117)
    // Synchronous but deferred so the "Running…" state actually paints before the estimation loop
    // blocks the main thread — a plain synchronous call here would show the button flip back to "Run"
    // with no visible in-between state.
    //
    // A timer, NOT requestAnimationFrame: rAF never fires while the window/tab is hidden, which strands
    // the run on "Running…" forever if the user starts it and immediately switches away. runNumericModel
    // (ViewerModule.jsx) hit exactly this during TASKS.csv #142's live verification and moved to a
    // timer for the same reason; this modal kept the rAF and had the same latent bug, confirmed live
    // during #258's verification (the run sat on "Running…" indefinitely in a hidden preview pane and
    // completed the moment the same code ran under a timer).
    setTimeout(async () => {
      try {
        const cap = Number.isFinite(capValue) && capValue > 0 ? capValue : null; // TASKS.csv #259
        let intervals, rawStats = null;
        const filled = uns.apply(srcAssays), runAssays = filled.assays; // #2417 / #2542 — barren: the unsampled metres filled at the typed value
        // TASKS.csv #3269 (Galore Creek review) — a point-like source (specific gravity, point load: readings far shorter than the composite)
        // is estimated as readings, not composited: 141 of 144 SG pieces of ~0.11 m fell in 2 m windows 5 % covered and were dropped in
        // silence, and the density model rested on three values. The readings' median length under a quarter of the composite length.
        const readLens = [];
        for (const r of runAssays) { const v = r.values?.[symbol]; if (v != null && v !== "" && Number.isFinite(Number(v)) && Number(r.to) > Number(r.from)) readLens.push(Number(r.to) - Number(r.from)); }
        readLens.sort((a, b) => a - b);
        const readMedian = readLens.length ? readLens[readLens.length >> 1] : null;
        const compositingSkipped = useComposites && readMedian != null && readMedian < compositeLength / 4 ? { medianM: readMedian, lengthM: compositeLength } : null;
        const coverageStats = {}; // #3269 — the readings no kept composite took
        if (useComposites && !compositingSkipped) {
          // TASKS.csv #3105 — in slices of holes (the window paints between them): one 0.6 s task on WA iron's 147,891 assays; the same composites
          intervals = await compositeDownholeSliced(runAssays, symbol, unit, elementUnits, {
            stats: coverageStats, // #3269
            length: compositeLength, minCoverage, // TASKS.csv #262 — was hardcoded 0.5
            capValue: cap,
            domainRows: domainRowsSel, // #1571 — a built-in or a custom layer
            ...(domainRowsSel && Object.values(capByDomain).some((v) => Number(v) > 0) ? { capByDomain: Object.fromEntries(Object.entries(capByDomain).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) } : {}), // #1571
          }); // no signal: the run's AbortController is made after this (the Cancel button acts on the estimate)
        } else {
          // TASKS.csv #571 — duplicates / overlaps resolved, values in `unit`, as in compositing
          const raw = rawSampleIntervals(runAssays, symbol, unit, elementUnits, { capValue: cap });
          intervals = raw.intervals;
          rawStats = raw.stats;
        }
        await nextTask(); // TASKS.csv #3060 — compositing, placing the points and the unsampled metres were one ~1 s task: the window paints between them
        let { points, dropped, clamped, beyondTrace } = await samplePointsSliced(intervals, collars, survey, desurveyHole, desurveyMethod); // #135; in slices of holes: #3111 (#3105's follow-up)
        // TASKS.csv #2721 — each composite's share of its metres filled from the picked log (its value is partly the log's)
        const logFills = uns.mode === "log" ? (filled.fills || []).filter((f) => f.unsampledFill === "log") : [];
        if (logFills.length) {
          const byHole = new Map(); for (const f of logFills) (byHole.get(f.hole_id) || byHole.set(f.hole_id, []).get(f.hole_id)).push(f);
          points = points.map((p) => { const L = byHole.get(p.hole_id); if (!L) return p; let m = 0; for (const f of L) { const a = Math.max(p.from, f.from), b = Math.min(p.to, f.to); if (b > a) m += b - a; } return m > 0 ? { ...p, logFrac: Math.min(1, m / Math.max(1e-9, p.to - p.from)) } : p; });
        }
        // TASKS.csv #517 — a hard boundary at a closed modelled volume: only samples inside it inform the estimate,
        // and only blocks whose centre is inside it are kept (a block outside is not estimated, not set to zero)
        let inShell = null, shellInfo = null, carryInside = null; // carryInside: #3784
        const beforeShell = points; // #5613
        if (shellId) {
          const sh = (volumeShells || []).find((v) => v.id === shellId);
          const closed = sh ? isMeshClosed(sh.positions, sh.indices) : null;
          if (!sh || !closed?.closed) { setError(sh ? tr("\"{name}\" is not a closed solid ({boundaryEdges} open edges).", { name: sh.name, boundaryEdges: closed.boundaryEdges }) : tr("That volume is no longer in the project.")); setRunning(false); job.end(); return; }
          // TASKS.csv #860 — a shell that crosses itself has no well-defined inside (parity flips inside the overlap)
          const vs = await validateSolidAsync(sh.positions, sh.indices); // #3791 — in a worker, and kept for the session
          if (vs.selfIntersectingPairs > 0) { setError(tr("\"{name}\" crosses itself ({n} triangle pairs). Fix or rebuild it.", { name: sh.name, n: vs.selfIntersectingPairs })); setRunning(false); job.end(); return; }
          const q = buildMeshQuery(sh.positions, sh.indices);
          inShell = (p) => isPointInsideMesh(q, p);
          const before = points.length;
          points = points.filter((p) => inShell(p));
          shellInfo = { name: sh.name, samplesInside: points.length, samplesOutside: before - points.length, withheld: withheldSolid(sh), withheldText: withheldText(sh) /* #5720 */ };
          carryInside = { positions: sh.positions, indices: sh.indices }; // #3784 — only the blocks kept credit their samples
        }
        // #3269 — no composite kept (every window under the minimum coverage) is not a placing problem: say what left the readings out
        if (!points.length && !intervals.length && coverageStats.readings > 0 && coverageStats.leftOut === coverageStats.readings) { setError(tr("All {n} readings were left out, in composites under the minimum coverage ({c} %). Lower it, or untick compositing.", { n: coverageStats.readings.toLocaleString(), c: Math.round(minCoverage * 100) })); setRunning(false); job.end(); return; }
        if (!points.length) { setError(shellInfo ? tr("No {symbol} samples fall inside \"{name}\".", { symbol, name: shellInfo.name }) : tr("No sample points could be placed in 3D — check that holes have collars and (ideally) survey data.")); setRunning(false); job.end(); return; }
        // TASKS.csv #5543 — each sample and each block column on its height; what has none is left out and counted
        const allPoints = points, onHeights = heights.on ? heights.place(points, bounds, cell3) : null;
        if (onHeights?.error) { setError(onHeights.error); setRunning(false); setProgress(null); job.end(); return; }
        if (onHeights) points = onHeights.points;
        let logInfo = null; // TASKS.csv #1741 — a geometric mean per block: interpolate log10 values, convert the blocks back below
        if (logValues) logInfo = logPoints(points);
        const estPts = logInfo ? logInfo.points : points; // the raw points stay for the checks and the composite statistics
        // TASKS.csv #292 — an unbounded search makes every sample a candidate for every block
        // (measured: 81 s of blocked main thread at 62,500 blocks x 5,000 points). 0 now means "cap at
        // the grid's own diagonal", which is a mathematical no-op but a real computational bound.
        const gridDiagonal = Math.sqrt(
          (bounds.xmax - bounds.xmin) ** 2 + (bounds.ymax - bounds.ymin) ** 2 + (bounds.zmax - bounds.zmin) ** 2
        );
        // TASKS.csv #1411 — no search radius: support is still scored against a distance from the data, twice the median spacing
        // between the holes' sample centroids (a fan's holes spread apart at depth), not the grid diagonal
        let supportRef = 0;
        if (!(searchRadius > 0)) {
          const cen = new Map();
          for (const p of points) { const c = cen.get(p.hole_id) || { x: 0, y: 0, z: 0, n: 0 }; c.x += p.x; c.y += p.y; c.z += p.z; c.n++; cen.set(p.hole_id, c); }
          const cs = [...cen.values()].map((c) => [c.x / c.n, c.y / c.n, c.z / c.n]);
          const nn = cs.map((a) => arrMin(cs.filter((b) => b !== a).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))).filter(Number.isFinite).sort((a, b) => a - b);
          if (nn.length) supportRef = Math.max(2 * nn[nn.length >> 1], 2 * Math.max(cell3.dx, cell3.dy, cell3.dz));
        }
        const ac = new AbortController(); abortRef.current = ac;
        await nextTask(); // #3060
        // TASKS.csv #2596 (review #2486, WA lithium) — every hole's drilled metres with no sample of this element (barren-filled metres count
        // as sampled: #2417), so each block can be flagged when such a metre is nearer to it than its nearest sample
        const unsampledPointsFor = (rows, el, u) => { // #3014 — per element: a set's members get their own
          const sampled = sampledByHole(resolvedSegments(rows, el, u, elementUnits));
          const byHole = new Map(); for (const sv of survey) { if (!byHole.has(sv.hole_id)) byHole.set(sv.hole_id, []); byHole.get(sv.hole_id).push(sv); }
          // #3008 — the traces desurveyed when the dialog opened are reused; only the holes it skipped (no assay) are desurveyed here
          const known = traceBounds?.traceOf;
          const traces = runCollars.map((c) => { let pts = known?.get(c.hole_id) || null; if (!pts) { try { pts = desurveyHole(c, byHole.get(c.hole_id) || [], desurveyMethod) || []; } catch { pts = []; } } return { hole_id: c.hole_id, pts }; }); // runCollars: #3006
          const pad = Math.min(searchRadius > 0 ? searchRadius : gridDiagonal, 1000);
          const step = Math.max(1, Math.min(useComposites ? compositeLength : 2, Math.min(cell3.dx, cell3.dy, cell3.dz) / 2));
          return unsampledDrillPoints(traces, sampled, step, { xmin: bounds.xmin - pad, xmax: bounds.xmax + pad, ymin: bounds.ymin - pad, ymax: bounds.ymax + pad, zmin: bounds.zmin - pad, zmax: bounds.zmax + pad });
        };
        const unsPts = unsampledPointsFor(runAssays, symbol, unit);
        await nextTask(); // #3060
        // #3014 — the grid, search and domain rule, shared by a set's members
        const trendOpts = trend ? { basis: trendBasis(trend), scales: trendSearchScales(trend) } : null;
        const baseOpts = {
          bounds, cellSize: cell3, maxBlocks: blockBudget, // #626; cell3 / bounds: the matched lattice (#724)
          method, searchRadius, minSamples, maxSamples, maxPerHole, // maxPerHole: #709; searchRadius is set below (#4852)
          minHoles,                                              // TASKS.csv #258
          materialHoles,                                         // TASKS.csv #1573
          restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain /* #2541 */,     // TASKS.csv #260
          support: classifySupport,                              // TASKS.csv #91/#92
          ...(supportRef > 0 ? { supportRef } : {}),             // #1411
          ...(trendOpts ? { trend: trendOpts } : {}), // TASKS.csv #650 — ellipsoidal search
          ...(alongRun ? { surface: alongRun.surface, maxBlocks: Math.round(1.1 * blockBudget) } : {}), // #5990 — the dialog counted along the holes, the engine from the composites: a little room
          ...(onHeights ? { ...onHeights.opts, maxBlocks: Math.round(1.25 * blockBudget) } : {}), // #5543 — the dialog counted the blocks in reach at sea level: a little room
        };
        // TASKS.csv #3163 (split from #3014) — the set's other elements composited and placed BEFORE the primary's run. A member whose points are
        // the primary's (the same holes, positions, lengths and domains: every composite carries it) is estimated in the primary's own search and
        // its nearest-neighbour check in the check's: one search for the set instead of one per element, with the same values. The others run on
        // their own as before; so does every member under kriging (each fits its own variogram) or a log10 run.
        const prep = [];
        // TASKS.csv #3802 — a member of a run limited to the element's grade shell takes its own element's closed grade shell when it has one (its samples, its blocks);
        // else the primary's. A shell that crosses itself has no inside: that member follows the primary's.
        const memberShells = new Map();
        const shellOfMember = async (el) => {
          if (memberShells.has(el)) return memberShells.get(el);
          let r = { inShell, name: shellInfo?.name, own: false, solid: carryInside };
          const own = ownShellFor(volumeShells, el, { auto: gradeLimit, primaryId: shellId });
          const sh = own ? (volumeShells || []).find((v) => v.id === own.id) : null;
          if (sh && (await validateSolidAsync(sh.positions, sh.indices)).selfIntersectingPairs === 0) { const q = buildMeshQuery(sh.positions, sh.indices); r = { inShell: (p) => isPointInsideMesh(q, p), name: sh.name, own: true, solid: { positions: sh.positions, indices: sh.indices } /* #6096 */ }; }
          memberShells.set(el, r);
          return r;
        };
        for (const el of others) {
          const u = elementUnits[el] || "ppm";
          const unsM = resolveUnsampled("estimate", { assays: srcAssays, collars: runCollars, symbol: el, unit: u, elementUnits, logCtx: { layers, customLayers } });
          const fm = unsM.apply(srcAssays), rows = fm.assays;
          const mCapN = Number(memberCapOf(el)), mCap = mCapN > 0 ? mCapN : null; // #3271
          const mCov = {}, iv = useComposites ? await compositeDownholeSliced(rows, el, u, elementUnits, { length: compositeLength, minCoverage, capValue: mCap, domainRows: domainRowsSel, stats: mCov }, { signal: ac.signal }) /* #3105 */ : rawSampleIntervals(rows, el, u, elementUnits, { capValue: mCap }).intervals;
          let mp = (await samplePointsSliced(iv, collars, survey, desurveyHole, desurveyMethod, { signal: ac.signal })).points; // #3111
          const msh = inShell ? await shellOfMember(el) : null, mAll = mp.length; let mBare = 0; // #3802
          if (msh) mp = mp.filter((q) => msh.inShell(q));
          if (onHeights) { const h = onHeights.member(mp); mp = h.points; mBare = h.none + h.many; } // #5543
          prep.push({ el, u, unsM, fm, rows, mCap, mp, mUns: mp.length ? unsampledPointsFor(rows, el, u) : [], msh, mCov /* #6096 */, mBare, mOutside: mAll - mp.length - mBare });
        }
        // TASKS.csv #4852 — no radius: every sample, the members' too, in the search frame. The high-grade share stays a share of the typed radius, or of the diagonal
        const reachM = searchRadius > 0 ? searchRadius : unlimitedReach([estPts, ...prep.map((q) => q.mp)], bounds, trendOpts, alongRun?.surface);
        baseOpts.searchRadius = reachM;
        const highGradeRadiusM = highGrade ? highGrade.factor * (searchRadius > 0 ? searchRadius : gridDiagonal) : null;
        const samePoints = (a, b) => a.length === b.length && a.every((q, i) => { const r = b[i]; return q.hole_id === r.hole_id && q.x === r.x && q.y === r.y && q.z === r.z && (q.length ?? null) === (r.length ?? null) && (q.domain ?? null) === (r.domain ?? null); });
        const sharedIdx = prep.map((q, k) => (q.mp.length && sharesPrimarySearch(memberMethodOf(q.el), method, !!logInfo) /* #3164 */ && samePoints(q.mp, estPts) && !highGrade && !q.msh?.own /* #6096: its metal is counted inside its own solid */ ? k : -1)).filter((k) => k >= 0);
        const sharedValues = sharedIdx.length ? sharedIdx.map((k) => Float64Array.from(prep[k].mp, (q) => q.value)) : null;
        const wholePass = !!inShell && !!gradeShell; // #5613 — a limited run also says the volume with no limit
        const share = 1 / (1 + others.length - sharedIdx.length + (wholePass ? 1 : 0)); // #3014 — the primary's part of the progress bar (#3163: shared members take none)
        setStage(others.length ? symbol : null);
        const est = await runEstimation("block", estPts, {
          ...baseOpts,
          ...(method === "ok" && !weakFitAccepted.current ? { askOnWeakFit: true } : {}), // #3273 — a weak automatic fit asks first
          ...(method === "ok" ? { variogram: { model: vgUse, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) } } : {}), // #709
          ...(method === "ok" && drift !== "none" ? { drift } : {}), // #4964
          ...(unsPts.length ? { unsampledPoints: unsPts } : {}), // #2596
          ...(logFills.length ? { logShare: true } : {}), // #2721
          ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}), // #3816 — the primary's own search only: a member's grades are another element's, and it then runs its own search
          ...(sharedValues ? { members: { values: sharedValues, unsampled: sharedIdx.map((k) => prep[k].mUns) } } : {}), // #3163
          carry: true, ...(carryInside ? { carryInside } : {}), // #3784
        }, { onProgress: (f) => setProgress(share * (method === "nn" ? f : 0.8 * f)), signal: ac.signal });
        // #3163 — what the shared members take from this run, before the primary's trims touch it
        const sharedRun = sharedValues ? { cells: est.memberCells, supportCounts: est.supportCounts, dominated: est.dominatedCells, mlsCounts: est.mlsCounts, carry: est.memberCarry /* #6096 */ } : null;
        // TASKS.csv #1051 — a nearest-neighbour model over the same grid, search, domains and trend (one sample per block,
        // so it is cheap): its mean over the same blocks is the declustered mean the estimate is checked against
        const nnOpts = { // #3271 — shared with the set's members' own checks
          bounds, cellSize: cell3, maxBlocks: blockBudget, method: "nn", searchRadius: reachM,
          minSamples: 1, maxSamples: 1, minHoles: 1, restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain /* #2541 */,
          ...(trendOpts ? { trend: trendOpts } : {}), ...(onHeights ? { ...onHeights.opts, maxBlocks: baseOpts.maxBlocks } : {}), // #5543
          ...(alongRun ? { surface: alongRun.surface, maxBlocks: baseOpts.maxBlocks } : {}), // #5990
        };
        const nnEst = method === "nn" ? est : await runEstimation("block", estPts, { ...nnOpts, ...(sharedValues ? { members: { values: sharedValues } } : {}) /* #3163 */ }, { onProgress: (f) => setProgress(share * (0.8 + 0.2 * f)), signal: ac.signal, checkOnly: true /* #3060 — only joined against the estimate: kept as columns */ });
        // TASKS.csv #5613 — the same settings over the whole grid with every sample, values only: what the limit takes away
        let whole = null;
        if (wholePass) {
          try {
            const placed = heights.on ? heights.place(beforeShell, wholeBounds, cell3) : null, all = placed?.points || beforeShell;
            const lp = logValues ? logPoints(all) : null, pts = lp ? lp.points : all;
            const { supportRef: _unused, carry: _c, ...plain } = baseOpts;
            const r = await runEstimation("block", pts, {
              ...plain, ...(placed?.opts || {}), bounds: wholeBounds, support: false, searchRadius: searchRadius > 0 ? searchRadius : unlimitedReach([pts], wholeBounds, trendOpts, alongRun?.surface),
              ...(method === "ok" ? { variogram: { model: vgUse, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) }, ...(drift !== "none" ? { drift } : {}) } : {}),
              ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}),
            }, { onProgress: (f) => setProgress(share * (1 + f)), signal: ac.signal, checkOnly: true });
            whole = r.checkColumns;
            if (lp) for (let i = 0; i < whole.n; i++) whole.value[i] = lp.back(whole.value[i]);
          } catch (err) { if (err.cancelled) throw err; } // e.g. over the block budget at this cell size: the result says it was not computed
        }
        if (logInfo) { for (const c of est.cells) c.value = logInfo.back(c.value) /* #6137 */; if (nnEst !== est) { const v = nnEst.checkColumns.value; for (let i = 0; i < v.length; i++) v[i] = logInfo.back(v[i]); } } // #1741 — back to data units
        // TASKS.csv #404 — the parameters are captured AT RUN TIME (the form can be edited before
        // "Add to project"), and travel with the block model into the project file.
        let outsideArea = 0; // #1570 — set below when a design-string area drops blocks; params read it, so it is declared first
        const params = {
          holeIds: [...new Set(points.map((p) => p.hole_id))], // TASKS.csv #3595 — the holes the estimate used: the grade-tonnage table's SG mean is theirs
          tool: "Grade estimation", ...(sourceData ? {} : { assayStamp: await stamped }) /* #3686 — the assays it read (a log source is not the assays) */, element: symbol, method, samplesFrom: samplesFrom === "checked" && checkedHoleIds?.size ? `holes checked in the Holes list (${checkedCount} of ${collars.length})` : "every hole", /* #2544 */ cellSizeM: matched || cell3.dz !== cell3.dx ? [cell3.dx, cell3.dy, cell3.dz] : cellSize, paddingM: padding, // #2423: the #2544 note had commented out cellSizeM and paddingM
          ...(lattice ? { gridOrigin: [lattice.ox, lattice.oy, lattice.oz], gridMatched: matched ? matched.m.name : "typed origin" } : {}), // #724
          gridFrom: shellBox ? `box of the restricting solid "${shellBox.name}" within the drilling` : areaString ? `inside the closed design string "${areaString.name}" (${outsideArea} block(s) outside it dropped)` : gridMode === "checked" && checkedBounds ? `desurveyed traces of the ${checkedBounds.holes} checked hole(s)` : traceBounds ? `desurveyed traces of ${traceBounds.holes} assayed hole(s)` : "collar box (no hole could be desurveyed)", // #521; #1570
          searchRadiusM: searchRadius > 0 ? searchRadius : Math.round(reachM), searchRadiusWasUnlimited: !(searchRadius > 0), ...(supportRef > 0 ? { supportScoredAgainstM: Math.round(supportRef) } : {}), ...(classifySupport ? { interpolatedRule: INTERPOLATED_RULE } : {}), // #1411; #6135
          minSamples, maxSamples, minHoles, maxSamplesPerHole: maxPerHole || null,
          ...(highGrade ? { highGradeSearch: { atOrAbove: highGrade.min, unit, withinFractionOfRadius: highGrade.factor, radiusM: Math.round(highGradeRadiusM) } } : {}), // #3816
          // TASKS.csv #3255 — the record says whether #1573's 5 % rule was on (two models differing only in it had identical parameters)
          ...(minHoles > 1 ? { secondHoleRule: materialHoles ? "a second hole counts when it carries at least 5 % of the inverse-distance weight, except for a block within a cell of its nearest composite (there every hole in reach counts)" : "every hole in reach counts" } : {}),
          searchTrend: trend ? { name: trend.name, dip: trend.dip, dipAzimuth: trend.dipAzimuth, pitch: trend.pitch, ratios: trend.ratios, ellipsoidM: [1, trend.ratios.int / trend.ratios.max, trend.ratios.min / trend.ratios.max].map((f) => Math.round(f * reachM)) } : null, // #650
          // TASKS.csv #3679 — the plane the search followed, fitted at run time to these samples
          ...(alongRun ? { searchAlong: { ...alongRun.record, alongM: Math.round(reachM), acrossM: +(reachM / alongRun.surface.across).toFixed(1) } } : {}), // #5990
          ...(planeFit?.drilling?.drilling && !modelTrend && !follow ? { searchPlaneRejected: `the plane of the ${planeFit.n} samples at or above ${planeFit.cutoff.value} ${unit} (${Math.round(planeFit.rejected.dip)}° towards ${Math.round(planeFit.rejected.dipAzimuth)}°) is the shape of the drilling: all ${planeFit.drilling.all.n} samples lie ${Math.round(planeFit.drilling.angleDeg)}° from it, ${planeFit.drilling.within} of ${planeFit.drilling.holes} holes within 30° of it; searched with the sphere` } : {}), // #3782
          ...(planeTrend ? { searchPlane: { fittedTo: `${planeFit.n} ${symbol} samples at or above ${planeFit.cutoff.value} ${unit} from ${planeFit.holes} holes`, cutoffFrom: planeFit.cutoff.from === "shell" ? `the grade shell "${planeFit.cutoff.name}"` : "the samples' 90th percentile", ...(sphereFromSpacing ? { sphereOfTheSameVolumeM: sphereFromSpacing } : {}) } } : {}),
          composited: useComposites && !compositingSkipped, compositeLengthM: useComposites && !compositingSkipped ? compositeLength : null, minCoverage: useComposites && !compositingSkipped ? minCoverage : null,
          ...(compositingSkipped ? { compositingSkipped: `the readings are ${Math.round(compositingSkipped.medianM * 100) / 100} m long (median), under a quarter of the ${compositeLength} m composites: each reading estimated as a sample of its own` } : {}), // #3269
          ...(coverageStats.leftOut > 0 ? { readingsUnderCoverage: `${coverageStats.leftOut} of ${coverageStats.readings} readings in no composite with at least ${Math.round(minCoverage * 100)} % coverage` } : {}), // #3269
          capValue: Number.isFinite(cap) ? cap : null, capAudit: cap != null ? capAudit(srcAssays, symbol, unit, elementUnits, cap) : null, includeQAQC, ...(blastIds.size ? { blastHoles: withBlast ? `included (${blastIds.size})` : `left out (${blastIds.size})` } : {}), /* #6117 */ // capAudit: #533
          ...limitRecord(symbol), // #5582
          ...(floorsFound.length ? { floorValues: floorsFound.map((f) => ({ symbol: f.symbol, sharePct: Math.round(f.share * 1000) / 10, floor: f.floor, mode: floorModes[f.symbol]?.mode || "keep", kind: f.kind || "floor", ...(floorModes[f.symbol]?.mode === "set" ? { setTo: Number(floorModes[f.symbol].value) } : {}) })) } : {}), // #3788 — which elements were mostly the detection floor, and what was done with it
          // TASKS.csv #529 — the unit of the estimated values and of the cap (an "Au" column could be ppm or ppb); and the
          // domain fields, which #533's edit had left inside the comment above (estimates since then lacked them)
          unit, capUnit: cap != null ? unit : null, domain: domainChoice ? domainChoice.label : null, ...(domainRowsSel && Object.values(capByDomain).some((v) => Number(v) > 0) ? { capByDomain: Object.fromEntries(Object.entries(capByDomain).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) } : {}), /* #1571 */ restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain /* #2541 */, // #2423: the #1571 note had commented these out of the record
          desurveyMethod: desurveyMethod || "minimum curvature", samplePoints: points.length, generatedAt: new Date().toISOString(),
          ...uns.params(filled), beyondFlagged: true, // #2417 / #2542 — the unsampled metres' reading; each block flagged above / below its samples
          nearUnsampledFlagged: true, unsampledDrillPoints: unsPts.length, // #2596 — each block flagged when unsampled drilling is nearer than its nearest sample
          nearUnsampledHoles: NEAR_UNSAMPLED_HOLES, // #3065 — the test took the run's holes (#3006): a model without this, from the checked holes, may carry stale flags
          ...(method === "ok" ? { varianceScale: logInfo ? "log10" : "data units" } : {}), // #4855
          ...(source ? { source: `${source.label} (${sourceData.assays.length} readings, values as logged)`, valueTransform: logInfo ? `log10 (each block a geometric mean; ${logInfo.belowFloor} value(s) at or below zero floored at ${logInfo.floor})` : "none", ...(sourceData.pointRows ? { pointSupportM: sourceData.pointSupport } : {}) } : {}), // #1741
        };
        if (est.drift) params.krigingDrift = est.drift.unfitted ? { terms: est.drift.terms, fitted: false } : { ...est.drift, fitted: true }; // #4964 — the least-squares drift added back at each block
        if (est.mlsCounts) params.mlsBlocks = est.mlsCounts; // #516 — how the linear trend was fitted
        if (est.variogram) { params.variogram = { ...est.variogram, frame: (alongRun ? `along the surface "${along.name}": the range is along it, across it 1/${+alongRun.surface.across.toFixed(1)} of that` : trend ? `in the trend "${trend.name}" frame: the range is along its major axis` : "isotropic") + (onHeights ? `, heights from "${heights.name}"${vgNugget !== "" && vgSill !== "" && vgRange !== "" && !vgFromSaved ? " (typed: not checked against them)" : ""}` : "") }; params.krigingBlocks = est.okCounts; } // #709
        if (est.dominatedCells) params.effectivelyOneHoleBlocks = est.dominatedCells; // #676 — 2+ holes, one with >= 95 % of the weight
        if (est.piercedBlocks) params.drilledBlocks = drilledRecord(est.piercedBlocks); // #3255
        est.blocksBeforeTrims = est.cells.length; // #2106
        // TASKS.csv #5728 — what these cuts drop had an estimate: it is not added to blocksSkipped, whose line says too few samples (1,578 blocks above the ground read so)
        if (inShell) { // #517
          const before = est.cells.length;
          est.cells = await filterSliced(est.cells, (c) => inShell(c), { signal: ac.signal }); // #3791 — in slices: one pass of the solid's inside test froze the window ~0.8 s
          est.blocksEstimated = est.cells.length;
          params.restrictedToVolume = `${shellInfo.name}: ${shellInfo.samplesInside} sample(s) inside used, ${shellInfo.samplesOutside} outside left out; ${before - est.cells.length} block(s) outside it dropped${shellInfo.withheld ? `; ${shellInfo.withheld}` : ""}`;
          params.restrictedToVolumeName = shellInfo.name; // #2069 — the default name says it
          // TASKS.csv #1410 (review #1352) — the tallies describe the blocks kept, not the whole grid (they read "22 estimated" beside
          // "48 extrapolated, 190,032 unsupported"). Unsupported blocks have no cell, so inside or outside cannot be told: not counted.
          // The recount itself now runs once, after every trim (#2106, below).
        }
        // TASKS.csv #803 — Matt: "I can't get my grade shell block model to end at surface". The grid is padded around the
        // samples, so near the surface its top layers were in the air: a block whose centre is above the terrain is dropped
        // (outside the terrain's footprint nothing is known, so nothing is dropped)
        // #1570 — a design-string area: blocks whose centre is outside the polygon are dropped
        if (areaString) {
          const pts = areaString.vertices.map((q) => ({ x: q[0], y: q[1] }));
          const before = est.cells.length;
          est.cells = est.cells.filter((c) => pointInPolygon(c.x, c.y, pts));
          outsideArea = before - est.cells.length;
          est.blocksEstimated = est.cells.length;
          est.cutOutsideArea = outsideArea;
        }
        await nextTask(); // TASKS.csv #3060 — the ground cut (a terrain lookup per block) is a task of its own
        // TASKS.csv #3589 (Macpass Tom West: 195 drilled blocks dropped as 'above the ground' by the collar surface through the adit's collars) —
        // the collar surface, an estimate of the ground, is raised over the samples above it as the grade shell's is (#3580, lib/groundNotBelowSamples.js):
        // the block that holds one is not taken for air, unless its centre is above that hole's own collar (#5520). A terrain is not changed.
        const cutGround = groundAt && cutAtGround ? (groundSource === "collars" ? (await import("../lib/groundNotBelowSamples.js")).groundNotBelowSamples(groundAt, allPoints /* #5543: those without a height too */, { reachM: Math.max(cell3.dx, cell3.dy), marginM: cell3.dz / 2, collars }).at : groundAt) : null;
        if (cutGround) { // cutAtGround: #2217
          const before = est.cells.length;
          est.cells = est.cells.filter((c) => { const g = cutGround(c.x, c.y); return !isAir(c.z, g); });
          const cut = before - est.cells.length;
          est.blocksEstimated = est.cells.length;
          params.cutAtTerrain = groundSource === "collars" ? `${cut} block(s) whose centre is above the ground interpolated between the collars dropped (no terrain)${collarGroundRecord(levelCollars, survey)}` /* #2584; #3653: the collars and checks the dialog's note and the cut use */ : `${cut} block(s) whose centre is above the terrain dropped`; // #1616
          params.groundFrom = groundSource || "terrain";
          // TASKS.csv #5520 — the blocks kept above the collar surface, round samples that lie above it
          est.keptAboveGround = cutGround === groundAt ? 0 : est.cells.reduce((n, c) => n + (isAir(c.z, groundAt(c.x, c.y)) ? 1 : 0), 0);
          if (est.keptAboveGround) params.keptAboveCollarSurface = est.keptAboveGround;
          est.cutAboveGround = cut;
        }
        if (onHeights) { // TASKS.csv #5543 — with the run's own limits, so the share is of what this model would hold
          const inside = areaString ? areaString.vertices.map((q) => ({ x: q[0], y: q[1] })) : null;
          params.heightsFrom = await onHeights.record(allPoints, { searchRadius: reachM, trend: trendOpts }, (c) => (!inShell || inShell(c)) && (!inside || pointInPolygon(c.x, c.y, inside)) && !(cutGround && isAir(c.z, cutGround(c.x, c.y))));
        }
        // TASKS.csv #5613 — the volumes at or above the grade shell's cut-off, and how far from any sample an unlimited one reaches
        let volumes = null;
        {
          const cutoff = gradeShell?.cutoff, spacingM = searchFrom?.medianM;
          if (gradeShell && inShell) {
            const poly = areaString ? areaString.vertices.map((q) => ({ x: q[0], y: q[1] })) : null;
            const keepWhole = (x, y, z) => (!poly || pointInPolygon(x, y, poly)) && !(cutGround && isAir(z, cutGround(x, y)));
            volumes = { cutoff, limitedTo: shellInfo.name, insideM3: volumeAbove(est.cells, cutoff), wholeM3: whole ? volumeAbove(whole, cutoff, keepWhole) : null };
          } else if (gradeShell) {
            const sh = (volumeShells || []).find((v) => v.id === gradeShell.id);
            let insideM3 = null;
            if (sh && (await validateSolidAsync(sh.positions, sh.indices)).selfIntersectingPairs === 0) {
              const q = buildMeshQuery(sh.positions, sh.indices);
              insideM3 = volumeAbove(await filterSliced(est.cells.filter((c) => c.value >= cutoff), (c) => isPointInsideMesh(q, c), { signal: ac.signal }), cutoff);
            }
            volumes = { cutoff, name: gradeShell.name, insideM3, wholeM3: volumeAbove(est.cells, cutoff) };
          }
          const shares = farShares(est.cells, beforeShell, spacingM, gradeShell ? cutoff : -Infinity), far = inShell ? null : shares?.above;
          if (far != null) volumes = { ...volumes, farShare: far, spacingM };
          Object.assign(params, farRecord(shares?.all, spacingM)); // #6077 — of ALL blocks, for the project report
        }
        // TASKS.csv #2106 — every trim above (volume, area, terrain) drops blocks: recount the one-hole / dominated / support tallies from
        // the blocks kept, or the one-hole share read 102 % on Woodjam after the terrain cut
        if (est.cells.length !== est.blocksBeforeTrims) {
          const t = retallyKeptCells(est.cells, { method, supportCounts: est.supportCounts, dropUnsupported: !!inShell });
          est.singleHoleCells = t.singleHoleCells; est.dominatedCells = t.dominatedCells;
          if (t.supportCounts) est.supportCounts = t.supportCounts;
          if (est.dominatedCells) params.effectivelyOneHoleBlocks = est.dominatedCells; else delete params.effectivelyOneHoleBlocks;
        }
        // TASKS.csv #1735 (review #1645, Copley) — the highest composites with no estimated block within a cell of them: the
        // two-hole rule left the only Cu intercept without a block and put the copper 90-110 m away
        await nextTask(); // TASKS.csv #2547 — the checks after the worker answers run as separate tasks, so the window paints between them
        est.topUnsupported = topCompositesWithoutBlocks(points, est.cells, Math.max(cell3.dx, cell3.dy, cell3.dz), { bounds }); // #2418: the real cell; bounds: #2456
        { let all = 0, out = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; if (c.beyond) out += m; } est.beyondShare = all > 0 ? out / all : 0; } // #2417 — metal share above / below every informing sample
        { let all = 0, near = 0, nb = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; if (c.nearUnsampled) { near += m; nb++; } } est.nearUnsampledShare = all > 0 ? near / all : 0; est.nearUnsampledCount = nb; } // #2596 — the kept blocks
        if (logFills.length) { let all = 0, lg = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; lg += m * (c.fromLog || 0); } est.fromLogShare = all > 0 ? lg / all : 0; } // #2721
        await nextTask(); // #2547
        est.belowDrilling = belowDrilling(est.cells, points, Number(searchRadius) || 0); // TASKS.csv #2546
        // TASKS.csv #3060 — the check against the NN model and the first swath (Easting) worked out here, a task each, so the result's first
        // render reads them (lib/estimateCheck.js keeps them) instead of joining every block inside it
        const nnCheck = method === "nn" ? est.cells : nnEst.checkColumns;
        await nextTask();
        // TASKS.csv #3784 — what qualifies the tonnage, kept on the model for Grade-tonnage: the check against the NN model, the composites' grades,
        // and how few composites carry the metal (project data: English)
        { const ck = estimateCheck(est.cells, nnCheck, points);
          const mean = meanRecord(ck); if (mean) params.estimateCheck = mean;
          Object.assign(params, metalRecord(symbol, estPts, est.carry, carryInside && shellInfo?.name)); }
        await nextTask(); swath(est.cells, nnCheck, points, "x");
        await nextTask(); 
        // TASKS.csv #3014 — the set's other elements: the same grid (bounds, cell size and budget: the same lattice), search, trend and domain
        // rule. Each is composited on its own (a sample missing the element is left out for it), takes the unsampled-metres choice saved for it
        // here (else left out), its own top cut (#3271: its P99 when its CV is over 150 %, as shown and edited in the dialog), and kriging fits
        // its own variogram; then the primary's trims. #3271 — and its own check against a nearest-neighbour pass on the same grid.
        const members = [];
        const inArea = areaString ? ((pts) => (x, y) => pointInPolygon(x, y, pts))(areaString.vertices.map((q) => ({ x: q[0], y: q[1] }))) : null;
        let ownRuns = 0; // #3163 — members run on their own so far (the progress bar's steps)
        for (let k = 0; k < others.length; k++) {
          const { el, u, unsM, fm, mCap, mp, mUns, msh, mCov, mBare /* #5543 */, mOutside } = prep[k]; // #3163 — composited and placed before the primary's run; msh: its restricting solid (#3802)
          setStage(el);
          await nextTask();
          if (!mp.length) { members.push({ ...memberSummary(el, u, [], 0), cells: [], cap: mCap }); continue; }
          const j = sharedIdx.indexOf(k); // #3163 — estimated in the primary's search
          const mMethod = memberMethodOf(el); // #3164 — its own method, or the primary's
          let me;
          if (j >= 0) me = { cells: sharedRun.cells[j], supportCounts: sharedRun.supportCounts, dominatedCells: sharedRun.dominated, mlsCounts: sharedRun.mlsCounts, carry: sharedRun.carry[j] };
          else {
            try {
              me = await runEstimation("block", mp, { ...baseOpts, method: mMethod /* #3164 */, ...(mMethod === "ok" ? { variogram: { model: vgModel } } : {}), ...(mMethod === "ok" && !weakOkMembers.current.has(el) ? { askOnWeakFit: true } : {}) /* #4857 */, ...(mUns.length ? { unsampledPoints: mUns } : {}), carry: true, ...(msh?.solid ? { carryInside: msh.solid } : {}) /* #6096 */ }, { onProgress: (f) => setProgress(share * (1 + ownRuns + f)), signal: ac.signal });
            } catch (err) {
              if (err.cancelled) throw err;
              if (err.weakFit) throw Object.assign(err, { weakFit: { ...err.weakFit, element: el, unit: u } }); // #4857
              throw new Error(`${el}: ${err.message}`);
            }
            ownRuns++;
          }
          const t = await trimLikeSliced(me.cells, { inShell: msh ? msh.inShell : inShell, inArea, groundAt: cutGround }, { signal: ac.signal }); // #3589; sliced: #3791: the same raised ground
          // #3271 — the member's own check: composites, nearest neighbour and estimate means over its blocks
          const mNn = mMethod === "nn" /* #3164 */ ? null : j >= 0 ? { checkColumns: nnEst.memberCheckColumns[j] } /* #3163 */ : await runEstimation("block", mp, nnOpts, { signal: ac.signal, checkOnly: true });
          await nextTask();
          const mCheck = t.cells.length ? estimateCheck(t.cells, mNn ? mNn.checkColumns : t.cells, mp) : null;
          await nextTask();
          const mFar = j >= 0 && !msh?.own ? params.farShare : farRecord(farShares(t.cells, mp, searchFrom?.medianM)?.all, searchFrom?.medianM).farShare, mPierced = j >= 0 ? params.drilledBlocks : me.piercedBlocks && drilledRecord(me.piercedBlocks); // #6077 — in the primary's search: the same samples and blocks
          const mAudit = mCap != null ? capAudit(srcAssays, el, u, elementUnits, mCap) : null;
          let supportCounts = me.supportCounts, dominated = me.dominatedCells;
          if (t.dropped) { const rt = retallyKeptCells(t.cells, { method: mMethod /* #3164 */, supportCounts, dropUnsupported: !!inShell }); if (rt.supportCounts) supportCounts = rt.supportCounts; dominated = rt.dominatedCells; }
          await nextTask();
          const mKept = cutGround && cutGround !== groundAt ? t.cells.reduce((n, c) => n + (isAir(c.z, groundAt(c.x, c.y)) ? 1 : 0), 0) : 0;
          const mParams = { ...params };
          for (const key of MEMBER_OWN_KEYS) delete mParams[key];
          Object.assign(mParams, {
            ...(mFar ? { farShare: mFar } : {}), ...(mPierced ? { drilledBlocks: mPierced } : {}), ...(meanRecord(mCheck) ? { estimateCheck: meanRecord(mCheck) } : {}), ownChecks: true, // #6077 — its own, not the primary's
            // TASKS.csv #6096 — so are the composites' grades and the metal they carry, its holes, what its compositing left out, how it was kriged (with no drift) and its blocks above the collars
            ...metalRecord(el, mp, me.carry, msh?.name), holeIds: [...new Set(mp.map((q) => q.hole_id))], composited: useComposites, compositeLengthM: useComposites ? compositeLength : null, minCoverage: useComposites ? minCoverage : null,
            ...(mCov.leftOut > 0 ? { readingsUnderCoverage: `${mCov.leftOut} of ${mCov.readings} readings in no composite with at least ${Math.round(minCoverage * 100)} % coverage` } : {}), ...(mMethod === "ok" ? { varianceScale: "data units" } : {}), ...(mKept ? { keptAboveCollarSurface: mKept } : {}),
            element: el, unit: u, method: mMethod /* #3164 */, capValue: mCap, capUnit: mCap != null ? u : null, ...(mAudit ? { capAudit: mAudit } : {}), samplePoints: mp.length, ...unsM.params(fm), unsampledDrillPoints: mUns.length, ...limitRecord(el) /* #5582 */, // cap: #3271
            ...(me.variogram ? { variogram: { ...me.variogram, frame: params.variogram?.frame || (trend ? `in the trend "${trend.name}" frame: the range is along its major axis` : "isotropic") /* #3164: a kriged member of a non-kriged run */ }, krigingBlocks: me.okCounts } : {}), ...(me.mlsCounts ? { mlsBlocks: me.mlsCounts } : {}),
            ...(dominated ? { effectivelyOneHoleBlocks: dominated } : {}),
            ...(params.heightsFrom ? { heightsFrom: { ...params.heightsFrom, samples: mp.length + mBare, samplesLeftOut: mBare, samplesUnderAFold: 0 } } : {}), // #5543
            ...(msh?.own ? { restrictedToVolume: `${msh.name}: ${mp.length} sample(s) inside used, ${mOutside} outside left out; ${t.dropped} block(s) dropped by the restricting solid, the area string or the ground${withheldSolid(msh) ? `; ${withheldSolid(msh)}` : ""}`, restrictedToVolumeName: msh.name } : {}), // #3802
            ...(t.dropped ? { trimmedLikeThePrimary: `${t.dropped} block(s) dropped by the primary's limits (the restricting solid, the area string, the ground)` } : {}),
            ...(j >= 0 ? { searchSharedWith: `${symbol}: estimated in the same neighbour search, on the same sample points` } : {}), // #3163
          });
          members.push({ ...memberSummary(el, u, t.cells, mp.length), method: mMethod /* #3164 */, cells: t.cells, params: mParams, supportCounts, cap: mCap, capAudit: mAudit, check: mCheck, checkNn: mNn ? mNn.checkColumns : t.cells, checkPoints: mp }); // cap / check: #3271; checkNn / checkPoints: the member's swaths, #3384
        }
        setStage(null);
        // TASKS.csv #3953 — shown in the project it was run in: now, or when that project's tab is shown again; never in another
        if (!(await landed(job))) { abortRef.current = null; setProgress(null); setStage(null); setRunning(false); job.end(); return; }
        resultProject.current = { key: job.key };
        const withBlocks = members.filter((m) => m.cells.length);
        if (withBlocks.length) { const set = setRecord(newSetId(), symbol, withBlocks.map((m) => m.element)); params.set = set; for (const m of withBlocks) m.params.set = set; }
        // TASKS.csv #4963 — the hole-out check runs on this run's composites and settings (its fitted variogram, not a refit)
        const cvRun = { points: estPts, opts: { ...baseOpts, ...(method === "ok" ? { variogram: est.variogram || { model: vgUse }, ...(est.drift ? { drift } : {}) /* #4964 */ } : {}), ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}), ...(logInfo ? { log10: true } : {}) /* #5382 */, ...(alongRun?.made ? { surface: { ...alongRun.surface, made: alongRun.made } } : {}) /* #5990 */ }, back: logInfo?.back ?? null, grid: est.grid, trim: (cells, signal) => trimLikeSliced(cells, { inShell, inArea, groundAt: cutGround }, { signal }).then((t) => t.cells) /* #6055 */ };
        setResult({ ...est, params, members, volumes /* #5613 */, solidWithheld: shellInfo?.withheldText || null /* #5720 */, nnCells: nnCheck /* #3060 */, checkPoints: points, cvRun, compositingSkipped, coverageLeftOut: coverageStats.leftOut > 0 ? { leftOut: coverageStats.leftOut, readings: coverageStats.readings, minCoverage } : null /* #3269 */, samplePointCount: points.length, outsideShell: shellInfo?.samplesOutside || 0 /* #5680 */, noCodeComposites: domainKey ? points.filter((p) => p.domain == null).length : 0 /* #2541 */, droppedCount: dropped, clampedCount: clamped, beyondTraceCount: beyondTrace, rawStats, intervalCount: intervals.length });
        setResultSig(runSig.current);
        setModelName(""); setCheckOf(null); setHoleOutOpen(false); // #5779: a name is for the result it was given to
        setAdded(false); setAddedSupport(false); setAddedKv(false); // a fresh run invalidates every "Added ✓" state
      } catch (e) {
        if (e.weakFit) setWeakFitAsk(e.weakFit); // #3273 — asked below the Run button, not an error
        else setError(e.cancelled ? infoNotice(tr("Estimation cancelled.")) /* #5866: not in red */ : describeError(runFailure(tr("Estimation failed."), e)));
      }
      abortRef.current = null; setProgress(null); setStage(null);
      setRunning(false);
      job.end(); // TASKS.csv #3953
    }, 40);
  };

  useEffect(() => { if (rerun) run(); }, [rerun]); // #3273 — a choice in the weak-fit question runs again with it (run reads the new method)
  const [added, setAdded] = useState(false);
  const [gtOpen, setGtOpen] = useState(false); // TASKS.csv #1577
  // TASKS.csv #5987 — the hole-out check's figures stay with the block model made from the run it checked: with it when added, or put on it when the check comes after
  const [check, setCheck] = useState(null), [addedAs, setAddedAs] = useState(null); // { run, record }; { run, id }
  const [oneHole, setOneHole] = useState(null); // { run, record }: TASKS.csv #6055 — Grade-tonnage's one-hole check, kept the same way
  const checksOf = (run) => ({ ...(check?.record && check.run === run ? { holeOutCheck: check.record } : {}), ...(oneHole && oneHole.run === run ? { oneHoleCheck: oneHole.record } : {}) });
  const withCheck = (params) => ({ ...params, ...checksOf(result?.cvRun) });
  useEffect(() => {
    if (!addedAs || isSameProject?.(resultProject.current) === false) return;
    const put = checksOf(addedAs.run);
    const m = voxelModels.find((x) => x.id === addedAs.id);
    if (m && Object.keys(put).some((k) => m.params?.[k] !== put[k])) updateVoxelModel?.(m.id, { params: { ...m.params, ...put } });
  }, [check, oneHole, addedAs, voxelModels]);
  const [addedSupport, setAddedSupport] = useState(false); // TASKS.csv #92
  // TASKS.csv #92 — same cells, `value` swapped for the 0–1 Data Support Index. Named explicitly so it
  // can never be mistaken for a grade model or for a statistical confidence surface once it is sitting
  // in the project's model list months later.
  // TASKS.csv #1737 (review #1645, Copley) — a result is named from ITS settings, not the dialog's current ones: a capped Cu IDW2 result was
  // added as "Au estimate (ok, 20.5m)" after the form had been changed
  const resultName = (own = modelName) => { // own "": the suggested name
    const p = result?.params || {};
    const c = Array.isArray(p.cellSizeM) ? (p.cellSizeM.every((v) => v === p.cellSizeM[0]) ? p.cellSizeM[0] : p.cellSizeM.join("×")) : p.cellSizeM;
    const r = p.searchRadiusM > 0 && !p.searchRadiusWasUnlimited ? `, r${Math.round(p.searchRadiusM)}m` : searchRadius > 0 ? `, r${Math.round(searchRadius)}m` : ""; // #1752 — estimates at different radii get different names
    const tr3 = trendRatioText(p.searchTrend || p.anisotropy), a = tr3 ? `, ${tr3}` : ""; // #2423 — estimates under different trends get different names
    // TASKS.csv #2069 (review #2013, Woodjam) — a restricted estimate and the whole-grid one had the same name; so did one from the checked holes
    const chk = /^holes checked in the Holes list \((\d+) of/.exec(p.samplesFrom || ""), w = p.restrictedToVolumeName ? `, in ${p.restrictedToVolumeName}` : "", h = chk ? `, ${chk[1]} checked holes` : "";
    const dn = domainNameSuffix(p); // #3014 — a hard-boundary estimate says so: ", by Lithology"
    return own.trim() || (p.element ? `${p.element} estimate (${p.method}, ${c}m${r}${a}${w}${h}${dn})` : `${symbol} estimate (${method}, ${cellLabel}m${r}${a})`);
  };
  const addSupportModel = () => {
    if (!result || !result.cells.length || !resultIsHere()) return; // resultIsHere: #3953
    const base = resultName();
    onAddModel({
      name: `${base} — Data Support Index (geometric, not a confidence)`,
      source: `support-index-${method}`,
      cells: result.cells.map((c) => ({ x: c.x, y: c.y, z: c.z, dx: c.dx, dy: c.dy, dz: c.dz, value: c.supportIndex, nSamples: c.nSamples, nHoles: c.nHoles, support: c.support })),
      params: { ...result.params, value: "Data Support Index (geometric, 0-1)" }, // TASKS.csv #404
    });
    setAddedSupport(true);
  };
  // TASKS.csv #709 — the kriging variance as its own block model, named so it can't be read as an error bar on grade
  const addKvModel = () => {
    if (!result || !result.cells.length || !resultIsHere()) return; // #3953
    const base = resultName(); // #1737
    const cells = result.cells.filter((c) => Number.isFinite(c.kv)).map((c) => ({ x: c.x, y: c.y, z: c.z, dx: c.dx, dy: c.dy, dz: c.dz, value: c.kv, nSamples: c.nSamples, nHoles: c.nHoles }));
    const label = krigingVarianceLabel(unit, result.params.varianceScale); // #4855
    onAddModel({ name: `${base} — ${label.name}`, source: "kriging-variance", cells, params: { ...result.params, value: label.value } });
    setAddedKv(true);
  };
  // TASKS.csv #702 — the shared grade ramp (lib/inversion.js gradeStops), the one a geoML estimate gets too
  // TASKS.csv #3596 — an element's estimate in the holes' classes of that element (assayStyle breaks: the same colours and limits as the intercepts),
  // when the holes have them; the grade ramp otherwise (a log or a layer field as the source, an element never shown on the holes)
  const rampOf = (cells, element = null) => {
    let gMin = Infinity, gMax = -Infinity;
    for (const c of cells) { if (Number.isFinite(c.value)) { if (c.value < gMin) gMin = c.value; if (c.value > gMax) gMax = c.value; } }
    if (!(gMin <= gMax)) return {};
    // #3596 reopened — an element of the set never shown on the holes (Ag, Pb) takes the classes it will get there when it is shown
    const ec = element ? elementClasses(assayStyle, element, { rows: assays, unit: elementUnits[element], elements: assayElements.map((e) => e.symbol) }) : null;
    const classes = ec ? classStops(ec.breaks, gMin) : null;
    return classes ? { min: gMin, max: gMax, ...classes, legendFrom: ec.seeded ? `the classes GeoStrix seeds for ${element} on the holes (not shown on them yet)` : `the classes of ${element} on the holes` } : { min: gMin, max: gMax, colorMode: "continuous", stops: gradeStops(gMin, gMax) };
  };
  const drawn = (cells, element, params) => { const r = rampOf(cells, element); return { ...r, ...openFrom(cells, r, { inSolid: !!params?.restrictedToVolumeName }) }; }; // TASKS.csv #5530
  const addToProject = (own = modelName) => { // own: the name given in the question; "": the suggested one
    if (!result || !result.cells.length || !resultIsHere()) return; // #3953
    const name = resultName(own); // #1737
    const set = result.params?.set; // #3014 — the set's models are added together, each named for its element and the set
    const p0 = result.params?.element || symbol, typed = !!own.trim();
    // TASKS.csv #3596 — one model of a grid shown at a time: the others on the same blocks are hidden (a density or calculated model drew over Zn)
    for (const m of visibleOnLattice(voxelModels, result.cells, { latticeOf: blockModelLattice, sameLattice })) updateVoxelModel?.(m.id, { visible: false });
    const id = onAddModel({ name: set ? memberName(name, p0, p0, set, typed) : name, source: `estimate-${method}`, cells: result.cells, ...drawn(result.cells, sourceKey === "assay" ? p0 : null, result.params), params: withCheck(result.params) }); // params: TASKS.csv #404
    setAddedAs({ run: result.cvRun, id }); // #5987
    // TASKS.csv #3286 (5) — the set's other elements are added hidden: all shown, they share the blocks and each row warned 'the two colour each other's blocks'
    if (set) for (const m of result.members || []) if (m.cells.length) onAddModel({ name: ((nm, mine, prim) => (mine && prim && mine !== prim ? nm.split(prim).join(mine) : nm))(memberName(name, p0, m.element, set, typed, m.method, result.params?.method), m.params?.restrictedToVolumeName, result.params?.restrictedToVolumeName) /* #3164; #3802 — the member's own shell named, not the primary's */, source: `estimate-${m.method || method}` /* #3164 */, cells: m.cells, ...drawn(m.cells, sourceKey === "assay" ? m.element : null, m.params) /* #3596 */, params: m.params, visible: false });
    setAdded(true);
  };
  const mcpLines = useRef([]); // #5779 — the result's cautions and what the run did, as sentences
  const notResourceText = () => tr("This interpolated block model is for visualizing and targeting mineralization. Nothing it produces is a Mineral Resource under NI 43-101 or JORC; do not report it publicly as one (that needs an estimate by a Qualified Person).");
  // TASKS.csv #3932 batch 3 — build_grade_estimate (only while 'Allow AI apps to make changes' is on): this dialog's own element, defaults, Run and Add to project
  useMcpEstimate(() => ({ symbols, symbol, setSymbol, sourceKey, setSourceKey, run, running, result, error, weakFitAsk, overLimit, reachPending, bounds, unsReady: uns.ready, blockBudget, cellLabel, searchRadius, addToProject, resultName, lines: () => mcpLines.current, notResource: notResourceText, voxelIds: () => (voxelModels || []).map((v) => v.id) }));

  // TASKS.csv #5779 — the one window: "Also" open, what the plan shows before a run, the element whose check is shown, the hole-out check in place of the swath
  const [alsoOpen, setAlsoOpen] = useState(false), [planView, setPlanView] = useState("blocks"), [checkOf, setCheckOf] = useState(null), [holeOutOpen, setHoleOutOpen] = useState(false);
  const [ask, namePrompt] = usePrompt();
  // TASKS.csv #5290 — the preview of the grades: one plan level (the slab with the most samples) estimated with the search being set, in the estimation
  // worker, 250 ms after the last change; a newer change aborts it (lib/previewJob.js). Approximate: the run's unsampled-metre fills, restricting solid,
  // set members and checks are left out, and the level's cell is coarsened to 20,000 nodes at most. It writes nothing: Run still computes the model.
  const pvPoints = useRef({ key: null, points: null }); // the composites placed in 3D, kept while the data settings stay
  const pvData = useRef({ of: null, seq: 0 }); // the data arrays by identity: a floor mode or a QC choice makes a new srcAssays of the same length
  if (pvData.current.of?.[0] !== srcAssays || pvData.current.of?.[1] !== collars || pvData.current.of?.[2] !== survey || pvData.current.of?.[3] !== domainRowsSel) pvData.current = { of: [srcAssays, collars, survey, domainRowsSel], seq: pvData.current.seq + 1 };
  const pvPointsKey = JSON.stringify([symbol, unit, useComposites, compositeLength, minCoverage, capValue, logValues, pvData.current.seq, desurveyMethod]);
  const pvKey = bounds && collars.length && symbol ? JSON.stringify([pvPointsKey, method, vgModel, vgNugget, vgSill, vgRange, drift, searchRadius, minSamples, maxSamples, maxPerHole, minHoles, materialHoles, restrictToDomain, noCodeAsDomain, trend ?? null, highGrade, bounds, cell3, heightsFrom && heights.print /* #5543 */, follow && [along.value, along.acrossM] /* #5990 */]) : null;
  const searchPreview = usePreviewJob(pvKey, { pointsKey: pvPointsKey }, async ({ pointsKey }, signal) => {
    let pts = pvPoints.current.key === pointsKey ? pvPoints.current.points : null;
    if (!pts) {
      const cap = Number.isFinite(capValue) && capValue > 0 ? capValue : null;
      const intervals = useComposites ? await compositeDownholeSliced(srcAssays, symbol, unit, elementUnits, { length: compositeLength, minCoverage, capValue: cap, domainRows: domainRowsSel }, { signal, rowsPerSlice: PREVIEW_SLICE })
        : rawSampleIntervals(srcAssays, symbol, unit, elementUnits, { capValue: cap }).intervals;
      pts = (await samplePointsSliced(intervals, collars, survey, desurveyHole, desurveyMethod, { signal, rowsPerSlice: PREVIEW_SLICE })).points;
      if (logValues) pts = logPoints(pts).points;
      pvPoints.current = { key: pointsKey, points: pts };
    }
    const level = previewLevel(pts, bounds, cell3);
    if (!level) return null;
    const onHeights = heights.on && !heights.gone ? heights.preview(pts, level.bounds, level.cell) : null; // #5543
    const trendOpts = trend ? { basis: trendBasis(trend), scales: trendSearchScales(trend) } : null;
    const reachM = searchRadius > 0 ? searchRadius : unlimitedReach([pts], bounds, trendOpts, follow ? along.geometry : null);
    const g = await runEstimation("dense", onHeights ? onHeights.points : pts, { ...onHeights?.opts, ...(follow ? { surface: along.geometry } : {}) /* #5990 */,
      bounds: level.bounds, cellSize: level.cell, method, searchRadius: reachM, minSamples, maxSamples, maxPerHole, minHoles, materialHoles,
      restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain, ...(trendOpts ? { trend: trendOpts } : {}),
      ...(method === "ok" ? { variogram: { model: vgUse, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) } } : {}),
      ...(method === "ok" && drift !== "none" ? { drift } : {}),
      ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGrade.factor * reachM } } : {}),
    }, { signal });
    return { raster: { x0: level.bounds.xmin, y0: level.bounds.ymin, dx: level.cell.dx, dy: level.cell.dy, nx: g.nx, ny: g.ny, values: g.values, mode: "grade", ...(gradeStretch(g.values, { log: logValues ? false : null }) || { lo: 0, hi: 1 }) },
      outline: searchRadius > 0 && !follow ? searchOutline(levelCentre(pts, level.bounds), searchRadius, trend || null) : null };
  }, { enabled: planView === "grades" && !result && !running });
  // TASKS.csv #5779 (Matt's yes, 2026-12-26) — one window, no steps (it had four, #4073): the choices nearly everyone sets on one row, Fine-tune in groups, the key numbers,
  // then the blocks in reach and where the metal is; after a run, the check of one element at a time with its figures and the strongest cautions. Every setting of the
  // steps is here; what each long sentence said is in its control's or its number's tooltip. A result made with other settings is greyed and is not added.
  const line = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }, warnLine = { ...line, color: "var(--color-warn-text)" };
  const warnBox = { ...warnLine, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 10px" };
  const stale = !!result && resultSig != null && resultSig !== settingsSig; // #3082 (4)
  useEffect(() => { setWeakFitAsk(null); }, [settingsSig]); // the weak-fit question is about the settings it was asked for
  const fresh = !!result && !stale && !running;
  const runLabel = running ? (stage ? tr("Running {el}… {v}", { el: stage, v: progress != null ? Math.round(progress * 100) + "%" + timeLeft(progress) : "" }) /* #3014 */ : tr("Running… {v}", { v: progress != null ? Math.round(progress * 100) + "%" + timeLeft(progress) : "" })) : stale || (result && !result.blocksEstimated) ? tr("Run again") : tr("Run estimation");
  const addLabel = !result ? null : result.params?.set ? tr("Add the set ({n} block models)", { n: result.params.set.elements.length }) /* #3014 */ : result.supportCounts ? tr("Add as block model ({pct}% interpolated)", { pct: Math.round((100 * surroundedOf(result.supportCounts)) / Math.max(1, result.blocksEstimated)) }) /* #4213 */ : tr("Add as block model");
  const canRun = !(!bounds || overLimit || reachPending || running || alongPending || (mayFollow && along.gone) /* #5990 */ || !symbol || !uns.ready /* #2417 */ || metresBlock(project) /* #5340 */);
  // the name is asked when the result is added, the suggested one filled in: kept as it is, each model of a set takes its own
  const askName = () => ask(tr("Name of the block model"), resultName(""), (v) => { const own = String(v || "").trim(), typed = own === resultName("") ? "" : own; setModelName(typed); addToProject(typed); });
  const howItWorks = [
    tr("Kriging weights the composites by a variogram; its variance measures the samples' layout, not the grade's uncertainty. A block with no sample in its search is left out."),
  ];
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={line}>{tr("Nearest-neighbour, inverse-distance, moving-least-squares or ordinary-kriging interpolation from composited assays. {collars} holes, {assays} raw intervals loaded.", { collars: collars.length, assays: assays.length })}{" "}{tr("{h} of the holes have {symbol} values{v}.", { h: assayedHoles.size, symbol, v: !includeQAQC && qaqcExcludedCount ? tr("; {q} QC sample(s) left out", { q: qaqcExcludedCount }) : "" })}{/* #2062 */}</div>
      <div style={{ ...line, marginTop: 6 }}>{howItWorks[0]}{" "}{follow ? tr("The search follows the surface \"{name}\", there is", { name: along.name }) : trend
        ? (trend.local ? <>{tr("The search is flat: {r} m across and {v} m up and down (typed in this dialog), there is", { r: trend.ratios.max, v: trend.ratios.min })}</> /* #2418 */
          : trend === planeTrend ? <>{tr("The search follows the plane of the samples at or above {cutoff} {unit} (an ellipsoid; choose \"No direction: a sphere\" for a sphere), there is", { cutoff: planeFit.cutoff.value, unit: shownUnit })}</> /* #3679 */
          : <>{tr("The search follows the structural trend \"{name}\" (an ellipsoid; change it in 3D Modelling → Model settings → Trends), there is", { name: trend.name })}</>)
        : <>{tr("The search is")}{" "}<strong>{tr("isotropic")}</strong>{" "}{tr("(a plain sphere — choose a trend for block estimation in 3D Modelling → Model settings → Trends to make it an ellipsoid), there is")}</>}{" "}{method === "ok" /* #1098 — kriging HAS a variogram */
        ? tr("no declustering and no resource classification. Domains apply only if you select a domain layer and tick \"Search inside the domain\"; capping only if you enter a cap. Each is your assumption, not a property of the data.")
        : tr("no declustering, no variogram (the method chosen uses none; ordinary kriging does), and no resource classification. Domains apply only if you select a domain layer and tick \"Search inside the domain\"; capping only if you enter a cap. Each is your assumption, not a property of the data.") /* #3286 (8) — said for the method chosen */}</div>
      <div data-mcp="estimate-not-resource" style={{ ...line, marginTop: 6 }}><b>{tr("Not a resource estimate.")}</b>{" "}{notResourceText()}</div>
    </details>
  );
  // TASKS.csv #5287 — the short names of Fine-tune's changed count (the controls keep their own); a cap per domain counts when one is set, a detection-floor rule when one is not 'keep'
  const adv = { log: tr("log10"), cap: tr("Cap per domain"), floor: tr("Floor"), qc: tr("QC samples"), blast: tr("Blast holes"), comp: tr("Composites"), cover: tr("Coverage (%)"), uns: tr("Unsampled metres"), from: tr("Samples from"), domain: tr("Domain"), plane: tr("Along"), flat: tr("Vertical reach"), heights: tr("Heights from"), minSamples: tr("Min samples"), minHoles: tr("Min holes"), maxSamples: tr("Max samples/block"), maxPerHole: tr("Max samples/hole"), hgMin: tr("High grades"), below: tr("Ground"), shell: tr("Volume"), vg: tr("Variogram"), drift: tr("Drift"), pad: tr("Padding (m)"), height: tr("Cell height (m)"), grid: tr("Grid"), support: tr("Data support"), budget: tr("Budget") };
  const capByDomainOn = !!(domainRowsSel && useComposites) && Object.values(capByDomain || {}).some((v) => Number(v) > 0), floorOn = Object.values(floorModes).some((f) => f?.mode && f.mode !== "keep");
  const changedOnce = (pairs) => [...new Set(changedOf(pairs))];
  const kriged = method === "ok", vgTyped = kriged && [vgNugget, vgSill, vgRange].some((v) => v !== "" && v != null);
  const changes = changedOnce([[adv.comp, useComposites, true], [adv.comp, compositeLength, 2], [adv.cover, minCoverage, 0.5], [adv.uns, uns.info.holes > 0 && uns.ready && !(uns.mode === "barren" && uns.byDefault), false], [adv.log, logValues, !!source?.logScale], [adv.floor, floorOn, false], [adv.qc, includeQAQC, false], [adv.blast, withBlast, false], [adv.from, samplesFrom, areaChecked ? "checked" : "all"],
    [adv.domain, domainKey, ""], [adv.cap, capByDomainOn, false], [adv.shell, shellId, ""], [adv.below, belowGround, true],
    [adv.minSamples, minSamples, 1], [adv.maxSamples, maxSamples, 16], [adv.minHoles, minHoles, 2], [adv.minHoles, materialHoles, true], [adv.maxPerHole, maxPerHole, 0], [adv.flat, flatByDefault ? "" : flatReach, ""], [adv.heights, heightsFrom, ""], [adv.hgMin, hgMin, ""], [adv.hgMin, hgFactor, 0.5], [adv.plane, planePref, true], [adv.plane, follow, false],
    ...(kriged ? [[adv.vg, vgModel, "spherical"], [adv.vg, vgTyped, false], [adv.drift, drift, "none"]] : []),
    [adv.pad, padding, 25], [adv.height, cellHeight > 0 && autoHeight !== cellHeight && !flatByDefault && !heightsFrom, false], [adv.grid, gridMode, areaChecked ? "checked" : "data"], [adv.budget, blockBudget, MAX_BLOCKS], [adv.support, classifySupport, true]]);

  const suggested = (on, title) => on && <>{" "}<span data-suggested="" style={{ color: "var(--color-success-fg)" }} title={title}>{tr("suggested")}</span></>;
  // where the search radius comes from, how it is shaped, and what the holes allow: the Search box's tooltip
  const ownRadius = !!searchFromSpacing && !searchTouched.current && searchRadius === searchFromSpacing;
  const searchWhy = [
    tr("A block with no sample within this distance is left un-estimated, so grade is not extrapolated far from the data. 0 = no limit."),
    trend && searchRadius > 0 && tr("Along trend \"{name}\": an ellipsoid of {searchRadius} × {v} × {v2} m ({v3})", { name: trend.name, searchRadius, v: Math.round((searchRadius * trend.ratios.int) / trend.ratios.max), v2: Math.round((searchRadius * trend.ratios.min) / trend.ratios.max), v3: describeTrend(trend) }),
    ownRadius && ellTrend && tr(searchFrom.at === "samples" ? "Search radius {r} m along the trend: the long axis of a {a} × {b} × {c} m ellipsoid, the volume of a {s} m sphere (2.5 times the {m} m sample spacing)." : "Search radius {r} m along the trend: the long axis of a {a} × {b} × {c} m ellipsoid, the volume of a {s} m sphere (2.5 times the {m} m typical spacing).", (() => { const ax = ellipsoidAxesM(searchFromSpacing, ellTrend.ratios); return { r: searchFromSpacing, a: Math.round(ax[0]), b: Math.round(ax[1]), c: Math.round(ax[2]), s: sphereFromSpacing, m: Math.round(searchFrom.medianM) }; })()),
    follow && alongReachText(along.alongM, along.acrossM),
    ownRadius && !ellTrend && !follow && (searchFrom.at === "samples" ? tr("Search radius {r} m: 2.5 times the {m} m between holes' samples.", { r: searchFromSpacing, m: Math.round(searchFrom.medianM) }) : tr("Search radius {r} m: 2.5 times the {m} m hole spacing.", { r: searchFromSpacing, m: Math.round(searchFrom.medianM) })),
    !modelTrend && !planeTrend /* #3679 */ && !follow && !(Number(flatReach) > 0) && tr("The search is a sphere: no structural trend is chosen (Model settings)."), // TASKS.csv #3593
  ].filter(Boolean).join("\n");
  const box = (w, child) => <div style={{ width: w, maxWidth: "100%" }}>{child}</div>;
  const alsoOffered = sourceKey === "assay" && setChoices(symbols, symbol).length > 0;
  const choices = (
    <div style={choiceRow}>
      {numericSources.length > 0 && box(170, <Field label={tr("Source")} title={tr("Assays, or a numeric downhole log / a numeric field of a custom layer, estimated like a grade")}>{/* #1741 */}
        <select value={sourceKey} onChange={(e) => { const k = e.target.value, s = numericSources.find((x) => x.key === k); setSourceKey(k); if (s) setSymbolRaw(s.symbol); else setSymbol(preferredElement((assayElementsProp || []).map((x) => x.symbol), "estimate", lead) || assayElementsProp[0]?.symbol || "Au"); /* #3286 (1) — a log's name is not remembered as the element (setSymbol still saw Assays and overwrote Mn with it), and back on Assays the remembered element returns, as on opening */ setLogValues(!!s?.logScale); setCapValue(NaN); setResult(null); }} style={choiceBox}>
          <option value="assay">{tr("Assays")}</option>
          {numericSources.map((s) => <option key={s.key} value={s.key}>{tr("{label} ({n} readings)", { label: sourceLabel(s), n: s.n.toLocaleString() })}</option>)}
        </select></Field>)}
      {box(120, <Field label={tr("Element")}><select value={symbol} onChange={(e) => { switchElement(e.target.value); setCapValue(NaN); setResult(null); }} style={choiceBox}>{/* #1736 — a cap belongs to its element; #4216 — and a variogram */}
        {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s] || "ppm")})</option>)}{/* #2429 — g/t for gold, as the cap field */}
      </select></Field>)}
      {alsoOffered && <Field label={tr("Also")}>{/* TASKS.csv #3014 — other elements estimated in the same run and added with it as a set */}
        <button type="button" className="gs-btn" aria-expanded={alsoOpen} onClick={() => setAlsoOpen((o) => !o)} style={{ minWidth: 70, maxWidth: 160, height: 31, padding: "4px 10px", justifyContent: "center" }}
          title={tr("More elements in the same run, each with its own top cut. A typed variogram is for {symbol} only; their unsampled metres follow your last choice for each.", { symbol }) /* #3271 */}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{others.length ? `${others.join(", ")}…` : `${tr("None")}…`}</span></button></Field>}
      {box(210, <Field label={tr("Method")}>{/* TASKS.csv #87 — the method list comes from estimation.js's own table, so the list and the estimator can never disagree about what a method id means */}
        <select value={method} onChange={(e) => setMethod(e.target.value)} style={choiceBox} title={tr(ESTIMATION_METHODS.find((m) => m.id === method)?.blurb || "")}>
          {ESTIMATION_METHODS.map((m) => <option key={m.id} value={m.id}>{tr(m.label)}</option>)}
        </select></Field>)}
      {box(130, <Field title={[tr("Caps each raw assay at this grade before compositing. Blank = no cap. Commonly the 97.5th–99th percentile of the element."),
        capAuto && capped && elementCV != null && tr("Capped at P99 = {cap} by default: this element's coefficient of variation is {cv}%. Clear the cap to run uncapped; the result says which.", { cap: capValue, cv: elementCV.toFixed(0) })].filter(Boolean).join("\n") /* TASKS.csv #259, #1573 */}
        label={<span>{tr("Cap ({unit})", { unit: shownUnit })}{suggested(capAuto && capped)}</span>}>
        <NumberInput min="0" placeholder={tr("none")} allowEmpty suggested={capAuto} value={capped ? capValue : null} onChange={setCap} style={choiceBox} aria-label={tr("High-grade cap ({v})", { v: shownUnit })} /></Field>)}
      {box(130, <Field title={searchWhy} label={<span>{tr("Search (m)")}{suggested(ownRadius || flatByDefault)}</span>}>
        <NumberInput min="0" suggested value={searchRadius} onChange={(n) => { searchTouched.current = true; setSearchRadius(n); }} style={choiceBox} aria-label={tr("Search radius (m, 0 = no limit)")} /></Field>)}
      {box(130, <Field title={autoCell != null && autoCell === cellSize && !matched ? tr("Cell size {c} m: 10 m is over the {b}-block budget.", { c: autoCell, b: blockBudget.toLocaleString() }) /* #1416 */ : matched ? tr("The grid takes {name}'s blocks and extent.", { name: matched.m.name }) : tr("The side of a block: cubic, unless Fine-tune gives a cell height")}
        label={<span>{tr("Cell (m)")}{suggested(!matched && !cellTyped.current)}</span>}>
        <NumberInput min="0.5" suggested value={matched ? null : cellSize} placeholder={matched ? `${cell3.dx} × ${cell3.dy} × ${cell3.dz}` : undefined} disabled={!!matched} onChange={(n) => { cellTouched.current = true; cellTyped.current = true; setAutoCell(null); setCellSize(n); }} style={choiceBox} aria-label={cellHeight > 0 && !matched ? tr("Cell E × N (m)") : tr("Cell size (m, cubic)")} /></Field>)}
    </div>
  );
  const cell = { padding: "3px 12px 3px 0", textAlign: "start", fontSize: "var(--font-size-sm)" };
  const also = alsoOffered && alsoOpen && (
    <div data-also="" style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", background: "var(--color-bg-subtlest)", ...line }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
        {setChoices(symbols, symbol).map((s) => {
          const on = others.includes(s), over = !on && others.length >= MAX_SET_ELEMENTS - 1;
          return <label key={s} style={{ display: "inline-flex", alignItems: "center", gap: 4, color: over ? "var(--color-text-muted)" : undefined }}>
            <input type="checkbox" checked={on} disabled={over} onChange={(e) => { const want = new Set(setPicked); if (e.target.checked) want.add(s); else want.delete(s); setSetPicked([...want]); setResult(null); }} />{s}
          </label>;
        })}
      </div>
      {others.length >= MAX_SET_ELEMENTS - 1 && <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{tr("Up to {n} elements in one run.", { n: MAX_SET_ELEMENTS })}</div>}
      {others.length > 0 && ( /* TASKS.csv #3271 — each other element's top cut, by the rule a run on it alone would use */
        <table style={{ marginTop: 8, borderCollapse: "collapse" }} aria-label={tr("Top cut of the other elements")}>
          <thead><tr><th style={cell}>{tr("Element")}</th><th style={cell} title={tr("Each element can have its own method on the same blocks, search and domain rule. With the main element's method, it shares that element's neighbour search.")}>{tr("Method")}</th><th style={cell} title={tr("Coefficient of variation of the assays (standard deviation / mean)")}>{tr("CV")}</th><th style={cell}>{tr("Top cut")}</th><th style={cell} /></tr></thead>
          <tbody>{others.map((el) => {
            const pr = memberProposals[el], v = memberCapOf(el), cut = Number(v) > 0, high = pr?.cv > 150;
            return <tr key={el}>
              <td style={cell}>{el}</td>
              <td style={cell}>{/* TASKS.csv #3164 */}<select value={memberMethods[el] || ""} onChange={(e) => { const x = e.target.value; setMemberMethods((mm) => { const n = { ...mm }; if (x) n[el] = x; else delete n[el]; return n; }); setResult(null); }} aria-label={tr("Method for {el}", { el })} style={{ ...choiceBox, width: "auto" }}>
                <option value="">{tr("as {el}", { el: symbol })}</option>
                {ESTIMATION_METHODS.map((mm) => <option key={mm.id} value={mm.id}>{tr(mm.label)}</option>)}
              </select></td>
              <td style={cell}>{pr?.cv != null ? `${Math.round(pr.cv)} %` : "—"}</td>
              <td style={{ ...cell, whiteSpace: "nowrap" }}><NumberInput min="0" allowEmpty value={v === "" || v == null ? null : v} onChange={(n) => { const x = n == null ? "" : String(n); setMemberCaps((m) => ({ ...m, [el]: x })); setResult(null); }} aria-label={tr("Top cut for {el}", { el })} style={{ ...choiceBox, width: 90 }} /> {gradeUnitLabel(el, elementUnits[el] || "ppm")}</td>
              <td style={{ ...cell, color: !cut && high ? "var(--color-warn-text)" : "var(--color-text-muted)" }}>{cut ? (pr?.proposed != null && Number(v) === pr.proposed ? tr("its P99: the CV is over 150 %") : tr("typed")) : high ? tr("not capped, though the CV is over 150 %") : tr("not capped: the CV is 150 % or under")}</td>
            </tr>;
          })}</tbody>
        </table>
      )}
    </div>
  );
  const compNum = (v) => (v === "" || v == null ? null : v);
  const floorNote = (f) => { const u = gradeUnitLabel(f.symbol, elementUnits[f.symbol] || "ppm"); return f.kind === "flagged" ? tr("{el}: {pct}% of its results are below detection (flagged '<'), stored at half the limit, usually {floor} {unit}. Its block grades and metal are mostly that limit.", { el: f.symbol, pct: Math.round(f.share * 100), floor: +Number(f.floor).toPrecision(4), unit: u }) : tr("{el}: {pct}% of its results are exactly {floor} {unit}, half the detection limit. Its block grades and metal are mostly that limit.", { el: f.symbol, pct: Math.round(f.share * 100), floor: +f.floor.toPrecision(4), unit: u }); };
  const fewerHoles = checkedHoleIds && checkedCount < collars.length && checkedCount > 0;
  const planeLong = [
    planeTrend ? tr(planeFit.cutoff.from === "shell" ? "Along the plane of the {n} samples at or above {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes), the cut-off of the grade shell \"{shell}\", as the grade shell searches." : "Along the plane of the {n} samples ≥ {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes), their 90th percentile, as the grade shell searches.", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit, dip: Math.round(planeTrend.dip), dir: Math.round(planeTrend.dipAzimuth), holes: planeFit.holes, shell: planeFit.cutoff.name })
      : planePref && planeFit?.drilling?.drilling ? tr("No plane: the {n} samples at or above {cutoff} {unit} lie on {dip}° towards {dir}°, but that is the shape of the drilling ({k} of {h} holes run within 30° of it).", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit, dip: Math.round(planeFit.rejected.dip), dir: Math.round(planeFit.rejected.dipAzimuth), k: planeFit.drilling.within, h: planeFit.drilling.holes }) /* #3782 */
      : planePref && planeFit ? tr("No plane: it needs 30 samples at or above {cutoff} {unit} from 4 holes, not along a line; here {n} from {holes}. The search is a sphere.", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit: shownUnit, holes: planeFit.holes }) : null,
    planeTrend && planeFit.drilling ? tr("Tested against the drilling: {ang}° from the plane of all {all} samples, grade ignored (random draws of as many reach {draw}°); {k} of the {h} holes run within 30° of it.", { all: planeFit.drilling.all.n.toLocaleString(), ang: Math.round(planeFit.drilling.angleDeg), draw: Math.round(planeFit.drilling.drawDeg), k: planeFit.drilling.within, h: planeFit.drilling.holes }) : null, // #3782
  ].filter(Boolean).join(" ");
  const fineTune = (
    <AdvancedFold data-fine-tune="estimation" style={{ marginBottom: 0 }} changes={changes} summary={changes.length ? tr("Fine-tune…") : tr("Fine-tune… (samples, domain, search, blocks)")}>
      <TuneGroups>
        <TuneGroup title={tr("Samples")}>
          <Field label={tr("Composite (m)")} title={`${tr("Composite raw assays first (recommended)")}. ${tr("Empty: the raw samples are used as they are.")}`}><NumberInput min="0.1" allowEmpty placeholder={tr("none")} value={useComposites ? compositeLength : null} onChange={(n) => { if (n == null) setUseComposites(false); else { setUseComposites(true); setCompositeLength(n); } }} style={choiceBox} aria-label={tr("Composite length (m)")} /></Field>
          {/* TASKS.csv #262 — was hardcoded at 0.5 with no way to tighten it */}
          <Field label={tr("Coverage (%)")} title={tr("A composite needs at least this share assayed. It then weighs its assayed length.")}><NumberInput step="1" min="0" max="100" disabled={!useComposites} value={Math.round(minCoverage * 100)} onChange={(n) => setMinCoverage(n / 100)} style={choiceBox} aria-label={tr("Min coverage (%)")} /></Field>
          <div style={{ ...wide, display: "flex", flexDirection: "column", gap: 6 }}><UnsampledColumn u={uns} />{/* TASKS.csv #2417 / #2542 */}</div>
          {floorsFound.map((f) => { const fm = floorModes[f.symbol] || { mode: "keep", value: "" }, u = gradeUnitLabel(f.symbol, elementUnits[f.symbol] || "ppm"), several = floorsFound.length > 1; return (
            <React.Fragment key={f.symbol}>{/* TASKS.csv #3788 */}
              <div style={fm.mode === "set" ? undefined : wide}><Field label={several ? tr("{el} below detection", { el: f.symbol }) : tr("Below detection")} title={floorNote(f)}>
                <select value={fm.mode} onChange={(e) => setFloorModes((p) => ({ ...p, [f.symbol]: { ...fm, mode: e.target.value } }))} style={choiceBox} aria-label={tr("{el}: values on the detection floor", { el: f.symbol })}>
                  <option value="keep">{tr("Half the limit")}</option><option value="out">{tr("Leave out")}</option><option value="set">{tr("Set a value")}</option>
                </select></Field></div>
              {fm.mode === "set" && <Field label={tr("Value ({unit})", { unit: u })}><NumberInput min={0} allowEmpty value={compNum(fm.value)} placeholder={u} onChange={(n) => setFloorModes((p) => ({ ...p, [f.symbol]: { ...fm, value: n == null ? "" : String(n) } }))} style={choiceBox} aria-label={tr("{el}: the value the floor values are set to", { el: f.symbol })} /></Field>}
            </React.Fragment>); })}
          {limitLines.map(([el, text]) => <div key={el} data-lab-limits="" style={{ ...wide, ...muted }}>{limitLines.length > 1 || !floorsFound.length ? `${el}: ` : ""}{text}</div>)}{/* #5582 */}
          {fewerHoles && <div style={wide}><Field label={tr("Samples from")} title={tr("Which holes' samples inform the estimate and its checks. The grid is set above, apart.")}>{/* #2544 */}
            <select value={samplesFrom} onChange={(e) => setSamplesFrom(e.target.value)} style={choiceBox} aria-label={tr("Samples from")}>
              <option value="all">{tr("Every hole")}</option>
              <option value="checked">{tr("The checked holes ({n} of {total})", { n: checkedCount, total: collars.length })}</option>
            </select></Field></div>}
          {(source || logValues) && <div style={wide}><Tick checked={logValues} onChange={setLogValues} title={tr("Estimates in log10 and converts back: each block is a geometric mean, usual for susceptibility. Values at or below zero become half the smallest positive value.")}>{tr("Interpolate log10 values")}</Tick></div>}
          {sourceData && <div style={{ ...wide, ...muted }}>{tr("{n} readings from {label}, values as logged (the import does not rescale them){v}.", { n: sourceData.assays.length.toLocaleString(), label: source.label, v: sourceData.pointRows ? tr("; {p} depth-only readings are given {s} m of core each", { p: sourceData.pointRows.toLocaleString(), s: sourceData.pointSupport }) : "" })}</div>}
          {blastIds.size > 0 && <div style={wide}><Tick checked={withBlast} onChange={setWithBlast}>{tr("Include the {n} blast holes", { n: blastIds.size.toLocaleString() })}</Tick></div>}{/* #6117 */}
          {qaqcExcludedCount > 0 && <div style={wide}><Tick checked={includeQAQC} onChange={setIncludeQAQC} title={tr("QC samples (standards, blanks, duplicates, found by hole_id naming) are left out by default so they cannot bias the estimate or count a duplicate twice.")}>{tr("Include the {n} QC samples", { n: qaqcExcludedCount.toLocaleString() })}</Tick></div>}{/* TASKS.csv #266 */}
          {useComposites && <div style={{ ...wide, display: "flex" }}><GeochemCompositingNote button symbol={symbol} length={compositeLength} minCoverage={minCoverage} cap={capValue} unitLabel={shownUnit}
            onUse={(g) => { setCompositeLength(g.length); setMinCoverage(g.minCoverage); setCapValue(g.cap ?? NaN); setCapAuto(false); capClearedFor.current = g.cap == null ? symbol : null; setResult(null); }} /></div>}{/* TASKS.csv #2224 */}
        </TuneGroup>
        <TuneGroup title={tr("Domain")}>
          {/* TASKS.csv #260 — on its own, a domain layer only breaks the composites at its edges; the tick under it is what keeps the search inside */}
          <div style={wide}><Field label={tr("Domain layer")} title={useComposites ? tr("Composites break at its boundaries. Tick the box below, or the search still crosses them.") : tr("Needs composites: give a length in Samples.")}>
            <select value={domainKey} disabled={!useComposites} onChange={(e) => { setDomainKey(e.target.value); setCapByDomain({}); }} style={choiceBox} aria-label={tr("Break composites at domain boundary")}>
              <option value="">{tr("None")}</option>
              {domainChoices.map((c) => <option key={c.key} value={c.key}>{c.custom ? tr("{name} (custom layer)", { name: c.label }) : c.label}</option>)}
            </select></Field></div>
          {domainFold?.folded.length > 0 && <div style={{ ...wide, ...muted }}>{tr("Spellings that differ only by case or spaces are one domain here: {list}.", { list: domainFold.folded.map((f) => f.codes.join(" = ")).join("; ") })}</div>}{/* #2427 */}
          {domainChoice && domainChoice.overlap > 0.05 && <div style={{ ...wide, ...amber }}>{tr("{p}% of this layer's intervals overlap in a hole: choose a layer with one value per depth.", { p: Math.round(domainChoice.overlap * 100) })}</div>}{/* #1571 */}
          <div style={wide}><Tick checked={!!domainKey && restrictToDomain} disabled={!useComposites || !domainKey} onChange={setRestrictToDomain} title={`${tr("Each block uses only composites of its own domain (the domain of its nearest composite). Without this, the search crosses contacts and faults and smears grade across them.")} ${tr("(recommended)")}`}>{tr("Search inside the domain")}</Tick></div>
          {useComposites && domainKey && !restrictToDomain && <div style={{ ...wide, ...amber }}>{tr("Tick the box above, or {shape} still searches across contacts and faults.", { shape: (trend || follow) && searchRadius > 0 ? tr("the ellipsoid above") : tr("a plain sphere") }) /* TASKS.csv #3082 (3) — said of the search actually in use */}</div>}
          <div style={wide}><Tick checked={!!domainKey && restrictToDomain && noCodeAsDomain} disabled={!useComposites || !domainKey || !restrictToDomain} onChange={setNoCodeAsDomain} title={`${tr("Estimate the samples with no code as a domain of their own")}. ${tr("Off: blocks whose nearest composite has no code are left un-estimated, and counted. On: they are estimated from the composites with no code, as one more domain.")}`}>{tr("No code is a domain")}</Tick></div>{/* TASKS.csv #2541 */}
          {domainRowsSel && useComposites && <div style={wide}><DomainCaps assays={srcAssays} symbol={symbol} unit={unit} elementUnits={elementUnits} domainRows={domainRowsSel} caps={capByDomain} setCaps={setCapByDomain} /></div>}{/* #1571 */}
          {/* TASKS.csv #517 — a modelled unit volume (or an imported closed solid) as a hard domain boundary; #5613, #5618 — the element's grade shell is in the same list, never chosen by itself */}
          {volumeShells.length > 0 && (() => { const ch = solidChoices(volumeShells), sh = volumeShells.find((v) => v.id === shellId), c = Math.min(cell3.dx, cell3.dy, cell3.dz); return <>
            <div style={wide}><Field label={tr("Inside a volume")} title={tr("Only samples and block centres inside this closed solid are used. Build one from an implicit model (3D Modelling, after a stack run: Add unit volumes).")}>
              <select value={shellId} onChange={(e) => setShellId(e.target.value)} style={choiceBox} aria-label={tr("Restrict to a modelled volume")}>
                <option value="">{tr("None")}</option>
                {/* TASKS.csv #1578 (review #1497, Lawyers) — closed solids with their volumes (two 'Au > 1 ppm shell' told apart), open meshes
                    greyed with their open edges: the 12 VLF isosurfaces and an open shell were offered and refused only after Run */}
                {ch.closed.map((v) => <option key={v.id} value={v.id}>{crossing.has(v.id) ? `${v.name} — ${crossText()}` : volumeWithheld(v) ? v.name : tr("{name} — {v}", { name: v.name, v: fig(v.volumeM3 >= 1e5 ? `${(v.volumeM3 / 1e6).toFixed(2)} Mm³` : `${Math.round(v.volumeM3).toLocaleString()} m³`) })}</option>)}
                {ch.open.length > 0 && <optgroup label={tr("Open meshes (no inside to search)")}>{ch.open.map((v) => <option key={v.id} value={v.id} disabled>{tr("{name} (open: {n} edges)", { name: v.name, n: v.openEdges.toLocaleString() })}</option>)}</optgroup>}
              </select></Field></div>
            {gradeShell && !shellId && <div role="note" style={{ ...wide, ...(gradeShell.notByDefault ? amber : muted) }}><ShellNotLimiting shell={gradeShell} /></div>}
            {/* TASKS.csv #896 — a unit volume is a count of model blocks: its boundary is stepped at that block size */}
            {sh?.blockSizeM && c < sh.blockSizeM - 1e-6 ? <div style={{ ...wide, ...amber }}>{tr("Rebuild the unit volume at {c} m, or estimate in {b} m blocks: the contact of \"{name}\" is placed only to {b} m.", { name: sh.name, b: sh.blockSizeM, c })}</div> : null}
          </>; })()}
          {/* TASKS.csv #803 */}
          {groundAt && <div style={wide}><Tick checked={cutAtGround} disabled={!!underground?.underground} onChange={setBelowGround} title={groundSource === "collars" ? tr("Ticked, a block whose centre is above the ground is left out: the padded grid can reach into the air.") : tr("Ticked, a block whose centre is above the terrain is left out: the padded grid can reach into the air.")}>{tr("Below the ground")}</Tick></div>}
          {groundAt && groundSource === "collars" && !underground?.underground && <div style={{ ...wide, ...muted }}>{tr("Between the collars: no terrain")}<CollarLevelsNote collars={levelCollars} survey={survey} /* #3589: #3551's upward / station check too */ /></div>}{/* #2584; #3082 (5) — the count of the holes this block is built from, not every collar of the project */}
          {underground?.underground && <div role="note" style={{ ...wide, ...amber }}>{tr("Off: the collars look like underground collars ({upward} hole(s) drilled upward, {stacked} pair(s) stacked), not a ground surface, so no block is cut. Load a terrain to cut at the surface.", { upward: underground.upward, stacked: underground.stacked })}</div>}{/* #2217 */}
        </TuneGroup>
        <TuneGroup title={tr("Search")}>
          <Field label={tr("Min samples")} title={tr("Counts samples, not holes: one hole can supply most of them. To require more than one hole per block, use Min distinct holes.")}><NumberInput min="1" value={minSamples} onChange={(n) => setMinSamples(n)} style={choiceBox} aria-label={tr("Min samples/block")} /></Field>
          <Field label={tr("Max samples")} title={tr("Caps how many nearest samples contribute to any one block's IDW average (ignored for nearest-neighbour).")}><NumberInput min="1" value={maxSamples} onChange={(n) => setMaxSamples(n)} style={choiceBox} aria-label={tr("Max samples/block")} /></Field>
          {/* TASKS.csv #258 */}
          <Field label={tr("Min holes")} title={tr("A block needs samples from this many holes within its search radius: two or three is usual. Holes of one pad count once where their samples lie close together.")}><NumberInput min="1" step="1" value={minHoles} onChange={(n) => setMinHoles(Math.round(n))} style={choiceBox} aria-label={tr("Min distinct holes per block")} /></Field>
          <Field label={tr("Max per hole")} title={tr("At most this many of a block's samples from one hole, so a hole through the block cannot supply them all (0 = only the Min distinct holes limit).")}><NumberInput min="0" allowEmpty placeholder={tr("any")} value={maxPerHole > 0 ? maxPerHole : null} onChange={(n) => setMaxPerHole(n == null ? 0 : Math.floor(n))} style={choiceBox} aria-label={tr("Max samples per hole")} /></Field>
          {/* TASKS.csv #2418 — a search flattened into the bedding, typed here (a structural trend chosen for block estimation takes its place) */}
          {follow ? <Field label={tr("Across it (m)")} title={tr("The reach across the surface. Blank: one sixth of the search")}><NumberInput min="0" allowEmpty suggested={!(along.typedAcrossM > 0)} value={along.typedAcrossM ?? (searchRadius > 0 ? Math.round(along.acrossM) : null)} onChange={along.setAcrossM} style={choiceBox} aria-label={tr("Across it (m)")} /></Field> /* #5990 */
          : <Field label={tr("Up and down (m)")} title={modelTrend ? tr("The structural trend \"{name}\" shapes the search; clear it in 3D Modelling → Model settings to type a flat search here.", { name: modelTrend.name }) : tr("Flatten the search: the reach up and down from a block, with the search radius across. Blank = a sphere of the search radius.")}>
            <NumberInput min="0" allowEmpty value={modelTrend ? null : compNum(flatReach)} disabled={!!modelTrend} placeholder={modelTrend ? tr("trend") : tr("sphere")} onChange={(n) => { setFlatReach(n == null || !(n > 0) ? "" : n); }} style={choiceBox} aria-label={tr("Vertical reach (m)")} /></Field>}
          <Field label={tr("Heights from")} title={follow ? tr("Not used along a surface") : tr("Keep Sea level for level or thick bodies.")}>{/* TASKS.csv #5543 */}
            <select data-heights-from="" disabled={follow} value={heightsFrom} onChange={(e) => chooseHeights(e.target.value)} style={choiceBox}>{heights.options.map(([v, t, off]) => <option key={v} value={v} disabled={!!off}>{t}</option>)}</select></Field>
          {!modelTrend && flatReach > 0 && !flatTrend && <div style={{ ...wide, ...amber }}>{searchRadius > 0 ? tr("Less than the search radius, or it is a sphere.") : tr("A flat search needs a search radius.")}</div>}
          <HeightsNotes h={heights} from={heightsFrom} style={wide} />
          {/* TASKS.csv #3816 — a shorter reach for the high grades */}
          <Field label={tr("High grades ({unit})", { unit: shownUnit })} title={tr("A composite at or above this grade informs only blocks within the shorter reach below, so a spike is not spread over the whole search.")}><NumberInput min="0" allowEmpty placeholder={tr("none")} value={compNum(hgMin)} onChange={(n) => setHgMin(n == null ? "" : String(n))} style={choiceBox} aria-label={tr("Grade from which a composite has a shorter search")} /></Field>
          <Field label={tr("Their reach (×)")} title={tr("The reach of a high-grade composite as a share of the search radius (0.5 = half of it).")}><NumberInput min="0.05" max="0.95" step="0.05" allowEmpty value={compNum(hgFactor)} onChange={(n) => setHgFactor(n == null ? "" : String(n))} style={choiceBox} aria-label={tr("Reach of a high-grade composite as a share of the search radius")} /></Field>
          {minHoles > 1 && <div style={wide}><Tick checked={materialHoles} onChange={setMaterialHoles} title={tr("A hole with under 5 % of the inverse-distance weight does not count as a second hole, so the block waits for real support.")}>{tr("A hole counts from 5 % of the weight")}</Tick></div>}{/* TASKS.csv #1573 (review #1497, Lawyers) */}
          {/* TASKS.csv #3679 — the search along the samples' plane, said where the search is set */}
          {mayFollow && <div style={wide}><AlongField along={alongList} plain={[["plane", tr("Samples' plane")], ["sphere", tr("No direction: a sphere")]]} disabled={running}
            ore={<Field label={<span>{tr("Ore from ({unit})", { unit: shownUnit })}{suggested(oreOwn == null && capView?.oreFrom != null)}</span>}><NumberInput min="0" allowEmpty suggested={oreOwn == null} value={oreGrade} onChange={(n) => setOreTyped(n > 0 ? { symbol, value: n } : null)} style={choiceBox} aria-label={tr("Ore from ({unit})", { unit: shownUnit })} /></Field>}
            note={follow || along.pending ? null : <>{planeTrend ? <div style={muted} title={planeLong}>{tr("{dip}° towards {dir}°: a search direction, not evidence of a structure", { dip: Math.round(planeTrend.dip), dir: Math.round(planeTrend.dipAzimuth) })}</div> /* TASKS.csv #5350 */
              : planePref && planeFit && !along.gone ? <div style={amber} title={planeLong}>{planeFit.drilling?.drilling ? tr("Only the plane of the drilling: a sphere") : tr("No plane found: a sphere")}</div> : null}</>} />{follow && !along.pending && <AlongReachText along={along} />}</div>}{/* #3679, #5990 */}
        </TuneGroup>
        <TuneGroup title={tr("Blocks")}>
          {/* TASKS.csv #2418 — a flat, thin body needs a thin cell: the height on its own (blank = cubic) */}
          <Field label={tr("Cell height (m)")} title={tr("The block height on its own, for a flat, thin body: a seam, a palaeochannel, a laterite. Blank = the same as the cell size (cubic).")}><NumberInput min="0.25" allowEmpty suggested value={matched ? null : compNum(cellHeight)} placeholder={matched ? String(cell3.dz) : tr("cubic")} disabled={!!matched} onChange={(n) => { heightTyped.current = true; setAutoHeight(null); setCellHeight(n == null ? "" : n); }} style={choiceBox} aria-label={tr("Cell height (m)")} /></Field>
          <Field label={tr("Padding (m)")} title={tr("Extends the block grid beyond the collar bounding box in every direction, so blocks near the edge of the drilling aren't starved of nearby samples.")}><NumberInput min="0" value={padding} onChange={(n) => setPadding(n)} style={choiceBox} aria-label={tr("Padding around collars (m)")} /></Field>
          {autoHeight != null && autoHeight === cellHeight && levelBody && !matched && <div data-level-height="" style={{ ...wide, ...muted }}>{tr("Cell height {h} m: level body, about {t} m thick.", { h: cellHeight, t: levelBody.thickM })}</div>}{/* #5571 */}
          <div style={wide}><Field label={tr("Grid")} title={tr("Fit: the box of the assayed holes plus padding. Match: another model's cell size and origin. Origin: a typed E / N / RL corner.")}>
            <select value={gridMode} onChange={(e) => setGridMode(e.target.value)} style={choiceBox}>
              <option value="data">{tr("Fit to the drilling")}</option>
              {fewerHoles && <option value="checked">{tr("Fit to the checked holes ({n} of {total})", { n: checkedCount, total: collars.length })}</option>}{/* #1570 */}
              {(areaStrings || []).map((s) => <option key={s.id} value={`string:${s.id}`}>{tr("Inside the string \"{name}\"", { name: s.name })}</option>)}
              {latticeModels.map(({ m, L }) => <option key={m.id} value={`model:${m.id}`}>{tr("Match {name} ({dx} × {dy} × {dz} m)", { name: m.name, dx: +L.dx.toFixed(2), dy: +L.dy.toFixed(2), dz: +L.dz.toFixed(2) }) /* #4125 */}</option>)}
              <option value="origin">{tr("Origin (E, N, RL)…")}</option>
            </select></Field></div>
          {gridMode === "origin" && [[originE, setOriginE, "E"], [originN, setOriginN, "N"], [originZ, setOriginZ, "RL"]].map(([v, set, lbl]) => (
            <Field key={lbl} label={tr("Origin {axis}", { axis: lbl })}><NumberInput allowEmpty value={compNum(v)} onChange={(n) => set(n == null ? "" : String(n))} style={choiceBox} /></Field>
          ))}
          {matchedExtent && <div style={{ ...wide, ...muted }}>{tr("The grid takes {name}'s blocks and extent.", { name: matched.m.name })}</div>}{/* #2729 */}
          {lattice && bounds && <div style={{ ...wide, ...muted }}>{tr("Block corners at {e}, {n}, {z} (E, N, RL), {dx} × {dy} × {dz} m.", { e: +lattice.ox.toFixed(3), n: +lattice.oy.toFixed(3), z: +lattice.oz.toFixed(3), dx: cell3.dx, dy: cell3.dy, dz: cell3.dz })}</div>}
          {gridMode === "origin" && !originOk && <div style={{ ...wide, ...muted }}>{tr("Type all three origin coordinates; until then the grid fits the drilling.")}</div>}
          {areaString && <div style={{ ...wide, ...muted }}>{tr("Blocks centred outside the string are dropped. Every sample still informs the estimate.")}</div>}{/* #1570 */}
          {gridMode === "checked" && !checkedBounds && <div style={{ ...wide, ...muted }}>{tr("None of the checked holes carries assays: the grid fits the drilling.")}</div>}
          {/* TASKS.csv #626 — the block budget (runs in a worker with progress and Cancel since #520) */}
          <div style={wide}><Field label={tr("Block budget")} title={tr("The most blocks the grid may have, up to 2 million (about 0.9 GB of memory). More takes longer and makes a larger project file.")}>
            <select value={blockBudget} onChange={(e) => setBlockBudget(Number(e.target.value))} style={choiceBox} aria-label={tr("Block model block budget")}>
              {BLOCK_MODEL_BUDGETS.map((b) => <option key={b} value={b}>{`${b.toLocaleString()} (${tr(blockModelBudgetNote(b)).split(" ").slice(0, 3).join(" ")})` /* the memory, short: "≈ 0.1 GB"; its tooltip says of what */}</option>)}
            </select></Field></div>
          {/* TASKS.csv #91/#92 — data support classification. */}
          <div style={wide}><Tick checked={classifySupport} onChange={setClassifySupport} title={`${tr("Marks each block interpolated (samples from at least two holes round it), extrapolated (all its data on one side) or unsupported (no estimate).")} ${tr("The Data Support Index (0–1) it adds is geometric, not a confidence interval, a probability or a kriging variance: it ignores how grade varies with distance.")}`}>{tr("Data support per block")}</Tick></div>
        </TuneGroup>
        {kriged && ( /* a fifth group, for kriging only: blank = fitted to the composites when it runs */
          <TuneGroup title={tr("Variogram")}>
            <Field label={tr("Model")}><select value={vgUse} disabled={follow /* #5990 */} onChange={(e) => setVgModel(e.target.value)} style={choiceBox} aria-label={tr("Variogram model")} title={vgModel === "gaussian" ? tr("Gaussian: nugget at least 1% of the sill.") : undefined /* TASKS.csv #4111 */}>
              <option value="spherical">{tr("Spherical")}</option><option value="exponential">{tr("Exponential")}</option><option value="gaussian">{tr("Gaussian")}</option>
            </select></Field>
            <Field label={tr("Drift")}><select value={drift} onChange={(e) => setDrift(e.target.value)} style={choiceBox}>{DRIFTS.map((d) => <option key={d} value={d}>{driftLabel(d)}</option>)}</select></Field>
            {[[tr("Nugget"), vgNugget, setVgNugget], [tr("Sill (total)"), vgSill, setVgSill], [tr("Range (m)"), vgRange, setVgRange]].map(([l, v, set]) => (
              <Field key={l} label={l} title={`${tr("Leave nugget, sill and range blank to fit them at run time; the Variogram tool shows the points.")} ${tr("Blank = fitted when you run. Values in {unit}, squared for nugget and sill.", { unit: shownUnit })}`}>
                <NumberInput min="0" allowEmpty value={compNum(v)} placeholder={tr("fit")} onChange={(n) => set(n == null ? "" : String(n))} style={choiceBox} aria-label={tr("Variogram {l}", { l })} /></Field>
            ))}
            {vgFromSaved && <div style={{ ...wide, ...muted }}>{tr("From the Variogram tool: {how}.", { how: vgFrom })}{capped ? " " + tr("The model was fitted to uncapped values and this run caps at {cap}: kriging uses its ranges and nugget-to-sill ratio, but its kriging variance is on the uncapped scale.", { cap: capValue }) : ""}</div>}{/* #3273; #3789 — the cap or transform it was computed under */}
            <div style={{ ...wide, ...muted }}>{follow ? (along.typedAcrossM > 0 && searchRadius > 0 ? tr("Along a surface the model is exponential. The range is along it; across it, {n} times less.", { n: +(along.alongM / along.acrossM).toFixed(1) }) : tr("Along a surface the model is exponential. The range is along it; across it, one sixth.")) : trend /* #3273 — kriging takes the trend's anisotropy, said where the range is typed */
              ? (() => { const sc = trendSearchScales(trend); return tr("With the trend \"{name}\", kriging reads distances in its frame: the range is along its major axis, {b} and {c} of it across.", { name: trend.name || tr("flat search"), b: `${Math.round(100 / sc.semiMajor)} %`, c: `${Math.round(100 / sc.minor)} %` }); })()
              : tr("One range in every direction; with a structural trend (Model settings), the range along its major axis.")}</div>
          </TuneGroup>
        )}
      </TuneGroups>
    </AdvancedFold>
  );

  const gridLine = gridPreview && tr("Grid: {nx} × {ny} × {nz} = {totalBlocksPreview} blocks{v}", { nx: gridPreview.nx, ny: gridPreview.ny, nz: gridPreview.nz, totalBlocksPreview: totalBlocksPreview.toLocaleString(),
    v: (reachPending ? (reachSolid || reachRz || reachArgs?.metric /* #2696: an ellipsoid has no one radius */ ? tr(", counting the blocks within reach of the drilling…") : tr(", counting the blocks within {r} m of the drilling…", { r: reachRadius }))
      : reach && blocksInReach < totalBlocksPreview ? (reachSolid /* #2422: the trace parts inside the solid, the search shaped by the trend */
        ? tr(", {n} in reach of the drilling inside \"{name}\" (the budget counts these); about {k} inside it are kept", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?", name: reachSolid.name, k: reachSolid.volumeM3 > 0 ? Math.round(reachSolid.volumeM3 / (cell3.dx * cell3.dy * cell3.dz)).toLocaleString() : "?" }) /* #4232 (10) */
        : reachRz || reachArgs?.metric ? tr(", {n} within reach of the drilling (only those count)", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?" })
        : tr(", {n} within {r} m of the drilling (only those count)", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?", r: reachRadius })) : "") + (overLimit ? tr(" — over the {blockBudget}-block budget.", { blockBudget: blockBudget.toLocaleString() }) : "") });
  const overBudget = overLimit && ( // in place of the numbers, with the ways out
    <div role="alert" data-over-budget="" style={{ ...warnBox, display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}>
      <span style={{ flex: "1 1 320px" }}>{gridLine}</span>
      {Number.isFinite(fitCell) && fitCell > 0 && <button type="button" onClick={() => { cellTouched.current = true; cellTyped.current = true; setCellSize(fitCell); }} className="gs-btn gs-btn--sm">{tr("Use {fitCell} m blocks", { fitCell })}</button>}
      {matched && <span>{tr("Match a coarser model, shorten the search radius, or use 'Fit to the drilling'.")}</span>}{/* #2416 */}
      {Number.isFinite(fitCellMax) && fitCellMax > 0 && <button type="button" onClick={() => { setBlockBudget(MAX_BLOCK_MODEL_BUDGET); setCellSize(fitCellMax); }} className="gs-btn gs-btn--sm">{tr("Largest budget + {fitCellMax} m blocks", { fitCellMax })}</button>}
    </div>
  );
  const sitesLong = spacing && [
    tr(spacing.sites === 2 ? "Holes: the two drill sites are {near} m apart. A block counts only if both holes lie within its search radius (Min distinct holes)." : "Holes: {sites} drill sites, the nearest {near} m apart, typically {median} m from the next (up to {far} m).", { sites: spacing.sites, near: Math.round(spacing.nearestM), median: Math.round(spacing.medianM), far: Math.round(spacing.farthestM) }), // #1738
    // TASKS.csv #4293 — a few drill sites: how far the search reaches past the holes (no ceiling: a wide-spaced deposit legitimately searches further)
    spacing.sites < SPARSE_SITES && searchRadius > 0 && tr("{sites} drill sites: the search reaches {r} m past the holes.", { sites: spacing.sites, r: Math.round(searchRadius) }),
  ].filter(Boolean).join("\n");
  const inVolume = shellId ? (volumeShells || []).find((v) => v.id === shellId) : null;
  const numbers = gridPreview && !overLimit && (
    <div role="status" style={stats}>
      <Stat name={tr("Blocks in reach")} value={reachPending ? "…" : Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?"} title={gridLine} />
      <Stat name={tr("Grid")} value={`${gridPreview.nx} × ${gridPreview.ny} × ${gridPreview.nz}`} title={gridLine} />
      {floorsFound.map((f) => <Stat key={f.symbol} warn name={floorsFound.length > 1 ? tr("{el} below detection", { el: f.symbol }) : tr("Below detection")} value={`${Math.round(f.share * 100)} %`} title={[floorNote(f), limitLines.find(([el]) => el === f.symbol)?.[1]].filter(Boolean).join("\n")} />)}
      {limitLines.filter(([el]) => !floorsFound.some((f) => f.symbol === el)).map(([el, text]) => <Stat key={`limit-${el}`} name={limitLines.length > 1 ? tr("{el} at the lab's limit", { el }) : tr("At the lab's limit")} value={(limits.get(el).below + limits.get(el).above).toLocaleString()} title={text} />)}{/* TASKS.csv #5582 — in view with Fine-tune closed */}
      {capView?.audit && <Stat warn={!!capView.warn} words name={tr("Cap removes")} value={tr("{pct} % of the metal", { pct: capView.audit.pctMetalRemoved.toFixed(1) })} title={`${capView.auditText}.${capView.warn ? ` ${capView.warn}` : ""}`} />}{/* #1676 */}
      {spacing && <Stat name={tr("Drill sites")} value={`${spacing.sites}, ${Math.round(spacing.medianM)} m`} title={sitesLong} />}
      {inVolume ? <Stat words name={tr("Inside")} value={inVolume.name} title={tr("Limited to \"{name}\".", { name: inVolume.name })} /> : gradeShell && <Stat words name={tr("Grade shell")} value={tr("does not limit it")} title={tr("Not limited to the grade shell \"{name}\".", { name: gradeShell.name })} />}{/* TASKS.csv #5618, #5613 — whether the estimate is limited, seen with Fine-tune closed */}
      {kriged && <Stat words name={tr("Variogram")} value={vgFromSaved ? tr("from the Variogram tool") : vgTyped ? tr("typed") : tr("fitted when you run")} title={vgFromSaved ? tr("From the Variogram tool: {how}.", { how: vgFrom }) : undefined} />}
      {pxrfLeft > 0 && <Stat name={tr("pXRF left out")} value={pxrfLeft.toLocaleString()} title={tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft })} />}{/* #1673 */}
      {qaqcExcludedCount > 0 && !includeQAQC && <Stat name={tr("QC left out")} value={qaqcExcludedCount.toLocaleString()} />}
      {bounds && collarsWithoutDepth > 0 && <Stat warn name={tr("Holes with no length")} value={collarsWithoutDepth.toLocaleString()} title={tr("{collarsWithoutDepth} of {collars} collar(s) have no length or survey, and add nothing to the grid's depth.", { collarsWithoutDepth, collars: collars.length })} />}
    </div>
  );
  // what can be taken in one click, and what holds the run back or would make it wrong
  const offer = (text, label, onClick, key, color = warnLine, attrs) => <div key={key} role="note" {...attrs} style={color}>{text}{" "}<button type="button" onClick={onClick} className="gs-btn gs-btn--sm">{label}</button></div>;
  const uncapped = elementCV != null && elementCV > 150 && !capped; // TASKS.csv #259 — CV > 150 %: the classic setup for an uncapped bonanza assay driving the average over its whole search
  const before = <>
    {metresBlock(project) && <MetresNote />}
    {!collars.length && <div style={line}>{tr("No collars loaded — import drillhole collars first.")}</div>}
    {/* TASKS.csv #265 — why the button is greyed: the refusal in run() is unreachable, the same !bounds disables it */}
    {collars.length > 0 && !bounds && <div style={warnBox}>{tr("The grid has no depth: import hole lengths or surveys first.", { collars: collars.length })}</div>}
    {/* TASKS.csv #292 — said BEFORE the work: with no radius every block is estimated from the whole dataset */}
    {searchRadius === 0 && totalBlocksPreview > 25000 && <div style={warnBox}>{tr("Set a search radius (default 50 m): without one, all {totalBlocksPreview} blocks use every sample, slowly.", { totalBlocksPreview: totalBlocksPreview.toLocaleString() })}</div>}
    {useComposites && <CompositeLengthNote assays={srcAssays} symbol={symbol} length={compositeLength} onUse={setCompositeLength} />}{/* #2549 */}
    {flatByDefault && !heightsFrom && !follow && Number(flatReach) > 0 && Number(cellHeight) > 0 && offer(tr("Flat-lying: {r} × {h} m search, {c} × {c} × {ch} m cells.", { r: searchRadius, h: flatReach, c: cellSize, ch: cellHeight }), tr("Use cubic"), startCubic, "cubic", line, { "data-flat-default": "" })}{/* #5523 */}
    {flatProposal && !proposalApplied && !heightsFrom && !follow && offer(tr("Flat-lying holes: {v}% of {n} within 5° of vertical, {d} m of depth across {w} m. Suggested search: {r} m across, {h} m up and down, {c} × {c} × {ch} m cells.", { v: Math.round(flatProposal.vertical * 100), n: flatProposal.holes, d: Math.round(flatProposal.depthM), w: Math.round(flatProposal.widthM).toLocaleString(), /* #3011 */ r: flatProposal.radius, h: flatProposal.reachV, c: flatProposal.cell, ch: flatProposal.cellHeight }), tr("Use it"), () => { cellTouched.current = true; cellTyped.current = true; startFlat(); }, "flat")}{/* TASKS.csv #2418 — offered, from these holes; applied by itself only when clear (#5523) */}
    {searchFromSpacing && searchTouched.current && Number(searchRadius) !== searchFromSpacing && !flatTrend && offer(tr("Search radius {r} m as typed; from these holes' spacing it would be {p} m.", { r: searchRadius, p: searchFromSpacing }), tr("Use {p} m", { p: searchFromSpacing }), () => { searchTouched.current = false; setSearchRadius(searchFromSpacing); }, "spacing", line)}{/* #3684 — a typed radius is kept, and said */}
    {uncapped && <div role="note" style={warnBox}>{p99Heavy ? tr("Choose a cap near the break in the table below; report capped and uncapped models side by side. At a CV of {elementCV}%, the 97.5th–99th percentile caps remove {pct}% of the metal.", { pct: Math.round(p99Removes), elementCV: elementCV.toFixed(0) }) : tr("Set a cap (often the 97.5th–99th percentile) first: at a CV of {elementCV}% an uncapped estimate overstates grade.", { elementCV: elementCV.toFixed(0) })}</div>}
  </>;
  const question = weakFitAsk && !running && ( /* TASKS.csv #3273 */
    <div role="alertdialog" aria-label={tr("Weak variogram fit")} style={warnBox}>
      {weakFitAsk.element ? `${weakFitAsk.element}: ` : ""}{tr("The variogram fitted to these composites is weak (r² {r}): nugget {n}, sill {s}, range {range} m. Kriging with it would rest the weights on a guess.", { r: weakFitAsk.rSquared.toFixed(2), n: `${fmtSemi(weakFitAsk.nugget)}${logValues ? "" : ` ${gradeUnitLabel(weakFitAsk.element || symbol, weakFitAsk.unit || unit)}²`}`, s: `${fmtSemi(weakFitAsk.sill)}${logValues ? "" : ` ${gradeUnitLabel(weakFitAsk.element || symbol, weakFitAsk.unit || unit)}²`}`, range: Math.round(weakFitAsk.range) })}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
        {weakFitAsk.element ? (<>{/* #4857 — a set member: inverse distance, leave it out, or krige it */}
          <button type="button" className="gs-btn" onClick={() => { setWeakFitAsk(null); setMemberMethods((mm) => { const n = { ...mm }; n[weakFitAsk.element] = "idw2"; return n; }); setRerun((k) => k + 1); }}>{tr("Estimate {el} by inverse distance", { el: weakFitAsk.element })}</button>
          <button type="button" className="gs-btn" onClick={() => { setWeakFitAsk(null); setSetPicked(setPicked.filter((s) => s !== weakFitAsk.element)); setRerun((k) => k + 1); }}>{tr("Leave {el} out", { el: weakFitAsk.element })}</button>
          <button type="button" className="gs-btn" onClick={() => { setWeakFitAsk(null); weakOkMembers.current.add(weakFitAsk.element); setRerun((k) => k + 1); }}>{tr("Krige {el} anyway", { el: weakFitAsk.element })}</button>
        </>) : (<>
          <button type="button" className="gs-btn gs-btn--primary" /* gs-primary-alt: this question replaces the form while it is open */ onClick={() => { setWeakFitAsk(null); setMethod("idw2"); setRerun((k) => k + 1); }}>{tr("Estimate by inverse distance (power 2)")}</button>
          <button type="button" className="gs-btn" onClick={() => { setWeakFitAsk(null); weakFitAccepted.current = true; setRerun((k) => k + 1); }}>{tr("Krige with it anyway")}</button>
        </>)}
      </div>
      <div style={{ marginTop: 4, color: "var(--color-text-secondary)" }}>{tr("Or read the variogram in the Variogram tool and send its model here with 'Use in Estimation'.")}</div>
    </div>
  );
  // before a run: the blocks the run will fill, in plan, from the count's own answer (greyed while the count is redone), or one level of the grades it would give (#5290); beside it, where the metal is
  const gradesShown = planView === "grades" && !alongPending, plan = alongPicture && !gradesShown ? { raster: alongPicture.raster, along: alongPicture } : gradesShown ? searchPreview.result && { raster: searchPreview.result.raster, outline: searchPreview.result.outline, stale: searchPreview.stale } : reachState?.footprint && { raster: { ...reachState.footprint, mode: "mask" }, stale: reachPending };
  const preview = !result && bounds && !overLimit && (
    <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start" }}>
      {(plan || gradesShown) && <div style={{ flex: "none", maxWidth: "100%", ...line }}>
        <div style={{ marginBottom: 4 }}>{plan?.along ? tr("Plan at {z} m", { z: alongPicture.levelM }) : gradesShown ? tr("Grades, one level, approximate") : tr("Blocks in reach of the holes")}</div>
        {plan ? <PreviewPlan bounds={bounds} raster={plan.raster} traces={plan.along ? null : traceBounds?.traces} outline={plan.outline} along={plan.along} stale={plan.stale} width={300} maxHeight={330} data-preview={gradesShown ? "search" : "blocks"} /> : <div role="status" style={{ width: 130, height: 330 }}>{tr("Working…")}</div>}
        {!alongPending && <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <button type="button" data-btn-own="" onClick={() => setPlanView(gradesShown ? "blocks" : "grades")} style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "var(--color-link)", cursor: "pointer" }}>{!gradesShown ? tr("Show the grades") : follow ? tr("Show the surface") : tr("Show the blocks")}</button>
          {gradesShown && searchPreview.stale && searchPreview.running && <button type="button" className="gs-btn gs-btn--sm" onClick={searchPreview.cancel}>{tr("Cancel")}</button>}
        </div>}
      </div>}
      {capView?.arr?.values.length > 1 && <div style={{ flex: "1 1 480px", minWidth: 0 }}>
        <MetalAtRiskTable plain={{ el: symbol, extra: <>{capView.percentiles}{capView.buttons}</> }} values={capView.arr.values} weights={capView.arr.lengths} overlaps={capView.overlaps} unitLabel={shownUnit} onSetCap={(v) => setCap(Number(v.toPrecision(4)))} />
        {capAuto && p99Heavy && Math.abs(capValue - Number(lengthWeightedPercentile(srcAssays, symbol, unit, elementUnits, 99)?.toPrecision(4))) < 1e-9 && <div role="note" style={{ ...warnLine, marginTop: 6 }}>{tr("Choose a cap near the break in this table; report capped and uncapped models side by side.")}</div>}{/* TASKS.csv #3783 */}
      </div>}
    </div>
  );

  // ---- a result: the check of one element of the run at a time
  const p0 = result?.params?.element || symbol, members = (result?.members || []).filter((m) => m.blocks > 0), one = members.find((m) => m.element === checkOf) || null; // one: the other element looked at; null: the main one
  const seen = !result?.blocksEstimated ? null : one
    ? { el: one.element, unit: gradeUnitLabel(one.element, one.unit), cells: one.cells, nn: one.checkNn, points: one.checkPoints, method: one.method || result.params.method, blocks: one.blocks, support: one.supportCounts, dominated: one.params?.effectivelyOneHoleBlocks || 0 }
    : { el: p0, unit: shownUnit, cells: result.cells, nn: result.nnCells, points: result.checkPoints, method: result.params.method, blocks: result.blocksEstimated, support: result.supportCounts, dominated: result.dominatedCells || 0 };
  const mainCheck = useMemo(() => (result?.blocksEstimated > 0 && result.nnCells && result.checkPoints ? estimateCheck(result.cells, result.nnCells, result.checkPoints) : null), [result]), seenCheck = one ? one.check : mainCheck;
  const seenOne = useMemo(() => (one ? one.cells.reduce((n, c) => n + (c.nHoles === 1 ? 1 : 0), 0) : result?.singleHoleCells || 0), [one, result]); // one hole only
  const spacingRun = result?.volumes?.spacingM, seenFar = useMemo(() => (one && spacingRun > 0 ? farShare(one.cells, one.checkPoints, spacingRun) : result?.volumes?.farShare ?? null), [one, result]);
  const composited = result?.params?.composited !== false, fig3 = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) < 5e-4 ? "0" : Number(v.toPrecision(3)).toLocaleString()), pctOf = (k, n) => Math.round((100 * k) / Math.max(1, n));
  const vLines = result ? volumeLines(result.volumes, p0, shownUnit) : [], farLine = result?.volumes?.farShare != null ? vLines[vLines.length - 1] : null;
  // TASKS.csv #4213 — the share said is of the blocks with drill holes round them: a block 'between holes' with all of them to one side (oneSided, #5522) is said with the extrapolated
  const supportLine = (sc0, n, oneHole, dom) => {
    const k = surroundedOf(sc0), e = (sc0.extrapolated || 0) + (sc0.interpolated - k), tail = oneHole || dom ? " " + tr("{one} rest on one hole and {dom} effectively on one hole.", { one: oneHole.toLocaleString(), dom: dom.toLocaleString() }) : "";
    return (k > 0 ? tr("{k} of {n} blocks ({pct}%) lie between holes (interpolated); {e} are extrapolated beyond the data.", { k: k.toLocaleString(), n: n.toLocaleString(), pct: pctOf(k, n), e: e.toLocaleString() })
      : tr("None of these {n} blocks lies between holes: every one is extrapolated from the nearest holes.", { n: n.toLocaleString() })) + tail;
  };
  const tiles = seen && (() => {
    const notes = seenCheck?.estimate?.n ? checkNotes(seenCheck, composited) : { mean: {}, composites: {} }, k = seen.support ? surroundedOf(seen.support) : 0, weak = seenOne + seen.dominated;
    return [
      [tr("Blocks estimated"), num(seen.blocks.toLocaleString()), one ? null : tr("{n} left out", { n: result.blocksSkipped.toLocaleString() }), null, one ? undefined : tr("{blocksEstimated} block(s) estimated, {blocksSkipped} without enough samples or holes nearby.", { blocksEstimated: result.blocksEstimated.toLocaleString(), blocksSkipped: result.blocksSkipped.toLocaleString() })],
      seen.support && [tr("Between holes"), num(`${pctOf(k, seen.blocks)} %`), tr("{n} extrapolated", { n: ((seen.support.extrapolated || 0) + (seen.support.interpolated - k)).toLocaleString() }), k < seen.blocks / 2 ? "some" : null, supportLine(seen.support, seen.blocks, seenOne, seen.dominated)], // TASKS.csv #1573
      seenCheck?.estimate?.n > 0 && [tr("Mean ({unit})", { unit: seen.unit }), num(fig3(seenCheck.estimate.mean)), notes.mean.note, notes.mean.far ? "some" : null, notes.mean.full],
      seenCheck?.estimate?.n > 0 && [composited ? tr("Composites ({unit})", { unit: seen.unit }) : tr("Samples ({unit})", { unit: seen.unit }), num(fig3(seenCheck.composites.mean)), notes.composites.note, null, notes.composites.full || tr("The mean of the samples used, by their lengths")],
      seenFar != null && [tr("Far from samples"), num(`${Math.round(100 * seenFar)} %`), (!one && result.volumes.cutoff != null ? `\u2068≥ ${result.volumes.cutoff}\u2069 · ` : "") /* the share is of the blocks at the shell's cut-off, not of all */ + tr("over {m} {u}", { m: Math.round(spacingRun * 10) / 10, u: mapUnit() }), Math.round(100 * seenFar) > 0 ? "some" : null, one ? tr("{pct}% of blocks over a hole spacing ({d} {u}) from samples.", { pct: Math.round(100 * seenFar), d: Math.round(spacingRun * 10) / 10, u: mapUnit() }) : farLine?.text],
      [tr("In effect one hole"), num(`${pctOf(weak, seen.blocks)} %`), tr("{n} blocks", { n: weak.toLocaleString() }), weak >= seen.blocks / 10 ? "some" : null, tr("{one} rest on one hole and {dom} effectively on one hole.", { one: seenOne.toLocaleString(), dom: seen.dominated.toLocaleString() })],
    ];
  })();
  // the cautions of the run, the ones that matter most first: a short line each, its reasons one click away; did: what the run did, said plainly
  const { list: cautions, did } = (() => {
    const list = [], did = [];
    if (!result) return { list, did };
    const add = (short, full) => { if (short) list.push({ short, full }); else did.push(full); }, say = (t) => { if (t) did.push(t); }, n0 = Math.max(1, result.blocksEstimated), P = result.params || {};
    const sa = P.searchAlong; if (sa) { const old = alongStale(sa, generatedSurfaces); if (old) list.push({ short: staleText(sa, old, true) }); list.push({ short: notForTonnes() }); say(`${alongName(sa)}: ${alongReachText(sa.alongM, sa.acrossM)}.`); } // #5990
    const away = [{ el: p0, d: mainCheck?.departPct }, ...(result.members || []).map((m) => ({ el: m.element, d: m.check?.departPct }))];
    const zero = zeroBlockAdvice({ blocksEstimated: result.blocksEstimated, searchRadiusM: P.searchRadiusM ?? searchRadius, minHoles: P.minHoles ?? minHoles, spacing }); // TASKS.csv #1738 — a zero-block run says which rule emptied it and what would change that
    if (zero) { const r = Math.round(P.searchRadiusM ?? searchRadius), k = P.minHoles ?? minHoles; list.push({ short: zero.kind === "holes-apart"
      ? tr("No block has samples from {k} holes within {r} m: the nearest drill sites are {near} m apart, most {median} m or more. Try a radius of {need} m, Min distinct holes 1, or one prospect alone.", { k, r, near: Math.round(spacing.nearestM), median: Math.round(spacing.medianM), need: zero.radiusNeededM })
      : tr("No block had a composite within {r} m, enough samples and {k} holes. Raise the search radius first: the holes are {near}–{far} m apart.", { r: Number.isFinite(r) && r > 0 ? r : "∞", k, near: spacing ? Math.round(spacing.nearestM) : "?", far: spacing ? Math.round(spacing.farthestM) : "?" }) }); }
    for (const { el, d } of away) if (d != null && Math.abs(d) >= 10) list.push({ short: d > 0 ? tr("{el}: the estimate is {pct} % above its nearest neighbour mean.", { el, pct: Math.abs(d).toFixed(1) }) : tr("{el}: the estimate is {pct} % below its nearest neighbour mean.", { el, pct: Math.abs(d).toFixed(1) }), full: tr("A gap of 10% or more usually means the search or the weights favour one part of the data: compare the swaths below.") });
    for (const m of result.members || []) if (!m.blocks) list.push({ short: tr("{el}: no samples to estimate from; not added.", { el: m.element }) });
    if (P.capValue == null && elementCV > 150) list.push({ short: tr("{el}: not capped, though the CV is over 150 %.", { el: p0 }), full: tr("Set a cap (often the 97.5th–99th percentile) first: at a CV of {elementCV}% an uncapped estimate overstates grade.", { elementCV: elementCV.toFixed(0) }) }); // TASKS.csv #259
    if (result.supportCounts && result.blocksEstimated > 0) add(surroundedOf(result.supportCounts) > 0 ? null : tr("No block lies between holes: all are extrapolated."), supportLine(result.supportCounts, result.blocksEstimated, result.singleHoleCells || 0, result.dominatedCells || 0)); // TASKS.csv #1573
    if (result.solidWithheld) list.push({ short: result.solidWithheld }); // #5720
    const vg = result.variogram;
    if (vg) {
      const v = vg, far = P.krigingBlocks?.beyondRange || 0, kr = P.krigingBlocks?.kriged || 0, short = v.betweenHoleM != null && v.range < v.betweenHoleM, st = v.stationarity;
      if (short) list.push({ short: tr("The variogram's range ({r} m) is under the spacing of the samples.", { r: Math.round(v.range) }), full: tr("The variogram cannot see between your holes: its range ({r} m) is under the sample spacing ({s} m){v}, so kriging here is close to a plain average of the neighbours.", { r: Math.round(v.range), s: Math.round(v.betweenHoleM) /* #4232 (3) */, v: kr ? tr(" and {n} of {m} kriged blocks have their nearest composite beyond it", { n: far.toLocaleString(), m: kr.toLocaleString() }) : "" }) }); // TASKS.csv #1027 — a range the holes cannot see across
      else if (kr && far > kr / 2) list.push({ short: tr("{n} of {m} kriged blocks are beyond the variogram's range.", { n: far.toLocaleString(), m: kr.toLocaleString() }), full: tr("{n} of {m} kriged blocks have their nearest composite beyond the range ({r} m), where kriging is close to a plain average. A smaller search radius leaves them un-estimated instead.", { n: far.toLocaleString(), m: kr.toLocaleString(), r: Math.round(v.range) }) });
      if (v.fitted && v.rSquared != null && v.rSquared < 0.5) list.push({ short: tr("Weak fit: nugget, sill and range are not constrained."), full: tr("The kriging weights rest on a guess (r² {r}). Enter values read in the Variogram tool, or estimate by inverse distance.", { r: v.rSquared.toFixed(2) }) }); // #1742 — the Variogram tool's own 'Weak fit' threshold
      if (v.nugget / v.sill > 0.8) list.push({ short: tr("High nugget ({v}% of the sill).", { v: Math.round((100 * v.nugget) / v.sill) }), full: tr("Composites barely agree even close together, so kriging is close to a plain average. The limit is the variogram, not the method.") });
      if (st?.noSill) list.push({ short: tr("No sill: {r} × the variance at the last lags.", { r: st.endRatio }), full: tr("The variogram reaches {r}× the variance{v}: a trend or mixed domains. Estimate within a domain, or remove the trend, before trusting the range.", { r: st.endRatio, v: st.rising ? tr(" and still rising") : "" }) }); // #1576
      if (st?.rangeBeyond) list.push({ short: tr("Range past the last reliable lag ({lag} m): not measured.", { lag: Math.round(st.reliableLagM) }), full: tr("The fitted range ({range} m) is beyond the furthest reliable lag ({lag} m): it is extrapolated past the measured pairs, not read from them.", { range: Math.round(v.range), lag: Math.round(st.reliableLagM) }) });
    }
    const pb = result.piercedBlocks; // TASKS.csv #3255 — the best-informed blocks, said when some are empty
    if (pb?.blocks > 0 && pb.estimated < pb.blocks) add(pb.holesEmpty.length ? tr("{k} of {n} holes have no estimated block along them: Min holes ({m}) or the search left them out.", { k: pb.holesEmpty.length, n: pb.holes, m: P.minHoles ?? minHoles }) : null, tr("{e} of the {b} blocks a drillhole passes through were estimated.", { e: pb.estimated.toLocaleString(), b: pb.blocks.toLocaleString() })
      + (pb.holesEmpty.length ? " " + tr("{k} of the {h} holes have no estimated block anywhere along them ({list}): Min distinct holes ({m}) or the search left them out.", { k: pb.holesEmpty.length, h: pb.holes, list: pb.holesEmpty.slice(0, 5).join(", ") + (pb.holesEmpty.length > 5 ? ", …" : ""), m: P.minHoles ?? minHoles }) : ""));
    const top = result.topUnsupported; // TASKS.csv #1735
    if (top?.unsupported.length > 0) list.push({ short: tr("{k} of the {n} highest composites have no estimated block within a cell of them.", { k: top.unsupported.length, n: top.checked }), full: tr("{list}. The blocks around them failed Min holes ({minHoles}) or the search. Try Min holes 1, or a wider search.", { minHoles: P.minHoles ?? "—", list: top.unsupported.slice(0, 3).map((u) => `${u.hole_id ? `${u.hole_id} ` : ""}${u.value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${shownUnit}${u.nearestM != null ? tr(", nearest block {m} m", { m: Math.round(u.nearestM) }) : ""}`).join("; ") + (top.unsupported.length > 3 ? ", …" : "") })
      + (top.outsideGrid > 0 ? " " + tr(top.outsideGrid === 1 ? "One more of the highest composites lies outside this grid and was not checked." : "{n} more of the highest composites lie outside this grid and were not checked.", { n: top.outsideGrid }) /* #2456 */ : "") });
    if (result.beyondShare > 0) { const p = Math.round(result.beyondShare * 1000) / 10; add(result.beyondShare > 0.1 ? tr(nonMetal ? "{p} % of the value is in blocks above or below every sample that informs them." : "{p} % of the metal is in blocks above or below every sample that informs them.", { p }) : null, tr(nonMetal ? "{p} % of the estimated value is in blocks above or below every sample that informs them (Grade-tonnage gives it per cut-off)." : "{p} % of the estimated metal is in blocks above or below every sample that informs them (Grade-tonnage gives it per cut-off).", { p })); } // #2417
    const bd = result.belowDrilling, bdv = bd && { pct: Math.round(100 * bd.metalShare), k: bd.blocks.toLocaleString(), n: bd.of.toLocaleString(), r: Number(searchRadius) || 0 }; // #2546
    if (bd?.blocks > 0 && bd.metalShare >= 0.05) list.push({ short: tr(nonMetal ? "{p} % of the value lies below the drilling." : "{p} % of the metal lies below the drilling.", { p: bdv.pct }), full: modelTrend ? tr("{k} of {n} blocks lie below the deepest sample of every hole within {r} m. The structural trend \"{name}\" sets that reach: flatten it in Model settings.", { ...bdv, name: modelTrend.name }) /* #2697 — the Vertical reach box is disabled under a trend */
      : Number(flatReach) > 0 ? tr("{k} of {n} blocks lie below the deepest sample of every hole within {r} m, within the {h} m Vertical reach.", { ...bdv, h: Number(flatReach) }) /* #3025 (1) — no advice to set what is set */
      : P.searchAlong ? undefined /* #5990: there is no Up and down to set */ : tr("{k} of {n} blocks lie below the deepest sample of every hole within {r} m. \"Up and down\" under the search radius keeps them near the samples.", bdv) });
    if (result.nearUnsampledShare > 0) { const p = Math.round(result.nearUnsampledShare * 1000) / 10; add(result.nearUnsampledShare > 0.1 ? tr(nonMetal ? "{p} % of the value is in blocks whose nearest drilling was never sampled." : "{p} % of the metal is in blocks whose nearest drilling was never sampled.", { p }) : null, tr(nonMetal ? "{p} % of the value ({n} blocks) is nearest to drilling never sampled for {el}: unknown there." : "{p} % of the metal ({n} blocks) is nearest to drilling never sampled for {el}: unknown there, not barren.", { p, n: result.nearUnsampledCount.toLocaleString(), el: symbol })); } // #2596
    const uLine = unsampledResultLine(P, symbol); if (uLine) { if (P.unsampledFilledM != null) say(uLine); else list.push({ short: uLine }); } // #2417
    if (result.conflictBlocks > 0) list.push({ short: tr("{n} block centre(s) hold samples that disagree: mean used.", { n: result.conflictBlocks.toLocaleString() }) }); // #4704
    if (result.domainTieBlocks > 0) list.push({ short: tr("{n} blocks left out: two {domain} codes tie.", { n: result.domainTieBlocks.toLocaleString(), domain: P.domain || tr("domain") }) }); // #6053
    if (result.noCodeBlocks > 0) list.push({ short: tr("{n} blocks left out: no {domain} code.", { n: result.noCodeBlocks.toLocaleString(), domain: P.domain || tr("domain") }), full: tr("Their nearest composite has no code ({c} of {all} have none). Tick 'No code is a domain' to fill them.", { c: (result.noCodeComposites ?? 0).toLocaleString(), all: (result.samplePointCount ?? 0).toLocaleString() }) }); // #2541
    if (P.method === "mls1" && result.supportCounts && result.blocksEstimated > 0 && result.supportCounts.extrapolated / result.blocksEstimated > 0.5) { const pct = Math.round((100 * result.supportCounts.extrapolated) / result.blocksEstimated); list.push({ short: tr("{pct} % of blocks lie beyond holes, where MLS can overstate.", { pct }), full: tr("{pct}% of these blocks lie beyond the holes, where moving least squares can lift the mean well above the samples'. Inverse distance or kriging stay nearer the samples there.", { pct }) }); } // TASKS.csv #1419 (review #1352, Silvertip) — the mean ran 87 % above nearest neighbour
    if (result.singleHoleCells > 0) list.push({ short: tr("{n} blocks ({p} %) were informed by one hole only.", { n: result.singleHoleCells.toLocaleString(), p: ((result.singleHoleCells / n0) * 100).toFixed(0) }), full: tr("Continuity is assumed there, not shown. Raise Min holes to leave them out.") });
    if (result.dominatedCells > 0) list.push({ short: tr("{n} blocks ({p} %) rest in effect on one hole.", { n: result.dominatedCells.toLocaleString(), p: ((result.dominatedCells / n0) * 100).toFixed(0) }), full: tr("In effect a single-hole estimate: one hole carries at least 95% of the weight. Raising Min holes does not change it.") }); // TASKS.csv #676
    if (collarsWithoutDepth > 0) list.push({ short: tr("{n} holes have no length or survey.", { n: collarsWithoutDepth.toLocaleString() }), full: tr("{collarsWithoutDepth} collar(s) have no recorded length and no survey record: they add nothing to the grid's depth (none is assumed).", { collarsWithoutDepth }) }); // TASKS.csv #265
    const cl = result.coverageLeftOut; if (cl) add(cl.leftOut / Math.max(1, cl.readings) > 0.2 ? tr("{k} of the {n} readings were left out: too little coverage.", { k: cl.leftOut.toLocaleString(), n: cl.readings.toLocaleString() }) : null, tr("{k} of the {n} readings were left out: every composite they fell in was under the minimum coverage ({c} %).", { k: cl.leftOut.toLocaleString(), n: cl.readings.toLocaleString(), c: Math.round(cl.minCoverage * 100) })); // #3269
    const hf = P.heightsFrom; if (hf) { const old = heightsStale(hf, { surfaces: generatedSurfaces, terrain }), t = heightsText(hf, old); if (old || hf.blocksWithoutHeight > 0 || hf.samplesLeftOut) list.push({ short: t }); else say(t); } // #5543
    // what the run did
    for (const l of vLines) say(l.text); // #5613
    say(tr("{samplePointCount} sample point(s) placed ({intervalCount} interval(s), {droppedCount} dropped — no collar/survey{v}{v2}).", { samplePointCount: result.samplePointCount, intervalCount: result.intervalCount, droppedCount: result.droppedCount, v: result.beyondTraceCount ? tr(", {beyondTraceCount} of them deeper than the hole's trace", { beyondTraceCount: result.beyondTraceCount }) : "", v2: result.clampedCount ? tr("; {clampedCount} negative grade(s) clamped to zero", { clampedCount: result.clampedCount }) : "" }) + (result.outsideShell > 0 ? ` ${tr("{n} outside \"{name}\" not used.", { n: result.outsideShell.toLocaleString(), name: P.restrictedToVolumeName })}` : ""));
    say(tr("{blocksEstimated} block(s) estimated, {blocksSkipped} without enough samples or holes nearby.", { blocksEstimated: result.blocksEstimated.toLocaleString(), blocksSkipped: result.blocksSkipped.toLocaleString() }));
    if (P.capValue != null) say(result.members?.length ? tr("{el} capped at {cap} {unit} before estimating.", { el: p0, cap: P.capValue, unit: P.capUnit ? gradeUnitLabel(symbol, P.capUnit) : "" }) /* #3271 — which element, in a set */ : tr("Grades capped at {cap} {unit} before estimating.", { cap: P.capValue, unit: P.capUnit ? gradeUnitLabel(symbol, P.capUnit) : "" /* #2218 */ })); // #1736 — said in the result
    if (members.length) say(tr("Also estimated on the same grid (added with {symbol} as a set):", { symbol: p0 }) + " " + members.map((m) => tr("{el} ({method}): {blocks} blocks from {n} composites, mean {mean} {unit}", { method: tr(ESTIMATION_METHODS.find((x) => x.id === (m.method || method))?.label || m.method || method) /* #3164 */, el: m.element, blocks: m.blocks.toLocaleString(), n: m.composites.toLocaleString(), mean: m.mean != null ? +m.mean.toPrecision(3) : "—", unit: gradeUnitLabel(m.element, m.unit) })
      + "; " + (m.cap != null ? tr("capped at {cap} {unit} ({k} of {n} samples)", { cap: m.cap, unit: gradeUnitLabel(m.element, m.unit), k: (m.capAudit?.nCapped ?? 0).toLocaleString(), n: (m.capAudit?.nSamples ?? 0).toLocaleString() }) : tr("not capped")) /* #3271 */).join(". ")); // TASKS.csv #3014 — the set's other elements, on the same blocks
    if (result.rawStats && (result.rawStats.duplicatesSkipped > 0 || result.rawStats.overlappingRows > 0)) say(tr("Raw assays: {duplicatesSkipped} exact duplicate row(s) left out; {overlappingRows} overlapping row(s) resolved into segments at the mean of the overlapping results.", { duplicatesSkipped: result.rawStats.duplicatesSkipped, overlappingRows: result.rawStats.overlappingRows })); // TASKS.csv #571
    if (result.compositingSkipped) say(tr("Not composited: the readings are {m} m long (median), under a quarter of the {L} m composites, so each is used as it is.", { m: Math.round(result.compositingSkipped.medianM * 100) / 100, L: result.compositingSkipped.lengthM })); // #3269
    if (result.cutOutsideArea > 0) say(tr("{n} of those lie outside the string and were left out.", { n: result.cutOutsideArea.toLocaleString() })); // #1570
    if (result.cutAboveGround > 0) say((groundSource === "collars" ? tr("{n} blocks above the ground between the collars (no terrain) left out.", { n: result.cutAboveGround.toLocaleString() }) : tr("{n} blocks above the terrain surface were left out.", { n: result.cutAboveGround.toLocaleString() })) + (result.keptAboveGround > 0 ? " " + tr("{n} kept above it, by samples.", { n: result.keptAboveGround.toLocaleString() }) : "")); // collars: #1932; kept: #5520
    if (vg) {
      const u2 = logValues ? "" : ` ${gradeUnitLabel(symbol, unit)}²`, kd = P.krigingDrift, nf = vg.nuggetFrom, ok = result.okCounts;
      say([tr("Kriged with the {model} variogram{v}: nugget {v2}, sill {v3}, range {v4} m{v5}{v6}." /* #2429: was 'the fitted ... fitted to' */, { model: vg.model, v: vg.fitted ? tr(" fitted to these composites") : tr(" as entered"), v2: `${fmtSemi(vg.nugget)}${u2}`, v3: `${fmtSemi(vg.sill)}${u2}` /* #3273 — separators and the unit */, v4: Math.round(vg.range), v5: P.searchAlong ? ` (${alongInText(P.searchAlong)})` : trend ? tr(" (along the trend \"{name}\")", { name: trend.name }) : "", v6: vg.fitted ? tr(" — check it against the Variogram tool before trusting it") : "" }),
        vg.fitted && vg.rSquared != null && tr(" Fit r² {r}.", { r: vg.rSquared.toFixed(2) }).trim(), // #1742
        nf && tr("Nugget ({pct}% of the sill) from the downhole variogram ({pairs} pairs at {lag} m): the fit had no pair closer than {h} m.", { pct: Math.round(100 * nf.ratio), pairs: nf.pairs.toLocaleString(), lag: nf.lagM, h: nf.firstPairLagM }), // TASKS.csv #1572
        kd && tr("Drift: {d}{v}.", { d: driftLabel(kd.terms.length > 1 ? "xyz" : "z"), v: !kd.fitted ? tr(" (not fitted)") : (kd.noTrend?.length ? tr(", no trend in {list}: too few samples", { list: kd.noTrend.map((d) => d ?? tr("no code logged")).join(", ") }) /* #6052 */ : "") + (ok?.residualHeld ? tr(", residual held in {n}", { n: ok.residualHeld.toLocaleString() }) : "") + (ok?.driftHeld ? tr(", held in {n} block(s) past the data", { n: ok.driftHeld.toLocaleString() }) : "") })].filter(Boolean).join(" ")); // #4964
      if (ok) say([tr("{kriged} block(s) kriged{v}{v2}{v3}.", { kriged: ok.kriged.toLocaleString(), v: ok.exact ? tr(", {exact} on a composite", { exact: ok.exact.toLocaleString() }) : "", v2: ok.negativeWeights ? tr(", {negativeWeights} with a negative weight", { negativeWeights: ok.negativeWeights.toLocaleString() }) : "", v3: ok.fallbackIdw ? tr(", {fallbackIdw} fell back to IDW² (their kriging system had no unique solution)", { fallbackIdw: ok.fallbackIdw.toLocaleString() }) : "" }),
        ok.clampedLow ? tr("{n} kriged grade(s) below their samples were set to the lowest.", { n: ok.clampedLow.toLocaleString() }) : "" /* #4110 */, ok.clampedHigh ? tr("{n} kriged grade(s) above their samples were set to the highest.", { n: ok.clampedHigh.toLocaleString() }) : "" /* #4108 */,
        ok.kriged > result.blocksEstimated ? tr("Kriged before {n} block(s) were removed (above the ground, outside the area or outside the solid), so more were kriged than are kept.", { n: (ok.kriged - result.blocksEstimated).toLocaleString() }) : "" /* #3025 (9) */].filter(Boolean).join(" "));
    }
    const mc = result.mlsCounts; if (mc && mc.reduced + mc.idw > 0) say(tr("MLS (linear): {full} block(s) with a full 3D trend{v}{v2}.", { full: mc.full.toLocaleString(), v: mc.reduced ? tr(", {reduced} with the trend fitted in the plane / line of their samples (e.g. holes on one section — nothing is known about the trend across it)", { reduced: mc.reduced.toLocaleString() }) : "", v2: mc.idw ? tr(", {idw} fell back to IDW² (their samples gave no direction to fit)", { idw: mc.idw.toLocaleString() }) : "" })); // TASKS.csv #516
    if (result.fromLogShare > 0) say(tr(nonMetal ? "About {p} % of the estimated value comes from the readings of the log \"{log}\" that filled the unsampled metres (Grade-tonnage gives it per cut-off)." : "About {p} % of the estimated metal comes from the readings of the log \"{log}\" that filled the unsampled metres (Grade-tonnage gives it per cut-off).", { p: Math.round(result.fromLogShare * 1000) / 10, log: P.unsampledLog })); // #2721
    if (P.supportScoredAgainstM > 0) say(tr("No search radius: support was scored against {m} m (twice the median hole spacing); a block farther than that from every sample, and not between holes, is unsupported.", { m: P.supportScoredAgainstM.toLocaleString() })); // #1411
    if (P.restrictedToVolume) say(tr("Restricted to {v}.", { v: P.restrictedToVolume })); // #1410
    if (result.supportCounts && result.blocksEstimated > 0) { const beyond = supportBeyondReach(result); say(`${tr("Data support")}: ${summarizeSupport(result.supportCounts, { beyond })}.${beyond > 0 ? ` ${tr("{n} more blocks of the grid's box lie beyond every composite's reach: not estimated, and not counted here.", { n: beyond.toLocaleString() })}` : "" /* #2066 */} ${tr("Interpolated: composites from two or more holes, on both sides along all three axes. The rest is carried outward from the data.")}`); } // TASKS.csv #91/#92
    return { list, did };
  })();
  mcpLines.current = result ? [...cautions.map((c) => c.short), ...did] : []; // read by build_grade_estimate (useMcpEstimate)
  const holeOut = holeOutOpen && !one && !!result?.cvRun;
  const checkChoice = members.length > 0 && <Segmented label={tr("Check")} options={[p0, ...members.map((m) => m.element)].map((el) => [el, el])} value={one?.element || p0} onChange={(el) => { setCheckOf(el); setHoleOutOpen(false); }} again />;
  const resultPanel = result && (
    <div data-mcp="estimate-result" /* #3932 batch 3 */ style={{ display: "flex", flexDirection: "column", gap: 10, opacity: stale ? 0.45 : 1 }}>
      {seen && <div style={{ display: "flex", gap: "12px 18px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 520px", minWidth: 0 }}>
          {!holeOut && (seen.nn ? <EstimateCheck lead={checkChoice || null} disabled={stale} cells={seen.cells} nnCells={seen.nn} points={seen.points} unit={seen.unit /* #2218: display only */} symbol={seen.el} method={seen.method /* #3164: the member's own method */} epsg={stampEpsg(project)} composited={composited} /> : checkChoice)}{/* TASKS.csv #1051, #3384 */}
          {!one && result.cvRun && <GradeEstimationCrossVal shown={holeOut} disabled={stale} run={result.cvRun} params={result.params} symbol={symbol} unit={unit} method={result.params.method} epsg={stampEpsg(project)} onCheck={setCheck} />}{/* #4963; #5987 */}
        </div>
        <div style={{ flex: "0 1 330px", minWidth: 260, display: "flex", flexDirection: "column", gap: 8 }}>
          <Figures tight tiles={tiles} />
          <div style={{ display: "flex", gap: 6 }}>
            {!one && result.cvRun && <button type="button" className="gs-btn" aria-pressed={holeOut} disabled={stale} onClick={() => setHoleOutOpen((o) => !o)} style={{ flex: 1, justifyContent: "center" }} title={holeOut ? undefined : tr("Estimates each hole from the others, to compare variograms, methods and the plain average")}>{holeOut ? tr("Swath plot") : tr("Hole-out check")}</button>}
            <button type="button" className="gs-btn" disabled={stale} onClick={() => setGtOpen(true)} style={{ flex: 1, justifyContent: "center" }} title={tr("Tonnage and mean grade above a series of cut-offs (an exploration target, not a Mineral Resource)")}>{tr("Grade-tonnage…")}</button>{/* #1577 */}
          </div>
          {!one && result.volumes?.cutoff != null && <div style={line}>{vLines[0].text}</div>}{/* #5613 */}
          {added && result.params?.set && <div role="status" style={line}>{tr("{el} is shown; the set's other elements are added hidden: they share the blocks, so show one at a time.", { el: p0 })}</div>}{/* #3286 (5) */}
        </div>
      </div>}
      <Cautions list={cautions} did={did} show={4} />
    </div>
  );
  const menu = (act) => (e) => { const d = e.currentTarget.closest("details"); if (d) d.open = false; act(); }; // the menu closes, then acts
  const canAdd = fresh && result.blocksEstimated > 0;
  const steps = [{
    key: "run", label: tr("Run"), aside: <NotAnEstimate />,
    primary: canAdd ? { label: added ? tr("Added ✓") : addLabel, onClick: askName, disabled: added } : { label: runLabel, onClick: run, disabled: !canRun || !!weakFitAsk, attrs: { "data-gold-run": "" } },
    secondary: canAdd ? { label: tr("Run again"), onClick: run, disabled: !canRun } : null,
    footer: <>
      {running && <button type="button" onClick={cancelRun} className="gs-btn">{tr("Cancel")}</button>}
      {canAdd && (result.supportCounts || result.variogram) && <MoreMenu title={tr("More")}>
        {/* TASKS.csv #92 — the index as its own block model: it renders, slices, sections and exports through the block model viewer */}
        {result.supportCounts && <button type="button" onClick={menu(addSupportModel)} disabled={addedSupport} className="gs-btn">{addedSupport ? tr("Added ✓") : tr("Add Data Support Index as a separate block model")}</button>}
        {result.variogram && <button type="button" onClick={menu(addKvModel)} disabled={addedKv} className="gs-btn" title={tr("Kriging variance: how well the samples' layout constrains each block under this variogram. It ignores the grades, so it is not an error bar on the estimate.")}>{addedKv ? tr("Added ✓") : tr("Add kriging variance as a separate block model")}</button>}
      </MoreMenu>}
    </>,
    hint: symbol && !uns.ready ? tr("Fine-tune: say how the unsampled metres are read.") : "",
    render: () => (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", minWidth: 0 }}>
        {choices}
        {also}
        {fineTune}
        {before}
        {overBudget || (!fresh && numbers)}
        {question}
        {error && <div role="alert" style={{ fontSize: "var(--font-size-base)", color: error.level === "info" ? "var(--color-text-secondary)" : "var(--color-danger-icon-strong)" }}><ErrorDetails error={error} /></div>}
        {preview}
        {stale && <StaleLine />}
        {resultPanel}
      </div>
    ),
  }];
  return <>
    <StepDialog title={tr("Grade estimation")} width="min(1120px, 95vw)" onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={helpCard} />
    {gtOpen && result && <GradeTonnageModal model={{ name: resultName(), source: `estimate-${result.params?.method || method}`, cells: result.cells, params: withCheck(result.params) }} oneHole={result.cvRun && !result.cvRun.back ? { run: result.cvRun, onRecord: (run, record) => setOneHole({ run, record }) } : null /* #6055; not a log10 run: its blocks are geometric means */} setModels={result.params?.set ? (result.members || []).filter((m) => m.cells.length).map((m) => ({ name: `${m.element} estimate`, cells: m.cells, params: m.params })) : null /* #3014 part b — the set before it is added */} epsg={stampEpsg(project)} onClose={() => setGtOpen(false)} />}{/* #1577 */}
    {namePrompt}
  </>;
}
