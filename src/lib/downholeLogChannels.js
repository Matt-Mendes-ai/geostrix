import { excludeQAQC } from "./qaqc.js";
// TASKS.csv #2160 (WA drillhole review #2148; Matt's decision 2026-11-09) — downhole geophysical logs: gamma (cps / API), density (g/cc),
// susceptibility (SI), caliper, conductivity / resistivity, eU3O8, at point depths and several channels per file (a LAS goes through las.js
// to the same shape). One numeric layer per channel the user ticks; readings kept raw when they fit the memory budget, above it binned
// (mean, min and max per 0.5 m or 1 m, the user's choice), the bin stated. Pure: no UI.

// a column that names a log channel; and one that is an id / depth / coordinate column (never a channel)
const CHANNEL = /gamma|\bgrs?\b|\bngam|\bcps\b|\bapi\b|densit|\bdens\b|\bsg\b|suscep|\bmsus|\bmag[\s_-]*sus|calip|\bcal\b|conduct|resist|\bres\b|ohm|eu3o8|\beu\b|\bek\b|\bth\b.*ppm|neutron|sonic|velocity|temperat|\bk[\s_-]*%|\bu[\s_-]*ppm/i;
const NOT_CHANNEL = /^(hole|holeid|hole_id|bhid|dhid|site|depth|md|dept|from|to|mfrom|mto|m_from|m_to|depth_from|depth_to|depthstep|depth_step|step|x|y|z|east|north|rl|elev|date|time|comment|remark|tool|run|probe|operator|company|project|priority)$/i; // depthstep: #2884
// TASKS.csv #2329 (review #2325, WA uranium) — "Raw_cps" failed \bcps\b: "_" is a word character. Headers are tested with _ and . as spaces.
const spaced = (h) => String(h ?? "").replace(/[_.]+/g, " ");
const isChannel = (h) => CHANNEL.test(spaced(h));
// a channel only a downhole log has (an interval table with one of these is a log at short steps, not a lithology / assay table)
const LOG_ONLY = /gamma|\bgrs?\b|\bngam|\bcps\b|\bapi\b|eu3o8|neutron|calip|conduct|resist|ohm/i;
const isLogOnly = (h) => LOG_ONLY.test(spaced(h));
const FROM_TO = /^(from|to|depth_?from|depth_?to|geolfrom|geolto|sampfrom|sampto|m_?from|m_?to)$/i;
// TASKS.csv #2884 (review #2876, WA iron) — headers are tested with spaces as "_": "Depth From" / "Depth To" (every WAMEX export) matched
// nothing, so the 121 MB density / gamma / susceptibility log was guessed as a Specific gravity interval layer of 2.48 M zero-length rows.
const under = (h) => String(h ?? "").trim().replace(/\s+/g, "_");
const isFromTo = (h) => FROM_TO.test(under(h));
// #2884 — the From and To columns of the headers, and whether From equals To on (nearly) every sampled row: point readings, whatever the
// headers say. At most 500 rows, spread through the table; null when fewer than 10 rows have both numbers.
export function zeroLengthRows(headers, rows, sample = 500) {
  const hs = (headers || []).map((h) => String(h));
  const f = hs.find((h) => isFromTo(h) && /from$/i.test(under(h))), t = hs.find((h) => isFromTo(h) && /to$/i.test(under(h)));
  if (!f || !t || !rows?.length) return null;
  const step = Math.max(1, Math.floor(rows.length / sample));
  let n = 0, same = 0;
  for (let i = 0; i < rows.length && n < sample; i += step) {
    const a = toNum(rows[i]?.[f]), b = toNum(rows[i]?.[t]);
    if (rows[i]?.[f] === "" || rows[i]?.[t] === "" || !Number.isFinite(a) || !Number.isFinite(b)) continue;
    n++; if (Math.abs(a - b) < 1e-9) same++;
  }
  return n >= 10 ? same / n >= 0.95 : null;
}
// the unit a header names: "Density_Best (g/cc)", "Gamma_cps", "Suscep_SI", "eU3O8_cased_ppm", "RES_ohmm"
const UNITS = [
  [/\bcps\b|_cps\b|counts?[\s_]*per[\s_]*sec/i, "cps"], [/\bapi\b|_api\b/i, "API"], [/g\s*\/\s*cc|g\/cm3|g\s*cm-?3|\bgcc\b|_gcc\b/i, "g/cc"],
  [/\bsi\b|_si\b|x\s*10-?3|e-?3\s*si/i, "SI"], [/ppm/i, "ppm"], [/ohm[\s.-]*m|ohmm|_ohm/i, "ohm.m"], [/ms\s*\/\s*m|mmho|_msm\b/i, "mS/m"],
  [/\bmm\b|_mm\b/i, "mm"], [/\bin\b|inch/i, "in"], [/%|pct|percent/i, "%"], [/deg\s*c|°c|_degc/i, "°C"], [/us\s*\/\s*(ft|m)/i, "µs/m"],
];
export function unitFromHeader(h) {
  const s = String(h ?? "");
  const par = /\(([^)]+)\)|\[([^\]]+)\]/.exec(s);
  if (par) { const u = (par[1] || par[2]).trim(); if (u && u.length <= 12) return u; }
  for (const [re, u] of UNITS) if (re.test(s)) return u;
  return "";
}
// TASKS.csv #2885 — a cell as a number, as Number(String(v).replace(",", ".")) gave it (blank / null -> 0) but without a new string per cell:
// a string is read with + first and the comma decimal is tried only when that fails. The WA iron log (2.58 M rows x 5 numeric cells) spent
// most of its binning here.
export function toNum(v) { // exported for logOnRead.js (#3038)
  if (typeof v === "number") return v;
  if (typeof v === "string") { const x = +v; return x === x ? x : Number(v.replace(",", ".")); }
  return Number(String(v ?? "").replace(",", "."));
}
export const isNum = (v) => v != null && (typeof v === "string" ? v.trim() !== "" : true) && Number.isFinite(toNum(v)); // #5100 — Number("  ") is 0
// TASKS.csv #3038 — a downhole log read as typed columns while the file was read (lib/logOnRead.js): { n, holes, holeIdx (Int32Array, -1 =
// no hole), depth (Float64Array, NaN = none), channels: { col: Float64Array (NaN = not a number) }, mapping }. The functions below take it
// wherever they take the rows, and give the same answers.
export const isLogTable = (src) => !!src && src.holeIdx instanceof Int32Array;
export const logReadings = (src) => (isLogTable(src) ? src.n : (src || []).length);
// the columns of a point-depth table that hold numeric readings (the hole and depth columns left out): [{ col, unit, named }] —
// named: the header names a known log channel (pre-ticked); other numeric columns are offered unticked
export function logChannelColumns(headers, rows, mapping = {}, sample = 200) {
  const skip = new Set([mapping.hole_id, mapping.depth, mapping.from, mapping.to, mapping.x, mapping.y, mapping.z].filter(Boolean));
  const out = [];
  for (const h of headers || []) {
    if (skip.has(h) || NOT_CHANNEL.test(String(h).trim().replace(/\s+/g, "_"))) continue;
    let seen = 0, nums = 0;
    for (const r of rows || []) { const v = r?.[h]; if (v == null || v === "") continue; seen++; if (isNum(v)) nums++; if (seen >= sample) break; }
    if (!seen || nums / seen < 0.8) continue;
    out.push({ col: h, unit: unitFromHeader(h), named: isChannel(h) }); // #2329 — Raw_cps
  }
  return out;
}
// a table that is a downhole log rather than an SG / lithology / mag-susc layer: point depths, and two or more channel columns, or one that
// only a log has (gamma, cps, API, eU3O8, caliper, conductivity / resistivity). #2329 — also a From / To table at short steps (the WA
// 5 cm gamma log: Hole_ID, mFrom, mTo, Raw_cps, eU3O8_cased_ppm) when a column only a log has is present: read at each interval's middle.
// rows (optional, #2884): an interval table whose From equals To on every sampled row is a log with any named channel (density alone too)
export function looksLikeLogTable(headers, rows = null) {
  const hs = (headers || []).map((h) => String(h));
  const named = hs.filter((h) => isChannel(h) && !NOT_CHANNEL.test(under(h)));
  if (!named.length) return false;
  if (hs.some((h) => /^alpha/i.test(h.trim())) && hs.some((h) => /^beta/i.test(h.trim()))) return false; // oriented core: its 'Gamma' is an angle (#604's Woodjam event log)
  if (hs.some(isFromTo)) return named.some(isLogOnly) || zeroLengthRows(hs, rows) === true; // #2329 — an interval table is a log only with a log-only channel; #2884 — or point readings
  if (!hs.some((h) => /^(depth|md|dept|depth_?m|depth_?\(m\)|depth_?metres?|depth_?ft|depth_?\(ft\)|depth_?feet|sampdepth)$/i.test(h.trim().replace(/\s+/g, "_")))) return false;
  return named.length >= 2 || named.some(isLogOnly);
}
// #2329 — a reading's depth: the depth column, else the middle of its From / To
// TASKS.csv #3038 — a blank depth is no depth: toNum reads a blank as 0, which put such a reading at 0 m and binned it there
const depthNum = (v) => (isNum(v) ? toNum(v) : NaN);
export function readingDepth(r, mapping) {
  if (mapping?.depth) return depthNum(r?.[mapping.depth]);
  if (mapping?.from && mapping?.to) { const f = depthNum(r?.[mapping.from]), t = depthNum(r?.[mapping.to]); return Number.isFinite(f) && Number.isFinite(t) ? (f + t) / 2 : NaN; }
  return NaN;
}

