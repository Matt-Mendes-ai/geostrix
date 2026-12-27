import React, { useEffect, useMemo, useRef, useState } from "react";
import { Figures, Range } from "./toolParts.jsx"; // TASKS.csv #5779
import { isBelowDetection } from "../lib/assayFlags.js"; // TASKS.csv #2505
import StepDialog from "./StepDialog.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5286
import DialogHelpCard from "./DialogHelpCard.jsx";
import { valueIn, resolvedSegments, signedReadings, histogramWantsLog, gradeUnitLabel, elementOptionLabel } from "../lib/geochem.js"; // elementOptionLabel: #2914 // gradeUnitLabel: #1680 // resolvedSegments: #1099; signedReadings: #5147; histogramWantsLog: #1524
import { useStore } from "../lib/store.jsx";
import { stampLines, withStamp, stampEpsg } from "../lib/provenance.js"; // TASKS.csv #1099
import { version as APP_VERSION } from "../../package.json";
import { excludeQAQC, labAssays } from "../lib/qaqc.js";
import { LAYER_META, lithoLabel, CODED_INTERVAL_KEYS } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";

// TASKS.csv #136 — univariate grade statistics per domain: a prerequisite step before any estimation
// work or capping decision (per the Micromine-specialist audit this was logged from), adjacent to but
// distinct from the multi-element Correlation Matrix (#21) — this is ONE element's own distribution,
// broken out by domain, not element-vs-element relationships.

// TASKS.csv #1515 / #1678 — interval layers only: magsusc and structure are point readings (no from / to), and as domains they gave
// "(unclassified) 1537 / 0.15 1 / 0.515 1"
const DOMAIN_LAYER_KEYS = [...CODED_INTERVAL_KEYS, "geotech"]; // the coded logs (weath: #2162; formation: #5278) and the geotech classes
import MetalAtRiskTable from "./MetalAtRiskTable.jsx"; // TASKS.csv #3746
import { metalShareAbove } from "../lib/metalAtRisk.js"; // TASKS.csv #3746
import { arrMin, arrMax, sortedWeighted, quantileSorted } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread); sortedWeighted: #2910
import { fontSizes } from "../lib/theme.js"; // TASKS.csv #385 — SVG font-size attributes on the type scale
import { t as tr, fmtNum } from "../lib/i18n.js";
import { axisFigAt, axisTicks, tickDigits } from "../lib/numberFormat.js";
import { distinctBoundFormat } from "../lib/legendScale.js"; // TASKS.csv #3293 — axis ends in plain digits // TASKS.csv #786
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { gradeStatsRows, gradeStatsSourceLines } from "../lib/analysisExports.js"; // TASKS.csv #1083; source lines: #5155
import { isCompositeSymbol } from "../lib/compositeSources.js"; // TASKS.csv #4229
import { sourceAssays } from "../lib/numericSources.js"; // TASKS.csv #3564 — a numeric interval layer (the density first) read as an element
import { weightedProbPoints, weightedPercentile, lengthQuantile, capEffect, thinToPixels } from "../lib/probPlot.js"; // TASKS.csv #1388; thinToPixels: #1512
import { normalQuantile, probabilityBreak, detectionStep } from "../lib/thresholds.js"; // probabilityBreak: #2675; detectionStep: #3876 (#3758)
import { capAboveZone, capWarningText } from "../lib/capWarning.js"; // TASKS.csv #1676
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #1678
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — the project's lead commodity
import { customDomainOptions, isCategoricalLayer, attributeDomainOptions, attributeDomainLabel } from "../lib/customDomains.js"; // TASKS.csv #1678; #1515; attributes: #2504
import { codeIndex, codeAt, NO_CODE } from "../lib/sampleLithology.js"; // TASKS.csv #2510 — the one rule for a sample's logged code
import { labelMargin, fitLabel } from "../lib/fitLabel.js"; // TASKS.csv #2714
import { numericSourceChoices, sourceLabel } from "../lib/numericSources.js"; // TASKS.csv #2672
import { logClasses, logClassRank, NO_READING } from "../lib/logClasses.js"; // TASKS.csv #2672
import { DISPLAY_UNITS, isPlainUnit, displayFactor, toDisplay, fromDisplay } from "../lib/displayUnits.js"; // TASKS.csv #3236
import { overlapMeans, aboveCutoffRows, parseCutoffs, readCutoffs /* #4186 */, defaultCutoffs, gradeStatsCsvRows } from "../lib/cutoffTable.js"; // TASKS.csv #2912; csv: #3069
import { interceptCutoffFor } from "../lib/interceptCutoff.js"; // TASKS.csv #3069
import { scopeOf } from "../lib/keptState.js"; // TASKS.csv #5153
import { drillThresholdOffers, sortedThresholdOffers } from "../lib/thresholds.js"; // TASKS.csv #3069 — the saved drill thresholds, offered as in Best intercepts; sorted: #3160
import { fileCensoring, fileCeiling, markCeiling } from "../lib/qaqc.js"; // fileCeiling, markCeiling: #3729; // TASKS.csv #2913 — Thresholds' censoring rule; #3083: found on the file's results, as Thresholds does
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

// Sample statistics (n-1 denominator for variance/stdev, the standard convention for a sample rather
// than a full population — grade data is always a sample of the deposit, never the whole thing).
//
// TASKS.csv #267 — optionally LENGTH-WEIGHTED. This panel used to report a plain arithmetic mean over
// raw assay rows of wildly varying interval length, and capping decisions and "average grade of the
// deposit" statements get made off it. An unweighted mean over 0.3 m and 3 m intervals is biased toward
// whatever gets sampled at short intervals — which in practice is the mineralised zone, so the bias
// runs upward exactly where it matters. Weights here are the interval lengths; the variance uses the
// standard unbiased estimator for RELIABILITY weights (denominator V1 - V2/V1, which reduces to the
// familiar n-1 when every weight is 1, so the unweighted path is unchanged), and the quantiles are
// cumulative-weight quantiles (the value at which half the sampled METRES sit below, not half the rows).
const SHOWN_MAX = 200; // TASKS.csv #2508 — groups drawn and listed at once, at most
const SHOWN_FIRST = 40; // TASKS.csv #3751 — the groups drawn first: 200 box plots, rows and probability series still froze the window ~0.6-1.6 s on 348 groups; 'Draw more' adds the rest up to SHOWN_MAX
function computeStats(values, weights = null) {
  const n = values.length;
  if (!n) return null;
  // TASKS.csv #2910 — the caller's weights array itself when every weight is usable (so the shared sort is reused), else a cleaned copy
  const given = weights && weights.length === n ? weights : null;
  const clean = given && given.every((x) => Number.isFinite(x) && x > 0);
  const w = !given ? null : clean ? given : given.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const wt = (i) => (w ? w[i] : 1);
  let V1 = 0, V2 = 0, sv = 0;
  for (let i = 0; i < n; i++) { const x = wt(i); V1 += x; V2 += x * x; sv += x * values[i]; }
  if (!(V1 > 0)) return null;
  const mean = sv / V1;
  // Unbiased variance for RELIABILITY weights. Reduces to the familiar n-1 denominator whenever every
  // weight is equal (V1 = n, V2 = n, so V1 - V2/V1 = n - 1), so the unweighted view is unchanged.
  const denom = V1 - V2 / V1;
  let ss = 0; for (let i = 0; i < n; i++) ss += wt(i) * (values[i] - mean) ** 2;
  const variance = denom > 0 ? ss / denom : 0;
  // TASKS.csv #3754 (2) — nine equal values gave 'Stdev 4.61e-19' (rounding noise in the sum of squares): a spread under a part in 10^12 of the mean is 0
  const sd0 = Math.sqrt(variance), stdev = sd0 <= Math.abs(mean) * 1e-12 ? 0 : sd0;
  const cv = mean !== 0 ? (stdev / mean) * 100 : null;

  // TASKS.csv #4917 — length-weighted: the quantiles of the length distribution (lib/probPlot.js lengthQuantile), so half the sampled
  // METRES sit at or below the median however the intervals are cut. Unweighted: linear interpolation between the order statistics, as
  // before. TASKS.csv #2910 — both read the one shared sort of the values
  const sorted = sortedWeighted(values, w, { keepZero: true }).v;
  const quantile = weights ? (p) => lengthQuantile(values, w, p) : (p) => quantileSorted(sorted, p);
  const median = quantile(0.5);
  return { n, mean, median, stdev, variance, cv, min: sorted[0], max: sorted[sorted.length - 1], q1: quantile(0.25), q3: quantile(0.75), p90: quantile(0.9), sorted, totalLength: weights ? V1 : null };
}

// TASKS.csv #1515 — the domain lookup is indexed by hole; since #2510 it is lib/sampleLithology.js codeIndex / codeAt (the code the sample overlaps most)

function niceBinCount(n) {
  // Sturges' rule, clamped to a sane range for a small UI histogram. From 200 values, 24 bars (#5706): 12 hid that a grade had two or three groups
  if (n >= 200) return 24;
  return Math.max(6, Math.min(24, Math.round(Math.log2(n) + 1)));
}

