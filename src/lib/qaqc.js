// TASKS.csv #134 — Micromine-specialist audit finding: "Beyond dataQC.js's thorough geometric QC
// (overlaps, gaps, azimuth/dip sanity), there's nothing tracking lab QC inserts — standard recovery
// vs. certified value, blank contamination, duplicate-pair precision (HARD/CRM charts). Core to
// defensible resource work and NI 43-101/JORC compliance, and a distinct concern from the geometric
// QC already built." This is that distinct concern: lab/analytical QAQC, not drillhole geometry.
//
// GeoStrix has no external CRM-certificate database (no per-standard certified value + published SD
// to compare against), so standards are tracked via a SELF-REFERENCING control chart instead — mean
// and stdev of that same standard's own repeat insertions across the project, same practical approach
// many juniors use before/without a formal certificate on file. This still catches the two things a
// control chart is actually for: a standard drifting or a single bad batch, both visible as points
// outside the 2SD/3SD band — just without an externally-certified "true" value to anchor to. Blanks
// and duplicates need no such reference at all (a blank should read near-zero regardless; a duplicate
// pair is compared to itself), so those ARE absolute, not just self-referencing.
//
// QAQC samples are identified purely by hole_id naming convention — the common lab practice of
// inserting QC samples into the sample stream under a distinguishing ID (e.g. "STD-OREAS622",
// "BLANK-07", "ER-26-01-DUP") rather than a separate "sample type" column GeoStrix doesn't have
// anywhere in its assay import schema. Patterns are deliberately simple substring matches (not a
// prescribed lab format) and exposed as an argument so a project whose lab uses different conventions
// isn't stuck with these defaults.
import { qualifierOf } from "./assayFlags.js"; // TASKS.csv #5479
import { valueIn } from "./geochem.js";
import { holeIvKey, ivKey } from "./depthKey.js"; // TASKS.csv #5745
import { lowestFlaggedLimit, highestFlaggedLimit, reportedLimit } from "./detectionLimit.js"; // TASKS.csv #4180

export const DEFAULT_QAQC_PATTERNS = {
  standard: ["std", "crm", "oreas", "standard", "gbm", "sy-", "sy_"],
  blank: ["blank", "blk"],
  duplicate: ["dup", "-d2", "fdup", "duplicate"],
};

// TASKS.csv #400 / #601 — the sample-type rules and the registered collar ids live in qaqcCore.js, which the store and the 3D view
// load at startup; the rest of this file (control charts, duplicates, exclusion) loads with the panels that use it (#1345: 18 kB).
import { sampleTypeClass, knownHoleIds, isPxrfRow, qcByNameOn, qcNameVersion } from "./qaqcCore.js";
export { setKnownHoleIds, isMarkedQcRow, sampleTypeClass, isPxrfRow, setQcByName, qcByNameOn } from "./qaqcCore.js"; // isPxrfRow: #3159; the name rule's switch: #4115

// TASKS.csv #4717 — does a CRM / control NAME say blank? 'BLK_02', 'Blank 3', 'Coarse BLK-1'; not 'Blanket'
export const namesABlank = (name) => /(^|[^a-z])blk|blank(?!et)/i.test(String(name));

// Order matters: blank and duplicate markers are checked before standard, since they're the more
// specific/unambiguous signals — a hole_id can't simultaneously BE a blank and a standard, but
// nothing stops an unlucky standard name from containing a duplicate-like substring by coincidence.
// Accepts an assay ROW (preferred: sample_type is used) or a bare hole_id string (older callers).
export function classifyQAQCRow(rowOrId, patterns = DEFAULT_QAQC_PATTERNS, knownHoles = knownHoleIds()) {
  const row = rowOrId && typeof rowOrId === "object" ? rowOrId : { hole_id: rowOrId };
  const byType = sampleTypeClass(row.sample_type);
  if (byType) return byType;
  if (!qcByNameOn()) return "regular"; // TASKS.csv #4115 — the project turned the name rule off: only a sample-type column marks QC
  return classByName(row, patterns, knownHoles);
}
// the name rule alone (TASKS.csv #4115: also what the QAQC dialog counts to say how many rows it would take for QC)
function classByName(row, patterns, knownHoles) {
  if (knownHoles && knownHoles.has(row.hole_id)) return "regular";
  const id = (row.hole_id || "").toLowerCase().replace(/blanket/g, ""); // #4717
  if (patterns.blank.some((p) => id.includes(p))) return "blank";
  if (patterns.duplicate.some((p) => id.includes(p))) return "duplicate";
  if (patterns.standard.some((p) => id.includes(p))) return "standard";
  return "regular";
}
// TASKS.csv #4115 — the rows with no sample-type mark whose NAME says QC, whether or not the rule is on: { n, ids: [{ id, rows, cls }] }.
// A hole in the collars never counts (as in classifyQAQCRow).
export function nameMatchedQc(assays, patterns = DEFAULT_QAQC_PATTERNS, knownHoles = knownHoleIds()) {
  const by = new Map();
  let n = 0;
  for (const a of assays || []) {
    if (sampleTypeClass(a.sample_type)) continue;
    const cls = classByName(a, patterns, knownHoles);
    if (cls === "regular") continue;
    n++;
    const k = a.hole_id || "(no id)", e = by.get(k) || { id: k, rows: 0, cls };
    e.rows++; by.set(k, e);
  }
  return { n, ids: [...by.values()] };
}

// Sample statistics for a standard's own repeat measurements — same n-1 convention as
// GradeStatistics.jsx's computeStats, for consistency across the app's stats displays.
export function controlLimits(values) {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, sd, ucl2: mean + 2 * sd, lcl2: mean - 2 * sd, ucl3: mean + 3 * sd, lcl3: mean - 3 * sd };
}

