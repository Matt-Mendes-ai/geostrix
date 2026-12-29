// TASKS.csv #3888 (platform redesign P5, design.md section 4, screens 1 and 2) — the start dialogs' own rules, pure, loaded with StartDialogs.jsx:
//  - dialog 1, the ground: a dropped file read as a terrain, or a table handed on to step 2; "make one for me" waits for the collars;
//  - dialog 2, the checklist: what the project holds now, in plain words (filled in by the ordinary import, "import-dropped-files", not by a
//    second import path);
//  - the coordinate system in plain words.
import { t as tr } from "./i18n.js";
import { rowsOf } from "./rowTable.js";
import { rasterFileSet } from "./rasterSideFiles.js";
import { projectTargetEpsg, onLocalGrid } from "./projectTarget.js";
import { tieOf } from "./localGridTie.js";
import { DROP_KNOWN, textTables } from "./dropFormats.js"; // TASKS.csv #5652; textTables: #5999
export { textTables };
import { isMarkedQcRow } from "./qaqcCore.js";
import { unreadableFormatAdvice } from "./unreadableFormats.js"; // TASKS.csv #3918 — a format GeoStrix knows it cannot read says so, with what to do // a layer or the assays can be a columnar Table (#3424): its length, and rows built on demand

// ---------- dialog 1, the ground ----------
// what a file dropped on the ground step is: "terrain" (a GeoTIFF, read by the terrain importer), "table" (a drill table: it belongs to step 2)
// or "other" (a map, a picture…: also step 2, under 'Anything else')
export function groundFileKind(name) {
  const n = String(name || "").toLowerCase();
  if (/\.(tiff?|grd|gxf|ers)$/.test(n)) return "terrain"; // grd / gxf / ers: TASKS.csv #4151 (a contractor's terrain grid)
  if (/\.(csv|txt|tsv|xlsx?|xls)$/.test(n)) return "table";
  return "other";
}
// #4151 — the terrain files with their side files (a .prj, a Geosoft .xml or .gi, a world file, an ER Mapper data file) for step 1, the rest
// for step 2: { terrain: [files], rest: [files] }
export function groundSplit(files) {
  const all = Array.from(files || []), low = (f) => String(f.name).toLowerCase(), stem = (n) => n.replace(/\.[^.]+$/, "");
  const grids = all.filter((f) => groundFileKind(f.name) === "terrain");
  const side = (f) => grids.some((g) => {
    const n = low(f), gn = low(g), gs = stem(gn);
    return n.startsWith(`${gn}.`) || (stem(n) === gs && /\.(prj|xml|gi|tfw|tifw|tiffw|wld|aux)$/.test(n)) || (/\.ers$/.test(gn) && (n === gs || n === `${gs}.dat`));
  });
  const terrain = [...grids, ...all.filter((f) => !grids.includes(f) && side(f))]; // the grids first: the first one names the terrain
  return { terrain, rest: all.filter((f) => !terrain.includes(f)) };
}
// one line on a terrain: its size, its lowest and highest ground (and the coordinate system, from crsWords)
export function terrainSummary(t) {
  if (!t?.bbox || !t.elevations) return null;
  let lo = Infinity, hi = -Infinity;
  const e = t.elevations, mask = t.noDataMask;
  for (let i = 0; i < e.length; i++) { const v = e[i]; if (!Number.isFinite(v) || (mask && mask[i])) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi >= lo)) return null;
  const [x0, y0, x1, y1] = t.bbox, km = (v) => (v >= 10000 ? Math.round(v / 1000) : Math.round(v / 100) / 10).toLocaleString();
  return { wKm: km(x1 - x0), hKm: km(y1 - y0), lo: Math.round(lo), hi: Math.round(hi),
    text: tr("Your ground: {w} × {h} km, from {lo} m to {hi} m above sea level.", { w: km(x1 - x0), h: km(y1 - y0), lo: Math.round(lo).toLocaleString(), hi: Math.round(hi).toLocaleString() }) };
}
// the coordinate system in plain words: "Your map uses UTM zone 9 North (NAD83 / UTM zone 9N, EPSG:26909)."
// TASKS.csv #5901 — what an EPSG typed for a terrain file with none does: "read" the file again through it, "same" as the project's, "set" as the project's
// (none chosen yet), or "keep" its numbers: a local mine grid with no tie. A grid never takes a file's CRS (that ends the grid and its tie)
export function crsPick(project, code) {
  if (onLocalGrid(project)) return tieOf(project) ? "read" : "keep";
  const epsg = projectTargetEpsg(project);
  return !epsg ? "set" : Number(code) === Number(epsg) ? "same" : "read";
}
// where a terrain just read lies (#5921): on a mine grid, its tie's note; name: the CRS's, from the file's own tag
export const groundWhere = (parsed, name) => parsed.tiedNote || (parsed.epsgTag ? crsWords(parsed.reprojectedTo || parsed.epsgTag, name) : ""); // no tag: the place picker asks (#3918)
export function crsWords(epsg, name) {
  if (!Number.isFinite(Number(epsg)) || !epsg) return tr("No coordinate system yet: GeoStrix takes it from your first file that has one, or asks.");
  const nm = name || `EPSG:${epsg}`;
  const m = /UTM zone (\d{1,2})\s*([NS])/i.exec(nm);
  if (m) return tr(m[2].toUpperCase() === "N" ? "Your map uses UTM zone {zone} North ({name}, EPSG:{code})." : "Your map uses UTM zone {zone} South ({name}, EPSG:{code}).", { zone: Number(m[1]), name: nm, code: epsg });
  if (Number(epsg) === 4326 || /^WGS 84$/i.test(nm)) return tr("Your map uses latitude and longitude ({name}, EPSG:{code}).", { name: nm, code: epsg });
  return tr("Your map uses {name} (EPSG:{code}).", { name: nm, code: epsg });
}
// the "fetch terrain" strip (step 2): shown once "Fetch terrain" was chosen, the collars say where the project is, and there is no terrain
export function groundStrip({ choice, collars = 0, terrain = false, epsg = null }) {
  if (choice !== "make" || terrain) return null;
  if (!collars) return { state: "waiting", text: tr("GeoStrix will fetch the terrain once your drill holes say where the project is.") };
  if (!epsg) return { state: "nocrs", text: tr("GeoStrix can't fetch the terrain: the project has no coordinate system. Add a terrain later.") };
  return { state: "ready" };
}

