import { LAYER_META } from "../lib/layers.js"; // TASKS.csv #1215
import CompositeLengthNote from "./CompositeLengthNote.jsx"; // TASKS.csv #2549
import React, { useEffect, useMemo, useRef, useState } from "react";
import { DriftSelect } from "./GradeEstimationDrift.jsx"; // TASKS.csv #4964
import { detrendPoints, driftTermsOf } from "../lib/drift.js";
import { makeVariogramClient } from "../lib/variogramClient.js"; // TASKS.csv #3009 — the pair loop in a worker
import { Play } from "./icons.js";
import { gradeUnitLabel } from "../lib/geochem.js";
import { compositeDownholeSliced, samplePointsSliced } from "../lib/compositeSliced.js"; // TASKS.csv #3111 — compositing and placing in slices of holes // gradeUnitLabel: #2429
import { heightsPrint } from "../lib/heightsPrint.js"; // TASKS.csv #5543
import { sendVariogramToEstimation, sendFlatSearchToEstimation, anisotropyFromFits, rememberAnisotropy, forgetAnisotropy, anisotropyPopulationKey, keepAnisotropyFit } from "../lib/estimateMemory.js"; // TASKS.csv #3273; the rest: #3079 / #3080; population: #4850
import { excludeQAQC, labAssays } from "../lib/qaqc.js"; // TASKS.csv #266 — same QAQC exclusion the estimator uses; labAssays: #1744
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #2552
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2552
import { makeRunCache } from "../lib/runCache.js"; // TASKS.csv #3061
import { desurveyHole } from "../lib/desurvey.js";
import {
  fitVariogramModel, /* experimentalVariogram, directionRow: in the worker since #3009 */ MIN_HOLE_PAIRS /* #3285 */, variogramModelValue, VARIOGRAM_MODELS, verticalShare /* #3015 */, holeAttitudes, attitudeOf /* #4962 */,
  VALUE_TRANSFORMS, applyValueTransform, groupPointsByDomain, variogramStationarity, siteSpacingLag, lagsShortOfSpacing, downholeLinePoints /* #1843 */, DIRECTION_TABLE, longestDirection /* #1996 */, wellFittedDirections, directionVector /* #3385 */ } from "../lib/variogram.js";