// TASKS.csv #219 (Micromine/mineral-exploration-specialist audit finding) — QAQC samples (standards/
// blanks/duplicates) were flowing straight into Best-Intercepts/Compositing/Grade-Statistics as if
// they were real assay results, since none of those consulted classifyQAQCRow at all — a synthetic
// standard could turn up as a "best intercept" alongside real drillhole intervals. Every report that
// shouldn't be diluted/skewed by a QC insert can call this once instead of re-deriving the same filter.
// TASKS.csv #1673 / #1674 (review #1645, Copley) — pXRF readings are not lab grades: they were averaged into Grade stats, intercepts,
// correlations and classifications beside the lab assays (Copley: Spearman Cu-Mo 0.56 lab-only, 0.38 mixed; Pearson Rb-Sr 1.00 from one
// bad reading). They are kept out of every grade tool, whatever its QC toggle says; the dialogs say how many were left out.
// TASKS.csv #3159 — isPxrfRow itself is in qaqcCore.js (the 3D view needs it at startup), re-exported above.
// TASKS.csv #1579 — the same input array gives the same output array (default patterns), so the statistics cached per assay list
// (geochem.js segmentSummary) are found again when a dialog reopens; the callers read these lists, never change them
const labCache = new WeakMap(), regularCache = new WeakMap();
export const labAssays = (assays) => {
  if (!assays) return [];
  let r = labCache.get(assays);
  if (!r) labCache.set(assays, (r = assays.filter((a) => !isPxrfRow(a))));
  return r;
};
// TASKS.csv #5109 — how many rows the plot's data source choice (lab / pXRF) leaves out. A row excluded in QAQC > Totals is not one of
// them, and surface samples have no such split.
export const sourceLeftOut = (assays, shown, plotSource, surface) =>
  surface || plotSource === "both" ? 0 : assays.filter((a) => a.excluded !== "total").length - shown.length;
// TASKS.csv #5115 — the one eligibility of a row for a grade: not a QA/QC insert, not excluded in QAQC > Totals (pXRF is a source choice, not asked here)
export const qaqcEligible = (a, patterns = DEFAULT_QAQC_PATTERNS) => a.excluded !== "total" && classifyQAQCRow(a, patterns) === "regular";
export function excludeQAQC(assays, patterns = DEFAULT_QAQC_PATTERNS) {
  const cache = patterns === DEFAULT_QAQC_PATTERNS ? regularCache : null;
  const v = qcNameVersion(); // #4115 — a list cached before the name rule was switched is not the answer now
  let hit = cache?.get(assays);
  if (!hit || hit.v !== v) { hit = { v, r: assays.filter((a) => !isPxrfRow(a) && qaqcEligible(a, patterns)) }; cache?.set(assays, hit); } // excluded: #2506 (QAQC > Totals)
  return hit.r;
}

// TASKS.csv #400 — what is being left out, and why, so an exclusion is never silent: distinct ids per class.
export function excludedQAQCIds(assays, patterns = DEFAULT_QAQC_PATTERNS) {
  const out = { standard: new Map(), blank: new Map(), duplicate: new Map(), total: new Map() }; // total: #2506 — excluded in QAQC > Totals
  assays.forEach((a) => {
    const c0 = classifyQAQCRow(a, patterns);
    const c = c0 === "regular" && a.excluded === "total" ? "total" : c0;
    if (c === "regular") return;
    const why = c === "total" ? "oxide total" : sampleTypeClass(a.sample_type) ? "sample type" : "name";
    const k = a.hole_id || "(no id)";
    const e = out[c].get(k) || { id: k, rows: 0, why };
    e.rows++; out[c].set(k, e);
  });
  return Object.fromEntries(Object.entries(out).map(([c, m]) => [c, [...m.values()]]));
}

// Groups every "standard"-classified assay row by its own exact hole_id (real labs commonly reuse
// the identical insert ID, e.g. "OREAS622", across many batches — that repetition IS the population
// a control chart is built from). A single reading is a group too (#4724): a certificate can judge it.
export function standardGroups(assays, patterns = DEFAULT_QAQC_PATTERNS) {
  const byId = new Map();
  assays.forEach((a) => {
    if (classifyQAQCRow(a, patterns) !== "standard") return;
    // TASKS.csv #400 — lab exports keep a standard under the REAL hole_id and name the CRM in its own
    // column (qc_code); grouping by hole_id there would mix different CRMs into one chart.
    const k = a.qc_code || a.hole_id;
    if (!byId.has(k)) byId.set(k, []);
    byId.get(k).push(a);
  });
  return Array.from(byId, ([id, rows]) => ({ id, rows }));
}

// One standard group's measurements for a given element, in insertion order, with control limits
// computed from that same series (self-referencing, see header comment) and each point flagged
// against the 2SD/3SD bands.
// TASKS.csv #400 — `certified` {mean, sd} (from the CRM's certificate, entered by the user) replaces the
// self-referencing limits: a standard that reads consistently 8% high is IN control against its own
// scatter but badly biased against its certified value — only the certificate shows that. The observed
// mean / SD and the bias (%) are returned either way.
// TASKS.csv #4229 (#4194 (8), Kendal review) — with its own mean and SD, one blank logged as a standard (Cu 28 ppm among results in the thousands) made the SD
// 1,361 ppm (83 for the next standard), so the 2 SD band passed everything else. A result more than STRAY_FACTOR times above or below the group's median
// is not scatter but another sample: it stays on the chart, flagged, and is left out of the mean and SD (`strays`, for the note). Needs STRAY_MIN results
// (a median of three is no reference) and a positive median; a certificate's limits are not touched.
export const STRAY_FACTOR = 5, STRAY_MIN = 5;
export function standardSeries(rows, symbol, elementUnits, certified = null) {
  const points = rows.map((r, i) => { const value = valueIn(r, symbol, elementUnits[symbol] || "ppm", elementUnits); return { i, hole_id: r.hole_id, from: r.from, to: r.to, value, ...boundOf(value, r.qualifiers?.[symbol]) }; }).filter((p) => p.value != null);
  const values = points.filter((p) => !p.q).map((p) => p.value); // a "<x" / ">x" result is not a measurement (boundOf)
  const observed = controlLimits(values);
  if (!points.length) return { points: [], limits: null };
  const cert = certified && Number.isFinite(certified.mean) && Number.isFinite(certified.sd) && certified.sd > 0 ? certified : null;
  if (!cert && values.length < 2) return { points: points.map((p) => (p.q ? { ...p, unresolved: true } : p)), limits: null, observed }; // #4724 — limits from its own scatter need two readings
  let strays = 0, ownBasis = observed;
  const sorted = [...values].sort((a, b) => a - b), med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const isStray = (v) => !cert && values.length >= STRAY_MIN && med > 0 && (v > med * STRAY_FACTOR || v < med / STRAY_FACTOR);
  if (!cert && values.some(isStray)) { strays = values.filter(isStray).length; ownBasis = controlLimits(values.filter((v) => !isStray(v))) || observed; }
  const limits = cert
    ? { n: values.length, mean: cert.mean, sd: cert.sd, ucl2: cert.mean + 2 * cert.sd, lcl2: cert.mean - 2 * cert.sd, ucl3: cert.mean + 3 * cert.sd, lcl3: cert.mean - 3 * cert.sd, certified: true }
    : { ...ownBasis, certified: false };
  const flagged = points.map((p) => {
    if (p.q) { const outside2sd = provenBeyond(p, limits.mean, limits.sd, 2), outside3sd = provenBeyond(p, limits.mean, limits.sd, 3); return { ...p, outside2sd, outside3sd, ...(outside2sd ? {} : { unresolved: true }) }; }
    return { ...p, outside2sd: p.value > limits.ucl2 || p.value < limits.lcl2, outside3sd: p.value > limits.ucl3 || p.value < limits.lcl3, ...(isStray(p.value) ? { stray: true } : {}) };
  });
  const biasPct = cert && observed && cert.mean !== 0 ? ((observed.mean - cert.mean) / cert.mean) * 100 : null;
  return { points: flagged, limits, observed, biasPct, strays };
}

