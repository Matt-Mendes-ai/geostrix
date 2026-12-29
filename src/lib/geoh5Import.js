// TASKS.csv #1993 — a .geoh5 file's objects as GeoStrix project objects: lib/geoh5.js reads it into OMF's element shapes and lib/omfImport.js's
// conversion makes the point / line / surface objects and the block models (cell budget, crop, colours), so both formats behave alike.
// Loaded on demand (the Geophysics tab's import), with h5wasm behind it.
import { parseGeoh5 } from "./geoh5.js";
import { elementsToProjectObjects, noteUnit } from "./omfImport.js";
import { t as tr } from "./i18n.js";
import { isElementColumn } from "./geochemColumns.js"; // TASKS.csv #3480
import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #5682
import { headerUnit } from "./assayCells.js"; // TASKS.csv #5688
import { DIP_MARK_COL, DIP_MARK } from "./dipSign.js"; // TASKS.csv #5739
import { LAYER_META } from "./layers.js"; // TASKS.csv #6025
import { LIMIT } from "./detectionLimit.js"; // TASKS.csv #6027

export async function geoh5ToProjectObjects(arrayBuffer, maxCells, opts = {}) {
  const ws = await parseGeoh5(arrayBuffer);
  const res = elementsToProjectObjects(ws.elements, maxCells, opts, "geoh5");
  const grids = ws.elements.filter((e) => e.grid2d && e.attributes?.length).map((e) => e.name);
  if (grids.length) res.notes.push(tr("2D grids ({names}) are block models one cell thick.", { names: grids.join(", ") }));
  noteUnit(res.notes, ws.distanceUnit);
  res.notes.push(tr("A geoh5 file carries no coordinate system: the project's is taken."));
  // TASKS.csv #1993 step 1b — the drillholes as plain tables, for the 3D View's own import (its queue, its mapping dialogs and checks)
  const holes = ws.elements.filter((e) => e.kind === "drillhole");
  return { ...res, version: ws.version, drillholes: holes.length, surveyStations: holes.reduce((n, h) => n + (h.surveys?.length || 0), 0), drillholeTables: holes.length ? drillholeTables(holes, opts.baseName || "geoh5", ws.fromGeoStrix) : [] };
}

