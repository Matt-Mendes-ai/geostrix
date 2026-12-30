// TASKS.csv #445 step 3 — the import pipeline's plain helpers (row normalisers, file-type sniffing, the vector /
// GeoPackage / raster loaders), moved unchanged from the top of ViewerModule.jsx with their comments; used by
// modules/viewer/useImportPipeline.js and ViewerModule.jsx.
import { loadGpkg, SKIP_REASONS } from "./importHelpersCore.js"; // TASKS.csv #3590
export { SHAPEFILE_SIDECAR, groupShapefileParts, loadGpkg, SKIP_REASONS, codeList } from "./importHelpersCore.js";
import { guessEpsgFromPrjWkt } from "../reprojectMore.js"; // TASKS.csv #3590
import { isNullText } from "../nullText.js"; // TASKS.csv #4163
import { isElementColumn } from "../geochemColumns.js"; // TASKS.csv #600; parseAssayValue: #2185; #3159: geochemColumns, not geochem.js (the whole geochem library in startup)
// TASKS.csv #552 — the KML / xlsx / shapefile readers load on first use (they were ~20 kB of startup JavaScript)
const loadKml = () => import("../kml.js");
const loadLas = () => import("../las.js"); // TASKS.csv #492 — on demand
const loadXlsx = () => import("../xlsx.js");
const loadShapefile = () => import("../shapefile.js");
import { spectralColumns, guessMapping } from "../layersImport.js"; // TASKS.csv #3590 // TASKS.csv #2339; guessMapping: #3038
import { logReadSpec, LOG_READ_MIN_BYTES } from "../logOnRead.js"; // TASKS.csv #3038
import { isOverturnedValue } from "../layers.js";
import { DELIMITED } from "../dropFormats.js"; // TASKS.csv #5999
import { guessColumnExact /* #2268 */ } from "../layersImport.js"; // TASKS.csv #3590 // INTERVAL_*: #2150
import { num, targetFromName, guessTargetFor, guessColumn, TARGET_SCHEMAS, INTERVAL_FROM_ALIASES, INTERVAL_TO_ALIASES, normHeader, bareEN, collarNoXorY } from "../layersImport.js"; // TASKS.csv #3590
import { gridXY } from "../gridColumns.js"; // TASKS.csv #2564
const tabular = () => import("../tabular.js"); // TASKS.csv #1493 — the CSV engine (papaparse) loads with the first table, not at launch
import { t as tr } from "../i18n.js"; // TASKS.csv #786 — messages in the interface language
import { checkGpkgSize } from "../gpkgSize.js"; // TASKS.csv #1716
import { filterChain } from "../importRowFilter.js"; // TASKS.csv #5191
// TASKS.csv #5191 — the import notice's tail for each preset flag chained under the first (#3207's second column, now every one): both imports say it
export const rowFilterAlsoText = (rowFilter) => filterChain(rowFilter).slice(1).map((x) => " " + tr("{col} was also kept only where it is {values}.", { col: x.col, values: x.keep.map((v) => v || "(blank)").join(", ") })).join("");

// TASKS.csv #1511 (review #1497, Lawyers) — a logging database with one table per alteration style (Oxidation.csv, Silicification.csv)
// had nowhere to go but the one Alteration layer, where Oxidation's 'Pchy' (patchy oxidation) and Silicification's 'Pchy' (patchy
// silica) became one category. An Alteration import may name its style; the file's codes then come in as 'Style: code'. The style is
// read from a file name that names one (not a generic 'alteration' / 'alt' log); the dialog shows it and it can be cleared.
const ALT_STYLES = [
  [/oxid|limonit|goethit/i, "Oxidation"], [/silic|silica\b|quartz_?flood/i, "Silicification"], [/sericit/i, "Sericite"], [/chlorit/i, "Chlorite"],
  [/carbonat|ankerit|dolomitiz/i, "Carbonate"], [/potass|k[-_ ]?spar|biotit/i, "Potassic"], [/argill|clay|kaolin/i, "Argillic"], [/propyl|epidot/i, "Propylitic"],
  [/hematit/i, "Hematite"], [/albit/i, "Albite"], [/skarn|garnet/i, "Skarn"], [/tourmalin/i, "Tourmaline"], [/fuchsit|mariposit/i, "Fuchsite"], [/bleach/i, "Bleaching"],
];
export function alterationStyleFromName(fileName) {
  const stem = String(fileName || "").replace(/ \(\d+ more queued\)$/, "").replace(/\.[^.]+$/, "");
  for (const [re, name] of ALT_STYLES) if (re.test(stem)) return name;
  return "";
}
export const styledAltValue = (style, value) => (String(style || "").trim() ? `${String(style).trim()}: ${value}` : value);

export function normInterval(r, mapping, customFields) {
  return applyCustomFields({
    hole_id: String(r[mapping.hole_id] ?? "").trim(),
    from: num(r[mapping.from]), // TASKS.csv #337 — blank is missing, not 0
    to: num(r[mapping.to]),
    value: String(r[mapping.value] ?? "Unknown").trim(),
    extra: mapping.extra ? num(r[mapping.extra]) : undefined,
    description: mapping.description ? (String(r[mapping.description] ?? "").trim() || undefined) : undefined,
    ...(mapping.rock_name ? { rock_name: String(r[mapping.rock_name] ?? "").trim() || undefined } : {}), // TASKS.csv #3945 — the lithology's rock name
    // TASKS.csv #604 — structural zones: intensity as logged (text), alpha in degrees
    ...(mapping.intensity ? { intensity: String(r[mapping.intensity] ?? "").trim() || undefined } : {}),
    ...(mapping.alpha ? { alpha: num(r[mapping.alpha]) } : {}),
  }, r, customFields);
}

