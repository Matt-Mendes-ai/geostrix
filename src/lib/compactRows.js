// TASKS.csv #374 — geophysics point surveys stored compactly in the project file and the 60 s autosave.
// geophys_pts used to be one JSON object per point (~80 bytes each: a 200,000-point airborne survey added
// ~16 MB to every autosave on the machines GeoStrix targets). Now: numeric fields as base64 Float32 columns
// (x / y as offsets from the first point — Float32 alone would lose ~0.5 m at UTM northings), text fields
// dictionary-encoded (a survey name or line number repeats thousands of times). Missing values survive
// (null / absent stays null / absent). Float32 keeps ~7 significant digits: 56,123.46 nT, 1,234.567 m.
// TASKS.csv #4682 — a fiducial is an identifier: where Float32 would change one (above 16,777,216, or decimals) that column is
// Float64, as `fid64` (project version 34).
// TASKS.csv #5326 — nor do the numbers come back changed (absolute gravity moved by 0.03 mGal). A column Float32 holds exactly is stored as before;
// else, where every value is a decimal of up to six places (a file's numbers), as Int32 counts of that place from the first value (`dec`, the same
// 4 bytes a row); else (computed values) as Float64 (`cols64`, 8 bytes a row). Project version 36.
import { f32ToB64, b64ToF32, f64ToB64, b64ToF64, i32ToB64, b64ToI32 } from "./base64.js"; // TASKS.csv #3159: not inversion.js, which put the inversion helpers in startup

export const COMPACT_MIN_ROWS = 2000; // below this the plain JSON is small and easier to read
const NUMERIC = ["x", "y", "z", "value", "zAgl", "fid"];
const TEXT = ["_src", "label", "line", "fid"];

const cache = new WeakMap(); // rows array -> compact form (autosave re-encodes nothing that did not change)

const NONE = -2147483648; // a missing value in a dec column
// values (NaN = missing) as { d: places, o: first count, b64 }, or null when they are not all decimals of up to six places within Int32 of the first
function asDecimals(values) {
  const n = values.length, a = new Int32Array(n);
  places: for (let d = 0; d <= 6; d++) {
    const s = 10 ** d;
    let o = null;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (Number.isNaN(v)) { a[i] = NONE; continue; }
      const w = Math.round(v * s);
      if (w / s !== v) continue places;
      if (o === null) o = w;
      if (!(w - o > NONE && w - o <= 2147483647)) continue places;
      a[i] = w - o;
    }
    return { d, o: o || 0, b64: i32ToB64(a) };
  }
  return null;
}

export function compactPointRows(rows) {
  if (!Array.isArray(rows) || rows.length < COMPACT_MIN_ROWS) return rows;
  const hit = cache.get(rows);
  if (hit) return hit;
  const n = rows.length;
  const base = [rows[0].x || 0, rows[0].y || 0];
  const cols = {}, text = {}, dec = {}, cols64 = {};
  let fid64;
  for (const k of NUMERIC) {
    let any = false, exact = true;
    const a = new Float32Array(n), full = new Float64Array(n), from = k === "x" ? base[0] : k === "y" ? base[1] : 0;
    for (let i = 0; i < n; i++) {
      const v = rows[i][k];
      if (typeof v === "number" && Number.isFinite(v)) { full[i] = v; a[i] = v - from; any = true; if (a[i] + from !== v) exact = false; } else { full[i] = a[i] = NaN; if (k === "z" && v === null) any = true; } // all-null z stays null
    }
    if (!any) continue;
    if (exact) cols[k] = f32ToB64(a);
    else if (k === "fid") fid64 = true; // #4682
    else { const c = asDecimals(full); if (c) dec[k] = c; else cols64[k] = f64ToB64(full); } // #5326
  }
  if (fid64) fid64 = f64ToB64(rows.map((r) => r.fid ?? NaN)); // a text fid's slot: overwritten by the dictionary on reading
  for (const k of TEXT) {
    const dict = [], index = new Map(), codes = new Array(n);
    let any = false;
    for (let i = 0; i < n; i++) {
      const v = rows[i][k];
      if (typeof v !== "string") { codes[i] = -1; continue; }
      any = true;
      if (!index.has(v)) { index.set(v, dict.length); dict.push(v); }
      codes[i] = index.get(v);
    }
    if (any) text[k] = { dict, codes };
  }
  // anything else on a row (a rare extra column) is kept verbatim, keyed by row index
  const known = new Set([...NUMERIC, ...TEXT]);
  const extras = {};
  rows.forEach((r, i) => { const e = {}; let has = false; for (const k in r) if (!known.has(k)) { e[k] = r[k]; has = true; } if (has) extras[i] = e; });
  const out = { __compactRows: 1, n, base, cols, ...(Object.keys(dec).length ? { dec } : {}), ...(Object.keys(cols64).length ? { cols64 } : {}), fid64, text, ...(Object.keys(extras).length ? { extras } : {}) };
  cache.set(rows, out);
  return out;
}

export function expandPointRows(stored) {
  if (!stored || !stored.__compactRows) return stored;
  const { n, base, cols, dec = {}, cols64 = {}, fid64, text, extras = {} } = stored;
  const num = Object.fromEntries(Object.entries(cols).map(([k, b]) => [k, b64ToF32(b)]));
  if (fid64) num.fid = b64ToF64(fid64);
  const full = Object.fromEntries(Object.entries(cols64).map(([k, b]) => [k, b64ToF64(b)])); // #5326
  for (const [k, { d, o, b64 }] of Object.entries(dec)) full[k] = Float64Array.from(b64ToI32(b64), (q) => (q === NONE ? NaN : (q + o) / 10 ** d));
  const rows = new Array(n);
  for (let i = 0; i < n; i++) {
    const r = {};
    for (const [k, a] of Object.entries(num)) {
      const v = a[i];
      if (Number.isNaN(v)) { if (k === "z") r.z = null; continue; }
      r[k] = k === "x" ? v + base[0] : k === "y" ? v + base[1] : v;
    }
    for (const [k, a] of Object.entries(full)) { // the values themselves, not offsets
      if (Number.isNaN(a[i])) { if (k === "z") r.z = null; } else r[k] = a[i];
    }
    for (const [k, t] of Object.entries(text)) if (t.codes[i] >= 0) r[k] = t.dict[t.codes[i]];
    if (extras[i]) Object.assign(r, extras[i]);
    rows[i] = r;
  }
  cache.set(rows, stored); // TASKS.csv #3118 — as compactTable's expandTable: the stored form is these rows' encoding
  return rows;
}

// the whole `layers` object: only geophys_pts is point-cloud sized
const onPoints = (code) => (layers) => { const rows = layers?.geophys_pts, out = code(rows); return out === rows ? layers : { ...layers, geophys_pts: out }; };
export const compactLayers = onPoints(compactPointRows);
export const expandLayers = onPoints(expandPointRows);
