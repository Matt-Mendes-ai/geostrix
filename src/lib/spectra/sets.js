// TASKS.csv #5634 — how spectra are kept in the project: project.spectra = { sets: [{ id, name, from, step, n, hole: [], at: [], to: [], data }] },
// one set per imported file; data is base64 of 16-bit reflectance x 10,000 (65,535 = a gap), n values a reading, so a reading of 350-2500 nm
// at 2 nm is 2.2 kB. The match per depth is written to its own custom layer, never to the logged layers. Pure.
import { bytesToB64, b64ToBytes } from "../base64.js";

export const GAP = 65535;
export const LOG_ID = "spectral_match", LOG_NAME = "Spectral match"; // project data stays English
export const NO_MATCH = "No clear match";

const pack = (v, out, o) => { for (let i = 0; i < v.length; i++) out[o + i] = v[i] >= 0 ? Math.min(GAP - 1, Math.round(v[i] * 10000)) : GAP; };
const words = (set) => { const b = b64ToBytes(set.data); return new Uint16Array(b.buffer, 0, b.length >> 1); };
const decoded = new WeakMap();
const wordsOf = (set) => { let w = decoded.get(set); if (!w) decoded.set(set, (w = words(set))); return w; };

export function packSet({ id, name, grid, readings }) {
  const data = new Uint16Array(readings.length * grid.n);
  readings.forEach((r, i) => pack(r.v, data, i * grid.n));
  return { id, name, from: grid.from, step: grid.step, n: grid.n, hole: readings.map((r) => r.hole), at: readings.map((r) => r.at), to: readings.map((r) => r.to ?? null), data: bytesToB64(new Uint8Array(data.buffer)) };
}

export const countOf = (spectra) => (spectra?.sets || []).reduce((n, s) => n + s.hole.length, 0);
export function valuesOf(set, i) {
  const w = wordsOf(set), out = new Float32Array(set.n);
  for (let k = 0; k < set.n; k++) { const x = w[i * set.n + k]; out[k] = x === undefined || x === GAP ? NaN : x / 10000; }
  return out;
}
// the readings of one hole, down the hole -> [{ set, i, at, to }]
export function holeReadings(spectra, holeId) {
  const out = [];
  for (const set of spectra?.sets || []) set.hole.forEach((h, i) => { if (h === holeId) out.push({ set, i, at: set.at[i], to: set.to[i] }); });
  return out.sort((a, b) => a.at - b.at);
}
export const midOf = (r) => (r.to != null ? (r.at + r.to) / 2 : r.at);
// the reading nearest a depth, among those inside lo-hi when given (a core photo's interval)
export function nearestReading(spectra, holeId, depth, lo = -Infinity, hi = Infinity) {
  let best = null;
  for (const r of holeReadings(spectra, holeId)) {
    if (midOf(r) < lo - 0.005 || midOf(r) > hi + 0.005) continue;
    const gap = r.to != null && depth >= r.at && depth <= r.to ? 0 : Math.abs(midOf(r) - depth);
    if (!best || gap < best.gap) best = { ...r, gap };
  }
  return best;
}

// one row of the match log
export function logRow(reading, m) {
  const where = reading.to != null ? { from: reading.at, to: reading.to } : { depth: reading.at };
  return {
    hole_id: reading.hole, ...where, value: m.name || NO_MATCH, match: m.quality,
    ...(m.angle != null ? { angle: m.angle } : {}), ...(m.also.length ? { also_close: m.also.join(", ") } : {}),
    ...(m.aloh != null ? { aloh_nm: m.aloh } : {}), ...(m.deepest > 0 ? { deepest: Math.round(m.deepest * 1000) / 1000 } : {}),
  };
}