// TASKS.csv #2332 (review #2325, WA uranium) — no-data codes in a log channel: eU3O8 of -1 (545 rows) and -1.83E+09 (10 rows), Raw_cps of
// 10.7 million beside a maximum of 54,938, went in as readings (the layer's mean -41,600 ppm). A value is questioned when it is one of the
// usual null sentinels, negative in a unit that cannot be (ppm, cps, g/cc, %, API, ohm.m, mS/m, mm, in), or more than 1,000 times the
// channel's own 99th percentile either way (-1.83E+09 in a channel of unknown unit too). -> { n, codes: [[value, count]], values: Set } | null
const SENTINELS = new Set([-999, -999.25, -9999, -99999, -999999]);
const NON_NEGATIVE_UNITS = new Set(["ppm", "cps", "g/cc", "%", "API", "ohm.m", "mS/m", "mm", "in"]);
// TASKS.csv #2890 (review #2876, WA iron) — 'Density_Best', 'Gamma_Best' and 'Suscep_Best' name no unit, so their negatives were never
// questioned: density -1.47 g/cc stayed in. A channel whose NAME says it cannot be negative (density, natural gamma, caliper) is treated as
// such whatever the unit. Susceptibility can be slightly negative (diamagnetic rock), so it is not on this list.
const NON_NEGATIVE_NAME = /densit|\bdens\b|\bsg\b|gamma|\bgrs?\b|\bngam|calip|\bcal\b/i;
// #2890 — and a reading far below the channel's body: under the median by more than 50 interquartile ranges (and negative). The
// susceptibility log's -821,754.9 (a saturated tool, median 133) was 'not 1,000 times the 99th percentile' and stayed in. Only the low
// side: real highs far above the body are kept (the WA uranium gamma reaches 54,938 cps beside a median near 100, #2332).
const LOW_FENCE_IQR = 50, FENCE_MIN_VALUES = 20;
const REPEAT_RUN = 8; // #3042 — readings in a row with one value at an extreme (0.8 m of a 0.1 m log)
export function channelNoData(rows, col, unit = "") {
  // #3038 — on a log table, its channel's typed values; on rows, the same sequence (NaN where a row has no number), so both agree
  if (isLogTable(rows)) return rows.channels[col] ? channelNoDataSeq(rows.channels[col], col, unit) : null;
  const seq = new Float64Array((rows || []).length);
  let i = 0;
  for (const r of rows || []) { const v = r?.[col]; seq[i++] = isNum(v) ? toNum(v) : NaN; }
  return channelNoDataSeq(seq, col, unit);
}
// seq: the channel's readings in file order, NaN where a reading has no number
export function channelNoDataSeq(seq, col, unit = "") {
  const vals = [];
  for (let i = 0; i < seq.length; i++) { const v = seq[i]; if (v === v) vals.push(v); }
  if (!vals.length) return null;
  // #2890 — the quartiles of the readings that are not null sentinels, from at most 20,000 of them spread through the file
  let lowFence = -Infinity, lowTail = -Infinity, highTail = Infinity;
  {
    const body = [], stepB = Math.max(1, Math.floor(vals.length / 20000));
    for (let i = 0; i < vals.length; i += stepB) if (!SENTINELS.has(vals[i])) body.push(vals[i]);
    if (body.length >= FENCE_MIN_VALUES) {
      body.sort((a, b) => a - b);
      const q = (p) => body[Math.floor(p * (body.length - 1))], iqr = q(0.75) - q(0.25);
      if (iqr > 0) lowFence = Math.min(0, q(0.5) - LOW_FENCE_IQR * iqr);
      lowTail = q(0.001); highTail = q(0.999); // #3042
    }
  }
  // the 99th percentile of the positive readings, from at most 20,000 of them spread through the file
  const pos = vals.filter((v) => v > 0), step = Math.max(1, Math.floor(pos.length / 20000)), sample = [];
  for (let i = 0; i < pos.length; i += step) sample.push(pos[i]);
  sample.sort((a, b) => a - b);
  const p99 = sample.length ? sample[Math.min(sample.length - 1, Math.floor(0.99 * (sample.length - 1)))] : null;
  const noNeg = NON_NEGATIVE_UNITS.has(unit) || NON_NEGATIVE_NAME.test(spaced(col)), codes = new Map(); // the name: #2890
  for (const v of vals) if (SENTINELS.has(v) || (noNeg && v < 0) || v < lowFence || (p99 > 0 && Math.abs(v) > 1000 * p99)) codes.set(v, (codes.get(v) || 0) + 1); // lowFence: #2890
  // TASKS.csv #3042 (from #2890, WA iron) — a saturated tool writes one value again and again: -821,754.9 on 12 readings in a row. The same
  // value on REPEAT_RUN or more consecutive readings at the channel's own extreme (beyond its 0.1th / 99.9th percentile; 0 never) is a code
  // even inside the fences above.
  if (Number.isFinite(lowTail) || Number.isFinite(highTail)) {
    let prev = null, run = 0;
    const flush = () => { if (run >= REPEAT_RUN && prev !== 0 && (prev <= lowTail || prev >= highTail) && !codes.has(prev)) codes.set(prev, vals.filter((x) => x === prev).length); };
    for (let i = 0; i < seq.length; i++) {
      const raw = seq[i], v = raw === raw ? raw : null;
      if (v !== null && v === prev) { run++; continue; }
      flush(); prev = v; run = v === null ? 0 : 1;
    }
    flush();
  }
  if (!codes.size) return null;
  let n = 0; for (const c of codes.values()) n += c;
  return { n, codes: [...codes].sort((a, b) => b[1] - a[1]), values: new Set(codes.keys()) };
}
// "-1 × 545, -1.83E+09 × 10" (the first few)
export const noDataText = (nd, k = 4) => nd.codes.slice(0, k).map(([v, c]) => `${Math.abs(v) >= 1e6 ? v.toExponential(2).toUpperCase().replace("E+", "E+0").replace(/E\+0(\d\d)/, "E+$1") : v} × ${c}`).join(", ") + (nd.codes.length > k ? ", …" : "");