import { trendFromDirections, describeTrend, directionSpreadDeg, TREND_MIN_SPREAD_DEG } from "../lib/trend.js"; // TASKS.csv #3385; spread: #3787 / #3825
import { holeSpacingSummary } from "../lib/holeSpacing.js"; // TASKS.csv #2221
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import MoreFold from "./MoreFold.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune folds, with their changed count
import ErrorDetails from "./ErrorDetails.jsx"; // TASKS.csv #5287
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5287 — a failed run: what failed, how to go on, the raw words behind More
import CautionFold from "./CautionFold.jsx"; // TASKS.csv #4073 — the fold says how many cautions and the worst one
import { useStore } from "../lib/store.jsx"; // TASKS.csv #135 — project desurvey method
import { cleanTrend, trendBasis } from "../lib/trend.js"; // TASKS.csv #2424 — the block-estimation trend's plane
import { flattenOnSurface } from "../lib/flattenOnSurface.js"; // TASKS.csv #2710 — pairs below a modelled contact
import { heightsOfSurface, heightsOfGround } from "../lib/estimationHeights.js"; // #5578 — the same heights as Grade estimation
import { terrainGroundAt } from "../lib/viewer/geomath.js"; // TASKS.csv #5543
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js"; // #2710 — repeated surface names told apart
import { arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { fontSizes } from "../lib/theme.js"; // TASKS.csv #385 — SVG font-size attributes on the type scale
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { noCollarsNotice } from "../lib/noCollars.js"; // TASKS.csv #1841
import { domainLayerChoices, foldDomainRows } from "../lib/domainLayers.js"; // TASKS.csv #1571; foldDomainRows: #2427
import UnsampledChoice, { useUnsampled, unsampledResultLine } from "./UnsampledChoice.jsx"; // TASKS.csv #2417 / #2542
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";

// TASKS.csv #147 — variogram / spatial-continuity analysis per domain.
//
// This modal is the missing prerequisite that estimation.js's header and GradeEstimationModal both
// name explicitly: "kriging needs a fitted variogram model (nugget/sill/range from an experimental
// variogram the user would build and fit interactively) as a genuine prerequisite step". This builds
// and fits that variogram. It does NOT make GeoStrix a kriging engine, and the copy in here is written
// to keep saying so — TASKS.csv #257-#270 (the NI 43-101/QP review) did deliberate work to stop this
// app implying more rigour than it has, and a variogram plot is exactly the kind of screen that could
// quietly undo that. Nothing here is wired into makeCellEstimator; the estimators remain NN/IDW.
//
// What a user gets out of it, honestly stated: a defensible search radius (the fitted range), a
// nugget/sill ratio (how much of the variability is unresolvable short-scale noise), and directional
// ranges to check the anisotropy azimuth/dip they'd otherwise be typing in from geological judgement
// alone. Those are real, immediately usable numbers for the tools that DO exist.
export default function VariogramModal({ assays: assaysAll, assayElements, layers, collars, survey, onClose, checkedHoleIds = null, modelArea = null /* #2544 */ }) {
  // TASKS.csv #2544 — the samples from the checked holes, by default when Model area says so (the Grade shell's and the estimate's rule)
  const checkedN = checkedHoleIds ? collars.filter((c) => checkedHoleIds.has(c.hole_id)).length : collars.length;
  const [samplesFrom, setSamplesFrom] = useState(() => (modelArea === "checked" && checkedHoleIds?.size ? "checked" : "all"));
  const assays = useMemo(() => (samplesFrom === "checked" && checkedHoleIds?.size ? assaysAll.filter((a) => checkedHoleIds.has(a.hole_id)) : assaysAll), [assaysAll, samplesFrom, checkedHoleIds]);
  // TASKS.csv #135 — the variogram must be computed on sample points sitting on the SAME traces the
  // 3D view and the estimator use. This modal and #135's selectable desurvey method were built by two
  // agents working concurrently, so this caller was written against the pre-#135 4-argument signature
  // and silently fell back to the default method — meaning a project set to, say, tangential would
  // have had its variogram computed on minimum-curvature traces. Same store field GradeEstimationModal
  // reads.
  const { desurveyMethod, customLayers = [], structuralTrends, setStructuralTrends, generatedSurfaces = [], terrain, getProjectToken } = useStore(); // getProjectToken: #4659 // customLayers: TASKS.csv #1571; structuralTrends: #2424 (read only); generatedSurfaces: #2710
  // TASKS.csv #2710 — a generated surface (a Top of a unit) the in-plane pairs may follow: the composites flattened on it
  const flatSurfaces = useMemo(() => generatedSurfaces.filter((x) => x.vertices?.length >= 9 && x.indices?.length >= 3), [generatedSurfaces]);
  const flatLabels = useMemo(() => surfaceOptionLabels(flatSurfaces), [flatSurfaces]);
  // TASKS.csv #2424 — the trend chosen for block estimation, whose plane (normal = its minor axis) the in-plane pairs may follow
  const estTrend = useMemo(() => { const id = structuralTrends?.use?.estimation; const t = id && (structuralTrends.trends || []).find((x) => x.id === id); return t ? cleanTrend(t) : null; }, [structuralTrends]);

  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  // TASKS.csv #1744 — only elements with a lab value; #2552 / #2429 — the element last used here, else the project's lead commodity
  const symbols = useMemo(() => { const has = new Set(); for (const a of excludeQAQC(labAssays(assays || []))) for (const k in a.values || {}) if (Number.isFinite(a.values[k])) has.add(k); return assayElements.map((e) => e.symbol).filter((s) => has.has(s)); }, [assayElements, assays]);
  const lead = useLeadCommodity();
  const [symbol, setSymbolRaw] = useState(() => preferredElement(symbols, "grade", lead) || symbols[0] || "Au");
  const setSymbol = (v) => { setSymbolRaw(v); rememberElement("grade", v); }; // #4232 (1)
  const unit = elementUnits[symbol] || "ppm";
  const [sentToEst, setSentToEst] = useState(null); // TASKS.csv #3273
  // TASKS.csv #3273 — a semivariance with separators and its squared unit (the review read 'nugget 22800000' with none); transformed values have no grade unit
  const semi = (v) => { const t = Number.isFinite(v) && Math.abs(v) >= 1000 && Math.abs(v) < 1e15 ? Math.round(v).toLocaleString() : fmtNum(v); return result?.transform === "none" && Number.isFinite(v) ? `${t} ${gradeUnitLabel(symbol, unit)}²` : t; };

  // --- input / compositing (mirrors GradeEstimationModal so the variogram characterises the SAME
  // support the estimator would consume; see the module header of lib/variogram.js for why a variogram
  // over ragged raw intervals is not meaningful) ---
  const [compositeLength, setCompositeLength] = useState(2);
  const [minCoverage, setMinCoverage] = useState(0.5);
  const [domainKey, setDomainKey] = useState("");
  const [domainValue, setDomainValue] = useState("__all__");
  // TASKS.csv #1413 (review #1352) — a layer of numbers (Silvertip's RQD %) is not a domain: every distinct value became one
  // TASKS.csv #1571 (review #1497, Lawyers) — custom layers (Lawyers' Min Domain) are domains too
  const domainChoices = useMemo(() => domainLayerChoices(layers, customLayers, (k) => tr(LAYER_META[k]?.label || k)), [layers, customLayers]);
  const domainChoice0 = domainChoices.find((c) => c.key === domainKey) || null;
  const domainFold = useMemo(() => (domainChoice0 ? foldDomainRows(domainChoice0.rows) : null), [domainChoice0]); // #2427
  const domainChoice = domainChoice0 && domainFold ? { ...domainChoice0, rows: domainFold.rows } : domainChoice0;

  const [transform, setTransform] = useState("none");
  const [drift, setDrift] = useState("none"); // TASKS.csv #4964 — a drift removed before pairing: the residuals' variogram, for kriging with that drift
  const [estimator, setEstimator] = useState("matheron"); // TASKS.csv #1996
  const lastRun = React.useRef(null); // #1996 — the last run's points and settings, for the direction table
  // TASKS.csv #3061 — the composites (and the points the variogram pairs) kept between Compute presses while what makes them is the same:
  // the same points array also goes to the worker only once (lib/variogramClient.js names it by identity)
  const compCache = React.useRef(null), pointCache = React.useRef(null), flatCache = React.useRef(null);
  const driftCache = React.useRef(null); // #4964
  if (!compCache.current) { compCache.current = makeRunCache(); pointCache.current = makeRunCache(); flatCache.current = makeRunCache(); driftCache.current = makeRunCache(); }
  const [dirTable, setDirTable] = useState(null); // { rows, done } while it fills
  const [capPercentile, setCapPercentile] = useState(98);

  // --- variogram parameters ---
  const [lagDistance, setLagDistance] = useState(0); // 0 => use the suggested value
  const [nLags, setNLags] = useState(12);
  const [lagTolerance, setLagTolerance] = useState(0.5);
  // TASKS.csv #3015 (WA iron review) — on near-vertical drilling the first variogram is the one down the holes (the nugget and the short
  // range); 'All pairs' mixed 2 m downhole pairs with pairs tens of metres apart between holes and read as 'no spatial structure'
  const vertical = useMemo(() => verticalShare(collars, survey) >= 0.9, [collars, survey]);
  const [holeModeUsual] = useState(() => (verticalShare(collars, survey) >= 0.9 ? "downhole" : "all")); // TASKS.csv #5287 — the usual, for the Advanced count
  const [holeMode, setHoleMode] = useState(holeModeUsual);
  const [directional, setDirectional] = useState(false);
  const [trendMade, setTrendMade] = useState(null); // TASKS.csv #3385
  const [kept, setKept] = useState({ symbol: "", downhole: null, across: null, flatSent: false });
  // (kept: see #3080) // TASKS.csv #3080 — the last downhole fit and the last between-holes / in-plane fit of this element, side by side
  const [azimuth, setAzimuth] = useState(0);
  const [dip, setDip] = useState(0);
  const [angleTol, setAngleTol] = useState(22.5);
  const [bandwidth, setBandwidth] = useState(0); // 0 => none
  // TASKS.csv #2424 (review #2325, WA uranium) — pairs in a plane, every azimuth, within ± a half-width across it (bedding); the half-width
  // starts at the composite length (blank = that), the plane at the block-estimation trend's, else horizontal
  const [inPlane, setInPlane] = useState(false);
  const [planeKind, setPlaneKind] = useState("auto"); // "auto" (the trend if one is set for block estimation, else horizontal) | "horizontal"
  const [planeHalf, setPlaneHalf] = useState("");
  const planeChoice = (kind) => {
    if (kind === "ground" && terrain) return { normal: { x: 0, y: 0, z: 1 }, label: tr("below \"{name}\" (flattened)", { name: tr("Ground") }), from: kind, name: tr("Ground"), surface: terrain, zAt: () => heightsOfGround((x, y) => terrainGroundAt(terrain, x, y)) }; // #5543: a loaded terrain, as Grade estimation's 'Heights from'
    const sf = String(kind).startsWith("surface:") ? flatSurfaces.find((x) => `surface:${x.id}` === kind) : null;
    if (sf) return { normal: { x: 0, y: 0, z: 1 }, label: tr("below \"{name}\" (flattened)", { name: flatLabels.get(sf.id) ?? sf.name }), from: kind, name: flatLabels.get(sf.id) ?? sf.name, surface: sf, zAt: () => heightsOfSurface(sf.vertices, sf.indices) }; // #2710
    return planeOf(kind === "horizontal" ? "horizontal" : "auto", estTrend);
  };
  const [model, setModel] = useState("spherical");

  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  // TASKS.csv #3009 (WA iron review) — the pair loop and the direction table run in a worker: on 147,601 composites the window froze
  // 4.3-12 s with no progress and no cancel
  const vgClient = useRef(null);
  if (!vgClient.current) vgClient.current = makeVariogramClient();
  useEffect(() => () => vgClient.current?.stop(), []);

  const srcAssays = useMemo(() => excludeQAQC(assays), [assays]);
  const uns = useUnsampled("variogram", { assays: srcAssays, collars, symbol, unit, elementUnits, layers, customLayers }); // TASKS.csv #2417 / #2542; a picked log: #2721
  // TASKS.csv #4850 — the population a fit comes from: a pair is kept, shown and remembered only when both fits come from the current one
  const checkedKey = useMemo(() => (samplesFrom === "checked" && checkedHoleIds?.size ? [...checkedHoleIds].map(String).sort().join("\u0001") : null), [samplesFrom, checkedHoleIds]);
  const populationOf = () => anisotropyPopulationKey({ samplesFrom: checkedKey ? "checked" : "all", holes: checkedKey, unit, compositeLength, minCoverage, domainKey, domainValue, unsampled: [uns.mode, uns.value, uns.logKey, uns.logFactor, uns.alsoUnassayed].join("|"), model, estimator });
  const population = populationOf();
  const keptAn = kept.symbol === symbol && kept.population === population ? anisotropyFromFits(kept.downhole, kept.across, attitudeOf(holeAttitudes(collars, survey)) /* TASKS.csv #3786; unknown attitudes: #4962 */) : null;
  useEffect(() => { if (kept.symbol !== symbol) return; const an = anisotropyFromFits(kept.downhole, kept.across, attitudeOf(holeAttitudes(collars, survey))); if (an) rememberAnisotropy(kept.projectKey, symbol, an); else forgetAnisotropy(kept.projectKey, symbol); }, [kept, symbol]); // TASKS.csv #3499 — the Grade shell pane offers it too; #4850 — a new pair forgets the old one

  // Distinct values of the chosen domain layer, so a user can run one domain at a time — the whole
  // point of the row ("per domain"): a variogram mixing two geologically different populations
  // measures the contrast between them, not the continuity within either.
  const domainValues = useMemo(() => {
    if (!domainKey) return [];
    const s = new Set();
    (domainChoice?.rows || []).forEach((r) => { if (r.value != null && r.value !== "") s.add(String(r.value)); });
    return Array.from(s).sort();
  }, [domainKey, domainChoice]);

  // TASKS.csv #3500 — the body takes the hole mode and the plane choice as arguments (they shadow the dialog's own), so Compute both can run Downhole pairs and then In the plane
  const run = () => runAs(holeMode, inPlane);
  const runAs = (holeMode, inPlane) => new Promise((done) => {
    if (metresBlock()) { setError(metresBlock()); done(); return; } // TASKS.csv #5340: pairs are measured across and up
    setError(""); setResult(null); setRunning(true);
    const projectKey = getProjectToken().key; // TASKS.csv #4659 — the fit is this project's, also when sent after another is shown
    // Deferred so "Running…" actually paints before the O(n^2) pair loop blocks the main thread. A
    // timer, not requestAnimationFrame — rAF never fires in a hidden window, which strands the run
    // forever (the exact bug TASKS.csv #258's verification found in GradeEstimationModal).
    setTimeout(async () => {
      try {
        // TASKS.csv #3061 — composited and placed once per element / length / coverage / domain layer / unsampled reading / hole mode
        const comp = (await compCache.current.getAsync([srcAssays, uns.ready, uns.mode, uns.value, uns.logKey, uns.logFactor, uns.alsoUnassayed, layers, customLayers, symbol, unit, elementUnits, compositeLength, minCoverage, domainChoice ? domainChoice.rows : null, collars, survey, desurveyMethod, holeMode], async () => {
          const filled = uns.apply(srcAssays); // #2417 / #2542 — barren: the unsampled metres filled at the typed value
          // TASKS.csv #3111 — the first Compute for an element / length / domain froze the window about 1 s on 147,000 samples: the compositing
          // and the placing now run in slices of whole holes, a task each (the same composites and points)
          const intervals = await compositeDownholeSliced(filled.assays, symbol, unit, elementUnits, {
            length: compositeLength, minCoverage,
            domainRows: domainChoice ? domainChoice.rows : null, // #1571
          });
          if (!intervals.length) return { filled, intervals };
          await new Promise((r) => setTimeout(r, 0));
          const { points: placed3d, dropped: dropped3d } = await samplePointsSliced(intervals, collars, survey, desurveyHole, desurveyMethod); // #135
          // TASKS.csv #1843 — Downhole only needs depths: the holes that could not be placed in 3D are placed by depth along the hole
          const byDepth = holeMode === "downhole" ? downholeLinePoints(intervals, new Set(placed3d.map((p) => p.hole_id))) : { points: [], holes: 0 };
          return { filled, intervals, byDepth, allPoints: byDepth.points.length ? [...placed3d, ...byDepth.points] : placed3d, dropped: Math.max(0, dropped3d - byDepth.points.length) };
        })).value;
        const { filled, intervals, byDepth, allPoints, dropped } = comp;
        if (!intervals.length) { setError(tr("Compositing produced no intervals — check the element and composite length.")); setRunning(false); done(); return; }
        if (!allPoints.length) { setError(collars.length ? tr("No composite could be placed in 3D — check that holes have collars and (ideally) survey data.") : noCollarsNotice(tr("the variogram"), layers, srcAssays).text); setRunning(false); done(); return; } // #1841 — no collars at all: say what is waiting

        // #3061 — the domain's points and their transform, kept with the composites they come from
        const pick = pointCache.current.get([allPoints, domainKey, domainValue, transform, capPercentile], () => {
          let points = allPoints, domainLabel = null;
          if (domainKey && domainValue !== "__all__") {
            points = groupPointsByDomain(allPoints).get(domainValue === "__none__" ? null : domainValue) || [];
            domainLabel = domainValue === "__none__" ? "(no domain)" : domainValue;
          }
          return { points, domainLabel, tf: points.length >= 20 || !domainLabel ? applyValueTransform(points, transform, capPercentile) : null }; // p95 / floor: #1746
        }).value;
        const { points, domainLabel } = pick;
        if (domainLabel) {
          if (points.length < 20) {
            setError(tr("Domain \"{domainLabel}\" has only {points} composites — too few for a variogram worth reading (a lag bin needs ≈ 30 pairs to mean anything).", { domainLabel, points: points.length }));
            setRunning(false); done(); return;
          }
        }

        const { points: tPoints0, capValue, p95: tP95 = null, floor: tFloor = null } = pick.tf; // p95 / floor: #1746; kept: #3061
        // TASKS.csv #4964 — the least-squares drift through the (transformed) values comes off them: pairs of residuals. Kept per points and drift
        const tPoints = drift === "none" ? tPoints0 : driftCache.current.get([tPoints0, drift], () => detrendPoints(tPoints0, driftTermsOf(drift)).points).value;
        // TASKS.csv #1027 — downhole pairs: the downhole spacing; all / between-hole pairs: the spacing between holes
        // TASKS.csv #3403 — the two lag suggestions are grid searches over every point (128 + 117 ms on 147,601 composites): in the worker, which holds the points
        const sug = await vgClient.current.suggest(tPoints, { between: holeMode !== "downhole", lag: true });
        const between = holeMode === "downhole" ? null : sug.between;
        // TASKS.csv #2221 — the drill sites of the holes in this run (collars within 25 m are one site)
        const holesIn = new Set(tPoints.map((p) => p.hole_id));
        const spacing = holeMode === "downhole" ? null : holeSpacingSummary((collars || []).filter((c) => holesIn.has(c.hole_id)));
        const site = holeMode === "between" ? siteSpacingLag(spacing) : null;
        const suggested = site ? site.lag : between != null ? between / 4 : sug.lag; // a quarter of it, as ordinary kriging's fit
        let lag = lagDistance > 0 ? lagDistance : Math.max(1, Math.round(suggested || 10));
        let nLagsUsed = site && !(lagDistance > 0) ? Math.max(nLags, site.nLags) : nLags; // #2221 — auto lag between sites: out to the farthest one

        const usePlane = inPlane ? planeChoice(planeKind) : null, half = Number(planeHalf) > 0 ? Number(planeHalf) : compositeLength; // #2424
        // TASKS.csv #3015 — in the plane with no lag typed: the median hole spacing, out to a third of the drilling's width (the in-plane
        // default stopped at 60 m with holes 22 m apart)
        let planeLagFrom = null;
        if (usePlane && !(lagDistance > 0)) {
          const sp = spacing || holeSpacingSummary((collars || []).filter((c) => holesIn.has(c.hole_id)));
          if (sp?.medianM > 0) {
            let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
            for (const p of tPoints) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
            lag = Math.max(1, Math.round(sp.medianM));
            nLagsUsed = Math.min(60, Math.max(nLags, Math.ceil(Math.max(x1 - x0, y1 - y0) / 3 / lag)));
            planeLagFrom = sp.medianM;
          }
        }
        // TASKS.csv #2710 — below a surface: each composite's elevation becomes its depth below it, then the pairs are level within ± half
        let vgPoints = tPoints, flatOutside = 0, flatFolded = 0;
        if (usePlane?.surface) {
          const fl = flatCache.current.get([tPoints, usePlane.surface], () => flattenOnSurface(tPoints, usePlane.zAt())).value; // #3061 — kept too
          vgPoints = fl.points; flatOutside = fl.outside; flatFolded = fl.folded;
          if (vgPoints.length < 20) { setError(tr("Only {n} composites lie over \"{name}\": too few to pair below it.", { n: vgPoints.length, name: usePlane.name })); setRunning(false); done(); return; }
        }
        const direction = usePlane ? { plane: { normal: usePlane.normal, halfWidth: half } } : directional
          ? { azimuth, dip, angleTol, bandwidth: bandwidth > 0 ? bandwidth : null }
          : null;
        const vg = await vgClient.current.variogram(vgPoints, { lagDistance: lag, nLags: nLagsUsed, lagTolerance, holeMode, direction, estimator }); // estimator: #1996; vgPoints: #2710; in the worker: #3009
        lastRun.current = { points: vgPoints, base: { lagDistance: lag, nLags: nLagsUsed, lagTolerance, holeMode, estimator }, model }; setDirTable(null); // #1996
        const fit = fitVariogramModel(vg.bins, { model });
        if (fit && transform === "none" && fit.range > 0 && vg.maxReliableLag > 0 /* #4707 — no reliable lag: no anisotropy from it */) { const f = { range: fit.range, nugget: fit.nugget, sill: fit.sill, rSquared: fit.rSquared, lag, label: usePlane ? usePlane.label : "" }; const side = holeMode === "downhole" ? "downhole" : holeMode === "between" || usePlane ? "across" : null, at = { symbol, projectKey, population: populationOf() }; if (side) setKept((k) => keepAnisotropyFit(k, at, side, f)); } // #3080; by population: #4850
        setResult({
          projectKey, vg, fit, lag, suggested, capValue, domainLabel, spacing, nLagsUsed, fromSites: !!site, heights: usePlane?.surface ? { from: usePlane.from, print: heightsPrint(usePlane.from, { surfaces: generatedSurfaces, terrain }) } : null /* #5543 */, planeLagFrom, // #2221; planeLagFrom: #3015
          nLagsTyped: nLags, plane: usePlane ? { label: usePlane.label, half, outside: flatOutside, folded: flatFolded } : null, holeMode, compositeLength, medianSampleM: medianSampleLength(srcAssays, symbol), // #2424
          nComposites: points.length, dropped, transform, model, tP95, tFloor, drift, // #1746; drift: #4964
          byDepthHoles: byDepth.holes, // #1843
          nIntervals: intervals.length, unsampled: uns.params(filled), // #2417
        });
      } catch (e) {
        if (!e?.cancelled) setError(describeError(runFailure(tr("Variogram calculation failed."), e))); // #3009 — Cancel says nothing; #5287
      }
      setRunning(false);
      done();
    }, 40);
  });
  const runBoth = async () => { await runAs("downhole", false); await runAs("all", true); }; // #3500: the second result stays on screen, with the Anisotropy line under it

  // ---------------------------------------------------------------------------------------------
  // Plot. Plain inline SVG (no chart dependency — same approach as the other small plots in here).
  const plot = useMemo(() => {
    if (!result) return null;
    const { vg, fit } = result;
    const pts = vg.bins.filter((b) => b.gamma != null);
    if (!pts.length) return null;
    const W = 640, H = 300, ML = 62, MR = 14, MT = 12, MB = 40;
    const xMax = arrMax(pts.map((b) => b.h)) * 1.05;
    const yMax = Math.max(arrMax(pts.map((b) => b.gamma)), vg.variance, fit ? fit.sill : 0) * 1.12 || 1;
    const X = (h) => ML + (h / xMax) * (W - ML - MR);
    const Y = (g) => H - MB - (g / yMax) * (H - MT - MB);
    const maxPairs = arrMax(pts.map((b) => b.nPairs));
    const curve = fit
      ? Array.from({ length: 121 }, (_, i) => {
          const h = (xMax * i) / 120;
          return `${i === 0 ? "M" : "L"}${X(h).toFixed(1)},${Y(variogramModelValue(h, { model: fit.model, nugget: fit.nugget, sill: fit.sill, range: fit.range })).toFixed(1)}`;
        }).join(" ")
      : null;
    const fmtY = (v) => (yMax < 0.01 ? v.toExponential(1) : yMax < 10 ? v.toFixed(3) : v.toFixed(0));
    return { W, H, ML, MR, MT, MB, xMax, yMax, X, Y, pts, maxPairs, curve, fmtY };
  }, [result]);

  const nPairsLow = result && result.vg.bins.some((b) => b.nPairs > 0 && b.nPairs < 30);
  // TASKS.csv #3285 — between holes, lags with 30 pairs or more that come from under MIN_HOLE_PAIRS pairs of holes
  const holePairsLow = result && result.holeMode === "between" && result.vg.bins.some((b) => b.nPairs >= 30 && b.holePairs != null && b.holePairs < MIN_HOLE_PAIRS);
  const fitWeak = result && result.fit && result.fit.rSquared != null && result.fit.rSquared < 0.5;
  // TASKS.csv #2065 — the first lag does not clear 30 pairs (Between holes on Woodjam Cu): the fitted nugget is not read from the data
  const nuggetFree = !!(result && result.fit && !(result.vg.reliableFromLag > 0 && result.vg.reliableFromLag <= result.lag * 1.01));
  const stat = result ? variogramStationarity(result.vg, result.fit) : null; // TASKS.csv #1576

  // TASKS.csv #4073 — the dialog as steps on the shared StepDialog (Data, Model, Run): the answers that matter in each, every other setting in its Fine-tune fold, the notes in Help.
  const [stepAt, setStepAt] = useState(0);
  const col = { display: "flex", flexDirection: "column", gap: 14, width: "100%" };
  const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };
  const canRun = !(running || !symbols.length || !uns.ready || metresBlock() /* #5340 */);
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
<div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 2 }}>{tr("Experimental variogram + fitted nugget / sill / range, from composited assays. {collars} holes, {assays} raw intervals loaded.", { collars: samplesFrom === "checked" ? checkedN : collars.length, assays: assays.length })}</div>
    </details>
  );
  // TASKS.csv #5287 — the short labels of the Advanced fold's changed count (the controls keep their own)
  const adv = { samples: tr("Samples from"), coverage: tr("Min coverage (%)"), transform: tr("Value transform"), drift: tr("Drift"), estimator: tr("Estimator"), capPct: tr("Cap percentile"), lagTol: tr("Lag tolerance"), pairs: tr("Pairs"), directional: tr("Directional"), inPlane: tr("Plane") };
  const samplesUsual = modelArea === "checked" && checkedHoleIds?.size ? "checked" : "all";
  const changedOnce = (pairs) => [...new Set(changedOf(pairs))];
  const steps = [
    { key: "data", label: tr("Data"), primary: { label: tr("Next: model") }, render: () => (
      <div style={col}>
        <div style={row}>
            <label style={fieldLabel}>{tr("Element")}<select value={symbol} onChange={(e) => setSymbol(e.target.value)} style={inp}>
                {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s] || "ppm")})</option>)}{/* #2429 */}
              </select>
            </label>
            <label style={fieldLabel} title={tr("A variogram assumes a common support — every sample the same volume. Compositing to a fixed length is what provides that; raw ragged intervals do not.")}>{tr("Composite length (m)")}<NumberInput min="0.1" value={compositeLength} onChange={(n) => setCompositeLength(n)} style={inp} />
              <CompositeLengthNote assays={srcAssays} symbol={symbol} length={compositeLength} onUse={(m) => { setCompositeLength(m); setResult(null); }} variogram />{/* #2549 */}
            </label>
            <label style={fieldLabel}>{tr("Domain layer")}<select value={domainKey} onChange={(e) => { setDomainKey(e.target.value); setDomainValue("__all__"); }} style={inp}>
                <option value="">{tr("(none)")}</option>
                {domainChoices.map((c) => <option key={c.key} value={c.key}>{c.custom ? tr("{name} (custom layer)", { name: c.label }) : c.label}</option>)}
              </select>
            </label>
            {domainFold?.folded.length > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", gridColumn: "1 / -1" }}>{tr("Spellings that differ only by case or spaces are one domain here: {list}.", { list: domainFold.folded.map((f) => f.codes.join(" = ")).join("; ") })}</div>}{/* #2427 */}
            {domainKey && (
              <label style={fieldLabel} title={tr("A variogram over two geologically different populations measures the contrast between them, not the continuity within either — run one domain at a time.")}>{tr("Domain")}<select value={domainValue} onChange={(e) => setDomainValue(e.target.value)} style={inp}>
                  <option value="__all__">{tr("All domains together")}</option>
                  {domainValues.map((v) => <option key={v} value={v}>{v}</option>)}
                  <option value="__none__">{tr("(unassigned)")}</option>
                </select>
              </label>
            )}
        </div>
        <AdvancedFold changes={changedOnce([[adv.samples, samplesFrom, samplesUsual], [adv.coverage, minCoverage, 0.5]])}>
            {checkedHoleIds && checkedN > 0 && checkedN < collars.length && <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>{tr("Samples from")}{/* #2544 */}
              <select value={samplesFrom} onChange={(e) => { setSamplesFrom(e.target.value); setResult(null); }} aria-label={tr("Samples from")} style={{ fontSize: "var(--font-size-sm)", padding: "2px 6px", border: "1px solid var(--color-border)", borderRadius: 4, background: "var(--color-bg)", color: "var(--color-text)" }}>
                <option value="all">{tr("Every hole")}</option>
                <option value="checked">{tr("The checked holes ({n} of {total})", { n: checkedN, total: collars.length })}</option>
              </select>
            </label>}
          <div style={row}>
            <label style={fieldLabel} title={tr("Minimum fraction of a composite that must be covered by real assay material.")}>{tr("Min coverage (%)")}<NumberInput min="0" max="100" step="1" value={Math.round(minCoverage * 100)} onChange={(n) => setMinCoverage(n / 100)} style={inp} />{/* #3286 (7) — in %, as Estimation's */}
            </label>
          </div>
          <UnsampledChoice u={uns} selStyle={{ ...inp, width: "auto", padding: "3px 6px" }} />{/* TASKS.csv #2417 / #2542 */}
        </AdvancedFold>
      </div>) },
    { key: "model", label: tr("Model"), primary: { label: tr("Next: run") }, render: () => (
      <div style={col}>
        <div style={row}>
            <label style={fieldLabel}>{tr("Model")}<select value={model} onChange={(e) => setModel(e.target.value)} style={inp}>
                {Object.entries(VARIOGRAM_MODELS).map(([k, v]) => <option key={k} value={k}>{tr(v.label)}</option>)}
              </select>
            </label>
            <label style={fieldLabel} title={tr("Bin width. 0 uses a quarter of the median spacing between holes (composite to nearest composite in another hole), like ordinary kriging's automatic fit, or the downhole spacing with downhole-only pairs.")}>{tr("Lag distance (m, 0 = auto)")}<NumberInput min="0" value={lagDistance} onChange={(n) => setLagDistance(n)} style={inp} />
            </label>
            <label style={fieldLabel} title={tr("Number of lag bins. lags x lag distance should be about half the field's extent — beyond that, pair counts collapse and the plot is noise.")}>{tr("Number of lags")}<NumberInput min="3" max="60" step="1" value={nLags} onChange={(n) => setNLags(Math.round(n))} style={inp} />
            </label>
        </div>
        <AdvancedFold changes={changedOnce([[adv.transform, transform, "none"], [adv.drift, drift, "none"], [adv.estimator, estimator, "matheron"], [adv.capPct, capPercentile, 98], [adv.lagTol, lagTolerance, 0.5], [adv.pairs, holeMode, holeModeUsual], [adv.directional, directional, false], [adv.inPlane, inPlane, false]])}>
          <div style={row}>
            <label style={fieldLabel} title={tr("The Matheron estimator squares differences, so a few very high grades can dominate every lag bin and hide real structure.")}>{tr("Value transform")}<select value={transform} onChange={(e) => setTransform(e.target.value)} style={inp}>
                {Object.entries(VALUE_TRANSFORMS).map(([k, v]) => <option key={k} value={k}>{tr(v.label)}</option>)}
              </select>
            </label>
            <DriftSelect value={drift} onChange={setDrift} labelStyle={fieldLabel} inputStyle={inp} />
            <label style={fieldLabel} title={tr("How each lag's semivariance comes from its pairs. Matheron, the mean of half the squared differences, can be dictated by a few extreme pairs (a massive-sulphide composite); Cressie-Hawkins and Dowd follow the bulk of the pairs.")}>{tr("Estimator")}<select value={estimator} onChange={(e) => setEstimator(e.target.value)} style={inp} aria-label={tr("Variogram estimator")}>
                <option value="matheron">{tr("Matheron (classical)")}</option>
                <option value="cressie">{tr("Cressie-Hawkins (robust)")}</option>
                <option value="dowd">{tr("Dowd (median, robust)")}</option>
              </select></label>{/* #1996 */}
            {transform === "cap" && (
              <label style={fieldLabel}>{tr("Cap percentile")}<NumberInput min="50" max="100" step="0.5" value={capPercentile} onChange={(n) => setCapPercentile(n)} style={inp} />
              </label>
            )}
            <label style={fieldLabel} title={tr("Half-width of a bin as a fraction of the lag, up to 0.5 (contiguous bins).")}>{tr("Lag tolerance")}<NumberInput min="0.1" max="0.5" step="0.05" value={lagTolerance} onChange={(n) => setLagTolerance(n)} style={inp} />
            </label>
            <label style={fieldLabel} title={tr("Downhole-only pairs are the classic way to resolve the nugget — only samples in the same hole get close enough together to see it.")}>{tr("Pairs")}<select value={holeMode} onChange={(e) => setHoleMode(e.target.value)} style={inp}>
                <option value="all">{tr("All pairs")}</option>
                <option value="downhole">{tr("Downhole only (resolves nugget)")}</option>
                <option value="between">{tr("Between holes only")}</option>
              </select>
            </label>
          </div>
          <div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={directional} onChange={(e) => setDirectional(e.target.checked)} />{tr("Directional variogram (same azimuth / dip convention as the anisotropy and search-ellipsoid fields)")}</label>
            {directional && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
                <label style={fieldLabel}>{tr("Azimuth (deg)")}<NumberInput value={azimuth} onChange={(n) => setAzimuth(n)} style={inp} />
                </label>
                <label style={fieldLabel}>{tr("Dip (deg below horizontal)")}<NumberInput value={dip} onChange={(n) => setDip(n)} style={inp} />
                </label>
                <label style={fieldLabel} title={tr("Half-angle of the cone of accepted pair directions. Too tight and there are no pairs; too wide and the direction means nothing.")}>{tr("Angular tolerance (deg)")}<NumberInput min="1" max="89" value={angleTol} onChange={(n) => setAngleTol(n)} style={inp} />
                </label>
                <label style={fieldLabel} title={tr("Caps how far a pair may sit off the direction line. Without it, a wide cone swallows far off-axis pairs at long lags. 0 = no cap.")}>{tr("Bandwidth (m, 0 = none)")}<NumberInput min="0" value={bandwidth} onChange={(n) => setBandwidth(n)} style={inp} />
                </label>
              </div>
            )}
            {directional && (
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 6 }}>{tr("Check the pair counts and fit quality below before trusting a directional range: directional variograms use far fewer pairs, so they are much noisier.")}</div>
            )}
            {/* TASKS.csv #2424 — every azimuth within a plane (the bedding), within ± a half-width across it */}
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer", marginTop: 8 }} title={tr("For a layered deposit: pairs in every direction within a plane, kept only within the half-width across it, so a layer's samples pair across holes and other layers' do not. Replaces the single direction above.")}>
              <input type="checkbox" checked={inPlane} onChange={(e) => setInPlane(e.target.checked)} />{tr("In a plane, all azimuths (bedding)")}</label>
            {inPlane && (() => { const pl = planeChoice(planeKind); return (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
                <label style={fieldLabel}>{tr("Plane")}<select value={planeKind} onChange={(e) => setPlaneKind(e.target.value)} style={inp} aria-label={tr("Plane of the pairs")}>
                    <option value="auto">{estTrend ? tr("The block-estimation trend \"{name}\"", { name: estTrend.name }) : tr("Horizontal (no trend is set for block estimation)")}</option>
                    {estTrend && <option value="horizontal">{tr("Horizontal")}</option>}
                    {(terrain || flatSurfaces.length > 0) && <optgroup label={tr("Below a generated surface (flattened)")}>{terrain && <option value="ground">{tr("Ground")}</option>}{flatSurfaces.map((x) => <option key={x.id} value={`surface:${x.id}`}>{flatLabels.get(x.id) ?? x.name}</option>)}</optgroup>}{/* #2710 */}
                  </select>
                </label>
                <label style={fieldLabel} title={tr("How far a pair may sit across the plane. Blank = the composite length.")}>{tr("Half-width across it (m)")}<NumberInput min="0" allowEmpty value={planeHalf === "" || planeHalf == null ? null : planeHalf} placeholder={String(compositeLength)} onChange={(n) => setPlaneHalf(n == null ? "" : n)} style={inp} aria-label={tr("Half-width across the plane (m)")} />
                </label>
                <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", flex: "1 1 200px" }}>{tr("Pairs within ± {w} m of the plane {p}.", { w: Number(planeHalf) > 0 ? Number(planeHalf) : compositeLength, p: pl.label })}</span>
              </div>); })()}
          </div>
        </AdvancedFold>
      </div>) },
    { key: "run", label: tr("Run"), primary: { label: <><Play size={14} /> {running ? tr("Running…") : tr("Compute variogram")}</>, onClick: run, disabled: !canRun }, render: () => (
      <div style={col}>
        {metresBlock() && <MetresNote />}
          <div style={noteBox("#f6f8fb", "#a9c6e0")}>
            <b>{tr("A diagnostic, not an estimator.")}</b>{" "}<MoreFold summary={tr("Why")} style={{ display: "inline-block", marginBottom: 0 }}>{tr("GeoStrix computes and fits a variogram here so you can see and measure a domain's grade continuity. It does")}{" "}<b>{tr("not")}</b>{" "}{tr("feed the estimator by itself: ordinary kriging in Estimation takes its own nugget, sill and range (type these, or leave them blank to fit at run time), and nearest-neighbour and inverse distance use none. Fitting here changes no estimate already run.")}<div style={{ marginTop: 6 }}>{tr("What the numbers are genuinely good for: the")}{" "}<b>{tr("range")}</b>{" "}{tr("is a defensible search radius (past it, a sample tells you nothing about a block); the")}{" "}<b>{tr("nugget / sill ratio")}</b>{" "}{tr("is how much of the variability is short-scale noise no smooth interpolation can recover; and ranges in two directions measure the anisotropy ratio the Modelling tab otherwise asks you to judge by eye.")}</div></MoreFold>
          </div>
          {verticalShare(collars, survey) >= 0.5 && <button className="gs-btn" style={{ width: "100%" }} onClick={runBoth} disabled={!canRun} title={tr("Computes the downhole variogram and then the in-plane one, and states the anisotropy between them. Needs a plane (the trend, or horizontal).")}>{tr("Compute both: downhole and in the plane")}</button>}{/* TASKS.csv #3500 */}
          {running && <button className="gs-btn gs-btn--sm" style={{ marginTop: 4 }} type="button" onClick={() => { vgClient.current.cancel(); setRunning(false); }}>{tr("Cancel")}</button>}{/* #3009 */}
          {error && <div style={noteBox("#fbf0f0", "#e0a9a9")}><ErrorDetails error={error} /></div>}
          {result && plot && (
            <>
              <CautionFold>
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                {tr("{nComposites} composites{v}{v2} · {nPairsUsed} pairs used · lag {lag} m{v4}{v5}{v6}", { nComposites: result.nComposites.toLocaleString(), v: result.domainLabel ? tr(" in domain \"{domainLabel}\"", { domainLabel: result.domainLabel }) : "", v2: !result.vg.subsampled ? "" : result.vg.holesTotal != null ? tr(result.vg.holesSplit > 0 ? " ({used} of {total} holes for the pair loop, long holes in runs)" : " ({used} of {total} holes, whole holes, for the pair loop)", { used: result.vg.holesUsed.toLocaleString(), total: result.vg.holesTotal.toLocaleString() }) /* #1572; runs: #4860 */ : result.vg.firstPairLag != null ? tr(" (subsampled to {nPoints} for the pair loop; no pairs closer than {h} m — Downhole only resolves the nugget)", { nPoints: result.vg.nPoints.toLocaleString(), h: result.vg.firstPairLag.toFixed(1) }) : tr(" (subsampled to {nPoints} for the pair loop)", { nPoints: result.vg.nPoints.toLocaleString() }), nPairsUsed: result.vg.nPairsUsed.toLocaleString(), lag: result.lag, v4: result.planeLagFrom ? tr(" (the median hole spacing, {s} m, out to a third of the drilling's width)", { s: Math.round(result.planeLagFrom) }) /* #3015 */ : result.suggested != null ? (result.fromSites ? tr(" (suggested {suggested} m from the drill-site spacing)", { suggested: result.suggested.toFixed(1) }) : tr(" (suggested {suggested} m)", { suggested: result.suggested.toFixed(1) })) : "", v5: result.dropped ? tr(" · {dropped} composites could not be placed in 3D", { dropped: result.dropped }) : "", v6: result.capValue != null ? tr(" · capped at {capValue}", { capValue: +Number(result.capValue).toPrecision(4) /* #1420: was 2.7857037499998807 */ }) : "" })}
              </div>

              {/* TASKS.csv #1996 — the direction table: 13 directions, each fitted, one per tick so the window keeps painting */}
              {/* TASKS.csv #3787 (Scottie Gold) — the table runs on the pairs of the LAST Compute: after a Downhole run, switching Pairs to 'Between holes only' showed the button and gave down-the-hole pairs
                  (and offered a trend straight down the drill holes). It is offered only when the Pairs and the transform shown are the ones last computed; otherwise the note says to compute first */}
              {lastRun.current && holeMode !== "downhole" && (result.holeMode !== holeMode || result.transform !== transform) && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("The direction table uses the pairs of the last Compute ({then}); the Pairs and transform now chosen are different. Compute again first.", { then: result.holeMode === "downhole" ? tr("downhole pairs only") : result.holeMode === "between" ? tr("between-holes pairs only") : tr("all pairs") })}</div>}
              {lastRun.current && holeMode !== "downhole" && result.holeMode === holeMode && result.transform === transform && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                {!dirTable && <button className="gs-btn gs-btn--sm" type="button" onClick={() => { const run = lastRun.current; if (!run) return; const rows = []; setDirTable({ rows, done: false }); const step = (i) => { if (lastRun.current !== run) return; if (i >= DIRECTION_TABLE.length) { setDirTable({ rows: [...rows], done: true }); return; } vgClient.current.directionRow(run.points, run.base, DIRECTION_TABLE[i], run.model).then((row) => { if (lastRun.current !== run) return; rows.push(row); setDirTable({ rows: [...rows], done: false }); step(i + 1); }).catch(() => {}); /* in the worker: #3009 */ }; step(0); }}>{tr("Direction table (13 directions)")}</button>}
                {dirTable && (() => { const best = dirTable.done ? longestDirection(dirTable.rows) : null; return <>
                  <table style={{ borderCollapse: "collapse", marginTop: 4 }}><thead><tr>{[tr("Azimuth (°)"), tr("Dip (°)"), tr("Pairs"), tr("Range (m)"), tr("Nugget / sill"), tr("Fit r²")].map((h) => <th key={h} style={{ textAlign: "start", padding: "2px 8px", fontWeight: 600 }}>{h}</th>)}</tr></thead>
                  <tbody>{dirTable.rows.map((r) => <tr key={`${r.azimuth}_${r.dip}`} style={{ background: best && r === best ? "#eef6ee" : undefined }}><td style={{ padding: "1px 8px" }}>{r.dip === 90 ? "—" : r.azimuth}</td><td style={{ padding: "1px 8px" }}>{r.dip}</td><td style={{ padding: "1px 8px" }}>{r.nPairs.toLocaleString()}</td><td style={{ padding: "1px 8px", color: r.range != null && r.maxReliableLag != null && r.range > r.maxReliableLag ? "var(--color-warn-text)" : undefined }}>{r.range == null ? "—" : Math.round(r.range)}</td><td style={{ padding: "1px 8px" }}>{r.sill > 0 ? `${Math.round((100 * r.nugget) / r.sill)}%` : "—"}</td><td style={{ padding: "1px 8px" }}>{r.rSquared != null ? r.rSquared.toFixed(2) : "—"}</td></tr>)}</tbody></table>
                  {!dirTable.done && <div>{tr("Computing {n} of {m}…", { n: dirTable.rows.length + 1, m: DIRECTION_TABLE.length })}</div>}
                  {best && <div style={{ marginTop: 3 }}>{tr("Longest well-fitted range: azimuth {a}°, dip {d}°, {r} m (shaded; r² 0.5 or more, within reliable lags). An amber range is past its reliable lags; a weak r² is no direction. Treat it as a guide; check that direction with its own variogram.", { a: best.azimuth, d: best.dip, r: Math.round(best.range) })}</div>}
                  {best && (() => { const tr3 = trendFromDirections(wellFittedDirections(dirTable.rows), directionVector); return tr3 ? <div style={{ marginTop: 4, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{/* TASKS.csv #3385 — the table's axes as a structural trend, so kriging's anisotropy follows what it measured */}
                    <button className="gs-btn gs-btn--sm" type="button" onClick={() => { setStructuralTrends((st) => ({ ...st, trends: [...(st.trends || []), { ...tr3, name: tr("Trend from the direction table ({symbol})", { symbol }), id: `trend_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}` }] })); setTrendMade(describeTrend(tr3)); }} title={tr("Adds a structural trend along the longest well-fitted direction, with ratios from the ranges on its three axes; choose it in Estimation to krige with that anisotropy.")}>{tr("Make a structural trend from this table")}</button>
                    {trendMade && <span>{tr("Added: {t}. Choose it for block estimation in Trends.", { t: trendMade })}</span>}
                  </div> : (() => { /* TASKS.csv #3787 / #3825 — said, not a button that silently is not there */ const fitted = wellFittedDirections(dirTable.rows), sp = directionSpreadDeg(fitted, directionVector); return fitted.length >= 2 && sp < TREND_MIN_SPREAD_DEG ? <div style={{ marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("No structural trend from this table: the fitted directions are at most {d}° apart. A trend needs {min}°; otherwise its short axis is only the least-sampled direction.", { d: Math.round(sp), min: TREND_MIN_SPREAD_DEG })}</div> : null; })(); })()}
                  {dirTable.done && !best && <div style={{ marginTop: 3, color: "var(--color-warn-text)" }}>{tr("No direction fits well enough (r² 0.5 or more, within its reliable lags) to name a long axis: no clear anisotropy at these lags.")}</div>}
                </>; })()}
              </div>}
              {result.vg.estimator && result.vg.estimator !== "matheron" && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr(result.vg.estimator === "cressie" ? "Semivariances by the Cressie-Hawkins estimator, led by the bulk of the pairs. A Matheron sill well above this one comes from a few outlier pairs." : "Semivariances by Dowd's median estimator, led by the bulk of the pairs. A Matheron sill well above this one comes from a few outlier pairs.")}</div>}{/* #1996 */}
              {result.byDepthHoles > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr(result.byDepthHoles === 1 ? "One hole has no collar or trace: its composites are paired by their depths down the hole, which is all Downhole only needs." : "{n} holes have no collar or trace: their composites are paired by their depths down each hole, which is all Downhole only needs.", { n: result.byDepthHoles })}</div>}{/* #1843 */}
              {result.plane && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Pairs in the plane {p}, every azimuth, within ± {w} m across it.", { p: result.plane.label, w: result.plane.half })}</div>}{/* #2424 */}
              {result.plane?.outside > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("{n} composites lie outside the surface's footprint and are left out.", { n: result.plane.outside.toLocaleString() })}</div>}{/* #2710 */}
              {result.plane?.folded > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("{n} composites lie where the surface folds over itself and are left out.", { n: result.plane.folded.toLocaleString() })}</div>}{/* #5578 */}
              {result.nLagsUsed !== result.nLagsTyped && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("{n} lags drawn, out to {max} m, to reach the farthest drill site ({typed} typed).", { n: result.nLagsUsed, max: Math.round(result.nLagsUsed * result.lag), typed: result.nLagsTyped })}</div>}{/* #2424: the lag count actually used (#2221) */}
              {result.holeMode === "downhole" && result.fit?.nuggetRatio >= 0.95 && result.medianSampleM > 0 && result.medianSampleM < 0.75 * result.compositeLength && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>{tr("Composites as long as the samples (typically {s} m) may show the short range: on {c} m composites the downhole pairs are pure nugget.", { c: result.compositeLength, s: +result.medianSampleM.toFixed(2) })}</div>}{/* #2424 */}
              {result.unsampled?.unsampledFilledM != null && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{unsampledResultLine(result.unsampled, symbol)}</div>}{/* #2417 */}
              {lagsShortOfSpacing(result.lag, result.nLagsUsed, result.spacing) && ( /* TASKS.csv #2221 */
                <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>{tr("The lags stop at {max} m; the {sites} drill sites are typically {typ} m apart (nearest {near} m, up to {far} m): raise the lag or the number of lags to see continuity between holes.", { max: Math.round(result.lag * result.nLagsUsed), sites: result.spacing.sites, typ: Math.round(result.spacing.medianM), near: Math.round(result.spacing.nearestM), far: Math.round(result.spacing.farthestM) })}</div>
              )}
              {/* TASKS.csv #3789 (Scottie Gold) — a raw variogram of a nuggety element: its first lag was 71 % of the sill, 77.5 % of it carried by 10 of 3,778 pairs, and a model fitted at r² 0.93 */}
              {result.transform === "none" && (() => {
                const heavy = (result.vg.bins || []).find((b) => b.top10Share != null && b.top10Share > 0.5 && b.nPairs >= 30);
                const cv = result.vg.mean > 0 && result.vg.variance >= 0 ? (Math.sqrt(result.vg.variance) / result.vg.mean) * 100 : null;
                if (!heavy && !(cv > 150)) return null;
                return <div role="note" style={noteBox("#fdf7ea", "#e2a63c")}>
                  {heavy ? tr("This raw variogram rests on a few high pairs: at {lag} m the ten largest of {n} pairs carry {pct}% of the semivariance, so the fit is mostly to those ten.", { lag: +Number(heavy.lag).toPrecision(3), n: heavy.nPairs.toLocaleString(), pct: Math.round(heavy.top10Share * 100) }) : ""}
                  {cv > 150 ? " " + tr("The coefficient of variation of {symbol} is {cv}% (the Grade shell and Estimation cap it by default): compute again with the log or capped transform to see the bulk of the grades.", { symbol, cv: Math.round(cv) }) : ""}
                </div>;
              })()}
              {result.transform === "log" && result.tP95 != null && result.tP95 < 0.2 && <div role="note" style={noteBox("#fdf7ea", "#e2a63c")}>{tr("Choose \"log10(value), zeros at half the smallest value\": 95 % of these values are below {p} {unit}, where log10(value + 1) is nearly linear, so this variogram is nearly the raw one rescaled.", { p: +result.tP95.toPrecision(2), unit: gradeUnitLabel(symbol, unit) })}</div>}{/* #1746 */}
              {result.transform === "logfloor" && result.tFloor != null && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Zeros and values below {f} {unit} (half the smallest positive value) were set to {f} before the log.", { f: +result.tFloor.toPrecision(3), unit: gradeUnitLabel(symbol, unit) })}</div>}{/* #1746 */}

              {holePairsLow && <div role="note" style={noteBox("#fdf7ea", "#e2a63c")}>{tr("Between holes, some lags (in red) rest on under {m} pairs of holes, each counted many times among the composite pairs: read them as a few hole-to-hole comparisons, not as that many measurements.", { m: MIN_HOLE_PAIRS })}</div>}{/* #3285 */}
              {nPairsLow && (
                <div style={noteBox("#fdf7ea", "#e2a63c")}>{result.vg.reliableFromLag > result.lag * 1.01 && result.vg.maxReliableLag > 0 /* #2065 — the first lags fail: name the usable run */
                  ? (result.vg.maxReliableLag > result.vg.reliableFromLag
                    ? tr("Some lag bins, the first ones among them, hold under 30 pairs (in red): too few for a measurement. Read only lags {a}–{b} m, the run that clears 30 pairs, or widen the lag distance or loosen the angular tolerance.", { a: Math.round(result.vg.reliableFromLag), b: Math.round(result.vg.maxReliableLag) })
                    : tr("Some lag bins, the first ones among them, hold under 30 pairs (in red): too few for a measurement. Read only the {a} m lag, the one that clears 30 pairs, or widen the lag distance or loosen the angular tolerance.", { a: Math.round(result.vg.reliableFromLag) }))
                  : <>{tr("Some lag bins hold under 30 pairs (in red): too few for a measurement. Widen the lag distance, loosen the angular tolerance, or read only out to")}{" "}<b>{result.vg.maxReliableLag} m</b>{tr(", the furthest lag that clears 30 pairs contiguously.")}</>}</div>
              )}
              {nuggetFree && <div role="note" style={noteBox("#fdf7ea", "#e2a63c")}>{result.holeMode === "between" /* #3285 — between holes a lag also needs MIN_HOLE_PAIRS pairs of holes */
                ? (result.vg.reliableFromLag > 0
                  ? tr("The nugget is not constrained: between holes, no lag closer than {h} m holds 30 pairs from {m} or more pairs of holes, so the fitted nugget is the model's guess, not a measurement.", { h: Math.round(result.vg.reliableFromLag), m: MIN_HOLE_PAIRS })
                  : tr("The nugget is not constrained: between holes, no lag holds 30 pairs from {m} or more pairs of holes, so the fitted nugget is the model's guess, not a measurement.", { m: MIN_HOLE_PAIRS }))
                : result.vg.reliableFromLag > 0
                ? tr("The nugget is not constrained: no lag closer than {h} m holds 30 pairs, so the fitted nugget is the model's guess, not a measurement.", { h: Math.round(result.vg.reliableFromLag) })
                : tr("The nugget is not constrained: no lag holds 30 pairs, so the fitted nugget is the model's guess, not a measurement.")}
                {result.holeMode !== "downhole" ? " " + tr("Take it from Downhole only, where samples in one hole are close enough to see it.") : ""}</div>}{/* #2065 */}

              {stat?.noSill && <div style={noteBox("#fdf7ea", "#e2a63c")}>{tr("No sill at the population variance: at the last reliable lags the variogram is {r}× it{v}, which points to a trend or mixed domains, not a stationary grade. Estimate within a domain, or remove the trend, before trusting the range.", { r: stat.endRatio.toFixed(2), v: stat.rising ? tr(" and still rising") : "" })}</div>}{/* #1576 */}
              {stat?.rangeBeyond && <div style={noteBox("#fdf7ea", "#e2a63c")}>{tr("The fitted range ({range} m) is beyond the furthest reliable lag ({lag} m): it is extrapolated past the measured pairs, not read from them.", { range: Math.round(result.fit.range), lag: Math.round(stat.reliableLagM) })}</div>}

              {fitWeak && vertical && result.holeMode === "all" && ( /* TASKS.csv #3015 */
                <div style={noteBox("#fdf7ea", "#e2a63c")}>
                  <b>{tr("Weak fit (r² = {rSquared}).", { rSquared: result.fit.rSquared.toFixed(3) })}</b>{" "}{tr("These holes are near-vertical, so 'All pairs' mixes pairs down each hole with pairs between holes: a weak fit here does not mean no spatial structure. Compute Downhole only (nugget, short range), then Between holes only or In a plane (range along bedding), separately.")}
                </div>
              )}
              {fitWeak && !(vertical && result.holeMode === "all") && (
                <div style={noteBox("#fdf7ea", "#e2a63c")}>
                  <b>{tr("Weak fit (r² = {rSquared}).", { rSquared: result.fit.rSquared.toFixed(3) })}</b>{" "}{tr("Try a value transform, another domain or a smaller lag: the points do not follow the {v} shape well, so the nugget, sill and range above are not constrained. If the variogram is flat near the population variance, there is no resolvable spatial structure at these lags, and a smooth shell draws continuity the data does not support.", { v: tr(VARIOGRAM_MODELS[result.fit.model]?.label || "").toLowerCase() })}</div>
              )}

              {result.fit && result.fit.nuggetRatio != null && result.fit.nuggetRatio > 0.5 && !fitWeak && !nuggetFree /* #2065 */ && (
                <div style={noteBox("#fdf7ea", "#e2a63c")}>
                  <b>{tr("High nugget ({v}% of the sill).", { v: (result.fit.nuggetRatio * 100).toFixed(0) })}</b>{" "}{tr("Over half the variability is short-scale noise no interpolation can recover: estimates will be smooth because the method smooths, not because the grade is continuous. Treat any shell from it with caution.")}</div>
              )}
              </CautionFold>
              {/* flexShrink: 0 + an explicit aspectRatio are both load-bearing, not decoration. This
                  modal's body is a `display:flex; flexDirection:column` container, and an SVG with only
                  width="100%" and a viewBox has no intrinsic height a flex item can be sized from — it
                  collapsed to 811 x 2 px in the live check, drawing the whole plot into a 2-pixel strip
                  while every element was technically present in the DOM. */}
              <svg
                width="100%"
                viewBox={`0 0 ${plot.W} ${plot.H}`}
                preserveAspectRatio="xMidYMid meet"
                style={{ display: "block", width: "100%", height: "auto", aspectRatio: `${plot.W} / ${plot.H}`, flexShrink: 0, background: "var(--color-bg-subtlest)", border: "1px solid var(--color-border)", borderRadius: 6 }}
              >
                {/* axes */}
                <line x1={plot.ML} y1={plot.H - plot.MB} x2={plot.W - plot.MR} y2={plot.H - plot.MB} stroke="#c7ccd3" />
                <line x1={plot.ML} y1={plot.MT} x2={plot.ML} y2={plot.H - plot.MB} stroke="#c7ccd3" />
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const g = plot.yMax * f;
                  return (
                    <g key={f}>
                      <line x1={plot.ML} y1={plot.Y(g)} x2={plot.W - plot.MR} y2={plot.Y(g)} stroke="#eef0f3" />
                      <text x={plot.ML - 6} y={plot.Y(g) + 3} textAnchor="end" fontSize={fontSizes.xs} fill="#65717e">{plot.fmtY(g)}</text>
                    </g>
                  );
                })}
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const h = plot.xMax * f;
                  return <text key={f} x={plot.X(h)} y={plot.H - plot.MB + 14} textAnchor="middle" fontSize={fontSizes.xs} fill="#65717e">{h.toFixed(0)}</text>;
                })}
                <text x={(plot.ML + plot.W - plot.MR) / 2} y={plot.H - 6} textAnchor="middle" fontSize="10" fill="#55606e">{tr("Lag distance h (m)")}</text>
                <text x={12} y={(plot.MT + plot.H - plot.MB) / 2} textAnchor="middle" fontSize="10" fill="#55606e" transform={`rotate(-90 12 ${(plot.MT + plot.H - plot.MB) / 2})`}>{tr("Semivariance γ(h)")}</text>

                {/* population variance — the level a stationary variable's variogram should flatten at */}
                <line x1={plot.ML} y1={plot.Y(result.vg.variance)} x2={plot.W - plot.MR} y2={plot.Y(result.vg.variance)} stroke="#94a1b0" strokeDasharray="4 3" />
                <text x={plot.W - plot.MR - 4} y={plot.Y(result.vg.variance) - 4} textAnchor="end" fontSize={fontSizes.xs} fill="#65717e">{tr("population variance")}</text>

                {/* fitted model */}
                {plot.curve && <path d={plot.curve} fill="none" stroke="#e2a63c" strokeWidth="2" />}
                {result.fit && result.fit.range > 0 && result.fit.range < plot.xMax && (
                  <line x1={plot.X(result.fit.range)} y1={plot.MT} x2={plot.X(result.fit.range)} y2={plot.H - plot.MB} stroke="#e2a63c" strokeDasharray="3 3" opacity="0.7" />
                )}

                {/* experimental points, radius scaled by pair count (a lag built from 12 pairs is not
                    the same measurement as one built from 4,000, and the plot should show that) */}
                {plot.pts.map((b, i) => (
                  <circle key={i} cx={plot.X(b.h)} cy={plot.Y(b.gamma)} r={3 + 4 * Math.sqrt(b.nPairs / plot.maxPairs)}
                    fill={(b.reliable ?? b.nPairs >= 30) ? "#4a9be0" : "#d98f8f"} opacity="0.85">{/* reliable: #3285 */}
                    <title>{`h = ${b.h.toFixed(1)} m\nγ = ${b.gamma.toPrecision(4)}\n${b.nPairs.toLocaleString()} pairs${b.holePairs != null && b.holePairs > 0 ? tr(" from {h} hole pair(s)", { h: b.holePairs.toLocaleString() }) : ""}${b.nPairs < 30 ? tr(" (under 30 — not a reliable measurement)") : result.holeMode === "between" && b.holePairs != null && b.holePairs < MIN_HOLE_PAIRS ? tr(" (from under {m} pairs of holes — not a reliable measurement between holes)", { m: MIN_HOLE_PAIRS }) : ""}`}</title>
                  </circle>
                ))}
              </svg>

              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>
                {result.fit ? (
                  <>
                    <Stat label={tr("Nugget")} value={nuggetFree ? tr("{v} (not constrained)", { v: semi(result.fit.nugget) }) : semi(result.fit.nugget)} />
                    <Stat label={tr("Sill")} value={semi(result.fit.sill)} />{/* semi: #3273 — separators and the squared unit */}
                    <Stat label={tr("Variogram range")} value={result.fit.pureNugget ? tr("pure nugget") : result.fit.beyondData ? tr("{v} m: past the furthest lag ({max} m), not measured", { v: result.fit.range.toFixed(1), max: result.fit.maxLag.toFixed(0) }) : `${result.fit.range.toFixed(1)} m`} />{/* #1420 */}
                    <Stat label={tr("Nugget / sill")} value={result.fit.nuggetRatio == null ? "—" : nuggetFree ? tr("{v} (not constrained)", { v: `${(result.fit.nuggetRatio * 100).toFixed(0)}%` }) : `${(result.fit.nuggetRatio * 100).toFixed(0)}%`} />
                    <Stat label={tr("Fit r²")} value={result.fit.rSquared != null ? result.fit.rSquared.toFixed(3) : "—"} />
                    <Stat label={tr("Model")} value={VARIOGRAM_MODELS[result.fit.model] ? tr(VARIOGRAM_MODELS[result.fit.model].label) : result.fit.model} />
                  </>
                ) : <div style={{ color: "var(--color-text-muted)" }}>{tr("Too few usable lag bins to fit a model.")}</div>}
              </div>
              {result.fit && result.fit.range > 0 && result.transform === "none" && ( /* TASKS.csv #3273 — the model to Estimation, not retyped (a transformed variogram is not in grade units) */
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="gs-btn gs-btn--sm" type="button" onClick={() => {
                    const how = tr("{mode}, lag {lag} m, r² {r}", { mode: result.holeMode === "downhole" ? tr("Downhole only (resolves nugget)") : result.holeMode === "between" ? tr("Between holes only") : tr("All pairs"), lag: +Number(result.lag).toPrecision(3), r: result.fit.rSquared != null ? result.fit.rSquared.toFixed(2) : "—" });
                    sendVariogramToEstimation(result.projectKey, { symbol, model: result.fit.model, nugget: result.fit.nugget, sill: result.fit.sill, range: result.fit.range, from: how, drift: result.drift || "none" /* #4964 */, heights: result.heights || null /* #5543 */ });
                    setSentToEst({ symbol, how, downhole: result.holeMode === "downhole", range: result.fit.range }); // downhole: the range is along the holes
                  }} title={tr("The next Estimation dialog for {el} opens on ordinary kriging with this model, nugget, sill and range", { el: symbol })}>{tr("Use this model in Estimation")}</button>
                  {sentToEst && sentToEst.symbol === symbol && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Sent: the next Estimation dialog for {el} opens on ordinary kriging with it ({how}). With a structural trend, its range runs along the trend's major axis.", { el: symbol, how: sentToEst.how })}{sentToEst.downhole ? ` ${tr("Its range ({r} m) is measured down the holes; between holes it may differ. Compare All pairs or Between holes only before kriging with it.", { r: +Number(sentToEst.range).toPrecision(3) })}` : ""}</span>}
                </div>
              )}
              {(() => { const an = keptAn; return an && an.weak ? <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.55, padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}>{/* #3786 */}<b>{tr("Anisotropy of {el}", { el: symbol })}</b>{": "}{tr("the range {where} could not be measured: its fit has r² {r}, too weak to compare. No anisotropy and no flat search are drawn from it.", { where: an.weakFit === "across" ? tr("between the holes") : tr("down the holes"), r: ((an.weakFit === "across" ? kept.across : kept.downhole).rSquared ?? 0).toFixed(2) })}</div> : an ? <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.55, padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}>{/* TASKS.csv #3080 / #3079 — downhole and across-the-holes fits of this element together, the anisotropy stated */}
                <b>{tr("Anisotropy of {el}", { el: symbol })}</b>{": "}{tr("range down the holes {a} m ({ra} r²), across them {b} m ({rb} r²): the grade is continuous {x} times as far across as down.", { a: Math.round(an.downholeM), ra: kept.downhole.rSquared != null ? kept.downhole.rSquared.toFixed(2) : "—", b: Math.round(an.acrossM), rb: kept.across.rSquared != null ? kept.across.rSquared.toFixed(2) : "—", x: +an.ratio.toFixed(1) })}{" "}{an.flat ? tr("A flat search fits: {b} m across and {a} m up and down.", { a: Math.round(an.downholeM), b: Math.round(an.acrossM) }) : an.unknownAttitude && an.ratio >= 2 ? tr("Hole attitudes not all measured: no flat search.") : an.inclined && an.ratio >= 2 ? tr("The holes are inclined, so 'down the holes' is not 'up and down': no flat search is offered. A search trend along the zone fits better.") : tr("The two ranges are close: a sphere is as good as a flat search.")}
                {an.flat && <> <button className="gs-btn gs-btn--sm" type="button" onClick={() => { sendFlatSearchToEstimation(kept.projectKey, { radiusM: an.acrossM, reachM: an.downholeM }); setKept((k) => ({ ...k, flatSent: true })); }} title={tr("The next Estimation dialog opens with this Search radius and Vertical reach. Nothing is applied until you run it.")}>{tr("Use as the flat search in Estimation")}</button>{kept.flatSent && <span> {tr("Sent.")}</span>}</>}
              </div> : null; })()}
              {result.fit && (
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.55 }}>
                  {tr("{v} The fit is a weighted least-squares starting point, not an answer: override it if the curve misses the points you trust.", { v: VARIOGRAM_MODELS[result.fit.model] ? tr(VARIOGRAM_MODELS[result.fit.model].note) : "" })}</div>
              )}

              {result.transform !== "none" && (
                <div style={noteBox("#fdf7ea", "#e2a63c")}>
                  <b>{tr("Transformed values ({label}).", { label: tr((VALUE_TRANSFORMS[result.transform] || VALUE_TRANSFORMS.none).label) })}</b> {tr("{note}{v} The", { note: tr((VALUE_TRANSFORMS[result.transform] || VALUE_TRANSFORMS.none).note), v: (result.transform === "log" || result.transform === "logfloor") && tr(" In particular, do not quote this sill as a grade variance — back-transforming it correctly needs a lognormal correction GeoStrix does not apply.") })}{" "}<b>{tr("range")}</b>{" "}{tr("is still a distance in metres and is the number to carry into a search radius.")}</div>
              )}
            </>
          )}
      </div>) },
  ];
  return <StepDialog title={tr("Variogram — spatial continuity")} width="min(860px, 95vw)" onClose={onClose} steps={steps} at={stepAt} onAt={setStepAt} help={helpCard} />;
}