// ---------- dialog 2, the checklist ----------
const count = (a) => Number(a?.length) || 0;
const others = (s) => [
  ...(s.rasters || []).map((r) => r?.name), ...(s.mapLayers || []).map((l) => l?.name), ...(s.boundaries || []).map((b) => b?.name),
  ...(count(s.surfaceSamples) ? [tr("{n} surface samples", { n: count(s.surfaceSamples).toLocaleString() })] : []),
  ...(count(s.surfaceStructures) ? [tr("{n} outcrop readings", { n: count(s.surfaceStructures).toLocaleString() })] : []),
  ...(s.voxelModels || []).map((v) => v?.name),
].filter(Boolean);
// TASKS.csv #5655 — the holes a table names, by Data QC's own rule (the id as written; a QC sample belongs to no hole).
// One pass per table, kept until the table changes.
const named = new WeakMap();
function holesIn(data) {
  if (!data) return [];
  let ids = named.get(data);
  if (!ids) {
    const set = new Set();
    for (const r of rowsOf(data) || []) { const id = r?.hole_id; if (id != null && id !== "" && !isMarkedQcRow(r)) set.add(id); }
    named.set(data, (ids = [...set]));
  }
  return ids;
}
const collarSets = new WeakMap();
function unmatched(row, s, tables) {
  if (!row.done || !s.collars?.length) return { ...row, bad: false };
  let ids = collarSets.get(s.collars);
  if (!ids) collarSets.set(s.collars, (ids = new Set(s.collars.map((c) => c.hole_id))));
  const holes = new Set(tables.flatMap(holesIn));
  let n = 0;
  holes.forEach((h) => { if (ids.has(h)) n++; });
  if (n === holes.size) return { ...row, bad: false };
  return { ...row, done: false, bad: true, detail: tr(holes.size === 1 ? "Loaded, {n} of {total} hole matches" : "Loaded, {n} of {total} holes match", { n: n.toLocaleString(), total: holes.size.toLocaleString() }) };
}