// TASKS.csv #4718 — a blank's verdict. A '<' result is stored at half its limit for grade statistics, which is no evidence here: its bound (the
// reported limit) is what can be compared, and a bound above the threshold decides nothing. A ">x" result (above) fails when x is at or above the
// threshold, else it can't be judged. -> "pass" | "fail" | "unresolved" | null (no threshold)
export const blankVerdict = (value, below, limit, above = false) => (limit == null ? null : above ? (value >= limit * (1 - 1e-9) ? "fail" : "unresolved") : below ? (2 * value > limit * (1 + 1e-9) ? "unresolved" : "pass") : value > limit ? "fail" : "pass");
// A control reported as "<x" (stored at x / 2) or ">x" (stored at x) is only a bound: -> { q, bound }, or null for an exact result
export const boundOf = (value, qualifier) => (value == null ? null : qualifier === "<" ? { q: "<", bound: 2 * value } : qualifier === ">" ? { q: ">", bound: value } : null);
// whether a bound proves the result lies more than k SD from the mean (on the side it bounds)
export const provenBeyond = (p, mean, sd, k) => sd > 0 && (p.q === ">" ? p.bound >= mean + k * sd - 1e-9 * sd : p.bound <= mean - k * sd + 1e-9 * sd);

// Blank rows for a given element, flagged against `threshold` (an absolute value in the element's
// display unit — e.g. 0.05 ppm Au — since there's no universal "5x detection limit" GeoStrix can
// derive automatically without a detection-limit field in the assay schema, which it doesn't have).
// TASKS.csv #2772 — methodLimits (a Map: the method column a value came from, null = the main column -> that method's limit): each blank is
// judged against its own method's limit (and the row says which, method / limit); a method with no limit in the map uses `threshold`.
// An element joined from several method columns (#2328) was judged against one limit, so a blank from a coarser method read as contaminated.
export function blankRows(assays, symbol, elementUnits, threshold, patterns = DEFAULT_QAQC_PATTERNS, { methodLimits = null } = {}) {
  return assays.filter((a) => classifyQAQCRow(a, patterns) === "blank") // #400: the row (sample_type), not just the name
    .map((a) => {
      const r = { hole_id: a.hole_id, from: a.from, to: a.to, ...(a.sample_id != null && a.sample_id !== "" ? { sample_id: a.sample_id } : {}) /* TASKS.csv #4202 (8): the Blanks table had no way to say WHICH blank */, value: valueIn(a, symbol, elementUnits[symbol] || "ppm", elementUnits), ...(a.qualifiers?.[symbol] === "<" ? { below: true } : {}) /* #4718 */, ...(a.qualifiers?.[symbol] === ">" ? { above: true } : {}) };
      if (!methodLimits) return r;
      const method = a.valueSources?.[symbol] ?? null, own = methodLimits.get(method);
      return { ...r, method, limit: own != null ? own : threshold };
    })
    .filter((r) => r.value != null)
    .map((r) => { const lim = methodLimits ? r.limit : threshold; const v = blankVerdict(r.value, r.below, lim, r.above); return { ...r, flagged: v === "fail", ...(v === "unresolved" ? { unresolved: true } : {}) }; });
}
// TASKS.csv #2772 — methodDetectionLimits' groups as blankRows' methodLimits: each method's limit times `mult` (5 x DL by default)
export function methodBlankLimits(methodLimits, mult) {
  const m = new Map();
  for (const g of methodLimits || []) if (g.limit != null && mult > 0) m.set(g.method, Number((mult * g.limit).toPrecision(6)));
  return m;
}

// Strips a recognized duplicate marker substring out of a hole_id to recover the original sample's
// own hole_id (e.g. "ER-26-01-DUP" -> "ER-26-01"), so a duplicate row can be matched back to its
// original by hole_id + interval. Falls back to the untouched hole_id if no marker matched (caller
// then just won't find a pairing, which is the correct outcome for an unrecognized naming scheme).
function stripDuplicateMarker(hole_id, patterns) {
  const id = hole_id || "";
  for (const p of patterns.duplicate) {
    const idx = id.toLowerCase().indexOf(p);
    if (idx === -1) continue;
    return (id.slice(0, idx) + id.slice(idx + p.length)).replace(/[-_]+$/, "").replace(/^[-_]+/, "").trim();
  }
  return id;
}

