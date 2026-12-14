// TASKS.csv #2912 (review #2876, WA bedded iron) — Grade stats had nothing a bulk commodity is read by: the share of the samples and the
// metres above a cut-off, their mean grade and the mean of the penalty elements (SiO2, Al2O3, P for iron ore) over the same core.
// Pure functions, no deposit assumed: the cut-offs are the user's, or the data's own median / Q3 / P90 until they type some.

// The length-weighted mean of another element over each main segment: by hole, the overlap of every `other` segment with it.
// mainSegs, otherSegs: [{ hole_id, from, to, value }] (geochem.js resolvedSegments). Returns a Float64Array (NaN: nothing overlaps); its
// .covered holds the metres of each main segment the other element covers, which is what that mean is weighed by (TASKS.csv #4916)
export function overlapMeans(mainSegs, otherSegs) {
  const out = new Float64Array(mainSegs.length).fill(NaN);
  const covered = (out.covered = new Float64Array(mainSegs.length));
  const byHole = new Map();
  for (const s of otherSegs || []) {
    if (!(s.to > s.from) || !Number.isFinite(s.value)) continue;
    let a = byHole.get(s.hole_id);
    if (!a) byHole.set(s.hole_id, (a = []));
    a.push(s);
  }
  for (const a of byHole.values()) a.sort((p, q) => p.from - q.from);
  // main segments by hole, in depth order, so one forward pointer per hole walks the other element's list
  const order = new Map();
  mainSegs.forEach((s, i) => { let a = order.get(s.hole_id); if (!a) order.set(s.hole_id, (a = [])); a.push(i); });
  for (const [hole, idx] of order) {
    const other = byHole.get(hole);
    if (!other) continue;
    idx.sort((i, j) => mainSegs[i].from - mainSegs[j].from);
    let start = 0;
    for (const i of idx) {
      const m = mainSegs[i];
      while (start < other.length && other[start].to <= m.from) start++;
      let len = 0, sum = 0;
      for (let k = start; k < other.length && other[k].from < m.to; k++) {
        const o = other[k], ov = Math.min(o.to, m.to) - Math.max(o.from, m.from);
        if (ov > 0) { len += ov; sum += ov * o.value; }
      }
      if (len > 0) { out[i] = sum / len; covered[i] = len; }
    }
  }
  return out;
}

// One row per cut-off (ascending): n and share of the samples at or above it, their metres (null without lengths), the mean grade
// (length-weighted when `weighted`), and the mean of each `also` element over those samples (null where none has a value). Weighted, an
// `also` array from overlapMeans weighs each sample by the metres it covers, given as alsoLength (null for a plain array).
// values, lengths: arrays of the same length; also: { symbol: array of numbers or NaN, aligned with values }.
export function aboveCutoffRows(values, lengths, cutoffs, { weighted = false, also = {} } = {}) {
  const n = values.length;
  const syms = Object.keys(also);
  let totalLen = 0, totalMetal = 0;
  if (lengths) for (let i = 0; i < n; i++) totalLen += lengths[i] > 0 ? lengths[i] : 0;
  // TASKS.csv #3746 — the share of the metal (grade × weight, as the cap lines count it) at or above each cut-off: 38 samples at 10 g/t or more held 50.4 % of a nuggety gold column
  for (let i = 0; i < n; i++) { const L = lengths && lengths[i] > 0 ? lengths[i] : 0, w = weighted ? L : 1; if (values[i] > 0 && w > 0) totalMetal += values[i] * w; }
  return [...new Set((cutoffs || []).filter((c) => Number.isFinite(c)))].sort((a, b) => a - b).map((cut) => {
    let k = 0, len = 0, wsum = 0, vsum = 0, metal = 0;
    const as = syms.map((s) => ({ w: 0, s: 0, m: 0, cov: also[s].covered }));
    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (!(v >= cut)) continue;
      const L = lengths && lengths[i] > 0 ? lengths[i] : 0;
      const w = weighted ? L : 1;
      k++; len += L; wsum += w; vsum += w * v; if (v > 0 && w > 0) metal += v * w;
      for (let j = 0; j < syms.length; j++) {
        const x = also[syms[j]][i];
        if (!Number.isFinite(x)) continue;
        const a = as[j], aw = weighted && a.cov ? a.cov[i] : w; // #4916
        a.w += aw; a.s += aw * x; if (a.cov) a.m += a.cov[i];
      }
    }
    return {
      cutoff: cut, n: k, pctN: n ? (100 * k) / n : 0,
      length: lengths ? len : null, pctLength: lengths && totalLen > 0 ? (100 * len) / totalLen : null,
      mean: wsum > 0 ? vsum / wsum : null,
      pctMetal: totalMetal > 0 ? (100 * metal) / totalMetal : null,
      also: Object.fromEntries(syms.map((s, j) => [s, as[j].w > 0 ? as[j].s / as[j].w : null])),
      alsoLength: Object.fromEntries(syms.map((s, j) => [s, as[j].cov ? as[j].m : null])),
    };
  });
}

