// TASKS.csv #843 — anomaly maps of surface samples: one element by its saved threshold (#841) or by percentile classes,
// or a pathfinder index for a deposit type; the classes are judged within populations (medium, a file column, or the map
// unit a sample falls in), and a spatial-coherence check marks anomalies that stand alone. Matt: "Keep going" (#839
// build order 3; docs/ideas/soils-stream-sediments.md 4.2, 4.4, 6.1). The legend states the rule, so a printed map
// can be reviewed.
//
// Pathfinder index = the MEAN of the robust z-scores ((log10 x - median) / 1.4826 MAD, within the sample's population;
// lib/thresholds.js robustZ) of the index's elements the sample has (at least half of them, else no index). A mean,
// not a sum, so samples missing an element stay on the same scale. The presets are STARTING suites from the
// deposit-model literature; they vary with cover, climate and weathering and are meant to be edited after an
// orientation survey. Additive indices are criticized as arbitrary next to multivariate methods (Grunsky 2010); they
// are offered because they are transparent.
//
// Coherence: an anomalous sample (top class) with fewer than `minNeighbours` other anomalous samples within `radius`
// metres is "isolated" - usually a nugget, contamination or a typing error; coherent anomalies are the targets.
//
// TASKS.csv #853 — hot spots: the Getis-Ord Gi* statistic (Getis & Ord 1992, Geographical Analysis 24, 189-206) of the
// log10 values, each sample with its neighbours within `radius` (itself included, binary weights): z > 0 where a sample
// and its neighbours are high together, so a cluster of moderate values scores high and a lone spike among background
// does not. Classes at the two-sided 95 % (1.96) and 99 % (2.576) levels, with NO correction for the many tests made
// (one per sample): the usual practice, and a reason to read the 95 % class as a hint. On the logs because geochemical
// values are skewed. TASKS.csv #1382 / #1401 (review #1352, Silvertip) — one medium at a time: the mean and SD are those of the
// samples of the same medium, and a sample's neighbours are of its own medium. Pooled, soils beside mineralised rock chips
// and regional streams made the whole soil line a 99 % hot spot.
import { pctColumn } from "./oxideColumn.js"; // TASKS.csv #6037
import { CATEGORY_COLORS, assignCodeColours } from "./codeColour.js"; // TASKS.csv #4244
import { isNoValue } from "./nullText.js"; // TASKS.csv #4245 — NULL / NA in a flag column are no value
import { textAttrFields, textAttrFieldGroups, numericAttrValues } from "./textAttrFields.js"; // TASKS.csv #4263; numericAttrValues: #4261
import { rampColours } from "./mapGraduated.js"; // TASKS.csv #4261
import { populations, groupKeyFn, candidateThresholds, robustZ, quantileSorted, defaultPopulations, populationSummary, surfaceThresholdIn, limitTooHigh, thresholdVerdict } from "./thresholds.js"; // surfaceThresholdIn: #5140
import { valueIn } from "./geochem.js";
import { isBelowDetection } from "./assayFlags.js";
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import { startBreaks, classOfValue, breakLabels, classColours } from "./classBreaks.js"; // TASKS.csv #4846

export const PATHFINDER_PRESETS = [
  { id: "porphyry", label: "Porphyry Cu (± Au, Mo)", elements: ["Cu", "Mo", "Au", "Ag"], ref: "Sillitoe 2010; Halley et al. 2015" },
  { id: "porphyry_halo", label: "Porphyry outer halo", elements: ["Zn", "Mn", "Pb", "Ag"], ref: "Halley et al. 2015" },
  { id: "epithermal", label: "Epithermal Au–Ag", elements: ["Au", "Ag", "As", "Sb", "Hg", "Tl", "Se", "Te"], ref: "Hedenquist et al. 2000" },
  { id: "vms", label: "Volcanogenic massive sulphide (VMS)", elements: ["Cu", "Zn", "Pb", "Ag", "Au", "Ba", "Hg", "Tl"], ref: "Galley et al. 2007" },
  { id: "orogenic", label: "Orogenic Au", elements: ["Au", "As", "Sb", "W", "Bi", "Te"], ref: "Goldfarb et al. 2005" },
  { id: "carlin", label: "Carlin-type Au", elements: ["Au", "As", "Sb", "Hg", "Tl"], ref: "Cline et al. 2005" },
  { id: "sedex", label: "Sediment-hosted Zn–Pb (SEDEX / MVT)", elements: ["Zn", "Pb", "Ag", "Ba", "Tl", "Mn"], ref: "Leach et al. 2005" },
  // TASKS.csv #1386 — Silvertip's own style: high-temperature carbonate-replacement (manto / chimney) Ag–Pb–Zn with Mn haloes
  { id: "crd", label: "Carbonate replacement (CRD / manto) Ag–Pb–Zn", elements: ["Ag", "Pb", "Zn", "Mn", "Cd", "Sb", "As"], ref: "Megaw et al. 1988" },
  { id: "nicupge", label: "Magmatic Ni–Cu–PGE", elements: ["Ni", "Cu", "Co", "Cr", "Pt", "Pd"], ref: "Naldrett 2004" },
  { id: "lct", label: "LCT pegmatite / lithium", elements: ["Li", "Cs", "Rb", "Ta", "Sn", "Be", "Nb"], ref: "Selway et al. 2005" },
  { id: "uranium", label: "Unconformity uranium", elements: ["U", "Ni", "Co", "As", "B", "Pb"], ref: "Jefferson et al. 2007" },
  { id: "iocg", label: "Iron oxide copper–gold (IOCG)", elements: ["Cu", "Au", "U", "La", "Ce", "Co"], ref: "Williams et al. 2005" },
];