// CSV text (a comma, a quote or a line break in a cell is quoted; a blank / NaN is empty)
const cell = (v) => { if (v == null || (typeof v === "number" && !Number.isFinite(v))) return ""; const s = String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (head, rows) => [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const safeName = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "data";
// TASKS.csv #1993 step 1b — the holes -> [{ name, text }]: <base>_collars.csv (hole_id, x, y, z, azimuth, dip, depth), <base>_surveys.csv, one table of the
// numeric interval values (an assay or numeric-log table), one per text / code interval entry (a lithology, alteration ... log, named after it so the
// import guesses its layer), one of the point values. Dips are written as the file has them (negative down): the import's sign check reads the convention.
export function drillholeTables(holes, base = "geoh5", own = false) {
  const b = safeName(base), out = [];
  // #5739 — a file GeoStrix wrote states its dip convention, as our tables do
  const markHead = own ? [DIP_MARK_COL] : [], mark = own ? [DIP_MARK] : [];
  const depthOf = (h) => [h.endOfHole, ...(h.surveys || []).map((s) => s[0]), ...(h.intervals?.to || []), ...(h.points?.depth || [])].filter(Number.isFinite).reduce((m, v) => (v > m ? v : m), -Infinity); // End of hole, else the deepest station, interval or reading
  // TASKS.csv #6030 — a file GeoStrix wrote says a hole's recorded length, or that there is none
  const lengthOf = (h) => { const v = own ? h.endOfHole : depthOf(h); return Number.isFinite(v) ? v : ""; };
  out.push({ name: `${b}_collars.csv`, text: csv(["hole_id", "x", "y", "z", "azimuth", "dip", "depth", ...markHead], holes.map((h) => {
    const s0 = h.surveys?.[0];
    return [h.name, h.collar[0], h.collar[1], h.collar[2], Number.isFinite(h.azimuth) ? h.azimuth : s0?.[1], Number.isFinite(h.dip) ? h.dip : s0?.[2], lengthOf(h), ...mark];
  })) });
  const st = holes.flatMap((h) => (h.surveys || []).map((s) => [h.name, s[0], s[1], s[2], ...mark]));
  if (st.length) out.push({ name: `${b}_surveys.csv`, text: csv(["hole_id", "depth", "azimuth", "dip", ...markHead], st) });
  const kinds = (sec, numeric) => { const names = new Set(); for (const h of holes) for (const [k, v] of Object.entries(h[sec]?.columns || {})) if ((v instanceof Float64Array) === numeric) names.add(k); return [...names]; };
  // TASKS.csv #1993 step 1b — interval sets: one table per FROM / TO set when a hole has more than one (named by its first data names), the code columns
  // apart so the import guesses their layer; one set: <base>_interval_values.csv and a table per code column, as before
  // TASKS.csv #6027 — in a file GeoStrix wrote a log keeps its FROM / TO suffix in every hole: its holes are one table though one of them has a column more (a limit, a sample type)
  const sets = [], sig = (s) => Object.keys(s.columns).sort().join("|");
  const sameLog = (g, s) => own && s.suffix != null && g.suffix === s.suffix && Object.keys(s.columns).some((k) => k !== "past_eoh" && g.names.includes(k));
  for (const h of holes) for (const s of h.intervalSets || (h.intervals ? [h.intervals] : [])) {
    let g = sets.find((x) => x.sig === sig(s) || sameLog(x, s));
    if (!g) sets.push((g = { sig: sig(s), suffix: s.suffix, names: [], parts: [] }));
    for (const k of Object.keys(s.columns)) if (!g.names.includes(k)) g.names.push(k);
    g.parts.push({ h, s });
  }
  const multi = holes.some((h) => (h.intervalSets || []).length > 1);
  sets.forEach((g, gi) => {
    const flag = (k) => own && k === "past_eoh"; // #6030 — our own mark, worked out from the recorded length: not a log of the project
    const isNum = (k) => g.parts.some(({ s }) => s.columns[k] instanceof Float64Array), num = g.names.filter(isNum);
    // #6027 — a limit is written in its element's own column, "<0.5", where the import reads it
    const limitOf = (k) => own && k.endsWith(LIMIT) && isNum(k.slice(0, -LIMIT.length)), value = (s, k, i) => (own && s.columns[k + LIMIT]?.[i]) || s.columns[k]?.[i];
    // TASKS.csv #5682 — a sample number stays in the table of its results, whether the file holds it as text or as a number
    // #6028 — and its type and parent sample
    const ids = num.length ? g.names.filter((k) => !isNum(k) && (isIdentifierHeader(k) || /^(sample_type|parent_id)$/i.test(k))) : [], codes = g.names.filter((k) => !isNum(k) && !ids.includes(k) && !limitOf(k) && !flag(k)), cols = [...ids, ...num];
    // TASKS.csv #5688 — an element whose unit is only in the file's unit field: said in the header, where the assay import reads it
    const head = (k) => { const u = isElementColumn(k) && !headerUnit(k) && g.parts.map(({ s }) => s.units?.[k]).find(Boolean); return u && headerUnit(`${k}_${u}`) ? `${k}_${u}` : k; };
    // TASKS.csv #3480 — a numeric table whose columns read as elements (Cu_ppm, Au) is named *_assays: the import's own check (a name with "assay" beside from / to) then
    // sends it to Geochem's assay dialog, where a lone element column was guessed as a Lithology layer
    const assays = num.some((k) => isElementColumn(k));
    const tag = assays ? (multi ? `assays_${gi + 1}` : "assays") : multi ? `intervals_${gi + 1}_${safeName(num.slice(0, 2).join("_")).slice(0, 40)}` : "interval_values";
    if (num.length) out.push({ name: `${b}_${tag}.csv`, text: csv(["hole_id", "from", "to", ...cols.map(head)], g.parts.flatMap(({ h, s }) => s.from.map((f, i) => [h.name, f, s.to[i], ...cols.map((k) => value(s, k, i))]))) });
    for (const k of codes) out.push({ name: multi ? `${b}_intervals_${gi + 1}_${safeName(k)}.csv` : `${b}_${safeName(k)}.csv` /* multi: a code column of two sets would share a name */, text: csv(["hole_id", "from", "to", k], g.parts.flatMap(({ h, s }) => s.from.map((f, i) => [h.name, f, s.to[i], s.columns[k]?.[i]]).filter((r) => r[3] !== "" && r[3] != null))) });
  });
  const ptN = [...kinds("points", true), ...kinds("points", false)].filter((k) => !(own && k === "reading_past_eoh")); // #6030
  const rows = holes.flatMap((h) => (h.points ? h.points.depth.map((d, i) => ({ head: [h.name, d], at: (k) => h.points.columns[k]?.[i] })) : []));
  // TASKS.csv #6025 — in a file GeoStrix wrote each reading is of one log: a table per log, as the import takes one log a table (structures and mag. susc. in one table came back as one of them)
  const logs = own ? readingLogs(rows, holes) : new Map();
  if (logs.size > 1) for (const [log, list] of logs) { const cols = ptN.filter((k) => list.some((r) => !none(r.at(k)))); out.push({ name: `${b}_readings_${safeName(log)}.csv`, text: csv(["hole_id", "depth", ...cols], list.map((r) => [...r.head, ...cols.map(r.at)])) }); }
  else if (ptN.length) out.push({ name: `${b}_points.csv`, text: csv(["hole_id", "depth", ...ptN], rows.map((r) => [...r.head, ...ptN.map(r.at)])) });
  return out;
}
// the readings by log: a built-in log is known by its value's column; a custom layer's value comes before its other fields, so it is the first column the built-in logs do not have
const none = (v) => v == null || v === "" || Number.isNaN(v);
function readingLogs(rows, holes) {
  const names = [...new Set(holes.flatMap((h) => Object.keys(h.points?.columns || {})))], built = names.filter((n) => Object.values(LAYER_META).some((m) => m.label === n)), logs = new Map(), theirs = new Set(), custom = [];
  const add = (log, r) => (logs.get(log) || logs.set(log, []).get(log)).push(r);
  for (const r of rows) { const log = built.find((k) => !none(r.at(k))); if (!log) { custom.push(r); continue; } add(log, r); for (const k of names) if (!none(r.at(k))) theirs.add(k); }
  for (const r of custom) { const has = names.filter((k) => !none(r.at(k))); add(has.find((k) => !theirs.has(k)) || has[0], r); }
  return logs;
}