// TASKS.csv #208 — generic "extra fields" plumbing, designed once and reused by every row-builder
// below (and by the collars/survey/custom branches of commitImportData directly) rather than a
// one-off special case just for litho's new `description` field. customFields is an array of
// {column, name} pairs the user maps in ImportMappingModal — each maps an arbitrary source column
// into an arbitrarily-named field on the imported row, carried straight through to the attribute
// table (AttributeTableModal already derives its columns from Object.keys() of whatever a row
// actually has, so this needs zero changes there) and hover tooltips (added explicitly below, since
// those use fixed string templates rather than iterating keys).
// TASKS.csv #213 — user request: "other software will let the user assign a data type to the added
// column eg. text, number, category, etc." `type` (added alongside column/name in ImportMappingModal)
// controls how the raw CSV value is coerced: "number" parses it so the field behaves like any other
// numeric layer value (filterable/sortable), "category" trims it to a clean string for a coded value
// expected to match consistently, "text" (the default, and the ONLY behavior before this fix) keeps
// it exactly as Papa Parse read it, unchanged, for full backward compatibility with any code path that
// still passes {column, name} pairs with no type at all.
export function applyCustomFields(row, r, customFields) {
  if (!customFields || !customFields.length) return row;
  customFields.forEach(({ column, name, type }) => {
    if (!column || !name) return;
    const raw = r[column];
    row[name] = type === "number" ? (raw === "" || raw == null || isNullText(raw) ? null : Number(raw)) // #4163: NULL / NA text is a blank
      : type === "category" ? String(raw ?? "").trim()
      : raw;
  });
  return row;
}

// TASKS.csv #5218 — a collar's picked fields go in its attrs, where every reader looks (SQL collars table, hole filter, Layout collar table,
// edit table, colour by, exports); on the collar itself they were seen by colour by and exports only. Typed as declared: a number field
// with a blank or non-number cell is no field (NaN read as text 'NaN' in SQL); a category is trimmed; text is kept as read.
export function applyCollarCustomFields(row, r, customFields) {
  if (!customFields || !customFields.length) return row;
  const attrs = { ...(row.attrs || {}) };
  for (const { column, name, type } of customFields) {
    if (!column || !name) continue;
    const raw = r[column];
    if (raw == null || isNullText(raw) || String(raw).trim() === "") continue;
    if (type === "number") { const n = Number(String(raw).trim()); if (Number.isFinite(n)) attrs[name] = n; }
    else attrs[name] = type === "category" ? String(raw).trim() : raw;
  }
  return Object.keys(attrs).length ? { ...row, attrs } : row;
}

export function normNumericInterval(r, mapping, customFields) {
  // TASKS.csv #605 — point readings (mag sus by depth): from = to = depth
  const pointDepth = !mapping.from && mapping.depth ? num(r[mapping.depth]) : null;
  return applyCustomFields({
    hole_id: String(r[mapping.hole_id] ?? "").trim(),
    from: pointDepth ?? num(r[mapping.from]), // TASKS.csv #337 — a blank RQD/recovery/magsusc cell is missing, not 0
    to: pointDepth ?? num(r[mapping.to]),
    value: num(r[mapping.value]),
  }, r, customFields);
}

// TASKS.csv #584 — what the strike column did on a downhole structure import, for the notice (the outcrop importer,
// mapLayers.parseStructureRows, already reports this): how many dip directions were DERIVED from strike by the
// right-hand rule (strike + 90), and how many rows carry both and disagree with that rule by more than 2° (a
// left-hand-rule or dip-quadrant convention the file didn't state).
export function strikeStats(rows, mapping) {
  let derived = 0, mismatches = 0;
  if (!mapping.strike) return { derived, mismatches };
  for (const r of rows) {
    const strike = num(r[mapping.strike]);
    if (!Number.isFinite(strike)) continue;
    const dd = mapping.azimuth ? num(r[mapping.azimuth]) : NaN;
    if (!Number.isFinite(dd)) { derived++; continue; }
    const d = ((((dd - (strike + 90)) % 360) + 360) % 360);
    if (d > 2 && d < 358) mismatches++;
  }
  return { derived, mismatches };
}

export function normStructure(r, mapping, customFields, dipConvention) {
  // TASKS.csv #426 — dip must be 0-90 and dip direction 0-360; anything else is dropped to "unknown"
  // (NaN) and counted by the caller, instead of a dip of -30 plotting as a horizontal plane. A negative
  // dip is only accepted as a sign convention when the user said so (dipConvention "neg_down").
  let dip = mapping.dip ? num(r[mapping.dip]) : undefined;
  if (Number.isFinite(dip) && dip < 0 && dipConvention === "neg_down") dip = -dip;
  if (Number.isFinite(dip) && (dip < 0 || dip > 90)) dip = NaN;
  let azimuth = mapping.azimuth ? num(r[mapping.azimuth]) : undefined;
  if (!Number.isFinite(azimuth) && mapping.strike) {
    const strike = num(r[mapping.strike]);
    if (Number.isFinite(strike)) azimuth = (((strike + 90) % 360) + 360) % 360; // right-hand rule
  }
  if (Number.isFinite(azimuth)) azimuth = azimuth === 360 ? 0 : (azimuth < 0 || azimuth > 360 ? NaN : azimuth);
  const alpha = mapping.alpha ? num(r[mapping.alpha]) : NaN, beta = mapping.beta ? num(r[mapping.beta]) : NaN; // #427
  return applyCustomFields({
    hole_id: String(r[mapping.hole_id] ?? "").trim(),
    depth: num(r[mapping.depth]), // TASKS.csv #337
    value: String(r[mapping.value] ?? "").trim(),
    dip,
    azimuth,
    ...(Number.isFinite(alpha) ? { alpha } : {}),
    ...(Number.isFinite(beta) ? { beta } : {}),
    ...(mapping.structure_id && String(r[mapping.structure_id] ?? "").trim() ? { structure_id: String(r[mapping.structure_id]).trim() } : {}), // #362
    ...(mapping.overturned && isOverturnedValue(r[mapping.overturned]) ? { overturned: true } : {}), // #430
  }, r, customFields);
}