const HOLE_KEY = "__hole", HOLE_LITHO_KEY = "__hole_litho"; // TASKS.csv #2029 — built-in groupings (not a layer key)
export default function GradeStatistics({ assays: assaysIn, assayElements, layers, surfaceSamples = [], surfaceElements = [], onClose }) {
  const assays = useMemo(() => labAssays(assaysIn), [assaysIn]), pxrfLeft = (assaysIn || []).length - assays.length; // #1673 — lab grades only
  const [at, setAt] = useState(0); // the step
  const elementUnitsBase = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const { project, geochemThresholds = [], setDisplayUnit, getProjectToken } = useStore(); // #1099 — the CRS line of the export stamp; geochemThresholds: #3069; setDisplayUnit: #3236
  // TASKS.csv #228 — surface geochemistry has no downhole domain (litho/alt/etc are interval layers
  // tied to hole_id/from/to, which surface samples don't have) but DOES have its own natural grouping
  // dimension, sampling medium (soil/rock chip/stream sediment/...), so "source" picks which dataset
  // this whole panel reports on rather than trying to merge two differently-shaped datasets into one
  // set of domain options. valueIn() itself is already source-agnostic (just reads `sample.values`),
  // so only the domain-grouping and QAQC-exclusion logic below actually branches on source.
  const [source, setSource] = useState("assays"); // "assays" | "surface"
  const surfaceElementUnits = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  const activeElements = source === "surface" ? surfaceElements : assayElements;
  const lead = useLeadCommodity();
  const [symbol, setSymbolRaw] = useState(() => preferredElement(assayElements.map((e) => e.symbol), "gradestats", lead));
  const [domainKey, setDomainKey] = useState("");
  const [logChoice, setLogChoice] = useState(null); // #1524 — { key, on }: a tick for this source and element; otherwise the data decides
  const [lengthWeighted, setLengthWeighted] = useState(true); // TASKS.csv #267
  const logLabel = tr("Log scale"), weightLabel = tr("Length-weight"); // one string each: the checkboxes and the Advanced fold's "changed" list (#5286)
  // TASKS.csv #219 — QC samples (standards/blanks/duplicates) default OUT of grade statistics, same
  // as Best Intercepts/Compositing — a standard's own repeat-insertion grade shouldn't skew a domain's
  // mean/stdev/CV.
  const [includeQAQC, setIncludeQAQC] = useState(false);
  const qaqcExcludedCount = useMemo(() => assays.length - excludeQAQC(assays).length, [assays]);
  const labStats = useMemo(() => (includeQAQC ? assays : excludeQAQC(assays)), [assays, includeQAQC]);

  const { customLayers = [], collars: storeCollars = [], layers: storeLayers = {}, project: storeProject } = useStore(); // project: #3116 // layers: #2349 // #1678; collars: #2504
  const customDomains = useMemo(() => (source === "assays" ? [...attributeDomainOptions(assays, storeCollars), ...customDomainOptions(customLayers, { layers: storeLayers, labelOf: (k) => tr(LAYER_META[k]?.label || k) }, { groupTop: 12 } /* #2915 */) /* the built-in logs' extra fields: #2349 */] : []), [customLayers, source, assays, storeCollars, storeLayers]); // #2504 — sample type, collar fields
  const domainOptions = useMemo(() => (source === "assays" ? DOMAIN_LAYER_KEYS.filter((k) => (layers[k] || []).length > 0 && isCategoricalLayer(layers[k])) : []), [source, layers]); // #1515 — categories only
  const customDomain = customDomains.find((d) => d.key === domainKey) || null;
  // TASKS.csv #2672 — a numeric downhole log (mag susc, SG, gamma…) as the grouping: the samples by the log's quartiles
  const logChoices = useMemo(() => (source === "assays" ? numericSourceChoices({ layers: storeLayers, customLayers, models: false, logValidRange: storeProject?.logValidRange /* #3116 */, builtinFields: { labelOf: (k) => tr(LAYER_META[k]?.label || k) } /* #2915 */ }) : []), [source, storeLayers, customLayers, storeProject?.logValidRange]);
  // TASKS.csv #3564 — the density (and any numeric interval layer or field) in the Element list: its readings as assay-shaped intervals under one name
  const logSrc = source === "assays" ? logChoices.find((c) => c.key === symbol) || null : null;
  const logData = useMemo(() => (logSrc ? sourceAssays(logSrc, { layers: storeLayers, customLayers }) : null), [logSrc, storeLayers, customLayers]); // #5155 — with its range and despike, for the stamp
  const logAssays = useMemo(() => (logData ? signedReadings(logData.assays.map((a) => ({ ...a, values: { [logSrc.key]: a.values[logSrc.symbol] } }))) : null), [logData]); // signedReadings: #5147 — a negative reading is a value
  const statsAssays = logAssays || labStats;
  const elementUnits = useMemo(() => (logSrc ? { ...elementUnitsBase, [logSrc.key]: logSrc.unit } : elementUnitsBase), [elementUnitsBase, logSrc]);
  const symLabel = logSrc ? logSrc.label : symbol; // what the reader sees for the element
  const covLog = domainKey.startsWith?.("numlog:") ? logChoices.find((c) => `numlog:${c.key}` === domainKey) || null : null;
  // TASKS.csv #2029 (review #2013, Geochem) — group by hole (and hole + lithology): a per-hole mean needed the SQL workspace
  const byHole = domainKey === HOLE_KEY || domainKey === HOLE_LITHO_KEY;
  const domainRows = domainKey === HOLE_KEY ? null : domainKey === HOLE_LITHO_KEY ? layers.litho : domainKey ? (customDomain ? customDomain.rows : layers[domainKey]) : null;
  const domainIdx = useMemo(() => (domainRows ? codeIndex(domainRows) : null), [domainRows]); // #1515; the shared rule: #2510
  const domainName = (k) => (k === HOLE_KEY ? "Hole" : k === HOLE_LITHO_KEY ? "Hole + lithology" : covLog && k === domainKey ? `${covLog.label} quartiles` /* #2672 */ : customDomains.find((d) => d.key === k)?.label || LAYER_META[k]?.label || k); // #1678; hole: #2029
  const domainLabel = (v) => (v === NO_CODE ? tr("no code logged") : v === NO_READING ? tr("no reading") /* #2672 */ : domainKey === "litho" ? lithoLabel(v) : v === "All" || v === "(unclassified)" ? tr(v) : v); // #786: the built-in group names; no code: #2510

  // Per-sample {value, domain} pairs — every row that has a real numeric value for the selected
  // element (log scale needs strictly positive values; a handful of at/below-zero rows, e.g. a
  // below-detection row already halved by parseAssayValue's "<" handling, are excluded from the log
  // view specifically rather than silently breaking the whole chart). Surface samples group by their
  // own sampling medium instead of a downhole domain layer — see `source`'s own comment above.
  // TASKS.csv #3236 — the element in the project's display unit (project.displayUnits, the same choice as Best intercepts): every row's value
  // is converted once, so the statistics, plots, cut-offs and the cap test are all in it and say so; the stored values are unchanged
  const storedUnit = (source === "surface" ? surfaceElementUnits[symbol] : elementUnits[symbol]) || "ppm";
  const chosenUnit = project?.displayUnits?.[symbol];
  const shownUnit = isPlainUnit(storedUnit) && isPlainUnit(chosenUnit) ? chosenUnit : null;
  const dk = shownUnit ? displayFactor(storedUnit, shownUnit) : 1;
  const toShown = (v) => (dk === 1 || v == null ? v : toDisplay(v, storedUnit, shownUnit));
  const dispLabel = shownUnit || gradeUnitLabel(symbol, storedUnit);
  const rowsStored = useMemo(() => {
    if (source === "surface") {
      return surfaceSamples.map((s) => {
        const v = valueIn(s, symbol, surfaceElementUnits[symbol] || "ppm", surfaceElementUnits);
        if (v == null) return null;
        return { value: v, weight: 1, domain: s.medium || "(unclassified)", lt: isBelowDetection(s, symbol) }; // surface samples have no interval length; lt: #2505
      }).filter(Boolean);
    }
    // TASKS.csv #1099 (review #1016) — resolved segments, as the cap audit / compositing / estimation use them: a metre
    // logged twice (overlapping or repeated rows) counts once, negative lab codes are not assays. Raw rows counted the
    // repeats twice, so this panel's percentiles disagreed with the cap audit's.
    const segs = resolvedSegments(statsAssays, symbol, elementUnits[symbol] || "ppm", elementUnits);
    const cls = covLog ? logClasses(covLog, { layers: storeLayers, customLayers }, segs) : null; // #2672
    if (covLog) return segs.map((s) => ({ value: s.value, weight: s.to - s.from, domain: cls ? cls.classOf(s) : NO_READING, lt: s.lt, parts: s.parts })); // parts: #5316
    return segs.map((s) => {
      const lith = domainIdx ? codeAt(domainIdx, s.hole_id, s.from, s.to) : null; // #1515 — indexed; #2510 — largest overlap, as the diagram filter and Thresholds
      const domain = domainKey === HOLE_KEY ? s.hole_id : domainKey === HOLE_LITHO_KEY ? `${s.hole_id} · ${lith == null ? NO_CODE : lith}` : domainIdx ? lith : "All"; // #2029
      return { value: s.value, weight: s.to - s.from, parts: s.parts /* #5316 */, domain, lt: s.lt }; // weight: #267; lt (every result '<'): #2505
    });
  }, [source, surfaceSamples, statsAssays, symbol, elementUnits, surfaceElementUnits, domainIdx, domainKey, covLog, storeLayers, customLayers]); // covLog: #2672
  const rows = useMemo(() => (dk === 1 ? rowsStored : rowsStored.map((r) => ({ ...r, value: toDisplay(r.value, storedUnit, shownUnit) }))), [rowsStored, dk, storedUnit, shownUnit]); // #3236

  // TASKS.csv #267 — weighting only applies to drillhole assays (surface samples have no interval
  // length), and only when every row in the group actually has a usable length.
  const weightingActive = source === "assays" && lengthWeighted && rows.length > 0 && rows.every((r) => r.weight > 0);
  // TASKS.csv #2913 (review #2876) — one '<DL' count across tools: a value on the #1520 censoring floor (half the limit substituted in the
  // file) is below detection here too, as in Thresholds; zeros below the minimum make it the reporting step instead, in both
  // #3083 — on the file's results, not on the resolved segments (an average of a '<' row and a result fell below the floor and hid it)
  const ltFloor = useMemo(() => (source === "surface" ? fileCensoring(surfaceSamples, symbol, surfaceElementUnits[symbol] || "ppm", surfaceElementUnits) : fileCensoring(statsAssays, symbol, elementUnits[symbol] || "ppm", elementUnits)).floor, [source, surfaceSamples, statsAssays, symbol, elementUnits, surfaceElementUnits]);
  const isLt = (r) => r.lt || (ltFloor != null && Math.abs(r.value - toShown(ltFloor.floor)) <= toShown(ltFloor.floor) * 1e-9); // toShown: #3236 — the rows are in the shown unit
  // TASKS.csv #3243 (split from #3222) — no result flagged '<': the count is a guess from the floor, and the column says so
  const floorOnly = useMemo(() => ltFloor != null && !rows.some((r) => r.lt), [ltFloor, rows]);
  // TASKS.csv #3729 — the twin of the floor at the top: a round maximum held by many results (Fe 15 % x 164) is an upper reporting limit whose
  // '>' was lost; said beside the statistics, and the results can be marked '>' (in the store: every lab row of the element on that value)
  const store = useStore();
  const ceilUnit = source === "surface" ? surfaceElementUnits[symbol] || "ppm" : elementUnits[symbol] || "ppm";
  const ceil = useMemo(() => (logSrc ? null : source === "surface" ? fileCeiling(surfaceSamples, symbol, ceilUnit, surfaceElementUnits) : fileCeiling(statsAssays, symbol, ceilUnit, elementUnits)), [logSrc, source, surfaceSamples, statsAssays, symbol, ceilUnit, surfaceElementUnits, elementUnits]);
  const [ceilDone, setCeilDone] = useState(null);
  const markOverLimit = () => {
    if (!ceil) return;
    const surface = source === "surface";
    const r = markCeiling(surface ? store.surfaceSamples : store.assays, symbol, ceil.ceiling, ceilUnit, surface ? surfaceElementUnits : elementUnits, surface ? surfaceSamples : statsAssays); // #4915: the counted rows
    if (!r.n) return;
    if (surface) store.setSurfaceSamples(r.rows); else store.setAssays(r.rows);
    setCeilDone({ symbol: symLabel, n: r.n, max: toShown(ceil.ceiling) });
  };
  // TASKS.csv #2508 (review #2486) — 'Hole + lithology' on 2,248 holes: 5,938 groups, a table row and a box plot each, froze the window 1.6-3.8 s.
  // The table, the box plots and the probability plot show the first SHOWN_MAX groups (the largest, or the first holes by id); the CSV has all
  // TASKS.csv #2910 — one values array and one weights array for the whole panel: the statistics, the percentiles, the break and the points
  // all read them, so their shared sort (arrayStats sortedWeighted) is done once per element instead of once per reader
  const allValues = useMemo(() => rows.map((r) => r.value), [rows]); // #2912 — memoized: a new array each render re-ran overallStats every render
  const allWeights = useMemo(() => (weightingActive ? rows.map((r) => r.weight) : null), [rows, weightingActive]);
  const groups = useMemo(() => {
    const byDomain = new Map();
    rows.forEach((r) => {
      const key = r.domain == null ? NO_CODE : r.domain; // #2510
      if (!byDomain.has(key)) byDomain.set(key, []);
      byDomain.get(key).push(r);
    });
    return Array.from(byDomain.entries())
      .map(([key, rs]) => ({ key, plainMean: rs.length ? rs.reduce((t, r) => t + r.value, 0) / rs.length : null /* #3576 */, stats: byDomain.size === 1 ? computeStats(allValues, allWeights) /* #2910 — the one group is every row */ : computeStats(rs.map((r) => r.value), weightingActive ? rs.map((r) => r.weight) : null), ltN: rs.reduce((k, r) => k + (isLt(r) ? 1 : 0), 0), zeroN: rs.reduce((k, r) => k + (r.value === 0 ? 1 : 0), 0) })) // ltN: #2505; isLt: #2913; zeroN: #3083
      .filter((g) => g.stats)
      .sort(byHole || (byDomain.size > 1 && [...byDomain.keys()].every((k) => /^\d{4}s?$/.test(String(k)))) /* #3579 — years, and decades, in order */ ? (a, b) => String(a.key).localeCompare(String(b.key), undefined, { numeric: true }) : covLog ? (a, b) => logClassRank(a.key) - logClassRank(b.key) /* #2672 — low to high */ : (a, b) => b.stats.n - a.stats.n); // #2029 — holes in id order
  }, [rows, weightingActive, byHole, covLog, ltFloor, allValues, allWeights]); // covLog: #2672; ltFloor: #2913; all*: #2910

  const [drawAll, setDrawAll] = useState(false); // #3751
  const shownMax = drawAll ? SHOWN_MAX : SHOWN_FIRST;
  const shownGroups = useMemo(() => groups.slice(0, shownMax), [groups, shownMax]); // #2508
  const overallStats = useMemo(() => computeStats(allValues, allWeights), [allValues, allWeights]);
  const logKey = `${source}:${symbol}`;
  const logScale = logChoice?.key === logKey ? logChoice.on : histogramWantsLog(overallStats); // #1524 — a skewed grade opens on log
  const setLogScale = (on) => setLogChoice({ key: logKey, on });
  // TASKS.csv #1388 — the log-probability plot: each domain's points, and the cap candidates Compositing offers (the
  // length-weighted P97.5 and P99 of all the intervals) plus a cap to test, with what it would remove
  const [capTest, setCapTest] = useState("");
  const prob = useMemo(() => {
    const byDomain = new Map();
    rows.forEach((r) => { const k = r.domain == null ? NO_CODE : r.domain; /* #2510 */ if (!byDomain.has(k)) byDomain.set(k, []); byDomain.get(k).push(r); });
    const one = byDomain.size === 1; // #2910 — the one group is every row: the panel's own arrays, sorted once
    const series = groups.slice(0, shownMax).map((g) => { /* #2508 — the plotted groups, as the table */ const rs = byDomain.get(g.key) || []; return { key: g.key, ...weightedProbPoints(one ? allValues : rs.map((r) => r.value), one ? allWeights : weightingActive ? rs.map((r) => r.weight) : null, { log: logScale }) }; }); // log: #2912 — the histogram's scale
    const vs = allValues, ws = allWeights;
    // TASKS.csv #2675 — and the bend into the high tail that Thresholds suggests (Sinclair 1976), offered as a cap to test, never applied
    const brk = probabilityBreak(vs, ws);
    const over = rows.filter((r) => r.parts).map((r) => ({ v: r.value, w: weightingActive ? r.weight : 1, parts: dk === 1 ? r.parts : r.parts.map((v) => toDisplay(v, storedUnit, shownUnit)) })); // #5316 — cap each result, in the shown unit
    return { series, vs, ws, over, log: logScale, p975: weightedPercentile(vs, ws, 97.5), p99: weightedPercentile(vs, ws, 99), brk, detStep: brk > 0 ? detectionStep(vs, brk) : null /* #3876 (#3758) */ };
  }, [rows, groups, weightingActive, logScale, allValues, allWeights, shownMax]);
  // #2912 — the break is offered as a cap only on a skewed (log-scale) grade and above the median; on a bulk grade it was the gap between two modes
  const brkAsCap = prob.brk > 0 && prob.log && overallStats && prob.brk > overallStats.median && !prob.detStep; // detStep: #3876 (#3758), the step off a detection floor
  const capValue = capTest === "" ? null : Number(capTest);
  const capFx = Number.isFinite(capValue) && capValue > 0 ? capEffect(prob.vs, prob.ws, capValue, prob.over) : null;
  // #1676 — the warning Compositing gives, with the zone the capped samples form (drillhole assays only: surface samples have no depth)
  const capWarn = useMemo(() => (capFx ? capWarningText(capFx.pctMetalRemoved, source === "assays" ? capAboveZone(resolvedSegments(statsAssays, symbol, elementUnits[symbol] || "ppm", elementUnits), dk === 1 ? capValue : fromDisplay(capValue, storedUnit, shownUnit) /* #3236 — the segments are stored */) : null) : ""), [capFx?.pctMetalRemoved, capValue, source, statsAssays, symbol, elementUnits]);
  // TASKS.csv #2912 — the cut-off table: the user's cut-offs (the data's median / Q3 / P90 until typed) and the 'Also show' elements' means
  const [cutText, setCutText] = useState("");
  // TASKS.csv #3754 (1) (Scottie Gold) — the 'Cap to test' box and typed cut-offs are in the shown unit of ONE element: a cap of 2 typed for Ag stayed for Au, and 'Show in ppb' read the same 2 as
  // 2 ppb ('98.8% of the metal removed'). A new element clears them; a new shown unit converts them (same value, new unit).
  const typedRef = useRef({ symbol, unit: shownUnit || storedUnit });
  useEffect(() => {
    const prev = typedRef.current, now = { symbol, unit: shownUnit || storedUnit };
    typedRef.current = now;
    if (prev.symbol !== now.symbol) { setCapTest(""); setCutText(""); return; }
    if (prev.unit === now.unit) return;
    const f = displayFactor(prev.unit, now.unit);
    if (f === 1) return;
    setCapTest((c) => (c !== "" && Number.isFinite(Number(c)) ? String(+(Number(c) * f).toPrecision(12)) : c));
    setCutText((t) => { const v = parseCutoffs(t); return v.length ? v.map((x) => String(+(x * f).toPrecision(12))).join(", ") : t; });
  }, [symbol, shownUnit, storedUnit]);
  const [alsoSyms, setAlsoSyms] = useState([]);
  const alsoShown = logSrc ? [] : alsoSyms.filter((x) => x !== symbol && activeElements.some((e) => e.symbol === x)); // a layer's readings have no other element (#3564)
  const cutDefaults = useMemo(() => defaultCutoffs({ median: overallStats?.median, q3: overallStats?.q3, p90: lengthQuantile(prob.vs, prob.ws, 0.9) /* #5150 — the one length-weighted quantile */ }), [overallStats, prob]);
  const cutRead = useMemo(() => readCutoffs(cutText), [cutText]); // TASKS.csv #4186 — what the box was read as, and what it could not read
  const cutTyped = cutRead.values;
  const cutoffs = cutTyped.length ? cutTyped : cutDefaults;
  // TASKS.csv #3069 — offered, never applied: Best intercepts' cut-off for this element (this session) and the saved drill thresholds; a
  // click adds it to the cut-offs shown
  const cutOffers = useMemo(() => {
    if (source !== "assays" || !symbol) return [];
    const unit = elementUnits[symbol] || "ppm", out = [];
    const bi = interceptCutoffFor(scopeOf(getProjectToken?.()), symbol, unit); // #5153 — the project in the tab, not its name
    if (bi != null) out.push({ key: "bi", value: toShown(bi) /* #3236 */, label: tr("Best intercepts {v}", { v: +toShown(bi).toPrecision(4) }), title: tr("Best intercepts' cut-off for {symbol}. Click to add.", { symbol }) });
    // the highest four: #3160. A trailing comment here once swallowed the push, so the loop's body was the return: undefined with no saved
    // threshold (Grade stats closed on cutOffers.length), the first offer never added with one
    for (const o of sortedThresholdOffers(drillThresholdOffers(geochemThresholds, symbol, unit)).slice(0, 4)) out.push({ key: "t:" + o.key, value: toShown(o.value) /* #3236 */, label: `${o.population ? `${o.population.split(": ").pop()} ` : ""}${+Number(toShown(o.value)).toPrecision(4)}`, title: tr("{rule}{pop}, decided {date}. Click to add it.", { rule: o.rule, pop: o.population ? ` (${o.population})` : "", date: o.decided }) });
    return out.filter((o, i, a) => a.findIndex((p) => p.value === o.value) === i);
  }, [source, symbol, elementUnits, getProjectToken, project, geochemThresholds, dk]); // dk: #3236; the project's scope changes with it: #5153
  const addCutoff = (v) => setCutText([...new Set([...cutoffs, v])].sort((a, b) => a - b).join(", "));
  const cutRows = useMemo(() => {
    if (!rows.length || !cutoffs.length) return [];
    const also = {};
    if (source === "surface") {
      const kept = surfaceSamples.filter((x) => valueIn(x, symbol, surfaceElementUnits[symbol] || "ppm", surfaceElementUnits) != null); // the rows' own order
      alsoShown.forEach((sym) => { also[sym] = kept.map((x) => { const v = valueIn(x, sym, surfaceElementUnits[sym] || "ppm", surfaceElementUnits); return v == null ? NaN : v; }); });
      return aboveCutoffRows(allValues, null, cutoffs, { also });
    }
    const main = resolvedSegments(statsAssays, symbol, elementUnits[symbol] || "ppm", elementUnits); // cached: the segments `rows` was built from, in order
    alsoShown.forEach((sym) => { also[sym] = overlapMeans(main, resolvedSegments(statsAssays, sym, elementUnits[sym] || "ppm", elementUnits)); });
    return aboveCutoffRows(allValues, rows.map((r) => r.weight), cutoffs, { weighted: weightingActive, also });
  }, [rows, allValues, cutoffs.join(","), alsoShown.join(","), source, surfaceSamples, symbol, surfaceElementUnits, statsAssays, elementUnits, weightingActive]); // cutoffs / alsoShown by value: new arrays each render

  const histogram = useMemo(() => {
    if (!overallStats) return null;
    const vals = logScale ? allValues.filter((v) => v > 0).map((v) => Math.log10(v)) : allValues;
    if (!vals.length) return null;
    const min = arrMin(vals), max = arrMax(vals);
    const binCount = niceBinCount(vals.length);
    const width = (max - min) || 1;
    const binW = width / binCount;
    const bins = new Array(binCount).fill(0);
    // TASKS.csv #3576 — with the statistics length-weighted the bars are metres, not a count of samples (a 0.3 m and a 3 m sample were one bar-unit each)
    const w = allWeights, wv = logScale && w ? allValues.map((v, i) => (v > 0 ? w[i] : null)).filter((x) => x != null) : w;
    vals.forEach((v, k) => {
      let i = Math.floor((v - min) / binW);
      if (i >= binCount) i = binCount - 1;
      if (i < 0) i = 0;
      bins[i] += wv ? wv[k] : 1;
    });
    return { bins, min, max, binW, maxCount: arrMax(bins), leftOut: allValues.length - vals.length, metres: !!wv }; // leftOut: #1524
  }, [allValues, allWeights, logScale, overallStats]);

  const exportCSV = () => {
    // TASKS.csv #1099 — the unit in the column names and a provenance stamp, as every other estimation-adjacent CSV (#404)
    const unit = shownUnit || storedUnit; // #3236 — the unit the values are in
    const domainRows = gradeStatsRows(groups, { unit, label: (k) => (domainKey === "litho" ? domainLabel(k) : k), weighted: weightingActive }); // #1083 — rows in lib, tested
    const alsoUnits = Object.fromEntries(alsoShown.map((x) => [x, (source === "surface" ? surfaceElementUnits : elementUnits)[x] || "ppm"]));
    const rowsOut = gradeStatsCsvRows(domainRows, cutRows, { unit, alsoUnits, lengths: source === "assays", weighted: weightingActive }); // #3069 — and the Above cut-off table
    // TASKS.csv #5155 — the source as it is: a numeric layer by its layer, field, range and despike; QA/QC and the lab rules for assays only
    const src = gradeStatsSourceLines({ source, element: `${symLabel} (${unit})`, domains: domainKey ? domainName(domainKey) : "none (all samples)", includeQAQC, qaqcExcluded: qaqcExcludedCount,
      log: logData ? { layer: logSrc.layerKey ? LAYER_META[logSrc.layerKey]?.label || logSrc.layerKey : customLayers.find((c) => c.id === logSrc.layerId)?.name || logSrc.symbol, field: logSrc.field || "value", validRange: logData.validRange, outOfRange: logData.outOfRange, despikeM: logData.despikeM, pointRows: logData.pointRows, pointSupport: logData.pointSupport } : null });
    const stamp = stampLines({ tool: "Grade statistics", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: [
      ...(dk !== 1 ? [`Display unit: every ${symbol} value in this file is in ${shownUnit} (stored in ${storedUnit}); the other elements' columns are in their stored units`] : []), // #3236
      ...src.element,
      `Basis: ${weightingActive ? "length-weighted (interval length); the plain (unweighted) mean is in the column beside the mean" : "unweighted arithmetic"}; sample (n-1) variance`,
      ...src.samples,
      "No high-grade cap applied",
      ...(cutRows.length ? [`Above cut-off: ${cutTyped.length ? "cut-offs typed" : "the samples' median, Q3 and P90 (none typed)"}; samples at or above each cut-off, every domain together`] : []), // #3069
    ] });
    saveFile({ suggestedName: `${String(symLabel).replace(/[^A-Za-z0-9._-]+/g, "_")}_grade_statistics.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(rowsOut), stamp) });
  };

  // TASKS.csv #4073 (side 4, Main's list) — a StepDialog: Data (what is measured), Distribution (the plots and the table; Log scale and Length-weight in Fine-tune), Cap (the probability plot),
  // Cut-offs (the table and the one gold primary, Export). Each step shows the blocks it always had; the long explanations are in the "?" card and the Help page.
  const noValues = (
            <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("No {symbol} values found in the loaded {v} data.", { symbol: symLabel, v: source === "surface" ? tr("surface sample") : logSrc ? tr("interval layer") : tr("assay") })}</div>
  );
  const dataStep = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{source === "surface" ? tr("{surfaceSamples} surface samples loaded.", { surfaceSamples: surfaceSamples.length }) : tr("{assays} intervals loaded.", { assays: assays.length })}{source === "assays" && qaqcExcludedCount > 0 && !includeQAQC ? tr(" {qaqcExcludedCount} QC sample(s) (standards/blanks/duplicates) excluded.", { qaqcExcludedCount }) : ""}
        {pxrfLeft > 0 && <div>{tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft })}</div>}{/* #1673 */}
      </div>
          {surfaceSamples.length > 0 && (
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
              <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Data source")}<select
                  value={source}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSource(next);
                    const els = next === "surface" ? surfaceElements : assayElements;
                    setSymbolRaw(els.some((e) => e.symbol === symbol) ? symbol : preferredElement(els.map((e) => e.symbol), null, lead)); // #1678; #1523 — Au stays Au when the other source has it
                    setDomainKey("");
                  }}
                  style={{ ...sel, display: "block", marginTop: 4 }}
                >
                  <option value="assays">{tr("Drillhole assays")}</option>
                  <option value="surface">{tr("Surface samples")}</option>
                </select>
              </label>
            </div>
          )}
          {source === "assays" && qaqcExcludedCount > 0 && (
            <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }} title={tr("Standards, blanks and duplicates are left out of the statistics.")}>
              <input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{tr("Include QC samples")}</label>
          )}
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Element")}<select value={symbol} onChange={(e) => { setSymbolRaw(e.target.value); if (!logChoices.some((c) => c.key === e.target.value)) rememberElement("gradestats", e.target.value); setDomainKey((k) => (k.startsWith("numlog:") && k === `numlog:${e.target.value}` ? "" : k)); }} style={{ ...sel, display: "block", marginTop: 4 }}>
                {activeElements.map((e) => <option key={e.symbol} value={e.symbol}>{elementOptionLabel(e.symbol, e.unit) /* #2914 */}</option>)}
                {logChoices.length > 0 && <optgroup label={tr("Numeric interval layers (density first)")}>{[...logChoices].sort((a, b) => (a.key === "log:sg" ? -1 : b.key === "log:sg" ? 1 : 0)).map((c) => <option key={c.key} value={c.key}>{c.unit && c.unit !== "as logged" && !String(c.label).includes(`(${c.unitLabel || c.unit})`) ? `${sourceLabel(c)} (${c.unitLabel || c.unit})` : sourceLabel(c)}</option>)}</optgroup>}{/* #3564 */}
              </select>
            </label>
            {isPlainUnit(storedUnit) && typeof setDisplayUnit === "function" && <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("Saved with the project, shared with Best intercepts. Stored values do not change.", { symbol })}>{tr("Show in")}
              <select value={shownUnit || ""} onChange={(e) => setDisplayUnit(symbol, e.target.value || null)} style={{ ...sel, display: "block", marginTop: 4 }} aria-label={tr("Show in")}>
                <option value="">{tr("As stored ({unit})", { unit: gradeUnitLabel(symbol, storedUnit) })}</option>
                {DISPLAY_UNITS.filter((u) => u !== gradeUnitLabel(symbol, storedUnit)).map((u) => <option key={u} value={u}>{u}</option>)}
              </select></label>}{/* TASKS.csv #3236 */}
            {source === "assays" && symbol && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("n: samples with a {symbol} result, each metre once.", { symbol: symLabel })}</div>}{/* TASKS.csv #2752 */}
            {source === "assays" ? (
              <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Domain")}<select value={domainKey} onChange={(e) => setDomainKey(e.target.value)} style={{ ...sel, display: "block", marginTop: 4 }}>
                  <option value="">{tr("None")}</option>
                  <option value={HOLE_KEY}>{tr("Hole")}</option>{/* #2029 */}
                  {(layers.litho || []).length > 0 && <option value={HOLE_LITHO_KEY}>{tr("Hole + lithology")}</option>}
                  {domainOptions.map((k) => <option key={k} value={k}>{tr(LAYER_META[k].label)}</option>)}
                  {customDomains.map((d) => <option key={d.key} value={d.key}>{d.attribute || d.grouped ? attributeDomainLabel(d, tr) : d.label}</option>)}{/* #1678; attributes: #2504 */}
                  {logChoices.length > 0 && <optgroup label={tr("A downhole log, by its quartiles")}>{logChoices.map((c) => <option key={c.key} value={`numlog:${c.key}`}>{c.unit && c.unit !== "as logged" && !String(c.label).includes(`(${c.unitLabel || c.unit})`) ? `${sourceLabel(c)} (${c.unitLabel || c.unit})` : sourceLabel(c)}</option>)}</optgroup>}{/* #2672 */}
                </select>
              </label>
            ) : (
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("Grouped by sampling medium")}</div>
            )}
          </div>
    </div>
  );
  const byDomain = !overallStats ? null : (
              <div>
                <div style={label}>{tr("By domain — {groups} {v}", { groups: groups.length, v: tr(groups.length === 1 ? "group" : "groups") })}</div>
                <BoxPlots groups={shownGroups} domainLabel={domainLabel} logScale={logScale} unit={dispLabel} />
                {groups.length > shownMax && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 4 }}>{tr("{shown} of {n} groups shown; the CSV has all.", { shown: shownMax, n: fmtNum(groups.length) })}{!drawAll && groups.length > SHOWN_FIRST && <> <button type="button" onClick={() => setDrawAll(true)} data-btn-own="">{tr("Draw {m} groups", { m: fmtNum(Math.min(groups.length, SHOWN_MAX)) })}</button></>}</div>}{/* #2508 */}
              </div>
  );
  const distStep = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: "1 1 100%", minWidth: 0 }}>
          {/* TASKS.csv #267 — the panel now always states which mean it is showing. Capping decisions
              and "average grade" statements get made off this table. */}
          <div style={{ fontSize: "var(--font-size-sm)", color: weightingActive ? "var(--color-text-secondary)" : "var(--color-warn-text)", lineHeight: 1.45 }}>
            {source === "surface"
              ? tr("Surface samples have no length: no weighting.")
              : weightingActive
                ? (isCompositeSymbol(symbol) /* TASKS.csv #4229: composites are not core, and each counts its whole length */ ? <span title={tr("Each counts its whole length.")}>{tr("Length-weighted, {v} of composites.", { v: overallStats ? `${overallStats.totalLength.toFixed(1)} m` : "—" })}</span> : tr("Length-weighted, {v} of core.", { v: overallStats ? `${overallStats.totalLength.toFixed(1)} m` : "—" }))
                : tr("NOT length-weighted{v}: a 0.3 m interval counts as much as a 3 m one.", { v: lengthWeighted ? tr(" (an interval has no usable length)") : "" })}
          </div>
      {!overallStats ? noValues : (
        <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>{/* #5706: the figures beside the picture */}
              <div style={{ flex: "1 1 480px", minWidth: 0 }}>
                <div style={label}>{tr("Distribution — {symbol} ({v}){v2}", { symbol: symLabel, v: dispLabel, v2: logScale ? tr(", log₁₀ scale") : "" })}</div>
                <Histogram data={histogram} box={overallStats} unit={dispLabel} logScale={logScale} marks={[[tr("Median"), overallStats.median, "var(--color-text)"], [tr("Mean"), overallStats.mean, "#2f6fe0"], ["P90", overallStats.p90, "#a86a0a"]]} />{/* #3576 — titled and ticked */}
                {logScale && histogram?.leftOut > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("{n} zero or negative values are not on the log scale.", { n: fmtNum(histogram.leftOut) })}</div>}
              </div>
              {(() => { const s = overallStats, low = groups.reduce((n, g) => n + (g.ltN || 0), 0), num = (v) => (Number.isFinite(v) ? fmtNum(+v.toPrecision(3)) : "—");
                const pc = (v) => (dispLabel === "ppm" && v >= 10000 ? `${fmtNum(+(v / 10000).toPrecision(3))} %` : null); // #5706: % beside ppm from 10,000 ppm
                const tiles = [[tr("Median"), num(s.median), pc(s.median)], [tr("Mean"), num(s.mean), pc(s.mean)], ["P90", num(s.p90), pc(s.p90)], [tr("Max"), num(s.max), pc(s.max)], [tr("CV%"), s.cv == null ? "—" : s.cv.toFixed(0), s.cv > 150 ? tr("skewed: cap?") : null], ["Q1–Q3", <Range key="q" from={num(s.q1)} to={num(s.q3)} />, null], ...(low ? [[tr("Below detection"), fmtNum(low), null]] : [])];
                return (
                  <Figures data-grade-tiles="" tiles={tiles} />); })()}
              </div>

              {groups.length > 1 && byDomain}
              <details data-all-figures="" style={{ flexShrink: 0 }}>
                <summary style={{ cursor: "pointer", color: "var(--color-link)", fontSize: "var(--font-size-sm)" }}>{tr("All figures")}</summary>
              {groups.length <= 1 && byDomain}
              <div style={{ overflowX: "auto", flexShrink: 0 }}>{/* #1384: in the column body an overflow box shrank to a 25 px header strip */}
                <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" }}>
                  <thead>
                    <tr>
                      <th style={th}>{tr("Domain")}</th><th style={th}>n</th><th style={th} title={floorOnly ? tr("No '<' flags: the share on the column's lowest value (a guess).") : tr("Share below detection (stored at half the limit)")}>{tr("On the floor %")}</th>{/* #3243 */}<th style={th} title={weightingActive ? tr("Mean weighted by each sample's length (the Length-weight box)") : tr("Plain mean of the samples")}>{weightingActive ? tr("Mean (length-weighted)") : tr("Mean")}</th>{weightingActive && <th style={th} title={tr("The plain mean: every sample counts once, whatever its length")}>{tr("Mean (unweighted)")}</th>}<th style={th}>{weightingActive ? tr("Median (length-weighted)") : tr("Median")}</th>
                      <th style={th}>{weightingActive ? tr("Stdev (length-weighted)") : tr("Stdev")}</th><th style={th}>{tr("CV%")}</th><th style={th}>{tr("Min")}</th><th style={th}>Q1</th><th style={th}>Q3</th><th style={th}>{tr("Max")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownGroups.map((g) => ( /* #2508 */
                      <tr key={g.key}>
                        <td style={td}>{domainLabel(g.key)}</td>
                        <td style={td}>{g.stats.n}</td>
                        <td style={{ ...td, ...(g.stats.n && g.ltN / g.stats.n > 0.5 ? { color: "var(--color-warn-text)", fontWeight: 600 } : {}) }}>{g.stats.n ? (g.zeroN ? <span title={tr("{n} reported as 0: counted in n and the statistics.", { n: fmtNum(g.zeroN) })}>{tr("{pct} ({n} at 0)", { pct: Math.round((100 * g.ltN) / g.stats.n), n: fmtNum(g.zeroN) })}</span> : Math.round((100 * g.ltN) / g.stats.n)) : "—"}</td>{/* #2505; zeros: #3083, as Thresholds' '+N at 0' */}
                        <td style={td}>{gradeText(g.stats.mean)}</td>
                        {weightingActive && <td style={td}>{gradeText(g.plainMean)}</td>}
                        <td style={td}>{gradeText(g.stats.median)}</td>
                        <td style={td}>{gradeText(g.stats.stdev)}</td>
                        <td style={td}>{g.stats.cv == null ? "—" : g.stats.cv.toFixed(0)}</td>
                        <td style={td}>{gradeText(g.stats.min)}</td>
                        <td style={td}>{gradeText(g.stats.q1)}</td>
                        <td style={td}>{gradeText(g.stats.q3)}</td>
                        <td style={td}>{gradeText(g.stats.max)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </details>
              {(() => { const over = groups.filter((g) => g.stats.n && g.ltN / g.stats.n > 0.5); if (!over.length) return null; const g = over[0]; return <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("{pct}% of {symbol} in \"{pop}\" is below detection: percentiles sit on the limit.", { pct: Math.round((100 * g.ltN) / g.stats.n), symbol, pop: domainLabel(g.key) })}{over.length > 1 ? " " + tr("{n} more group(s) are over half below detection.", { n: over.length - 1 }) : ""}</div>; })()}{/* #2505 */}
              {ceil && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4, display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>{/* #3729 */}
                <span>{tr("{n} results of {symbol} sit on a round maximum, {max} {unit}: a lost '>' limit? Means and caps are too low.", { n: fmtNum(ceil.n), symbol: symLabel, max: fmtNum(toShown(ceil.ceiling)), unit: dispLabel })}</span>
                <button type="button" onClick={markOverLimit} className="gs-btn gs-btn--sm">{tr("Mark them as over the limit ('>')")}</button>
              </div>}
              {ceilDone && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.4 }}>{tr("{n} result(s) of {symbol} marked '>' at {max}. Undo puts them back.", { n: fmtNum(ceilDone.n), symbol: ceilDone.symbol, max: `${fmtNum(ceilDone.max)} ${dispLabel}` })}</div>}
        </>
      )}
      <AdvancedFold data-fine-tune="grade-stats" changes={changedOf([[logLabel, logScale, false], ...(source === "assays" ? [[weightLabel, lengthWeighted, true]] : [])])}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 6 }}>
            <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <input type="checkbox" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} />{" "}{logLabel}</label>{/* #2912 */}
            {/* TASKS.csv #267 */}
            {source === "assays" && (
              <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }} title={tr("Weights every statistic by interval length.")}>
                <input type="checkbox" checked={lengthWeighted} onChange={(e) => setLengthWeighted(e.target.checked)} />{" "}{weightLabel}</label>
            )}
        </div>
      </AdvancedFold>
    </div>
  );
  const capStep = () => (!overallStats ? noValues : (
    <div>
              <div>
                <div style={label}>{logScale ? tr("Log-probability plot — {symbol} ({v}){v2}", { symbol: symLabel, v: dispLabel /* #2192 */, v2: weightingActive ? tr(", length-weighted") : "" }) : tr("Probability plot — {symbol} ({v}){v2}", { symbol: symLabel, v: dispLabel, v2: weightingActive ? tr(", length-weighted") : "" }) /* #2912 */}</div>
                <ProbPlot prob={prob} cap={capFx ? capValue : null} domainLabel={domainLabel} unit={dispLabel} />
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 4 }}>
                  <span>{tr("P97.5 = {a}, P99 = {b} {unit}", { a: capText(prob.p975), b: capText(prob.p99), unit: dispLabel })}</span>
                  {brkAsCap && <button type="button" onClick={() => setCapTest(String(+prob.brk.toPrecision(4)))} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }} title={tr("A second population in the high tail (Sinclair 1976). Check it on the plot.")}>{tr("Test the probability-plot break: {v} {unit}", { v: gradeText(prob.brk), unit: dispLabel })}</button>}{/* #2675 */}
                  <label style={{ display: "flex", alignItems: "center", gap: 5 }}>{tr("Cap to test")}<NumberInput allowEmpty min="0" value={capTest} onChange={(v) => setCapTest(v == null ? "" : String(v))} style={{ ...sel, width: 80 }} aria-label={tr("Cap to test")} /></label>
                  {capFx && <span>{weightingActive ? tr("{above} of {n} above it; {pct}% of the metal removed", { above: capFx.above, n: capFx.n, pct: capFx.pctMetalRemoved.toFixed(1) }) : tr("{above} of {n} above it", { above: capFx.above, n: capFx.n })}</span>}
                </div>
                {/* TASKS.csv #3746 — the metal the top samples carry, where a cap is tested; a cap there says its loss before it is typed */}
                {capFx && prob.vs.length > 1 && (() => { const sw = sortedWeighted(prob.vs, prob.ws, { coerce: true }); const k = metalShareAbove(sw.v, weightingActive ? sw.w : null, capValue + 1e-12 * Math.max(1, capValue), prob.over); return k != null && capFx.above > 0 ? <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 3 }}>{tr("{above} sample(s) above {cap} {unit} hold {pct} % of the metal; a cap keeps {kept} %.", { above: capFx.above, cap: capText(capValue), unit: dispLabel, pct: k.toFixed(1), kept: (100 - capFx.pctMetalRemoved).toFixed(1) })}</div> : null; })()}
                {prob.vs.length > 1 && <div style={{ marginTop: 3 }}><MetalAtRiskTable values={sortedWeighted(prob.vs, prob.ws, { coerce: true }).v} overlaps={prob.over} weights={weightingActive ? sortedWeighted(prob.vs, prob.ws, { coerce: true }).w : null} unitLabel={dispLabel} onSetCap={(g) => setCapTest(String(+Number(g).toPrecision(4)))} /></div>}
                {capWarn && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text-strong)", marginTop: 3, lineHeight: 1.4 }}>{capWarn}</div>}{/* #1676 */}
                {prob.brk > 0 && !brkAsCap && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 3, lineHeight: 1.4 }}>{prob.detStep ? tr("The break ({v} {unit}) is not a cap: it sits above a detection floor ({f} {unit}, {p} % of samples).", { v: gradeText(prob.brk), unit: dispLabel, f: gradeText(prob.detStep.floor), p: Math.round(100 * prob.detStep.share) }) /* #3876 (#3758) */ : prob.log ? tr("The break ({v} {unit}) is below the median: two populations, not a high tail.", { v: gradeText(prob.brk), unit: dispLabel }) : tr("The break ({v} {unit}) is not a cap: the values are not skewed, so it splits two populations.", { v: gradeText(prob.brk), unit: dispLabel })}</div>}{/* #2912 */}
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 2, lineHeight: 1.4 }}>{logScale ? tr("A straight line is one population; a bend in the high tail marks a second, the usual place to cap.") : tr("A straight line is one population; a step marks a second. A skewed element needs Log scale.") /* #2912 */}</div>
              </div>
    </div>
  ));
  // TASKS.csv #2912 — above each cut-off: what a bulk commodity is read by
  const cutStep = () => (!overallStats ? noValues : (
              <div>
                <div style={label}>{tr("Above cut-off — {symbol} ({v})", { symbol: symLabel, v: dispLabel })}</div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 5 }}>{tr("Cut-offs")}<input type="text" value={cutText} onChange={(e) => setCutText(e.target.value)} placeholder={cutDefaults.join(", ")} style={{ ...sel, width: 140 }} aria-label={tr("Cut-offs")} /></label>
                  {cutText.trim() !== "" && <span role="status" style={{ fontSize: "var(--font-size-xs)", color: cutRead.rejected.length ? "var(--color-warn-text)" : "var(--color-text-muted)" }}>{cutRead.values.length ? tr("Read: {v}", { v: cutRead.values.map((x) => String(+x.toPrecision(12))).join(", ") }) : ""}{cutRead.values.length && cutRead.rejected.length ? " · " : ""}{cutRead.rejected.length ? tr("Ignored: {v}", { v: cutRead.rejected.join(", ") }) : ""}</span>}
                  <label style={{ display: "flex", alignItems: "center", gap: 5 }}>{tr("Also show")}<select value="" onChange={(e) => { const v = e.target.value; if (v) setAlsoSyms((a) => (a.includes(v) ? a : [...a, v])); }} style={sel} aria-label={tr("Also show")}>
                      <option value="">{tr("add an element…")}</option>
                      {activeElements.filter((e) => e.symbol !== symbol && !alsoShown.includes(e.symbol)).map((e) => <option key={e.symbol} value={e.symbol}>{elementOptionLabel(e.symbol, e.unit)}</option>)}
                    </select></label>
                  {cutOffers.length > 0 && <span style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Add:")}{cutOffers.map((o) => <button key={o.key} type="button" onClick={() => addCutoff(o.value)} disabled={cutoffs.includes(o.value)} title={o.title} className="gs-btn gs-btn--sm" style={{ cursor: "pointer", padding: "1px 6px" }}>{o.label}</button>)}</span>}{/* #3069 */}
                  {alsoShown.map((x) => <button key={x} type="button" onClick={() => setAlsoSyms((a) => a.filter((y) => y !== x))} className="gs-btn gs-btn--sm" style={{ cursor: "pointer", padding: "2px 8px" }} title={tr("Remove {symbol}", { symbol: x })}>{x} ×</button>)}
                </div>
                {cutRows.length > 0 && (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" }}>
                      <thead><tr>
                        <th style={th}>{tr("Cut-off")}</th><th style={th}>n</th><th style={th}>{tr("% of samples")}</th>
                        {source === "assays" && <><th style={th}>{tr("Metres")}</th><th style={th}>{tr("% of metres")}</th></>}
                        <th style={th}>{tr("Mean {symbol}", { symbol: symLabel })}</th>
                        <th style={th} title={tr("The share of the metal (grade × {w}) in the samples at or above the cut-off", { w: weightingActive ? tr("length") : tr("one per sample") })}>{tr("% of the metal")}</th>{/* #3746 */}
                        {alsoShown.map((x) => <th key={x} style={th}>{tr("Mean {symbol}", { symbol: x })} ({gradeUnitLabel(x, (source === "surface" ? surfaceElementUnits : elementUnits)[x])})</th>)}
                      </tr></thead>
                      <tbody>
                        {cutRows.map((r) => (
                          <tr key={r.cutoff}>
                            <td style={td}>≥ {gradeText(r.cutoff)}</td><td style={td}>{fmtNum(r.n)}</td><td style={td}>{r.pctN.toFixed(1)}</td>
                            {source === "assays" && <><td style={td}>{r.length == null ? "—" : r.length.toFixed(1)}</td><td style={td}>{r.pctLength == null ? "—" : r.pctLength.toFixed(1)}</td></>}
                            <td style={td}>{r.mean == null ? "—" : gradeText(r.mean)}</td>
                            <td style={td}>{r.pctMetal == null ? "—" : r.pctMetal.toFixed(1)}</td>{/* #3746 */}
                            {alsoShown.map((x) => { const m = r.alsoLength?.[x], part = r.also[x] != null && m != null && r.length - m > 0.005; /* #4916 */ return <td key={x} style={td} title={part ? tr("{n} m assayed", { n: +m.toFixed(2) }) : undefined}>{r.also[x] == null ? "—" : gradeText(r.also[x])}{part && <span style={{ color: "var(--color-text-muted)" }}> ({m.toFixed(1)} m)</span>}</td>; })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 3, lineHeight: 1.4 }}>{tr("All domains together; means {v}. None typed: median, Q3, P90.", { v: weightingActive ? tr("length-weighted") : tr("unweighted") }) /* #3754 (6) — surface samples have no core */}</div>
              </div>
  ));
  const steps = [
    { key: "data", label: tr("Data"), render: dataStep, primary: { label: tr("Next") } },
    { key: "distribution", label: tr("Distribution"), render: distStep, primary: { label: tr("Next"), disabled: !overallStats } },
    { key: "cap", label: tr("Cap"), render: capStep, primary: { label: tr("Next"), disabled: !overallStats } },
    { key: "cutoffs", label: tr("Cut-offs"), render: cutStep, primary: { label: tr("Export statistics (CSV)"), onClick: exportCSV, disabled: !overallStats } },
  ];
  return (
    <StepDialog title={tr("Grade statistics")} onClose={onClose} steps={steps} at={at} onAt={setAt} width="min(1200px, 96vw)"
      help={<DialogHelpCard page="grade-statistics" lines={[tr("One element's distribution, by domain.")]} />} />
  );
}

function Histogram({ data, unit, logScale, marks = [], box = null }) {
  if (!data) return <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("No values to plot.")}</div>;
  const w = 680, h = 380, padL = 52, padB = 34, padR = 16, top = 40, boxH = box ? 30 : 0; // #5706: room above for the median, mean and P90 names, a box plot under the axis
  const plotW = w - padL - padR, plotH = h - padB - top - boxH;
  const barW = plotW / data.bins.length;
  // TASKS.csv #5645 — six grades along the axis, as many digits as keep them apart (a log axis from 1,001 to 1,010 read 1000 six times)
  const valueAt = (k) => { const v = data.min + (k / 5) * (data.max - data.min); return logScale ? 10 ** v : v; };
  const gradeAt = distinctBoundFormat([0, 1, 2, 3, 4, 5].map(valueAt), logScale ? (v) => String(+v.toPrecision(3)) /* #1393: 0.00004 read '0.000' */ : (v) => String(+v.toFixed(3)));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block", direction: "ltr" }}>
      {data.bins.map((count, i) => {
        const barH = data.maxCount ? (count / data.maxCount) * plotH : 0;
        return (
          <rect key={i} x={padL + i * barW} y={top + plotH - barH} width={Math.max(0, barW - 1)} height={barH} fill="#4a9be0" />
        );
      })}
      <line x1={padL} y1={top + plotH} x2={padL + plotW} y2={top + plotH} stroke="#c7ccd3" />
      {/* TASKS.csv #3576 — ticks along the grade axis, the vertical axis titled and ticked, the unit under the axis; on a log axis the ticks are the decades (#5706) */}
      {(() => {
        const decades = [];
        if (logScale) for (let k = Math.ceil(data.min); k <= Math.floor(data.max); k++) decades.push(k);
        const at = decades.length > 1 ? decades.map((k) => ({ f: (k - data.min) / (data.max - data.min), text: fmtNum(10 ** k, { maximumSignificantDigits: 3 }) })) : [0, 1, 2, 3, 4, 5].map((k) => ({ f: k / 5, text: gradeAt(valueAt(k)) }));
        return at.map(({ f, text }) => { const x = padL + f * plotW; return <g key={f}><line x1={x} y1={top + plotH} x2={x} y2={top + plotH + 4} stroke="#c7ccd3" /><text x={x} y={top + plotH + 15} fontSize={fontSizes.sm} fill="#55606e" textAnchor={f < 0.04 ? "start" : f > 0.96 ? "end" : "middle"}>{text}</text></g>; });
      })()}
      {box && (() => {
        const fx = (v) => padL + Math.max(0, Math.min(1, ((logScale ? Math.log10(Math.max(v, 10 ** data.min)) : v) - data.min) / (data.max - data.min || 1))) * plotW, y = top + plotH + 30;
        return <g data-box=""><line x1={fx(box.min)} y1={y} x2={fx(box.max)} y2={y} stroke="#8290a0" /><rect x={fx(box.q1)} y={y - 8} width={Math.max(1, fx(box.q3) - fx(box.q1))} height="16" fill="#cfe2f7" stroke="#4a9be0" /><line x1={fx(box.median)} y1={y - 8} x2={fx(box.median)} y2={y + 8} stroke="#1f2933" strokeWidth="2" /></g>;
      })()}
      <text x={padL + plotW / 2} y={h - 3} fontSize={fontSizes.sm} fill="#55606e" textAnchor="middle">{unit}{logScale ? ` (${tr("log scale")})` : ""}</text>
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={padL - 4} y1={top + plotH - f * plotH} x2={padL} y2={top + plotH - f * plotH} stroke="#c7ccd3" /><text x={padL - 6} y={top + plotH - f * plotH + 4} fontSize={fontSizes.xs} fill="#55606e" textAnchor="end">{fmtNum(+(data.maxCount * f).toPrecision(3))}</text></g>)}
      <text transform={`translate(10 ${top + plotH / 2}) rotate(-90)`} fontSize={fontSizes.xs} fill="#55606e" textAnchor="middle">{data.metres ? tr("metres") : tr("samples")}</text>
      {marks.map(([name, v, color], i) => {
        const at = logScale ? (v > 0 ? Math.log10(v) : NaN) : v, f = (at - data.min) / (data.max - data.min);
        if (!(f >= 0 && f <= 1)) return null;
        const x = padL + f * plotW, y = 11 + i * 12, end = f > 0.8;
        return <g key={name} style={{ direction: "ltr" }} /* or Arabic flips the anchor */><line x1={x} y1={y - 8} x2={x} y2={top + plotH} stroke={color} strokeWidth="1.5" strokeDasharray="5 3" /><text x={end ? x - 4 : x + 4} y={y} fontSize={fontSizes.sm} fill={color} textAnchor={end ? "end" : "start"}>{name} {fmtNum(+v.toPrecision(3), { maximumSignificantDigits: 3 })}</text></g>;
      })}
    </svg>
  );
}

// Simple box-and-whisker per domain group: whiskers to actual min/max (not a Tukey 1.5*IQR fence with
// separate outlier points — a lighter first pass; worth revisiting if capping/outlier work needs the
// distinction later).
// TASKS.csv #1213 — half a detection limit of 0.0005 g/t printed as 0.001. Small values keep their significant figures.
// TASKS.csv #3576 — a cap candidate as computed, to four significant figures ('14.72', not '14.720')
export const capText = (v) => (Number.isFinite(v) ? String(+Number(v).toPrecision(4)) : "—");
export const gradeText = (v) => (Number.isFinite(v) ? (v !== 0 && Math.abs(v) < 0.01 ? String(Number(v.toPrecision(3))) : v.toFixed(3)) : "—");
// TASKS.csv #1185 — the same log axis as the histogram: on a linear axis a four-decade Cu distribution left every median in a corner. A value
// of zero or below sits at the smallest positive one.
export function boxPlotScale(stats, logScale, x0, x1) {
  const all = stats.flatMap((s) => [s.min, s.q1, s.median, s.q3, s.max]);
  const pos = all.filter((v) => v > 0);
  const log = logScale && pos.length > 0;
  const low = log ? arrMin(pos) : arrMin(all), high = arrMax(all); // #2902 — a group holds up to every sample (147,659 on the WA iron set): no spread
  const f = log ? (v) => Math.log10(Math.max(v, low)) : (v) => v;
  const span = f(high) - f(low) || 1;
  return { x: (v) => x0 + ((f(v) - f(low)) / span) * (x1 - x0), low, high };
}

// fit: TASKS.csv #1425 — scaled to a narrow pane instead of clipped; #5779: at 260 px its text is at its own size, with countOf (a column of counts), faint (a group drawn pale) and the axis's name under it
function BoxPlots({ groups, domainLabel, logScale, unit, fit = false, countOf = null, faint = () => false, name = "" }) {
  if (!groups.length) return null;
  const w = fit ? 260 : 640, rowH = fit ? (groups.length > 14 ? 14 : 19) : 34, padR = fit ? 12 : 20, half = fit ? 5 : 8;
  // TASKS.csv #2714 — the label margin follows the longest label (up to 40 % of the width); a longer one is cut with an ellipsis
  const names = groups.map((g) => String(domainLabel(g.key)));
  const counts = countOf ? groups.map((g) => String(countOf(g.key))) : [], countW = counts.length ? arrMax(counts.map((c) => c.length)) * 6 + 6 : 0;
  const nameW = labelMargin(names, fontSizes.sm, { min: fit ? 40 : 90, width: w }), padL = nameW + countW;
  const h = groups.length * rowH + 48 - (fit ? 17 : 0); // 14 px more for the ticks (#3481)
  const { x, low, high } = boxPlotScale(groups.map((g) => g.stats), logScale, padL, w - padR); // TASKS.csv #1185
  const ticks = axisTicks(low, high, logScale && low > 0), digits = tickDigits(ticks); // TASKS.csv #5645
  return (
    <svg width={fit ? "100%" : w} height={fit ? undefined : h} viewBox={fit ? `0 0 ${w} ${h}` : undefined} style={{ maxWidth: "100%", display: "block" }}>
      {groups.map((g, i) => {
        const y = (fit ? 0 : 10) + i * rowH + rowH / 2;
        const s = g.stats;
        return (
          <g key={g.key} opacity={faint(g) ? 0.45 : undefined}>
            <text x={fit ? 0 : padL - 8} y={y + 4} fontSize={fontSizes.sm} fill="#1a2028" textAnchor={fit ? "start" : "end"}>{fitLabel(names[i], nameW - 12, fontSizes.sm)}<title>{names[i]}</title></text>
            {countW > 0 && <text x={padL - 10} y={y + 4} fontSize={fontSizes.xs} fill="#55606e" textAnchor="end">{counts[i]}</text>}
            <line x1={x(s.min)} y1={y} x2={x(s.max)} y2={y} stroke="#55606e" strokeWidth="1" />
            <line x1={x(s.min)} y1={y - half * 0.6} x2={x(s.min)} y2={y + half * 0.6} stroke="#55606e" strokeWidth="1" />
            <line x1={x(s.max)} y1={y - half * 0.6} x2={x(s.max)} y2={y + half * 0.6} stroke="#55606e" strokeWidth="1" />
            <rect x={x(s.q1)} y={y - half} width={Math.max(1, x(s.q3) - x(s.q1))} height={2 * half} fill="#4a9be0" fillOpacity="0.35" stroke="#4a9be0" />
            <line x1={x(s.median)} y1={y - half} x2={x(s.median)} y2={y + half} stroke="#1e5a9c" strokeWidth="2" />
          </g>
        );
      })}
      {ticks.map((v) => <g key={v}>{/* TASKS.csv #3481 — round ticks along the bottom, in plain digits */}<line x1={x(v)} x2={x(v)} y1={h - 30} y2={h - 26} stroke="#9aa5b3" /><text x={x(v)} y={h - 17} fontSize={fontSizes.xs} fill="#55606e" textAnchor="middle">{axisFigAt(v, digits)}</text></g>)}
      {fit ? <text x={w - padR} y={h - 3} fontSize={fontSizes.xs} fill="#55606e" textAnchor="end"><title>{`${axisFigAt(low, digits)} – ${axisFigAt(high, digits)} ${unit}`}</title>{fitLabel(name && unit && !name.includes(`(${unit})`) ? `${name} (${unit})` : name || unit, w - padR - (logScale ? 70 : 0), fontSizes.xs)}{logScale ? ` (${tr("log scale")})` : ""}</text> : <>
      <text x={padL} y={h - 6} fontSize={fontSizes.xs} fill="#55606e">{axisFigAt(low, digits)}</text>
      <text x={w - padR} y={h - 6} fontSize={fontSizes.xs} fill="#55606e" textAnchor="end">{axisFigAt(high, digits)} {unit}{logScale ? ` (${tr("log scale")})` : ""}</text></>}
    </svg>
  );
}

const label = { fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", marginBottom: 8 };
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const th = { padding: "4px 8px", color: "var(--color-text-secondary)", fontWeight: 500, textAlign: "right", borderBottom: "1px solid var(--color-border)" };
const td = { padding: "4px 8px", color: "var(--color-text)", textAlign: "right", fontFamily: "'Exo 2', system-ui, sans-serif" };

// TASKS.csv #1388 — normal score of the cumulative length share against log10 grade, one colour per domain; the cap lines
const PROB_COLOURS = ["#2f6db5", "#c9863d", "#3d9a5b", "#b5463f", "#7a5aa8", "#2a9aa0", "#9a7a2a", "#5a6472"];
function ProbPlot({ prob, cap, domainLabel, unit }) {
  const all = prob.series.flatMap((s) => s.points);
  if (all.length < 3) return <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("Too few values above zero for a probability plot.")}</div>;
  const lin = prob.log === false; // #2912 — arithmetic axes: y is the value itself
  const T = (v) => (lin ? v : Math.log10(v));
  const w = 640, h = 220, pl = 46, pb = 26, pr = 90, pt = 8;
  const lines = [[prob.p975, "P97.5", "#b5463f"], [prob.p99, "P99", "#7a1f1f"], [cap, tr("cap"), "#1a2028"]].filter(([v]) => (lin ? Number.isFinite(v) && v !== 0 : v > 0));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of all) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (const [v] of lines) { const l = T(v); if (l < y0) y0 = l; if (l > y1) y1 = l; }
  y1 += 1e-9; x1 += 1e-9;
  const X = (v) => pl + ((v - x0) / (x1 - x0)) * (w - pl - pr), Y = (v) => h - pb - ((v - y0) / (y1 - y0)) * (h - pb - pt);
  const pct = [0.001, 0.01, 0.1, 0.5, 0.9, 0.99, 0.999].map((q) => [q, normalQuantile(q)]).filter(([, z]) => z >= x0 && z <= x1);
  const dec = lin ? linearTicks(y0, y1) : []; if (!lin) for (let d = Math.floor(y0); d <= Math.ceil(y1); d++) if (d >= y0 - 1e-9 && d <= y1) dec.push(d);
  const fmtV = (v) => String(+v.toPrecision(3));
  const dashed = (name) => name === "P97.5" || name === "P99";
  // the line labels, top down, at least 11 px apart (a cap equal to P99 printed over its label)
  const labelY = new Map();
  [...lines].sort((p, q) => q[0] - p[0]).reduce((prev, [v, name]) => { const y = Math.max(Y(T(v)) + 3, prev + 11); labelY.set(name, y); return y; }, -Infinity);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} style={{ maxWidth: "100%", display: "block" }} role="img" aria-label={lin ? tr("Probability plot") : tr("Log-probability plot")}>
      <line x1={pl} x2={pl} y1={pt} y2={h - pb} style={{ stroke: "var(--color-border)" }} />
      <line x1={pl} x2={w - pr} y1={h - pb} y2={h - pb} style={{ stroke: "var(--color-border)" }} />
      {dec.map((d) => <g key={d}><line x1={pl} x2={w - pr} y1={Y(d)} y2={Y(d)} style={{ stroke: "var(--color-hover-bg)" }} /><text x={pl - 4} y={Y(d) + 3} textAnchor="end" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{fmtV(lin ? d : 10 ** d)}</text></g>)}
      {pct.map(([q, z]) => <text key={q} x={X(z)} y={h - pb + 13} textAnchor="middle" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{`${+(q * 100).toFixed(1)}%`}</text>)}
      <text x={w - pr} y={h - 2} textAnchor="end" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{tr("cumulative %")}</text>
      <text x={4} y={pt + 8} fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{unit}</text>
      {lines.map(([v, name, c]) => <g key={name}><line x1={pl} x2={w - pr} y1={Y(T(v))} y2={Y(T(v))} stroke={c} strokeWidth={dashed(name) ? 1 : 1.6} strokeDasharray={dashed(name) ? "5 3" : undefined} /><text x={w - pr + 4} y={labelY.get(name)} fontSize={fontSizes.xs} fill={c}>{`${name} ${capText(v)}`}{/* TASKS.csv #4194 (4) — the text beside the plot says P99 = 1245 (4 figures, capText); the line said 1250 (3) */}</text></g>)}
      {prob.series.map((s, si) => { const c = PROB_COLOURS[si] || "#9aa5b3"; return <g key={s.key}>{thinToPixels(s.points, X, Y).map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={1.7} fill={c} />)}</g>; })}{/* #1512 — one point per pixel, the tail kept */}
      {prob.series.length > 1 && prob.series.slice(0, PROB_COLOURS.length).map((s, si) => <text key={s.key} x={pl + 6} y={pt + 10 + si * 11} fontSize={fontSizes.xs} fill={PROB_COLOURS[si]}>{domainLabel(s.key)}</text>)}
    </svg>
  );
}
// #2912 — about five round ticks between a and b (1, 2 or 5 times a power of ten apart)
export function linearTicks(a, b) {
  if (!(b > a)) return [a];
  const raw = (b - a) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= raw);
  const out = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
export { BoxPlots }; // TASKS.csv #1425 — the Downhole logs pane draws the same box plots
