// TASKS.csv #1697 (review #1645, Copley) — custom layers (Copley's SWIR, QuickLog, Oxidation, Veins, Mineralization) were coloured only by a hash
// of their value column, an empty reading drew as its own coloured 'null' class, no other field could colour them (the white-mica
// wavelength ai_Wav_WtMica, the classic porphyry SWIR vector, could not be shown in 3D), and no legend listed them. Now the Style
// dialog's 'Colour by' picks the field (style.colourBy, default the value column): a numeric field takes a viridis ramp over its
// range, anything else its category colours; an empty reading is grey 'no value'. The overlay legend gets a group per visible layer.
import { hashColor, magColor, CATEGORICAL_SAFE_COLORS } from "./layers.js";
import { isTable, rowCount, rowAt, fieldOf as columnOf } from "./layerColumns.js"; // TASKS.csv #3140 — a log layer may be held as columns
import { rowsRefOf, layerRowCount } from "./tableFields.js"; // TASKS.csv #3140 step 2 — a layer's rows or its Table, without building the rows

import { isMineralLayer, mineralNames, notDrawn, OTHER, NO_MINERAL } from "./mineralLog/names.js"; // TASKS.csv #5775

export const NO_VALUE_COLOUR = "#b8bec7";
export const FLAG_PRESENT = "#d1495b", FLAG_ABSENT = "#dde1e6"; // TASKS.csv #4188 — a 0 / 1 column's two classes
const empty = (v) => v == null || v === "" || (typeof v === "number" && !Number.isFinite(v));
const num = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

// the fields a layer's rows carry that could colour it (not the position columns)
export function customFields(layer) {
  const keys = new Set();
  const rows = rowsRefOf(layer) || [], n = Math.min(500, rowCount(rows)); // rowsRefOf: the Table behind a view, not its rows (#3140)
  for (let i = 0; i < n; i++) for (const k of Object.keys(rowAt(rows, i) || {})) if (!["hole_id", "from", "to", "depth", "_src", "modelColor"].includes(k)) keys.add(k); // #3140: rows or a Table
  return [...keys];
}

// TASKS.csv #5778 — a sheet's legend lists the codes of the holes in its frame, but in the colours the view draws them, which come from ALL the layer's rows:
// a layer narrowed to some holes carries those as colourRows. Without them the key gave a code its neighbour's colour, and a ramp the frame's own range.
const colourSource = (layer) => layer?.colourRows || rowsRefOf(layer);

// per layer rows + field: numeric (>= 80 % of the filled values are numbers) with its range, else categorical
const cache = new WeakMap();
function scaleOf(layer, field) {
  const rows = colourSource(layer) || []; // the cache key: a Table layer's Table, else its rows array (a view, a { group } copy and the store's layer share one)
  let byField = cache.get(rows);
  if (!byField) { byField = new Map(); cache.set(rows, byField); }
  let s = byField.get(field);
  if (s) return s;
  let filled = 0;
  const vals = [];
  const get = columnOf(rows, field), N = rowCount(rows); // #3140: by index, rows or a Table (cached per rows array or Table, as before)
  for (let i = 0; i < N; i++) { const v = get(i); if (empty(v)) continue; filled++; const n = num(v); if (Number.isFinite(n)) vals.push(n); }
  vals.sort((a, b) => a - b);
  // TASKS.csv #4188 (Kendal review) — a 0 / 1 flag column (a SWIR mineral present or not) was a 0-1 ramp keyed '0.5 - 1' / '0 - 0.5': two classes, present / absent
  if (vals.length && vals.length >= 0.8 * filled && vals[0] === 0 && vals[vals.length - 1] === 1 && vals.every((v) => v === 0 || v === 1)) { s = { numeric: false, binary: true }; byField.set(field, s); return s; }
  // TASKS.csv #1539 (review #1497, Lawyers) — the ramp spans the 2nd-98th percentile, on a log scale when that spans more than a
  // decade (as the built-in numeric layers, #1699): Lawyers' vein % (median 2, p98 65, max 95) was one dark purple from min to max
  const q = (p) => vals[Math.round(p * (vals.length - 1))];
  let lo = vals.length ? q(0.02) : NaN, hi = vals.length ? q(0.98) : NaN;
  if (!(hi > lo) && vals.length) { lo = vals[0]; hi = vals[vals.length - 1]; }
  const log = lo > 0 && hi / lo > 10;
  s = filled && vals.length >= 0.8 * filled && hi > lo ? { numeric: true, min: lo, max: hi, log, clipLo: lo > vals[0], clipHi: hi < vals[vals.length - 1], dataMin: vals[0], dataMax: vals[vals.length - 1] } : { numeric: false };
  byField.set(field, s);
  return s;
}

