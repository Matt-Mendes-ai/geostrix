// TASKS.csv #5634 — which minerals a reading's absorptions look like: the continuum (upper convex hull) is removed from the reading and from each
// spectrum of the bundled USGS subset, and the absorption depths are compared by their angle over 1300-2500 nm (docs/ideas/spectra-by-depth.md has
// what was measured). The answer is a likeness, never an amount. The limits below come from library spectra and are untested on real rock. Pure.
import { spectralAngle } from "../spectralMatch.js";
import { valuesOf, logRow } from "./sets.js";

export const LIMITS = { good: 15, fair: 30, feature: 0.03, close: 8 };
// nothing to see at 1300-2500 nm (quartz, feldspar, sulphides), or told apart at 400-1000 nm (the iron oxides): not offered as matches
export const LEFT_OUT = ["Quartz", "Albite", "Pyrite", "Chalcopyrite", "Sphalerite", "Hematite", "Goethite"];
const MICA = ["Muscovite", "Illite"];
const FROM = 1300, TO = 2500, AT = 5;

// reflectance divided by its upper convex hull (gaps stay NaN)
export function continuumRemoved(x, v) {
  const h = [];
  for (let i = 0; i < v.length; i++) {
    if (!Number.isFinite(v[i])) continue;
    while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((v[b] - v[a]) * (x[i] - x[a]) <= (v[i] - v[a]) * (x[b] - x[a])) h.pop(); else break; }
    h.push(i);
  }
  const out = new Float64Array(v.length).fill(NaN);
  if (h.length === 1) { out[h[0]] = 1; return out; }
  for (let s = 0; s + 1 < h.length; s++) {
    const a = h[s], b = h[s + 1];
    for (let i = a; i <= b; i++) { const top = v[a] + ((v[b] - v[a]) * (x[i] - x[a])) / (x[b] - x[a]); if (Number.isFinite(v[i])) out[i] = top > 0 ? v[i] / top : 1; }
  }
  return out;
}

export function smooth(v, half) {
  const out = new Float64Array(v.length).fill(NaN);
  for (let i = 0; i < v.length; i++) {
    if (!Number.isFinite(v[i])) continue;
    let s = 0, n = 0;
    for (let k = i - half; k <= i + half; k++) if (Number.isFinite(v[k])) { s += v[k]; n++; }
    out[i] = s / n;
  }
  return out;
}

// values on wavelengths `from + i * step` read at `at` (ascending), linear; NaN outside and across a gap
export function sampleAt(from, step, v, at) {
  const out = new Float64Array(at.length).fill(NaN);
  for (let k = 0; k < at.length; k++) {
    const p = (at[k] - from) / step, i = Math.floor(p + 1e-9);
    if (i < 0 || i >= v.length) continue;
    const t = p - i;
    out[k] = t < 1e-6 ? v[i] : v[i] + t * (v[i + 1] - v[i]);
  }
  return out;
}

const depthsOf = (x, v) => continuumRemoved(x, v).map((r) => 1 - r);
const deepestOf = (a) => { let m = 0; for (const x of a) if (x > m) m = x; return m; };

// the library ready to match: the minerals offered, each with its absorption depths at 1300-2500 nm
export function prepareLibrary(doc) {
  const wl = [];
  for (let w = FROM; w <= TO; w += AT) wl.push(w);
  const { from, step } = doc.wavelengthNm;
  const all = doc.spectra.map((s) => ({ name: s.name, record: s.record, from, step, v: Float64Array.from(s.values, (x) => (x > 0 ? x : NaN)) }));
  const refs = all.filter((s) => !LEFT_OUT.includes(s.name)).map((s) => ({ name: s.name, d: depthsOf(wl, sampleAt(from, step, s.v, wl)) }));
  return { wl, refs, all };
}