export const DEFAULT_ANOMALY = { mode: "medium", symbol: null, scheme: "threshold", preset: null /* #1322 — no deposit type assumed: GeoStrix is used for all of them */, elements: null, groupBy: null, coherence: false, radius: 100, minNeighbours: 1, hotRadius: 250 };
export const HOTSPOT_MIN_SAMPLES = 8;
export const UNRANKED_COLOUR = "#737373";
// TASKS.csv #5507 / #5508 — a result below detection ('<x', stored at x/2) is never above the lowest class by a tie, and stays in its population.
// Only when its limit x is above the value where the anomalous classes start could it be anomalous: then it cannot be ranked, and is left
// out. The cut is worked out with every sample in, then once more without those left out. -> those samples
export function unrankableBelow(samples, symbol, { valueOf, keyOf, cutOf = anomalousStart, pool = (pops) => pops }) {
  const out = new Set();
  for (let pass = 0; pass < 2; pass++) {
    for (const p of pool(populations(samples, { valueOf: (s) => (out.has(s) ? null : valueOf(s)), keyOf }))) {
      const below = [], found = [];
      p.idx.forEach((i, k) => { if (isBelowDetection(samples[i], symbol)) below.push([samples[i], p.values[k]]); else found.push(p.values[k]); });
      if (!below.length) continue;
      const cut = cutOf(p, found);
      below.forEach(([s, v]) => { if (limitTooHigh(v, cut)) out.add(s); });
    }
  }
  return out;
}
// the rank (0-based) of the first value equal to v: equal values share the class of their lowest rank
const lowestRank = (sorted, v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo; };
// the lowest detected value that lands in the anomalous percentile classes (95th and up); none does: the 95th percentile itself. No detected
// value at all: nothing can be anomalous, so nothing is left out
function anomalousStart(p, found) {
  if (!found.length) return null;
  const sorted = p.summary.sorted, q = quantileSorted(sorted, 0.95);
  let start = Infinity;
  for (const v of found) if (v >= q && v < start && lowestRank(sorted, v) >= 0.95 * (sorted.length - 1) - 1e-9) start = v;
  return start < Infinity ? start : q;
}
// a below-detection result gives no more than background: its value is read no higher than the middle of its population
const notAboveMiddle = (p, k, s, symbol) => (isBelowDetection(s, symbol) ? Math.min(p.values[k], quantileSorted(p.summary.sorted, 0.5)) : p.values[k]);
export { notAboveMiddle };
// an element's robust z per sample within its population -> Map(index -> z); a limit too high to rank has none (#5508)
export function robustZOf(samples, sym, units, keyOf) {
  const out = new Map(), valueOf = (s) => valueIn(s, sym, units[sym] || "ppm", units), skip = unrankableBelow(samples, sym, { valueOf, keyOf });
  populations(samples, { valueOf: (s) => (skip.has(s) ? null : valueOf(s)), keyOf }).forEach((p) => p.idx.forEach((i, k) => { const v = robustZ(notAboveMiddle(p, k, samples[i], sym), p.summary); if (v != null) out.set(i, v); }));
  return out;
}
// TASKS.csv #6019 — one rule for a pathfinder index, for the anomaly map and the Evidence overlay: the map asked for half of the elements ASSAYED (four of seven, when only
// three had a spread: no score at all), the overlay for half of those with a spread. A recipe's elements the project has (present: a unit), lacks (missing), has with no
// spread in any population (flat, #3819: more than half the values are one number, a detection-limit floor), and those that count (used). An index needs two that count, and a
// sample two of them and at least half. -> { all, present, missing, used, flat, maps, need, values: the mean robust z per sample (NaN: too few) }
export function pathfinderIndex(samples, recipe, units, keyOf, z = (sym) => robustZOf(samples, sym, units, keyOf)) {
  const all = recipe || [], present = all.filter((e) => units[e]), missing = all.filter((e) => !units[e]), maps = new Map(present.map((e) => [e, z(e)]));
  const used = present.filter((e) => maps.get(e).size > 0), flat = present.filter((e) => !maps.get(e).size), need = used.length < 2 ? Infinity : Math.max(2, Math.ceil(used.length / 2));
  const values = (samples || []).map((_, i) => { let sum = 0, n = 0; for (const e of used) { const v = maps.get(e).get(i); if (v != null) { sum += v; n++; } } return n >= need ? sum / n : NaN; });
  return { all, present, missing, used, flat, maps, need, values };
}
const NODATA = "#e6e6e6";
const SCHEMES = {
  threshold: ["#bdbdbd", "#fd8d3c", "#d7301f"],
  percentile: ["#bdbdbd", "#fed976", "#feb24c", "#fd8d3c", "#e31a1c", "#800026"],
  index: ["#bdbdbd", "#fecc5c", "#fd8d3c", "#e31a1c"],
};
// TASKS.csv #4846 — Custom classes for one element: the breaks the user typed (cfg.custom[symbol].breaks: { [population key, or ALL_SAMPLES]:
// [values in the element's unit] }), each population's own; until typed, its percentile cuts rounded (startBreaks), so editing starts from
// the classes shown. No population grouping chosen: all samples together. Colours: cfg.custom[symbol].colours per class, low to high, else
// grey then a warm ramp (the percentile classes' colours at six classes). With populations, class k is each population's k-th range.
export const ALL_SAMPLES = "*";
const WARM = ["#fed976", "#feb24c", "#fd8d3c", "#e31a1c", "#800026"];
export const customDefaultColours = (n) => (n <= 1 ? ["#bdbdbd"] : ["#bdbdbd", ...rampColours(n - 1, WARM)]);
function customClasses(samples, c, sym, unit, units, mapLayers, classOf, cant) {
  const own = c.custom?.[sym] || {}, typed = own.breaks || {}, groupBy = c.groupBy && c.groupBy !== "none" ? c.groupBy : null; // "none": all samples, as no choice
  const keyOf = groupBy ? groupKeyFn(groupBy, mapLayers, samples) : () => ALL_SAMPLES;
  const typedOf = (key) => (Array.isArray(typed[key]) ? [...new Set(typed[key].filter(Number.isFinite))].sort((a, b) => a - b) : null);
  const valueOf = (s) => valueIn(s, sym, unit, units);
  const lastBreak = (p, found) => { const b = typedOf(p.key) || (found.length && p.summary.min !== p.summary.max ? startBreaks(p.values) : []); return b.length ? b[b.length - 1] : null; };
  unrankableBelow(samples, sym, { valueOf, keyOf, cutOf: lastBreak }).forEach((s) => cant.add(s)); // #5508
  let under = false; // a below-detection result whose limit is above the first break sits in the lowest class: its label says so
  const pops = populations(samples, { valueOf: (s) => (cant.has(s) ? null : valueOf(s)), keyOf });
  const breaks = {}, started = [];
  for (const p of pops) {
    const t = typedOf(p.key);
    if (t) breaks[p.key] = t; else { breaks[p.key] = p.summary.min === p.summary.max ? [] : startBreaks(p.values); started.push(p.key); }
    p.idx.forEach((i, k) => {
      const nd = isBelowDetection(samples[i], sym);
      if (nd && 2 * p.values[k] > breaks[p.key][0]) under = true;
      classOf[i] = nd ? 0 : classOfValue(p.values[k], breaks[p.key]); // #5507
    });
  }
  const K = pops.reduce((m, p) => Math.max(m, breaks[p.key].length + 1), 1), u = gradeUnitLabel(sym, unit);
  const count = new Array(K).fill(0);
  for (const p of pops) p.idx.forEach((i) => { count[classOf[i]]++; });
  const colours = classColours(K, own.colours, customDefaultColours);
  const classes = Array.from({ length: K }, (_, i) => ({
    label: pops.length === 1 ? `${breakLabels(breaks[pops[0].key], u)[i]} (${count[i]})` : pops.filter((p) => i <= breaks[p.key].length).map((p) => `${breakLabels(breaks[p.key], u)[i]} ${p.key}`).join("; ") + ` (${count[i]})`,
    color: colours[i],
  }));
  if (under) classes[0] = { ...classes[0], plainLabel: classes[0].label, label: classes[0].label.replace(/ \((\d+)\)$/, ", or below detection ($1)") };
  const label = `${sym} (${u}): typed classes${groupBy ? ` within each population (${groupLabelOf(groupBy)})` : ""}`;
  return { classes, label, anomalousFrom: K - 1, custom: { breaks, started, keys: pops.map((p) => p.key), colours } };
}
const fmt = (v) => (v == null || !Number.isFinite(v) ? "—" : v >= 100 ? Math.round(v).toLocaleString() : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toPrecision(2));