// s: the store's collars, survey, layers, assays, assayElements, rasters, mapLayers, boundaries, surfaceSamples, surfaceStructures, voxelModels;
// noDrill: "I'm not using drill hole data" (only 'Anything else'). -> [{ key, label, what, done, detail }]
export function startChecklist(s = {}, { noDrill = false } = {}) {
  const holes = count(s.collars), stations = count(s.survey), litho = s.layers?.litho ? rowsOf(s.layers.litho) || [] : [], structure = count(s.layers?.structure) + count(s.layers?.structzone);
  const codes = new Set(litho.map((r) => r?.value).filter((v) => v != null && v !== "")).size;
  const elements = (s.assayElements || []).map((e) => e?.symbol).filter(Boolean);
  const o = others(s);
  const rows = [
    { key: "collars", label: tr("Collars"), what: tr("where each hole starts"), done: holes > 0, detail: holes ? tr(holes === 1 ? "{n} hole" : "{n} holes", { n: holes.toLocaleString() }) : "" },
    { key: "survey", label: tr("Surveys"), what: tr("how each hole bends"), done: stations > 0, detail: stations ? tr("{n} survey stations", { n: stations.toLocaleString() }) : holes ? tr("None yet: holes are drawn straight.") : "" },
    { key: "litho", label: tr("Lithology"), what: tr("what was logged down the hole"), done: litho.length > 0, detail: litho.length ? tr(codes === 1 ? "{n} rock code" : "{n} rock codes", { n: codes }) : "" },
    { key: "assays", label: tr("Assays"), what: tr("lab results"), done: count(s.assays) > 0, detail: count(s.assays) ? elements.slice(0, 10).join(", ") + (elements.length > 10 ? "…" : "") : "" },
    { key: "structure", label: tr("Structures"), what: tr("measured angles of layers, veins and faults"), done: structure > 0, detail: structure ? tr("{n} measurements", { n: structure.toLocaleString() }) : "" },
    { key: "other", label: tr("Other"), what: tr("maps, samples, pictures, geophysics"), done: o.length > 0, detail: o.slice(0, 6).join(", ") + (o.length > 6 ? "…" : "") },
  ];
  if (noDrill) return rows.filter((r) => r.key === "other");
  const tables = { survey: [s.survey], litho: [s.layers?.litho], assays: [s.assays], structure: [s.layers?.structure, s.layers?.structzone] };
  return rows.map((r) => (tables[r.key] ? unmatched(r, s, tables[r.key]) : r));
}
// where "Done: show my project" goes: Maps when there is no drilling, else the 3D view
export const startDestination = ({ noDrill = false, collars = 0 } = {}) => (noDrill || !collars ? "maps" : "viewer");