const fieldOf = (layer, layerStyles) => layerStyles?.[`custom:${layer?.id}`]?.colourBy || "value";

// TASKS.csv #2367 (review #2325, WA uranium) — a numeric custom layer's ramp was fixed at the 2nd-98th percentile (eU3O8 11-318 ppm: everything
// from 318 to 7,464 ppm one yellow). The layer's style may now set the range (rampMin / rampMax), the scale ('linear' / 'log'; auto: log when the
// range spans more than a decade) and classes (2-12 equal steps on that scale); the default stays p2-p98. Cached per style object and rows.
const styled = new WeakMap();
// TASKS.csv #3813 (Matt's decision, 2026-11-21) — a layer evaluated from a block model ('On holes: <model>') carries the model's own scale
// (layer.defaultRampScale 'linear' / 'log'): it starts on it instead of the auto rule, which drew a linear chargeability model's values on a log
// ramp; the layer's style (Scale) still overrides it
export function customScale(layer, field, st) {
  const base = scaleOf(layer, field);
  const rs = st?.rampScale || (field === "value" ? layer?.defaultRampScale : null) || null;
  if (!base.numeric || (!rs && (!st || (!Number.isFinite(st.rampMin) && !Number.isFinite(st.rampMax) && !(st.classes >= 2))))) return base;
  const key = st || layer;
  let byRows = styled.get(key); if (!byRows) { byRows = new WeakMap(); styled.set(key, byRows); }
  const rows = colourSource(layer) || [];
  let byField = byRows.get(rows); if (!byField) { byField = new Map(); byRows.set(rows, byField); }
  let s = byField.get(field);
  if (s) return s;
  const min = Number.isFinite(st?.rampMin) ? st.rampMin : base.min, max = Number.isFinite(st?.rampMax) ? st.rampMax : base.max;
  if (!(max > min)) { byField.set(field, base); return base; }
  const log = rs === "linear" ? false : rs === "log" ? min > 0 : min > 0 && max / min > 10;
  s = { ...base, min, max, log, classes: st?.classes >= 2 ? Math.min(12, Math.round(st.classes)) : 0, clipLo: min > base.dataMin, clipHi: max < base.dataMax };
  byField.set(field, s);
  return s;
}
// the default scale of a field (the Style dialog's placeholders)
export const customScaleDefault = (layer, field) => scaleOf(layer, field);