// TASKS.csv #2160 — readings kept raw while the layers stay under this many values in all; above it binning is offered (decision (2))
// TASKS.csv #2430 (review #2325, WA uranium) — was 1,000,000: two channels of a 439,780-reading log (879,560 values) stayed under it, so the
// default import kept every reading: one 3.7 s freeze and 98 -> 937 MB of heap. 200,000 values pre-selects 0.5 m bins on such a log.
export const LOG_RAW_BUDGET = 200_000;
export const needsBinning = (readings, channels) => readings * Math.max(1, channels) > LOG_RAW_BUDGET;
// #2430 — what every reading costs in memory once committed: the review measured about 420 MB of heap per 439,780-reading channel, i.e.
// close to 1 KB a value (one point row each). An estimate for the dialog's text, rounded to 10 MB; never below 10.
export const LOG_BYTES_PER_VALUE = 1000;
export const rawLogMB = (readings, channels) => Math.max(10, Math.round((readings * Math.max(1, channels) * LOG_BYTES_PER_VALUE) / 1e7) * 10);
// TASKS.csv #2885 (review #2876, WA iron) — the bins offered. 0.5 m bins cut the 2.58 M readings of a 6,292-hole log only to about 480,000
// rows a channel (seven times the budget): one 23.8 s freeze, 2.4 GB of heap, and a 29 s reopen. Coarser bins are offered, each with the
// rows it leaves, and the smallest that fits the budget is pre-selected.
export const LOG_BINS = [0.5, 1, 2, 5];
// the rows each bin leaves per channel, from one pass over the readings: per hole, the bins between its shallowest and deepest reading
// (an upper bound: a gap in the readings leaves empty bins out). -> { readings, holes, bins: [{ binM, rows }] }
// Kept per table (the rows array) and mapping, so the dialog's renders and the commit read it once.
const estCache = new WeakMap();
export function logBinEstimate(rows, mapping, bins = LOG_BINS) {
  const key = [mapping?.hole_id, mapping?.depth, mapping?.from, mapping?.to, ...bins].join("\u0001");
  const keyed = Array.isArray(rows) || isLogTable(rows), cached = keyed ? estCache.get(rows) : null; // #3038: a log table too
  if (cached?.key === key) return cached.est;
  const est = binEstimate(rows, mapping, bins);
  if (keyed) estCache.set(rows, { key, est });
  return est;
}
function binEstimate(rows, mapping, bins) {
  const span = new Map();
  let readings = 0;
  if (isLogTable(rows)) { // #3038 — the hole and depth columns as read
    for (let i = 0; i < rows.n; i++) {
      const h = rows.holeIdx[i], d = rows.depth[i];
      if (h < 0 || !(d === d)) continue;
      readings++;
      const s = span.get(h);
      if (!s) span.set(h, [d, d]); else { if (d < s[0]) s[0] = d; if (d > s[1]) s[1] = d; }
    }
  } else for (const r of rows || []) {
    const hole = r?.[mapping?.hole_id];
    if (hole == null || hole === "") continue;
    const d = readingDepth(r, mapping);
    if (!Number.isFinite(d)) continue;
    readings++;
    const s = span.get(hole);
    if (!s) span.set(hole, [d, d]); else { if (d < s[0]) s[0] = d; if (d > s[1]) s[1] = d; }
  }
  return {
    readings, holes: span.size,
    bins: bins.map((binM) => { let n = 0; for (const [a, b] of span.values()) n += Math.floor(b / binM + 1e-9) - Math.floor(a / binM + 1e-9) + 1; return { binM, rows: n }; }),
  };
}
// #2885 — the bin that fits: the smallest offered whose rows x channels stay under the budget, else the coarsest
export function fittingLogBin(est, channels) {
  const k = Math.max(1, channels), list = est?.bins || [];
  if (!list.length) return LOG_BINS[0];
  return (list.find((b) => b.rows * k <= LOG_RAW_BUDGET) || list[list.length - 1]).binM;
}