// TASKS.csv #289 / #439 — raster.js (and geotiff) loaded on first raster import, not at startup.
export const loadRaster = () => import("../raster.js");

// TASKS.csv #600 — element columns are recognised the way the assay importer itself reads them
// (isElementColumn: "Au_gpt_BESTEL", "Ag_XRF_ppm", "Cu (ppm)", "SiO2"), counting DISTINCT elements, not only
// headers that are exactly a symbol: a real ARIS assay export (Au_gpt_BESTEL ...) and a pXRF export were
// not recognised as assays and were offered as vein / alteration layers instead. Words that start with a
// symbol but are descriptive ("Ag status", "Au certificate") are not element columns.
const NOT_GRADE = /\b(status|certificate|cert|laboratory|lab|method|date|completed|analys(is|ed)|comment|flag|qc|batch|job|error|err|lod|dl|tsa|swir|weight\d*|mineral\d*)\b/i; // tsa / swir / weight / mineral: #2185 (P_TSA_A_Weight1 is no phosphorus)
// TASKS.csv #1105 (review #1016, Micromine user) — fewer than four elements is the normal case for a gold project's
// DHASSAY (HOLE, FROM, TO, SAMPLE, AU [, AG]): such a file was guessed as a lithology layer with an empty value field.
// It is assays too when it has from / to, at least one element column, and a sample-id column or "assay" in its name.
// #2149 — dfrom / dto, start / end depth and m_from / m_to too
const FROM_COL = /^(from|from_m|m_?from|dfrom|depth_?from|from_?depth|start_?depth|depth_?start)$/i, TO_COL = /^(to|to_m|m_?to|dto|depth_?to|to_?depth|end_?depth|depth_?end)$/i;
const SAMPLE_COL = /^(sample|samp|sample_?(id|no|num|number)|samp_?(id|no)|sampleid|sampno)$/i;
// TASKS.csv #2185 (review #2174, WA gold) — an element column holds numbers: a hyperspectral mineral table (P_TSA_A_Mineral1 = IntChlorite,
// FeChlorite) read as phosphorus by its header alone and went to the Geochem assay dialog as "1 element (P)". With rows, a candidate column
// counts only if one of its first 50 filled cells is a number (or a "<x" / ">x" grade).
export function columnHasNumbers(rows, h, sample = 50) {
  let seen = 0;
  for (const r of rows || []) {
    const v = r?.[h];
    if (v == null || String(v).trim() === "") continue;
    if (Number.isFinite(parseFloat(String(v).trim().replace(/^(?:[<>]=?|[≤≥])/, "")))) return true; // a guess only: the import reads the whole cell (#4678)
    if (++seen >= sample) return false;
  }
  return seen === 0; // an empty column says nothing either way: kept as before
}
export function looksLikeAssay(headers, fileName = "", rows = null) {
  const syms = new Set();
  headers.forEach((h) => { if (NOT_GRADE.test(String(h).replace(/_/g, " "))) return; const s = isElementColumn(h); if (s && (!rows || columnHasNumbers(rows, h))) syms.add(s); }); // rows: #2185
  // TASKS.csv #2339 — spectral parameters that outnumber the element columns: a hyperspectral mineral table carrying one assay-like column
  if (spectralColumns(headers) >= 4 && spectralColumns(headers) > syms.size) return false;
  if (syms.size >= 4) return true;
  const hs = headers.map((h) => String(h).trim());
  // TASKS.csv #2150 (WA review #2148) — SAMPFROM / SAMPTO (WAMEX gold_small assays_1: Au, AuRp1, Au1) were not from / to here, so 10,422
  // gold assays went to Veins by their SAMPLETYPE column: the interval schemas' own from / to names count too
  const isFrom = (h) => FROM_COL.test(h) || INTERVAL_FROM_ALIASES.includes(normHeader(h)), isTo = (h) => TO_COL.test(h) || INTERVAL_TO_ALIASES.includes(normHeader(h));
  return syms.size >= 1 && hs.some(isFrom) && hs.some(isTo) && (hs.some((h) => SAMPLE_COL.test(h)) || /assay/i.test(String(fileName)));
}

