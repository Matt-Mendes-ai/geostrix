// TASKS.csv #5516 — the rock units an imported block model's file holds beside its grade (a LITH or DOMAIN column of names, a ROCK column of codes), kept with the
// model for the gravity / magnetic forward model (lib/geologyForward.js). Pure. The importers (blockModelCsv.js, omf.js) call keepUnits; a file with no such
// column gets nothing, so its model is what it always was.
//
// shown: the column whose units a model of units draws (a file with no grade).
// model.rockUnits: { columns: [{ name, n: different values, blank: blocks without one, kind: "text" | "codes", units: [names], ids: base64, a byte a block, 0 = none }],
//   n: blocks, cells: how many of them are the model's own cells (all of them, in order, or none), at: the place and size of the others, coverage? }
//   A column that holds no units is { name, n } (n: how many different values), so the pane can say why. rotated: true on a turned grid: no ids, its boxes are not where the blocks are.
// The others are blocks the drawn model leaves out, for they have no grade or an air value: waste, which has a rock unit all the same.
import { bytesToB64, b64ToBytes, f32ToB64, b64ToF32 } from "./base64.js";
import { NO_DATA_TEXT, num } from "./layersImport.js";
import { t as tr } from "./i18n.js";

export const MAX_UNITS = 50; // more different values than this is a measurement (or a name per block), not rock units
// of a file with no grade, over the cell budget
export function mergedMessage(max) { const note = tr("Over {n} blocks: merged by the unit with most volume.", { n: max.toLocaleString() }); return note; }
const AXES = ["x", "y", "z", "dx", "dy", "dz"];

// one column of a file -> { name, n, kind?, units?, ids? }, or null when it is empty. get(i): the value of block i as the file has it
export function scanColumn(name, count, get) {
  const seen = new Set();
  let text = false;
  const at = (i) => { const v = get(i); if (v == null) return null; if (typeof v === "string") { const s = v.trim(); return NO_DATA_TEXT.has(s.toLowerCase()) ? null : s; } return Number.isNaN(num(v)) ? null : v; };
  for (let i = 0; i < count; i++) { const v = at(i); if (v === null) continue; if (typeof v === "string") text = true; seen.add(v); }
  if (!seen.size) return null;
  const names = text ? new Set([...seen].map(String)) : seen; // "10" and 10 in one column are one name
  if (names.size > MAX_UNITS || (!text && [...names].some((v) => !Number.isInteger(v)))) return { name, n: names.size };
  const units = text ? [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [...names].sort((a, b) => a - b).map(String);
  const no = new Map(units.map((u, i) => [u, i + 1])), ids = new Uint8Array(count);
  for (let i = 0; i < count; i++) { const v = at(i); if (v !== null) ids[i] = no.get(String(v)); }
  return { name, n: names.size, kind: text ? "text" : "codes", units, ids };
}
export const isUnitColumn = (c) => !!c?.units;
// A file with nothing BUT rock units is a model of units (Matt's yes, 2026-12-28). Codes are taken so only where the column's name says it: 0 to 50 in whole numbers may as
// well be a grade. numbers: the columns that hold numbers. -> the unit columns, the likeliest first; [] when any column measures something
const ROCK_NAME = /code|codigo|(^|[^a-z])(lith|rock|geol|domain|unit|strat|formation|zone|zona|material|type|tipo|alter|(dom|fm|alt)(?![a-z]))/i;
export const namesRock = (names) => names.every((n) => ROCK_NAME.test(n));
export function onlyUnits(columns, numbers) {
  const all = columns.filter(Boolean), of = new Set(numbers), units = all.filter(isUnitColumn);
  if (!units.length || !namesRock([...of]) || all.some((c) => of.has(c.name) && !isUnitColumn(c))) return [];
  return [...units].sort((a, b) => /lith|rock|geol/i.test(b.name) - /lith|rock|geol/i.test(a.name));
}

// the unit with most of the volume, never a mean: what each merged block is. votes(add): calls add(merged block, unit id, volume); "no unit" is counted as one of them
export function mostVolume(merged, units, votes) {
  const best = new Uint8Array(merged), top = new Float64Array(merged), rest = new Map(); // rest: merged block -> volume by unit, only where more than one meets
  const first = new Int16Array(merged).fill(-1), sum = new Float64Array(merged);
  votes((k, id, w) => {
    if (!(w > 0)) return;
    if (first[k] < 0) first[k] = id;
    if (first[k] === id) { sum[k] += w; return; }
    let r = rest.get(k); if (!r) rest.set(k, (r = new Float64Array(units + 1)));
    r[id] += w;
  });
  for (let k = 0; k < merged; k++) {
    if (first[k] < 0) continue;
    best[k] = first[k]; top[k] = sum[k];
    const r = rest.get(k);
    if (r) for (let id = 0; id <= units; id++) if (r[id] > top[k] * (1 + 1e-9) || (r[id] > 0 && r[id] >= top[k] * (1 - 1e-9) && (best[k] === 0 || (id && id < best[k])))) { best[k] = id; top[k] = r[id]; } // the same volume: a unit before none, then the first
  }
  return best;
}

const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
const packed = (values, base) => (values.every((v) => v === values[0]) ? { base: values[0] } : { base, b64: f32ToB64(values.map((v) => v - base)) });
// blocks: [{ x, y, z, dx, dy, dz, coverage? }]; columns: scanColumn's, over those blocks; cells: the model's own -> model.rockUnits, or null with no unit column
export function keepUnits(blocks, columns, cells) {
  columns = columns.filter(Boolean);
  if (!columns.some(isUnitColumn) || !blocks.length) return null;
  // the model's cells are these blocks, some left out: found by walking both lists once, for both are in the file's order
  let order = null, others = blocks;
  if (cells.length && cells.length <= blocks.length) {
    const own = [], left = [];
    let j = 0;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i], c = cells[j];
      if (c && AXES.every((k) => near(b[k], c[k]))) { own.push(i); j++; } else left.push(i);
    }
    if (j === cells.length) { order = own.concat(left); others = left.map((i) => blocks[i]); }
  }
  const sorted = order ? order.map((i) => blocks[i]) : blocks;
  const own = order ? cells.length : 0, share = (b) => b.coverage ?? 1;
  const part = sorted.some((b, i) => share(b) < 1 && !(i < own && near(cells[i].coverage ?? 1, share(b))));
  return {
    columns: columns.map((c) => {
      if (!isUnitColumn(c)) return c;
      const ids = order ? Uint8Array.from(order, (i) => c.ids[i]) : c.ids;
      return { ...c, blank: ids.reduce((n, id) => n + (id === 0), 0), ids: bytesToB64(ids) };
    }),
    n: blocks.length, cells: own,
    ...(others.length ? { at: Object.fromEntries(AXES.map((k) => [k, packed(others.map((b) => b[k]), k.length === 1 ? others[0][k] : 0)])) } : {}),
    ...(part ? { coverage: f32ToB64(sorted.map(share)) } : {}),
  };
}