// TASKS.csv #1820 (review #1646, Kodiak) — a population too small for percentiles or a threshold: grouped by rock Lithology, every
// one-sample lithology (a 109 ppm tonalite) was '98th percentile and above' while a 5,360 ppm diorite in a group of 13 was 90th-95th.
// Populations under MIN_POPULATION samples are pooled into one; if even the pool is too small, they stay unclassed. Both are named in
// the notes. -> { pops, pooled: [keys], unclassed: [keys] }
export const MIN_POPULATION = 10;
export function poolSmallPopulations(pops, min = MIN_POPULATION) {
  const big = pops.filter((p) => p.values.length >= min), small = pops.filter((p) => p.values.length < min);
  if (!small.length) return { pops, pooled: [], unclassed: [] };
  const values = small.flatMap((p) => p.values), idx = small.flatMap((p) => p.idx), censored = small.reduce((a, p) => a + (p.censored || 0), 0);
  const keys = small.map((p) => String(p.key));
  if (values.length < min) return { pops: big, pooled: [], unclassed: keys };
  return { pops: [...big, { key: "(small groups pooled)", values, idx, censored, zero: 0, summary: populationSummary(values, censored) }], pooled: keys, unclassed: [] };
}
const smallNotes = (notes, pooled, unclassed, min) => {
  const list = (k) => (k.length > 6 ? `${k.slice(0, 6).join(", ")} and ${k.length - 6} more` : k.join(", "));
  if (pooled.length) notes.push({ text: "{n} population(s) with fewer than {min} samples ({list}) were pooled into one: too few for percentiles of their own.", params: { n: pooled.length, min, list: list(pooled) } });
  if (unclassed.length) notes.push({ text: "{n} population(s) with fewer than {min} samples ({list}) are left unclassed: too few for percentiles, even pooled.", params: { n: unclassed.length, min, list: list(unclassed) } });
};