// TASKS.csv #600 / #975 — the coordinate names surface-sample exports use (MX-style e_utm / n_utm included), shared by
// Geochem's surface import and the check below
// TASKS.csv #2564 — the coordinate columns of a surface table: the aliases below, else a grid-named pair (MGA_E / MGA_N / MGA_Z) as collars
export function surfaceXYColumns(headers, rows = null) {
  const x = guessColumn(headers, SURFACE_XY_ALIASES.x), y = guessColumn(headers, SURFACE_XY_ALIASES.y);
  if (x && y) return { x, y, z: "" };
  const g = gridXY(headers);
  if (g) return { x: g.x, y: g.y, z: g.z };
  const en = !x && !y && bareEN(headers, rows); // #5617
  return en ? { ...en, z: "" } : { x: x || "", y: y || "", z: "" };
}
export const SURFACE_XY_ALIASES = {
  x: ["x", "easting", "east", "e_utm", "utm_e", "utme", "utm_east", "x_utm"],
  y: ["y", "northing", "north", "n_utm", "utm_n", "utmn", "utm_north", "y_utm"],
};
// TASKS.csv #975 — a table of surface samples (soils, silts, rocks): coordinates and no from / to. A soil table from the
// same database as the drilling was handed to the drillhole assay dialog, which then refused it ("Map hole ID, from,
// and to columns").
export function isSurfaceSampleTable(headers, rows = null) {
  const intervalAliases = (key) => TARGET_SCHEMAS.litho.fields.find((f) => f.key === key).aliases;
  const xy = surfaceXYColumns(headers, rows); // #2564: grid-named pairs too
  return !!xy.x && !!xy.y
    && !guessColumn(headers, intervalAliases("from")) && !guessColumn(headers, intervalAliases("to"));
}
// TASKS.csv #2268 (review #2174, Surface Geology) — a soil table with two elements (sample_id, east, north, Au_ppb, As_ppm, medium) failed
// looksLikeAssay (four elements, or from / to) and a 3D-view drop opened the drillhole dialog ('Hole ID *'), while Geochem took it as
// surface samples at once. Coordinates, no from / to, no hole ID, no hole length or dip (not a collar table, not outcrop structures),
// and at least one element column with numbers: surface samples.
export function looksLikeSurfaceSamples(headers, rows = null) {
  if (!isSurfaceSampleTable(headers, rows)) return false;
  const collar = (k) => TARGET_SCHEMAS.collars.fields.find((f) => f.key === k).aliases;
  if (guessColumn(headers, collar("hole_id")) || guessColumnExact(headers, collar("length")) || guessColumnExact(headers, collar("dip"))) return false;
  if (headers.some((h) => /^(dip_?dir(ection)?|dipdir|strike|azimuth)$/i.test(String(h).trim()))) return false;
  const xy = surfaceXYColumns(headers, rows); // #2564
  const coords = new Set([xy.x, xy.y, xy.z, guessColumn(headers, collar("z"))].filter(Boolean)); // 'y' is no yttrium
  return headers.some((h) => !coords.has(h) && !NOT_GRADE.test(String(h).replace(/_/g, " ")) && isElementColumn(h) && (!rows || (columnHasNumbers(rows, h) && rows.some((r) => String(r?.[h] ?? "").trim() !== "")))); // a blank column is no evidence here
}

// TASKS.csv #190/#191 — user request: "let's do those 3" (shapefile import, GeoPackage export,
// GeoPackage import). Both new import formats get converted to the exact same flat-row-array shape
// Papa.parse already produces for a CSV (via shapefileFeaturesToRows/gpkgFeaturesToRows), so every
// existing CSV-shaped import consumer (openImportModal below, and GeophysicsModule's block-model
// import) can accept a shapefile .zip or a .gpkg with no format-specific logic beyond this one
// dispatch point — extension decides which parser runs, everything downstream is unchanged.
// onDone(rows, errorMessage, meta) — meta.note is an optional extra string (multi-layer/skipped-
// feature caveats) the caller should fold into its own notice rather than silently dropping.
// TASKS.csv #288 — `chosenLayer` (a layer/table NAME) selects which layer of a multi-layer .zip or
// multi-table .gpkg to read. When a file has more than one and the caller hasn't chosen yet, this
// reports the available layers back through meta.layerOptions and imports NOTHING, so the caller can
// put a picker up instead of silently taking the first one (which is what it used to do).
// TASKS.csv #600 — a shapefile is usually delivered LOOSE (.shp + .dbf + .prj [+ .shx/.cpg], no .zip; e.g. an
// ARIS report's "Collar Locations _All"). The 3D view used to queue the .shp alone and skip the rest as
// unrecognised, so a collar shapefile arrived with no hole ids and no CRS. groupShapefileParts attaches each
// .shp's same-basename siblings to it (file.shpParts) and drops them from the list; the same pairing the Map
// layers panel already does (#415). Returns { files, unmatched } (sidecars with no .shp in the selection).
// TASKS.csv #600 (40958Z) — a multi-file drop is imported in this order: collars, then surveys, then the rest.
// Explorer hands files over alphabetically, so "…Structures.csv" came before "q_collar….csv" and every
// alpha/beta pick (649 in the Lawyers logs) was left unoriented ("no collar/survey for this hole"). A CSV's
// type is guessed from its header line (first 64 KB only), anything else from its name. Stable otherwise.
export async function orderImportFiles(files) {
  const rank = { collars: 0, survey: 1 };
  const keyed = await Promise.all(files.map(async (f, i) => {
    let target = targetFromName(f.name);
    if (DELIMITED.test(f.name)) {
      try {
        const { parseTableText, decodeTableBytes } = await tabular(); // #1493
        let head = await f.slice(0, 65536).text();
        if (head.includes("\u0000")) head = decodeTableBytes(new Uint8Array(await f.slice(0, 65536).arrayBuffer())).text; // Excel's Unicode text: #5999
        const firstLine = head.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#")) || "";
        // #5617 — E / N collars are told from a survey by their rows
        const first21 = parseTableText(head.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).slice(0, 21).join("\n") + "\n"), some = first21.rows;
        const headers = /[,;\t]/.test(firstLine) ? parseTableText(firstLine + "\n").headers : first21.headers; // set apart by spaces: #5999
        target = guessTargetFor(headers, f.name, bareEN(headers, some) || collarNoXorY(headers, some) /* #5936 */ ? some : null);
      } catch { /* keep the name guess */ }
    }
    return { f, i, r: rank[target] ?? 2 };
  }));
  // TASKS.csv #2899 (review #2876, WA iron) — among the collar files the biggest leads: 98 water bores were asked first and set the CRS
  // question for the 6,292 drill collars. The byte size stands in for the row count (the files are not read yet).
  return keyed.sort((a, b) => a.r - b.r || (a.r === 0 ? (b.f.size || 0) - (a.f.size || 0) : 0) || a.i - b.i).map((k) => k.f);
}

