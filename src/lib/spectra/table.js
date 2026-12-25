// TASKS.csv #5634 — reflectance spectra from a plain table, in one of two layouts (docs/ideas/spectra-by-depth.md): one reading per row (hole, depth
// or from / to, a column per wavelength) or one reading per column (the first column is the wavelength). No instrument's own file is read: we hold no
// example of one. Pure.
import { FEET } from "../localGrid.js";
import { metres6 } from "../depthKey.js";
import { tableFeet } from "../depthUnit.js"; // TASKS.csv #5747
import Papa from "papaparse";

export const WL_MIN = 350, WL_MAX = 2500, STEP = 2;

// a column header that is a wavelength -> nm: a number with nm / µm or none (under 10 = µm), inside 300-3,000 nm; else null
export function wavelengthOf(text) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(nm|um|µm|μm)?\s*$/i.exec(String(text ?? ""));
  if (!m) return null;
  let v = Number(m[1].replace(",", "."));
  if (/m$/i.test(m[2] || "") && !/^nm$/i.test(m[2])) v *= 1000;
  else if (!m[2] && v < 10) v *= 1000;
  return v >= 300 && v <= 3000 ? v : null;
}

const numberIn = (tok) => {
  const s = String(tok ?? "").trim().replace(/^([-+]?\d*),(\d)/, "$1.$2"); // a decimal comma (a semicolon or tab file)
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
};
const plain = (h) => String(h ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const GUESS = {
  hole: ["holeid", "hole", "bhid", "dhid", "drillhole", "drillholeid", "borehole", "boreholeid", "sondaje", "sondage", "furo", "trou", "holename"],
  depth: ["depth", "depthm", "md", "profundidad", "profundidade", "profondeur"],
  from: ["from", "fromm", "depthfrom", "mfrom", "desde", "de"],
  to: ["to", "tom", "depthto", "mto", "hasta", "ate"],
};
const noFeet = (h) => plain(h).replace(/^(?:ft|feet)|(?:us)?(?:ft|feet)$/, ""); // "Depth_ft", "ft_depth": #5747
const guess = (headers, key) => { for (const read of [plain, noFeet]) for (const name of GUESS[key]) { const i = headers.findIndex((h) => read(h) === name); if (i >= 0) return i; } return -1; };

// a first column named as a depth, a sample or a hole is no wavelength axis, whatever its numbers (a header that names a wavelength always may be one)
const WAVE = /wave|wvl|^wl|lambda|nanomet|micromet|longitudde|longonda|longueur|comprimento/;
const NOT_WAVE = /depth|profund|profond|^prof|^from|^to|desde|hasta|^md|^m$|metre|meter|metros|sample|muestra|amostra|echant|station|hole|sondaje|sondage|furo|interval|distance|^id$|^no$/;
// headers that name minerals, or a mineral pick and its weight ("Min1", "Wt1"): an instrument's mineral results, not its spectra
const MINERAL = /kaolin|dickite|nacrite|muscov|phengit|illit|smectit|montmor|chlorit|epidot|carbonat|calcit|dolomit|alunit|pyrophyl|seric|biotit|actinolit|tremolit|talc|serpentin|gypsum|jarosit|hematit|goethit|amphibol|tourmalin|sideri|^\s*(min|wt)\s?\d/i;

// The first column as a wavelength axis -> [nm] (one a row, strictly rising or falling, 200-3,000 nm; µm when the header or the cells say so, or all
// are under 10), or null. Under a header that names no wavelength the other columns must also run like spectra down it: a table of assays by sample
// number rises too, but its values jump.
function axisOf(headers, rows) {
  const head = plain(headers[0]);
  const named = WAVE.test(head) || /^\s*\(?\s*(nm|um|µm|μm)\s*\)?\s*$/i.test(headers[0]); // the file says what the column is ("µm" would read as "m")
  if (headers.length < 2 || rows.length < 10 || (!named && NOT_WAVE.test(head))) return null;
  const cells = rows.map((r) => /^\s*(\d+(?:[.,]\d+)?)\s*(nm|um|µm|μm)?\s*$/i.exec(String(r[0] ?? "")));
  if (cells.some((m) => !m)) return null;
  const v = cells.map((m) => Number(m[1].replace(",", "."))), units = new Set(cells.map((m) => (m[2] || "").toLowerCase()));
  if (units.size > 1) return null;
  const unit = [...units][0], um = unit ? unit !== "nm" : /µm|μm|micro|\(um\)/i.test(headers[0]) || v.every((x) => x < 10);
  const nm = v.map((x) => (um ? x * 1000 : x)), up = nm[1] > nm[0];
  if (nm.some((x, i) => x < 200 || x > 3000 || (i > 0 && (up ? x <= nm[i - 1] : x >= nm[i - 1])))) return null;
  const rough = [];
  for (let c = 1; c < headers.length; c += Math.max(1, Math.floor((headers.length - 1) / 50))) {
    let lo = Infinity, hi = -Infinity, sum = 0, n = 0, last = NaN;
    for (const r of rows) {
      const x = numberIn(r[c]);
      if (!(x >= 0)) { last = NaN; continue; } // a blank or a no-data code is a gap
      if (x < lo) lo = x; if (x > hi) hi = x;
      if (last >= 0) { sum += Math.abs(x - last); n++; }
      last = x;
    }
    if (n >= 5 && hi > lo) rough.push(sum / n / (hi - lo));
  }
  rough.sort((a, b) => a - b);
  // values picked at random step a third of their range, a spectrum far less; a named wavelength column is taken at its word (a dark, noisy reading)
  return !named && rough.length && rough[rough.length >> 1] > 0.25 ? null : nm;
}

// text -> { layout: "rows" | "columns", headers, rows (without the header), wl: [{ i, nm }] | number[], guess: { hole, depth, from, to } },
// or { refused: "minerals" | "axis" }
export function readTable(text) {
  const all = Papa.parse(String(text || "").replace(/^\ufeff/, ""), { skipEmptyLines: "greedy" }).data;
  if (all.length < 2) return { refused: "axis" };
  const headers = all[0].map((h) => String(h).trim()), rows = all.slice(1);
  const wide = headers.map((h, i) => ({ i, nm: wavelengthOf(h) })).filter((w) => w.nm != null);
  if (wide.length >= 10) return { layout: "rows", headers, rows, wl: wide, guess: { hole: guess(headers, "hole"), depth: guess(headers, "depth"), from: guess(headers, "from"), to: guess(headers, "to") } };
  const nm = axisOf(headers, rows);
  if (nm) return { layout: "columns", headers, rows, wl: nm, names: headers.slice(1) };
  return { refused: headers.filter((h) => MINERAL.test(h)).length >= 2 ? "minerals" : "axis" };
}

// the number the file's reflectance is divided by: 1 (0-1), 100 (per cent) or 10,000, told from the 99th percentile of the measured values
export function scaleOf(values) {
  const s = [];
  for (const v of values) if (v > 0 && Number.isFinite(v)) s.push(v);
  s.sort((a, b) => a - b);
  const top = s.length ? s[Math.floor(0.99 * (s.length - 1))] : 0;
  return top <= 1.5 ? 1 : top <= 150 ? 100 : 10000;
}

// the last number in a column's name ('SP_TU009_152.4m' -> 152.4), or null. Used only when the import box says to.
export function depthInName(name) {
  const m = String(name ?? "").match(/\d+(?:[.,]\d+)?(?=\D*$)/);
  return m ? Number(m[0].replace(",", ".")) : null;
}

// whether the names can give depths: their last numbers differ. One that is the same in every name (an instrument's code) is no depth.
export const namesGiveDepths = (names) => new Set((names || []).map(depthInName).filter((d) => d != null)).size > 1;

// a second table for the columns layout: column name, hole, depth (or from, to) -> Map(name, { hole, at, to }), its .feet true when the depths say so
export function readSampleList(text) {
  const all = Papa.parse(String(text || "").replace(/^\ufeff/, ""), { skipEmptyLines: "greedy" }).data;
  const out = new Map();
  if (all.length < 2) return out;
  const h = all[0];
  const name = Math.max(0, h.findIndex((x) => ["name", "sample", "sampleid", "column", "spectrum", "file", "filename"].includes(plain(x))));
  const hole = guess(h, "hole"), depth = guess(h, "depth"), from = guess(h, "from"), to = guess(h, "to");
  if (hole < 0 || (depth < 0 && from < 0)) return out;
  out.feet = tableFeet(h, all[1], [from >= 0 ? from : depth]);
  for (const r of all.slice(1)) {
    const at = numberIn(r[from >= 0 ? from : depth]), end = from >= 0 && to >= 0 ? numberIn(r[to]) : NaN;
    out.set(String(r[name]).trim().toLowerCase(), { hole: String(r[hole] ?? "").trim(), at, to: end > at ? end : null });
  }
  return out;
}

// the grid a file's wavelengths are kept on: every 2 nm inside 350-2500 and inside the file's own range
export function gridFor(nm) {
  let lo = Infinity, hi = -Infinity;
  for (const w of nm) { if (w < lo) lo = w; if (w > hi) hi = w; }
  const from = Math.ceil(Math.max(WL_MIN, lo) / STEP) * STEP, to = Math.floor(Math.min(WL_MAX, hi) / STEP) * STEP;
  return { from, step: STEP, n: to > from ? (to - from) / STEP + 1 : 0 };
}

// source wavelengths (ascending) and values (NaN = a gap) -> Float32Array on the grid. A hole in the wavelengths (bands left out of the file) stays
// a gap: nothing is drawn or matched across more than three usual steps.
export function onGrid(wl, value, grid) {
  const steps = [];
  for (let i = 1; i < wl.length; i++) steps.push(wl[i] - wl[i - 1]);
  steps.sort((a, b) => a - b);
  const bridge = Math.max(10, 3 * (steps[steps.length >> 1] || 1));
  const out = new Float32Array(grid.n).fill(NaN);
  let j = 0;
  for (let k = 0; k < grid.n; k++) {
    const w = grid.from + k * grid.step;
    while (j < wl.length - 2 && wl[j + 1] <= w) j++;
    const a = wl[j], b = wl[j + 1];
    if (w < a - 1e-6 || w > b + 1e-6) continue;
    if (Math.abs(w - a) < 1e-6) out[k] = value[j];
    else if (Math.abs(w - b) < 1e-6) out[k] = value[j + 1];
    else if (b - a <= bridge) out[k] = value[j] + ((w - a) / (b - a)) * (value[j + 1] - value[j]);
  }
  return out;
}

// The readings of a table. opts: rows layout { hole, depth, from, to } column indices (-1 = none); columns layout { list: readSampleList() } or
// { holeId, fromNames: true }. holes: the project's collars (or their ids). every: 2 keeps every second reading. feet: the depths are in feet.
// -> { grid, scale, readings: [{ hole, at, to, v }], left: { noHole, noDepth, pastEnd, empty }, unknown: [ids without a collar] }
export function readReadings(table, opts, holes, { every = 1, feet = false } = {}) {
  const known = new Map((holes || []).map((h) => (typeof h === "object" ? [h.hole_id, Number(h.length)] : [h, NaN])).map(([id, length]) => [String(id).trim().toUpperCase(), { id, length }]));
  const order = table.layout === "rows" ? [...table.wl].sort((a, b) => a.nm - b.nm) : table.wl.map((nm, i) => ({ i, nm })).sort((a, b) => a.nm - b.nm);
  const nm = order.map((w) => w.nm), grid = gridFor(nm);
  const cell = table.layout === "rows" ? (r, c) => numberIn(table.rows[r][c.i]) : (r, c) => numberIn(table.rows[c.i][r + 1]);
  const count = table.layout === "rows" ? table.rows.length : table.names.length;
  // the scale from a spread of up to 200 readings
  const probe = [];
  for (let r = 0; r < count; r += Math.max(1, Math.floor(count / 200))) for (const c of order) probe.push(cell(r, c));
  const scale = scaleOf(probe);
  const readings = [], left = { noHole: 0, noDepth: 0, pastEnd: 0, empty: 0 }, unknown = new Set();
  for (let r = 0; r < count; r += every) {
    let id = "", at = NaN, to = null;
    if (table.layout === "rows") {
      const row = table.rows[r];
      id = String(row[opts.hole] ?? "").trim();
      if (opts.from >= 0) { at = numberIn(row[opts.from]); const end = opts.to >= 0 ? numberIn(row[opts.to]) : NaN; if (end > at) to = end; }
      if (!Number.isFinite(at) && opts.depth >= 0) at = numberIn(row[opts.depth]);
    } else if (opts.fromNames) { id = String(opts.holeId ?? ""); at = depthInName(table.names[r]) ?? NaN; } else {
      const m = opts.list?.get(String(table.names[r]).trim().toLowerCase());
      if (m) ({ hole: id, at, to } = m);
    }
    if (feet) { at = metres6(at * FEET); if (to != null) to = metres6(to * FEET); }
    const found = known.get(id.toUpperCase()), hole = found?.id;
    if (!found) { left.noHole++; if (id) unknown.add(id); continue; }
    if (!(at >= 0)) { left.noDepth++; continue; }
    if (found.length > 0 && at > found.length + 0.05) { left.pastEnd++; continue; }
    const raw = order.map((c) => { const v = cell(r, c) / scale; return v >= 0 && v <= 2 ? v : NaN; }); // a blank, a negative or a no-data code is a gap
    const v = onGrid(nm, raw, grid);
    if (!v.some(Number.isFinite)) { left.empty++; continue; }
    readings.push({ hole, at, to, v });
  }
  return { grid, scale, readings, left, unknown: [...unknown] };
}