// samples (the drawn ones), cfg (DEFAULT_ANOMALY + choices), ctx { units, mapLayers, thresholds (store.geochemThresholds) }
// -> { classOf: Int8Array (-1 no value), isolated: Uint8Array, classes: [{ label, color }], label, notes: [{ text, params }] (for t()), anomalousFrom }
export function anomalyClasses(samples, cfg, { units = {}, mapLayers = [], thresholds = [] } = {}) {
  const n = samples.length, classOf = new Int8Array(n).fill(-1), notes = [];
  let stat = null; // #853 — the hot-spot z per sample
  // TASKS.csv #1025 — the value each sample was classified on (element in its unit, or the index), for the class CSV
  const values = new Float64Array(n).fill(NaN);
  let valueName = null;
  const c = { ...DEFAULT_ANOMALY, ...cfg };
  let classes = [], label = "", anomalousFrom = Infinity, custom = null; // custom: #4846
  let fieldName = null, textOf = null; // #1822 — the field a categorical map is coloured by, and each sample's text
  const cant = new Set(); // #5508 — samples whose detection limit is too high to rank them
  if (c.mode === "element" && c.symbol) {
    const sym = c.symbol, unit = units[sym] || "ppm";
    samples.forEach((s, i) => { const v = valueIn(s, sym, unit, units); if (v != null) values[i] = v; });
    valueName = pctColumn(sym, unit);
    if (c.scheme === "custom") ({ classes, label, anomalousFrom, custom } = customClasses(samples, c, sym, unit, units, mapLayers, classOf, cant)); // #4846
    else {
    const { saved, stale } = surfaceThresholdIn(thresholds, sym, unit); // #2196 — a drill threshold is not a surface one; #5140 — in the samples' unit
    const scheme = c.scheme === "threshold" && saved ? "threshold" : "percentile";
    if (c.scheme === "threshold" && stale) notes.push({ text: "The saved {sym} threshold is in another unit ({u}): percentile classes shown instead.", params: { sym, u: stale.unit } });
    else if (c.scheme === "threshold" && !saved) notes.push({ text: "No threshold saved for {sym} (Geochem > Thresholds): percentile classes shown instead.", params: { sym } });
    const groupBy = c.groupBy || (scheme === "threshold" ? saved.groupBy : defaultPopulations(samples)); // #932
    const below = scheme === "threshold" && saved.direction === "below"; // TASKS.csv #3173 — a depletion rule: the low side is the anomaly
    const keyOf = groupKeyFn(groupBy, mapLayers, samples), valueOf = (s) => valueIn(s, sym, unit, units);
    const cutOf = scheme === "threshold" ? (p) => saved.values?.[p.key] ?? candidateThresholds(p.summary).values[saved.method] ?? null : undefined; // #5508
    unrankableBelow(samples, sym, { valueOf, keyOf, cutOf, pool: (list) => poolSmallPopulations(list).pops }).forEach((s) => cant.add(s));
    let under = false; // a below-detection result in the lowest class whose limit is above that class's upper value
    const pooledP = poolSmallPopulations(populations(samples, { valueOf: (s) => (cant.has(s) ? null : valueOf(s)), keyOf })); // #1820; samples: #1796
    const pops = pooledP.pops;
    smallNotes(notes, pooledP.pooled, pooledP.unclassed, MIN_POPULATION);
    if (scheme === "threshold") {
      classes = below ? [{ label: `above the 25th percentile` }, { label: `25th percentile to the threshold` }, { label: `at or below the threshold (depleted)` }] : [{ label: `below the 75th percentile` }, { label: `75th percentile to the threshold` }, { label: `at or above the threshold (anomalous)` }];
      anomalousFrom = 2;
      pops.forEach((p) => {
        let t = saved.values?.[p.key];
        if (t == null) { t = candidateThresholds(p.summary).values[saved.method]; if (t != null) notes.push({ text: "\"{pop}\" was not in the saved populations: its {rule} recomputed ({t} {unit}).", params: { pop: p.key, rule: saved.methodLabel, t: fmt(t), unit } }); }
        const p75 = quantileSorted(p.summary.sorted, 0.75), p25 = quantileSorted(p.summary.sorted, 0.25);
        const lowRank = (v) => lowestRank(p.summary.sorted, v) >= 0.75 * (p.summary.sorted.length - 1) - 1e-9; // #5507
        p.idx.forEach((i, k) => {
          const v = p.values[k], nd = isBelowDetection(samples[i], sym); // #5507 — below detection: never above the lowest class by a tie
          if (nd && !below && 2 * v > p75) under = true;
          const hit = thresholdVerdict(v, nd, t, below) === "yes"; // #6018 — the CSVs' rule
          classOf[i] = hit ? 2 : below ? (v <= p25 ? 1 : 0) : !nd && v >= p75 && lowRank(v) ? 1 : 0;
        });
      });
      label = `${sym} (${gradeUnitLabel(sym, unit)}): ${saved.methodLabel}${saved.ref ? ` (${saved.ref})` : ""}, populations by ${String(saved.groupLabel || groupBy).toLowerCase()}, decided ${saved.decided}`;
    } else {
      const cuts = [0.5, 0.75, 0.9, 0.95, 0.98];
      classes = [{ label: "below the 50th percentile" }, { label: "50th–75th percentile" }, { label: "75th–90th percentile" }, { label: "90th–95th percentile" }, { label: "95th–98th percentile" }, { label: "98th percentile and above" }];
      anomalousFrom = 4;
      pops.forEach((p) => {
        const s = p.summary.sorted, q = cuts.map((x) => quantileSorted(s, x));
        p.idx.forEach((i, k) => {
          const v = p.values[k];
          let cl = 0;
          if (isBelowDetection(samples[i], sym)) { if (2 * v > q[0]) under = true; }
          else { const rank = lowestRank(s, v); q.forEach((qq, j) => { if (v >= qq && rank >= cuts[j] * (s.length - 1) - 1e-9) cl = j + 1; }); } // #5507
          classOf[i] = cl;
        });
      });
      // TASKS.csv #4197 (#4191 (12), Kendal review) — the classes named percentiles and no value: with one population each class says its range too
      if (pops.length === 1) { const q = cuts.map((x) => quantileSorted(pops[0].summary.sorted, x)), u = gradeUnitLabel(sym, unit); if (q.every((x, i) => !i || x > q[i - 1])) classes = classes.map((x, i) => ({ ...x, label: `${x.label} (${i === 0 ? `< ${fmt(q[0])}` : i === cuts.length ? `≥ ${fmt(q[i - 1])}` : `${fmt(q[i - 1])}–${fmt(q[i])}`} ${u})` })); }
      label = `${sym} (${gradeUnitLabel(sym, unit)}): percentile classes within each population (${groupLabelOf(groupBy)})`;
    }
    classes = classes.map((x, i) => ({ ...x, color: SCHEMES[scheme][i] }));
    if (under) classes[0] = { ...classes[0], plainLabel: classes[0].label, label: `${classes[0].label}, or below detection` }; // #5508
    if (scheme === "percentile") { // #5507 — no spread: one neutral class
      const flat = pops.filter((p) => p.summary.min === p.summary.max);
      if (pops.length && flat.length === pops.length) { classes = [{ label: "No spread", color: SCHEMES.percentile[0] }]; anomalousFrom = 1; pops.forEach((p) => p.idx.forEach((i) => { classOf[i] = 0; })); }
      else if (flat.length) notes.push({ text: "No spread in {list}: in the lowest class.", params: { list: flat.map((p) => p.key).join(", ") } });
    }
    }
  } else if (c.mode === "index") {
    const preset = PATHFINDER_PRESETS.find((p) => p.id === c.preset) || null;
    if (!preset && !c.elements?.length) notes.push({ text: "Choose a deposit type for this index." });
    const wanted = (c.elements?.length ? c.elements : preset?.elements || []);
    const groupBy = c.groupBy || defaultPopulations(samples); // #932 — public and project samples apart
    const { used, flat, missing, values: index } = pathfinderIndex(samples, wanted, units, groupKeyFn(groupBy, mapLayers, samples) /* #1796 */); // #6019
    if (missing.length) notes.push({ text: "Not in the samples: {list}.", params: { list: missing.join(", ") } });
    if (flat.length) notes.push({ text: "No spread (more than half of the {list} values are one number, so its robust z is empty): left out.", params: { list: flat.join(", ") } });
    if (wanted.length && used.length < 2) notes.push({ text: "Needs two or more elements with a spread; this project has {used} of {n}.", params: { used: used.join(", ") || "none", n: wanted.length } });
    index.forEach((m, i) => {
      if (Number.isNaN(m)) return;
      values[i] = Math.round(m * 1000) / 1000;
      classOf[i] = m >= 3 ? 3 : m >= 2 ? 2 : m >= 1 ? 1 : 0;
    });
    classes = [{ label: "index below 1" }, { label: "index 1 to 2" }, { label: "index 2 to 3" }, { label: "index 3 and above" }].map((x, i) => ({ ...x, color: SCHEMES.index[i] }));
    anomalousFrom = 2;
    valueName = `${preset?.id || "custom"}_index_z`;
    label = `${preset?.label || "Custom"} index: mean robust z of ${used.join(", ") || "(none of its elements)"} (${used.length} of ${wanted.length} elements)${c.elements?.length ? " (edited)" : ""}${preset ? `; ${preset.ref}` : ""}; within ${groupLabelOf(groupBy)}`;
  } else if (c.mode === "field" && c.field && numericAttrValues(samples, c.field)) { // TASKS.csv #4261 (#4245) — a measured number (MagSusc, a wavelength) as a ramp
    const field = c.field, vals = numericAttrValues(samples, field).sort((a, b) => a - b);
    const at = (p) => vals[Math.min(vals.length - 1, Math.round(p * (vals.length - 1)))], span = vals[vals.length - 1] - vals[0], step = span > 0 ? 10 ** (Math.floor(Math.log10(span)) - 2) : 1, nice = (x) => +(Math.round(x / step) * step).toFixed(9); // three figures of the data's own spread: 2,198.8 to 2,217.4 nm is not 2,200 and 2,210
    const breaks = [...new Set([0.25, 0.5, 0.75, 0.9, 0.98].map((p) => nice(at(p))))].filter((b) => b > vals[0]).sort((a, b) => a - b);
    const cls = (v) => { let k = 0; while (k < breaks.length && v >= breaks[k]) k++; return k; };
    const cnt = new Array(breaks.length + 1).fill(0);
    samples.forEach((s, i) => { const t = textAttr(s, field), v = t === "" ? NaN : Number(t); if (Number.isFinite(v)) { const k = cls(v); classOf[i] = k; cnt[k]++; } });
    const colours = rampColours(breaks.length + 1);
    classes = cnt.map((k, i) => ({ label: `${i === 0 ? `< ${breaks[0]}` : i === breaks.length ? `≥ ${breaks[i - 1]}` : `${breaks[i - 1]} – ${breaks[i]}`} (${k})`, color: colours[i] }));
    const missing = samples.filter((s) => !Number.isFinite(Number(textAttr(s, field) || NaN))).length;
    if (missing) notes.push({ text: "{n} of {m} samples have no {field}: drawn in the no-value colour.", params: { n: missing, m: n, field } });
    label = `${field}: ${vals.length} value(s), in classes at the 25th, 50th, 75th, 90th and 98th percentiles`;
    fieldName = field; textOf = samples.map((s) => textAttr(s, field));
  } else if (c.mode === "field" && c.field) { // TASKS.csv #1822 (review #1646, Kodiak) — a sample text field (lithology, alteration, mineral) as categorical classes
    const field = c.field, counts = new Map();
    samples.forEach((s) => { const v = textAttr(s, field); if (v) counts.set(v, (counts.get(v) || 0) + 1); });
    const sorted = [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
    const kept = sorted.slice(0, FIELD_CLASS_MAX), rest = sorted.slice(FIELD_CLASS_MAX);
    const index = new Map(kept.map(([v], i) => [v, i]));
    const codeColours = assignCodeColours(kept.map(([v]) => v)); // #4244 — a code's colour comes from the code, not its rank
    const flag = kept.length > 0 && kept.every(([v]) => v === "0" || v === "1"); // TASKS.csv #4245 — a 0 / 1 column: present / absent, as the logs' flags (#4188)
    classes = kept.map(([v, k]) => (flag ? { label: `${v === "1" ? "present" : "absent"} (${k})`, color: v === "1" ? "#d1495b" : "#dde1e6" } : { label: `${v} (${k})`, color: codeColours.get(String(v).trim()) }));
    if (rest.length) classes.push({ label: `other (${rest.length} more values, ${rest.reduce((a, [, k]) => a + k, 0)} samples)`, color: "#9e9e9e" });
    samples.forEach((s, i) => { const v = textAttr(s, field); if (!v) return; const k = index.get(v); classOf[i] = k != null ? k : kept.length; });
    const missing = samples.filter((s) => !textAttr(s, field)).length;
    if (missing) notes.push({ text: "{n} of {m} samples have no {field}: drawn in the no-value colour.", params: { n: missing, m: n, field } });
    label = `${field}: ${sorted.length} value(s)`;
    fieldName = field; textOf = samples.map((s) => textAttr(s, field));
  } else if (c.mode === "hotspot" && c.symbol) { // TASKS.csv #853
    const sym = c.symbol, unit = units[sym] || "ppm", R = Math.max(1, Number(c.hotRadius) || 250);
    samples.forEach((s, i) => { const v = valueIn(s, sym, unit, units); if (v != null) values[i] = v; });
    valueName = pctColumn(sym, unit);
    const idx = [], xs = [];
    unrankableBelow(samples, sym, { valueOf: (s) => valueIn(s, sym, unit, units), keyOf: (s) => s.medium || "" }).forEach((s) => cant.add(s)); // #5508
    const read = new Map(); // below detection: no higher than the middle of its medium
    populations(samples, { valueOf: (s) => (cant.has(s) ? null : valueIn(s, sym, unit, units)), keyOf: (s) => s.medium || "" }).forEach((p) => p.idx.forEach((i, k) => read.set(i, notAboveMiddle(p, k, samples[i], sym))));
    samples.forEach((s, i) => { const v = read.get(i); if (v > 0) { idx.push(i); xs.push(Math.log10(v)); } });
    classes = [{ label: "cold spot (99 %)", color: "#2166ac" }, { label: "cold spot (95 %)", color: "#92c5de" }, { label: "not significant", color: "#bdbdbd" }, { label: "hot spot (95 %)", color: "#f4a582" }, { label: "hot spot (99 %)", color: "#b2182b" }];
    anomalousFrom = 3;
    // #1382 — each medium on its own: its own mean, SD and neighbours
    const byMedium = new Map();
    idx.forEach((i, k) => { const md = samples[i].medium || ""; (byMedium.get(md) || byMedium.set(md, []).get(md)).push(k); });
    const z = new Float32Array(samples.length).fill(NaN), few = [];
    let undefinedZ = 0; // #5154
    byMedium.forEach((ks, md) => {
      const mm = ks.length;
      if (mm < HOTSPOT_MIN_SAMPLES) { few.push(md || "?"); return; }
      const mean = ks.reduce((a, k) => a + xs[k], 0) / mm, S = Math.sqrt(ks.reduce((a, k) => a + (xs[k] - mean) ** 2, 0) / mm);
      const flat = !(S > 1e-12 * Math.max(1, Math.abs(mean))); // #5154 — equal values (a rounding residue is no variance)
      const cell = new Map(), key = (x, y) => `${Math.floor(x / R)},${Math.floor(y / R)}`;
      ks.forEach((k) => { const s = samples[idx[k]], kk = key(s.x, s.y); (cell.get(kk) || cell.set(kk, []).get(kk)).push(k); });
      ks.forEach((k) => {
        const i = idx[k], s = samples[i], cx = Math.floor(s.x / R), cy = Math.floor(s.y / R);
        let W = 0, sum = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of cell.get(`${cx + dx},${cy + dy}`) || []) { const t = samples[idx[j]]; if (Math.hypot(t.x - s.x, t.y - s.y) <= R) { W++; sum += xs[j]; } }
        const denom = S * Math.sqrt(Math.max(0, (mm * W - W * W) / (mm - 1)));
        // TASKS.csv #5154 (Codex audit 40, GS-491) — no denominator (the neighbourhood takes in the whole medium, or the values do not vary): no
        // statistic and no class, where z = 0 had read 'not significant'
        if (flat || !(denom > 0)) { undefinedZ++; return; }
        z[i] = (sum - mean * W) / denom;
        const g = z[i];
        classOf[i] = g <= -2.576 ? 0 : g <= -1.96 ? 1 : g < 1.96 ? 2 : g < 2.576 ? 3 : 4;
      });
    });
    if (few.length < byMedium.size) stat = z;
    if (undefinedZ) notes.push({ text: "{n} sample(s) have no Gi* statistic: the radius takes in every sample of the medium, or the values do not vary.", params: { n: undefinedZ } }); // #5154
    if (few.length) notes.push({ text: "Fewer than {min} samples with {sym} in {media}: no hot-spot statistic there.", params: { min: HOTSPOT_MIN_SAMPLES, sym, media: few.join(", ") } });
    label = `${sym} (${gradeUnitLabel(sym, unit)}): Getis–Ord Gi* hot spots of log values, each medium against itself, neighbours within ${R} m (Getis & Ord 1992); two-sided 95 % / 99 %, no correction for multiple tests`;
    c.coherence = false; // already a spatial statistic
  } else {
    return null;
  }
  if (c.symbol && (c.mode === "element" || c.mode === "hotspot")) {
    // #5507 — a table mostly below detection says so
    let valued = 0, under = 0;
    samples.forEach((s, i) => { if (Number.isFinite(values[i])) { valued++; if (isBelowDetection(s, c.symbol)) under++; } });
    if (under > valued / 2) notes.push({ text: "{p}% of the {sym} results are below detection.", params: { p: Math.round((100 * under) / valued), sym: c.symbol } });
  }
  // #5508 — the samples that cannot be ranked are a class of their own, FIRST, so that nothing reads it as anomalous
  const unranked = cant.size ? 0 : -1;
  if (cant.size) {
    samples.forEach((s, i) => { if (cant.has(s)) classOf[i] = 0; else if (classOf[i] >= 0) classOf[i] += 1; });
    classes = [{ label: "Limit too high to rank", color: UNRANKED_COLOUR }, ...classes]; // a key of its own, so the legend can say it in the user's language
    notes.push({ text: "Limit too high to rank: {n}.", params: { n: cant.size } });
    anomalousFrom += 1;
  }
  // coherence
  const isolated = new Uint8Array(n);
  let isolatedCount = 0, anomalousCount = 0;
  if (c.coherence) {
    const R = Math.max(1, Number(c.radius) || 100), need = Math.max(1, Number(c.minNeighbours) || 1);
    const cell = new Map(), key = (x, y) => `${Math.floor(x / R)},${Math.floor(y / R)}`;
    samples.forEach((s, i) => { if (classOf[i] >= anomalousFrom) { const k = key(s.x, s.y); (cell.get(k) || cell.set(k, []).get(k)).push(i); } });
    samples.forEach((s, i) => {
      if (classOf[i] < anomalousFrom) return;
      anomalousCount++;
      const cx = Math.floor(s.x / R), cy = Math.floor(s.y / R);
      let nb = 0;
      for (let dx = -1; dx <= 1 && nb < need; dx++) for (let dy = -1; dy <= 1 && nb < need; dy++) {
        for (const j of cell.get(`${cx + dx},${cy + dy}`) || []) if (j !== i && Math.hypot(samples[j].x - s.x, samples[j].y - s.y) <= R) { nb++; if (nb >= need) break; }
      }
      if (nb < need) { isolated[i] = 1; isolatedCount++; }
    });
    notes.push(need === 1
      ? { text: "{n} of {m} anomalous samples are isolated (no other anomalous sample within {r} m): drawn small.", params: { n: isolatedCount, m: anomalousCount, r: R } }
      : { text: "{n} of {m} anomalous samples are isolated (fewer than {need} anomalous neighbours within {r} m): drawn small.", params: { n: isolatedCount, m: anomalousCount, need, r: R } });
  }
  return { classOf, isolated, classes, label, notes, anomalousFrom, noDataColor: NODATA, coherence: !!c.coherence, radius: c.radius, minNeighbours: c.minNeighbours, unranked, stat, mode: c.mode, values, valueName, fieldName, textOf, custom }; // fieldName, textOf: #1822
}
function groupLabelOf(groupBy) {
  if (!groupBy || groupBy === "none") return "all samples together";
  if (groupBy === "medium") return "each sampling medium";
  if (groupBy === "medium_source") return "each sampling medium and source"; // #932
  if (groupBy.startsWith("attr:")) return `each value of ${groupBy.slice(5)}`;
  if (groupBy.startsWith("layer:")) return `each unit of the map layer (${groupBy.split(":").slice(2).join(":")})`;
  return groupBy;
}