// "50, 55; 60" -> [50, 55, 60]; anything that is not a number is dropped
// TASKS.csv #4186 — a comma is also the decimal mark of a pt / es / fr keyboard ('0,5' was two cut-offs, 0 and 5). The list is separated by ';', by spaces and by a comma
// followed by a space ('320, 480, 680', the box's own placeholder); a token that is two numbers with ONE comma between digits is a decimal ('0,5', '500,5'); a token with two
// or more commas ('320,480,680') is a list; a token that mixes the marks ('1.234,5', '1,234.5') is not guessed at: it is returned in `rejected`, for the box to say so.
// -> { values: [number], rejected: [text] }
export function readCutoffs(text) {
  const values = [], rejected = [];
  const plain = (t) => /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t);
  for (const raw of String(text || "").split(/[\s;]+/)) {
    const t = raw.replace(/^,+|,+$/g, "");
    if (t === "") continue;
    if (!t.includes(",")) { if (plain(t)) values.push(Number(t)); else rejected.push(t); continue; }
    const parts = t.split(",");
    if (parts.length === 2 && /^[+-]?\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) { values.push(Number(`${parts[0]}.${parts[1]}`)); continue; } // a decimal comma
    if (parts.length > 2 && parts.every(plain)) { for (const p of parts) values.push(Number(p)); continue; } // '320,480,680': a list typed without spaces
    rejected.push(t);
  }
  return { values: values.filter((v) => Number.isFinite(v)), rejected };
}
export const parseCutoffs = (text) => readCutoffs(text).values;

// The data's own median, Q3 and P90, to two significant figures, when no cut-off is typed (never a number that reads as a deposit's)
export function defaultCutoffs({ median, q3, p90 } = {}) {
  return [...new Set([median, q3, p90].filter((v) => Number.isFinite(v) && v > 0).map((v) => +v.toPrecision(2)))].sort((a, b) => a - b);
}

// TASKS.csv #4928 — a number for a CSV cell: four decimals, except where that would lose a value under 1 (0.00001 % was written 0.0000);
// those keep six significant figures
export function csvNumber(v, d = 4) {
  if (v == null || !Number.isFinite(v)) return "";
  const s = v.toFixed(d);
  return Math.abs(v) >= 1 || v === 0 || Number(s) === v ? s : String(+v.toPrecision(6));
}

// TASKS.csv #3069 — the Grade stats CSV: the per-domain rows (objects, gradeStatsRows), then a blank line and the Above cut-off table
// (all domains together) as a second section with its own header. rows: aboveCutoffRows output; unit / alsoUnits: the stored units.
// Without cut-off rows the per-domain rows are returned unchanged (one plain table, as before).
export function gradeStatsCsvRows(domainRows, cutRows, { unit, alsoUnits = {}, lengths = false, weighted = false } = {}) {
  if (!cutRows?.length) return domainRows;
  const u = (x) => String(x || "ppm").replace(/[^\w]+/g, "_");
  const fields = [];
  for (const r of domainRows) for (const k of Object.keys(r)) if (!fields.includes(k)) fields.push(k);
  const syms = Object.keys(cutRows[0].also || {});
  const covers = (s) => lengths && cutRows[0].alsoLength?.[s] != null; // #4916 — the metres each second element was assayed over
  return [
    fields, ...domainRows.map((r) => fields.map((k) => r[k] ?? "")),
    [],
    ["Above cut-off (all domains together)"],
    [`cutoff_${u(unit)}`, "n", "pct_samples", ...(lengths ? ["metres", "pct_metres"] : []), `mean_${u(unit)}`, "pct_metal", ...syms.flatMap((s) => [`mean_${s}_${u(alsoUnits[s])}`, ...(covers(s) ? [`metres_${s}`] : [])]), "basis"],
    ...cutRows.map((r) => [r.cutoff, r.n, csvNumber(r.pctN, 2), ...(lengths ? [csvNumber(r.length, 2), csvNumber(r.pctLength, 2)] : []), csvNumber(r.mean), csvNumber(r.pctMetal, 2), ...syms.flatMap((s) => [csvNumber(r.also[s]), ...(covers(s) ? [csvNumber(r.alsoLength[s], 2)] : [])]), weighted ? "length-weighted (assay interval length)" : "unweighted arithmetic"]),
  ];
}