// TASKS.csv #4716 — the original a duplicate's parent id names, among every row carrying that sample id: the duplicate's own hole, then its batch,
// then its interval narrow them (a sample id repeats across holes, and the last row read used to win). Still more than one, and not the same
// sample imported twice: none, rather than whichever the file listed last
function parentOf(dup, candidates) {
  let c = candidates;
  for (const key of [(a) => a.hole_id, (a) => a.certificate || a.batch, ivKey]) {
    if (c.length < 2) break;
    const want = key(dup);
    if (want == null || want === "") continue;
    const n = c.filter((a) => key(a) === want);
    if (n.length) c = n;
  }
  const same = (a) => JSON.stringify([holeIvKey(a), a.values]);
  return c.length === 1 || c.every((a) => same(a) === same(c[0])) ? c[0] : null;
}

// Matches each "duplicate"-classified row to a "regular" row sharing the same (stripped) hole_id and
// EXACT from/to — the common case for a lab (pulp/reject) duplicate re-run on the same interval. A
// field duplicate taken as a genuinely separate sample at a slightly different depth won't match this
// way; that's an accepted first-pass limitation (see TASKS.csv #134's own notes), not a silent bug —
// it simply won't appear as a pair rather than being force-matched to the wrong interval.
// TASKS.csv #400 — pairing, in order: (1) the duplicate's parent_id = an original's sample_id (acQuire / MX
// exports); (2) a regular row at the same hole_id + interval (a duplicate marked by sample_type under the
// real hole_id); (3) the old name convention (strip "DUP" from the id). #4716: a parent id that names no row is not replaced by (2) or (3)
// unless the interval's row has no sample id of its own (`how` says so); pairs.unmatched counts the duplicates left without an original.
// `minMean` drops pairs whose mean
// is below it (RPD near the detection limit is noise — typically set to ~10x the detection limit): they
// are returned with belowLimit: true so the table can show them greyed, and are left out of `summary`.
// TASKS.csv #579 — repeatedIntervals: legacy / ARIS exports (Harry among them: 159 pairs) carry a duplicate as a
// SECOND ROW for the same hole and interval under the real hole_id, with no sample-type column, so nothing marks
// it as QC. With this on, the first regular row of an interval is the original and each later one with a
// different result is its duplicate ("repeated interval", type not stated). A later row whose values are all
// identical is a double import, not a re-assay (an RPD of 0 would flatter the precision): it is skipped and
// counted in pairs.identicalRepeats.
// TASKS.csv #6020 (was #4719, #5479) — a side the lab gave as '<x' (stored at half of x) or '>x' (stored at x) is a range, not a result: '<100' (50) with 80 was an RPD of 46 %
// and failed, '>100' with 300 was left out, though no value over 100 but under ~222 agrees with it. The two ranges bound the RPD: the pair fails only when every value
// they allow is over the limit, passes only when none is, else it can't be judged. One rule for the drill and the surface duplicates.
// q1, q2: "<", ">" or null. -> { v1, v2, under1/2, over1/2, rpd (null with a range), rpdMin, rpdMax, belowLimit, floorUnsure }; belowLimit: the mean of the two stored values
// is under the floor; a '>' side may still be over it, so such a pair is not called below, and can't be judged either
export function duplicatePair(v1, q1, v2, q2, floor = 0) {
  const ends = (v, q) => (q === "<" ? [0, 2 * v] : q === ">" ? [v, Infinity] : [v, v]);
  const rpdOf = (a, b) => (a === b ? 0 : a === Infinity || b === Infinity ? 200 : a + b !== 0 ? (Math.abs(a - b) / ((a + b) / 2)) * 100 : 0);
  const [a0, a1] = ends(v1, q1), [b0, b1] = ends(v2, q2), ranged = !!(q1 || q2), low = floor > 0 && (v1 + v2) / 2 < floor, over = q1 === ">" || q2 === ">";
  return {
    v1, v2, ...(q1 === "<" ? { under1: true } : q1 === ">" ? { over1: true } : {}), ...(q2 === "<" ? { under2: true } : q2 === ">" ? { over2: true } : {}),
    rpd: ranged ? null : rpdOf(v1, v2), rpdMin: a1 < b0 ? rpdOf(a1, b0) : b1 < a0 ? rpdOf(b1, a0) : 0, rpdMax: Math.max(rpdOf(a0, b1), rpdOf(a1, b0)),
    belowLimit: low && !over, ...(low && over ? { floorUnsure: true } : {}),
  };
}
// -> "pass" | "fail" | "unresolved", or null for a pair under the floor (not counted)
export const CANT_JUDGE = "can't be judged"; // what the QA/QC files say of an unresolved result (English, as every file)
export const pairVerdict = (p, limit) => (p.belowLimit ? null : p.floorUnsure ? "unresolved" : (p.rpd ?? p.rpdMin) > limit ? "fail" : (p.rpd ?? p.rpdMax) <= limit ? "pass" : "unresolved");
// its sides as the lab wrote them, and its RPD: '≥' the least the ranges allow when that already fails, else `cant`
export const pairSide = (p, n, show = (v) => v) => (p[`over${n}`] ? `>${show(p[`v${n}`])}` : p[`under${n}`] ? `<${show(reportedLimit(p[`v${n}`], 12))}` : show(p[`v${n}`]));
export const pairRpd = (p, limit, digits, cant = "") => (p.rpd != null ? p.rpd.toFixed(digits) : pairVerdict(p, limit) === "fail" ? `≥ ${p.rpdMin.toFixed(digits)}` : p.belowLimit ? "" : cant);

