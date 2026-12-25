// TASKS.csv #5677 — a mineral table's readings averaged over lengths of core. The number is the share of the READINGS, those that name no mineral
// counted, so the minerals, Other minerals and No mineral of a length add up to 100. It is not the per cent of a mineral in the rock. Pure.
import { newCustomLayerId } from "../customLayerId.js"; // TASKS.csv #5777
export const UNIT = " (% of readings)", OTHER = "Other minerals", NO_MINERAL = "No mineral", LAYER = "Mineral log: "; // LAYER: how a layer's name starts (project data: English)
export const fieldFor = (name) => name + UNIT;
export const nameOfField = (f) => String(f).slice(0, -UNIT.length);
// the averaged fields of a layer's rows, as the file listed them (Other minerals and No mineral last); [] when the layer is no mineral log
export const mineralFields = (row) => Object.keys(row || {}).filter((k) => k.endsWith(UNIT));
export const isMineralLog = (row) => mineralFields(row).includes(fieldFor(NO_MINERAL));
const MIN_DOMINANT = 0.05;
const FT = 0.3048;

// the lengths a hole's readings are averaged over: every `length` metres, or its assay intervals (one that starts inside another is passed over)
export function intervalsOf(assays, holeId) {
  const list = (assays || []).filter((a) => a.hole_id === holeId && Number(a.to) > Number(a.from)).map((a) => [Number(a.from), Number(a.to)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [];
  for (const iv of list) if (!out.length || iv[0] >= out[out.length - 1][1] - 1e-6) out.push(iv);
  return out;
}
const at = (list, d) => { let lo = 0, hi = list.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (d < list[m][0]) hi = m - 1; else if (d >= list[m][1]) lo = m + 1; else return m; } return -1; };

// t: readMineralTable's. opts: { holeId: the hole of a table that names none, kept: Set of mineral names, length: metres or null for the assay intervals,
//   assays, feet: the depths are in feet, collars }
// -> { rows, readings, median (readings a length), below: past the hole's end, noHole, between: outside every assay interval, unknown: [ids], unchecked: [holes with no length] }
export function averageReadings(t, { holeId = "", kept, length = 1, assays = [], feet = false, collars = [] }) {
  const known = new Map(collars.map((c) => [String(c.hole_id).trim().toUpperCase(), { id: c.hole_id, end: Number(c.length) > 0 ? Number(c.length) : NaN }]));
  const target = (t.holes || [holeId]).map((id) => known.get(String(id).trim().toUpperCase()) || null);
  const place = t.names.map((name, i) => (t.none[i] ? -1 : kept.has(name) ? [...kept].indexOf(name) : kept.size)); // kept, then Other minerals; -1: no mineral
  const names = [...kept], width = names.length + 1, holes = new Map();
  const out = { rows: [], readings: 0, median: 0, below: 0, noHole: 0, between: 0, unknown: (t.holes || []).filter((id, k) => !target[k] && id !== ""), unchecked: [] };
  for (let r = 0; r < t.mid.length; r++) {
    const c = target[t.holes ? t.hole[r] : 0];
    if (!c) { out.noHole++; continue; }
    let d = feet ? t.mid[r] * FT : t.mid[r];
    if (d > c.end + 0.05) { out.below++; continue; }
    if (d >= c.end) d = c.end - 1e-6; // a reading at the end, or within 5 cm of it, belongs to the last length: it starts no length past the hole
    let h = holes.get(c.id);
    if (!h) holes.set(c.id, h = { ...c, bins: new Map(), list: length ? null : intervalsOf(assays, c.id) });
    const k = length ? Math.floor(d / length + 1e-9) : at(h.list, d);
    if (k < 0) { out.between++; continue; }
    let b = h.bins.get(k);
    if (!b) h.bins.set(k, b = { n: 0, none: 0, sum: new Float64Array(width), each: new Float64Array(t.names.length) });
    b.n++; out.readings++;
    if (t.start[r] === t.start[r + 1]) b.none++;
    for (let j = t.start[r]; j < t.start[r + 1]; j++) { const m = t.col[j]; if (place[m] < 0) b.none += t.share[j]; else { b.sum[place[m]] += t.share[j]; b.each[m] += t.share[j]; } }
  }
  const all = [];
  for (const h of holes.values()) {
    if (!(h.end > 0)) out.unchecked.push(h.id);
    const spans = [...h.bins].sort((a, b) => a[0] - b[0]).map(([k, b]) => { const [from, to] = length ? [k * length, (k + 1) * length] : h.list[k]; return { b, from: +from.toFixed(4), to: +(length && h.end > from ? Math.min(to, h.end) : to).toFixed(4) }; });
    // readings a metre, so an assay interval of another length, or the last length of the hole, is judged fairly
    const dense = spans.map((s) => s.b.n / (s.to - s.from)).sort((a, b) => a - b), usual = dense[dense.length >> 1];
    for (const { b, from, to } of spans) {
      all.push(b.n);
      const pct = (v) => +((100 * v) / b.n).toFixed(1);
      let best = -1;
      for (let m = 0; m < b.each.length; m++) if (b.each[m] > 0 && (best < 0 || b.each[m] > b.each[best])) best = m;
      const value = best < 0 || b.each[best] < MIN_DOMINANT * b.n ? NO_MINERAL : place[best] === names.length ? OTHER : t.names[best];
      const row = { hole_id: h.id, from, to, value };
      names.forEach((name, i) => { row[fieldFor(name)] = pct(b.sum[i]); });
      row[fieldFor(OTHER)] = pct(b.sum[names.length]); row[fieldFor(NO_MINERAL)] = pct(b.none);
      row.readings = b.n;
      if (b.n / (to - from) < 0.5 * usual) row.few_readings = "yes";
      out.rows.push(row);
    }
  }
  all.sort((a, b) => a - b); out.median = all[all.length >> 1] || 0;
  return out;
}

// the custom layers with these rows in: a new layer, or the holes' rows of an existing one replaced: it keeps its id
// (its colours, and the strip logs that show it) and counts its rev up, which has the 3D View take the new rows (viewer/customLayerSync.js).
export function withMineralLog(layers, { rows, name, into = null, id = newCustomLayerId("minlog_") }) {
  const list = layers || [], old = into ? list.find((l) => l.id === into) : null, holes = new Set(rows.map((r) => r.hole_id));
  const layer = old ? { ...old, rows: [...(old.rows || []).filter((r) => !holes.has(r.hole_id)), ...rows], rev: (old.rev || 0) + 1 } : { id, name, rows };
  return old ? list.map((l) => (l === old ? layer : l)) : [...list, layer];
}