async function readLooseShapefile(file) {
  const parts = file.shpParts || {};
  const { parseShapefileParts } = await loadShapefile();
  return parseShapefileParts({
    shp: new Uint8Array(await file.arrayBuffer()),
    dbf: parts.dbf ? new Uint8Array(await parts.dbf.arrayBuffer()) : null,
    cpg: parts.cpg ? await parts.cpg.text() : null,
  }, 0, parts.prj ? await parts.prj.text() : null);
}

// TASKS.csv #627 — a .zip holding a GeoPackage and no shapefile (e.g. BC's "BCSurficialGeology_geopackage.zip"):
// only that .gpkg is unpacked, as a File, and goes through the normal GeoPackage path. null when it isn't one.
async function gpkgInsideZip(file) {
  const buf = await file.arrayBuffer();
  const { listZipNames, readZipEntries } = await loadShapefile();
  const names = await listZipNames(buf);
  const gpkgs = names.filter((n) => /\.gpkg$/i.test(n));
  if (!gpkgs.length || names.some((n) => /\.shp$/i.test(n))) return null;
  const entries = await readZipEntries(buf, { test: (n) => n === gpkgs[0] });
  return { file: new File([entries[gpkgs[0]]], gpkgs[0].split("/").pop()), inner: gpkgs[0], count: gpkgs.length };
}

