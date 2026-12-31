// TASKS.csv #5984 — the readings behind a 3D DC / IP model, kept with it: where the electrodes stand, and what each reading measured, what the model gives back and the error it was
// allowed. The run returned all of it and only one sentence was shown, so a poorly fitted reading could not be found. Each model keeps the readings of its own property, so the other can
// be removed; the readings a property did not use are not in it. Packed as the blocks are (projectFields.js): about 30 bytes a reading in the project file. Pure.
import { bytesToB64, b64ToBytes, f32ToB64, b64ToF32 } from "./base64.js";

export const POOR = 3; // errors off
const NONE = -1; // no electrode there (a pole)
// the smallest whole-number column that holds the values; 0 stands for none, so each is one higher
const intsToB64 = (v) => { const most = v.reduce((m, x) => Math.max(m, x + 1), 0), T = most < 256 ? Uint8Array : most < 65536 ? Uint16Array : Uint32Array; return { bytes: T.BYTES_PER_ELEMENT, b64: bytesToB64(new Uint8Array(T.from(v, (x) => x + 1).buffer)) }; };
const b64ToInts = ({ bytes, b64 }) => Int32Array.from(new { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }[bytes](b64ToBytes(b64).buffer), (x) => x - 1);

// readings: the request's, [C1, C2, P1, P2] as x, y, z each; observed, predicted, error: one per reading; use: which went into this property (null: all)
// of: { rows: each reading's number, lines: which of `names` it is on (null: one file), names, flag: { column, values, at: each reading's value (null: not known) } | null }
export function packReadings({ readings, observed, predicted, error, use = null, of }) {
  if (!observed || predicted?.length !== readings.length || error?.length !== readings.length) return null;
  const keep = readings.map((_, i) => i).filter((i) => (!use || use[i]) && Number.isFinite(observed[i]) && Number.isFinite(predicted[i]) && error[i] > 0);
  if (!keep.length) return null;
  const at = new Map(), el = [], ends = [];
  for (const i of keep) for (const k of [0, 3, 6, 9]) {
    const r = readings[i];
    if (r[k] == null) { ends.push(NONE); continue; }
    const key = `${r[k]}|${r[k + 1]}|${r[k + 2]}`;
    if (!at.has(key)) { at.set(key, el.length); el.push([r[k], r[k + 1], r[k + 2]]); }
    ends.push(at.get(key));
  }
  const base = el[0], pick = (v) => keep.map((i) => v[i]);
  return { n: keep.length, base, x: f32ToB64(el.map((p) => p[0] - base[0])), y: f32ToB64(el.map((p) => p[1] - base[1])), z: f32ToB64(el.map((p) => p[2] - base[2])), ends: intsToB64(ends),
    observed: f32ToB64(pick(observed)), predicted: f32ToB64(pick(predicted)), error: f32ToB64(pick(error)), rows: intsToB64(pick(of.rows)),
    ...(of.lines ? { names: of.names, lines: intsToB64(pick(of.lines)) } : {}), ...(of.flag ? { flag: { column: of.flag.column, values: of.flag.values, at: intsToB64(pick(of.flag.at)) } } : {}) };
}

