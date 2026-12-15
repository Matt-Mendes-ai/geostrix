// TASKS.csv #2786 (split from #1745) — a numeric track beside each Fence diagram column: an assay element or a numeric log (gamma, RQD %,
// a numeric custom layer), drawn on the hole's own depth as bars (intervals) or a line (point readings). One scale for the whole panel,
// so a bar means the same in every hole; its top end is the 98th percentile of the shown values, so one spike does not flatten the rest.
import { LAYER_META } from "./layers.js";
import { displayUnitOf, toDisplay } from "./displayUnits.js"; // TASKS.csv #3573 — the unit the project shows an element in
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3586 — else g/t for Au / Ag / Pt / Pd stored in ppm, as in every tool
import { isNumericLayer } from "./domainLayers.js";
import { isPxrfRow } from "./qaqcCore.js"; // TASKS.csv #5045
import { qaqcEligible } from "./qaqc.js"; // TASKS.csv #5115
import { resultText } from "./detectionLimit.js";

// -> [{ key, label, kind: "assay" | "layer", symbol?, rows? }]; label(text) translates a built-in layer's label
export function numericTrackSources({ layers = {}, customLayers = [], assays = [], assayElements = [], displayUnits = null } = {}, label = (s) => s) { // displayUnits: #3573
  const out = [];
  if ((assays || []).length) {
    for (const e of assayElements || []) {
      const symbol = typeof e === "string" ? e : e?.symbol;
      if (!symbol) continue;
      // TASKS.csv #3573 / #3586 — one name for one column in every tool: the unit the project shows the element in (#3236; the values follow it), else g/t for a precious metal stored in ppm (1 ppm = 1 g/t), else the file's own
      const shown = e?.unit ? displayUnitOf({ displayUnits }, symbol, e.unit) : undefined, chosen = !!shown && shown !== e.unit;
      const src = { key: `assay:${symbol}`, label: shown ? `${symbol} (${chosen ? shown : gradeUnitLabel(symbol, e.unit)})` : symbol, kind: "assay", symbol, ...(chosen ? { unit: e.unit, shown } : {}) };
      // TASKS.csv #5045 — the laboratory's results and the pXRF readings are two tracks, the second named
      const read = (px) => assays.some((a) => isPxrfRow(a) === px && qaqcEligible(a) && Number.isFinite(num(a.values?.[symbol])));
      const lab = read(false), pxrf = read(true);
      if (lab || !pxrf) out.push(src);
      if (pxrf) out.push({ ...src, key: `${src.key}:pxrf`, label: `${src.label} pXRF`, pxrf: true });
    }
  }
  for (const [k, m] of Object.entries(LAYER_META)) {
    if (m.numeric && (m.kind === "interval" || m.kind === "point") && (layers[k] || []).length) out.push({ key: k, label: label(m.label), kind: "layer", rows: layers[k] });
  }
  for (const c of customLayers || []) if ((c.rows || []).length && isNumericLayer(c.rows)) out.push({ key: `custom:${c.id}`, label: c.name, kind: "layer", rows: c.rows });
  return out;
}

const num = (v) => (v === null || v === "" || v === undefined ? NaN : Number(v));