export function parseVectorFile(file, onDone, chosenLayer = null) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".zip") && !file.zipChecked) {
    gpkgInsideZip(file).then((z) => {
      if (!z) { file.zipChecked = true; parseVectorFile(file, onDone, chosenLayer); return; }
      const also = ` Read ${z.inner} from inside ${file.name}${z.count > 1 ? ` (the first of ${z.count} GeoPackages in it — unzip it to open another)` : ""}.`;
      parseVectorFile(z.file, (rows, err, meta) => onDone(rows, err, meta && rows ? { ...meta, note: `${meta.note || ""}${also}` } : meta), chosenLayer);
    }).catch((err) => onDone(null, err.message));
    return;
  }
  // TASKS.csv #492 — a LAS downhole log: one table (hole_id, depth, one column per curve) for the normal dialog
  if (name.endsWith(".las")) {
    Promise.all([file.text(), loadLas()]).then(([text, { parseLAS }]) => {
      const r = parseLAS(text, file.name);
      onDone(r.rows, null, { headers: r.headers, note: r.note, units: { depth: "m" } }); // TASKS.csv #5400 — a LAS is already read in metres
    }).catch((err) => onDone(null, err.message));
    return;
  }
  // TASKS.csv #424 — KML/KMZ waypoints and tracks: lon/lat rows with the source CRS set to EPSG:4326
  // (KML is always WGS84), so the normal import step reprojects them to the project CRS.
  if (name.endsWith(".kml") || name.endsWith(".kmz")) {
    loadKml().then(({ readKmlFile, kmlFeaturesToRows }) => readKmlFile(file).then(({ features, skipped, badTuples }) => ({ features, skipped, badTuples, kmlFeaturesToRows }))).then(({ features, skipped, badTuples, kmlFeaturesToRows }) => {
      if (!features.length) { onDone(null, "No placemarks with coordinates found in this KML."); return; }
      const { rows, headers } = kmlFeaturesToRows(features);
      const nPts = features.filter((f) => f.geomType === "point").length;
      let note = tr(" KML: {nPts} point(s), {v} line/polygon(s), one row per vertex; read as WGS84 (EPSG:4326) and reprojected to the project CRS.", { nPts, v: features.length - nPts });
      if (skipped) note += tr(" {skipped} placemark(s) without Point/LineString/Polygon geometry were skipped.", { skipped });
      if (badTuples) note += tr(" {badTuples} coordinate(s) were not a valid longitude,latitude[,altitude] and were left out.", { badTuples });
      onDone(rows, null, { headers, note, detectedEpsg: 4326 });
    }).catch((err) => onDone(null, err.message));
    return;
  }
  // TASKS.csv #605 — an Excel workbook through an Import button: one sheet is read straight away; several go
  // through the same picker as a multi-layer .zip / .gpkg (#288), named by sheet. (A dropped workbook is
  // instead expanded into one queued file per sheet — useImportPipeline.handleDrop.)
  if (name.endsWith(".xlsx")) {
    Promise.all([file.arrayBuffer(), loadXlsx()]).then(([buf, { xlsxToCsvFilesAsync }]) => xlsxToCsvFilesAsync(new Uint8Array(buf), file.name)) /* #1671 — in a worker */.then(async (sheets) => { // async: #1493
      if (!sheets.length) { onDone(null, "No sheet with a header row and data in this workbook."); return; }
      const pick = chosenLayer ? sheets.find((s) => s.sheet === chosenLayer) : sheets.length === 1 ? sheets[0] : null;
      if (!pick) { onDone(null, null, { layerOptions: sheets.map((s) => ({ name: s.sheet, count: s.rows, unit: "row" })) }); return; }
      const t = (await tabular()).parseTableText(pick.text); // #1493
      onDone(t.rows, null, { headers: t.headers, note: tr(" Sheet \"{sheet}\" of {name}.{v}", { sheet: pick.sheet, name: file.name, v: t.note ? ` ${t.note}` : "" }) });
    }).catch((err) => onDone(null, err.message));
    return;
  }
  if (name.endsWith(".gpkg")) {
    let gpkgFeaturesToRows;
    try { checkGpkgSize(file); } catch (e) { onDone(null, e.message); return; } // #1716
    Promise.all([file.arrayBuffer(), loadGpkg()]).then(([buf, g]) => { gpkgFeaturesToRows = g.gpkgFeaturesToRows; return g.parseGeoPackage(buf); }).then(({ layers }) => {
      const usable = layers.filter((l) => l.features.length);
      if (!usable.length) { onDone(null, "No usable point/line features found in this GeoPackage."); return; }
      if (usable.length > 1 && !chosenLayer) {
        onDone(null, null, { layerOptions: usable.map((l) => ({ name: l.name, count: l.features.length, geomType: l.geomType })) });
        return;
      }
      const layer = (chosenLayer && usable.find((l) => l.name === chosenLayer)) || usable[0];
      const { rows, headers } = gpkgFeaturesToRows(layer);
      let note = "";
      if (usable.length > 1) note += tr(" Imported the \"{name}\" table of {usable} in this GeoPackage — open the file again to bring in another one.", { name: layer.name, usable: usable.length });
      if (layer.skippedCount) note += tr(" {skippedCount} feature(s) with an unsupported/empty geometry were skipped.", { skippedCount: layer.skippedCount });
      // TASKS.csv #223 — GeoPackage already read its own SRS registry properly (gpkg_spatial_ref_sys,
      // a structured field, more reliable than shapefile's .prj WKT-name-sniffing above) but never
      // surfaced it as a Source CRS suggestion — same fix, same "only ever suggests" caveat.
      const detectedEpsg = layer.epsg ? Number(layer.epsg) : null;
      if (detectedEpsg) note += tr(" Detected source CRS EPSG:{detectedEpsg} from this GeoPackage's own SRS registry — pre-filled below, double-check it's correct.", { detectedEpsg });
      onDone(rows, null, { headers, note, detectedEpsg });
    }).catch((err) => onDone(null, err.message));
    return;
  }
  if (name.endsWith(".zip") || name.endsWith(".shp")) {
    const reader = name.endsWith(".zip")
      ? Promise.all([file.arrayBuffer(), loadShapefile()]).then(async ([buf, { parseShapefileZip, listZipNames }]) => {
        const members = await listZipNames(buf).catch(() => null); // #2025 — what else the zip holds
        return { ...(await parseShapefileZip(buf, chosenLayer)), zipMembers: members };
      })
      : readLooseShapefile(file);
    Promise.all([reader, loadShapefile()]).then(([parsed, { shapefileFeaturesToRows }]) => {
      // TASKS.csv #288 — same "ask, don't silently take the first one" gate as the GeoPackage branch
      // above. parseShapefileZip now returns the real basenames, not just a count of the skipped ones.
      if (parsed.layerNames?.length > 1 && !chosenLayer) {
        onDone(null, null, { layerOptions: parsed.layerNames.map((n) => ({ name: n })) });
        return;
      }
      const { rows, headers } = shapefileFeaturesToRows(parsed);
      let note = "";
      if (parsed.otherBaseNames) note += tr(" This .zip bundles {v} separate shapefiles — \"{layerName}\" was imported; open the file again to pick another.", { v: parsed.otherBaseNames + 1, layerName: parsed.layerName });
      if (parsed.skippedCount) note += tr(" {skippedCount} feature(s) with an unsupported shape type were skipped.", { skippedCount: parsed.skippedCount });
      if (parsed.deletedCount) note += tr(" {deletedCount} record(s) flagged deleted in the .dbf were left out.", { deletedCount: parsed.deletedCount });
      if (parsed.zipMembers) note += zipOthersNote(file.name, parsed.layerName, parsed.zipMembers); // #2025
      if (parsed.hasAttributes === false) note += tr(" Drop the .shp with its .dbf and .prj (or a .zip of them): without the .dbf only the coordinates came through.");
      // TASKS.csv #223 — read the .prj sidecar's declared CRS instead of silently ignoring it. Only
      // ever SUGGESTS a Source CRS for the user to confirm (prefills the import modal's field, doesn't
      // reproject unasked) — guessEpsgFromPrjWkt returns null for anything it can't confidently
      // recognize, so an unmatched .prj falls through to exactly today's behavior (ask the user).
      let detectedEpsg = null;
      if (parsed.prjWkt) {
        detectedEpsg = guessEpsgFromPrjWkt(parsed.prjWkt);
        note += detectedEpsg
          ? tr(" Detected source CRS EPSG:{detectedEpsg} from the bundled .prj file — pre-filled below, double-check it's correct.", { detectedEpsg })
          : tr(" Set Source CRS below if the data is not in the project's: this .prj names a CRS GeoStrix does not recognize.");
      }
      onDone(rows, null, { headers, note, detectedEpsg, vector: parsed }); // vector: #609 (lines / polygons -> Map layers)
    }).catch((err) => onDone(null, err.message));
    return;
  }
  // TASKS.csv #284 — the comma-decimal note rides the existing meta.note channel, so it surfaces in
  // the same toast/notice every other import caveat already uses (no new plumbing).
  parseCSV(file, (data, err, localeNote, extra) => onDone(data, err, { headers: extra?.logTable ? extra.headers : data && data.length ? Object.keys(data[0]) : [], note: localeNote || "", ...(extra?.logTable ? { logTable: extra.logTable } : {}) })); // logTable: #3038
}


