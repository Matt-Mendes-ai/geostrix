// TASKS.csv #4008 — bars along the trace (#3943) and in the section window (#4002) for numeric CUSTOM layers (a mineral database imported as one numeric layer
// per mineral, #3205 / #3307), not only the Mineralization layer and the assays. Each chosen layer is a lane with its own colour; layers whose unit matches
// share one scale (the 98th percentile of their pooled values: 4 % of pyrite is as long as 4 % of sphalerite), a layer with another unit or none has its own.
// Pure (no three.js). The choice is each custom layer's style (`bar`, set in its Style dialog and listed in the Mineralization panel's Bars chooser).
// TASKS.csv #4196 (Kendal review, #4188) — FLAG LANES: a layer's own 0 / 1 columns (SWIR white mica, chlorite, epidote present or not, logged at a depth or over
// an interval) as lanes side by side, one per FIELD: the choice is the layer's style `barFields` (['epidote', ...], saved with the project); a depth-only
// row is a short bar centred on its depth (half the gap to its neighbours, at most 2.5 m each side), a 0 draws nothing, a 1 a full bar.
import { isNumericLayer } from "./domainLayers.js";
import { rowsOf } from "./rowTable.js";
import { CATEGORICAL_SAFE_COLORS } from "./layers.js";
import { MAX_BARS, barLegendGroup } from "./traceBarsData.js";
import { customFields, customScaleDefault } from "./customColour.js";

export const customStyleKey = (id) => `custom:${id}`;
// a lane's key: the layer's own `value` keeps the layer's style key (#4008), any other field is `custom:<layer>:<field>`
export const laneKey = (id, field = "value") => (field === "value" ? customStyleKey(id) : `custom:${id}:${field}`);
const num = (v) => (v === "" || v == null ? NaN : Number(v));
const p98 = (vals) => { if (!vals.length) return NaN; vals.sort((a, b) => a - b); return vals[Math.min(vals.length - 1, Math.round(0.98 * (vals.length - 1)))]; };
const POINT_HALF_MAX = 2.5, POINT_HALF_LONE = 0.5;

// a layer's rows as { hole_id, from, to, v } for one field: its intervals and, with `points`, its depth-only rows as short intervals centred on the depth
export function fieldRows(layer, field = "value", points = false) {
  const out = [], pts = new Map();
  for (const r of rowsOf(layer?.rows) || []) {
    const v = num(r[field]);
    if (!Number.isFinite(v)) continue;
    const f = num(r.from), t = num(r.to);
    if (Number.isFinite(f) && Number.isFinite(t) && t > f) { out.push({ hole_id: r.hole_id, from: f, to: t, v }); continue; }
    const d = points ? num(r.depth) : NaN;
    if (Number.isFinite(d)) (pts.get(r.hole_id) || pts.set(r.hole_id, []).get(r.hole_id)).push({ d, v });
  }
  for (const [hole_id, list] of pts) {
    list.sort((a, b) => a.d - b.d);
    list.forEach((p, i) => { // `at`: the depth a short bar stands for (#4298)
      const before = i ? (p.d - list[i - 1].d) / 2 : null, after = i < list.length - 1 ? (list[i + 1].d - p.d) / 2 : null;
      const lo = Math.max(0.05, Math.min(POINT_HALF_MAX, before ?? after ?? POINT_HALF_LONE)), hi = Math.max(0.05, Math.min(POINT_HALF_MAX, after ?? before ?? POINT_HALF_LONE));
      out.push({ hole_id, from: p.d - lo, to: p.d + hi, v: p.v, at: p.d });
    });
  }
  return out;
}
export const intervalRows = (layer) => fieldRows(layer, "value", false);

// the custom layers a Bars chooser can list: numeric, with interval rows -> [{ id, label, unit }]
export function numericCustomChoices(customLayers) {
  const out = [];
  for (const l of customLayers || []) {
    const rows = rowsOf(l?.rows);
    if (!rows?.length || !isNumericLayer(rows) || !intervalRows(l).length) continue;
    out.push({ id: l.id, label: l.name || l.id, unit: l.unit || "" });
  }
  return out;
}