// -> the blocks as cells whose value is the unit's number (0: none), with their names: what geologyForward.js takes. null when the column holds no units, or the
// model's cells are no longer those it was imported with
export function unitBlocks(model, name) {
  const r = model?.rockUnits, c = r?.columns.find((q) => q.name === name);
  if (!isUnitColumn(c) || !c.ids || (r.cells && r.cells !== model.cells.length)) return null;
  const ids = b64ToBytes(c.ids), share = r.coverage ? b64ToF32(r.coverage) : null;
  const read = r.at && Object.fromEntries(AXES.map((k) => { const { base, b64 } = r.at[k], v = b64 && b64ToF32(b64); return [k, v ? (i) => v[i] + base : () => base]; }));
  const cells = Array.from({ length: r.n }, (_, i) => {
    const m = i < r.cells ? model.cells[i] : null, out = { value: ids[i] };
    for (const k of AXES) out[k] = m ? m[k] : read[k](i - r.cells);
    const s = share ? share[i] : m?.coverage;
    if (s != null && s < 1) out.coverage = s;
    return out;
  });
  return { id: model.id, name: model.name, column: name, cells, valueLabels: Object.fromEntries(c.units.map((u, i) => [i + 1, u])) };
}

// the project moved to another coordinate system: the blocks the model itself does not hold move with it (projectReproject.js). k: metres to its unit in plan
export function moveUnits(r, xy, k = 1) {
  if (!r?.at) return r;
  const n = r.n - r.cells, col = (a) => { const v = r.at[a].b64 && b64ToF32(r.at[a].b64); return (i) => (v ? v[i] : 0) + r.at[a].base; }, X = col("x"), Y = col("y");
  const pts = Array.from({ length: n }, (_, i) => xy(X(i), Y(i)));
  const size = (a) => ({ ...r.at[a], base: r.at[a].base * k, ...(r.at[a].b64 ? { b64: f32ToB64(b64ToF32(r.at[a].b64).map((v) => v * k)) } : {}) });
  return { ...r, at: { ...r.at, x: packed(pts.map((p) => p[0]), pts[0][0]), y: packed(pts.map((p) => p[1]), pts[0][1]), ...(k === 1 ? {} : { dx: size("dx"), dy: size("dy") }) } };
}
