// TASKS.csv #4686 (audit GS-59) — the compact forms in a project file state their counts. Where a count does not match the data beside it,
// decoding made blank assays, NaN cells, a bad triangle or a terrain out of step, and said nothing. Checked on the stored form, before
// anything is decoded; a field that fails is handed on as `false`, which no field accepts, so it is left empty and named (#1262 / #4645)
// while the file itself is as it was. Loaded on use (#476).
import { b64ToBytes } from "./base64.js";

const size = (b64) => (typeof b64 === "string" ? (b64.length / 4) * 3 - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0) : -1);
const list = (v) => (Array.isArray(v) ? v : []);
// one column of a table: a comma-joined string (or, an older form, an array) of one entry per row
const perRow = (s, n) => {
  if (Array.isArray(s)) return s.length === n;
  if (typeof s !== "string") return false;
  let commas = 0;
  for (let i = s.indexOf(","); i >= 0; i = s.indexOf(",", i + 1)) commas++;
  return commas === Math.max(0, n - 1);
};
const columns = (cols, n) => Object.values(cols || {}).every((c) => perRow(c?.n ?? c?.c, n));
const table = (t) => !t?.__compactTable || (Number.isInteger(t.n) && t.n >= 0 && columns(t.cols, t.n) && (!t.nested || (perRow(t.nested.has?.n ?? t.nested.has?.c, t.n) && columns(t.nested.cols, t.n))));
const points = (p) => !p?.__compactRows || (Object.values(p.cols || {}).every((b) => size(b) === p.n * 4) && Object.values(p.dec || {}).every((c) => size(c?.b64) === p.n * 4) && Object.values(p.cols64 || {}).every((b) => size(b) === p.n * 8) && Object.values(p.text || {}).every((t) => t?.codes?.length === p.n));
const cells = (m) => {
  const c = m?.compactCells;
  if (!c) return true;
  const bits = (b) => b === undefined || size(b) === (c.n + 7) >> 3;
  return Number.isInteger(c.n) && c.n >= 0 && (c.keys || Object.keys(c.cols || {})).every((k) => {
    const col = c.cols?.[k];
    return !!col && (!!col.same || (size(col.b64) === c.n * (col.f64 ? 8 : 4) && bits(col.has) && bits(col.nul)));
  });
};
// the varints of a mesh stream (lib/compactSurfaces.js): exactly `count` of them, and for the indices every running value a vertex
function stream(b64, count, limit) {
  if (typeof b64 !== "string") return false;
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
const mesh = (s) => !s?.compactMesh || (stream(s.compactMesh.dv, s.compactMesh.n * 3) && stream(s.compactMesh.di, s.compactMesh.ni, s.compactMesh.n));
const terrain = (t) => {
  if (!t || !(t.gridW > 0 && t.gridH > 0)) return true;
  const n = t.gridW * t.gridH, length = (v) => (Array.isArray(v) || ArrayBuffer.isView(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : -1); // #5320: an old file has {"0":…}
  const have = t.elevationsF32 !== undefined ? size(t.elevationsF32) / 4 : length(t.elevations);
  // #5548 — a mask cut short would let filled cells pass as ground (a GeoTIFF export)
  const mask = t.noDataMask;
  return have === n && (!mask || (typeof mask === "string" ? size(mask) : length(mask)) >= (n + 7) >> 3);
};

const CHECKS = {
  assays: table, survey: table, surfaceSamples: table,
  layers: (v) => Object.values(v || {}).every((x) => table(x) && points(x)),
  customLayers: (v) => list(v).every((l) => table(l?.rows)),
  voxelModels: (v) => list(v).every(cells),
  generatedSurfaces: (v) => list(v).every(mesh),
  terrain,
};
// -> the payload itself when every count holds, else a copy of it with the failing fields set to false
export function withoutBadCounts(data) {
  let out = data;
  for (const [key, holds] of Object.entries(CHECKS)) if (data?.[key] && !holds(data[key])) { if (out === data) out = { ...data }; out[key] = false; }
  return out;
}