const open = new WeakMap(); // a model's packed readings -> what they hold
// -> { n, electrodes [[x, y, z]], ends (4 a reading, into electrodes; -1: none), observed, predicted, error, off (errors off: + reads higher than the model), rows, lines, names, flag } | null
export function readingsOf(model) {
  const p = model?.readings3d;
  if (!p?.n) return null;
  let d = open.get(p);
  if (!d) {
    const [x, y, z] = [p.x, p.y, p.z].map(b64ToF32), [observed, predicted, error] = [p.observed, p.predicted, p.error].map(b64ToF32);
    d = { n: p.n, electrodes: Array.from(x, (v, i) => [v + p.base[0], y[i] + p.base[1], z[i] + p.base[2]]), ends: b64ToInts(p.ends), observed, predicted, error, off: Float64Array.from(observed, (v, i) => (v - predicted[i]) / error[i]),
      rows: b64ToInts(p.rows), lines: p.lines ? b64ToInts(p.lines) : null, names: p.names || null, flag: p.flag ? { ...p.flag, at: b64ToInts(p.flag.at) } : null };
    open.set(p, d);
  }
  return d;
}
// the electrodes in another coordinate system (projectReproject.js)
export function moveReadings(p, xy) {
  const x = b64ToF32(p.x), y = b64ToF32(p.y), pts = Array.from(x, (dx, i) => xy(p.base[0] + dx, p.base[1] + y[i])), base = [pts[0][0], pts[0][1], p.base[2]];
  const t = p.lineTest, there = (q) => (Array.isArray(q) ? [...xy(q[0], q[1]), ...q.slice(2)] : q); // #6112
  return { ...p, base, x: f32ToB64(pts.map((q) => q[0] - base[0])), y: f32ToB64(pts.map((q) => q[1] - base[1])), ...(Array.isArray(t?.lines) ? { lineTest: { ...t, top: there(t.top), lines: t.lines.map((l) => ({ ...l, top: there(l.top) })) } } : {}) };
}

export const labelOf = (d, i) => (d.lines && d.names[d.lines[i]] ? `${d.names[d.lines[i]]} · ${d.rows[i]}` : String(d.rows[i]));
export const flagOf = (d, i) => (d.flag && d.flag.at[i] >= 0 ? d.flag.values[d.flag.at[i]] : null);
// the readings more than POOR errors from what the model gives, the worst first
export const poorOf = (d) => Array.from(d.off, (v, i) => [i, Math.abs(v)]).filter((q) => q[1] > POOR).sort((a, b) => b[1] - a[1]).map((q) => q[0]);

// which electrodes are which. far: a current electrode more than half the receivers' diagonal outside their box (a remote); shared: electrodes that serve as both, as on a line
export const MANY = 250; // electrodes
const roles = new WeakMap();
export function rolesOf(d) {
  let r = roles.get(d);
  if (r) return r;
  const rx = new Set(), tx = new Set();
  for (let i = 0; i < d.ends.length; i++) if (d.ends[i] >= 0) (i % 4 < 2 ? tx : rx).add(d.ends[i]);
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const i of rx) { const [x, y] = d.electrodes[i]; box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], y); box[3] = Math.max(box[3], y); }
  const outside = (i) => { const [x, y] = d.electrodes[i]; return Math.hypot(Math.max(box[0] - x, 0, x - box[1]), Math.max(box[2] - y, 0, y - box[3])); };
  const half = Math.hypot(box[1] - box[0], box[3] - box[2]) / 2, far = new Set([...tx].filter((i) => half > 0 && outside(i) > half));
  const both = [...tx].filter((i) => rx.has(i)).length;
  r = { receivers: [...rx], currents: [...tx].filter((i) => !far.has(i)), remotes: [...far].map((i) => ({ i, m: outside(i) })), far, shared: both > tx.size / 2, box };
  // the receivers' area in the picture: every electrode but the remotes, and a margin
  const near = [...rx, ...r.currents].map((i) => d.electrodes[i]), ends = near.reduce((b, [x, y]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)], [Infinity, -Infinity, Infinity, -Infinity]);
  const pad = 0.06 * Math.hypot(ends[1] - ends[0], ends[3] - ends[2]) || 25;
  r.area = [ends[0] - pad, ends[1] + pad, ends[2] - pad, ends[3] + pad];
  r.apart = near.length > MANY ? apart(near) : null; // only a large survey's marks are drawn smaller
  roles.set(d, r);
  return r;
}

// how far an electrode is from the nearest other one, in the middle of 200 of them (a large survey has thousands)
function apart(pts) {
  const step = Math.ceil(pts.length / 200), far = pts.filter((_, i) => i % step === 0).map(([x, y]) => pts.reduce((m, q) => { const v = Math.hypot(q[0] - x, q[1] - y); return v > 0.5 && v < m ? v : m; }, Infinity)).filter(Number.isFinite).sort((a, b) => a - b);
  return far.length ? far[far.length >> 1] : null;
}
// the scale of a mark `across` pixels wide, where electrodes stand `gap` pixels apart: `most`, or what leaves the blocks between them in sight (2,400 marks of one size hid the model)
export const markScale = (gap, across, most) => (gap > 0 ? Math.max(Math.min(most, (0.6 * gap) / across), Math.min(most, 0.22)) : most);