// one channel's layer rows. binM null: a row per reading { hole_id, depth, value }; binM > 0: per hole, per bin [k*binM, (k+1)*binM):
// { hole_id, from, to, value (mean), min, max, n }. Readings with no number are left out (counted in skipped).
// drop (#2332): a Set of values left out as no-data codes (counted in dropped)
// range (TASKS.csv #3041): { min, max } the user typed for the channel (either may be missing); a reading outside it is left out (counted in
// outside), for the ranges a no-data check cannot know (a density over 5 g/cc, a gamma of 80,000)
export function logRange(r) {
  const lo = r?.min === "" || r?.min == null ? NaN : Number(r.min), hi = r?.max === "" || r?.max == null ? NaN : Number(r.max);
  return Number.isFinite(lo) || Number.isFinite(hi) ? { min: Number.isFinite(lo) ? lo : -Infinity, max: Number.isFinite(hi) ? hi : Infinity } : null;
}
// TASKS.csv #3039 (from #2885) — the bin 'the assay intervals': each reading averaged over the assay sample it falls in, so a log can be set
// beside the grades sample by sample. assays: the Geochem samples { hole_id, from, to }. -> Map(hole -> { from, to } sorted typed arrays, one
// entry per interval), kept per assays array
const ivCache = new WeakMap();
export function assayIntervals(assays) {
  if (!Array.isArray(assays) || !assays.length) return null;
  const hit = ivCache.get(assays); if (hit) return hit;
  const by = new Map();
  for (const a of excludeQAQC(assays)) { // #5096 — the samples the analyses take
    const h = String(a?.hole_id ?? "").trim(), f = Number(a?.from), t = Number(a?.to);
    if (!h || !Number.isFinite(f) || !Number.isFinite(t) || !(t > f)) continue;
    (by.get(h) || by.set(h, new Map()).get(h)).set(`${f}|${t}`, [f, t]);
  }
  const out = new Map();
  for (const [h, m] of by) { const l = [...m.values()].sort((p, q) => p[0] - q[0] || p[1] - q[1]); const to = Float64Array.from(l, (x) => x[1]), maxTo = Float64Array.from(to);
    for (let i = 1; i < maxTo.length; i++) maxTo[i] = Math.max(maxTo[i - 1], to[i]); // #5099
    out.set(h, { from: Float64Array.from(l, (x) => x[0]), to, maxTo }); }
  ivCache.set(assays, out);
  return out;
}
// the interval of a depth: the last one starting at or above it that reaches it (-1: in no sample)
export function intervalOf(iv, d) {
  if (!iv) return -1;
  let lo = 0, hi = iv.from.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (iv.from[m] <= d) { k = m; lo = m + 1; } else hi = m - 1; }
  // the last sample starting at or above d; if it ends above d, an earlier one may still reach it (#5099: as far back as any does)
  for (let j = k; j >= 0 && iv.maxTo[j] >= d; j--) if (d <= iv.to[j]) return j;
  return -1;
}
// the holes of a log (rows or a log table)
export function logHoles(src, mapping) {
  if (isLogTable(src)) return new Set(src.holes);
  const s = new Set(); for (const r of src || []) { const h = String(r?.[mapping?.hole_id] ?? "").trim(); if (h) s.add(h); } return s;
}
// how many assay intervals the log's holes have (the rows a channel can have at most with that bin)
export function assayBinRows(intervals, holes) { let n = 0; if (intervals) for (const h of holes || []) n += intervals.get(h)?.from.length || 0; return n; }
// the readings a range leaves out, in words (project text, English): 'outside 1 to 5', 'over 5', 'under 1'
export const rangeText = (rg) => (rg ? (rg.min > -Infinity && rg.max < Infinity ? `outside ${rg.min} to ${rg.max}` : rg.min > -Infinity ? `under ${rg.min}` : `over ${rg.max}`) : "");
// binM "assay" (#3039): binned on `intervals` (assayIntervals); a reading in no sample interval is left out (counted in unsampled)
export function logChannelRows(rows, mapping, col, binM = null, drop = null, range = null, intervals = null) {
  const byAssay = binM === "assay" && !!intervals;
  const pts = [], binned = binM > 0 || byAssay;
  let unsampled = 0;
  // TASKS.csv #2885 — binned, the readings go straight into their bins (per hole, by bin number): no object per reading and no string key
  // per reading, which made most of the 23.8 s freeze on the 2.58 M-reading WA iron log
  const byHole = binned ? new Map() : null;
  let skipped = 0, dropped = 0, readings = 0, outside = 0;
  const table = isLogTable(rows) ? rows : null, ch = table ? table.channels[col] : null; // #3038 — a log table: its typed columns
  const n = table ? table.n : (rows || []).length;
  for (let i = 0; i < n; i++) {
    let hole, d, x;
    if (table) { const hi = table.holeIdx[i]; hole = hi >= 0 ? table.holes[hi] : ""; d = table.depth[i]; x = ch ? ch[i] : NaN; if (!hole || !Number.isFinite(d) || !(x === x)) { skipped++; continue; } }
    else { const r = rows[i]; hole = String(r?.[mapping.hole_id] ?? "").trim(); d = readingDepth(r, mapping); const v = r?.[col]; if (!hole || !Number.isFinite(d) || !isNum(v)) { skipped++; continue; } x = toNum(v); } // #2329 — or the From / To middle
    if (drop && drop.has(x)) { dropped++; continue; } // #2332
    if (range && (x < range.min || x > range.max)) { outside++; continue; } // #3041
    if (!binned) { pts.push({ hole_id: hole, depth: d, value: x }); continue; }
    const k = byAssay ? intervalOf(intervals.get(hole), d) : Math.floor(d / binM + 1e-9);
    if (k < 0) { unsampled++; continue; } // #3039 — in no assay sample
    readings++;
    let hm = byHole.get(hole);
    if (!hm) byHole.set(hole, (hm = new Map()));
    let b = hm.get(k);
    if (!b) hm.set(k, (b = { sum: 0, n: 0, min: Infinity, max: -Infinity }));
    b.sum += x; b.n++; if (x < b.min) b.min = x; if (x > b.max) b.max = x;
  }
  if (!binned) return { rows: pts, skipped, dropped, outside, binned: false };
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const out = [];
  for (const hole of [...byHole.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const hm = byHole.get(hole);
    const iv = byAssay ? intervals.get(hole) : null;
    for (const k of [...hm.keys()].sort((a, b) => a - b)) { const b = hm.get(k); out.push({ hole_id: hole, from: iv ? iv.from[k] : r4(k * binM), to: iv ? iv.to[k] : r4((k + 1) * binM), value: b.sum / b.n, min: b.min, max: b.max, n: b.n }); }
  }
  return { rows: out, skipped, dropped, outside, binned: true, readings, ...(byAssay ? { unsampled } : {}) };
}
// the channels ticked when the dialog opens: the columns named as log channels (null: none named, the one-layer path as before)
export function defaultLogChannels(channels) {
  const named = (channels || []).filter((c) => c.named).map((c) => c.col);
  return named.length ? named : null;
}
// the bin offered by default: none (raw) when the readings fit; else 0.5 m, or with est (#2885, logBinEstimate) the smallest bin that fits
export const defaultLogBin = (readings, channels, est = null) => (needsBinning(readings, channels) ? (est ? fittingLogBin(est, channels) : 0.5) : null);
// TASKS.csv #2333 (review #2325, WA uranium) — the bin is the user's only once they pick it in the bin menu; until then it follows the ticked
// channels. The box wrote the then-current default (every reading) on the first tick, so ticking a 2nd and 3rd channel on a 439,225-reading
// log left 'Every reading (no bins)' selected under a note saying the readings would be averaged, and the import would have kept 1.3 M.
export const effectiveLogBin = (modal, readings, channels, est = null) => (modal.logBinM !== undefined ? modal.logBinM : defaultLogBin(readings, channels, est)); // est: #2885
// the modal after a change in the box: the ticked channels, and the patch (a bin only when the patch carries one)
export const logBoxPatch = (modal, ticked, patch) => ({ ...modal, logChannels: ticked, ...patch });
// the channels an import will make layers of: the user's choice, else the named ones; null when this is not a point-depth custom layer
// (the dialog, its required-field check and the commit all ask this one function)
export function logChannelsFor(target, headers, rows, mapping, chosen) {
  if (target !== "custom") return null;
  const point = mapping?.depth && !mapping?.from, interval = !mapping?.depth && mapping?.from && mapping?.to; // interval: #2329 — read at the middles
  if (!point && !(interval && looksLikeLogTable(headers, rows))) return null; // rows: #2884
  const list = chosen ?? defaultLogChannels(logChannelColumns(headers, rows, mapping));
  return list?.length ? list : null;
}