// ---------- TASKS.csv #3918 (the start dialogs' follow-ups) ----------
// Screen 3's "Check my data" line, from lib/dataQC.js's summary: fine, or how many things to look at (errors and warnings; notes do not count)
export function qcLine(summary) {
  if (!summary) return null;
  const n = (Number(summary.error) || 0) + (Number(summary.warning) || 0);
  if (!n) return tr("Check my data: your data looks fine.");
  // TASKS.csv #4178 (Kendal review) — it said 'Data QC on the StrixViewer ribbon', a tool Basic tools does not show: the card's Open button opens it instead
  return tr(n === 1 ? "Check my data: {n} thing to look at." : "Check my data: {n} things to look at.", { n });
}
// a typed coordinate system: "32609", "EPSG:32609", "epsg 32609" -> 32609, else null
export function parseEpsgInput(s) {
  const m = /^\s*(?:epsg\s*[:\s]?\s*)?(\d{4,6})\s*$/i.exec(String(s ?? ""));
  return m ? Number(m[1]) : null;
}
// "What is this?": what the 3D view's drop reads (lib/dropFormats.js, shared with its handleDrop) and the files that come with them
// -> null for a file the import reads (it decides the rest), or { text, where } for one it can't place: what this step reads, and where it might go
export function whatIsThis(name) {
  const n = String(name || "");
  if (DROP_KNOWN.test(n)) return null;
  const advice = unreadableFormatAdvice(n);
  if (advice) return { text: advice, where: null };
  const reads = tr("Here GeoStrix reads tables (CSV, Excel .xlsx), maps (a zipped shapefile, GeoPackage, KML, DXF), grids (GeoTIFF, GXF), lidar (LAS) and 3D shapes (OBJ, GOCAD).");
  let where;
  if (/\.(txt|asc|xls|ods)$/i.test(n)) where = tr("Save another table format as CSV or .xlsx and drop it again. A text survey: Geophysics > Point survey.");
  else if (/\.(png|jpe?g|bmp|gif|webp|pdf)$/i.test(n)) where = tr("A picture: Layout puts pictures on a page; a scanned map goes through Georeference on Maps.");
  else if (/\.(geostrix|json)$/i.test(n) || /\.geostrix\.json$/i.test(n)) where = tr("A saved project: open it with Open, not here.");
  else if (/\.(gdb|grd|ers|nc|hdr|img)$/i.test(n)) where = tr("Geophysics data: try the Geophysics tab, which reads more survey formats.");
  else where = tr("Geophysics: try the Geophysics tab. A table: save it as CSV.");
  return { text: tr("{name}: GeoStrix can't tell what this is.", { name: n }) + " " + reads, where };
}

// TASKS.csv #5651 — one drop, split by file SET: a raster with its world file, an ER Mapper header with its data file, a Surpac .dtm with its
// .str, a shapefile or GOCAD voxet with the files named after it go in together. -> { send: [files], ask: [{ files, text, where, needs }] };
// needs: a file waiting for a named companion (dropped later, the two go in together)
// tables: the .txt files that read as tables (textTables, #5999)
export function startDropSplit(list, tables = new Set()) {
  const all = Array.from(list || []), stem = (f) => String(f.name).replace(/\.[^.]+$/, "").toLowerCase();
  const together = new Set(), ask = [];
  const waits = (f, text) => ask.push({ files: [f], text, where: null, needs: true });
  const set = rasterFileSet(all);
  for (const i of set.images) {
    if (i.data) together.add(i.data);
    else if (/\.ers$/i.test(i.file.name)) waits(i.file, tr("{name} needs its data file {other}, without extension.", { name: i.file.name, other: String(i.file.name).replace(/\.ers$/i, "") }));
  }
  for (const w of set.orphans.filter((f) => /\.(tfw|tifw|tiffw|wld)$/i.test(f.name))) waits(w, tr("{name} needs {other}.", { name: w.name, other: `${String(w.name).replace(/\.[^.]+$/, "")}.tif` }));
  // a .dtm names its string file on its first line, so any .str of the drop may be it
  if (!all.some((f) => /\.str$/i.test(f.name))) for (const d of all.filter((f) => /\.dtm$/i.test(f.name))) waits(d, tr("{name} needs {other}.", { name: d.name, other: `${String(d.name).replace(/\.dtm$/i, "")}.str` }));
  const heads = all.filter((f) => /\.(shp|vo|tab)$/i.test(f.name)).map(stem);
  for (const f of all) { const n = String(f.name).toLowerCase(); if (heads.some((h) => n.startsWith(`${h}.`) || n.startsWith(`${h}_`))) together.add(f); }
  const held = new Set(ask.flatMap((a) => a.files)), send = [];
  for (const file of all) {
    if (held.has(file)) continue;
    const odd = together.has(file) || tables.has(file) ? null : whatIsThis(file.name);
    if (odd) ask.push({ files: [file], ...odd }); else send.push(file);
  }
  return { send, ask };
}