// onDone(rows, errorMessage, localeNote) — TASKS.csv #284: Papa's dynamicTyping leaves a
// European-locale value like "1,5" as the literal STRING "1,5", and Number("1,5") is NaN, so every
// numeric filter downstream silently dropped the whole row and the only symptom was a short row count
// in the toast. normalizeCommaDecimals converts the columns it can PROVE are comma-decimal and hands
// back a note explaining what it did (or, for the genuinely ambiguous "1,234" case, what it
// deliberately did NOT do) — see src/lib/numberLocale.js for the heuristic and why it's shaped that way.
export function parseCSV(file, onDone) {
  // TASKS.csv #444 — the shared reader (lib/tabular.js): the same #284 comma-decimal handling and #404
  // stamp skipping as before, plus the Windows-1252 fallback for Excel exports.
  // TASKS.csv #3038 — a big downhole log is read into typed columns in the parse worker (lib/logOnRead.js): its 2.58 M rows never exist as
  // objects. The rows handed on are its first 5,000 (the dialog's preview and guesses); `logTable` holds every reading.
  tabular().then(async (m) => {
    const spec = file.size >= LOG_READ_MIN_BYTES && typeof Worker !== "undefined" ? await sniffLog(file, m).catch(() => null) : null;
    return m.parseTableFile(file, spec ? { logRead: spec } : undefined);
  }).then((t) => onDone(t.rows, null, t.note ? ` ${t.note.trim()}` : "", t.logTable ? { headers: t.headers, logTable: t.logTable } : undefined), (err) => onDone(null, err.message)); // #1493
}
// the first megabyte, read as a table: a downhole log's reader spec, or null
async function sniffLog(file, m) {
  const head = await file.slice(0, 1 << 20).text();
  const cut = file.size > head.length ? head.slice(0, Math.max(0, head.lastIndexOf("\n"))) : head; // a cut last line left out
  const { rows, headers } = m.parseTableText(cut, {});
  return logReadSpec(headers, rows, guessMapping("custom", headers));
}

// TASKS.csv #1070 (review #1016, drillhole-database admin) — rows an importer leaves out, counted and said. An RQD file with
// "NR", "<10" and a blank kept 2 of 5 rows and the notice said only "Loaded 2 rows". dropped: [{ reason, example }]
// (reason: a short English key below; example: the cell as written). -> " Skipped 3 of 5 row(s): value not a number
// (NR, <10, (blank))." or "".
// TASKS.csv #2182 (review #2174, WA gold) — a coded log's row with a blank code cell is not a logged interval: it was imported as 'Unknown'
// (11,432 of geology_4's 11,558 rows as Mineralization) and drew an 'Unknown' tube down every hole. The share blank, for the dialog.
export const isBlankCode = (v) => v == null || String(v).trim() === "";
// TASKS.csv #2493 (review #2486, WA lithium) — a blank code kept as this explicit class when the import dialog says so (off by default: the
// rows are skipped, #2182). Project data: English, like every stored code.
export const NO_CODE = "(no code)";
// the notice's line about blank codes, said whenever there are any: how many, and what became of them
export function blankCodeText(col, n, total, tookNext = 0, kept = 0) {
  const skipped = n - tookNext - kept;
  const parts = [
    tookNext ? tr("{n} took the code of the next code column", { n: tookNext.toLocaleString() }) : "",
    kept ? tr("{n} kept as (no code)", { n: kept.toLocaleString() }) : "",
    skipped > 0 ? tr("{n} skipped", { n: skipped.toLocaleString() }) : "",
  ].filter(Boolean);
  return tr("{n} of {m} row(s) have a blank {col}: {what}.", { n: n.toLocaleString(), m: total.toLocaleString(), col, what: parts.join(", ") });
}
// mapping: the rows with no hole id are not counted (they come in nowhere); a continuation row has its hole's (fillDownHoleIds)
export function blankShare(allRows, col, mapping = null) {
  const hk = mapping?.hole_id, rows = hk && allRows?.length ? fillDownHoleIds(allRows, mapping).rows.filter((r) => String(r?.[hk] ?? "").trim()) : allRows; // #6080
  if (!col || !rows?.length) return null;
  let blank = 0;
  for (const r of rows) if (isBlankCode(r[col])) blank++;
  return { blank, total: rows.length };
}
// TASKS.csv #6080 — a sheet's empty lines and notes have no hole ID: they are no intervals, so they are counted in a sentence of their own and not in "n of m"
const NO_HOLE = "no hole id";
export const noHoleCount = (dropped) => (dropped || []).filter((d) => d.reason === NO_HOLE).length;
export const noHoleText = (n) => (n ? " " + tr("{n} row(s) have no hole ID.", { n: n.toLocaleString() }) : "");
export function skippedRowsText(all, rowCount, { noHole = true } = {}) { // noHole false: said once for several layers
  const none = noHoleCount(all), dropped = (all || []).filter((d) => d.reason !== NO_HOLE), total = rowCount - none, apart = noHole ? noHoleText(none) : "";
  if (!dropped.length) return apart;
  const by = new Map();
  for (const d of dropped) { const e = by.get(d.reason) || by.set(d.reason, { n: 0, ex: [] }).get(d.reason); e.n++; const x = d.example == null || String(d.example).trim() === "" ? "(blank)" : String(d.example).trim(); if (e.ex.length < 3 && !e.ex.includes(x)) e.ex.push(x); }
  const parts = [...by].map(([r, e]) => `${e.n} ${(SKIP_REASONS[r] || (() => r))()}${e.ex.length && r !== "no code" ? ` (${e.ex.join(", ")})` : ""}`);
  return ` ${tr("Skipped {n} of {m} row(s): {why}.", { n: dropped.length, m: total, why: parts.join("; ") })}${apart}`;
}

