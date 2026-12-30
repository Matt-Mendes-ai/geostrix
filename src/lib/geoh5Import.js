// TASKS.csv #1993 — a .geoh5 file's objects as GeoStrix project objects: lib/geoh5.js reads it into OMF's element shapes and lib/omfImport.js's
// conversion makes the point / line / surface objects and the block models (cell budget, crop, colours), so both formats behave alike.
// Loaded on demand (the Geophysics tab's import), with h5wasm behind it.
import { parseGeoh5 } from "./geoh5.js";
import { elementsToProjectObjects, noteUnit } from "./omfImport.js";
import { t as tr } from "./i18n.js";
import { isElementColumn, oxideOfHeader, unitBasis } from "./geochemColumns.js"; // TASKS.csv #3480
import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #5682
import { headerUnit } from "./assayCells.js"; // TASKS.csv #5688
import { DIP_MARK_COL, DIP_MARK } from "./dipSign.js"; // TASKS.csv #5739
import { LAYER_META } from "./layers.js"; // TASKS.csv #6025
import { LIMIT } from "./detectionLimit.js"; // TASKS.csv #6027
import { settingsLine } from "./ownTables.js"; // TASKS.csv #6025
import { COLLARS } from "./geoh5Write.js"; // TASKS.csv #6029

export async function geoh5ToProjectObjects(arrayBuffer, maxCells, opts = {}) {
  const ws = await parseGeoh5(arrayBuffer), holes = ws.elements.filter((e) => e.kind === "drillhole");
  // TASKS.csv #6029 — the collars' own columns, which a file GeoStrix wrote has as points: columns of the collar table again
  const own = ws.fromGeoStrix && holes.length ? ws.elements.find((e) => e.kind === "points" && e.name === COLLARS && e.count === holes.length && e.attributes[0]?.name === "hole" && !e.attributes.some((a) => a.name === "end_of_hole_m") /* that one is an OMF's, imported before */) : null;
  const res = elementsToProjectObjects(own ? ws.elements.filter((e) => e !== own) : ws.elements, maxCells, opts, "geoh5");
  const grids = ws.elements.filter((e) => e.grid2d && e.attributes?.length).map((e) => e.name);
  if (grids.length) res.notes.push(tr("2D grids ({names}) are block models one cell thick.", { names: grids.join(", ") }));
  noteUnit(res.notes, ws.distanceUnit);
  res.notes.push(tr("A geoh5 file carries no coordinate system: the project's is taken."));
  // TASKS.csv #1993 step 1b — the drillholes as plain tables, for the 3D View's own import (its queue, its mapping dialogs and checks)
  return { ...res, version: ws.version, drillholes: holes.length, surveyStations: holes.reduce((n, h) => n + (h.surveys?.length || 0), 0), drillholeTables: holes.length ? drillholeTables(holes, opts.baseName || "geoh5", ws.fromGeoStrix, own?.attributes) : [] };
}

// #6029 — 'Au_g/t' -> 'Au'; "Au: NSS; Cu: LNR" -> { Au: "NSS", Cu: "LNR" } (a text may hold a semicolon of its own)
const symbolOf = (k) => oxideOfHeader(k)?.symbol || String(k).split("_")[0];
// TASKS.csv #6029 — "Si_% SiO2", the name GeoStrix gave an element kept as its oxide up to v0.2.49 -> the oxide's own, "SiO2_%", which the import reads as SiO2. No other name looks like it
const oxideName = (k) => { const at = k.indexOf("_"), b = at > 0 ? unitBasis(k.slice(at + 1)) : null; return b?.oxide && b.symbol === k.slice(0, at) ? `${b.oxide}_${b.base}` : null; };
const readNotes = (v) => Object.fromEntries(String(v || "").split(/; (?=[A-Z][A-Za-z0-9]*: )/).map((s) => /^([A-Z][A-Za-z0-9]*): ([^]*)$/.exec(s)).filter(Boolean).map((m) => [m[1], m[2]]));