export function duplicatePairs(assays, symbol, elementUnits, patterns = DEFAULT_QAQC_PATTERNS, { minMean = 0, repeatedIntervals = false } = {}) {
  const originals = new Map(), bySampleId = new Map(), repeats = [];
  let repeatedRows = 0; // TASKS.csv #3230 (#2925 (2)) — counted with the tick off too, so the tab can say how many there are to read
  assays.forEach((a) => {
    if (classifyQAQCRow(a, patterns) !== "regular") return;
    const k = holeIvKey(a);
    if (!originals.has(k)) originals.set(k, a); // the FIRST row of an interval is its original (#579)
    else { repeatedRows++; if (repeatedIntervals) repeats.push(a); }
    if (a.sample_id) { const id = String(a.sample_id); if (!bySampleId.has(id)) bySampleId.set(id, []); bySampleId.get(id).push(a); } // every row: #4716
  });
  const pairs = [];
  let identicalRepeats = 0, unmatched = 0;
  assays.forEach((a) => {
    if (classifyQAQCRow(a, patterns) !== "duplicate") return;
    let orig = null, how = "";
    const here = originals.get(holeIvKey(a));
    if (a.parent_id) {
      const named = bySampleId.get(String(a.parent_id));
      if (named) { orig = parentOf(a, named); how = "parent id"; }
      else if (here && !here.sample_id) { orig = here; how = "same interval, parent not found"; }
    } else if (here) { orig = here; how = "same interval"; }
    else { orig = originals.get(`${stripDuplicateMarker(a.hole_id, patterns)}|${ivKey(a)}`) || null; how = "name"; }
    if (!orig) { unmatched++; return; }
    // TASKS.csv #2629 — a lab repeat of one method (Au2_100) pairs with the original's result by that method (Au_100) when the row
    // kept it, else with the element's value; an original whose only result is in a method column (not joined) pairs with it too
    const m = originalMethodValue(orig, a, symbol);
    const v1 = m ? m.value : valueIn(orig, symbol, elementUnits[symbol] || "ppm", elementUnits);
    if (m) how = `${how}, ${m.header}`;
    const v2 = valueIn(a, symbol, elementUnits[symbol] || "ppm", elementUnits);
    if (v1 == null || v2 == null) return;
    pairs.push({ original_hole: orig.hole_id, duplicate_hole: a.hole_id, from: a.from, to: a.to, ...duplicatePair(v1, m ? null /* a method's result is a measured one */ : qualifierOf(orig, symbol), v2, qualifierOf(a, symbol), minMean), how, kind: duplicateKind(a), sample_id: a.sample_id ?? null });
  });
  const sid = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  repeats.forEach((a0) => { // #579
    const first = originals.get(holeIvKey(a0));
    if (JSON.stringify(first.values ?? null) === JSON.stringify(a0.values ?? null)) { identicalRepeats++; return; }
    // TASKS.csv #3230 — with sample ids on both rows, the lower id (natural order: S9 before S10) is the original, not the first row of the file
    const swap = first.sample_id != null && a0.sample_id != null && first.sample_id !== "" && a0.sample_id !== "" && sid.compare(String(a0.sample_id), String(first.sample_id)) < 0;
    const orig = swap ? a0 : first, a = swap ? first : a0;
    const v1 = valueIn(orig, symbol, elementUnits[symbol] || "ppm", elementUnits);
    const v2 = valueIn(a, symbol, elementUnits[symbol] || "ppm", elementUnits);
    if (v1 == null || v2 == null) return;
    pairs.push({ original_hole: orig.hole_id, duplicate_hole: a.hole_id, from: a.from, to: a.to, ...duplicatePair(v1, qualifierOf(orig, symbol), v2, qualifierOf(a, symbol), minMean), how: "repeated interval", kind: duplicateKind(a), sample_id: a.sample_id ?? null });
  });
  pairs.identicalRepeats = identicalRepeats;
  pairs.unmatched = unmatched; // #4716
  pairs.repeatedRows = repeatedRows; // #3230
  return pairs;
}

// TASKS.csv #2629 — the lab method of a column: its trailing _<digits> ('U_103' -> '103', 'Au2_100' -> '100'), else null
export const methodSuffix = (header) => { const m = /_(\d+)$/.exec(String(header ?? "").replace(/\(.*?\)/g, "").trim()); return m ? m[1] : null; };
// The original's result to compare a repeat with, from the method columns kept on its row (#2629): the column of the repeat's own
// method when there is one; else, when the original has no value of the element, its only kept method result. -> { header, value } | null
export function originalMethodValue(orig, rep, symbol) {
  const mv = orig?.methodValues?.[symbol];
  if (!mv) return null;
  const entries = Object.entries(mv).filter(([, v]) => Number.isFinite(v));
  if (!entries.length) return null;
  const suf = methodSuffix(rep?.repeatColumn);
  if (suf) { const hit = entries.find(([h]) => methodSuffix(h) === suf); if (hit) return { header: hit[0], value: hit[1] }; }
  if (orig.values?.[symbol] == null && entries.length === 1) return { header: entries[0][0], value: entries[0][1] };
  return null;
}