// the white mica Al-OH wavelength: the lowest point of the continuum-removed reading between 2180 and 2230 nm, refined by a parabola; null when the
// absorption there is shallow or its lowest point is at the window's edge (a slope, not a feature)
function alOh(grid, v) {
  const x = [], y = [];
  for (let i = 0; i < v.length; i++) { const w = grid.from + i * grid.step; if (w >= FROM && w <= TO) { x.push(w); y.push(v[i]); } }
  const r = smooth(continuumRemoved(x, y), 2);
  let best = -1;
  for (let i = 0; i < x.length; i++) if (x[i] >= 2180 && x[i] <= 2230 && Number.isFinite(r[i]) && (best < 0 || r[i] < r[best])) best = i;
  if (best < 0 || 1 - r[best] < LIMITS.feature || x[best] <= 2180 + grid.step || x[best] >= 2230 - grid.step) return null;
  const a = r[best - 1], b = r[best], c = r[best + 1], bend = a - 2 * b + c;
  return Math.round((x[best] + (bend > 0 ? (0.5 * (a - c) * grid.step) / bend : 0)) * 10) / 10;
}

// lib: prepareLibrary(); grid: { from, step }, v: the reading on it.
// -> { quality: "good" | "fair" | "none", name (null when none), angle (degrees, null when too little of 1300-2500 nm was measured), also: [names],
//      deepest (share), aloh (nm or null) }
export function matchReading(lib, grid, v) {
  const s = sampleAt(grid.from, grid.step, v, lib.wl);
  let measured = 0;
  for (const x of s) if (Number.isFinite(x)) measured++;
  const none = { quality: "none", name: null, angle: null, also: [], deepest: 0, aloh: null };
  if (measured < 0.6 * lib.wl.length) return none;
  const d = depthsOf(lib.wl, s), deepest = deepestOf(depthsOf(lib.wl, smooth(s, 2)));
  const keep = [];
  for (let k = 0; k < d.length; k++) if (Number.isFinite(d[k])) keep.push(k);
  const mine = keep.map((k) => d[k]);
  const rank = lib.refs.map((r) => ({ name: r.name, angle: (spectralAngle(mine, keep.map((k) => (Number.isFinite(r.d[k]) ? r.d[k] : 0))) * 180) / Math.PI })).filter((r) => Number.isFinite(r.angle)).sort((a, b) => a.angle - b.angle);
  const best = rank[0];
  if (!best) return { ...none, deepest };
  const angle = Math.round(best.angle * 10) / 10;
  if (deepest < LIMITS.feature || best.angle > LIMITS.fair) return { ...none, angle, deepest };
  const also = rank.slice(1).filter((r) => r.angle <= LIMITS.fair && r.angle <= best.angle + LIMITS.close).slice(0, 2).map((r) => r.name);
  return { quality: best.angle <= LIMITS.good ? "good" : "fair", name: best.name, angle, also, deepest, aloh: MICA.includes(best.name) ? alOh(grid, v) : null };
}

// the deepest absorptions of a continuum-removed curve, to label: lowest points at least 40 nm apart, deeper than the limit -> [{ nm, depth }]
export function absorptions(x, removed, most = 3) {
  const r = smooth(removed, 2), found = [];
  for (let i = 1; i < r.length - 1; i++) if (r[i] <= r[i - 1] && r[i] < r[i + 1] && 1 - r[i] >= LIMITS.feature) found.push({ nm: x[i], depth: 1 - r[i] });
  const out = [];
  for (const f of found.sort((a, b) => b.depth - a.depth)) if (out.length < most && out.every((o) => Math.abs(o.nm - f.nm) >= 40)) out.push(f);
  return out;
}

// every reading of the project's sets, matched: the rows of the match log
export function matchAll(lib, spectra) {
  const rows = [];
  for (const set of spectra?.sets || []) {
    for (let i = 0; i < set.hole.length; i++) rows.push(logRow({ hole: set.hole[i], at: set.at[i], to: set.to[i] }, matchReading(lib, { from: set.from, step: set.step }, valuesOf(set, i))));
  }
  return rows;
}