// The source's rows of the given holes: { byHole: { id: [{ from, to, v } | { at, v }] sorted by depth }, lo, hi, above, points, n }.
// `above` counts values past `hi`, drawn at full length.
// opts.log (#2813): a log scale from the 2nd percentile of the positive values to the highest (gamma and grades are skewed); `below` then
// counts the values at or under that start (zero, negative or below it), drawn at zero width. `positive` counts the values above 0.
export function numericTrackRows(src, holeIds, assays = [], opts = {}) {
  const want = new Set(holeIds || []);
  const byHole = {};
  const vals = [];
  let points = false;
  const add = (id, r) => { (byHole[id] = byHole[id] || []).push(r); vals.push(r.v); };
  if (src?.kind === "assay") {
    for (const a of assays || []) {
      if (!want.has(a.hole_id) || isPxrfRow(a) !== !!src.pxrf || !qaqcEligible(a)) continue; // #5115
      const v0 = num(a.values?.[src.symbol]), v = src.shown ? toDisplay(v0, src.unit, src.shown) : v0, from = num(a.from), to = num(a.to);
      if (Number.isFinite(v) && Number.isFinite(from) && to > from) add(a.hole_id, { from, to, v, ...(a.qualifiers?.[src.symbol] ? { q: a.qualifiers[src.symbol] } : {}) });
    }
  } else if (src?.rows) {
    for (const r of src.rows) {
      if (!want.has(r.hole_id)) continue;
      const v = num(r.value);
      if (!Number.isFinite(v)) continue;
      const from = num(r.from), to = num(r.to), at = num(r.depth);
      if (Number.isFinite(from) && to > from) add(r.hole_id, { from, to, v });
      else if (Number.isFinite(at)) { add(r.hole_id, { at, v }); points = true; }
    }
  }
  for (const rows of Object.values(byHole)) rows.sort((a, b) => (a.at ?? a.from) - (b.at ?? b.from));
  if (!vals.length) return { byHole, lo: 0, hi: 1, above: 0, points, n: 0, positive: 0, log: false, below: 0 };
  const sorted = Float64Array.from(vals).sort();
  let first = 0;
  while (first < sorted.length && !(sorted[first] > 0)) first++;
  const positive = sorted.length - first;
  if (opts.log && positive >= 2 && sorted[sorted.length - 1] > sorted[first]) {
    const lo = sorted[first + Math.floor(0.02 * (positive - 1))];
    let hi = sorted[sorted.length - 1];
    if (!(hi > lo)) hi = lo * 10;
    let below = 0;
    for (const v of vals) if (!(v > lo)) below++;
    return { byHole, lo, hi, above: 0, points, n: vals.length, positive, log: true, below };
  }
  const lo = Math.min(0, sorted[0]);
  let hi = sorted[Math.min(sorted.length - 1, Math.floor(0.98 * (sorted.length - 1)))];
  if (!(hi > lo)) hi = sorted[sorted.length - 1] > lo ? sorted[sorted.length - 1] : lo + 1;
  let above = 0;
  for (const v of vals) if (v > hi) above++;
  return { byHole, lo, hi, above, points, n: vals.length, positive, log: false, below: 0 };
}

// 0..1 along the track for a value (clamped); log: on log10 between lo and hi (lo > 0), zero for a value at or under lo
export const trackFraction = (v, lo, hi, log = false) => {
  if (log) return v > lo ? Math.min(1, Math.log(v / lo) / Math.log(hi / lo || 10)) : 0;
  return Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
};

// a row's value as written ('<', '>'), for the hover
export const trackValueText = (r) => resultText({ values: { v: r.v }, qualifiers: { v: r.q } }, "v");

// TASKS.csv #5044 / #5046 — what one hole's track draws, by its own rows: a bar per interval, a line through its point readings, a marker for
// a single one. at(depth) -> { x, y } on the panel (held within the hole) | null; fraction(v) 0..1 of the track's width beyond `base`.
// -> { bars: [{ row, quad: [[x, y] x4] }], line: [[x, y]], dots: [{ row, x, y }] }
export function trackMarks(rows, at, { base, width, fraction }) {
  const bars = [], line = [], read = [];
  const normal = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
  for (const r of rows || []) {
    const len = width * fraction(r.v);
    if (r.at == null) {
      const a = at(r.from), b = at(r.to);
      if (!a || !b) continue;
      const [nx, ny] = normal(a, b), off = (p, d) => [p.x + nx * d, p.y + ny * d];
      bars.push({ row: r, quad: [off(a, base), off(b, base), off(b, base + len), off(a, base + len)] });
      continue;
    }
    const p = at(r.at), up = at(r.at - 1), down = at(r.at + 1);
    if (!p || !up || !down) continue;
    const [nx, ny] = normal(up, down); // the downhole direction, at the hole's ends too
    line.push([p.x + nx * (base + len), p.y + ny * (base + len)]); read.push(r);
  }
  return { bars, line, dots: line.length === 1 ? [{ row: read[0], x: line[0][0], y: line[0][1] }] : [] };
}
