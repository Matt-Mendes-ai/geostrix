// TASKS.csv #4686 (audit GS-59) — the compact forms in a project file state their counts. Where a count does not match the data beside it,
// decoding made blank assays, NaN cells, a bad triangle or a terrain out of step, and said nothing. Checked on the stored form, before
// anything is decoded; what fails is left out and named (#1262 / #4645) while the file itself is as it was. Loaded on use (#476).
import { b64ToBytes } from "./base64.js";
import { b64Size as size, pictureHolds, pagePictures } from "./storedPictures.js";

const finite = Number.isFinite, whole = (v) => Number.isInteger(v) && v >= 0;

// TASKS.csv #6004 — the contents too, in the same single pass: a column of n comma-joined numbers. parseNumberList (compactTable.js) reads "1e" as 1 and "-" as 0, and what Number() cannot
// read as a blank. The forms String() writes go by the table; a rarer one (".5", "1E5", "+5", a very long one) is asked of Number(), which is what reads it. Empty = absent
const KIND = new Uint8Array(128); // 0 other, 1 digit, 2 "-", 3 ".", 4 "e", 5 "+"
for (let c = 48; c < 58; c++) KIND[c] = 1;
KIND[45] = 2; KIND[46] = 3; KIND[101] = 4; KIND[43] = 5;
// states: 0 start, 1 "-", 2 whole digits, 3 ".", 4 decimals, 5 "e", 6 its sign, 7 one digit of it, 8 two, 9 a rarer form
const NEXT = new Uint8Array(80).fill(9), ENDS = [1, 0, 1, 0, 1, 0, 0, 1, 1, 0];
for (const [from, kind, to] of [[0, 1, 2], [0, 2, 1], [1, 1, 2], [2, 1, 2], [2, 3, 3], [2, 4, 5], [3, 1, 4], [4, 1, 4], [4, 4, 5], [5, 1, 7], [5, 2, 6], [5, 5, 6], [6, 1, 7], [7, 1, 8]]) NEXT[from * 8 + kind] = to;
const readable = (t) => t.trim() !== "" && finite(Number(t));
function numbersHold(s, n) {
  let commas = 0, start = 0, st = 0;
  for (let i = 0, L = s.length; i < L; i++) {
    const c = s.charCodeAt(i);
    if (c >= 48 && c <= 57 && (st === 2 || st === 4)) continue; // most of it: a digit after a digit
    if (c !== 44) { st = NEXT[st * 8 + (c < 128 ? KIND[c] : 0)]; continue; }
    if ((!ENDS[st] || i - start > 40) && !readable(s.slice(start, i))) return false;
    commas++; start = i + 1; st = 0;
  }
  return commas === Math.max(0, n - 1) && ((ENDS[st] && s.length - start <= 40) || readable(s.slice(start)));
}
// ... or of n codes into a dictionary of `words` entries (-1 or empty = absent)
const inDict = (v, words) => Number.isInteger(v) && v >= -1 && v < words;
function codesHold(s, n, words) {
  let commas = 0, start = 0, v = 0, minus = false, plain = true;
  const holds = (i) => (plain && !(minus && i === start + 1) ? (minus ? v <= 1 : i === start || v < words) : readable(s.slice(start, i)) && inDict(Number(s.slice(start, i)), words));
  for (let i = 0, L = s.length; i < L; i++) {
    const c = s.charCodeAt(i);
    if (c >= 48 && c <= 57) v = v * 10 + c - 48;
    else if (c === 44) { if (!holds(i)) return false; commas++; start = i + 1; v = 0; minus = false; plain = true; }
    else if (c === 45 && i === start) minus = true;
    else plain = false;
  }
  return holds(s.length) && commas === Math.max(0, n - 1);
}
// one column of a table: { n: "1,,2" } or { d: dictionary, c: "0,-1" } (an older form: a list of codes)
const columnHolds = (c, n) => {
  if (typeof c?.n === "string") return numbersHold(c.n, n);
  if (!Array.isArray(c?.d)) return false;
  if (typeof c.c === "string") return codesHold(c.c, n, c.d.length);
  return Array.isArray(c.c) && c.c.length === n && c.c.every((v) => v === "" || (v !== null && inDict(Number(v), c.d.length)));
};
// Each check -> null when all holds, else the columns that do not ([]: the whole of it, as with a wrong count, where every column that has one is off)
const verdict = (all, holds) => { const bad = all.filter(([, c]) => !holds(c)); return !bad.length ? null : bad.length === all.filter(([, c]) => !c?.same).length ? [] : bad.map(([name]) => name); };
const table = (t) => {
  if (!t?.__compactTable) return null;
  if (!whole(t.n) || !t.cols || (t.nested && !t.nested.cols)) return [];
  const own = Object.entries(t.cols);
  return verdict(t.nested ? [...own, ["values", t.nested.has], ...Object.entries(t.nested.cols)] : own, (c) => columnHolds(c, t.n));
};
const points = (p) => {
  if (!p?.__compactRows) return null;
  if (!whole(p.n) || !p.cols || !p.text) return [];
  const start = { x: p.base?.[0], y: p.base?.[1] }, at = (k) => !(k in start) || start[k] === null || finite(start[k]); // x and y are offsets; null: an infinite one, as JSON writes it
  return verdict([
    ...Object.entries(p.cols).map(([k, b]) => [k, () => size(b) === p.n * 4 && at(k)]),
    ...Object.entries(p.dec || {}).map(([k, c]) => [k, () => size(c?.b64) === p.n * 4 && whole(c.d) && finite(c.o)]),
    ...Object.entries(p.cols64 || {}).map(([k, b]) => [k, () => size(b) === p.n * 8]),
    ...(p.fid64 == null ? [] : [["fid", () => size(p.fid64) === p.n * 8]]),
    ...Object.entries(p.text).map(([k, t]) => [k, () => Array.isArray(t?.dict) && Array.isArray(t.codes) && t.codes.length === p.n && t.codes.every((v) => inDict(v, t.dict.length))]),
  ], (holds) => holds());
};
const bitOn = (bytes, i) => !!bytes && ((bytes[i >> 3] >> (i & 7)) & 1) === 1;
const cells = (m) => {
  const c = m?.compactCells;
  if (!c) return null;
  if (!whole(c.n) || !c.cols || (c.keys && !Array.isArray(c.keys))) return [];
  const bits = (b) => b === undefined || size(b) === (c.n + 7) >> 3;
  return verdict((c.keys || Object.keys(c.cols)).map((k) => [k, c.cols[k]]), (col) => {
    if (!col) return false;
    const number = !col.dict && !col.bool;
    if (number && col.base !== null && !finite(col.base)) return false; // null: JSON's word for a NaN, read as 0 since the first version
    if (col.same) return true;
    if (size(col.b64) !== c.n * (col.f64 ? 8 : 4) || !bits(col.has) || !bits(col.nul)) return false;
    if (number) return true;
    if (col.dict && !Array.isArray(col.dict)) return false;
    // a word's place in the dictionary, or 0 / 1; a block marked as without one may hold anything
    const buf = b64ToBytes(col.b64).buffer, v = col.f64 ? new Float64Array(buf) : new Float32Array(buf), top = col.dict ? col.dict.length : 2;
    const has = col.has && b64ToBytes(col.has), nul = col.nul && b64ToBytes(col.nul);
    for (let i = 0; i < c.n; i++) if (!(Number.isInteger(v[i]) && v[i] >= 0 && v[i] < top) && !(has && !bitOn(has, i)) && !bitOn(nul, i)) return false;
    return true;
  });
};
// TASKS.csv #6036 — what else a model keeps packed, each a part of its own: the model stays without it, for its blocks are sound. Cut, the readings lost residuals with no word, or their card, the
// electrodes and a change of coordinate system threw.
const floats = (b64, n, holds) => size(b64) === n * 4 && (!holds || new Float32Array(b64ToBytes(b64).buffer).every(holds));
const INTS = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }; // each is stored one higher: 0 is none (lib/dcip3dReadings.js)
const ints = (c, n, low, top) => !!INTS[c?.bytes] && size(c.b64) === n * c.bytes && (top === undefined || new INTS[c.bytes](b64ToBytes(c.b64).buffer).every((v) => v >= low && v <= top));
const places = (base, n) => Array.isArray(base) && base.length === n && base.every(finite);
function readingsHold(r) {
  const { n, base, flag } = r, electrodes = size(r.x) / 4;
  return n > 0 && whole(n) && places(base, 3) && electrodes > 0 && whole(electrodes) && [r.x, r.y, r.z].every((c) => floats(c, electrodes, finite)) && [r.observed, r.predicted].every((c) => floats(c, n, finite))
    && floats(r.error, n, (v) => v > 0 && finite(v)) && ints(r.ends, 4 * n, 0, electrodes) && ints(r.rows, n) && (r.lines == null || (Array.isArray(r.names) && ints(r.lines, n, 1, r.names.length)))
    && (flag == null || (Array.isArray(flag.values) && ints(flag.at, n, 0, flag.values.length)));
}
function stationsHold(s) { // lib/modelExport.js decodeStationData
  const n = size(s.x) / 4;
  return places(s.base, 2) && n >= 0 && floats(s.x, n) && floats(s.y, n) && [s.z, s.observed, s.predicted, s.std, s.outer /* #6084 */].every((c) => c == null || floats(c, n));
}
function unitsHold(u) { // lib/rockUnits.js: a column with no ids holds no units
  if (!whole(u.n) || !whole(u.cells) || u.cells > u.n || !Array.isArray(u.columns)) return false;
  const others = u.n - u.cells, at = (a) => finite(a?.base) && (a.b64 == null || floats(a.b64, others));
  return u.columns.every((c) => c && (c.ids == null || (Array.isArray(c.units) && size(c.ids) === u.n && b64ToBytes(c.ids).every((v) => v <= c.units.length))))
    && (u.at == null ? !others : ["x", "y", "z", "dx", "dy", "dz"].every((k) => at(u.at[k]))) && (u.coverage == null || floats(u.coverage, u.n));
}
const isObject = (v) => !!v && typeof v === "object";
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
// [the part, its name in what is said, does it hold, the item without it (default: the part gone)]
const MODEL_PARTS = [["readings3d", "readings", readingsHold], ["stationData", "stations", stationsHold], ["rockUnits", "rock units", unitsHold]];
// TASKS.csv #6004 — the values a raster keeps beside its picture (lib/raster.js), the solved block of an interpretation (lib/interpretations.js) and the pictures
const column = (v, n) => (typeof v === "string" ? floats(v, n) : Array.isArray(v) ? v.length === n : isObject(v)); // a list or {"0":…}: an old file's
const gridHolds = (g) => whole(g.nx) && whole(g.ny) && g.nx * g.ny > 0 && [g.x0, g.yTop, g.dx, g.dy].every(finite) && column(g.values, g.nx * g.ny);
const extremesHold = (g) => !gridHolds(g) || [g.maxValues, g.minValues].every((v) => v == null || column(v, g.nx * g.ny));
const RASTER_PARTS = [["grid", "values", gridHolds], ["grid", "highest and lowest values", extremesHold, (r) => ({ ...r, grid: without(r.grid, ["maxValues", "minValues"]) })], ["dataUrl", "picture", pictureHolds], ["legendImage", "colour bar", (l) => l.dataUrl == null || pictureHolds(l.dataUrl)]];
// dataUrl0: the picture before a fit at each point (#3929); its corners go with it, or Reset would put the fitted picture there
const IMAGE_PARTS = [["dataUrl", "picture", pictureHolds], ["dataUrl0", "first picture", pictureHolds, (im) => without(im, ["dataUrl0", "corners0", "width0", "height0"])]];
// the runs of ids (packIds): they fill the block, no more and no less
function blockHolds(b) {
  const r = b.resolution, o = b.origin;
  if (!Array.isArray(r) || r.length !== 3 || !r.every(whole) || !places(b.extent, 6) || (o != null && ![o.x, o.y, o.z].every(finite)) || size(b.ids) < 0 || !whole(size(b.ids))) return false;
  const s = b64ToBytes(b.ids);
  let n = 0;
  for (let i = 0; i < s.length;) { let mul = 1; for (i++; ; i++, mul *= 128) { if (i >= s.length) return false; n += (s[i] & 127) * mul; if (s[i] < 128) { i++; break; } } }
  return n > 0 && n === r[0] * r[1] * r[2];
}
const RUN_PARTS = [["block", "block", blockHolds, (r) => ({ ...r, block: null, rerun: true }) /* "Run the model again", as when one can't be moved (#5311) */]];
const partsOff = (m, parts) => parts.filter(([key, , holds]) => m[key] != null && !(isObject(m[key]) || holds === pictureHolds ? holds(m[key]) : false));
// the varints of a mesh stream (lib/compactSurfaces.js): exactly `count` of them, and for the indices every running value a vertex
function stream(b64, count, limit) {
  if (size(b64) < 0) return false;
  const bytes = b64ToBytes(b64);
  let seen = 0, z = 0, mul = 1, value = 0;
  for (let i = 0; i < bytes.length; i++) {
    z += (bytes[i] % 128) * mul; mul *= 128;
    if (bytes[i] >= 128) continue;
    value += z % 2 === 0 ? z / 2 : -(z + 1) / 2;
    if (limit !== undefined && !(value >= 0 && value < limit)) return false;
    seen++; z = 0; mul = 1;
  }
  return seen === count && mul === 1;
}
const mesh = (s) => (!s?.compactMesh || (stream(s.compactMesh.dv, s.compactMesh.n * 3) && stream(s.compactMesh.di, s.compactMesh.ni, s.compactMesh.n)) ? null : []);
const terrain = (t) => {
  if (!t || !(t.gridW > 0 && t.gridH > 0)) return true;
  const n = t.gridW * t.gridH, length = (v) => (Array.isArray(v) || ArrayBuffer.isView(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : -1); // #5320: an old file has {"0":…}
  const have = t.elevationsF32 !== undefined ? size(t.elevationsF32) / 4 : length(t.elevations);
  // #5548 — a mask cut short would let filled cells pass as ground (a GeoTIFF export)
  const mask = t.noDataMask;
  return have === n && (!mask || (typeof mask === "string" ? size(mask) : length(mask)) >= (n + 7) >> 3);
};

// what is said of one that fails: "assays (Au)", "voxelModels (Fe blocks, value)"
const some = (cols) => (cols.length > 3 ? [...cols.slice(0, 3), "…"] : cols);
const words = (field, parts) => (parts.length ? `${field} (${parts.join(", ")})` : field);
const itemName = (x, i) => [x?.name, x?.id].find((v) => typeof v === "string" && v) ?? `no. ${i + 1}`;
// field -> what of it holds; the names of the rest go to `left`. TASKS.csv #6005 — a list one by one: a bad model took every other one with it. The sound ones stay the same objects
const all = (check, empty) => (v, field, left) => { const bad = check(v); return bad ? (left.push(words(field, some(bad))), empty) : v; };
const each = (check) => (v, field, left) => {
  if (!Array.isArray(v)) return v;
  const kept = v.filter((x, i) => { const bad = check(x); return !bad || !left.push(words(field, [itemName(x, i), ...some(bad)])); });
  return kept.length === v.length ? v : kept;
};
// ... and of the kept ones, the parts that do not hold: the item without them, "voxelModels (Resistivity, readings)"
const inParts = (check, parts) => (v, field, left) => {
  if (!Array.isArray(v)) return v;
  const kept = v.map((m, i) => {
    const bad = item(check)(m), off = bad ? [] : partsOff(m, parts);
    if (bad || off.length) left.push(words(field, [itemName(m, i), ...(bad ? some(bad) : off.map(([, word]) => word))]));
    return bad ? null : off.reduce((out, [key, , , rest]) => (rest ? rest(out) : without(out, [key])), m);
  }).filter(Boolean);
  return kept.length === v.length && kept.every((m, i) => m === v[i]) ? v : kept;
};
const item = (check) => (x) => (x && typeof x === "object" ? check(x) : []); // an entry that is no model stopped the open
const pages = (v, field, left) => { const off = pagePictures(v); if (!off) return v; left.push(words(field, [...some(off.names), "picture"])); return off.kept; };
const CHECKS = {
  assays: all(table, []), survey: all(table, []), surfaceSamples: all(table, []),
  layers: (v, field, left) => {
    const kept = Object.entries(v).filter(([k, x]) => { const bad = table(x) || points(x); return !bad || !left.push(words(field, [k, ...some(bad)])); });
    return kept.length === Object.keys(v).length ? v : Object.fromEntries(kept);
  },
  customLayers: each((l) => table(l?.rows)),
  voxelModels: inParts(cells, MODEL_PARTS),
  generatedSurfaces: each(item(mesh)),
  terrain: all((t) => (terrain(t) ? null : []), null),
  rasters: inParts(() => null, RASTER_PARTS), sectionImages: inParts(() => null, IMAGE_PARTS),
  interpretations: (v, field, left) => { const list = inParts(() => null, RUN_PARTS)(v.list, field, left); return list === v.list ? v : { ...v, list }; },
  layoutPages: pages, layoutTemplates: pages,
};
// TASKS.csv #5634 — project.spectra (lib/spectra/sets.js): a set whose id, lists and values do not hold together is left out and named, so nothing
// that reads or edits the spectra meets one. The names go to recordsOnly (lib/projectFields.js) under a symbol key, which no save writes.
const LEFT_OUT = Symbol.for("geostrix.leftOut");
function soundSet(s) {
  if (!s || typeof s.id !== "string" || typeof s.name !== "string" || !finite(s.from) || !(finite(s.step) && s.step > 0) || !(Number.isInteger(s.n) && s.n > 0)) return false;
  const { hole, at, to, data } = s;
  if (![hole, at, to].every(Array.isArray) || at.length !== hole.length || to.length !== hole.length) return false;
  if (!hole.every((h) => typeof h === "string" || finite(h)) || !at.every(finite) || !to.every((v) => v == null || finite(v))) return false;
  const bytes = hole.length * s.n * 2, pad = (3 - (bytes % 3)) % 3;
  return typeof data === "string" && data.length === Math.ceil(bytes / 3) * 4 && data.endsWith("=".repeat(pad)) && !/[^A-Za-z0-9+/]/.test(data.slice(0, data.length - pad));
}
const textHoles = (s) => (s.hole.every((h) => typeof h === "string") ? s : { ...s, hole: s.hole.map(String) }); // as #5644
function soundSpectra(data) {
  const spectra = data?.project?.spectra;
  if (spectra == null) return data;
  const left = [];
  let next;
  if (Array.isArray(spectra.sets)) {
    const sets = spectra.sets.filter((s, i) => soundSet(s) || !left.push(`spectra (${typeof s?.name === "string" ? s.name : `set ${i + 1}`})`)).map(textHoles);
    next = sets.length === spectra.sets.length && sets.every((s, i) => s === spectra.sets[i]) ? spectra : { ...spectra, sets };
  } else left.push("spectra");
  if (next === spectra) return data;
  const { spectra: _, ...project } = data.project;
  return { ...data, project: next ? { ...project, spectra: next } : project, ...(left.length ? { [LEFT_OUT]: left } : {}) };
}
// -> the payload itself when everything holds, else a copy of it with what fails left out and named (and the sound spectra sets only)
export function withoutBadCounts(data) {
  let out = soundSpectra(data);
  for (const [key, sound] of Object.entries(CHECKS)) {
    const left = [], kept = data?.[key] ? sound(data[key], key, left) : null;
    if (left.length) out = { ...out, [key]: kept, [LEFT_OUT]: [...(out[LEFT_OUT] ?? []), ...left] };
  }
  return out;
}