function Stat({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: "var(--font-size-xs)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)" }}>{label}</div>
      <div style={{ fontSize: "var(--font-size-lg)", fontWeight: 600, color: "var(--color-text)" }}>{value}</div>
    </div>
  );
}

function fmtNum(v) {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a < 0.001 || a >= 1e6) return v.toExponential(2);
  if (a < 1) return v.toPrecision(3);
  if (a < 1000) return v.toFixed(2);
  return v.toFixed(0);
}

const noteBox = (bg, border) => ({ background: bg, border: `1px solid ${border}`, borderRadius: 6, padding: "9px 11px", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.55 });
const fieldLabel = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", flexDirection: "column", gap: 4 };
const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit", width: 150 };

// TASKS.csv #2424 — the plane of the in-plane pairs: the block-estimation trend's (its minor axis is the normal) or horizontal
function planeOf(kind, trend) {
  if (trend && kind !== "horizontal") { const m = trendBasis(trend).minor; return { normal: { x: m.x, y: m.y, z: m.z }, label: tr("of the trend \"{name}\"", { name: trend.name }) }; }
  return { normal: { x: 0, y: 0, z: 1 }, label: tr("horizontal") };
}
// the median length of the assayed samples of this element (the composite-length hint for a pure-nugget downhole variogram)
function medianSampleLength(assays, symbol) {
  const l = [];
  for (const a of assays || []) { const f = Number(a.from), t = Number(a.to); if (t > f && Number.isFinite(a.values?.[symbol])) l.push(t - f); }
  if (!l.length) return null;
  l.sort((x, y) => x - y);
  return l[l.length >> 1];
}