// The legend group of an anomaly map (lib/legendGroups.js shape): the rule as its label, one swatch per class
const textAttr = (s, field) => { const v = s.attrs?.[field]; const t = v == null ? "" : String(v).trim(); return isNoValue(t) && t !== "" ? "" : t; }; // #4245: a null word is no value
export const FIELD_CLASS_MAX = 24;
// a categorical palette (colour-blind friendlier than a hash), reused across fields
export { CATEGORY_COLORS }; // TASKS.csv #4244 — the palette lives in codeColour.js, which picks a code's colour
export function anomalyLegendGroup(a) {
  if (!a) return null;
  const items = a.classes.map((c) => [c.label, c.color]);
  if (a.coherence) items.push(["small symbol: isolated anomaly", a.classes[a.classes.length - 1].color]);
  if (!a.classOf?.length || Array.from(a.classOf).some((k) => !(k >= 0))) items.push(["no value", a.noDataColor]); // TASKS.csv #4256 (4) — not when every sample has a class
  return { key: "surface_anomaly", label: a.label, items, alwaysHead: true }; // the rule is printed even when it is the only group
}

// TASKS.csv #4263 — textAttrFields / textAttrFieldGroups moved to textAttrFields.js (the 3D View's label choices read them at startup, and this file is not startup code)
export { textAttrFields, textAttrFieldGroups };