// TASKS.csv #2629 (split from #2350, review #2325 WA uranium) — two lab methods of one element on the same samples (U and U_103: 41 core
// samples; V and V_101: 36, a 1.78 ratio) were invisible once the import joined or dropped the second column. The import keeps the other
// methods' results on the row (methodValues, in the element's unit); here each method column is paired with the element's own value on
// the regular samples that carry both. Censored ('<' / '>') element values are left out. ratio = method / element.
// -> [{ header, base, n, medianRpd, medianRatio, pairs: [{ hole_id, from, to, sample_id, v1, v2, rpd }] }], most pairs first
// TASKS.csv #2687 (split from #2629) — 'Use this method instead': on every sample that carries the other method's result, that result
// becomes the element's value and the value it replaces is kept as a method value under its own column's name (valueSources, else the
// element's symbol), so the swap can be made back. A replaced value with a '<' / '>' qualifier is a limit, not a result: it is not kept
// as a method value (#2629's rule), and the swapped-in value carries no qualifier (method values are measured results).
// -> { rows, swapped }
export function swapInMethod(assays, symbol, header) {
  let swapped = 0;
  const rows = (assays || []).map((a) => {
    const mv = a?.methodValues?.[symbol];
    const v2 = mv?.[header];
    if (!Number.isFinite(v2)) return a;
    swapped++;
    const oldKey = a.valueSources?.[symbol] || symbol, old = a.values?.[symbol], oldQ = a.qualifiers?.[symbol];
    const rest = { ...mv };
    delete rest[header];
    if (Number.isFinite(old) && !oldQ && oldKey !== header) rest[oldKey] = old;
    const methodValues = { ...a.methodValues };
    if (Object.keys(rest).length) methodValues[symbol] = rest; else delete methodValues[symbol];
    const qualifiers = a.qualifiers ? { ...a.qualifiers } : undefined;
    if (qualifiers) delete qualifiers[symbol];
    return { ...a, values: { ...a.values, [symbol]: v2 }, methodValues, valueSources: { ...(a.valueSources || {}), [symbol]: header }, ...(qualifiers ? { qualifiers } : {}) };
  });
  return { rows, swapped };
}
export function methodPairs(assays, symbol, patterns = DEFAULT_QAQC_PATTERNS) {
  const by = new Map();
  for (const a of assays || []) {
    const mv = a?.methodValues?.[symbol];
    if (!mv) continue;
    const v1 = a.values?.[symbol];
    if (v1 == null || !Number.isFinite(v1) || a.qualifiers?.[symbol]) continue;
    if (classifyQAQCRow(a, patterns) !== "regular") continue;
    const base = a.valueSources?.[symbol] || "";
    for (const [header, v2] of Object.entries(mv)) {
      if (!Number.isFinite(v2)) continue;
      const k = `${header}|${base}`;
      let g = by.get(k);
      if (!g) by.set(k, (g = { header, base, pairs: [] }));
      const mean = (v1 + v2) / 2;
      g.pairs.push({ hole_id: a.hole_id, from: a.from, to: a.to, sample_id: a.sample_id ?? null, v1, v2, rpd: mean !== 0 ? (Math.abs(v1 - v2) / mean) * 100 : 0 });
    }
  }
  const med = (xs) => { const s = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  return [...by.values()].map((g) => ({ ...g, n: g.pairs.length, medianRpd: med(g.pairs.map((p) => p.rpd)), medianRatio: med(g.pairs.filter((p) => p.v1 > 0).map((p) => p.v2 / p.v1)) })).sort((x, y) => y.n - x.n);
}

// TASKS.csv #3220 (review #3195, Galore Creek) — Method pairs read two partial (soluble) copper assays as other methods of total copper: a
// 'bias' of 0.133, RPD 153 %, and 'Use Cu_AA17_pct instead' over total copper. A method column whose median ratio to the element is under
// 0.5 or over 2 is a different measurement (a partial digest, a soluble leach), not a bias: no RPD verdict and no swap. g: methodPairs' group
export const DIFFERENT_MEASUREMENT = [0.5, 2];
export const isDifferentMeasurement = (g) => g?.medianRatio != null && Number.isFinite(g.medianRatio) && (g.medianRatio < DIFFERENT_MEASUREMENT[0] || g.medianRatio > DIFFERENT_MEASUREMENT[1]);

// share of the counted pairs (not below the limit) within their RPD limit. `limits` is one number for every pair (the
// old behaviour) or a per-kind table (TASKS.csv #534: DUP_RPD_LIMITS), with a per-kind breakdown.
export function duplicateSummary(pairs, limits = 20) {
  const limitOf = (p) => (typeof limits === "number" ? limits : limits[p.kind] ?? limits.unknown ?? 20);
  const byKind = {};
  let used = 0, within = 0, below = 0, unresolved = 0; // unresolved: #6020
  pairs.forEach((p) => {
    const v = pairVerdict(p, limitOf(p));
    if (v == null) { below++; return; }
    if (v === "unresolved") { unresolved++; return; }
    const k = p.kind || "unknown", b = byKind[k] || (byKind[k] = { used: 0, within: 0, limit: limitOf(p) });
    used++; b.used++; if (v === "pass") { within++; b.within++; }
  });
  return { used, below, ...(unresolved ? { unresolved } : {}), within, pctWithin: used ? (100 * within) / used : null, byKind };
}

// ---------- TASKS.csv #534 — limits that suit the element and the duplicate type ----------
// Usual precision limits differ by how far down the preparation chain the duplicate was split: a field (core) duplicate
// carries the geological and sampling variance (~30% RPD), a coarse reject the preparation variance (~20%), a pulp only
// the analytical (~10%). The kind is read from the sample-type / QC-code text; unrecognised types keep the old 20%.
export const DUP_RPD_LIMITS = { field: 30, coarse: 20, pulp: 10, check: 20, unknown: 20 }; // check: another lab's assay of the same sample, a kind of its own
export const DUP_KIND_LABELS = { field: "field", coarse: "coarse reject", pulp: "pulp", check: "check assay", unknown: "type not stated" };
export function duplicateKind(row) {
  const t = `${row?.sample_type ?? ""} ${row?.qc_code ?? ""}`.toLowerCase();
  if (/\b(check|umpire)/.test(t)) return "check";
  if (/pulp|lab\s*(rep|dup)|\bl[\s_-]*(rep|dup)|repeat|replicate|^pd\b/.test(t)) return "pulp";
  if (/coarse|reject|crush|prep|^c(r)?d\b/.test(t)) return "coarse";
  if (/field|quarter|half|core|twin|rig|^fd\b/.test(t)) return "field";
  return "unknown";
}
// The lab's detection limit for an element, from the data: a '<x' result is stored at x/2 with qualifier '<', so the
// most common doubled value among those IS the reported limit ({ basis: "lt" }); with none, the lowest positive value
// is an upper bound on it ({ basis: "min" }). In the element's own unit. { limit: null } when nothing is assayed.
// TASKS.csv #1520 (review #1497, Lawyers) — a censoring floor: half-detection-limit values already substituted in the source file sit
// on one repeated minimum (Au 0.0005 ppm: 20 % of the soils, 17 % of the drill assays, Au-ICP21's limit 0.001 halved). When the
// smallest positive value holds at least minShare of them it is that floor: { floor, n, share, dl: 2 x floor }, else null.
// TASKS.csv #2913 (review #2876, WA iron) — not when the column also holds zeros below that minimum: then the minimum is the step the
// results are reported to (0.01 % XRF: 0, 0.01, 0.02 ...), not half a limit. zeros: results stored as 0 or flagged nd, beyond `values`.
export function censoringFloor(values, { minShare = 0.05, zeros = 0 } = {}) {
  let min = Infinity, nPos = 0, z = zeros;
  for (const v of values || []) if (typeof v === "number") { if (v > 0) { nPos++; if (v < min) min = v; } else if (v === 0) z++; }
  if (!nPos || !Number.isFinite(min)) return null;
  if (zerosBelowStep(z, nPos)) return null; // #2913
  let n = 0;
  for (const v of values) if (typeof v === "number" && Math.abs(v - min) <= min * 1e-9) n++;
  if (!(n >= 20 && n / nPos >= minShare)) return null;
  // TASKS.csv #3222 — the next distinct value above the floor (the gap tells a substituted half-limit from a lowest reported value)
  let next = Infinity;
  for (const v of values) if (typeof v === "number" && v > min * (1 + 1e-9) && v < next) next = v;
  return { floor: min, n, share: n / nPos, dl: Math.round(min * 2 * 1e9) / 1e9, next: Number.isFinite(next) ? next : null };
}
// TASKS.csv #3083 (split from #2913) — Harry's Au read 44 % <DL in Thresholds and 41 % in Grade stats. Grade stats looked for the floor
// among its resolved segments, where 12 averages of a '<' row and an overlapping result (0.00375 ppm) sat below the 231 results at
// 0.005: the lowest value no longer held 20 of them and no floor was found. The floor (and the reporting step) is a property of the
// file's results, so both tools find it there: the rows' values, those the lab flagged '<' left out, with the zeros the import flagged.
// rows: assays or surface samples; -> { floor: censoringFloor(...), step: reportedStep(...) }
export function fileCensoring(rows, symbol, unit, units) {
  const vals = [];
  for (const s of rows || []) { if (s?.bdl?.includes?.(symbol) || s?.qualifiers?.[symbol] === "<") continue; vals.push(valueIn(s, symbol, unit, units)); }
  const zeros = zeroResults(rows, symbol, { flaggedOnly: true });
  let floor = censoringFloor(vals, { zeros });
  // TASKS.csv #4180 / #4190 (Kendal: ICP results come in steps of the limit) — an element the lab FLAGGED '<' has its limit on record: measured results AT or above that limit are results
  // (Li 771 at 10 ppm beside 437 flagged '<10'), not a second floor, and the limit is not doubled. A floor stays only when it lies BELOW the lowest flagged limit (half limits typed in
  // the file: Pb 1 x 116 beside flags at 2).
  if (floor) { const lim = lowestFlaggedLimit(rows, symbol, (s) => valueIn(s, symbol, unit, units)); if (lim != null && floor.floor >= lim * (1 - 1e-9)) floor = null; }
  return { floor, step: reportedStep(vals, { zeros }) };
}
// TASKS.csv #3729 (Scottie Gold review: Fe 15 % on 164 rows, the column's commonest value; As 10,000 ppm x 33; S 10 % x 31) — the twin of the
// floor at the top: a column whose maximum is a round number held by many results reads as an upper reporting limit whose '>' was lost (the
// true grades are higher). A maximum counts when it holds at least CEILING_MIN results, more than twice the next value down, and is round (two
// significant figures at most: 15, 10, 10000, 2.5). -> { ceiling, n, next (the count on the next value down) } | null
export const CEILING_MIN = 5;
export const isRoundLimit = (v) => v > 0 && Math.abs(Number(v.toPrecision(2)) - v) <= Math.abs(v) * 1e-9;
export function censoringCeiling(values, { lowerLimit = null } = {}) { // lowerLimit (#4180): the file's own '<' limit: a maximum that IS that limit is a result at the limit, not an upper reporting limit
  let max = -Infinity;
  for (const v of values || []) if (typeof v === "number" && Number.isFinite(v) && v > max) max = v;
  if (!(max > 0) || !isRoundLimit(max)) return null;
  if (lowerLimit != null && max <= lowerLimit * (1 + 1e-9)) return null;
  let n = 0, below = -Infinity;
  for (const v of values) if (typeof v === "number") { if (Math.abs(v - max) <= max * 1e-9) n++; else if (v < max && v > below) below = v; }
  if (n < CEILING_MIN) return null;
  let next = 0;
  if (Number.isFinite(below)) for (const v of values) if (typeof v === "number" && Math.abs(v - below) <= Math.abs(below) * 1e-9) next++;
  return n > 2 * next ? { ceiling: max, n, next } : null;
}
// TASKS.csv #4915 — the one test for a result a ceiling counts and marks: a finite value, no '<' or '>', not below detection
const unflaggedValue = (s, symbol, unit, units) => {
  if (qualifierOf(s, symbol)) return null;
  const v = valueIn(s, symbol, unit, units);
  return Number.isFinite(v) ? v : null;
};
// the ceiling of the file's results for one element: the results the lab flagged '<' or '>' left out (a '>' already says it). rows: assays or
// surface samples -> censoringCeiling(...) in `unit`, or null
export function fileCeiling(rows, symbol, unit, units) {
  const vals = [];
  for (const s of rows || []) { const v = unflaggedValue(s, symbol, unit, units); if (v != null) vals.push(v); }
  return censoringCeiling(vals, { lowerLimit: highestFlaggedLimit(rows, symbol, (s) => valueIn(s, symbol, unit, units)) }); // #4180
}
// the rows a ceiling marks: an unflagged result of `symbol` equal to the ceiling (in `unit`) -> the same rows, those marked '>' (a new object
// each, the value unchanged: a '>' result is stored at its limit, #1648). only: the rows the count was taken from — `rows` also holds the
// pXRF, QC and totals-excluded ones, which stay as they are (#4915)
export function markCeiling(rows, symbol, ceiling, unit, units, only = null) {
  let n = 0;
  const counted = only && new Set(only);
  const out = (rows || []).map((s) => {
    if (counted && !counted.has(s)) return s;
    const v = unflaggedValue(s, symbol, unit, units);
    if (v == null || Math.abs(v - ceiling) > Math.abs(ceiling) * 1e-9) return s;
    n++;
    return { ...s, qualifiers: { ...(s.qualifiers || {}), [symbol]: ">" } };
  });
  return { rows: out, n };
}
// #2913 — enough zeros that the lowest positive value reads as the reporting step: at least 20, and 5 % of the results
const zerosBelowStep = (zeros, nPos) => zeros >= 20 && zeros / (zeros + nPos) >= 0.05;
// The step the results are reported to, when zeros sit below it: { step (the smallest positive value), zeros } or null
export function reportedStep(values, { zeros = 0 } = {}) {
  let min = Infinity, nPos = 0, z = zeros;
  for (const v of values || []) if (typeof v === "number") { if (v > 0) { nPos++; if (v < min) min = v; } else if (v === 0) z++; }
  return nPos && zerosBelowStep(z, nPos) ? { step: Number(min.toPrecision(6)), zeros: z } : null;
}
// The resolution of a column: the smallest gap between its distinct positive values (at least 20 of them), or null
export function reportingResolution(values) {
  const set = new Set();
  for (const v of values || []) if (typeof v === "number" && v > 0) set.add(Number(v.toPrecision(9)));
  if (set.size < 20) return null;
  const d = [...set].sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < d.length; i++) { const g = d[i] - d[i - 1]; if (g > 0 && g < gap) gap = g; }
  return Number.isFinite(gap) ? Number(gap.toPrecision(3)) : null;
}
// rows reporting `symbol` as 0: a 0 value, or the nd flag the import sets on a zero result (its value stored as null).
// flaggedOnly: the nd rows alone, for a caller whose value list already holds the 0 values
export function zeroResults(rows, symbol, { flaggedOnly = false } = {}) {
  let n = 0;
  for (const a of rows || []) if ((!flaggedOnly && a?.values?.[symbol] === 0) || (a?.values?.[symbol] == null && a?.nd?.includes?.(symbol))) n++;
  return n;
}
// TASKS.csv #2732 (split from #2354) — an element joined from several lab method columns (#2328: U from U_102, else U_100, U_101 …) has
// one detection limit per method, and one limit for all judged some samples against another method's. The samples grouped by the
// column their value came from (valueSources, kept since #542 / #2328; none = the element's main column), each with its suggested
// limit. -> [{ method (header or null), n, limit, basis }] sorted by n; empty when every value comes from one column
export function methodDetectionLimits(assays, symbol) {
  const groups = new Map();
  for (const a of assays || []) {
    if (a?.values?.[symbol] == null) continue;
    const m = a.valueSources?.[symbol] ?? null;
    let g = groups.get(m);
    if (!g) groups.set(m, (g = []));
    g.push(a);
  }
  if (groups.size < 2) return [];
  return [...groups].map(([method, rows]) => { const s = suggestDetectionLimit(rows, symbol); return { method, n: rows.length, limit: s.limit ?? null, basis: s.basis ?? null }; }).sort((a, b) => b.n - a.n);
}
export function suggestDetectionLimit(assays, symbol) {
  const counts = new Map(), plain = [];
  let minPos = Infinity;
  for (const a of assays || []) {
    const v = a?.values?.[symbol];
    if (typeof v !== "number" || !(v > 0)) continue;
    if (a.qualifiers?.[symbol] === "<") { const dl = Math.round(v * 2 * 1e9) / 1e9; counts.set(dl, (counts.get(dl) || 0) + 1); }
    else { plain.push(v); if (v < minPos) minPos = v; }
  }
  if (counts.size) { let best = null, n = -1; counts.forEach((c, x) => { if (c > n || (c === n && x < best)) { best = x; n = c; } }); return { limit: best, basis: "lt", n }; }
  // TASKS.csv #2913 — zeros below the lowest value: it is the reporting step, and the file says nothing of a limit
  const zeros = zeroResults(assays, symbol), st = reportedStep(plain, { zeros });
  if (st) return { limit: null, basis: "step", step: st.step, zeros: st.zeros };
  // #1520 — no '<' results, but a floor holding a share of the values: half the limit was substituted before import
  const fl = censoringFloor((assays || []).map((a) => a?.values?.[symbol]));
  // TASKS.csv #3222 (review #3195, Galore Creek) — Pt was given 'Use 0.002: twice the 0.001 floor' as a fact while the next value was 0.005:
  // the limit is read from the data, and when the next value is more than twice the floor the limit is read as that next value
  if (fl) return { limit: fl.next != null && fl.next > 2 * fl.floor * (1 + 1e-9) ? fl.next : fl.dl, basis: "floor", floor: fl.floor, n: fl.n, share: fl.share, next: fl.next, gap: fl.next != null && fl.next > 2 * fl.floor * (1 + 1e-9) };
  // #2913 — a lowest value many reporting steps above zero (Fe 0.97 % reported to 0.01) is a poor sample, not a limit
  const res = reportingResolution(plain);
  if (res && minPos > 20 * res) return { limit: null, basis: "low", min: Number(minPos.toPrecision(6)), step: res };
  // TASKS.csv #2354 — six significant figures: a pXRF-converted 0.016349000000000002 was offered as it was stored
  return Number.isFinite(minPos) ? { limit: Number(minPos.toPrecision(6)), basis: "min" } : { limit: null, basis: null };
}
// Control-chart order: by sample id (natural order: S9 before S10) when every insertion has one — the order the lab
// received them — otherwise the order the rows were imported in. Returns { rows, bySampleId }.
export function orderForControlChart(rows) {
  const all = (rows || []).every((r) => r.sample_id != null && r.sample_id !== "");
  if (!all || !rows.length) return { rows: rows || [], bySampleId: false };
  const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  return { rows: rows.slice().sort((a, b) => coll.compare(String(a.sample_id), String(b.sample_id))), bySampleId: true };
}

// TASKS.csv #2503 (review #2486, WA lithium) — a detection limit printed as a number a person reads: four significant figures
// (0.004645329 -> 0.004645), never the float tail of a unit conversion
export function formatLimit(x) {
  return x == null || !Number.isFinite(Number(x)) ? "" : String(Number(Number(x).toPrecision(4)));
}
// a lab prints its limits as round figures (0.01, 0.005, 2, 0.25): a '<' limit with more than two significant figures was converted
// at import (from another unit or an oxide: <0.01 % Li2O became <0.004645329 % Li) and is not the lab's own number
export function limitLooksConverted(x) {
  const v = Number(x);
  if (!(v > 0) || !Number.isFinite(v)) return false;
  return Math.abs(Number(v.toPrecision(2)) - v) > v * 1e-9;
}