// TASKS.csv #5984 — one electrode with a poor contact spoils every reading that uses it: the electrode at least half of the poor readings share (a remote aside: many use it anyway)
// -> { i, n } | null
export function sharedElectrode(d, poor) {
  if (poor.length < 2) return null;
  const { far } = rolesOf(d), count = new Map();
  for (const k of poor) for (const e of new Set(d.ends.subarray(4 * k, 4 * k + 4))) if (e >= 0 && !far.has(e)) count.set(e, (count.get(e) || 0) + 1);
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= poor.length / 2 ? { i: best[0], n: best[1] } : null;
}

// the middle of a reading's receivers (side "r") or current electrodes ("c"); a remote or absent one is no part of it
function middle(d, i, side, far) {
  const e = (side === "r" ? [2, 3] : [0, 1]).map((k) => d.ends[4 * i + k]).filter((q) => q >= 0), near = e.filter((q) => !far.has(q)), p = (near.length ? near : e).map((q) => d.electrodes[q]);
  return [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
}
// the map's dots: one per pair of electrodes, and the poor readings counted at theirs; counts closer than `join` metres are one, at their middle
// -> { dots: [[x, y]], poor: [{ x, y, readings: [i] }] }
export function fitDots(d, poor, side, join) {
  const { far } = rolesOf(d), dots = new Map(), off = new Map(), key = (p) => `${Math.round(p[0])}|${Math.round(p[1])}`;
  for (let i = 0; i < d.n; i++) { const p = middle(d, i, side, far); dots.set(key(p), p); }
  for (const i of poor) { const p = middle(d, i, side, far), k = key(p), o = off.get(k) || { x: p[0], y: p[1], readings: [] }; o.readings.push(i); off.set(k, o); }
  const out = [];
  for (const one of [...off.values()].sort((a, b) => b.readings.length - a.readings.length)) { // the largest first: the small ones beside it join it
    for (let o = one; o;) { // joined, its middle has moved: it may now be close to another
      const k = out.findIndex((q) => Math.hypot(q.x - o.x, q.y - o.y) < join);
      if (k < 0) { out.push(o); break; }
      const [q] = out.splice(k, 1), n = q.readings.length, m = o.readings.length;
      o = { x: (q.x * n + o.x * m) / (n + m), y: (q.y * n + o.y * m) / (n + m), readings: [...q.readings, ...o.readings] };
    }
  }
  return { dots: [...dots.values()], poor: out };
}

// how many of the blocks inside the sensitivity limit are beyond the ends of the colours
export function beyondRange(model) {
  const n = { below: 0, above: 0, inside: 0 };
  for (const c of model.cells) { if (c.unmeasured || !Number.isFinite(c.value)) continue; n.inside++; if (c.value < model.min) n.below++; else if (c.value > model.max) n.above++; }
  return n;
}

// every reading, for a spreadsheet: the worst first. English, as every export
export function readingsCsv(d, unit) {
  const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v), fig = (v) => String(+v.toPrecision(6)), xyz = (e) => (e >= 0 ? d.electrodes[e].map((v) => v.toFixed(1)) : ["", "", ""]);
  const head = [...(d.lines ? ["LINE"] : []), "READING", `OBSERVED_${unit}`, `PREDICTED_${unit}`, `ERROR_${unit}`, "ERRORS_OFF", ...(d.flag ? [`FLAG_${d.flag.column}`] : []), ...["C1", "C2", "P1", "P2"].flatMap((e) => ["E", "N", "Z"].map((a) => `${e}_${a}`))];
  const order = Array.from(d.off, (v, i) => [i, Math.abs(v)]).sort((a, b) => b[1] - a[1]);
  return [head.map(q).join(","), ...order.map(([i]) => [...(d.lines ? [d.names[d.lines[i]]] : []), String(d.rows[i]), fig(d.observed[i]), fig(d.predicted[i]), fig(d.error[i]), d.off[i].toFixed(2), ...(d.flag ? [flagOf(d, i) ?? ""] : []), ...[0, 1, 2, 3].flatMap((k) => xyz(d.ends[4 * i + k]))].map(q).join(","))].join("\n");
}