// the colour of one row of a custom layer as its style says
const rampT0 = (s, n) => (s.log ? (Math.log10(Math.max(n, s.min)) - Math.log10(s.min)) / (Math.log10(s.max) - Math.log10(s.min)) : (n - s.min) / (s.max - s.min));
const rampT = (s, n) => { const t = Math.min(1, Math.max(0, rampT0(s, n))); return s.classes ? Math.min(s.classes - 1, Math.floor(t * s.classes)) / (s.classes - 1) : t; }; // classes: #2367
// TASKS.csv #2373 — the ramp has 256 colours (magColor's table): their strings are made once, not one per row
const RAMP_STR = new Array(256);
const rampColour = (s, n) => { const i = Math.round(rampT(s, n) * 255); return RAMP_STR[i] || (RAMP_STR[i] = magColor(i / 255, 0, 1)); };
// the value at fraction t of a scale (a class edge)
const atT = (s, t) => (s.log ? 10 ** (Math.log10(s.min) + t * (Math.log10(s.max) - Math.log10(s.min))) : s.min + t * (s.max - s.min));
// TASKS.csv #2476 (review #2325, WA uranium) — the codes of one layer by the curated colour-blind-safe palette (#249), in their sorted order
// (E1, E2, E3 ... so a stratigraphic sequence gets neighbouring colours that still differ), the hash only past the palette's 16: hashColor put
// codes one character apart one degree of hue apart (E1 / E2 / E3 at hues 260 / 261 / 262: twelve units in about five colours)
const codeColourCache = new WeakMap(); // rows array -> Map(field -> Map(code -> colour))
export function customCodeColour(layer, field, v) {
  const rows = colourSource(layer);
  if (!Array.isArray(rows) && !isTable(rows)) return hashColor(v);
  let byField = codeColourCache.get(rows);
  if (!byField) { byField = new Map(); codeColourCache.set(rows, byField); }
  let m = byField.get(field);
  if (!m) {
    // TASKS.csv #5775 — a mineral log: one colour a mineral wherever it is drawn, from all its minerals and not only those that lead a length
    const log = field === "value" && isMineralLayer({ rows });
    const get = columnOf(rows, field); // #3140: rows or a Table
    const codes = log ? mineralNames(rows) : [...new Set(Array.from({ length: rowCount(rows) }, (_, i) => get(i)).filter((x) => !empty(x)).map(String))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    m = new Map(codes.map((c, i) => [c, i < CATEGORICAL_SAFE_COLORS.length ? CATEGORICAL_SAFE_COLORS[i] : hashColor(c)]));
    if (log) m.set(OTHER, "#c4c9d1").set(NO_MINERAL, "#ffffff");
    byField.set(field, m);
  }
  return m.get(String(v)) || hashColor(v);
}
export function customColour(layer, layerStyles, row) {
  const field = fieldOf(layer, layerStyles), v = row?.[field];
  if (empty(v)) return NO_VALUE_COLOUR;
  const s = customScale(layer, field, layerStyles?.[`custom:${layer?.id}`]); // #2367
  if (s.numeric) { const n = num(v); return Number.isFinite(n) ? rampColour(s, n) : NO_VALUE_COLOUR; }
  if (s.binary) return num(v) === 1 ? FLAG_PRESENT : FLAG_ABSENT; // #4188
  return customCodeColour(layer, field, v); // #2476
}

// the overlay legend's groups for the visible custom layers (categories up to 24, or a ramp)
export function customLegendGroups(customLayers, customVisible = {}, layerStyles = {}) {
  const out = [], fmt = (v) => String(+Number(v).toPrecision(4));
  for (const L of customLayers || []) {
    if (customVisible[L.id] === false || !layerRowCount(L)) continue; // layerRowCount: no rows built (#3140)
    const st = layerStyles[`custom:${L.id}`] || {}, field = st.colourBy || "value";
    // #2367 — the unit the log import kept (ppm, cps), when the name does not already say it
    const unit = field === "value" && L.unit && !String(L.name).includes(`(${L.unit})`) ? ` (${L.unit})` : "";
    const label = field === "value" ? `${L.name}${unit}` : `${field} · ${L.name}`; // #4188 — the field first: a long layer name cut the ' · Epidote' off
    if (st.color) { out.push({ key: `custom_${L.id}`, label, items: [[label, st.color]] }); continue; }
    const s = customScale(L, field, st); // #2367
    const logLabel = s.numeric && s.log && L.defaultRampScale ? `${label} · log scale` : label; // #3813 — a layer evaluated from a model says when its ramp is log (project text: English)
    if (s.numeric && s.classes) { // #2367 — one row per class, its value range
      const items = [];
      for (let i = 0; i < s.classes; i++) {
        const lo = atT(s, i / s.classes), hi = atT(s, (i + 1) / s.classes);
        items.push([i === s.classes - 1 && s.clipHi ? `≥ ${fmt(lo)}` : i === 0 && s.clipLo ? `< ${fmt(hi)}` : `${fmt(lo)} – ${fmt(hi)}`, magColor(i / (s.classes - 1), 0, 1)]); // an end class past the data's range is open
      }
      out.push({ key: `custom_${L.id}`, label: logLabel, items: items.reverse() });
      continue;
    }
    if (s.binary) { out.push({ key: `custom_${L.id}`, label, items: [["present (1)", FLAG_PRESENT], ["absent (0)", FLAG_ABSENT]] }); continue; } // #4188
    if (s.numeric) {
      const colors = Array.from({ length: 17 }, (_, i) => magColor(i / 16, 0, 1));
      out.push({ key: `custom_${L.id}`, label /* #3813 — a ramp's legend says "· log scale" itself (ViewportFigureOverlay, Layout): only the classed legend carries it in its label */, items: [], ramp: { kind: "ramp", log: s.log, min: s.min, max: s.max, minLabel: `${s.clipLo ? "≤ " : ""}${fmt(s.min)}`, maxLabel: `${s.clipHi ? "≥ " : ""}${fmt(s.max)}`, colors, ticks: [] } }); // #1539
      continue;
    }
    const counts = new Map(), log = isMineralLayer(L); let none = 0;
    const rowsRef = rowsRefOf(L), get = columnOf(rowsRef, field), N = rowCount(rowsRef); // by index: a Table's rows are not built
    for (let i = 0; i < N; i++) { const v = get(i); if (empty(v)) { none++; continue; } const k = String(v); if (log && notDrawn(st, { value: k })) continue; /* #5775 — no such tube is drawn */ counts.set(k, (counts.get(k) || 0) + 1); }
    const items = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k]) => [k, customCodeColour(L, field, k)]); // #2476
    if (none) items.push(["no value", NO_VALUE_COLOUR]);
    if (items.length) out.push({ key: `custom_${L.id}`, label, items });
  }
  return out;
}

