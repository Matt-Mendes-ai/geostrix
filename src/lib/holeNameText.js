// TASKS.csv #5644 — a hole name that is a number in one table and text in another matched nothing (domains, surveys, caps, variogram pairs), and
// QA/QC by name threw on it. GeoStrix's imports and saves make text, so only a file written elsewhere holds numbers: then every hole name in it is
// made text as it comes in, before anything is built from it (opening a file, reading a recovery copy). 1 and "001" stay two holes.
// Part of lib/saveLazy.js: off the startup graph.
import { expandTable } from "./compactTable.js";

const HOLE_KEY = /^hole_?ids?$/i; // hole_id, holeId, holeIds
const isNumber = (v) => typeof v === "number";
// a file's packed table (lib/compactTable.js) whose hole column is a run of numbers, or a list of values holding one
const numberedPacked = (t) => { const c = t?.__compactTable ? t.cols?.hole_id : null; return !!c && (c.n !== undefined || !!c.d?.some(isNumber)); };
const numberedRows = (v) => numberedPacked(v) || (Array.isArray(v) && v.some((r) => isNumber(r?.hole_id)));

function asText(v, named) { // named: under a key that holds hole names. -> v itself when nothing in it changed
  if (isNumber(v)) return named ? String(v) : v;
  if (!v || typeof v !== "object") return v;
  if (numberedPacked(v)) return asText(expandTable(v), named); // read as rows, which every table field takes
  if (Array.isArray(v)) {
    if (!named && isNumber(v[0])) return v; // a run of numbers (a grid, a mesh)
    let changed = false;
    const out = v.map((x) => { const y = asText(x, named); if (y !== x) changed = true; return y; });
    return changed ? out : v;
  }
  let out = v;
  for (const k in v) { const y = asText(v[k], HOLE_KEY.test(k)); if (y !== v[k]) { if (out === v) out = { ...v }; out[k] = y; } }
  return out;
}

// a project as its file holds it -> the same object when its drill tables hold text names only (one look at them), else a copy with every hole name as text
export function holeNamesAsText(data) {
  const tables = [data?.collars, data?.survey, data?.assays, data?.surfaceSamples, ...Object.values(data?.layers || {}), ...(Array.isArray(data?.customLayers) ? data.customLayers.map((l) => l?.rows) : [])];
  return tables.some(numberedRows) ? asText(data, false) : data;
}