// ---- where the readings come from
// lines: [{ entry (dcipLines), keep: lineIn3d's, the readings it kept }], step: every nth current position -> `of` for packReadings. A line whose repeats were averaged has every flag value that went in
export function lineReadingsOf(lines) {
  const rows = [], on = [], at = [], values = [], columns = new Set();
  const value = (v) => { let k = values.indexOf(v); if (k < 0) k = values.push(v) - 1; return k; };
  lines.forEach(({ entry, keep }, li) => {
    const f = entry.flag, use = f?.use && new Set(f.use), name = (k) => f.values[k][0] || "blank";
    let of = null, no = (i) => i + 1;
    if (f) columns.add(f.column);
    if (f?.each) { const used = f.each.map((r, i) => [r.at(-1), i]).filter(([v]) => !use || use.has(v)); of = (i) => used[i] && name(used[i][0]); no = (i) => (used[i] ? used[i][1] : i) + 1; }
    else if (f?.rows) {
      const seen = f.arrays.map(() => new Set());
      for (const [k, , , v] of f.rows) if (!use || use.has(v)) seen[k].add(v);
      const used = seen.filter((s) => s.size); // ipFlag.js averageRepeats: an array none of whose rows count is left out
      of = (i) => used[i] && [...used[i]].sort((a, b) => a - b).map(name).join(", ");
    }
    for (const i of keep) { rows.push(no(i)); on.push(li); const v = of?.(i); at.push(v == null ? NONE : value(v)); }
  });
  return { rows, lines: on, names: lines.map((l) => l.entry.name), flag: columns.size ? { column: [...columns].join(" / "), values, at } : null };
}
// parsed: dcipArray.js; idx: the readings that went in; ip: the chargeability's own flag column
export function arrayReadingsOf(parsed, idx, ip = false) {
  const del = ip ? parsed.mxDeleted : parsed.rhoDeleted;
  return { rows: idx.map((i) => parsed.fileLine?.[i] ?? i + 1), lines: null, flag: del ? { column: ip ? "Mx_deleted" : "Ra_deleted", values: ["0", "1"], at: idx.map((i) => (del[i] ? 1 : 0)) } : null };
}

// ---- the saved results of a project. One run makes a resistivity and a chargeability model: the same record, so the same time
export const is3dResult = (m) => /^(dc|ip)-3d$/.test(m?.method || "") && m.source === "simpeg" && !m.params?.reciprocalOf && m.cells?.length > 0;
export const runOf = (m) => m.params?.generatedAt || String(m.id);
// -> [{ key, tool: "lines" | "array", dc, ip, params }], the newest last
export function savedRuns(models) {
  const by = new Map();
  for (const m of models || []) { if (!is3dResult(m)) continue; const k = runOf(m), r = by.get(k) || { key: k, tool: m.params?.lineCount ? "lines" : "array", dc: null, ip: null, params: m.params || {} }; r[m.method.slice(0, 2)] ||= m; by.set(k, r); }
  return [...by.values()];
}
// what the record says of a property's fit -> { x: times the target, state: "reached" | "stopped" | "short", iterations, readings, rests: it rests on a resistivity that did not fit } | null
export function fitOf(params, ip = false) {
  const f = ip ? params?.fit?.ip : params?.fit;
  if (!f || !(f.phiD >= 0)) return null;
  const target = f.target ?? params.fit.target, x = f.phiD / target, reached = x <= 1.05;
  return { x, state: reached ? "reached" : f.iterations >= (params.fit.maxIterations ?? 12) ? "stopped" : "short", iterations: f.iterations, readings: Math.round(target), rests: ip && !(params.fit.phiD / params.fit.target <= 1.05) };
}