// TASKS.csv #1665 (review #1646, Kodiak) — Appendix A holds three interval tables side by side; the alteration and mineralization tables run
// longer than the lithology one, and their extra rows leave the hole id blank: 395 alteration intervals were dropped as 'no hole id'. A
// row with no hole id whose From depth continues the row above (same table: its From at or below the last From seen) takes the hole id
// of the row above. A row with no From is left as it is. -> { rows (copies where filled), filled }
export function fillDownHoleIds(allRows, mapping) {
  const hk = mapping?.hole_id, fk = mapping?.from;
  if (!hk || !fk) return { rows: allRows, filled: 0 };
  const num = (v) => { const t = String(v ?? "").trim(); return t === "" ? NaN : Number(t); };
  let last = null, lastFrom = NaN, filled = 0;
  const rows = allRows.map((r) => {
    const id = String(r?.[hk] ?? "").trim(), from = num(r?.[fk]);
    if (id) { last = id; lastFrom = from; return r; }
    if (last != null && Number.isFinite(from) && (!Number.isFinite(lastFrom) || from >= lastFrom - 1e-6)) { lastFrom = from; filled++; return { ...r, [hk]: last }; }
    return r;
  });
  return { rows, filled };
}

// TASKS.csv #1650 (review #1645, Copley) — a log with numbered repeats (Min_Code1..7 with Min_pct1..7, Vein_Type1..5) mapped by its first
// column kept only that one: 69 mineral codes in 56 of Copley's 228 intervals were dropped without a word, 13 of the 23 chalcopyrite
// intervals among them. The interval still draws by its first code (one colour per interval), but every logged code is kept on it as
// all_codes ('PY 1 · CP 0.3', Identify shows it) and the notice says how many were not drawn. -> { codes: [col], pcts: [col] } | null
export function numberedSiblings(headers, valueCol, extraCol = null) {
  const m = /^(.*?)(\d+)$/.exec(String(valueCol || ""));
  if (!m || m[2] !== "1") return null;
  const hs = new Set(headers || []), codes = [], pcts = [];
  const pm = extraCol ? /^(.*?)(\d+)$/.exec(String(extraCol)) : null;
  for (let k = 2; k < 50 && hs.has(`${m[1]}${k}`); k++) { codes.push(`${m[1]}${k}`); pcts.push(pm && pm[2] === "1" && hs.has(`${pm[1]}${k}`) ? `${pm[1]}${k}` : null); }
  return codes.length ? { codes, pcts, first: valueCol, firstPct: pm && pm[2] === "1" ? extraCol : null } : null;
}
// one raw row -> { all: 'PY 1 · CP 0.3' | null, extra: number of codes past the first }
export function allCodesOf(raw, sib) {
  const part = (c, p) => { const v = String(raw?.[c] ?? "").trim(); if (!v) return null; const q = p ? String(raw?.[p] ?? "").trim() : ""; return q ? `${v} ${q}` : v; };
  const first = part(sib.first, sib.firstPct), rest = sib.codes.map((c, i) => part(c, sib.pcts[i])).filter(Boolean);
  // #1650 — the plain codes too (no percentages): the category pass shows an interval while any of its minerals is shown
  const code = (c) => { const v = String(raw?.[c] ?? "").trim(); return v || null; };
  const codes = [code(sib.first), ...sib.codes.map(code)].filter(Boolean);
  return { all: first || rest.length ? [first, ...rest].filter(Boolean).join(" · ") : null, extra: rest.length, codes };
}

// TASKS.csv #2021 (review #2013, Woodjam) — a mapping's value column that is blank on every row (a sheet's empty style_value) was preselected,
// and Import gave 283 rows of nothing: the value moves to the first other column with something in it (not one already mapped), else stays
export function skipBlankValue(mapping, headers, rows, sample = 500) {
  if (!mapping?.value || !Array.isArray(rows) || !rows.length) return mapping;
  const part = rows.slice(0, sample);
  const filled = (h) => part.some((r) => r?.[h] != null && String(r[h]).trim() !== "");
  if (filled(mapping.value)) return mapping;
  const taken = new Set(Object.values(mapping).filter(Boolean));
  const next = (headers || []).find((h) => h && !taken.has(h) && filled(h));
  return next ? { ...mapping, value: next } : mapping;
}

// TASKS.csv #2022 (review #2013, Woodjam) — a mineralization column holding a list ('Cpy; Py', 'Py; Cpy', 'Py; Py') became one category per
// spelling: 116 classes, a legend of 'Py' and 'Unknown'. A list (';' or ',' between names) becomes the sorted, de-duplicated names ('Cpy; Py'),
// the first spelling of a name kept; a single name is unchanged. The text as logged is kept on the row (as_logged) by the caller.
export function mineralListValue(v) {
  const s = String(v ?? "");
  if (!/[;,]/.test(s)) return v;
  const seen = new Map();
  for (const part of s.split(/[;,]+/)) { const t = part.trim(); if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t); }
  if (!seen.size) return v;
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })).join("; ");
}

// TASKS.csv #2025 (review #2013, Woodjam) — a .zip holding a shapefile AND a CSV (and a .qmd): the shapefile was read for the Collars dialog and the
// CSV never mentioned, though a GeoPackage in a zip says 'Read … from inside …'. The members that are not a shapefile's parts are named.
const SHAPE_PART = /\.(shp|shx|dbf|prj|cpg|sbn|sbx|qix|fix|qmd|shp\.xml|aux\.xml)$/i;
export function zipOthersNote(zipName, layerName, members) {
  const others = (members || []).filter((m) => m && !m.endsWith("/") && !SHAPE_PART.test(m) && !/(^|\/)(__MACOSX|\.)/.test(m)).map((m) => m.split("/").pop());
  const read = tr(" Read the shapefile \"{layer}\" from inside {zip}.", { layer: layerName || "", zip: zipName });
  return others.length ? read + " " + tr("Not read from it: {files}. Unzip it and import those on their own.", { files: others.slice(0, 5).join(", ") + (others.length > 5 ? "…" : "") }) : read;
}

