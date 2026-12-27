// TASKS.csv #4210 (Kendal review) — the only alteration data of a project can be a point log: SWIR minerals as 0 / 1 flags (or numbers) at one depth per
// sample, imported as a custom layer. The Alteration halo read interval logs only, and its pane opened on an empty 'Choose a code…' with no word why.
// A point log's numeric field is now a halo source: a reading at or above a value is altered (1), below it unaltered (0), a blank is unknown.
import { numericLayerFields, numericCell } from "./evidenceSources.js";
import { median as medianOf, pushAll } from "./arrayStats.js"; // #1114 — the one median; pushAll: #5888

const pointRow = (r) => r && Number.isFinite(Number(r.depth)) && r.depth !== "" && r.depth != null && !(Number(r.to) > Number(r.from));

// the custom layers that are point logs with a numeric field (at least 3 readings) -> [{ id, name, fields }]
export function pointFlagLayers(customLayers) {
  const out = [];
  for (const c of customLayers || []) {
    const rows = Array.isArray(c?.rows) ? c.rows : [];
    const pts = rows.filter(pointRow);
    if (pts.length < 3 || pts.length < 0.9 * rows.length) continue;
    const fields = numericLayerFields(pts, { min: 3 }).filter((f) => !["from", "to", "depth", "value"].includes(f));
    if (fields.length) out.push({ id: c.id, name: c.name, fields });
  }
  return out;
}

// the readings at or above `min` per field -> Map(field -> n)
export function pointFlagCounts(rows, fields, min) {
  const m = new Map(fields.map((f) => [f, 0]));
  for (const r of rows || []) if (pointRow(r)) for (const f of fields) { const v = numericCell(r[f]); if (v != null && v >= min) m.set(f, m.get(f) + 1); }
  return m;
}

const stepOf = (a) => medianOf(a.filter((x) => x > 0)); // the median step between readings (a repeat at one depth is no step)

// The readings of one field as the halo's intervals: each reading stands for the core from half-way to the reading above to half-way to the one below,
// each half no longer than half the hole's median step (so a long gap between readings stays unknown, not altered or unaltered), the end readings the
// same half-step. A reading with no value is left out. -> [{ hole_id, from, to, value }] with value = field (altered) or `${field} < ${min}`
export function pointFlagIntervals(rows, field, min) {
  const by = new Map();
  for (const r of rows || []) {
    if (!pointRow(r)) continue;
    const v = numericCell(r[field]);
    if (v == null) continue;
    (by.get(r.hole_id) || by.set(r.hole_id, []).get(r.hole_id)).push([Number(r.depth), v]);
  }
  const steps = new Map(), all = [];
  for (const [h, list] of by) { list.sort((a, b) => a[0] - b[0]); const s = list.slice(1).map((p, i) => p[0] - list[i][0]); steps.set(h, stepOf(s)); pushAll(all, s); }
  const whole = stepOf(all), out = [], below = `${field} < ${min}`;
  for (const [h, list] of by) {
    const half = (Number.isFinite(steps.get(h)) ? steps.get(h) : Number.isFinite(whole) ? whole : 1) / 2;
    list.forEach(([d, v], i) => {
      const up = i > 0 ? Math.min(half, (d - list[i - 1][0]) / 2) : half, down = i + 1 < list.length ? Math.min(half, (list[i + 1][0] - d) / 2) : half;
      const from = Math.max(0, d - up), to = d + down;
      if (to > from) out.push({ hole_id: h, from, to, value: v >= min ? field : below });
    });
  }
  return out;
}
