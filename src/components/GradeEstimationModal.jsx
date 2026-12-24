import { makeEta } from "../lib/runEta.js"; // TASKS.csv #3876
import React, { useEffect, useMemo, useRef, useState } from "react";
import { trendRatioText } from "../lib/trend.js"; // TASKS.csv #2423
import CompositeLengthNote from "./CompositeLengthNote.jsx"; // TASKS.csv #2549
import { belowDrilling } from "../lib/belowDrilling.js"; // TASKS.csv #2546
import { buildMeshQuery, isPointInsideMesh, isMeshClosed } from "../lib/meshQuery.js"; // TASKS.csv #517
import { meshVolume } from "../lib/unitVolumes.js"; // TASKS.csv #4232 (10)
import { validateSolidAsync } from "../lib/solidValidateClient.js"; // TASKS.csv #860, #3791 — the solid's check in a worker, kept for the session
import { Play } from "./icons.js";
import { compositeDownholeSliced, samplePointsSliced } from "../lib/compositeSliced.js"; // TASKS.csv #3105 — compositing in slices of holes; placing: #3111
import { rawSampleIntervals, PRECIOUS_METALS, capAudit, lengthWeightedPercentile, gradeUnitLabel, resolvedSegments } from "../lib/geochem.js"; // gradeUnitLabel: #2218; // rawSampleIntervals: #571; lengthWeightedPercentile: #1573
import CapAuditHint from "./CapAuditHint.jsx"; // TASKS.csv #533
import EstimateCheck from "./EstimateCheck.jsx"; // TASKS.csv #1051
import GradeEstimationCrossVal from "./GradeEstimationCrossVal.jsx"; // TASKS.csv #4963 — the hole-out check
import { useEstimationHeights, HeightsFromRow } from "./GradeEstimationHeights.jsx"; // TASKS.csv #5543
import HeightsRecord from "./GradeEstimationHeightsRecord.jsx";
import { NEAR_UNSAMPLED_HOLES } from "../lib/unsampledFlags.js"; // TASKS.csv #3065
import { unsampledWord } from "../lib/holeType.js"; // TASKS.csv #3507
import { isNonMetal } from "../lib/nonMetal.js"; // TASKS.csv #3497
import { estimateCheck, swath } from "../lib/estimateCheck.js"; // TASKS.csv #3060 — worked out during the run
import { metalCarriers, gradeQuantiles } from "../lib/metalCarriers.js"; // TASKS.csv #3784
import { excludeQAQC, labAssays } from "../lib/qaqc.js"; // TASKS.csv #266
import { MAX_BLOCKS, ESTIMATION_METHODS, SUPPORT_COLORS, summarizeSupport, supportInReach, supportBeyondReach, retallyKeptCells, perHoleCap, unlimitedReach } from "../lib/estimation.js"; // retallyKeptCells: #2106
import { BLOCK_MODEL_BUDGETS, MAX_BLOCK_MODEL_BUDGET, blockModelBudgetNote, cellToFit, blockModelLattice, snapBoundsToLattice, overlapBox, blockModelExtent /* #2729 */, krigingVarianceLabel } from "../lib/estimationMeta.js"; // TASKS.csv #626; block-model budgets: #661
import { runEstimation } from "../lib/estimationClient.js"; // TASKS.csv #520 — off the UI thread
import { memberCapProposal } from "../lib/memberCaps.js"; // TASKS.csv #3271
import { setChoices, setOthers, newSetId, setRecord, memberName, domainNameSuffix, trimLikeSliced, filterSliced, memberSummary, MAX_SET_ELEMENTS, MEMBER_OWN_KEYS, memberMethodFor, sharesPrimarySearch } from "../lib/estimateSet.js"; // TASKS.csv #3014 — several elements in one run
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
import PreviewPlan from "./PreviewPlan.jsx"; // TASKS.csv #5290 — the live previews of the Search and Blocks steps
import { usePreviewJob, PREVIEW_SLICE } from "../lib/usePreviewJob.js"; // TASKS.csv #5290
import { previewLevel, searchOutline, gradeStretch, levelCentre } from "../lib/searchPreview.js"; // TASKS.csv #5290
import MoreFold from "./MoreFold.jsx";
import EstimateVolumes from "./GradeEstimationVolumes.jsx";
import { volumeAbove, farShare } from "../lib/estimateVolumes.js"; // TASKS.csv #5613
import ShellNotLimiting from "./ShellNotLimiting.jsx"; // TASKS.csv #5618, #5614
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune folds, with their changed count
import ErrorDetails from "./ErrorDetails.jsx"; // TASKS.csv #5287
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5287 — a failed run: what failed, how to go on, the raw words behind More
import CautionFold from "./CautionFold.jsx"; // TASKS.csv #4073 — the fold says how many cautions and the worst one
import { useStore } from "../lib/store.jsx";
import { pointInPolygon } from "../lib/pointInPolygon.js"; // TASKS.csv #1570 // TASKS.csv #135 — project desurvey method
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { trendBasis, trendSearchScales, describeTrend } from "../lib/trend.js"; // TASKS.csv #650
import { flatSearchTrend, flatSearchProposal, flatIsClear /* #5523 */ } from "../lib/estimationShape.js"; // TASKS.csv #2418
import { t as tr } from "../lib/i18n.js";
import GeochemCompositingNote from "./GeochemCompositingNote.jsx"; // TASKS.csv #2224
import CollarLevelsNote from "./CollarLevelsNote.jsx"; // TASKS.csv #2584 — the lowest collar used where collars stand on benches
import { holeSpacingSummary, zeroBlockAdvice, searchFromSpacingM } from "../lib/holeSpacing.js"; // TASKS.csv #1738; searchFromSpacingM: #2420
import { SPARSE_SITES } from "../lib/siteYardstick.js"; // TASKS.csv #4293
import { topCompositesWithoutBlocks } from "../lib/shellSupport.js"; // TASKS.csv #1735 // TASKS.csv #786
import { domainLayerChoices, foldDomainRows } from "../lib/domainLayers.js"; // TASKS.csv #1571; foldDomainRows: #2427
import { numericSourceChoices, sourceAssays, logPoints, unlogValue } from "../lib/numericSources.js"; // TASKS.csv #1741 — a downhole log or a numeric layer field as the source
import DomainCaps from "./DomainCaps.jsx"; // TASKS.csv #1571
import { useCrossing } from "./useCrossing.js";
import { crossText } from "../lib/solidCrossing.js";
import { solidChoices } from "../lib/solidChoices.js"; // TASKS.csv #1578
import { lazyModal } from "../lib/lazyModal.jsx";
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2217
import { collarGroundRecord } from "../lib/collarLevelsText.js"; // TASKS.csv #3653 — the record's clause, as the dialog's note
import { stampEpsg } from "../lib/provenance.js"; // TASKS.csv #2195
import { assayStamp } from "../lib/assayStamp.js"; // TASKS.csv #3686
import UnsampledChoice, { useUnsampled, unsampledResultLine, resolveUnsampled } from "./UnsampledChoice.jsx"; // resolveUnsampled: #3014 // TASKS.csv #2417 / #2542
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
import { DriftSelect, driftLabel } from "./GradeEstimationDrift.jsx"; // TASKS.csv #4964
import { useMcpEstimate } from "./useMcpEstimate.js"; // TASKS.csv #3932 batch 3 — an AI app's build_grade_estimate runs this dialog
import { fig } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresOnlyDialog } from "../lib/metresOnlyLazy.js";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
export { estimateSettingsKey };
// TASKS.csv #3273 — a semivariance with separators (22,800,000, not 22800000)
const fmtSemi = (v) => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));
// TASKS.csv #4213 (Kendal review) — the blocks between holes whose samples surround them: the interpolated count less those estimated from one side
export const surroundedOf = (sc) => Math.max(0, (sc?.interpolated || 0) - Math.min(sc?.interpolated || 0, sc?.oneSided || 0));
export default function GradeEstimationModal({ modelArea = null /* #2544 */, assayStyle = null /* #3596: the holes' classes of each element */, assays: assaysProp, assayElements: assayElementsProp, layers, collars, survey, onAddModel, onClose, volumeShells = [], trend: modelTrend = null, groundAt = null, groundSource = null, checkedHoleIds = null, areaStrings = [] }) { // groundAt: TASKS.csv #803; groundSource "terrain" | "collars": #1616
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
  const sourceData = useMemo(() => (source ? sourceAssays(source, { layers, customLayers }) : null), [source, layers, customLayers]);
  const assaysIn = sourceData ? sourceData.assays : assaysProp, assayElements = sourceData ? sourceData.assayElements : assayElementsProp;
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
  // TASKS.csv #2425 (review #2325) — Model settings › Model area = the checked holes: the grid fits them too, as the Grade shell's does (#2059);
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
  const chips = useMemo(() => unsampledWord(collars) === "chips", [collars]); // TASKS.csv #3507 - "unsampled chips" on RC / aircore holes, not "unsampled core"
  const nonMetal = isNonMetal(symbol, { fromLog: sourceKey !== "assay" }); // TASKS.csv #3497 — value, not metal, for SiO2, a log, LOI
  const settingsSig = JSON.stringify([sourceKey, logValues, symbol, setPicked, memberCaps, useComposites, compositeLength, minCoverage, domainKey, capByDomain, padding, cellSize, cellHeight, flatReach, gridMode, originE, originN, originZ, blockBudget, method, memberMethods, vgModel, vgNugget, vgSill, vgRange /* #4856 */, drift /* #4964 */, searchRadius, minSamples, minHoles, materialHoles, maxSamples, maxPerHole, hgMin, hgFactor, capValue, includeQAQC, restrictToDomain, noCodeAsDomain, classifySupport, shellId, belowGround, samplesFrom, planePref /* #3679 */, heightsFrom /* #5543 */]);
  const sigNow = useRef(settingsSig); sigNow.current = settingsSig;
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
  // TASKS.csv #3679 — the plane of the samples at the cut-off of the element's grade shell (else their 90th percentile), when no trend is
  // chosen and no flat search typed; the ellipsoid keeps the volume of the proposed sphere (below)
  const planeOn = planePref && !heightsFrom /* #5543 */ && !modelTrend && !flatTrend && !(Number(flatReach) > 0);
  const planeFit = useMemo(() => (planeOn && samplePoints?.length ? estimatePlane(samplePoints, gradeShell) : null), [planeOn, samplePoints, gradeShell]);
  const planeTrend = useMemo(() => (planeFit?.trend ? { ...planeFit.trend, name: `Plane of ${symbol} >= ${planeFit.cutoff.value} (${Math.round(planeFit.trend.dip)}° → ${Math.round(planeFit.trend.dipAzimuth)}°)` /* project data stays English */ } : null), [planeFit, symbol]);
  const ellTrend = modelTrend || planeTrend; // an ellipsoid: the chosen trend, else the plane
  const trend = ellTrend || flatTrend;
  const searchFrom = samplesSpacing?.medianM > 0 ? { medianM: samplesSpacing.medianM, at: "samples" } : spacing?.medianM > 0 ? { medianM: spacing.medianM, at: "collars" } : null;
  // #3679 — under an ellipsoid the proposed radius is its long axis at the volume of the sphere from the spacing (Tom West: 60 m -> 134 m along
  // the plane, 134 x 72 x 22 m), not the sphere's radius along it (60 x 19 x 11 m)
  const sphereFromSpacing = searchFrom ? searchFromSpacingM(searchFrom.medianM) : null;
  // TASKS.csv #3684 — proposed again whenever it changes (another model area, element or 'Samples from') unless the radius was TYPED: a kept
  // radius was never re-proposed after the session's first run (Tom West's 60 m still in the box at Jason Main, whose spacing gives 110 m)
  const searchFromSpacing = sphereFromSpacing ? (ellTrend ? Math.round(sameVolumeMajorM(sphereFromSpacing, ellTrend.ratios)) : sphereFromSpacing) : null;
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
  const reachArgs = traceBounds?.traces?.length && reachRadius && bounds ? { traces: traceBounds.traces, bounds: { xmin: bounds.xmin, xmax: bounds.xmax, ymin: bounds.ymin, ymax: bounds.ymax, zmin: bounds.zmin, zmax: bounds.zmax }, cell3: { dx: cell3.dx, dy: cell3.dy, dz: cell3.dz }, radius: reachRadius, rz: reachRz, ...(ellTrend && !flatTrend ? { metric: { basis: trendBasis(ellTrend), scales: trendSearchScales(ellTrend) } } : {}) /* #2696: the tilted ellipsoid, as the estimator counts it; #3679 the plane's too */, ...(reachSolid ? { solid: reachSolid } : {}) /* #2422 */, fixedDz: cellHeight > 0 && !matched ? cellHeight : null /* #2418 */, budget: blockBudget, maxBudget: MAX_BLOCK_MODEL_BUDGET, from: cellSize, fitAllowed: !matched } : null;
  const reachKey = reachArgs ? JSON.stringify([reachArgs.bounds, reachArgs.cell3, reachRadius, reachArgs.rz, reachArgs.metric ?? null /* #2696 */, reachSolid?.key ?? null, reachArgs.fixedDz, blockBudget, cellSize, !!matched, traceBounds.traces.length]) : null;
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
  const flatClear = flatIsClear(flatProposal, planeTrend);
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
    if (!flatClear || flatStarted.current || heightsFrom) return;
    flatStarted.current = true;
    if (searchTouched.current || cellTyped.current || Number(flatReach) > 0 || Number(cellHeight) > 0) return;
    setFlatByDefault(true); startFlat();
  }, [flatClear]);
  // TASKS.csv #5571 — a thin body that lies level gets a cell height from its thickness at the grade shell's cut-off (E x N as they were, grown to the budget as before);
  // a clearly flat one starts from the flat search above instead
  const levelPlane = matched || flatClear || Number(flatReach) > 0 ? null : modelTrend || planeTrend;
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
  if (estimateSettingsKey(getProjectToken().key) === openedKey) remember.current = { heightsFrom /* #5543 */, vgHeights: vgFromSaved ? vgSent.heights : null, memberMethods /* #3164 */, sourceKey, logValues, symbol, useComposites, compositeLength, minCoverage, domainKey, noCodeAsDomain, capByDomain, padding, cellSize, cellHeight, flatReach, gridMode, originE, originN, originZ, cellAuto: autoCell != null && cellSize === autoCell /* #3684 */, cellTyped: cellTyped.current /* #3706 */, heightAuto: autoHeight != null && cellHeight === autoHeight, heightTyped: heightTyped.current /* #5571 */, method, vgModel, vgNugget, vgSill, vgRange, drift /* #4964 */, searchRadius, searchTyped: searchTouched.current /* #3684 */, minSamples, minHoles, materialHoles, maxSamples, maxPerHole, hgMin, hgFactor, capValue, capAuto, includeQAQC, restrictToDomain, classifySupport, shellId, belowGround, setOthers: setPicked /* #3014 */, vgFrom, handoffSeq: handoffTaken.current /* #4120 */ };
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
    if (!bounds) { setError(tr("No loaded collar has a length or survey, so the grid has no depth: import them first.")); return; }
    // TASKS.csv #5543 — what heights from a surface cannot be combined with
    if (heights.on) {
      const no = heights.gone ? tr("That surface is gone. Choose again.") : modelTrend ? tr("Heights need no structural trend: clear it.")
        : method === "ok" && vgFromSaved && !(vgSent.heights && vgSent.heights.from === heightsFrom && vgSent.heights.print === heights.print) ? tr("This variogram was not made below \"{name}\": clear it.", { name: heights.name }) : null;
      if (no) { setError(no); setProgress(null); return; }
    }
    if (!uns.ready) { setError(tr("Choose how the unsampled metres inside the sampled holes are read (and, for barren, type their value) before running.")); setProgress(null); return; } // #2417
    setRunning(true);
    const job = startProjectJob ? startProjectJob({ label: `${symbol} estimate`, cancel: () => abortRef.current?.abort() }) : noJob(); // TASKS.csv #3953 — after the early stops above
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
        await new Promise((r) => setTimeout(r, 0)); // TASKS.csv #3060 — compositing, placing the points and the unsampled metres were one ~1 s task: the window paints between them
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
          shellInfo = { name: sh.name, samplesInside: points.length, samplesOutside: before - points.length };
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
        await new Promise((r) => setTimeout(r, 0)); // #3060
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
        await new Promise((r) => setTimeout(r, 0)); // #3060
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
          let r = { inShell, name: shellInfo?.name, own: false };
          const own = ownShellFor(volumeShells, el, { auto: gradeLimit, primaryId: shellId });
          const sh = own ? (volumeShells || []).find((v) => v.id === own.id) : null;
          if (sh && (await validateSolidAsync(sh.positions, sh.indices)).selfIntersectingPairs === 0) { const q = buildMeshQuery(sh.positions, sh.indices); r = { inShell: (p) => isPointInsideMesh(q, p), name: sh.name, own: true }; }
          memberShells.set(el, r);
          return r;
        };
        for (const el of others) {
          const u = elementUnits[el] || "ppm";
          const unsM = resolveUnsampled("estimate", { assays: srcAssays, collars: runCollars, symbol: el, unit: u, elementUnits, logCtx: { layers, customLayers } });
          const fm = unsM.apply(srcAssays), rows = fm.assays;
          const mCapN = Number(memberCapOf(el)), mCap = mCapN > 0 ? mCapN : null; // #3271
          const iv = useComposites ? await compositeDownholeSliced(rows, el, u, elementUnits, { length: compositeLength, minCoverage, capValue: mCap, domainRows: domainRowsSel }, { signal: ac.signal }) /* #3105 */ : rawSampleIntervals(rows, el, u, elementUnits, { capValue: mCap }).intervals;
          let mp = (await samplePointsSliced(iv, collars, survey, desurveyHole, desurveyMethod, { signal: ac.signal })).points; // #3111
          const msh = inShell ? await shellOfMember(el) : null, mAll = mp.length; let mBare = 0; // #3802
          if (msh) mp = mp.filter((q) => msh.inShell(q));
          if (onHeights) { const h = onHeights.member(mp); mp = h.points; mBare = h.none + h.many; } // #5543
          prep.push({ el, u, unsM, fm, rows, mCap, mp, mUns: mp.length ? unsampledPointsFor(rows, el, u) : [], msh, mBare, mOutside: mAll - mp.length - mBare });
        }
        // TASKS.csv #4852 — no radius: every sample, the members' too, in the search frame. The high-grade share stays a share of the typed radius, or of the diagonal
        const reachM = searchRadius > 0 ? searchRadius : unlimitedReach([estPts, ...prep.map((q) => q.mp)], bounds, trendOpts);
        baseOpts.searchRadius = reachM;
        const highGradeRadiusM = highGrade ? highGrade.factor * (searchRadius > 0 ? searchRadius : gridDiagonal) : null;
        const samePoints = (a, b) => a.length === b.length && a.every((q, i) => { const r = b[i]; return q.hole_id === r.hole_id && q.x === r.x && q.y === r.y && q.z === r.z && (q.length ?? null) === (r.length ?? null) && (q.domain ?? null) === (r.domain ?? null); });
        const sharedIdx = prep.map((q, k) => (q.mp.length && sharesPrimarySearch(memberMethodOf(q.el), method, !!logInfo) /* #3164 */ && samePoints(q.mp, estPts) && !highGrade ? k : -1)).filter((k) => k >= 0);
        const sharedValues = sharedIdx.length ? sharedIdx.map((k) => Float64Array.from(prep[k].mp, (q) => q.value)) : null;
        const wholePass = !!inShell && !!gradeShell; // #5613 — a limited run also says the volume with no limit
        const share = 1 / (1 + others.length - sharedIdx.length + (wholePass ? 1 : 0)); // #3014 — the primary's part of the progress bar (#3163: shared members take none)
        setStage(others.length ? symbol : null);
        const est = await runEstimation("block", estPts, {
          ...baseOpts,
          ...(method === "ok" && !weakFitAccepted.current ? { askOnWeakFit: true } : {}), // #3273 — a weak automatic fit asks first
          ...(method === "ok" ? { variogram: { model: vgModel, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) } } : {}), // #709
          ...(method === "ok" && drift !== "none" ? { drift } : {}), // #4964
          ...(unsPts.length ? { unsampledPoints: unsPts } : {}), // #2596
          ...(logFills.length ? { logShare: true } : {}), // #2721
          ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}), // #3816 — the primary's own search only: a member's grades are another element's, and it then runs its own search
          ...(sharedValues ? { members: { values: sharedValues, unsampled: sharedIdx.map((k) => prep[k].mUns) } } : {}), // #3163
          carry: true, ...(carryInside ? { carryInside } : {}), // #3784
        }, { onProgress: (f) => setProgress(share * (method === "nn" ? f : 0.8 * f)), signal: ac.signal });
        // #3163 — what the shared members take from this run, before the primary's trims touch it
        const sharedRun = sharedValues ? { cells: est.memberCells, supportCounts: est.supportCounts, dominated: est.dominatedCells, mlsCounts: est.mlsCounts } : null;
        // TASKS.csv #1051 — a nearest-neighbour model over the same grid, search, domains and trend (one sample per block,
        // so it is cheap): its mean over the same blocks is the declustered mean the estimate is checked against
        const nnOpts = { // #3271 — shared with the set's members' own checks
          bounds, cellSize: cell3, maxBlocks: blockBudget, method: "nn", searchRadius: reachM,
          minSamples: 1, maxSamples: 1, minHoles: 1, restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain /* #2541 */,
          ...(trendOpts ? { trend: trendOpts } : {}), ...(onHeights ? { ...onHeights.opts, maxBlocks: baseOpts.maxBlocks } : {}), // #5543
        };
        const nnEst = method === "nn" ? est : await runEstimation("block", estPts, { ...nnOpts, ...(sharedValues ? { members: { values: sharedValues } } : {}) /* #3163 */ }, { onProgress: (f) => setProgress(share * (0.8 + 0.2 * f)), signal: ac.signal, checkOnly: true /* #3060 — only joined against the estimate: kept as columns */ });
        // TASKS.csv #5613 — the same settings over the whole grid with every sample, values only: what the limit takes away
        let whole = null;
        if (wholePass) {
          try {
            const placed = heights.on ? heights.place(beforeShell, wholeBounds, cell3) : null, all = placed?.points || beforeShell;
            const pts = logValues ? logPoints(all).points : all;
            const { supportRef: _unused, carry: _c, ...plain } = baseOpts;
            const r = await runEstimation("block", pts, {
              ...plain, ...(placed?.opts || {}), bounds: wholeBounds, support: false, searchRadius: searchRadius > 0 ? searchRadius : unlimitedReach([pts], wholeBounds, trendOpts),
              ...(method === "ok" ? { variogram: { model: vgModel, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) }, ...(drift !== "none" ? { drift } : {}) } : {}),
              ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}),
            }, { onProgress: (f) => setProgress(share * (1 + f)), signal: ac.signal, checkOnly: true });
            whole = r.checkColumns;
            if (logValues) for (let i = 0; i < whole.n; i++) whole.value[i] = unlogValue(whole.value[i]);
          } catch (err) { if (err.cancelled) throw err; } // e.g. over the block budget at this cell size: the result says it was not computed
        }
        if (logInfo) { for (const c of est.cells) c.value = unlogValue(c.value); if (nnEst !== est) { const v = nnEst.checkColumns.value; for (let i = 0; i < v.length; i++) v[i] = unlogValue(v[i]); } } // #1741 — back to data units
        // TASKS.csv #404 — the parameters are captured AT RUN TIME (the form can be edited before
        // "Add to project"), and travel with the block model into the project file.
        let outsideArea = 0; // #1570 — set below when a design-string area drops blocks; params read it, so it is declared first
        const params = {
          holeIds: [...new Set(points.map((p) => p.hole_id))], // TASKS.csv #3595 — the holes the estimate used: the grade-tonnage table's SG mean is theirs
          tool: "Grade estimation", ...(sourceData ? {} : { assayStamp: assayStamp(assaysProp) }) /* #3686 — the assays it read (a log source is not the assays) */, element: symbol, method, samplesFrom: samplesFrom === "checked" && checkedHoleIds?.size ? `holes checked in the Holes list (${checkedCount} of ${collars.length})` : "every hole", /* #2544 */ cellSizeM: matched || cell3.dz !== cell3.dx ? [cell3.dx, cell3.dy, cell3.dz] : cellSize, paddingM: padding, // #2423: the #2544 note had commented out cellSizeM and paddingM
          ...(lattice ? { gridOrigin: [lattice.ox, lattice.oy, lattice.oz], gridMatched: matched ? matched.m.name : "typed origin" } : {}), // #724
          gridFrom: shellBox ? `box of the restricting solid "${shellBox.name}" within the drilling` : areaString ? `inside the closed design string "${areaString.name}" (${outsideArea} block(s) outside it dropped)` : gridMode === "checked" && checkedBounds ? `desurveyed traces of the ${checkedBounds.holes} checked hole(s)` : traceBounds ? `desurveyed traces of ${traceBounds.holes} assayed hole(s)` : "collar box (no hole could be desurveyed)", // #521; #1570
          searchRadiusM: searchRadius > 0 ? searchRadius : Math.round(reachM), searchRadiusWasUnlimited: !(searchRadius > 0), ...(supportRef > 0 ? { supportScoredAgainstM: Math.round(supportRef) } : {}), // #1411
          minSamples, maxSamples, minHoles, maxSamplesPerHole: maxPerHole || null,
          ...(highGrade ? { highGradeSearch: { atOrAbove: highGrade.min, unit, withinFractionOfRadius: highGrade.factor, radiusM: Math.round(highGradeRadiusM) } } : {}), // #3816
          // TASKS.csv #3255 — the record says whether #1573's 5 % rule was on (two models differing only in it had identical parameters)
          ...(minHoles > 1 ? { secondHoleRule: materialHoles ? "a second hole counts when it carries at least 5 % of the inverse-distance weight, except for a block within a cell of its nearest composite (there every hole in reach counts)" : "every hole in reach counts" } : {}),
          searchTrend: trend ? { name: trend.name, dip: trend.dip, dipAzimuth: trend.dipAzimuth, pitch: trend.pitch, ratios: trend.ratios, ellipsoidM: [1, trend.ratios.int / trend.ratios.max, trend.ratios.min / trend.ratios.max].map((f) => Math.round(f * reachM)) } : null, // #650
          // TASKS.csv #3679 — the plane the search followed, fitted at run time to these samples
          ...(planeFit?.drilling?.drilling && !modelTrend ? { searchPlaneRejected: `the plane of the ${planeFit.n} samples at or above ${planeFit.cutoff.value} ${unit} (${Math.round(planeFit.rejected.dip)}° towards ${Math.round(planeFit.rejected.dipAzimuth)}°) is the shape of the drilling: all ${planeFit.drilling.all.n} samples lie ${Math.round(planeFit.drilling.angleDeg)}° from it, ${planeFit.drilling.within} of ${planeFit.drilling.holes} holes within 30° of it; searched with the sphere` } : {}), // #3782
          ...(planeTrend ? { searchPlane: { fittedTo: `${planeFit.n} ${symbol} samples at or above ${planeFit.cutoff.value} ${unit} from ${planeFit.holes} holes`, cutoffFrom: planeFit.cutoff.from === "shell" ? `the grade shell "${planeFit.cutoff.name}"` : "the samples' 90th percentile", ...(sphereFromSpacing ? { sphereOfTheSameVolumeM: sphereFromSpacing } : {}) } } : {}),
          composited: useComposites && !compositingSkipped, compositeLengthM: useComposites && !compositingSkipped ? compositeLength : null, minCoverage: useComposites && !compositingSkipped ? minCoverage : null,
          ...(compositingSkipped ? { compositingSkipped: `the readings are ${Math.round(compositingSkipped.medianM * 100) / 100} m long (median), under a quarter of the ${compositeLength} m composites: each reading estimated as a sample of its own` } : {}), // #3269
          ...(coverageStats.leftOut > 0 ? { readingsUnderCoverage: `${coverageStats.leftOut} of ${coverageStats.readings} readings in no composite with at least ${Math.round(minCoverage * 100)} % coverage` } : {}), // #3269
          capValue: Number.isFinite(cap) ? cap : null, capAudit: cap != null ? capAudit(srcAssays, symbol, unit, elementUnits, cap) : null, includeQAQC, // capAudit: #533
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
        if (est.variogram) { params.variogram = { ...est.variogram, frame: (trend ? `in the trend "${trend.name}" frame: the range is along its major axis` : "isotropic") + (onHeights ? `, heights from "${heights.name}"${vgNugget !== "" && vgSill !== "" && vgRange !== "" && !vgFromSaved ? " (typed: not checked against them)" : ""}` : "") }; params.krigingBlocks = est.okCounts; } // #709
        if (est.dominatedCells) params.effectivelyOneHoleBlocks = est.dominatedCells; // #676 — 2+ holes, one with >= 95 % of the weight
        if (est.piercedBlocks) params.drilledBlocks = { blocks: est.piercedBlocks.blocks, estimated: est.piercedBlocks.estimated, holes: est.piercedBlocks.holes, holesWithNone: est.piercedBlocks.holesEmpty.length }; // #3255
        est.blocksBeforeTrims = est.cells.length; // #2106
        if (inShell) { // #517
          const before = est.cells.length;
          est.cells = await filterSliced(est.cells, (c) => inShell(c), { signal: ac.signal }); // #3791 — in slices: one pass of the solid's inside test froze the window ~0.8 s
          est.blocksSkipped += before - est.cells.length; est.blocksEstimated = est.cells.length;
          params.restrictedToVolume = `${shellInfo.name}: ${shellInfo.samplesInside} sample(s) inside used, ${shellInfo.samplesOutside} outside left out; ${before - est.cells.length} block(s) outside it dropped`;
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
          est.blocksSkipped += outsideArea; est.blocksEstimated = est.cells.length;
          est.cutOutsideArea = outsideArea;
        }
        await new Promise((r) => setTimeout(r, 0)); // TASKS.csv #3060 — the ground cut (a terrain lookup per block) is a task of its own
        // TASKS.csv #3589 (Macpass Tom West: 195 drilled blocks dropped as 'above the ground' by the collar surface through the adit's collars) —
        // the collar surface, an estimate of the ground, is raised over the samples above it as the grade shell's is (#3580, lib/groundNotBelowSamples.js):
        // the block that holds one is not taken for air, unless its centre is above that hole's own collar (#5520). A terrain is not changed.
        const cutGround = groundAt && cutAtGround ? (groundSource === "collars" ? (await import("../lib/groundNotBelowSamples.js")).groundNotBelowSamples(groundAt, allPoints /* #5543: those without a height too */, { reachM: Math.max(cell3.dx, cell3.dy), marginM: cell3.dz / 2, collars }).at : groundAt) : null;
        if (cutGround) { // cutAtGround: #2217
          const before = est.cells.length;
          est.cells = est.cells.filter((c) => { const g = cutGround(c.x, c.y); return !(Number.isFinite(g) && c.z > g); });
          const cut = before - est.cells.length;
          est.blocksSkipped += cut; est.blocksEstimated = est.cells.length;
          params.cutAtTerrain = groundSource === "collars" ? `${cut} block(s) whose centre is above the ground interpolated between the collars dropped (no terrain)${collarGroundRecord(levelCollars, survey)}` /* #2584; #3653: the collars and checks the dialog's note and the cut use */ : `${cut} block(s) whose centre is above the terrain dropped`; // #1616
          params.groundFrom = groundSource || "terrain";
          // TASKS.csv #5520 — the blocks kept above the collar surface, round samples that lie above it
          est.keptAboveGround = cutGround === groundAt ? 0 : est.cells.reduce((n, c) => n + (c.z > groundAt(c.x, c.y) ? 1 : 0), 0);
          if (est.keptAboveGround) params.keptAboveCollarSurface = est.keptAboveGround;
          est.cutAboveGround = cut;
        }
        if (onHeights) { // TASKS.csv #5543 — with the run's own limits, so the share is of what this model would hold
          const inside = areaString ? areaString.vertices.map((q) => ({ x: q[0], y: q[1] })) : null;
          params.heightsFrom = await onHeights.record(allPoints, { searchRadius: reachM, trend: trendOpts }, (c) => (!inShell || inShell(c)) && (!inside || pointInPolygon(c.x, c.y, inside)) && !(cutGround && c.z > cutGround(c.x, c.y)));
        }
        // TASKS.csv #5613 — the volumes at or above the grade shell's cut-off, and how far from any sample an unlimited one reaches
        let volumes = null;
        {
          const cutoff = gradeShell?.cutoff, spacingM = searchFrom?.medianM;
          if (gradeShell && inShell) {
            const poly = areaString ? areaString.vertices.map((q) => ({ x: q[0], y: q[1] })) : null;
            const keepWhole = (x, y, z) => (!poly || pointInPolygon(x, y, poly)) && !(cutGround && z > cutGround(x, y));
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
          const far = inShell ? null : farShare(est.cells, beforeShell, spacingM, gradeShell ? cutoff : -Infinity);
          if (far != null) volumes = { ...volumes, farShare: far, spacingM };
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
        await new Promise((r) => setTimeout(r, 0)); // TASKS.csv #2547 — the checks after the worker answers run as separate tasks, so the window paints between them
        est.topUnsupported = topCompositesWithoutBlocks(points, est.cells, Math.max(cell3.dx, cell3.dy, cell3.dz), { bounds }); // #2418: the real cell; bounds: #2456
        { let all = 0, out = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; if (c.beyond) out += m; } est.beyondShare = all > 0 ? out / all : 0; } // #2417 — metal share above / below every informing sample
        { let all = 0, near = 0, nb = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; if (c.nearUnsampled) { near += m; nb++; } } est.nearUnsampledShare = all > 0 ? near / all : 0; est.nearUnsampledCount = nb; } // #2596 — the kept blocks
        if (logFills.length) { let all = 0, lg = 0; for (const c of est.cells) { const m = Math.max(0, c.value) * c.dx * c.dy * c.dz; all += m; lg += m * (c.fromLog || 0); } est.fromLogShare = all > 0 ? lg / all : 0; } // #2721
        await new Promise((r) => setTimeout(r, 0)); // #2547
        est.belowDrilling = belowDrilling(est.cells, points, Number(searchRadius) || 0); // TASKS.csv #2546
        // TASKS.csv #3060 — the check against the NN model and the first swath (Easting) worked out here, a task each, so the result's first
        // render reads them (lib/estimateCheck.js keeps them) instead of joining every block inside it
        const nnCheck = method === "nn" ? est.cells : nnEst.checkColumns;
        await new Promise((r) => setTimeout(r, 0));
        // TASKS.csv #3784 — what qualifies the tonnage, kept on the model for Grade-tonnage: the check against the NN model, the composites' grades,
        // and how few composites carry the metal (project data: English)
        { const ck = estimateCheck(est.cells, nnCheck, points);
          if (ck?.estimate?.mean != null && ck.nn?.mean != null) params.estimateCheck = { estimateMean: +ck.estimate.mean.toPrecision(4), nearestNeighbourMean: +ck.nn.mean.toPrecision(4), departPct: ck.departPct != null ? +ck.departPct.toFixed(1) : null, blocks: ck.estimate.n };
          const q = gradeQuantiles(estPts); if (q) params.compositeGrades = { quantiles: q, n: estPts.length, note: "length-weighted grades of the composites that informed the estimate, at 200 evenly spaced shares" };
          const mc = est.carry ? metalCarriers(est.carry) : null; if (mc) params.metalCarriers = { ...mc, composites: estPts.length, ...(carryInside ? { inside: shellInfo?.name } : {}) }; }
        await new Promise((r) => setTimeout(r, 0)); swath(est.cells, nnCheck, points, "x");
        await new Promise((r) => setTimeout(r, 0)); 
        // TASKS.csv #3014 — the set's other elements: the same grid (bounds, cell size and budget: the same lattice), search, trend and domain
        // rule. Each is composited on its own (a sample missing the element is left out for it), takes the unsampled-metres choice saved for it
        // here (else left out), its own top cut (#3271: its P99 when its CV is over 150 %, as shown and edited in the dialog), and kriging fits
        // its own variogram; then the primary's trims. #3271 — and its own check against a nearest-neighbour pass on the same grid.
        const members = [];
        const inArea = areaString ? ((pts) => (x, y) => pointInPolygon(x, y, pts))(areaString.vertices.map((q) => ({ x: q[0], y: q[1] }))) : null;
        let ownRuns = 0; // #3163 — members run on their own so far (the progress bar's steps)
        for (let k = 0; k < others.length; k++) {
          const { el, u, unsM, fm, mCap, mp, mUns, msh, mBare /* #5543 */, mOutside } = prep[k]; // #3163 — composited and placed before the primary's run; msh: its restricting solid (#3802)
          setStage(el);
          await new Promise((r) => setTimeout(r, 0));
          if (!mp.length) { members.push({ ...memberSummary(el, u, [], 0), cells: [], cap: mCap }); continue; }
          const j = sharedIdx.indexOf(k); // #3163 — estimated in the primary's search
          const mMethod = memberMethodOf(el); // #3164 — its own method, or the primary's
          let me;
          if (j >= 0) me = { cells: sharedRun.cells[j], supportCounts: sharedRun.supportCounts, dominatedCells: sharedRun.dominated, mlsCounts: sharedRun.mlsCounts };
          else {
            try {
              me = await runEstimation("block", mp, { ...baseOpts, method: mMethod /* #3164 */, ...(mMethod === "ok" ? { variogram: { model: vgModel } } : {}), ...(mMethod === "ok" && !weakOkMembers.current.has(el) ? { askOnWeakFit: true } : {}) /* #4857 */, ...(mUns.length ? { unsampledPoints: mUns } : {}) }, { onProgress: (f) => setProgress(share * (1 + ownRuns + f)), signal: ac.signal });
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
          await new Promise((r) => setTimeout(r, 0));
          const mCheck = t.cells.length ? estimateCheck(t.cells, mNn ? mNn.checkColumns : t.cells, mp) : null;
          const mAudit = mCap != null ? capAudit(srcAssays, el, u, elementUnits, mCap) : null;
          let supportCounts = me.supportCounts, dominated = me.dominatedCells;
          if (t.dropped) { const rt = retallyKeptCells(t.cells, { method: mMethod /* #3164 */, supportCounts, dropUnsupported: !!inShell }); if (rt.supportCounts) supportCounts = rt.supportCounts; dominated = rt.dominatedCells; }
          const mParams = { ...params };
          for (const key of MEMBER_OWN_KEYS) delete mParams[key];
          Object.assign(mParams, {
            element: el, unit: u, method: mMethod /* #3164 */, capValue: mCap, capUnit: mCap != null ? u : null, ...(mAudit ? { capAudit: mAudit } : {}), samplePoints: mp.length, ...unsM.params(fm), unsampledDrillPoints: mUns.length, ...limitRecord(el) /* #5582 */, // cap: #3271
            ...(me.variogram ? { variogram: { ...me.variogram, frame: params.variogram?.frame || (trend ? `in the trend "${trend.name}" frame: the range is along its major axis` : "isotropic") /* #3164: a kriged member of a non-kriged run */ }, krigingBlocks: me.okCounts } : {}), ...(me.mlsCounts ? { mlsBlocks: me.mlsCounts } : {}),
            ...(dominated ? { effectivelyOneHoleBlocks: dominated } : {}),
            ...(params.heightsFrom ? { heightsFrom: { ...params.heightsFrom, samples: mp.length + mBare, samplesLeftOut: mBare, samplesUnderAFold: 0 } } : {}), // #5543
            ...(msh?.own ? { restrictedToVolume: `${msh.name}: ${mp.length} sample(s) inside used, ${mOutside} outside left out; ${t.dropped} block(s) dropped by the restricting solid, the area string or the ground`, restrictedToVolumeName: msh.name } : {}), // #3802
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
        if (withBlocks.length) { const set = setRecord(newSetId(), symbol, withBlocks.map((m) => m.element)); params.set = set; for (const m of withBlocks) { m.params.set = set; if (!m.params.holeIds) m.params.holeIds = params.holeIds; /* #3595 */ } }
        // TASKS.csv #4963 — the hole-out check runs on this run's composites and settings (its fitted variogram, not a refit)
        const cvRun = { points: estPts, opts: { ...baseOpts, ...(method === "ok" ? { variogram: est.variogram || { model: vgModel }, ...(est.drift ? { drift } : {}) /* #4964 */ } : {}), ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGradeRadiusM } } : {}), ...(logInfo ? { log10: true } : {}) /* #5382 */ }, back: logInfo ? unlogValue : null };
        setResult({ ...est, params, members, volumes /* #5613 */, nnCells: nnCheck /* #3060 */, checkPoints: points, cvRun, compositingSkipped, coverageLeftOut: coverageStats.leftOut > 0 ? { leftOut: coverageStats.leftOut, readings: coverageStats.readings, minCoverage } : null /* #3269 */, samplePointCount: points.length, noCodeComposites: domainKey ? points.filter((p) => p.domain == null).length : 0 /* #2541 */, droppedCount: dropped, clampedCount: clamped, beyondTraceCount: beyondTrace, rawStats, intervalCount: intervals.length });
        setResultSig(runSig.current);
        setAdded(false); setAddedSupport(false); setAddedKv(false); // a fresh run invalidates every "Added ✓" state
      } catch (e) {
        if (e.weakFit) setWeakFitAsk(e.weakFit); // #3273 — asked below the Run button, not an error
        else setError(e.cancelled ? tr("Estimation cancelled.") : describeError(runFailure(tr("Estimation failed."), e)));
      }
      abortRef.current = null; setProgress(null); setStage(null);
      setRunning(false);
      job.end(); // TASKS.csv #3953
    }, 40);
  };

  useEffect(() => { if (rerun) run(); }, [rerun]); // #3273 — a choice in the weak-fit question runs again with it (run reads the new method)
  const [added, setAdded] = useState(false);
  const [gtOpen, setGtOpen] = useState(false); // TASKS.csv #1577
  const [addedSupport, setAddedSupport] = useState(false); // TASKS.csv #92
  // TASKS.csv #92 — same cells, `value` swapped for the 0–1 Data Support Index. Named explicitly so it
  // can never be mistaken for a grade model or for a statistical confidence surface once it is sitting
  // in the project's model list months later.
  // TASKS.csv #1737 (review #1645, Copley) — a result is named from ITS settings, not the dialog's current ones: a capped Cu IDW2 result was
  // added as "Au estimate (ok, 20.5m)" after the form had been changed
  const resultName = () => {
    const p = result?.params || {};
    const c = Array.isArray(p.cellSizeM) ? (p.cellSizeM.every((v) => v === p.cellSizeM[0]) ? p.cellSizeM[0] : p.cellSizeM.join("×")) : p.cellSizeM;
    const r = p.searchRadiusM > 0 && !p.searchRadiusWasUnlimited ? `, r${Math.round(p.searchRadiusM)}m` : searchRadius > 0 ? `, r${Math.round(searchRadius)}m` : ""; // #1752 — estimates at different radii get different names
    const tr3 = trendRatioText(p.searchTrend || p.anisotropy), a = tr3 ? `, ${tr3}` : ""; // #2423 — estimates under different trends get different names
    // TASKS.csv #2069 (review #2013, Woodjam) — a restricted estimate and the whole-grid one had the same name; so did one from the checked holes
    const chk = /^holes checked in the Holes list \((\d+) of/.exec(p.samplesFrom || ""), w = p.restrictedToVolumeName ? `, in ${p.restrictedToVolumeName}` : "", h = chk ? `, ${chk[1]} checked holes` : "";
    const dn = domainNameSuffix(p); // #3014 — a hard-boundary estimate says so: ", by Lithology"
    return modelName.trim() || (p.element ? `${p.element} estimate (${p.method}, ${c}m${r}${a}${w}${h}${dn})` : `${symbol} estimate (${method}, ${cellLabel}m${r}${a})`);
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
  const addToProject = () => {
    if (!result || !result.cells.length || !resultIsHere()) return; // #3953
    const name = resultName(); // #1737
    const set = result.params?.set; // #3014 — the set's models are added together, each named for its element and the set
    const p0 = result.params?.element || symbol, typed = !!modelName.trim();
    // TASKS.csv #3596 — one model of a grid shown at a time: the others on the same blocks are hidden (a density or calculated model drew over Zn)
    for (const m of visibleOnLattice(voxelModels, result.cells, { latticeOf: blockModelLattice, sameLattice })) updateVoxelModel?.(m.id, { visible: false });
    onAddModel({ name: set ? memberName(name, p0, p0, set, typed) : name, source: `estimate-${method}`, cells: result.cells, ...drawn(result.cells, sourceKey === "assay" ? p0 : null, result.params), params: result.params }); // params: TASKS.csv #404
    // TASKS.csv #3286 (5) — the set's other elements are added hidden: all shown, they share the blocks and each row warned 'the two colour each other's blocks'
    if (set) for (const m of result.members || []) if (m.cells.length) onAddModel({ name: ((nm, mine, prim) => (mine && prim && mine !== prim ? nm.split(prim).join(mine) : nm))(memberName(name, p0, m.element, set, typed, m.method, result.params?.method), m.params?.restrictedToVolumeName, result.params?.restrictedToVolumeName) /* #3164; #3802 — the member's own shell named, not the primary's */, source: `estimate-${m.method || method}` /* #3164 */, cells: m.cells, ...drawn(m.cells, sourceKey === "assay" ? m.element : null, m.params) /* #3596 */, params: m.params, visible: false });
    setAdded(true);
  };
  // TASKS.csv #3932 batch 3 — build_grade_estimate (only while 'Allow AI apps to make changes' is on): this dialog's own element, defaults, Run and Add to project
  useMcpEstimate(() => ({ symbols, symbol, setSymbol, sourceKey, setSourceKey, run, running, result, error, weakFitAsk, overLimit, reachPending, bounds, unsReady: uns.ready, blockBudget, cellLabel, searchRadius, addToProject, resultName, voxelIds: () => (voxelModels || []).map((v) => v.id) }));

  // TASKS.csv #4073 — the dialog as steps on the shared StepDialog (Data, Search, Blocks, Run): each step holds its main answers, every other setting is in its Fine-tune fold,
  // the method notes are in Help, and the one gold primary is Run, then Add as block model. The JSX of every field is the one it was; it only moved.
  const [stepAt, setStepAt] = useState(0);
  // TASKS.csv #5290 — the Search step's preview: one plan level (the slab with the most samples) estimated with the search being set, in the estimation
  // worker, 250 ms after the last change; a newer change aborts it (lib/previewJob.js). Approximate: the run's unsampled-metre fills, restricting solid,
  // set members and checks are left out, and the level's cell is coarsened to 20,000 nodes at most. It writes nothing: Run still computes the model.
  const pvPoints = useRef({ key: null, points: null }); // the composites placed in 3D, kept while the data settings stay
  const pvData = useRef({ of: null, seq: 0 }); // the data arrays by identity: a floor mode or a QC choice makes a new srcAssays of the same length
  if (pvData.current.of?.[0] !== srcAssays || pvData.current.of?.[1] !== collars || pvData.current.of?.[2] !== survey || pvData.current.of?.[3] !== domainRowsSel) pvData.current = { of: [srcAssays, collars, survey, domainRowsSel], seq: pvData.current.seq + 1 };
  const pvPointsKey = JSON.stringify([symbol, unit, useComposites, compositeLength, minCoverage, capValue, logValues, pvData.current.seq, desurveyMethod]);
  const pvKey = bounds && collars.length && symbol ? JSON.stringify([pvPointsKey, method, vgModel, vgNugget, vgSill, vgRange, drift, searchRadius, minSamples, maxSamples, maxPerHole, minHoles, materialHoles, restrictToDomain, noCodeAsDomain, trend ?? null, highGrade, bounds, cell3, heightsFrom && heights.print /* #5543 */]) : null;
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
    const reachM = searchRadius > 0 ? searchRadius : unlimitedReach([pts], bounds, trendOpts);
    const g = await runEstimation("dense", onHeights ? onHeights.points : pts, { ...onHeights?.opts,
      bounds: level.bounds, cellSize: level.cell, method, searchRadius: reachM, minSamples, maxSamples, maxPerHole, minHoles, materialHoles,
      restrictToDomain: restrictToDomain && !!domainKey, noCodeAsDomain: restrictToDomain && !!domainKey && noCodeAsDomain, ...(trendOpts ? { trend: trendOpts } : {}),
      ...(method === "ok" ? { variogram: { model: vgModel, ...(vgNugget !== "" && vgSill !== "" && vgRange !== "" ? { nugget: Number(vgNugget), sill: Number(vgSill), range: Number(vgRange) } : {}) } } : {}),
      ...(method === "ok" && drift !== "none" ? { drift } : {}),
      ...(highGrade ? { highGrade: { ...highGrade, radiusM: highGrade.factor * reachM } } : {}),
    }, { signal });
    return { raster: { x0: level.bounds.xmin, y0: level.bounds.ymin, dx: level.cell.dx, dy: level.cell.dy, nx: g.nx, ny: g.ny, values: g.values, mode: "grade", ...(gradeStretch(g.values, { log: logValues ? false : null }) || { lo: 0, hi: 1 }) },
      outline: searchRadius > 0 ? searchOutline(levelCentre(pts, level.bounds), searchRadius, trend || null) : null };
  }, { enabled: stepAt === 1 });
  const col = { display: "flex", flexDirection: "column", gap: 14, width: "100%" };
  const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };
  const runLabel = running ? (stage ? tr("Running {el}… {v}", { el: stage, v: progress != null ? Math.round(progress * 100) + "%" + timeLeft(progress) : "" }) /* #3014 */ : tr("Running… {v}", { v: progress != null ? Math.round(progress * 100) + "%" + timeLeft(progress) : "" })) : result ? (added ? tr("Added ✓") : result.params?.set ? tr("Add the set ({n} block models)", { n: result.params.set.elements.length }) /* #3014 */ : result.supportCounts ? tr("Add as block model ({pct}% interpolated)", { pct: Math.round((100 * surroundedOf(result.supportCounts)) / Math.max(1, result.blocksEstimated)) }) /* #4213 */ : tr("Add as block model")) : tr("Run estimation");
  const canRun = !(!bounds || overLimit || reachPending || running || !symbol || !uns.ready /* #2417 */ || metresBlock(project) /* #5340 */);
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
<div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 2 }}>{tr("Nearest-neighbour, inverse-distance, moving-least-squares or ordinary-kriging interpolation from composited assays. {collars} holes, {assays} raw intervals loaded.", { collars: collars.length, assays: assays.length })}{" "}{tr("{h} of the holes have {symbol} values{v}.", { h: assayedHoles.size, symbol, v: !includeQAQC && qaqcExcludedCount ? tr("; {q} QC sample(s) left out", { q: qaqcExcludedCount }) : "" })}{/* #2062 */}</div>
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.5 }}>{tr("Nearest neighbour, inverse distance and moving least squares are complete estimation methods; ordinary kriging weights the composites by a variogram, and its variance measures the samples' layout, not the grade's uncertainty. A block with no sample in its search radius is left un-estimated.")}{" "}{trend
              ? (trend.local ? <>{tr("The search is flat: {r} m across and {v} m up and down (typed in this dialog), there is", { r: trend.ratios.max, v: trend.ratios.min })}</> /* #2418 */
                : trend === planeTrend ? <>{tr("The search follows the plane of the samples at or above {cutoff} {unit} (an ellipsoid; untick \"Search along the samples' plane\" for a sphere), there is", { cutoff: planeFit.cutoff.value, unit: gradeUnitLabel(symbol, unit) })}</> /* #3679 */
                : <>{tr("The search follows the structural trend \"{name}\" (an ellipsoid; change it in 3D Modelling → Model settings → Structural trends), there is", { name: trend.name })}</>)
              : <>{tr("The search is")}{" "}<strong>{tr("isotropic")}</strong>{" "}{tr("(a plain sphere — choose a trend for block estimation in 3D Modelling → Model settings → Structural trends to make it an ellipsoid), there is")}</>}{" "}{method === "ok" /* #1098 — kriging HAS a variogram */
                ? tr("no declustering and no resource classification. Domains apply only if you select a domain layer and tick \"restrict the interpolation search\"; capping only if you enter a cap. Each is your assumption, not a property of the data.")
                : tr("no declustering, no variogram (the method chosen uses none; ordinary kriging does), and no resource classification. Domains apply only if you select a domain layer and tick \"restrict the interpolation search\"; capping only if you enter a cap. Each is your assumption, not a property of the data.") /* #3286 (8) — said for the method chosen */}</div>
    </details>
  );
  // TASKS.csv #5287 — the short labels of the Advanced fold's changed count (the controls keep their own); a cap counts when one is set
  // (typed, automatic for a skewed element, or per domain), a detection-floor rule when one is not 'keep'
  const adv = { log: tr("log10"), cap: tr("Cap"), floor: tr("Floor"), qc: tr("QC samples"), plane: tr("Plane"), flat: tr("Vertical reach"), minHoles: tr("Min holes"), maxSamples: tr("Max samples/block"), maxPerHole: tr("Max samples/hole"), hgMin: tr("High grades"), below: tr("Ground"), shell: tr("Volume"), support: tr("Data support"), budget: tr("Budget") };
  const capOn = (Number.isFinite(capValue) && capValue > 0) || Object.values(capByDomain || {}).some((v) => Number(v) > 0), floorOn = Object.values(floorModes).some((f) => f?.mode && f.mode !== "keep");
  const changedOnce = (pairs) => [...new Set(changedOf(pairs))];
  const steps = [
    { key: "data", label: tr("Data"), primary: { label: tr("Next: search") }, render: () => (
      <div style={col}>
        <div style={row}>
            {numericSources.length > 0 && <label style={fieldLabel} title={tr("Assays, or a numeric downhole log / a numeric field of a custom layer, estimated like a grade")}>{tr("Source")}{/* #1741 */}
              <select value={sourceKey} onChange={(e) => { const k = e.target.value, s = numericSources.find((x) => x.key === k); setSourceKey(k); if (s) setSymbolRaw(s.symbol); else setSymbol(preferredElement((assayElementsProp || []).map((x) => x.symbol), "estimate", lead) || assayElementsProp[0]?.symbol || "Au"); /* #3286 (1) — a log's name is not remembered as the element (setSymbol still saw Assays and overwrote Mn with it), and back on Assays the remembered element returns, as on opening */ setLogValues(!!s?.logScale); setCapValue(NaN); setResult(null); }} style={inp}>
                <option value="assay">{tr("Assays")}</option>
                {numericSources.map((s) => <option key={s.key} value={s.key}>{tr("{label} ({n} readings)", { label: s.label, n: s.n.toLocaleString() })}</option>)}
              </select>
            </label>}
            <label style={fieldLabel}>{tr("Element")}<select value={symbol} onChange={(e) => { switchElement(e.target.value); setCapValue(NaN); setResult(null); }} style={inp}>{/* #1736 — a cap belongs to its element; #4216 — and a variogram */}
                {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s] || "ppm")})</option>)}{/* #2429 — g/t for gold, as the cap field */}
              </select>
            </label>
            {/* TASKS.csv #3014 — other elements estimated in the same run and added with it as a set */}
            {sourceKey === "assay" && setChoices(symbols, symbol).length > 0 && (
              <details style={{ fontSize: "var(--font-size-sm)", paddingBottom: 6 }} open={others.length > 0}>
                <summary style={{ cursor: "pointer" }} title={tr("Estimates other elements in the same run, on the same blocks, search and domain rule, as a set of block models, each with its own top cut (below). A typed variogram is for {symbol} only; each other element's unsampled metres follow your last choice for it, else left out.", { symbol }) /* #3271 */}>{others.length ? tr("Also estimate: {list}", { list: others.join(", ") }) : tr("Also estimate other elements…")}</summary>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginTop: 4, maxWidth: 520 }}>
                  {setChoices(symbols, symbol).map((s) => {
                    const on = others.includes(s), full = !on && others.length >= MAX_SET_ELEMENTS - 1;
                    return <label key={s} style={{ display: "inline-flex", alignItems: "center", gap: 4, color: full ? "var(--color-text-muted)" : undefined }}>
                      <input type="checkbox" checked={on} disabled={full} onChange={(e) => { const want = new Set(setPicked); if (e.target.checked) want.add(s); else want.delete(s); setSetPicked([...want]); setResult(null); }} />{s}
                    </label>;
                  })}
                </div>
                {others.length >= MAX_SET_ELEMENTS - 1 && <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{tr("Up to {n} elements in one run.", { n: MAX_SET_ELEMENTS })}</div>}
                {others.length > 0 && ( /* TASKS.csv #3271 — each other element's top cut, by the rule a run on it alone would use */
                  <table style={{ marginTop: 6, borderCollapse: "collapse" }} aria-label={tr("Top cut of the other elements")}>
                    <thead><tr><th style={{ textAlign: "start", paddingInlineEnd: 10 }}>{tr("Element")}</th><th style={{ textAlign: "start", paddingInlineEnd: 10 }} title={tr("Each element can have its own method on the same blocks, search and domain rule. With the main element's method, it shares that element's neighbour search.")}>{tr("Method")}</th><th style={{ textAlign: "start", paddingInlineEnd: 10 }} title={tr("Coefficient of variation of the assays (standard deviation / mean)")}>{tr("CV")}</th><th style={{ textAlign: "start", paddingInlineEnd: 10 }}>{tr("Top cut")}</th><th /></tr></thead>
                    <tbody>{others.map((el) => {
                      const pr = memberProposals[el], v = memberCapOf(el), capped = Number(v) > 0, high = pr?.cv > 150;
                      return <tr key={el}>
                        <td style={{ paddingInlineEnd: 10 }}>{el}</td>
                        <td style={{ paddingInlineEnd: 10 }}>{/* TASKS.csv #3164 */}<select value={memberMethods[el] || ""} onChange={(e) => { const x = e.target.value; setMemberMethods((mm) => { const n = { ...mm }; if (x) n[el] = x; else delete n[el]; return n; }); setResult(null); }} aria-label={tr("Method for {el}", { el })} style={{ ...inp, width: "auto" }}>
                          <option value="">{tr("as {el}", { el: symbol })}</option>
                          {ESTIMATION_METHODS.map((mm) => <option key={mm.id} value={mm.id}>{tr(mm.label)}</option>)}
                        </select></td>
                        <td style={{ paddingInlineEnd: 10 }}>{pr?.cv != null ? `${Math.round(pr.cv)} %` : "—"}</td>
                        <td style={{ paddingInlineEnd: 10, whiteSpace: "nowrap" }}><NumberInput min="0" allowEmpty value={v === "" || v == null ? null : v} onChange={(n) => { const x = n == null ? "" : String(n); setMemberCaps((m) => ({ ...m, [el]: x })); setResult(null); }} aria-label={tr("Top cut for {el}", { el })} style={{ ...inp, width: 90 }} /> {gradeUnitLabel(el, elementUnits[el] || "ppm")}</td>
                        <td style={{ color: !capped && high ? "var(--color-warn-text)" : "var(--color-text-muted)" }}>{capped ? (pr?.proposed != null && Number(v) === pr.proposed ? tr("its P99: the CV is over 150 %") : tr("typed")) : high ? tr("not capped, though the CV is over 150 %") : tr("not capped: the CV is 150 % or under")}</td>
                      </tr>;
                    })}</tbody>
                  </table>
                )}
              </details>
            )}
        </div>
          {limitLines.map(([el, text]) => <div key={el} data-lab-limits="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{el}: {text}</div>)}{/* #5582 */}
          <div style={{ padding: 10, background: "#f9fafb", border: "1px solid var(--color-hover-bg)", borderRadius: 6, display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={useComposites} onChange={(e) => setUseComposites(e.target.checked)} />{tr("Composite raw assays first (recommended)")}</label>
            <UnsampledChoice u={uns} selStyle={{ ...inp, width: "auto", padding: "3px 6px" }} />{/* TASKS.csv #2417 / #2542 */}
            {useComposites && <GeochemCompositingNote symbol={symbol} length={compositeLength} minCoverage={minCoverage} cap={capValue} unitLabel={gradeUnitLabel(symbol, unit)}
              onUse={(g) => { setCompositeLength(g.length); setMinCoverage(g.minCoverage); setCapValue(g.cap ?? NaN); setCapAuto(false); capClearedFor.current = g.cap == null ? symbol : null; setResult(null); }} />}{/* TASKS.csv #2224 */}
            {useComposites && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <label style={fieldLabel}>{tr("Composite length (m)")}<NumberInput min="0.1" value={compositeLength} onChange={(n) => setCompositeLength(n)} style={inp} />
                  <CompositeLengthNote assays={srcAssays} symbol={symbol} length={compositeLength} onUse={setCompositeLength} />{/* #2549 */}
                </label>
                {/* TASKS.csv #262 — was hardcoded at 0.5 with no way to tighten it. Same control and
                    wording CompositingModal already exposes. */}
                <label style={fieldLabel} title={tr("The share of a composite that must be assayed for it to be used. It then weighs its assayed length: a half-assayed one counts as half a sample.")}>{tr("Min coverage (%)")}<NumberInput step="1" min="0" max="100" value={Math.round(minCoverage * 100)} onChange={(n) => setMinCoverage(n / 100)} style={inp} />
                </label>
                {/* TASKS.csv #260 — renamed. "Honor domain" reads as "the estimate respects my geology";
                    it never did that. All it does on its own is break composites at domain edges. */}
                <label style={fieldLabel}>{tr("Break composites at domain boundary")}<select value={domainKey} onChange={(e) => { setDomainKey(e.target.value); setCapByDomain({}); }} style={inp}>
                    <option value="">{tr("— none —")}</option>
                    {domainChoices.map((c) => <option key={c.key} value={c.key}>{c.custom ? tr("{name} (custom layer)", { name: c.label }) : c.label}</option>)}
                  </select>
                </label>
                {domainFold?.folded.length > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Spellings that differ only by case or spaces are one domain here: {list}.", { list: domainFold.folded.map((f) => f.codes.join(" = ")).join("; ") })}</div>}{/* #2427 */}
                {domainChoice && domainChoice.overlap > 0.05 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("{p}% of this layer's intervals overlap another in the same hole: choose a layer with one value per depth.", { p: Math.round(domainChoice.overlap * 100) })}</div>}{/* #1571 */}
              </div>
            )}
            {useComposites && domainKey && (
              <>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={tr("Each block uses only composites of its own domain (the domain of its nearest composite). Without this, the search crosses contacts and faults and smears grade across them.")}>
                  <input type="checkbox" checked={restrictToDomain} onChange={(e) => setRestrictToDomain(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>{tr("Also restrict the interpolation search to the same domain")}{" "}<em>{tr("(recommended)")}</em></span>
                </label>
                {restrictToDomain && ( /* TASKS.csv #2541 — the samples with no code: left out (counted in the result) or a domain of their own */
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer", marginLeft: 22 }} title={tr("Off: blocks whose nearest composite has no code are left un-estimated, and counted. On: they are estimated from the composites with no code, as one more domain.")}>
                    <input type="checkbox" checked={noCodeAsDomain} onChange={(e) => setNoCodeAsDomain(e.target.checked)} style={{ marginTop: 2 }} aria-label={tr("Estimate the samples with no code as a domain of their own")} />
                    <span>{tr("Estimate the samples with no code as a domain of their own")}</span>
                  </label>
                )}
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.5 }}>
                  {restrictToDomain
                    ? tr("Each block takes its nearest composite's domain and sees only that domain. If none is logged there, it is left un-estimated.")
                    : tr("Tick the box above to restrict the search too: {shape} still searches across contacts and faults.", { shape: trend && searchRadius > 0 ? tr("the ellipsoid above") : tr("a plain sphere") }) /* TASKS.csv #3082 (3) — said of the search actually in use */}
                </div>
              </>
            )}
          </div>
        <AdvancedFold changes={changedOnce([[adv.log, logValues, false], [adv.cap, capOn, false], [adv.floor, floorOn, false], [adv.qc, includeQAQC, false]])}>
          <div style={row}>
            {source && <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", paddingBottom: 6 }} title={tr("Estimates in log10 and converts back: each block is a geometric mean, usual for susceptibility. Values at or below zero become half the smallest positive value.")}>
              <input type="checkbox" checked={logValues} onChange={(e) => setLogValues(e.target.checked)} />{tr("Interpolate log10 values")}
            </label>}
            {sourceData && <div style={{ width: "100%", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("{n} readings from {label}, values as logged (the import does not rescale them){v}.", { n: sourceData.assays.length.toLocaleString(), label: source.label, v: sourceData.pointRows ? tr("; {p} depth-only readings are given {s} m of core each", { p: sourceData.pointRows.toLocaleString(), s: sourceData.pointSupport }) : "" })}</div>}
            {/* TASKS.csv #259 */}
            <label style={fieldLabel} title={tr("Caps each raw assay at this grade before compositing. Blank = no cap. Commonly the 97.5th–99th percentile of the element.")}>{tr("High-grade cap ({v})", { v: PRECIOUS_METALS.has(symbol) && unit === "ppm" ? "g/t" : unit })}<NumberInput min="0" placeholder={tr("none")} allowEmpty value={Number.isFinite(capValue) ? capValue : null} onChange={(n) => { const v = n == null ? NaN : n; capClearedFor.current = Number.isFinite(v) && v > 0 ? null : symbol; setCapAuto(false); setCapValue(v); }} style={inp} />
            </label>
          </div>
          {/* TASKS.csv #533 — P97.5 / P99 caps and the capping audit (samples cut, metal removed) */}
          {domainRowsSel && useComposites && <DomainCaps assays={srcAssays} symbol={symbol} unit={unit} elementUnits={elementUnits} domainRows={domainRowsSel} caps={capByDomain} setCaps={setCapByDomain} />}{/* #1571 */}
          {floorsFound.map((f) => { const fm = floorModes[f.symbol] || { mode: "keep", value: "" }, u = gradeUnitLabel(f.symbol, elementUnits[f.symbol] || "ppm"); return (
            <div key={f.symbol} role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.45, display: "flex", flexDirection: "column", gap: 4 }}>{/* TASKS.csv #3788 */}
              <span>{f.kind === "flagged" ? tr("{el}: {pct}% of its results are below detection (flagged '<'), stored at half the limit, usually {floor} {unit}. Its block grades and metal are mostly that limit, not a measurement.", { el: f.symbol, pct: Math.round(f.share * 100), floor: +Number(f.floor).toPrecision(4), unit: u }) : tr("{el}: {pct}% of its results are exactly {floor} {unit}, the half-limit put in for a below-detection result. Its block grades and metal are mostly that limit, not a measurement.", { el: f.symbol, pct: Math.round(f.share * 100), floor: +f.floor.toPrecision(4), unit: u })}</span>
              <label style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>{tr("Values on the floor")}
                <select value={fm.mode} onChange={(e) => setFloorModes((p) => ({ ...p, [f.symbol]: { ...fm, mode: e.target.value } }))} style={{ ...inp, width: "auto" }} aria-label={tr("{el}: values on the detection floor", { el: f.symbol })}>
                  <option value="keep">{tr("keep them as low grades")}</option><option value="out">{tr("leave them out")}</option><option value="set">{tr("set them to a value")}</option>
                </select>
                {fm.mode === "set" && <NumberInput min={0} allowEmpty value={fm.value === "" || fm.value == null ? null : fm.value} placeholder={u} onChange={(n) => setFloorModes((p) => ({ ...p, [f.symbol]: { ...fm, value: n == null ? "" : String(n) } }))} style={{ ...inp, width: 90 }} aria-label={tr("{el}: the value the floor values are set to", { el: f.symbol })} />}
              </label>
            </div>); })}
          <CapAuditHint assays={srcAssays} symbol={symbol} unit={unit} unitLabel={gradeUnitLabel(symbol, unit)} /* #2218 */ elementUnits={elementUnits} capValue={Number.isFinite(capValue) && capValue > 0 ? capValue : null} onSetCap={(v) => setCapValue(Number(v.toPrecision(4)))} /* #2677: one unitLabel (the #2218 one) */ />

          {/* TASKS.csv #259 — CV > 150% means a skewed, outlier-driven distribution: the classic setup
              for an uncapped bonanza assay driving IDW² over its whole search neighbourhood. */}
          {elementCV != null && elementCV > 150 && !(Number.isFinite(capValue) && capValue > 0) && (
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.45 }}>{p99Heavy ? tr("Choose a cap near the break in the metal-at-risk table above; report the capped and uncapped models side by side. At a CV of {elementCV}%, the 97.5th–99th percentile caps remove {pct}% of the metal.", { pct: Math.round(p99Removes), elementCV: elementCV.toFixed(0) }) : tr("Set a cap (commonly the 97.5th–99th percentile) before trusting this result: at a CV of {elementCV}%, the distribution is skewed and an uncapped estimate overstates grade.", { elementCV: elementCV.toFixed(0) })}</div>
          )}
          {capAuto && Number.isFinite(capValue) && capValue > 0 && elementCV != null && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }}>{tr("Capped at P99 = {cap} by default: this element's coefficient of variation is {cv}%. Clear the cap to run uncapped; the result says which.", { cap: capValue, cv: elementCV.toFixed(0) })}{p99Heavy && Math.abs(capValue - Number(lengthWeightedPercentile(srcAssays, symbol, unit, elementUnits, 99)?.toPrecision(4))) < 1e-9 ? " " + tr("Choose a cut near the break in the metal-at-risk table above (it decides the contained metal), and report the capped and uncapped models side by side.") : ""}</div>}{/* TASKS.csv #1573; #3783 */}
          {/* TASKS.csv #266 — same toggle Best Intercepts / Compositing / Grade Statistics already have. */}
          {pxrfLeft > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 2 }}>{tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft })}</div>}{/* #1673 */}
          {qaqcExcludedCount > 0 && (
            <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }} title={tr("QC samples (standards, blanks, duplicates, found by hole_id naming) are left out by default so they cannot bias the estimate or count a duplicate twice.")}>
              <input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{tr("Include QC samples (standards/blanks/duplicates) in this estimate — {qaqcExcludedCount} detected", { qaqcExcludedCount })}</label>
          )}
        </AdvancedFold>
      </div>) },
    { key: "search", label: tr("Search"), primary: { label: tr("Next: blocks") },
      preview: searchPreview.result && bounds ? { node: <PreviewPlan bounds={bounds} raster={searchPreview.result.raster} traces={traceBounds?.traces} outline={searchPreview.result.outline} stale={searchPreview.stale} data-preview="search" />, stale: searchPreview.stale && searchPreview.running, onCancel: searchPreview.cancel } : null, // #5290
      render: () => (
      <div style={col}>
        <HeightsFromRow h={heights} from={heightsFrom} onChange={chooseHeights} labelStyle={fieldLabel} inputStyle={{ ...inp, width: "auto", minWidth: 150, maxWidth: "100%" }} />{/* #5543 */}
        <div style={row}>
            <label style={fieldLabel}>{tr("Method")}{/* TASKS.csv #87 — the method list comes from estimation.js's own table so the dropdown
                  and the estimator can never disagree about what a method id means. */}
              <select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...inp, width: "auto", minWidth: 150, maxWidth: "100%" /* #4232 (8): "Inverse distanc" */ }} title={tr(ESTIMATION_METHODS.find((m) => m.id === method)?.blurb || "")}>
                {ESTIMATION_METHODS.map((m) => <option key={m.id} value={m.id}>{tr(m.label)}</option>)}
              </select>
            </label>
            {method === "ok" && (
              <div style={{ flex: "1 1 100%", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}
                title={tr("Leave nugget, sill and range blank to fit them at run time; the Variogram tool shows the points.")}>
                <label style={fieldLabel}>{tr("Variogram model")}<select value={vgModel} onChange={(e) => setVgModel(e.target.value)} style={inp} aria-label={tr("Variogram model")} title={vgModel === "gaussian" ? tr("Gaussian: nugget at least 1% of the sill.") : undefined /* TASKS.csv #4111 */}>
                    <option value="spherical">{tr("Spherical")}</option><option value="exponential">{tr("Exponential")}</option><option value="gaussian">{tr("Gaussian")}</option>
                  </select>
                </label>
                <DriftSelect value={drift} onChange={setDrift} labelStyle={fieldLabel} inputStyle={inp} />
                {[[tr("Nugget"), vgNugget, setVgNugget], [tr("Sill (total)"), vgSill, setVgSill], [tr("Range (m)"), vgRange, setVgRange]].map(([l, v, set]) => (
                  <label key={l} style={{ ...fieldLabel, width: 90 }}>{l}
                    <NumberInput min="0" allowEmpty value={v === "" || v == null ? null : v} placeholder={tr("fit")} onChange={(n) => set(n == null ? "" : String(n))} style={inp} aria-label={tr("Variogram {l}", { l })} />
                  </label>
                ))}
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", flex: "1 1 160px" }}>{tr("Blank = fitted when you run. Values in {unit}, squared for nugget and sill.", { unit: gradeUnitLabel(symbol, unit) })}</div>
                {vgFromSaved && <div style={{ flex: "1 1 100%", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{tr("From the Variogram tool: {how}.", { how: vgFrom })}{Number.isFinite(capValue) && capValue > 0 ? " " + tr("The model was fitted to uncapped values and this run caps at {cap}: kriging uses its ranges and nugget-to-sill ratio, but its kriging variance is on the uncapped scale.", { cap: capValue }) : ""}</div>}{/* #3273; #3789 — the cap or transform it was computed under */}
                <div style={{ flex: "1 1 100%", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{trend /* #3273 — kriging takes the trend's anisotropy, said where the range is typed */
                  ? (() => { const sc = trendSearchScales(trend); return tr("With the trend \"{name}\", kriging reads distances in its frame: the range is along its major axis, {b} and {c} of it across.", { name: trend.name || tr("flat search"), b: `${Math.round(100 / sc.semiMajor)} %`, c: `${Math.round(100 / sc.minor)} %` }); })()
                  : tr("One range in every direction. With a structural trend (Model settings) it runs along the major axis, shorter across by its ratios.")}</div>
              </div>
            )}
            <label style={fieldLabel} title={tr("A block with no sample within this distance is left un-estimated, so grade is not extrapolated far from the data. 0 = no limit.")}>{tr("Search radius (m, 0 = no limit)")}<NumberInput min="0" value={searchRadius} onChange={(n) => { searchTouched.current = true; setSearchRadius(n); }} style={inp} />
              {trend && searchRadius > 0 && (
                <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", fontWeight: 400 }}>{tr("Along trend \"{name}\": an ellipsoid of {searchRadius} × {v} × {v2} m ({v3})", { name: trend.name, searchRadius, v: Math.round((searchRadius * trend.ratios.int) / trend.ratios.max), v2: Math.round((searchRadius * trend.ratios.min) / trend.ratios.max), v3: describeTrend(trend) })}</span>
              )}
            </label>
            <label style={fieldLabel} title={tr("Counts samples, not holes: one hole can supply most of them. To require more than one hole per block, use Min distinct holes.")}>{tr("Min samples/block")}<NumberInput min="1" value={minSamples} onChange={(n) => setMinSamples(n)} style={inp} />
            </label>
        </div>
        {flatByDefault && !heightsFrom && Number(flatReach) > 0 && Number(cellHeight) > 0 && <div role="note" data-flat-default="" style={{ fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{tr("Flat-lying: {r} × {h} m search, {c} × {c} × {ch} m cells.", { r: searchRadius, h: flatReach, c: cellSize, ch: cellHeight })}{" "}
          <button type="button" onClick={startCubic} className="gs-btn gs-btn--sm">{tr("Use cubic")}</button></div>}{/* #5523 */}
        <AdvancedFold changes={changedOnce([[adv.plane, planePref, true], [adv.flat, flatReach, ""], [adv.minHoles, minHoles, 2], [adv.minHoles, materialHoles, true], [adv.maxSamples, maxSamples, 16], [adv.maxPerHole, maxPerHole, 0], [adv.hgMin, hgMin, ""], [adv.hgMin, hgFactor, 0.5]])}>
            {flatProposal && !proposalApplied && !heightsFrom && ( /* TASKS.csv #2418 — offered, from these holes; applied by itself only when clear (#5523) */
              <div role="note" style={{ fontSize: "var(--font-size-sm)", marginBottom: 6, lineHeight: 1.45, padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                {tr("Flat-lying holes: {v}% of {n} within 5° of vertical, {d} m of depth across {w} m. Suggested search: {r} m across, {h} m up and down, {c} × {c} × {ch} m cells.", { v: Math.round(flatProposal.vertical * 100), n: flatProposal.holes, d: Math.round(flatProposal.depthM), w: Math.round(flatProposal.widthM).toLocaleString(), /* #3011 */ r: flatProposal.radius, h: flatProposal.reachV, c: flatProposal.cell, ch: flatProposal.cellHeight })}{" "}
                <button type="button" onClick={() => { cellTouched.current = true; cellTyped.current = true; startFlat(); }} className="gs-btn gs-btn--sm" style={{ fontSize: "var(--font-size-sm)" }}>{tr("Use it")}</button>
              </div>
            )}
            {spacing && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr(spacing.sites === 2 ? "Holes: the two drill sites are {near} m apart. A block counts only if both holes lie within its search radius (Min distinct holes)." : "Holes: {sites} drill sites, the nearest {near} m apart, typically {median} m from the next (up to {far} m). A block counts only if two holes lie within its search radius (Min distinct holes).", { sites: spacing.sites, near: Math.round(spacing.nearestM), median: Math.round(spacing.medianM), far: Math.round(spacing.farthestM) })}</div>}{/* #1738 */}
            {/* TASKS.csv #4293 — a few drill sites: how far the search reaches past the holes (no ceiling: a wide-spaced deposit legitimately searches further) */}
            {spacing && spacing.sites < SPARSE_SITES && searchRadius > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("{sites} drill sites: the search reaches {r} m past the holes.", { sites: spacing.sites, r: Math.round(searchRadius) })}</div>}
            {/* TASKS.csv #3679 — the search along the samples' plane, said where the search is set */}
            {!modelTrend && !flatTrend && !(Number(flatReach) > 0) && (
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 6, cursor: "pointer", color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>
                  <input type="checkbox" checked={planePref} onChange={(e) => setPlanePref(e.target.checked)} style={{ marginTop: 2 }} />{tr("Search along the samples' plane")}
                </label>
                {planeTrend && <div>{tr("A search direction, not evidence of a structure.")}</div>}{/* TASKS.csv #5350 */}
                {planeTrend ? tr(planeFit.cutoff.from === "shell" ? "Along the plane of the {n} samples at or above {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes), the cut-off of the grade shell \"{shell}\", as the grade shell searches. Untick for a sphere." : "Along the plane of the {n} samples at or above {cutoff} {unit} ({dip}° towards {dir}°, {holes} holes), their 90th percentile, as the grade shell searches. Untick for a sphere.", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit, dip: Math.round(planeTrend.dip), dir: Math.round(planeTrend.dipAzimuth), holes: planeFit.holes, shell: planeFit.cutoff.name })
                  : planePref && planeFit?.drilling?.drilling ? tr("No plane: the {n} samples at or above {cutoff} {unit} lie on {dip}° towards {dir}°, but that is the shape of the drilling: all {all} samples lie {ang}° from it, and {k} of {h} holes run within 30° of it. The search is a sphere; for a plane, choose a structural trend.", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit, dip: Math.round(planeFit.rejected.dip), dir: Math.round(planeFit.rejected.dipAzimuth), all: planeFit.drilling.all.n.toLocaleString(), adip: Math.round(planeFit.drilling.all.dip), adir: Math.round(planeFit.drilling.all.dipAzimuth), ang: Math.round(planeFit.drilling.angleDeg), draw: Math.round(planeFit.drilling.drawDeg), k: planeFit.drilling.within, h: planeFit.drilling.holes }) /* #3782 */
                  : planePref && planeFit ? tr("No plane: it needs 30 samples at or above {cutoff} {unit} from 4 holes, not along a line; here {n} from {holes}. The search is a sphere.", { n: planeFit.n.toLocaleString(), cutoff: planeFit.cutoff.value, unit: gradeUnitLabel(symbol, unit), holes: planeFit.holes }) : null}
                {planeTrend && planeFit.drilling ? " " + tr("Tested against the drilling: {ang}° from the plane of all {all} samples, grade ignored (random draws of as many reach {draw}°); {k} of the {h} holes run within 30° of it.", { all: planeFit.drilling.all.n.toLocaleString(), ang: Math.round(planeFit.drilling.angleDeg), draw: Math.round(planeFit.drilling.drawDeg), k: planeFit.drilling.within, h: planeFit.drilling.holes }) : null}{/* #3782 */}
              </div>
            )}
            {searchFromSpacing && searchTouched.current && Number(searchRadius) !== searchFromSpacing && !flatTrend && ( /* #3684 — a typed radius is kept, and said */
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("Search radius {r} m as typed; from these holes' spacing it would be {p} m.", { r: searchRadius, p: searchFromSpacing })}{" "}
                <button type="button" onClick={() => { searchTouched.current = false; setSearchRadius(searchFromSpacing); }} className="gs-btn gs-btn--sm" style={{ fontSize: "var(--font-size-xs)" }}>{tr("Use {p} m", { p: searchFromSpacing })}</button>
              </div>
            )}
            {searchFromSpacing && !searchTouched.current && searchRadius === searchFromSpacing && ellTrend && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr(searchFrom.at === "samples" ? "Search radius {r} m along the trend: the long axis of a {a} × {b} × {c} m ellipsoid, the volume of a {s} m sphere (2.5 times the {m} m sample spacing)." : "Search radius {r} m along the trend: the long axis of a {a} × {b} × {c} m ellipsoid, the volume of a {s} m sphere (2.5 times the {m} m typical spacing).", (() => { const ax = ellipsoidAxesM(searchFromSpacing, ellTrend.ratios); return { r: searchFromSpacing, a: Math.round(ax[0]), b: Math.round(ax[1]), c: Math.round(ax[2]), s: sphereFromSpacing, m: Math.round(searchFrom.medianM) }; })())}</div>}
            {searchFromSpacing && !searchTouched.current && searchRadius === searchFromSpacing && !ellTrend && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{searchFrom.at === "samples" ? tr("Search radius {r} m: 2.5 times the {m} m between holes' samples.", { r: searchFromSpacing, m: Math.round(searchFrom.medianM) }) : tr("Search radius {r} m: 2.5 times the {m} m hole spacing.", { r: searchFromSpacing, m: Math.round(searchFrom.medianM) })}</div>}
            {!modelTrend && !planeTrend /* #3679 */ && !(Number(flatReach) > 0) && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("The search is a sphere: no structural trend is chosen (Model settings).")}</div>}{/* TASKS.csv #3593 */}{/* #2420 */}
          <div style={row}>
            {/* TASKS.csv #2418 — a search flattened into the bedding, typed here (a structural trend chosen for block estimation takes its place) */}
            <label style={fieldLabel} title={modelTrend ? tr("The structural trend \"{name}\" shapes the search; clear it in 3D Modelling → Model settings to type a flat search here.", { name: modelTrend.name }) : tr("Flatten the search: the reach up and down from a block, with the search radius across. Blank = a sphere of the search radius.")}>{tr("Vertical reach (m)")}
              <NumberInput min="0" allowEmpty value={modelTrend || flatReach === "" || flatReach == null ? null : flatReach} disabled={!!modelTrend} placeholder={modelTrend ? tr("trend") : tr("sphere")} onChange={(n) => { setFlatReach(n == null || !(n > 0) ? "" : n); }} style={{ ...inp, width: 80 }} aria-label={tr("Vertical reach (m)")} />
              {!modelTrend && flatReach > 0 && !flatTrend && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", fontWeight: 400 }}>{searchRadius > 0 ? tr("Less than the search radius, or it is a sphere.") : tr("A flat search needs a search radius.")}</span>}
            </label>
            {/* TASKS.csv #258 */}
            <label style={fieldLabel} title={tr("A block needs samples from this many holes within its search radius; holes of one pad count once where their samples lie close together. With 1, one intercept fills a whole search sphere; two or three is usual.")}>{tr("Min distinct holes per block")}<NumberInput min="1" step="1" value={minHoles} onChange={(n) => setMinHoles(Math.round(n))} style={inp} />
            </label>
            {minHoles > 1 && ( // TASKS.csv #1573 (review #1497, Lawyers)
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer", flex: "1 1 100%" }} title={tr("A hole with under 5 % of the inverse-distance weight does not count as a second hole, so the block waits for real support.")}>
                <input type="checkbox" checked={materialHoles} onChange={(e) => setMaterialHoles(e.target.checked)} />
                <span>{tr("A hole counts only when it carries at least 5% of the weight")}</span>
              </label>
            )}
            <label style={fieldLabel} title={tr("Caps how many nearest samples contribute to any one block's IDW average (ignored for nearest-neighbour).")}>{tr("Max samples/block")}<NumberInput min="1" value={maxSamples} onChange={(n) => setMaxSamples(n)} style={inp} />
            </label>
            <label style={fieldLabel} title={tr("At most this many of a block's samples from one hole, so a hole through the block cannot supply them all (0 = only the Min distinct holes limit).")}>{tr("Max samples/hole")}<NumberInput min="0" value={maxPerHole} onChange={(n) => setMaxPerHole(Math.floor(n))} style={inp} aria-label={tr("Max samples per hole")} />
            </label>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>{/* TASKS.csv #3816 — a shorter reach for the high grades */}
            <label style={fieldLabel} title={tr("A composite at or above this grade informs only blocks within the shorter reach below, so a spike is not spread over the whole search. Blank: full search for all.")}>{tr("High grades from ({unit})", { unit: unit || tr("as logged") })}<NumberInput min="0" allowEmpty value={hgMin === "" || hgMin == null ? null : hgMin} onChange={(n) => setHgMin(n == null ? "" : String(n))} style={inp} aria-label={tr("Grade from which a composite has a shorter search")} />
            </label>
            <label style={fieldLabel} title={tr("The reach of a high-grade composite as a share of the search radius (0.5 = half of it).")}>{tr("Their reach (× radius)")}<NumberInput min="0.05" max="0.95" step="0.05" allowEmpty value={hgFactor === "" || hgFactor == null ? null : hgFactor} onChange={(n) => setHgFactor(n == null ? "" : String(n))} style={inp} aria-label={tr("Reach of a high-grade composite as a share of the search radius")} />
            </label>
          </div>
        </AdvancedFold>
      </div>) },
    { key: "blocks", label: tr("Blocks"), primary: { label: tr("Next: run") },
      // TASKS.csv #5290 — the blocks the run will fill, in plan, from the reach count's own answer (no job of its own: greyed while the count is redone)
      preview: reachState?.footprint && bounds ? { node: <PreviewPlan bounds={bounds} raster={{ ...reachState.footprint, mode: "mask" }} traces={traceBounds?.traces} stale={reachPending} data-preview="blocks" /> } : null,
      render: () => (
      <div style={col}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label style={fieldLabel} title={tr("Extends the block grid beyond the collar bounding box in every direction, so blocks near the edge of the drilling aren't starved of nearby samples.")}>{tr("Padding around collars (m)")}<NumberInput min="0" value={padding} onChange={(n) => setPadding(n)} style={inp} />
            </label>
            <label style={fieldLabel}>{cellHeight > 0 && !matched ? tr("Cell E × N (m)") : tr("Cell size (m, cubic)")}<NumberInput min="0.5" value={matched ? null : cellSize} placeholder={matched ? `${cell3.dx} × ${cell3.dy} × ${cell3.dz}` : undefined} disabled={!!matched} onChange={(n) => { cellTouched.current = true; cellTyped.current = true; setAutoCell(null); setCellSize(n); }} style={inp} />
            </label>
            {/* TASKS.csv #2418 — a flat, thin body needs a thin cell: the height on its own (blank = cubic) */}
            <label style={fieldLabel} title={tr("The block height on its own, for a flat, thin body: a seam, a palaeochannel, a laterite. Blank = the same as the cell size (cubic).")}>{tr("Cell height (m)")}<NumberInput min="0.25" allowEmpty value={matched || cellHeight === "" || cellHeight == null ? null : cellHeight} placeholder={matched ? String(cell3.dz) : tr("cubic")} disabled={!!matched} onChange={(n) => { heightTyped.current = true; setAutoHeight(null); setCellHeight(n == null ? "" : n); }} style={{ ...inp, width: 70 }} aria-label={tr("Cell height (m)")} />
            </label>
            {autoCell != null && autoCell === cellSize && !matched && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Cell size {c} m: 10 m is over the {b}-block budget.", { c: autoCell, b: blockBudget.toLocaleString() })}</div>}{/* #1416 */}
            {autoHeight != null && autoHeight === cellHeight && levelBody && !matched && <div data-level-height="" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Cell height {h} m: level body, about {t} m thick.", { h: cellHeight, t: levelBody.thickM })}</div>}{/* #5571 */}
            <label style={fieldLabel} title={tr("Fit to the drilling: the box of the assayed holes plus padding. Match: another model's cell size and origin, for comparing or merging. Origin: the cell size above, from a typed E / N / RL corner.")}>{tr("Grid")}
              <select value={gridMode} onChange={(e) => setGridMode(e.target.value)} style={inp}>
                <option value="data">{tr("Fit to the drilling")}</option>
                {checkedHoleIds && checkedCount < collars.length && checkedCount > 0 && <option value="checked">{tr("Fit to the checked holes ({n} of {total})", { n: checkedCount, total: collars.length })}</option>}{/* #1570 */}
                {(areaStrings || []).map((s) => <option key={s.id} value={`string:${s.id}`}>{tr("Inside the string \"{name}\"", { name: s.name })}</option>)}
                {latticeModels.map(({ m, L }) => <option key={m.id} value={`model:${m.id}`}>{tr("Match {name} ({dx} × {dy} × {dz} m)", { name: m.name, dx: +L.dx.toFixed(2), dy: +L.dy.toFixed(2), dz: +L.dz.toFixed(2) }) /* #4125 */}</option>)}
                <option value="origin">{tr("Origin (E, N, RL)…")}</option>
              </select>
            </label>
            {matchedExtent && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("The grid takes {name}'s blocks and extent.", { name: matched.m.name })}</div>}{/* #2729 */}
            {checkedHoleIds && checkedCount < collars.length && checkedCount > 0 && <label style={fieldLabel} title={tr("Which holes' samples inform the estimate and its checks. The grid is set above, apart.")}>{tr("Samples from")}{/* #2544 */}
              <select value={samplesFrom} onChange={(e) => setSamplesFrom(e.target.value)} style={inp} aria-label={tr("Samples from")}>
                <option value="all">{tr("Every hole")}</option>
                <option value="checked">{tr("The checked holes ({n} of {total})", { n: checkedCount, total: collars.length })}</option>
              </select>
            </label>}
            {gridMode === "origin" && [[originE, setOriginE, "E"], [originN, setOriginN, "N"], [originZ, setOriginZ, "RL"]].map(([v, set, lbl]) => (
              <label key={lbl} style={fieldLabel}>{tr("Origin {axis}", { axis: lbl })}<NumberInput allowEmpty value={v === "" || v == null ? null : v} onChange={(n) => set(n == null ? "" : String(n))} style={{ ...inp, width: 110 }} /></label>
            ))}
          </div>
          {lattice && bounds && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Block corners at {e}, {n}, {z} (E, N, RL), {dx} × {dy} × {dz} m.", { e: +lattice.ox.toFixed(3), n: +lattice.oy.toFixed(3), z: +lattice.oz.toFixed(3), dx: cell3.dx, dy: cell3.dy, dz: cell3.dz })}</div>}
          {gridMode === "origin" && !originOk && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Type all three origin coordinates; until then the grid fits the drilling.")}</div>}
          {areaString && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Grid: the string's box; blocks centred outside are dropped. All samples count.")}</div>}{/* #1570 */}
          {gridMode === "checked" && !checkedBounds && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("None of the checked holes carries assays: the grid fits the drilling.")}</div>}
        {/* TASKS.csv #5618, #5613 — whether the estimate is limited, seen with the fold closed: off for a new estimate, one tick away */}
        {gradeShell && (!shellId || gradeLimit) ? (
          <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" checked={gradeLimit} onChange={(e) => setShellId(e.target.checked ? gradeShell.id : "")} />{tr("Limit to the grade shell \"{name}\"", { name: gradeShell.name })}</label>
            {!gradeLimit && gradeShell.notByDefault && <div role="note"><ShellNotLimiting shell={gradeShell} /></div>}
          </div>
        ) : shellId && <div role="note" style={{ fontSize: "var(--font-size-sm)" }}>{tr("Limited to \"{name}\".", { name: volumeShells.find((v) => v.id === shellId)?.name || "" })}</div>}
        <AdvancedFold changes={changedOnce([[adv.below, belowGround, true], [adv.shell, gradeLimit ? "" : shellId, ""], [adv.support, classifySupport, true], [adv.budget, blockBudget, MAX_BLOCKS]])}>
          {/* TASKS.csv #803 */}
          {groundAt && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={groundSource === "collars" ? tr("Ticked, a block whose centre is above the ground is left out: the padded grid can reach into the air. With no terrain, the ground is interpolated between collar elevations.") : tr("Ticked, a block whose centre is above the terrain is left out: the padded grid can reach into the air.")}>
              <input type="checkbox" checked={cutAtGround} disabled={!!underground?.underground} onChange={(e) => setBelowGround(e.target.checked)} />{groundSource === "collars" ? tr("Only blocks below the ground (interpolated between the collars: no terrain)") : tr("Only blocks below the terrain surface")}
            </label>
          )}
          {underground?.underground && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", margin: "2px 0 6px 22px", lineHeight: 1.4 }}>{tr("Off: the collars look like underground collars ({upward} hole(s) drilled upward, {stacked} pair(s) stacked), not a ground surface, so no block is cut. Load a terrain to cut at the surface.", { upward: underground.upward, stacked: underground.stacked })}</div>}{/* #2217 */}
          {groundAt && groundSource === "collars" && !underground?.underground && <CollarLevelsNote collars={levelCollars} survey={survey} /* #3589: #3551's upward / station check too */ style={{ margin: "2px 0 6px 22px" }} />}{/* #2584; #3082 (5) — the count of the holes this block is built from, not every collar of the project */}
          {/* TASKS.csv #517 — a modelled unit volume (or an imported closed solid) as a hard domain boundary */}
          {volumeShells.length > 0 && (
            <label style={fieldLabel} title={tr("Only samples and block centres inside this closed solid are used. Build one from an implicit model (3D Modelling, after a stack run: Add unit volumes).")}>{tr("Restrict to a modelled volume")}<select value={shellId} onChange={(e) => setShellId(e.target.value)} style={inp} aria-label={tr("Restrict to a modelled volume")}>
                <option value="">{tr("— none (whole grid) —")}</option>
                {/* TASKS.csv #1578 (review #1497, Lawyers) — closed solids with their volumes (two 'Au > 1 ppm shell' told apart), open meshes
                    greyed with their open edges: the 12 VLF isosurfaces and an open shell were offered and refused only after Run */}
                {(() => { const ch = solidChoices(volumeShells); return (<>
                  {ch.closed.map((v) => <option key={v.id} value={v.id}>{crossing.has(v.id) ? `${v.name} — ${crossText()}` : volumeWithheld(v) ? v.name : tr("{name} — {v}", { name: v.name, v: fig(v.volumeM3 >= 1e5 ? `${(v.volumeM3 / 1e6).toFixed(2)} Mm³` : `${Math.round(v.volumeM3).toLocaleString()} m³`) })}</option>)}
                  {ch.open.length > 0 && <optgroup label={tr("Open meshes (no inside to search)")}>{ch.open.map((v) => <option key={v.id} value={v.id} disabled>{tr("{name} (open: {n} edges)", { name: v.name, n: v.openEdges.toLocaleString() })}</option>)}</optgroup>}
                </>); })()}
              </select>
            {/* TASKS.csv #896 — a unit volume is a count of model blocks: its boundary is stepped at that block size */}
            {(() => { const sh = volumeShells.find((v) => v.id === shellId); const c = Math.min(cell3.dx, cell3.dy, cell3.dz); return sh?.blockSizeM && c < sh.blockSizeM - 1e-6 ? <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", lineHeight: 1.4, marginTop: 4 }}>{tr("Rebuild the unit volume at {c} m, or estimate in {b} m blocks: \"{name}\" was counted in {b} m blocks, so {c} m blocks place its contact no closer than {b} m.", { name: sh.name, b: sh.blockSizeM, c })}</div> : null; })()}
            </label>
          )}
          {/* TASKS.csv #91/#92 — data support classification. */}
          <div>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={tr("Marks each block interpolated (composites from at least two holes on both sides along all three axes), extrapolated (all its data on one side) or unsupported (no estimate). Adds about 80% to the run time.")}>
              <input type="checkbox" checked={classifySupport} onChange={(e) => setClassifySupport(e.target.checked)} style={{ marginTop: 2 }} />
              <span>{tr("Classify data support per block (interpolated / extrapolated / unsupported)")}</span>
            </label>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.5, marginTop: 4 }}>{tr("Adds a support class and a 0–1")}{" "}<strong>{tr("Data Support Index")}</strong>{" "}{tr("to every block, and lets you add the index to the project as its own block model. The index is a")}{" "}<em>{tr("geometric")}</em>{" "}{tr("measure — distance to the nearest composite, how many distinct holes informed the block, and how well they surround it. It is")}{" "}<strong>{tr("not")}</strong>{" "}{tr("a confidence interval, a probability or a kriging variance: it ignores how grade varies with distance, so a nuggety vein and a smooth porphyry drilled alike score the same. Costs about 80% extra run time.")}</div>
          </div>
          {/* TASKS.csv #626 — the block budget (runs in a worker with progress and Cancel since #520) */}
          <label style={{ ...fieldLabel, flexDirection: "row", alignItems: "center", gap: 8 }}
            title={tr("The most blocks the grid may have. More allows smaller blocks, at a cost in time, memory (about 0.9 GB for 2 million) and project-file size. Block models: at most 2 million. Remembered on this computer.")}>{tr("Block budget")}<select value={blockBudget} onChange={(e) => setBlockBudget(Number(e.target.value))} style={{ ...inp, width: "auto" }} aria-label={tr("Block model block budget")}>
              {BLOCK_MODEL_BUDGETS.map((b) => <option key={b} value={b}>{tr("{b} blocks ({v})", { b: b.toLocaleString(), v: tr(blockModelBudgetNote(b)) })}</option>)}
            </select>
          </label>
        </AdvancedFold>
      </div>) },
    { key: "run", label: tr("Run"), primary: { label: <><Play size={14} /> {runLabel}</>, onClick: result && !running ? addToProject : run, disabled: running ? true : result ? false : !canRun }, render: () => (
      <div style={col}>
          {metresBlock(project) && <MetresNote />}
          {gridPreview && (
            <div style={{ fontSize: "var(--font-size-sm)", color: overLimit ? "var(--color-danger-icon-strong)" : "var(--color-text-muted)" }}>{tr("Grid: {nx} × {ny} × {nz} = {totalBlocksPreview} blocks{v}", { nx: gridPreview.nx, ny: gridPreview.ny, nz: gridPreview.nz, totalBlocksPreview: totalBlocksPreview.toLocaleString(),
              v: (reachPending ? (reachSolid || reachRz || reachArgs?.metric /* #2696: an ellipsoid has no one radius */ ? tr(", counting the blocks within reach of the drilling…") : tr(", counting the blocks within {r} m of the drilling…", { r: reachRadius }))
                : reach && blocksInReach < totalBlocksPreview ? (reachSolid /* #2422: the trace parts inside the solid, the search shaped by the trend */
                  ? tr(", {n} in reach of the drilling inside \"{name}\" (the budget counts these); about {k} inside it are kept", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?", name: reachSolid.name, k: reachSolid.volumeM3 > 0 ? Math.round(reachSolid.volumeM3 / (cell3.dx * cell3.dy * cell3.dz)).toLocaleString() : "?" }) /* #4232 (10) */
                  : reachRz || reachArgs?.metric ? tr(", {n} within reach of the drilling (only those count)", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?" })
                  : tr(", {n} within {r} m of the drilling (only those count)", { n: Number.isFinite(blocksInReach) ? blocksInReach.toLocaleString() : "?", r: reachRadius })) : "") + (overLimit ? tr(" — over the {blockBudget}-block budget.", { blockBudget: blockBudget.toLocaleString() }) : "") })}
              {overLimit && (
                <span style={{ display: "inline-flex", gap: 6, marginLeft: 6, flexWrap: "wrap" }}>
                  {Number.isFinite(fitCell) && fitCell > 0 && <button type="button" onClick={() => { cellTouched.current = true; cellTyped.current = true; setCellSize(fitCell); }} className="gs-btn" style={{ padding: "2px 8px" }}>{tr("Use {fitCell} m blocks", { fitCell })}</button>}
                  {matched && <span style={{ color: "var(--color-text-secondary)" }}>{tr("The matched model has more blocks in reach than the budget: match a coarser model, shorten the search radius, or use 'Fit to the drilling'.")}</span>}{/* #2416 */}
                  {Number.isFinite(fitCellMax) && fitCellMax > 0 && <button type="button" onClick={() => { setBlockBudget(MAX_BLOCK_MODEL_BUDGET); setCellSize(fitCellMax); }} className="gs-btn" style={{ padding: "2px 8px" }}>{tr("Largest budget + {fitCellMax} m blocks", { fitCellMax })}</button>}
                </span>
              )}
            </div>
          )}
          {/* TASKS.csv #292 — warn BEFORE doing the work (the same pattern #209 used for the 10M-row
              CSV case). With no radius every block gets estimated from the whole dataset, which is
              inherently expensive however well the search is indexed. */}
          {searchRadius === 0 && totalBlocksPreview > 25000 && (
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.45 }}>{tr("Set a search radius (default 50 m): with none, all {totalBlocksPreview} blocks use every sample, and the run can take minutes.", { totalBlocksPreview: totalBlocksPreview.toLocaleString() })}</div>
          )}
          {!collars.length && <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>{tr("No collars loaded — import drillhole collars first.")}</div>}

          {/* TASKS.csv #265 — the refusal path used to live ONLY in run()'s setError, which is
              unreachable: the same !bounds condition disables the Run button, so a user whose collars
              have no length and no survey got a greyed-out button and no explanation at all. Caught by
              live verification with length-less collars (the original pass checked this branch by code
              trace only, and the sample dataset can't trigger it — every Harry collar has a length).
              Stated inline instead, so the reason is visible without clicking anything. */}
          {collars.length > 0 && !bounds && (
            <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.45 }}>{tr("No loaded collar has a length or survey, so the grid has no depth: import them first.", { collars: collars.length })}</div>
          )}
          {/* Also surfaced BEFORE a run, not just in the result block, so a partially-length-less
              dataset is visible while setting parameters rather than only afterwards. */}
          {bounds && collarsWithoutDepth > 0 && (
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>
              {tr("{collarsWithoutDepth} of {collars} collar(s) have no length or survey, and add nothing to the grid's depth.", { collarsWithoutDepth, collars: collars.length })}</div>
          )}
          {running && <button type="button" onClick={cancelRun} className="gs-btn" style={{ alignSelf: "flex-start", padding: "6px 14px" }}>{tr("Cancel")}</button>}
          {result && !running && <button type="button" onClick={run} disabled={!canRun} className="gs-btn" style={{ alignSelf: "flex-start", padding: "6px 14px" }}>{tr("Run again")}</button>}
          {weakFitAsk && !running && ( /* TASKS.csv #3273 */
            <div role="alertdialog" aria-label={tr("Weak variogram fit")} style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.45 }}>
              {weakFitAsk.element ? `${weakFitAsk.element}: ` : ""}{tr("The variogram fitted to these composites is weak (r² {r}): nugget {n}, sill {s}, range {range} m. Kriging with it would rest the weights on a guess.", { r: weakFitAsk.rSquared.toFixed(2), n: `${fmtSemi(weakFitAsk.nugget)}${logValues ? "" : ` ${gradeUnitLabel(weakFitAsk.element || symbol, weakFitAsk.unit || unit)}²`}`, s: `${fmtSemi(weakFitAsk.sill)}${logValues ? "" : ` ${gradeUnitLabel(weakFitAsk.element || symbol, weakFitAsk.unit || unit)}²`}`, range: Math.round(weakFitAsk.range) })}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                {weakFitAsk.element ? (<>{/* #4857 — a set member: inverse distance, leave it out, or krige it */}
                  <button type="button" className="gs-btn" style={{ padding: "5px 12px" }} onClick={() => { setWeakFitAsk(null); setMemberMethods((mm) => { const n = { ...mm }; n[weakFitAsk.element] = "idw2"; return n; }); setRerun((k) => k + 1); }}>{tr("Estimate {el} by inverse distance", { el: weakFitAsk.element })}</button>
                  <button type="button" className="gs-btn" style={{ padding: "5px 12px" }} onClick={() => { setWeakFitAsk(null); setSetPicked(setPicked.filter((s) => s !== weakFitAsk.element)); setRerun((k) => k + 1); }}>{tr("Leave {el} out", { el: weakFitAsk.element })}</button>
                  <button type="button" className="gs-btn" style={{ padding: "5px 12px" }} onClick={() => { setWeakFitAsk(null); weakOkMembers.current.add(weakFitAsk.element); setRerun((k) => k + 1); }}>{tr("Krige {el} anyway", { el: weakFitAsk.element })}</button>
                </>) : (<>
                  <button type="button" className="gs-btn gs-btn--primary" /* gs-primary-alt: this question replaces the form while it is open */ style={{ padding: "5px 12px" }} onClick={() => { setWeakFitAsk(null); setMethod("idw2"); setRerun((k) => k + 1); }}>{tr("Estimate by inverse distance (power 2)")}</button>
                  <button type="button" className="gs-btn" style={{ padding: "5px 12px" }} onClick={() => { setWeakFitAsk(null); weakFitAccepted.current = true; setRerun((k) => k + 1); }}>{tr("Krige with it anyway")}</button>
                </>)}
              </div>
              <div style={{ marginTop: 4, color: "var(--color-text-secondary)" }}>{tr("Or read the variogram in the Variogram tool and send its model here with 'Use this model in Estimation'.")}</div>
            </div>
          )}
          {error && <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-danger-icon-strong)" }}><ErrorDetails error={error} /></div>}

          {result && resultSig != null && resultSig !== settingsSig && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("Settings changed since this run. Run again.")}</div>}{/* TASKS.csv #3082 (4) */}
          {result && (
            <div data-mcp="estimate-result" /* #3932 batch 3: read by build_grade_estimate */ style={{ opacity: resultSig != null && resultSig !== settingsSig ? 0.5 : 1, padding: 10, background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-strong)", display: "flex", flexDirection: "column", gap: 6 }}>
              {result.supportCounts && result.blocksEstimated > 0 && (() => { // TASKS.csv #1573 — the support split first, in plain words
                // TASKS.csv #4213 — the share said is of the blocks with drill holes round them: a block 'between holes' with all of them to one side (oneSided, #5522) is said with the extrapolated
                const sc0 = result.supportCounts, k = surroundedOf(sc0), sc = { ...sc0, interpolated: k, extrapolated: (sc0.extrapolated || 0) + (sc0.interpolated - k) }, n = result.blocksEstimated, pct = Math.round((100 * sc.interpolated) / n);
                const one = result.singleHoleCells || 0, dom = result.dominatedCells || 0;
                const tail = one || dom ? " " + tr("{one} rest on one hole and {dom} effectively on one hole.", { one: one.toLocaleString(), dom: dom.toLocaleString() }) : "";
                return sc.interpolated > 0
                  ? <div style={{ fontWeight: 600 }}>{tr("{k} of {n} blocks ({pct}%) lie between holes (interpolated); {e} are extrapolated beyond the data.", { k: sc.interpolated.toLocaleString(), n: n.toLocaleString(), pct, e: sc.extrapolated.toLocaleString() })}{tail}</div>
                  : <div style={{ fontWeight: 600, color: "var(--color-warn-text)" }}>{tr("None of these {n} blocks lies between holes: every one is extrapolated from the nearest holes.", { n: n.toLocaleString() })}{tail}</div>;
              })()}
              <EstimateVolumes v={result.volumes} element={result.params?.element || symbol} unit={gradeUnitLabel(symbol, unit)} />{/* #5613 */}
              <div>{tr("{samplePointCount} sample point(s) placed ({intervalCount} interval(s), {droppedCount} dropped — no collar/survey to place them{v}{v2}).", { samplePointCount: result.samplePointCount, intervalCount: result.intervalCount, droppedCount: result.droppedCount, v: result.beyondTraceCount ? tr(", {beyondTraceCount} of them deeper than the hole's trace", { beyondTraceCount: result.beyondTraceCount }) : "", v2: result.clampedCount ? tr("; {clampedCount} negative grade(s) clamped to zero", { clampedCount: result.clampedCount }) : "" })}</div>
              <div>{tr("{blocksEstimated} block(s) estimated, {blocksSkipped} left un-estimated (no sample within search radius / below min-samples / below min distinct holes).", { blocksEstimated: result.blocksEstimated.toLocaleString(), blocksSkipped: result.blocksSkipped.toLocaleString() })}</div>
              <HeightsRecord params={result.params} />{/* #5543 */}
              <CautionFold>
              {result.belowDrilling?.blocks > 0 && result.belowDrilling.metalShare >= 0.05 && <div style={{ color: "var(--color-warn-text)" }}>{modelTrend ? tr(nonMetal ? "{pct}% of the estimated value ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling. The structural trend \"{name}\" sets that reach: flatten it in Model settings to keep it near the samples." : "{pct}% of the estimated metal ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling. The structural trend \"{name}\" sets that reach: flatten it in Model settings to keep it near the samples.", { pct: Math.round(100 * result.belowDrilling.metalShare), k: result.belowDrilling.blocks.toLocaleString(), n: result.belowDrilling.of.toLocaleString(), r: Number(searchRadius) || 0, name: modelTrend.name }) /* #2697 — the Vertical reach box is disabled under a trend */ : Number(flatReach) > 0 ? tr(nonMetal ? "{pct}% of the estimated value ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling, within the {h} m Vertical reach." : "{pct}% of the estimated metal ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling, within the {h} m Vertical reach.", { pct: Math.round(100 * result.belowDrilling.metalShare), k: result.belowDrilling.blocks.toLocaleString(), n: result.belowDrilling.of.toLocaleString(), r: Number(searchRadius) || 0, h: Number(flatReach) }) /* #3025 (1) — no advice to set what is set */ : tr(nonMetal ? "{pct}% of the estimated value ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling. A Vertical reach under the search radius keeps it near the samples." : "{pct}% of the estimated metal ({k} of {n} blocks) lies below the deepest sample of every hole within {r} m: carried down past the drilling. A Vertical reach under the search radius keeps it near the samples.", { pct: Math.round(100 * result.belowDrilling.metalShare), k: result.belowDrilling.blocks.toLocaleString(), n: result.belowDrilling.of.toLocaleString(), r: Number(searchRadius) || 0 })}</div>}{/* #2546 */}
              {result.compositingSkipped && <div role="note">{tr("Not composited: the readings are {m} m long (median), under a quarter of the {L} m composites, so each reading is estimated as a sample of its own: a composite would fail the minimum coverage.", { m: Math.round(result.compositingSkipped.medianM * 100) / 100, L: result.compositingSkipped.lengthM })}</div>}{/* #3269 */}
              {result.coverageLeftOut && <div role="note" style={{ color: result.coverageLeftOut.leftOut / Math.max(1, result.coverageLeftOut.readings) > 0.2 ? "var(--color-warn-text)" : undefined }}>{tr("{k} of the {n} readings were left out: every composite they fell in was under the minimum coverage ({c} %).", { k: result.coverageLeftOut.leftOut.toLocaleString(), n: result.coverageLeftOut.readings.toLocaleString(), c: Math.round(result.coverageLeftOut.minCoverage * 100) })}</div>}{/* #3269 */}
              {/* TASKS.csv #571 */}
              {result.rawStats && (result.rawStats.duplicatesSkipped > 0 || result.rawStats.overlappingRows > 0) && (
                <div>{tr("Raw assays: {duplicatesSkipped} exact duplicate row(s) left out; {overlappingRows} overlapping row(s) resolved into segments at the mean of the overlapping results.", { duplicatesSkipped: result.rawStats.duplicatesSkipped, overlappingRows: result.rawStats.overlappingRows })}</div>
              )}
              {result.params?.capValue != null && <div>{result.members?.length ? tr("{el} capped at {cap} {unit} before estimating.", { el: result.params.element || symbol, cap: result.params.capValue, unit: result.params.capUnit ? gradeUnitLabel(symbol, result.params.capUnit) : "" }) /* #3271 — which element, in a set */ : tr("Grades capped at {cap} {unit} before estimating.", { cap: result.params.capValue, unit: result.params.capUnit ? gradeUnitLabel(symbol, result.params.capUnit) : "" /* #2218 */ })}</div>}{/* #1736 — said in the result */}
              {result.piercedBlocks?.blocks > 0 && result.piercedBlocks.estimated < result.piercedBlocks.blocks && ( /* TASKS.csv #3255 — the best-informed blocks, said when some are empty */
                <div role="note" style={{ color: result.piercedBlocks.holesEmpty.length ? "var(--color-warn-text)" : undefined }}>{tr("{e} of the {b} blocks a drillhole passes through were estimated.", { e: result.piercedBlocks.estimated.toLocaleString(), b: result.piercedBlocks.blocks.toLocaleString() })}{result.piercedBlocks.holesEmpty.length ? " " + tr("{k} of the {h} holes have no estimated block anywhere along them ({list}): Min distinct holes ({m}) or the search left them out.", { k: result.piercedBlocks.holesEmpty.length, h: result.piercedBlocks.holes, list: result.piercedBlocks.holesEmpty.slice(0, 5).join(", ") + (result.piercedBlocks.holesEmpty.length > 5 ? ", …" : ""), m: result.params?.minHoles ?? minHoles }) : ""}</div>
              )}
              {result.conflictBlocks > 0 && <div role="note" style={{ color: "var(--color-warn-text)" }}>{tr("{n} block centre(s) hold samples that disagree: their mean was used.", { n: result.conflictBlocks.toLocaleString() })}</div>}{/* #4704 */}
              {result.noCodeBlocks > 0 && <div role="note" style={{ color: "var(--color-warn-text)" }}>{tr("{n} of them because their nearest composite has no {domain} code ({c} of {all} composites have none). Tick 'Estimate the samples with no code as a domain of their own' to fill them.", { n: result.noCodeBlocks.toLocaleString(), domain: result.params?.domain || tr("domain"), c: (result.noCodeComposites ?? 0).toLocaleString(), all: (result.samplePointCount ?? 0).toLocaleString() })}</div>}{/* #2541 */}
              {(() => { // TASKS.csv #1738 — a zero-block run says which rule emptied it and what would change that
                const adv = zeroBlockAdvice({ blocksEstimated: result.blocksEstimated, searchRadiusM: result.params?.searchRadiusM ?? searchRadius, minHoles: result.params?.minHoles ?? minHoles, spacing });
                if (!adv) return null;
                const r = Math.round(result.params?.searchRadiusM ?? searchRadius), k = result.params?.minHoles ?? minHoles;
                return <div style={{ color: "var(--color-warn-text)", marginTop: 4, lineHeight: 1.45 }}>{adv.kind === "holes-apart"
                  ? tr("No block has samples from {k} holes within {r} m: the nearest drill sites are {near} m apart, most {median} m or more, like separate prospects. Set a radius of about {need} m, or Min distinct holes to 1 (single-hole blocks are flagged), or estimate one prospect in its own area.", { k, r, near: Math.round(spacing.nearestM), median: Math.round(spacing.medianM), need: adv.radiusNeededM })
                  : tr("No block met the rules (a composite within {r} m, plus the minimum samples and {k} distinct holes). Raise the search radius first: the holes are {near}–{far} m from their nearest neighbour.", { r: Number.isFinite(r) && r > 0 ? r : "∞", k, near: spacing ? Math.round(spacing.nearestM) : "?", far: spacing ? Math.round(spacing.farthestM) : "?" })}</div>;
              })()}
              {result.cutOutsideArea > 0 && <div>{tr("{n} of those lie outside the string and were left out.", { n: result.cutOutsideArea.toLocaleString() })}</div>}{/* #1570 */}
              {result.cutAboveGround > 0 && <div>{groundSource === "collars" ? tr("{n} blocks above the ground between the collars (no terrain) left out.", { n: result.cutAboveGround.toLocaleString() }) : tr("{n} blocks above the terrain surface were left out.", { n: result.cutAboveGround.toLocaleString() })}{result.keptAboveGround > 0 && " " + tr("{n} kept above it, by samples.", { n: result.keptAboveGround.toLocaleString() })}</div>}{/* collars: #1932; kept: #5520 */}
              {/* TASKS.csv #258 */}
              {/* TASKS.csv #516 — say how MLS (linear) actually ran */}
              {result.variogram && (
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 4 }}>{tr("Kriged with the {model} variogram{v}: nugget {v2}, sill {v3}, range {v4} m{v5}{v6}." /* #2429: was 'the fitted ... fitted to' */, { model: result.variogram.model, v: result.variogram.fitted ? tr(" fitted to these composites") : tr(" as entered"), v2: `${fmtSemi(result.variogram.nugget)}${logValues ? "" : ` ${gradeUnitLabel(symbol, unit)}²`}`, v3: `${fmtSemi(result.variogram.sill)}${logValues ? "" : ` ${gradeUnitLabel(symbol, unit)}²`}` /* #3273 — separators and the unit */, v4: Math.round(result.variogram.range), v5: trend ? tr(" (along the trend \"{name}\")", { name: trend.name }) : "", v6: result.variogram.fitted ? tr(" — check it against the Variogram tool before trusting it") : "" })}{(() => { // TASKS.csv #1027 — a range the holes cannot see across
                  const v = result.variogram, far = result.params?.krigingBlocks?.beyondRange || 0, kr = result.params?.krigingBlocks?.kriged || 0;
                  const short = v.betweenHoleM != null && v.range < v.betweenHoleM;
                  if (short) return <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("The variogram cannot see between your holes: its range ({r} m) is under the sample spacing ({s} m){v}, so kriging here is close to a plain average of the neighbours.", { r: Math.round(v.range), s: Math.round(v.betweenHoleM) /* #4232 (3) */, v: kr ? tr(" and {n} of {m} kriged blocks have their nearest composite beyond it", { n: far.toLocaleString(), m: kr.toLocaleString() }) : "" })}</span>;
                  return kr && far > kr / 2 ? <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("{n} of {m} kriged blocks have their nearest composite beyond the range ({r} m), where kriging is close to a plain average. A smaller search radius leaves them un-estimated instead.", { n: far.toLocaleString(), m: kr.toLocaleString(), r: Math.round(v.range) })}</span> : null;
                })()}{result.params?.krigingDrift && <span data-drift="">{" "}{tr("Drift: {d}{v}.", { d: driftLabel(result.params.krigingDrift.terms.length > 1 ? "xyz" : "z"), v: !result.params.krigingDrift.fitted ? tr(" (not fitted)") : result.okCounts?.driftHeld ? tr(", held in {n} block(s) past the data", { n: result.okCounts.driftHeld.toLocaleString() }) : "" })}</span>}{/* #4964 */}{result.variogram.nuggetFrom && <span>{" "}{tr("The nugget ({pct}% of the sill) is read from the downhole variogram of every composite ({pairs} pairs at a {lag} m lag): the fit's own subsample held no pair closer than {h} m.", { pct: Math.round(100 * result.variogram.nuggetFrom.ratio), pairs: result.variogram.nuggetFrom.pairs.toLocaleString(), lag: result.variogram.nuggetFrom.lagM, h: result.variogram.nuggetFrom.firstPairLagM })}</span>}{/* TASKS.csv #1572 */}{result.variogram.nugget / result.variogram.sill > 0.8 && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("The nugget is {v}% of the sill: composites barely agree even close together, so kriging gives close to a plain average of the neighbours. The variogram, not the method, is the limit.", { v: Math.round((100 * result.variogram.nugget) / result.variogram.sill) })}</span>}
                  {result.variogram.fitted && result.variogram.rSquared != null && <span>{tr(" Fit r² {r}.", { r: result.variogram.rSquared.toFixed(2) })}</span>}{/* #1742 */}
                  {result.variogram.fitted && result.variogram.rSquared != null && result.variogram.rSquared < 0.5 && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("Weak fit (r² {r}): these points do not pin the nugget, sill and range, so the kriging weights rest on a guess. Enter values read in the Variogram tool, or estimate by inverse distance.", { r: result.variogram.rSquared.toFixed(2) })}</span>}{/* #1742 — the Variogram tool's own 'Weak fit' threshold */}
                  {result.variogram.stationarity?.noSill && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("Estimate within a domain, or remove the trend, before trusting this: the variogram reaches {r}× the population variance{v} with no sill, a sign of a trend or mixed domains, so its range is not a correlation length.", { r: result.variogram.stationarity.endRatio, v: result.variogram.stationarity.rising ? tr(" and still rising") : "" })}</span>}{/* #1576 */}
                  {result.variogram.stationarity?.rangeBeyond && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("The fitted range ({range} m) is beyond the furthest reliable lag ({lag} m): it is extrapolated past the measured pairs, not read from them.", { range: Math.round(result.variogram.range), lag: Math.round(result.variogram.stationarity.reliableLagM) })}</span>}
                  {result.okCounts && <> {tr("{kriged} block(s) kriged{v}{v2}{v3}.", { kriged: result.okCounts.kriged.toLocaleString(), v: result.okCounts.exact ? tr(", {exact} on a composite", { exact: result.okCounts.exact.toLocaleString() }) : "", v2: result.okCounts.negativeWeights ? tr(", {negativeWeights} with a negative weight", { negativeWeights: result.okCounts.negativeWeights.toLocaleString() }) : "", v3: result.okCounts.fallbackIdw ? tr(", {fallbackIdw} fell back to IDW² (their kriging system had no unique solution)", { fallbackIdw: result.okCounts.fallbackIdw.toLocaleString() }) : "" })}{result.okCounts.clampedLow ? ` ${tr("{n} kriged grade(s) below their samples were set to the lowest.", { n: result.okCounts.clampedLow.toLocaleString() })}` : "" /* #4110 */}{result.okCounts.clampedHigh ? ` ${tr("{n} kriged grade(s) above their samples were set to the highest.", { n: result.okCounts.clampedHigh.toLocaleString() })}` : "" /* #4108 */}{result.okCounts.kriged > result.blocksEstimated ? ` ${tr("Kriged before {n} block(s) were removed (above the ground, outside the area or outside the solid), so more were kriged than are kept.", { n: (result.okCounts.kriged - result.blocksEstimated).toLocaleString() })}` : "" /* #3025 (9) */}</>}
                </div>
              )}
              {result.mlsCounts && (result.mlsCounts.reduced + result.mlsCounts.idw) > 0 && (
                <div style={{ color: "var(--color-text-secondary)" }}>{tr("MLS (linear): {full} block(s) with a full 3D trend{v}{v2}.", { full: result.mlsCounts.full.toLocaleString(), v: result.mlsCounts.reduced ? tr(", {reduced} with the trend fitted in the plane / line of their samples (e.g. holes on one section — nothing is known about the trend across it)", { reduced: result.mlsCounts.reduced.toLocaleString() }) : "", v2: result.mlsCounts.idw ? tr(", {idw} fell back to IDW² (their samples gave no direction to fit)", { idw: result.mlsCounts.idw.toLocaleString() }) : "" })}</div>
              )}
              {/* TASKS.csv #1419 (review #1352, Silvertip) — MLS on mostly extrapolated blocks: the mean ran 87 % above nearest neighbour */}
              {result.params?.method === "mls1" && result.supportCounts && result.blocksEstimated > 0 && result.supportCounts.extrapolated / result.blocksEstimated > 0.5 && (
                <div style={{ color: "var(--color-warn-text)" }}>{tr("{pct}% of these blocks lie beyond the holes, where moving least squares keeps rising or falling past the data and can lift the mean well above the samples'. Inverse distance or kriging stay nearer the samples there.", { pct: Math.round((100 * result.supportCounts.extrapolated) / result.blocksEstimated) })}</div>
              )}
              {result.singleHoleCells > 0 && (
                <div style={{ color: "var(--color-warn-text)" }}>
                  {tr("{singleHoleCells} of the estimated blocks ({v}%) were informed by only ONE drillhole — continuity there is asserted, not demonstrated. Raise \"Min distinct holes per block\" to exclude them.", { singleHoleCells: result.singleHoleCells.toLocaleString(), v: ((result.singleHoleCells / Math.max(1, result.blocksEstimated)) * 100).toFixed(0) })}</div>
              )}
              {result.topUnsupported?.unsupported.length > 0 && ( // TASKS.csv #1735
                <div style={{ color: "var(--color-warn-text)" }}>
                  {tr(nonMetal ? "{k} of the {n} highest composites have no estimated block within a cell of them ({list}): the blocks around them failed the Min distinct holes rule ({minHoles}) or the search, so the model puts the value away from where it was measured. Set Min distinct holes to 1 (those blocks are flagged as informed by one hole), or widen the search." /* #3700 (2) */ : "{k} of the {n} highest composites have no estimated block within a cell of them ({list}): the blocks around them failed the Min distinct holes rule ({minHoles}) or the search, so the model puts the grade away from where it was drilled. Set Min distinct holes to 1 (those blocks are flagged as informed by one hole), or widen the search.", { k: result.topUnsupported.unsupported.length, n: result.topUnsupported.checked, minHoles: result.params?.minHoles ?? "—", list: result.topUnsupported.unsupported.slice(0, 3).map((u) => `${u.hole_id ? `${u.hole_id} ` : ""}${u.value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}${u.nearestM != null ? tr(", nearest block {m} m", { m: Math.round(u.nearestM) }) : ""}`).join("; ") + (result.topUnsupported.unsupported.length > 3 ? ", …" : "") })}</div>
              )}
              {result.topUnsupported?.unsupported.length > 0 && result.topUnsupported.outsideGrid > 0 && <div style={{ color: "var(--color-text-secondary)" }}>{tr(result.topUnsupported.outsideGrid === 1 ? "One more of the highest composites lies outside this grid and was not checked." : "{n} more of the highest composites lie outside this grid and were not checked.", { n: result.topUnsupported.outsideGrid })}</div>}{/* #2456 */}
              {unsampledResultLine(result.params, symbol) && <div style={{ color: result.params.unsampledFilledM != null ? "var(--color-text-secondary)" : "var(--color-warn-text)" }}>{unsampledResultLine(result.params, symbol)}</div>}{/* #2417 */}
              {result.beyondShare > 0 && <div style={{ color: result.beyondShare > 0.1 ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{tr(nonMetal ? "{p} % of the estimated value is in blocks above or below every sample that informs them (Grade-tonnage gives it per cut-off)." : "{p} % of the estimated metal is in blocks above or below every sample that informs them (Grade-tonnage gives it per cut-off).", { p: Math.round(result.beyondShare * 1000) / 10 })}</div>}{/* #2417 */}
              {result.nearUnsampledShare > 0 && <div style={{ color: result.nearUnsampledShare > 0.1 ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{tr(chips ? (nonMetal ? "{p} % of the estimated value ({n} blocks) is in blocks whose nearest drilling was never sampled for {el}: the value was carried across unsampled chips, which is unknown here (Unsampled metres inside a sampled hole decides how it is read)." : "{p} % of the estimated metal ({n} blocks) is in blocks whose nearest drilling was never sampled for {el}: the grade was carried across unsampled chips, which is unknown here, not barren (Unsampled metres inside a sampled hole reads it as barren).") : (nonMetal ? "{p} % of the estimated value ({n} blocks) is in blocks whose nearest drilling was never sampled for {el}: the value was carried across unsampled core, which is unknown here (Unsampled metres inside a sampled hole decides how it is read)." : "{p} % of the estimated metal ({n} blocks) is in blocks whose nearest drilling was never sampled for {el}: the grade was carried across unsampled core, which is unknown here, not barren (Unsampled metres inside a sampled hole reads it as barren)."), { p: Math.round(result.nearUnsampledShare * 1000) / 10, n: result.nearUnsampledCount.toLocaleString(), el: symbol })}</div>}{/* #2596 */}
              {result.fromLogShare > 0 && <div style={{ color: "var(--color-text-secondary)" }}>{tr(nonMetal ? "About {p} % of the estimated value comes from the readings of the log \"{log}\" that filled the unsampled metres (Grade-tonnage gives it per cut-off)." : "About {p} % of the estimated metal comes from the readings of the log \"{log}\" that filled the unsampled metres (Grade-tonnage gives it per cut-off).", { p: Math.round(result.fromLogShare * 1000) / 10, log: result.params.unsampledLog })}</div>}{/* #2721 */}
              {result.params?.supportScoredAgainstM > 0 && <div style={{ color: "var(--color-text-secondary)" }}>{tr("No search radius: support was scored against {m} m (twice the median hole spacing); a block farther than that from every sample, and not between holes, is unsupported.", { m: result.params.supportScoredAgainstM.toLocaleString() })}</div>}{/* #1411 */}
              {result.params?.restrictedToVolume && <div style={{ color: "var(--color-text-secondary)" }}>{tr("Restricted to {v}.", { v: result.params.restrictedToVolume })}</div>}{/* #1410 */}
              {/* TASKS.csv #676 — passing the hole rule while one hole carries nearly all the weight */}
              {result.dominatedCells > 0 && (
                <div style={{ color: "var(--color-warn-text)" }}>
                  {tr("{dominatedCells} of the estimated blocks ({v}%) use two or more holes, but one carries at least 95% of the weight: in effect a single-hole estimate. Raising Min distinct holes does not change it.", { dominatedCells: result.dominatedCells.toLocaleString(), v: ((result.dominatedCells / Math.max(1, result.blocksEstimated)) * 100).toFixed(0) })}</div>
              )}
              {/* TASKS.csv #265 */}
              {collarsWithoutDepth > 0 && (
                <div style={{ color: "var(--color-warn-text)" }}>
                  {tr("{collarsWithoutDepth} collar(s) have no recorded length and no survey record: they add nothing to the grid's depth (none is assumed).", { collarsWithoutDepth })}</div>
              )}
              {/* TASKS.csv #91/#92 */}
              {result.supportCounts && result.blocksEstimated > 0 && (
                <div style={{ marginTop: 6, padding: "8px 9px", background: "#f5f7f9", border: "1px solid #e2e6ea", borderRadius: 6, lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 600, color: "var(--color-text-secondary)", marginBottom: 4 }}>{tr("Data support")}</div>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    {["interpolated", "extrapolated", "unsupported"].map((k) => ( /* #2066: unsupported within reach */
                      <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--color-text-secondary)" }}>
                        <span style={{ width: 10, height: 10, borderRadius: 2, background: SUPPORT_COLORS[k], display: "inline-block" }} />
                        {supportInReach(result.supportCounts, supportBeyondReach(result))[k].toLocaleString()} {k}
                      </span>
                    ))}
                  </div>
                  <div style={{ marginTop: 5, color: "var(--color-warn-text)" }}>
                    {summarizeSupport(result.supportCounts, { beyond: supportBeyondReach(result) })}
                    {supportBeyondReach(result) > 0 && <>{" "}{tr("{n} more blocks of the grid's box lie beyond every composite's reach: not estimated, and not counted here.", { n: supportBeyondReach(result).toLocaleString() })}</>}{/* #2066 */}
                  </div>
                  <div style={{ marginTop: 5, color: "var(--color-text-muted)" }}>{tr("Only blocks whose composites, from at least two holes, bracket them on all three axes count as interpolated. The rest are carried outward from the data, not between it: real numbers, but not interpolations.")}</div>
                </div>
              )}
              {/* TASKS.csv #3014 — the set's other elements, on the same blocks */}
              {result.members?.length > 0 && (
                <div style={{ marginTop: 4, color: "var(--color-text-secondary)", lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 600 }}>{tr("Also estimated on the same grid (added with {symbol} as a set):", { symbol: result.params?.element || symbol })}</div>
                  {result.members.map((m) => <div key={m.element} style={{ color: m.blocks ? undefined : "var(--color-warn-text)" }}>{m.blocks ? tr("{el} ({method}): {blocks} blocks from {n} composites, mean {mean} {unit}", { method: tr(ESTIMATION_METHODS.find((x) => x.id === (m.method || method))?.label || m.method || method) /* #3164 */, el: m.element, blocks: m.blocks.toLocaleString(), n: m.composites.toLocaleString(), mean: m.mean != null ? +m.mean.toPrecision(3) : "—", unit: gradeUnitLabel(m.element, m.unit) }) : tr("{el}: no samples to estimate from; not added.", { el: m.element })}
                    {m.blocks > 0 && <span>{"; "}{m.cap != null ? tr("capped at {cap} {unit} ({k} of {n} samples)", { cap: m.cap, unit: gradeUnitLabel(m.element, m.unit), k: (m.capAudit?.nCapped ?? 0).toLocaleString(), n: (m.capAudit?.nSamples ?? 0).toLocaleString() }) : tr("not capped")}</span>}{/* #3271 */}
                    {m.check?.estimate?.mean != null && <div style={{ paddingInlineStart: 12 }}>{tr("check: composites {c}, nearest neighbour {nn}, estimate {e} {unit} ({d} against the nearest neighbour)", { c: m.check.composites.mean != null ? +m.check.composites.mean.toPrecision(3) : "—", nn: m.check.nn.mean != null ? +m.check.nn.mean.toPrecision(3) : "—", e: +m.check.estimate.mean.toPrecision(3), unit: gradeUnitLabel(m.element, m.unit), d: m.check.departPct != null ? `${m.check.departPct > 0 ? "+" : ""}${m.check.departPct.toFixed(1)} %` : "—" })}</div>}{/* #3271 */}
                    {m.blocks > 0 && m.checkNn && m.checkPoints && <details style={{ paddingInlineStart: 12 }}><summary style={{ cursor: "pointer" }}>{tr("Swath plots for {el}", { el: m.element })}</summary>{/* TASKS.csv #3384 — the swaths of each member, as the primary has */}<EstimateCheck cells={m.cells} nnCells={m.checkNn} points={m.checkPoints} unit={gradeUnitLabel(m.element, m.unit)} symbol={m.element} method={m.method || result.params.method /* #3164: the member's own method */} epsg={stampEpsg(project)} composited={result.params.composited !== false} /></details>}
                  </div>)}
                </div>
              )}
              </CautionFold>
              {result.blocksEstimated > 0 && result.nnCells && <EstimateCheck cells={result.cells} nnCells={result.nnCells} points={result.checkPoints} unit={gradeUnitLabel(symbol, unit) /* #2218: display only */} symbol={symbol} method={result.params.method} epsg={stampEpsg(project)} composited={result.params.composited !== false} />}
              {result.blocksEstimated > 0 && result.cvRun && <GradeEstimationCrossVal run={result.cvRun} params={result.params} symbol={symbol} unit={unit} method={result.params.method} epsg={stampEpsg(project)} />}{/* #4963 */}
              {result.blocksEstimated > 0 && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                  <input placeholder={modelName.trim() ? "" : resultName() /* #1737 — the name the result will get, not the form's current settings */} value={modelName} onChange={(e) => { setModelName(e.target.value); setAdded(false); setAddedSupport(false); }} style={{ ...inp, flex: 1, width: "auto" }} />
                  <button type="button" onClick={() => setGtOpen(true)} className="gs-btn" style={{ padding: "7px 12px", width: "auto" }} title={tr("Tonnage and mean grade above a series of cut-offs, for this result (an exploration target, not a Mineral Resource)")}>{tr("Grade-tonnage…")}</button>{/* #1577 */}
                  {added && result.params?.set && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("{el} is shown; the set's other elements are added hidden: they share the blocks, so show one at a time.", { el: result.params.element || symbol })}</span>}{/* #3286 (5) */}
                </div>
              )}
              {/* TASKS.csv #92 — the index as its own block model. This IS the "where is this model
                  well constrained" field the design doc asked for, and making it a normal block model
                  means it renders, slices, sections and exports through the existing voxel viewer with
                  no new display code at all. */}
              {result.supportCounts && result.blocksEstimated > 0 && (
                <div style={{ marginTop: 6 }}>
                  <button onClick={addSupportModel} className="gs-btn" style={{ padding: "7px 12px", width: "auto" }}>
                    {addedSupport ? tr("Added ✓") : tr("Add Data Support Index as a separate block model")}
                  </button>
                </div>
              )}
              {result.variogram && result.blocksEstimated > 0 && (
                <div style={{ marginTop: 6 }}>
                  <button onClick={addKvModel} className="gs-btn" style={{ padding: "7px 12px", width: "auto" }} title={tr("Kriging variance: how well the samples' layout constrains each block under this variogram. It ignores the grades, so it is not an error bar on the estimate.")}>
                    {addedKv ? tr("Added ✓") : tr("Add kriging variance as a separate block model")}
                  </button>
                </div>
              )}
            </div>
          )}
          {gtOpen && result && <GradeTonnageModal model={{ name: resultName(), source: `estimate-${result.params?.method || method}`, cells: result.cells, params: result.params }} setModels={result.params?.set ? (result.members || []).filter((m) => m.cells.length).map((m) => ({ name: `${m.element} estimate`, cells: m.cells, params: m.params })) : null /* #3014 part b — the set before it is added */} epsg={stampEpsg(project)} onClose={() => setGtOpen(false)} />}{/* #1577 */}
          <div data-mcp="estimate-not-resource" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "8px 9px", lineHeight: 1.5 }}>
            <strong>{tr("Not a resource estimate.")}</strong>{" "}<MoreFold summary={tr("Why")} style={{ display: "inline-block", marginBottom: 0 }}>{tr("This interpolated block model is for visualizing and targeting mineralization. Nothing it produces is a Mineral Resource under NI 43-101 or JORC; do not report it publicly as one (that needs an estimate by a Qualified Person).")}</MoreFold></div>
      </div>) },
  ];
  return <StepDialog title={tr("Grade estimation → block model")} width="min(760px, 95vw)" onClose={onClose} steps={steps} at={stepAt} onAt={setStepAt} help={helpCard} />;
}


const fieldLabel = { fontSize: "var(--font-size-sm)", color: "#55606e", display: "flex", flexDirection: "column", gap: 4 };
const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "#1a2028", fontSize: "var(--font-size-base)", fontFamily: "inherit", width: 150 };
