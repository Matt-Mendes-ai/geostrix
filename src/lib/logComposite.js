// TASKS.csv #2968 (review #2876, WA iron) — "Composite to the assay intervals": a log already in the project (a built-in Mag. susc. / SG, or a
// log imported on 0.5 m bins) averaged over each assay sample of its hole, after its valid range and despike (#2953 / #3116), and written as a
// numeric layer that Estimation, Grade shell, Geochem X-Y and Statistics read like any other (numericSources). The import's own 'the assay
// intervals' bin (#3039) does the same at import, on the raw readings only.
// Each reading goes to every sample it shares some length with (#5094; pXRF, excluded totals and QC inserts left out, as the log-vs-assay pairing does); a sample's
// value is the mean of its readings weighted by their length inside it, with their min, max and count. A sample whose readings cover less than `minCover` of
// its length is left out (counted in `thin`): one 0.5 m bin is not a 2 m sample's density. Loaded on use (the pane's button).
import { holeIvKey } from "./depthKey.js"; // TASKS.csv #5745
import { intervalSpans, logSamples } from "./downholeLogs.js";

// data: sourceAssays(choice, ...) -> { assays: [{ hole_id, from, to, values: { [symbol]: v } }], symbol }; assays: the project's samples.
// -> { rows: [{ hole_id, from, to, value, min, max, n }] sorted by hole and depth, samples, readings, thin, unsampled }
export function compositeLogToAssays(data, assays, { minCover = 0.5 } = {}) {
  const rows = data?.assays || [], symbol = data?.symbol;
  const spansOf = intervalSpans(logSamples(assays), (s) => Number.isFinite(s.from) && Number.isFinite(s.to)); // #5096
  const by = new Map(), found = []; // "hole|from|to" -> { a, sv, sw, spans, n, min, max }
  let unsampled = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], v = r.values?.[symbol];
    if (!Number.isFinite(v)) continue;
    const len = r.to > r.from ? r.to - r.from : 0;
    spansOf(r.hole_id, len ? r.from : (r.from + r.to) / 2, len ? r.to : NaN, found); // #5094
    if (!found.length) { unsampled++; continue; }
    let taken = null;
    for (let j = 0; j < found.length; j += 2) {
      const s = found[j], id = holeIvKey(s), w = len ? found[j + 1] : 1;
      if ((taken ||= new Set()).has(id)) continue; // one sample per interval
      taken.add(id);
      let e = by.get(id);
      if (!e) by.set(id, (e = { a: s, sv: 0, sw: 0, spans: [], of: [], n: 0, min: v, max: v }));
      e.sv += v * w; e.sw += w; e.spans.push([r.from, r.from + len]); e.of.push(i); e.n++; if (v < e.min) e.min = v; if (v > e.max) e.max = v;
    }
  }
  const out = [];
  let thin = 0;
  const kept = new Set(); // #5101 — the readings in the samples that made it, one that straddles two counted once
  for (const e of by.values()) {
    const a = e.a, from = Number(a.from), to = Number(a.to), L = to - from;
    if (L > 0 && covered(e.spans, from, to) / L < minCover - 1e-9) { thin++; continue; }
    out.push({ hole_id: String(a.hole_id), from, to, value: e.sv / e.sw, min: e.min, max: e.max, n: e.n });
    for (const i of e.of) kept.add(i);
  }
  out.sort((p, q) => (p.hole_id < q.hole_id ? -1 : p.hole_id > q.hole_id ? 1 : p.from - q.from || p.to - q.to));
  return { rows: out, samples: out.length, readings: kept.size, thin, unsampled };
}

// TASKS.csv #5093 — the length of [from, to] the spans cover, what two of them share counted once
function covered(spans, from, to) {
  let sum = 0, end = from;
  for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) {
    const lo = Math.max(a, end), hi = Math.min(b, to);
    if (hi > lo) { sum += hi - lo; end = hi; }
  }
  return sum;
}

// the new layer's name: '<log> on assay intervals', made unique against the project's custom layers (project data: English)
export function compositeLayerName(symbol, customLayers = []) {
  const base = `${symbol} on assay intervals`;
  const taken = new Set((customLayers || []).map((c) => c.name));
  if (!taken.has(base)) return base;
  for (let k = 2; ; k++) if (!taken.has(`${base} (${k})`)) return `${base} (${k})`;
}

// the layer's notes: what it is and what was left out (project data: English, as the import's #3039 note)
export function compositeNotes(label, res, { minCover = 0.5, despikeM = 0, outOfRange = 0 } = {}) {
  return [
    `Composited from ${label} to the assay sample intervals: the length-weighted mean of the readings in each sample (fields min, max, n), ${res.readings} reading(s) into ${res.samples} sample(s).`,
    res.thin ? `${res.thin} sample(s) with readings over less than ${Math.round(minCover * 100)} % of their length were left out.` : "",
    res.unsampled ? `${res.unsampled} reading(s) in no sample were left out.` : "",
    outOfRange ? `${outOfRange} reading(s) outside the log's valid range were left out first.` : "",
    despikeM > 0 ? `The readings were despiked first (a ${despikeM} m moving median).` : "",
  ].filter(Boolean).join(" ");
}