// TASKS.csv #4196 — a layer's 0 / 1 columns that sit at a depth or an interval -> [{ id, field, label, layerLabel, key }]. The layer's own `value` is named after the layer.
export function flagFields(layer) {
  const rows = rowsOf(layer?.rows);
  if (!rows?.length) return [];
  let placed = false;
  for (let i = 0; i < rows.length && i < 200 && !placed; i++) { const r = rows[i]; placed = Number.isFinite(num(r.depth)) || (Number.isFinite(num(r.from)) && num(r.to) > num(r.from)); }
  if (!placed) return [];
  return customFields(layer).filter((f) => customScaleDefault(layer, f).binary).map((field) => ({ id: layer.id, field, label: field === "value" ? layer.name || layer.id : field, layerLabel: layer.name || layer.id, key: laneKey(layer.id, field) }));
}
// the Style dialog's kind for a layer (as ViewerModule's openCustomStyle): interval when at least half its rows have a `to`, else point
export const layerKindOf = (layer) => { const rows = rowsOf(layer?.rows) || []; return rows.filter((r) => r.to != null && !isNaN(r.to)).length >= rows.length / 2 ? "interval" : "point"; };
export const flagChoices = (customLayers) => (customLayers || []).flatMap(flagFields);

// the layers drawn as bars: the chosen (style.bar), shown, in the layer list's order, at most `max`
export function barLayers(customLayers, visible, styles, max = MAX_BARS) {
  return (customLayers || []).filter((l) => styles?.[customStyleKey(l.id)]?.bar && visible?.[l.id] !== false).slice(0, max);
}

// TASKS.csv #4196 — the lanes drawn: each shown layer's value bar (style.bar) and its flag fields (style.barFields), in the layer list's order, at most `max`
// -> [{ layer, field, points }]
export function barLanes(customLayers, visible, styles, max = MAX_BARS) {
  const out = [];
  for (const l of customLayers || []) {
    const st = styles?.[customStyleKey(l.id)];
    if (!st || visible?.[l.id] === false) continue;
    if (st.bar) out.push({ layer: l, field: "value", points: false });
    for (const f of st.barFields || []) if (!(f === "value" && st.bar)) out.push({ layer: l, field: f, points: true });
  }
  return out.slice(0, max);
}

// the colour of a custom layer's bar: its style colour when it has one, else the colour-blind-safe palette by lane (a flag field always the palette: its siblings share the layer's style)
export const customBarColour = (layer, lane, styles, field = "value") => (field === "value" && styles?.[customStyleKey(layer.id)]?.color) || CATEGORICAL_SAFE_COLORS[Math.max(0, lane) % CATEGORICAL_SAFE_COLORS.length];

// TASKS.csv #4298 — the lanes' legend group as the 3D view draws it, for the Layout sheet (which has no bar mesh to report it): [] with no lane
export function customBarLegendGroups(customLayers, visible, styles, laneStart = 0, max = MAX_BARS) {
  const { scale } = customBars(barLanes(customLayers, visible, styles, Math.max(0, max - laneStart)), { laneStart });
  return scale.length ? [barLegendGroup("custom_bars", "Custom layer bars", scale, (id) => { const s = scale.find((x) => x.id === id); return customBarColour(s.layer, s.lane, styles, s.field); })] : [];
}

// layers: barLayers(...) or barLanes(...); laneStart: the lanes the minerals take first; shown(hole_id) optional
// -> { bars: [{ hole_id, from, to, lane, f, v }], scale: [{ id, label, full, unit, lane, layer, field, flag }] }  (f = value / the layer's scale, capped at 1; flag: a 0 / 1 lane, 'present')
export function customBars(layers, { laneStart = 0, shown = null } = {}) {
  const bars = [], sets = (layers || []).map((e) => {
    const { layer, field = "value", points = false } = e.layer ? e : { layer: e };
    return { l: layer, field, rows: fieldRows(layer, field, points), unit: field === "value" ? String(layer.unit || "").trim() : "" };
  });
  const pooled = new Map(); // a shared unit's values
  for (const s of sets) if (s.unit) { const k = s.unit.toLowerCase(); const a = pooled.get(k) || pooled.set(k, []).get(k); for (const r of s.rows) if (r.v > 0) a.push(r.v); }
  const fullOf = new Map([...pooled].map(([k, vals]) => [k, p98(vals)]));
  const scale = [];
  sets.forEach((s, i) => {
    const lane = laneStart + i, full = s.unit ? fullOf.get(s.unit.toLowerCase()) : p98(s.rows.filter((r) => r.v > 0).map((r) => r.v));
    if (!(full > 0)) return;
    scale.push({ id: laneKey(s.l.id, s.field), label: s.field === "value" ? s.l.name || s.l.id : s.field, full, unit: s.unit, lane, layer: s.l, field: s.field, flag: !s.unit && s.rows.every((r) => r.v === 0 || r.v === 1) });
    for (const r of s.rows) { if (!(r.v > 0) || (shown && !shown(r.hole_id))) continue; bars.push({ hole_id: r.hole_id, from: r.from, to: r.to, lane, f: Math.min(1, r.v / full), v: r.v, ...(r.at != null ? { at: r.at } : {}) }); }
  });
  return { bars, scale };
}