// CSV text (a comma, a quote or a line break in a cell is quoted; a blank / NaN is empty)
const cell = (v) => { if (v == null || (typeof v === "number" && !Number.isFinite(v))) return ""; const s = String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (head, rows) => [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const safeName = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "data";
// TASKS.csv #1993 step 1b — the holes -> [{ name, text }]: <base>_collars.csv (hole_id, x, y, z, azimuth, dip, depth), <base>_surveys.csv, one table of the
// numeric interval values (an assay or numeric-log table), one per text / code interval entry (a lithology, alteration ... log, named after it so the
// import guesses its layer), one of the point values. Dips are written as the file has them (negative down): the import's sign check reads the convention.
// collarColumns: the collars' own columns, [the hole ids, then a column each] (#6029)
export function drillholeTables(holes, base = "geoh5", own = false, collarColumns = []) {
  const b = safeName(base), out = [];
  // #5739 — a file GeoStrix wrote states its dip convention, as our tables do
  const markHead = own ? [DIP_MARK_COL] : [], mark = own ? [DIP_MARK] : [];
  const depthOf = (h) => [h.endOfHole, ...(h.surveys || []).map((s) => s[0]), ...(h.intervals?.to || []), ...(h.points?.depth || [])].filter(Number.isFinite).reduce((m, v) => (v > m ? v : m), -Infinity); // End of hole, else the deepest station, interval or reading
  // TASKS.csv #6030 — a file GeoStrix wrote says a hole's recorded length, or that there is none
  const lengthOf = (h) => { const v = own ? h.endOfHole : depthOf(h); return Number.isFinite(v) ? v : ""; };
  const [ids, ...more] = collarColumns, rowOf = new Map((ids?.values || []).map((id, i) => [id, i]));
  out.push({ name: `${b}_collars.csv`, text: csv(["hole_id", "x", "y", "z", "azimuth", "dip", more.length ? "length" : "depth" /* the import's first choice for a hole's length: a collar's own 'Total depth' took its place */, ...more.map((c) => c.name), ...markHead], holes.map((h) => {
    const s0 = h.surveys?.[0], i = rowOf.get(h.name);
    return [h.name, h.collar[0], h.collar[1], h.collar[2], Number.isFinite(h.azimuth) ? h.azimuth : s0?.[1], Number.isFinite(h.dip) ? h.dip : s0?.[2], lengthOf(h), ...more.map((c) => c.values[i]), ...mark];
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
  const readings = holes.flatMap((h) => (h.points ? h.points.depth.map((d, i) => ({ hole: h.name, md: d, at: (k) => h.points.columns[k]?.[i] })) : []));
  const logs = own ? new Map() : null; // #6025 — log -> [{ hole, from, to, md, at }], filled by the sets and by the readings, written below
  sets.forEach((g, gi) => {
    const flag = (k) => own && k === "past_eoh"; // #6030 — our own mark, worked out from the recorded length: not a log of the project
    const isNum = (k) => g.parts.some(({ s }) => s.columns[k] instanceof Float64Array), num = g.names.filter(isNum);
    // #6027 — a limit is written in its element's own column, "<0.5", where the import reads it
    const limitOf = (k) => own && k.endsWith(LIMIT) && isNum(k.slice(0, -LIMIT.length)), value = (s, k, i) => (own && (s.columns[k + LIMIT]?.[i] || (first(s, k) && notRead(s, i)[symbolOf(k)]))) || s.columns[k]?.[i];
    // the element's own column (U_ppm), not one of another method's (U_103)
    const first = (s, k) => k === symbolOf(k) || k === `${symbolOf(k)}_${s.units?.[k]}` || (!!oxideOfHeader(k) && oxideName(`${symbolOf(k)}_${s.units?.[k]}`) === k);
    // TASKS.csv #6029 — so is a result that is no number, "Au: NSS; Cu: LNR"; not_read stays as a column when an element of it has none
    const symbols = own && g.names.includes("not_read") ? new Set(num.filter((k) => isElementColumn(k)).map(symbolOf)) : null, notRead = (s, i) => (symbols ? readNotes(s.columns.not_read?.[i]) : {});
    const told = (k) => k === "not_read" && symbols && g.parts.every(({ s }) => (s.columns.not_read || []).every((v) => Object.keys(readNotes(v)).every((e) => symbols.has(e))));
    // TASKS.csv #5682 — a sample number stays in the table of its results, whether the file holds it as text or as a number
    // #6028 — and its type and parent sample
    // #6029 — in a file GeoStrix wrote every other column of a sample stays with it: zone, batch, certificate
    const mine = own && num.some((k) => isElementColumn(k)), ids = num.length ? g.names.filter((k) => !isNum(k) && (mine ? !limitOf(k) && !flag(k) && !told(k) : isIdentifierHeader(k) || /^(sample_type|parent_id)$/i.test(k))) : [], codes = g.names.filter((k) => !isNum(k) && !ids.includes(k) && !limitOf(k) && !flag(k) && !told(k)), cols = [...ids, ...num];
    // TASKS.csv #5688 — an element whose unit is only in the file's unit field: said in the header, where the assay import reads it
    const head = (k) => { if (oxideName(k)) return oxideName(k); const u = isElementColumn(k) && !headerUnit(k) && g.parts.map(({ s }) => s.units?.[k]).find(Boolean); return u && headerUnit(`${k}_${u}`) ? `${k}_${u}` : k; };
    // TASKS.csv #3480 — a numeric table whose columns read as elements (Cu_ppm, Au) is named *_assays: the import's own check (a name with "assay" beside from / to) then
    // sends it to Geochem's assay dialog, where a lone element column was guessed as a Lithology layer
    const assays = num.some((k) => isElementColumn(k));
    if (own && !assays) { logRows(logs, g, sets, gi); return; }
    const tag = assays ? (multi ? `assays_${gi + 1}` : "assays") : multi ? `intervals_${gi + 1}_${safeName(num.slice(0, 2).join("_")).slice(0, 40)}` : "interval_values";
    if (num.length) out.push({ name: `${b}_${tag}.csv`, text: csv(["hole_id", "from", "to", ...cols.map(head)], g.parts.flatMap(({ h, s }) => s.from.map((f, i) => [h.name, f, s.to[i], ...cols.map((k) => value(s, k, i))]))) });
    for (const k of codes) out.push({ name: multi ? `${b}_intervals_${gi + 1}_${safeName(k)}.csv` : `${b}_${safeName(k)}.csv` /* multi: a code column of two sets would share a name */, text: csv(["hole_id", "from", "to", k], g.parts.flatMap(({ h, s }) => s.from.map((f, i) => [h.name, f, s.to[i], s.columns[k]?.[i]]).filter((r) => r[3] !== "" && r[3] != null))) });
  });
  const ptN = [...kinds("points", true), ...kinds("points", false)].filter((k) => !(own && k === "reading_past_eoh")); // #6030
  if (!own) { if (ptN.length) out.push({ name: `${b}_points.csv`, text: csv(["hole_id", "depth", ...ptN], readings.map((r) => [r.hole, r.md, ...ptN.map(r.at)])) }); return out; }
  readingLogs(logs, readings, ptN);
  const taken = new Set();
  const write = (log, rows, names) => {
    const cols = [...new Set([log, ...names])].filter((k) => k === log || rows.some((r) => !none(r.at(k)))), spans = rows.some((r) => r.from != null), depths = rows.some((r) => r.md != null), planes = log === LAYER_META.structure.label;
    // a built-in log is from / to in the import, a reading of one has from = to (#605); a structure is at a depth (the import takes its From when it has no other, #1345)
    const asSpan = depths && builtIn(log) && !planes, head = asSpan ? ["from", "to"] : [...(spans ? ["from", "to"] : []), ...(depths ? ["depth"] : [])];
    let n = safeName(log); while (taken.has(n.toLowerCase())) n += "_2"; taken.add(n.toLowerCase());
    out.push({ name: `${b}_${n}.csv`, text: csv(["hole_id", ...head, ...cols], rows.map((r) => [r.hole, ...head.map((k) => (k === "depth" ? r.md ?? r.from : asSpan ? r[k] ?? r.md : r[k])), ...cols.map(r.at)])) });
  };
  // a custom layer is written as our own tables have one, with the line that names it (#5765): the import adds it as that layer, intervals and readings together. Guessed by its column, it went to Lithology
  const writeOwn = (log, rows, names) => {
    const cols = names.filter((k) => k !== log && rows.some((r) => !none(r.at(k)))), head = [...(rows.some((r) => r.from != null) ? ["from", "to"] : []), ...(rows.some((r) => r.md != null) ? ["depth"] : [])], base = `custom_${safeName(log)}`;
    let n = base; for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base}_${i}`; taken.add(n.toLowerCase());
    out.push({ name: `${n}.csv`, layer: settingsLine(`${n}.csv`, { name: log }), text: csv(["hole_id", ...head, "value", ...cols], rows.filter((r) => !none(r.at(log))).map((r) => [r.hole, ...head.map((k) => (k === "depth" ? r.md : r[k])), r.at(log), ...cols.map(r.at)])) });
  };
  for (const [log, { rows, names }] of logs) (builtIn(log) ? write : writeOwn)(log, rows, names);
  return out;
}
// the tables as files for the 3D View's import
export const tableFiles = (tables) => tables.map((d) => Object.assign(new File([d.text], d.name, { type: "text/csv" }), d.layer ? { gsProvenance: d.layer } : {}));
// TASKS.csv #6025 — a file GeoStrix wrote comes back as one table a log, its intervals and its readings with all their fields: the import takes one log a table, and a second table of a log takes
// the place of the first in the same holes. A built-in log is known by its value's column; a custom layer's value was written before its other fields, so it is its first column of its own
const none = (v) => v == null || v === "" || Number.isNaN(v);
const builtIn = (k) => Object.values(LAYER_META).some((m) => m.label === k);
const logOf = (logs, log, names) => { const g = logs.get(log) || logs.set(log, { rows: [], names: [] }).get(log); for (const k of names) if (!g.names.includes(k)) g.names.push(k); return g; };
function logRows(logs, g, sets, gi) {
  const names = g.names.filter((k) => k !== "past_eoh"), log = names.find(builtIn) || names.find((k) => !sets.slice(0, gi).some((x) => x.names.includes(k))) || names[0];
  if (!log) return;
  const { rows } = logOf(logs, log, names);
  for (const { h, s } of g.parts) s.from.forEach((from, i) => rows.push({ hole: h.name, from, to: s.to[i], md: null, at: (k) => s.columns[k]?.[i] }));
}
function readingLogs(logs, readings, names) {
  const theirs = new Set(), custom = [], add = (log, r) => logOf(logs, log, names).rows.push({ from: null, to: null, ...r });
  for (const r of readings) { const log = names.find((k) => builtIn(k) && !none(r.at(k))); if (!log) { custom.push(r); continue; } add(log, r); for (const k of names) if (!none(r.at(k))) theirs.add(k); }
  for (const r of custom) { const has = names.filter((k) => !none(r.at(k))); if (has.length) add(has.find((k) => logs.has(k)) || has.find((k) => !theirs.has(k)) || has[0], r); }
}
