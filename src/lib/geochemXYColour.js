// TASKS.csv #3585 (left over from #3577) — the X-Y scatter coloured by a FIELD of the Y layer (the density method, the low-recovery flag, a hole type, a year):
// each sample takes the value of that field at its own interval (the row of the same hole that covers the sample's mid-depth, as the Y value itself is read),
// and a value gets a colour. Only a field with few distinct values is offered (a category, not a measurement); the colours are the categorical palette. Pure.
import { fieldNames, fieldOf, rowCount } from "./layerColumns.js";
import { rowsRefOf } from "./tableFields.js";
import { FIELD_PALETTE } from "./fieldColours.js"; // TASKS.csv #3691 — the same colours as the 3D view's colour-by-field
import { POINT_SUPPORT_M, medianPointSpacing } from "./numericSources.js"; // TASKS.csv #4170 — a point log is read here with the support its value is

export const FIELD_MAX_VALUES = 12;
const SKIP = new Set(["hole_id", "from", "to", "depth", "value", "n", "x", "y", "z", "id"]);

const rowsOfChoice = (choice, ctx) => (choice?.layerKey ? ctx?.layers?.[choice.layerKey] : rowsRefOf((ctx?.customLayers || []).find((c) => c.id === choice?.layerId))) || [];
const text = (v) => (v == null || v === "" ? null : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));

// the fields of the choice's layer worth colouring by: 2 to FIELD_MAX_VALUES distinct values -> [{ field, values: [{ value, n }] }] (most rows first)
export function colourFields(choice, ctx) {
  const rows = rowsOfChoice(choice, ctx), N = rowCount(rows), out = [];
  if (!N) return out;
  for (const f of fieldNames(rows)) {
    if (SKIP.has(f) || f === choice?.field || f.startsWith("_") || /^coverage_/.test(f)) continue;
    const at = fieldOf(rows, f), counts = new Map();
    let tooMany = false;
    for (let i = 0; i < N && !tooMany; i++) { const t = text(at(i)); if (t == null) continue; counts.set(t, (counts.get(t) || 0) + 1); if (counts.size > FIELD_MAX_VALUES) tooMany = true; }
    if (tooMany || counts.size < 2) continue;
    out.push({ field: f, values: [...counts].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value, undefined, { numeric: true })) });
  }
  return out;
}

// TASKS.csv #4170 — a log of readings at a depth (the SWIR mineral flags) has no interval: the Y value of a sample is the readings whose support (numericSources
// POINT_SUPPORT_M, less when the readings are closer) overlaps the sample, so the colour is the field of the reading nearest the sample's middle among those. It was matched
// only when a reading's depth was EXACTLY the sample's middle (24 of 281 samples coloured; the others grey although their Y value came from a reading).
// -> { at(sample) -> the field's value at the sample's interval | null, values: [value ...], colourOf(sample) -> hex, colours: Map value -> hex }
export function fieldColouring(choice, field, ctx, { none = "#b8bec7" } = {}) {
  const rows = rowsOfChoice(choice, ctx), N = rowCount(rows);
  const cf = colourFields(choice, ctx).find((x) => x.field === field);
  if (!N || !cf) return null;
  const gH = fieldOf(rows, "hole_id"), gF = fieldOf(rows, "from"), gT = fieldOf(rows, "to"), gD = fieldOf(rows, "depth"), gV = fieldOf(rows, field);
  const byHole = new Map(), pointsByHole = new Map(), spacingRows = [];
  for (let i = 0; i < N; i++) {
    const hole = gH(i); if (hole == null) continue;
    const from = Number(gF(i)), to = Number(gT(i)), v = text(gV(i));
    if (!(Number.isFinite(from) && Number.isFinite(to) && to > from)) { // no interval: a reading at a depth (its `depth`, or from = to), as numericSources.sourceAssays reads it
      const d = Number.isFinite(from) && from === to ? from : Number(gD(i)); if (!Number.isFinite(d)) continue;
      spacingRows.push({ hole_id: hole, depth: d }); // every reading counts for the spacing, as the value's own reading does, whether or not this field is filled
      if (v != null) (pointsByHole.get(hole) || pointsByHole.set(hole, []).get(hole)).push({ d, v });
      continue;
    }
    if (v == null) continue;
    (byHole.get(hole) || byHole.set(hole, []).get(hole)).push({ from, to, v });
  }
  for (const list of byHole.values()) list.sort((a, b) => a.from - b.from);
  for (const list of pointsByHole.values()) list.sort((a, b) => a.d - b.d);
  let support = POINT_SUPPORT_M;
  if (spacingRows.length) { const sp = medianPointSpacing(spacingRows); if (Number.isFinite(sp) && sp < support) support = Math.max(0.1, sp); } // the same rule as sourceAssays
  const at = (s) => {
    const list = byHole.get(s?.hole_id), pts = pointsByHole.get(s?.hole_id), from = Number(s?.from), to = Number(s?.to);
    if ((!list && !pts) || !Number.isFinite(from)) return null;
    const end = Number.isFinite(to) && to > from ? to : from, mid = (from + end) / 2;
    if (list) {
      let lo = 0, hi = list.length - 1, k = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].from <= mid) { k = m; lo = m + 1; } else hi = m - 1; }
      for (let i = k; i >= 0 && i >= k - 3; i--) if (list[i].from <= mid && mid <= list[i].to) return list[i].v;
    }
    if (!pts) return null;
    // the reading nearest the middle, if its support reaches the sample (the window is symmetric about the middle, so the nearest is in it whenever any reading is)
    let lo = 0, hi = pts.length; // first reading deeper than mid
    while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].d <= mid) lo = m + 1; else hi = m; }
    const a = lo > 0 ? pts[lo - 1] : null, b = lo < pts.length ? pts[lo] : null;
    const best = a && b ? (mid - a.d <= b.d - mid ? a : b) : a || b;
    return best && best.d >= from - support / 2 && best.d <= end + support / 2 ? best.v : null;
  };
  const colours = new Map(cf.values.map((x, i) => [x.value, FIELD_PALETTE[i % FIELD_PALETTE.length]]));
  return { field, values: cf.values.map((x) => x.value), counts: cf.values, colours, at, colourOf: (s) => colours.get(at(s)) || none };
}

// a per-axis scale switch: "auto" (the fitted rule), "log" or "linear" -> the choice xyDiagram's fit honours
export const AXIS_SCALES = ["auto", "log", "linear"];