// TASKS.csv #2669 (handed back by side 4) — a section snapshot's legend listed Lithology and the assay classes only: a 'Strat unit' ribbon and the
// gamma ramp drawn on the section got no key. The section legend's items for the custom layers ON the section (ids): a category layer's
// classes as 'Layer: class' rows (the section legend groups them under the layer, #1128), a numeric layer as one ramp row, as the 3D legend has them.
export function sectionCustomLegendItems(customLayers, ids, layerStyles = {}) {
  const on = (customLayers || []).filter((L) => ids?.has(String(L.id)));
  return customLegendGroups(on, {}, layerStyles).flatMap((g) => (g.ramp
    ? [[g.label, null, { ramp: { colors: g.ramp.colors, min: g.ramp.min, max: g.ramp.max, minLabel: g.ramp.minLabel, maxLabel: g.ramp.maxLabel, log: !!g.ramp.log } }]]
    : g.items.filter(([, c]) => c).map(([n, c]) => [`${g.label}: ${n}`, c])));
}


// TASKS.csv #3941 — a built-in layer (Mineralization) coloured by one of its number fields (Total sulphides): the custom layers' ramp, on the
// layer's rows. -> { scale, colourOf(row) } or null when the field is not a number field of these rows
export function fieldRamp(rows, field, st = null) {
  if (!field || !rows?.length) return null;
  const s = customScale({ rows }, field, st);
  if (!s.numeric) return null;
  return { scale: s, colourOf: (row) => { const n = num(row?.[field]); return Number.isFinite(n) ? rampColour(s, n) : NO_VALUE_COLOUR; } };
}
// its legend group, as a custom layer's ramp
export function fieldRampLegend(key, label, s) {
  const fmt = (v) => String(+Number(v).toPrecision(4)), colors = Array.from({ length: 17 }, (_, i) => magColor(i / 16, 0, 1));
  return { key, label, items: [], ramp: { kind: "ramp", log: s.log, min: s.min, max: s.max, minLabel: `${s.clipLo ? "≤ " : ""}${fmt(s.min)}`, maxLabel: `${s.clipHi ? "≥ " : ""}${fmt(s.max)}`, colors, ticks: [] } };
}
