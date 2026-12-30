import { inflateCapped, MB } from "./inflate.js"; // TASKS.csv #351
import { getProj4DefSync, crsName } from "./reproject.js"; // TASKS.csv #415
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { shapefileRings } from "./polygonRings.js"; // TASKS.csv #1025
// Minimal ESRI Shapefile (+ DBF attribute table, + PRJ projection file) writer, zipped, for the new
// "Export Shapefile" right-click action on vector layers (collars, survey/drillhole traces, litho/alt/
// vein/structure/geochem intervals, geophysics points). Hand-written rather than an npm dependency —
// the format is small and well-documented (ESRI's own "ESRI Shapefile Technical Description", 1998),
// and a from-scratch writer keeps this at a few hundred lines with zero new runtime dependencies,
// which matters more for an Electron app that ships its own node_modules than it would for a web app.
// Output verified by round-tripping through Python's `pyshp` library during development (parses back
// to the exact same geometry + attributes for both Point and PolyLine cases, Z included).
//
// Scope: PointZ (shape type 11) for collars/point-type layers, PolyLineZ (type 13) for interval-type
// layers and drillhole traces — every geometry this app actually has is one of those two. Z is always
// written (even a flat Z=0 raster-less layer just gets a constant column) rather than maintaining a
// separate non-Z code path, since drillhole data is inherently 3D and flattening it to 2D on export
// would silently discard the one thing that makes it worth exporting in the first place.

const SHP_POINT_Z = 11;
const SHP_POLYLINE_Z = 13;
const SHP_POLYGON_Z = 15; // TASKS.csv #487 — polygons (with every ring / part) for the Cartography file reprojection

// ---------- binary writer helpers ----------
class ByteWriter {
  constructor() { this.chunks = []; this.length = 0; }
  push(buf) { this.chunks.push(buf); this.length += buf.byteLength; }
  toUint8Array() {
    const out = new Uint8Array(this.length);
    let off = 0;
    for (const c of this.chunks) { out.set(new Uint8Array(c instanceof ArrayBuffer ? c : c.buffer, c.byteOffset || 0, c.byteLength), off); off += c.byteLength; }
    return out;
  }
}
function i32be(v) { const b = new DataView(new ArrayBuffer(4)); b.setInt32(0, v, false); return b.buffer; }
function i32le(v) { const b = new DataView(new ArrayBuffer(4)); b.setInt32(0, v, true); return b.buffer; }
function f64le(v) { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v, true); return b.buffer; }

// ---------- SHP + SHX ----------
// features: [{ geometry: [[x,y,z], ...], attributes: {...} }]  (geometry is 1 point for 'point', a
// vertex list for 'polyline' — one "part" per feature; multi-part lines aren't needed by anything this
// app exports).
// TASKS.csv #487 — geomType "polygon" too, and multi-part features: a feature's `parts` (every line of a
// multi-part polyline, every ring of a polygon, as the reader returns them) are written when present;
// otherwise `geometry` is the single part, as before.
// TASKS.csv #1246 — flat: a 2D layer, no z (types 1 / 3 / 5). A flat map layer written as PolygonZ with every z 0 read in QGIS as 3D at sea level.
function buildShpShx(features, geomType, flat = false) {
  const shapeType = flat ? (geomType === "point" ? 1 : geomType === "polygon" ? 5 : 3) : geomType === "point" ? SHP_POINT_Z : geomType === "polygon" ? SHP_POLYGON_Z : SHP_POLYLINE_Z;
  // #1025 — polygon rings reordered and rewound to the shapefile rule (outer clockwise, holes counter-clockwise, closed)
  const partsOf = (f) => { const ps = geomType !== "point" && f.parts?.length ? f.parts.filter((p) => p.length) : [f.geometry]; if (geomType !== "polygon") return ps; const rs = shapefileRings(ps); return rs.length ? rs : ps; };
  const shp = new ByteWriter();
  const shx = new ByteWriter();

  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity;
  features.forEach((f) => partsOf(f).forEach((part) => part.forEach(([x, y, z]) => {
    if (x < xmin) xmin = x; if (x > xmax) xmax = x;
    if (y < ymin) ymin = y; if (y > ymax) ymax = y;
    const zz = z ?? 0; if (zz < zmin) zmin = zz; if (zz > zmax) zmax = zz;
  })));
  if (!features.length) { xmin = ymin = xmax = ymax = zmin = zmax = 0; }

  // ---- content bodies per record, built first so total file length (for the header) is known ----
  const shpRecords = [];
  features.forEach((f, idx) => {
    const body = new ByteWriter();
    body.push(i32le(shapeType));
    if (geomType === "point") {
      // PointZ record: ShapeType, X, Y, Z. TASKS.csv #1107 (review #1016) — no M: it is optional in Z records (the record
      // length says it is absent) and writing 0 made GDAL / QGIS read "3D Measured Point" (PointZM) with measure 0
      const [x, y, z] = f.geometry[0];
      body.push(f64le(x)); body.push(f64le(y)); if (!flat) body.push(f64le(z ?? 0));
    } else {
      const parts = partsOf(f);
      const pts = parts.flat();
      let fxmin = Infinity, fymin = Infinity, fxmax = -Infinity, fymax = -Infinity, fzmin = Infinity, fzmax = -Infinity;
      pts.forEach(([x, y, z]) => {
        if (x < fxmin) fxmin = x; if (x > fxmax) fxmax = x;
        if (y < fymin) fymin = y; if (y > fymax) fymax = y;
        const zz = z ?? 0; if (zz < fzmin) fzmin = zz; if (zz > fzmax) fzmax = zz;
      });
      body.push(f64le(fxmin)); body.push(f64le(fymin)); body.push(f64le(fxmax)); body.push(f64le(fymax));
      body.push(i32le(parts.length)); // NumParts
      body.push(i32le(pts.length)); // NumPoints
      let start = 0;
      parts.forEach((part) => { body.push(i32le(start)); start += part.length; }); // Parts[i] = first vertex of part i
      pts.forEach(([x, y]) => { body.push(f64le(x)); body.push(f64le(y)); });
      if (!flat) {
        body.push(f64le(fzmin)); body.push(f64le(fzmax));
        pts.forEach(([, , z]) => body.push(f64le(z ?? 0)));
      }
      // #1107 — no M range / M array (optional; their presence made the layer LineStringZM / PolygonZM with measure 0)
    }
    shpRecords.push({ idx, body });
  });

  shp.push(shpHeader(shapeType, xmin, ymin, xmax, ymax, zmin, zmax, () => {
    let words = 50;
    shpRecords.forEach((r) => { words += 4 + r.body.length / 2; });
    return words;
  }));
  shx.push(shpHeader(shapeType, xmin, ymin, xmax, ymax, zmin, zmax, () => 50 + shpRecords.length * 4));

  let offsetWords = 50;
  shpRecords.forEach((r, i) => {
    const contentWords = r.body.length / 2;
    shp.push(i32be(i + 1)); // record number, 1-based
    shp.push(i32be(contentWords));
    shp.push(r.body.toUint8Array());
    shx.push(i32be(offsetWords));
    shx.push(i32be(contentWords));
    offsetWords += 4 + contentWords;
  });

  return { shp: shp.toUint8Array(), shx: shx.toUint8Array() };
}
function shpHeader(shapeType, xmin, ymin, xmax, ymax, zmin, zmax, fileWordsFn) {
  const h = new ByteWriter();
  h.push(i32be(9994)); // file code
  for (let i = 0; i < 5; i++) h.push(i32be(0)); // unused
  h.push(i32be(fileWordsFn()));
  h.push(i32le(1000)); // version
  h.push(i32le(shapeType));
  h.push(f64le(xmin)); h.push(f64le(ymin)); h.push(f64le(xmax)); h.push(f64le(ymax));
  h.push(f64le(zmin)); h.push(f64le(zmax));
  h.push(f64le(0)); h.push(f64le(0)); // Mmin, Mmax unused
  return h.toUint8Array();
}

// ---------- DBF ----------
// Field type inferred per-column from the first non-null value seen across all features — 'N'umeric
// (with 6 decimal places, wide enough for coordinates/grades without truncating) or 'C'haracter.
// the UTF-8 bytes of `text`, at most maxBytes long, never cutting a multi-byte character in half
const UTF8 = new TextEncoder();
function utf8Fit(text, maxBytes) {
  const b = UTF8.encode(text);
  if (b.length <= maxBytes) return b;
  let n = maxBytes;
  while (n > 0 && (b[n] & 0xc0) === 0x80) n--; // b[n] is a continuation byte: back up to the start of its character
  return b.subarray(0, n);
}
function buildDbf(features, columns, { keepCase = false } = {}) {
  const fieldDefs = columns.map((col) => {
    let numeric = true;
    for (const f of features) {
      const v = f.attributes[col];
      if (v == null || v === "" || (typeof v === "number" && !Number.isFinite(v))) continue; // #1067 — NaN is a blank, not text
      if (typeof v !== "number") { numeric = false; break; }
    }
    const name = (keepCase ? col.slice(0, 10) : col.slice(0, 10).toUpperCase()).replace(/[^A-Za-z0-9_]/g, "_") || "FIELD";
    // TASKS.csv #1107 — whole-number columns as N(9,0) (GDAL / QGIS: Integer) or N(18,0) (Integer64), not Real (19.6)
    if (numeric) {
      let whole = true, big = false;
      for (const f of features) { const v = f.attributes[col]; if (typeof v !== "number" || !Number.isFinite(v)) continue; if (!Number.isInteger(v) || Math.abs(v) > 99999999999999999) { whole = false; break; } if (Math.abs(v) > 99999999) big = true; }
      return whole ? { name, type: "N", len: big ? 18 : 9, dec: 0 } : { name, type: "N", len: 19, dec: 6 };
    }
    // #487 — as wide as the longest value (UTF-8 bytes), 1..254; was always 60, which cut longer text
    let len = 1;
    for (const f of features) { const v = f.attributes[col]; if (v != null) len = Math.max(len, UTF8.encode(String(v)).length); }
    return { name, type: "C", len: Math.min(254, len), dec: 0 };
  });
  // DBF field names must be unique within the 10-char limit — dedupe collisions (e.g. two source
  // columns both truncating to the same 10 chars) by appending a numeric suffix.
  // TASKS.csv #4793 — names compare without case. Each name's first column keeps it (also one that looks suffixed, abcdefgh_1); the others get
  // the whole suffix (_1, _12, _100) after a prefix cut to fit, skipping names already taken: a reader keeps one value per name
  const used = new Set();
  const later = fieldDefs.filter((fd) => used.has(fd.name.toUpperCase()) || !used.add(fd.name.toUpperCase()));
  for (const fd of later) {
    let name;
    for (let n = 1; !name || used.has(name.toUpperCase()); n++) name = fd.name.slice(0, 9 - String(n).length) + "_" + n;
    used.add((fd.name = name).toUpperCase());
  }

  const recordLen = 1 + fieldDefs.reduce((s, f) => s + f.len, 0); // +1 for the deletion flag byte
  const headerLen = 32 + fieldDefs.length * 32 + 1;
  const w = new ByteWriter();
  const header = new DataView(new ArrayBuffer(32));
  header.setUint8(0, 0x03); // version: dBASE III, no memo
  const now = new Date();
  header.setUint8(1, Math.max(0, now.getFullYear() - 1900));
  header.setUint8(2, now.getMonth() + 1);
  header.setUint8(3, now.getDate());
  header.setUint32(4, features.length, true);
  header.setUint8(29, 0x00); // language driver: none — the .cpg says UTF-8 (#415)
  header.setUint16(8, headerLen, true);
  header.setUint16(10, recordLen, true);
  w.push(header.buffer);

  fieldDefs.forEach((fd) => {
    const fb = new Uint8Array(32);
    for (let i = 0; i < Math.min(10, fd.name.length); i++) fb[i] = fd.name.charCodeAt(i);
    fb[11] = fd.type.charCodeAt(0);
    fb[16] = fd.len;
    fb[17] = fd.dec;
    w.push(fb.buffer);
  });
  w.push(new Uint8Array([0x0d]).buffer); // header terminator

  features.forEach((f) => {
    const rec = new Uint8Array(recordLen);
    rec[0] = 0x20; // not deleted
    let off = 1;
    fieldDefs.forEach((fd, i) => {
      const col = columns[i];
      const raw = f.attributes[col];
      let text;
      if (fd.type === "N") {
        text = raw == null || raw === "" || !Number.isFinite(raw) ? "" : Number(raw).toFixed(fd.dec);
        text = text.slice(0, fd.len);
      } else {
        text = raw == null || (typeof raw === "number" && !Number.isFinite(raw)) ? "" : String(raw); // #1067
      }
      // TASKS.csv #415 — UTF-8 (declared by the .cpg written alongside), cut to the field's BYTE length at a
      // character boundary. This used to write each UTF-16 code unit's low byte, so anything outside Latin-1
      // (e.g. "€", "Ł") came out as a wrong character.
      const bytes = utf8Fit(text.trimEnd(), fd.len);
      rec.fill(0x20, off, off + fd.len);
      if (fd.type === "N") rec.set(bytes, off + fd.len - bytes.length); else rec.set(bytes, off);
      off += fd.len;
    });
    w.push(rec.buffer);
  });
  w.push(new Uint8Array([0x1a]).buffer); // EOF marker

  return w.toUint8Array();
}

// ---------- .prj (WKT) ----------
// TASKS.csv #415 — ESRI-style WKT1 (what ArcGIS and QGIS write into a .prj) for EVERY CRS reproject.js can
// build, generated from its proj4 definition (projection parameters) and its EPSG name (datum). It used to
// cover only WGS 84 / NAD83 UTM North and the BC CSRS zones — and wrote those CSRS zones on a plain NAD83
// datum — so a 3005, NAD27, southern-hemisphere or (#489) SIRGAS / GDA / ETRS89 export got a README instead.
// No AUTHORITY clause, as ESRI writes it; every code was checked to be identified back as itself both by
// PROJ (pyproj CRS.from_wkt(...).to_epsg()) and by this app's own guessEpsgFromPrjWkt (TASKS.csv #415 notes).
// A code reproject.js can't build still gets no .prj (a README says why) rather than a guessed one.
const WKT_ELLIPSOIDS = {
  GRS80: ["GRS_1980", "6378137.0", "298.257222101"],
  WGS84: ["WGS_1984", "6378137.0", "298.257223563"],
  clrk66: ["Clarke_1866", "6378206.4", "294.9786982"],
  aust_SA: ["GRS_1967_Truncated", "6378160.0", "298.25"],
};
// EPSG name prefix -> [ESRI datum name, ESRI PROJCS prefix]; longest prefix first
const WKT_DATUMS = [
  ["NAD83(CSRS)", "North_American_1983_CSRS", "NAD_1983_CSRS"], ["NAD83", "North_American_1983", "NAD_1983"],
  ["NAD27", "North_American_1927", "NAD_1927"], ["WGS 84", "WGS_1984", "WGS_1984"], ["SIRGAS 2000", "SIRGAS_2000", "SIRGAS_2000"],
  ["SAD69", "South_American_1969", "SAD_1969"], ["GDA2020", "GDA2020", "GDA2020"], ["GDA94", "GDA_1994", "GDA_1994"],
  ["ETRS89", "ETRS_1989", "ETRS_1989"], ["NZGD2000", "NZGD_2000", "NZGD_2000"],
  ["AGD84", "Australian_1984", "AGD_1984"], ["AGD66", "Australian_1966", "AGD_1966"], // TASKS.csv #2155 — the ESRI names (AGD_1984_AMG_Zone_51)
];
// TASKS.csv #3128 — Finland's and Sweden's national grids under ArcGIS's own names (ETRS_1989_TM35FIN_E_N, SWEREF99_TM): [datum, PROJCS name]. Only these
// two codes: the other EUREF-FIN / SWEREF99 grids keep the generic WKT, whose EPSG code is what lets them be read back.
const NORDIC_WKT = { 3067: ["ETRS_1989", "ETRS_1989_TM35FIN_E_N"], 3006: ["SWEREF99", "SWEREF99_TM"] };
const wktNum = (v) => { const n = Number(v); return Number.isInteger(n) ? `${n}.0` : String(n); };
const wktParam = (name, v) => `PARAMETER["${name}",${wktNum(v)}]`;
// TASKS.csv #1062 (review #1016, QGIS / GIS) — the ESRI templates below cover 447 of the registry's codes; 3,806 metric
// projected codes got no .prj at all (QGIS: unknown CRS), and six US-foot codes got a template that said metres (3.28x
// off). Any other registry code now gets an OGC WKT1 built from its proj4 definition: the ellipsoid (+a / +rf), TOWGS84,
// prime meridian, projection parameters and the real linear unit (false easting / northing converted into it), ending
// in AUTHORITY["EPSG", code] so GDAL / QGIS identify it. Projections it cannot describe (somerc, krovak, eqearth, nzmg)
// keep the READ_ME.
const PRIME_MERIDIANS = { greenwich: 0, paris: 2.33722917, ferro: -17.66666666666667, rome: 12.45233333333333, madrid: -3.687938888888889, bern: 7.439583333333333, lisbon: -9.131906111111112, bogota: -74.08091666666667, brussels: 4.367975, stockholm: 18.05827777777778, athens: 23.7163375, jakarta: 106.8077194444444, oslo: 10.72291666666667 };
const LINEAR_UNITS = { m: ["metre", 1], "us-ft": ["US survey foot", 0.3048006096012192], ft: ["foot", 0.3048], link: ["link", 0.201168] };
function genericWkt(code, def, name) {
  const arg = (k, dflt = null) => { const m = def.match(new RegExp(`\\+${k}=(\\S+)`)); return m ? m[1] : dflt; };
  const num = (k, dflt = 0) => { const v = arg(k); return v == null ? dflt : Number(v); };
  const has = (k) => new RegExp(`\\+${k}(\\s|$)`).test(def);
  const w = (v) => String(+Number(v).toPrecision(15));
  const P = (k, v) => `PARAMETER["${k}",${w(v)}]`;
  // ellipsoid
  let a, rf;
  if (arg("a") != null) { a = num("a"); rf = arg("rf") != null ? num("rf") : arg("b") != null ? (num("b") === a ? 0 : a / (a - num("b"))) : 0; }
  else if (arg("datum") === "WGS84" || arg("ellps") === "WGS84") { a = 6378137; rf = 298.257223563; }
  else if (arg("ellps") === "GRS80") { a = 6378137; rf = 298.257222101; }
  else return null;
  const pmRaw = arg("pm", "greenwich"), pm = Number.isFinite(Number(pmRaw)) ? Number(pmRaw) : PRIME_MERIDIANS[pmRaw];
  if (pm == null) return null;
  const tw = arg("towgs84");
  const towgs = tw ? `,TOWGS84[${tw.split(",").map(w).concat(Array(7).fill("0")).slice(0, 7).join(",")}]` : arg("datum") === "WGS84" ? ",TOWGS84[0,0,0,0,0,0,0]" : "";
  const geogName = (name.split(" / ")[0] || "unknown").replace(/"/g, "");
  const geogcs = `GEOGCS["${geogName}",DATUM["${geogName.replace(/[^A-Za-z0-9]+/g, "_")}",SPHEROID["ellipsoid",${w(a)},${w(rf)}]${towgs}],PRIMEM["${pmRaw}",${w(pm)}],UNIT["degree",0.0174532925199433]]`;
  // linear unit: proj4's x_0 / y_0 are metres; WKT wants them in the CRS unit
  const toM = arg("to_meter") != null ? num("to_meter") : null;
  const unit = toM ? ["unit", toM] : LINEAR_UNITS[arg("units", "m")];
  if (!unit || !(unit[1] > 0)) return null;
  const fe = P("false_easting", num("x_0") / unit[1]), fn = P("false_northing", num("y_0") / unit[1]);
  const proj = arg("proj");
  // cases WKT1 cannot carry exactly (checked against GDAL's own definitions): a sphere (EASE grids use the spherical
  // formulas), the Guam azimuthal, a polar stereographic (WKT1's Polar_Stereographic is read as the other EPSG variant:
  // UPS came out 9,700 km off), a 2-parallel Lambert with a scale factor
  if (rf === 0 || has("guam") || proj === "stere" || (proj === "lcc" && arg("lat_2") != null && num("lat_2") !== num("lat_1") && num("k_0", num("k", 1)) !== 1)) return null;
  let body;
  if (proj === "utm") body = `PROJECTION["Transverse_Mercator"],${P("latitude_of_origin", 0)},${P("central_meridian", -183 + 6 * num("zone"))},${P("scale_factor", 0.9996)},${P("false_easting", 500000 / unit[1])},${P("false_northing", (has("south") ? 10000000 : 0) / unit[1])}`;
  else if (proj === "tmerc") body = `PROJECTION["Transverse_Mercator"],${P("latitude_of_origin", num("lat_0"))},${P("central_meridian", num("lon_0"))},${P("scale_factor", num("k", num("k_0", 1)))},${fe},${fn}`;
  else if (proj === "lcc") {
    const one = arg("lat_2") == null || num("lat_2") === num("lat_1");
    body = one ? `PROJECTION["Lambert_Conformal_Conic_1SP"],${P("latitude_of_origin", num("lat_1", num("lat_0")))},${P("central_meridian", num("lon_0"))},${P("scale_factor", num("k_0", num("k", 1)))},${fe},${fn}`
      : `PROJECTION["Lambert_Conformal_Conic_2SP"],${P("standard_parallel_1", num("lat_1"))},${P("standard_parallel_2", num("lat_2"))},${P("latitude_of_origin", num("lat_0"))},${P("central_meridian", num("lon_0"))},${fe},${fn}`;
  } else if (proj === "aea") body = `PROJECTION["Albers_Conic_Equal_Area"],${P("standard_parallel_1", num("lat_1"))},${P("standard_parallel_2", num("lat_2"))},${P("latitude_of_center", num("lat_0"))},${P("longitude_of_center", num("lon_0"))},${fe},${fn}`;
  else if (proj === "cass") body = `PROJECTION["Cassini_Soldner"],${P("latitude_of_origin", num("lat_0"))},${P("central_meridian", num("lon_0"))},${fe},${fn}`;
  else if (proj === "sterea") body = `PROJECTION["Oblique_Stereographic"],${P("latitude_of_origin", num("lat_0"))},${P("central_meridian", num("lon_0"))},${P("scale_factor", num("k", num("k_0", 1)))},${fe},${fn}`;
  else if (proj === "merc") body = arg("lat_ts") != null ? `PROJECTION["Mercator_2SP"],${P("standard_parallel_1", num("lat_ts"))},${P("central_meridian", num("lon_0"))},${fe},${fn}` : `PROJECTION["Mercator_1SP"],${P("central_meridian", num("lon_0"))},${P("scale_factor", num("k", num("k_0", 1)))},${fe},${fn}`;
  else if (proj === "laea") body = `PROJECTION["Lambert_Azimuthal_Equal_Area"],${P("latitude_of_center", num("lat_0"))},${P("longitude_of_center", num("lon_0"))},${fe},${fn}`;
  else if (proj === "aeqd") body = `PROJECTION["Azimuthal_Equidistant"],${P("latitude_of_center", num("lat_0"))},${P("longitude_of_center", num("lon_0"))},${fe},${fn}`;
  else if (proj === "poly") body = `PROJECTION["Polyconic"],${P("latitude_of_origin", num("lat_0"))},${P("central_meridian", num("lon_0"))},${fe},${fn}`;
  else if (proj === "cea") body = `PROJECTION["Cylindrical_Equal_Area"],${P("standard_parallel_1", num("lat_ts"))},${P("central_meridian", num("lon_0"))},${fe},${fn}`;
  else return null;
  return `PROJCS["${name.replace(/"/g, "")}",${geogcs},${body},UNIT["${unit[0]}",${w(unit[1])}],AUTHORITY["EPSG","${code}"]]`;
}

export function prjWktFor(epsg) {
  const code = Number(epsg);
  const def = Number.isFinite(code) ? getProj4DefSync(code) : null;
  const name = crsName(code);
  if (!def || !name) return null;
  const arg = (k, dflt = 0) => { const m = def.match(new RegExp(`\\+${k}=(\\S+)`)); return m ? m[1] : dflt; };
  const has = (k) => new RegExp(`\\+${k}(\\s|$)`).test(def);
  const metric = !/\+to_meter=/.test(def) && ["0", "m"].includes(String(arg("units"))); // #1062 — the ESRI templates below write metres
  const nordic = NORDIC_WKT[code]; // #3128
  const d = metric ? (nordic ? [null, nordic[0], null] : WKT_DATUMS.find(([prefix]) => name.startsWith(prefix))) : null;
  if (!d) return /\+proj=longlat/.test(def) ? null : genericWkt(code, def, name);
  const ell = WKT_ELLIPSOIDS[arg("datum") === "WGS84" || code === 3857 ? "WGS84" : arg("ellps")];
  if (!ell) return genericWkt(code, def, name); // #1062
  const geogcs = `GEOGCS["GCS_${d[1]}",DATUM["D_${d[1]}",SPHEROID["${ell[0]}",${ell[1]},${ell[2]}]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]`;
  const proj = arg("proj");
  if (proj === "longlat") return geogcs;
  if (code === 3857) {
    return `PROJCS["WGS_1984_Web_Mercator_Auxiliary_Sphere",${geogcs},PROJECTION["Mercator_Auxiliary_Sphere"],${wktParam("False_Easting", 0)},${wktParam("False_Northing", 0)},${wktParam("Central_Meridian", 0)},${wktParam("Standard_Parallel_1", 0)},${wktParam("Auxiliary_Sphere_Type", 0)},UNIT["Meter",1.0]]`;
  }
  // PROJCS name the ESRI way: "<datum prefix>_<rest of the EPSG name>", e.g. SIRGAS_2000_UTM_Zone_23S
  const rest = nordic ? "" : name.split(" / ")[1].split(" — ")[0];
  const tail = nordic ? "" : { "BC Albers": "BC_Environment_Albers", "New Zealand Transverse Mercator 2000": "New_Zealand_Transverse_Mercator" }[rest]
    || rest.replace(/\bzone\b/, "Zone").replace(/[^A-Za-z0-9]+/g, "_");
  let body;
  if (proj === "utm") {
    const zone = Number(arg("zone"));
    body = `PROJECTION["Transverse_Mercator"],${wktParam("False_Easting", 500000)},${wktParam("False_Northing", has("south") ? 10000000 : 0)},${wktParam("Central_Meridian", -183 + 6 * zone)},${wktParam("Scale_Factor", 0.9996)},${wktParam("Latitude_Of_Origin", 0)}`;
  } else if (proj === "tmerc") {
    body = `PROJECTION["Transverse_Mercator"],${wktParam("False_Easting", arg("x_0"))},${wktParam("False_Northing", arg("y_0"))},${wktParam("Central_Meridian", arg("lon_0"))},${wktParam("Scale_Factor", arg("k", 1))},${wktParam("Latitude_Of_Origin", arg("lat_0"))}`;
  } else if (proj === "aea" || proj === "lcc") {
    body = `PROJECTION["${proj === "aea" ? "Albers" : "Lambert_Conformal_Conic"}"],${wktParam("False_Easting", arg("x_0"))},${wktParam("False_Northing", arg("y_0"))},${wktParam("Central_Meridian", arg("lon_0"))},${wktParam("Standard_Parallel_1", arg("lat_1"))},${wktParam("Standard_Parallel_2", arg("lat_2"))}${proj === "lcc" ? `,${wktParam("Scale_Factor", 1)}` : ""},${wktParam("Latitude_Of_Origin", arg("lat_0"))}`;
  } else {
    return genericWkt(code, def, name); // #1062
  }
  return `PROJCS["${nordic ? nordic[1] : `${d[2]}_${tail}`}",${geogcs},${body},UNIT["Meter",1.0]]`;
}

// ---------- ZIP (STORED — no compression, valid per the ZIP spec and readable by every common tool) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function u16le(v) { const b = new DataView(new ArrayBuffer(2)); b.setUint16(0, v, true); return new Uint8Array(b.buffer); }
function u32le(v) { const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, v >>> 0, true); return new Uint8Array(b.buffer); }
function strBytes(s) { return new TextEncoder().encode(s); }

export function buildZip(files) { // exported for TASKS.csv #328 (model export package)
  // files: [{ name, data: Uint8Array }]
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  files.forEach(({ name, data }) => {
    const nameBytes = strBytes(name), utf8 = nameBytes.length > name.length ? 0x0800 : 0; // TASKS.csv #6075 — a name outside plain ASCII is marked as UTF-8 (Explorer read "Se├º├úo"), as in kmzZip.js
    const crc = crc32(data);
    const local = concat([
      u32le(0x04034b50), u16le(20), u16le(utf8), u16le(0), u16le(0), u16le(0),
      u32le(crc), u32le(data.length), u32le(data.length),
      u16le(nameBytes.length), u16le(0), nameBytes, data,
    ]);
    localParts.push(local);
    const central = concat([
      u32le(0x02014b50), u16le(20), u16le(20), u16le(utf8), u16le(0), u16le(0), u16le(0),
      u32le(crc), u32le(data.length), u32le(data.length),
      u16le(nameBytes.length), u16le(0), u16le(0), u16le(0), u16le(0), u32le(0),
      u32le(offset), nameBytes,
    ]);
    centralParts.push(central);
    offset += local.length;
  });
  const centralStart = offset;
  const central = concat(centralParts);
  const eocd = concat([
    u32le(0x06054b50), u16le(0), u16le(0), u16le(files.length), u16le(files.length),
    u32le(central.length), u32le(centralStart), u16le(0),
  ]);
  return concat([...localParts, central, eocd]);
}
function concat(arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  arrays.forEach((a) => { out.set(a, off); off += a.length; });
  return out;
}

// ---------- public entry point ----------
// { features: [{geometry, attributes}], geomType: 'point'|'polyline', epsg, baseName } -> Uint8Array
// (a .zip containing baseName.shp/.shx/.dbf[/.prj]), ready to hand to saveFile()/a download link.
export function buildShapefileZip(layer) {
  return buildZip(shapefileZipFiles(layer));
}
// TASKS.csv #487 — the zip entries of one layer (several layers can share a zip: Cartography's file tool)
export function shapefileZipFiles({ features, geomType, epsg, baseName = "export", keepFieldCase = false, flat = false, credit = "" }) { // credit: TASKS.csv #3659 — the data owner's credit, as a text beside the layer
  if (!features || !features.length) throw new Error(tr("Nothing to export — this layer has no rows with usable coordinates."));
  const columns = Array.from(features.reduce((set, f) => { Object.keys(f.attributes || {}).forEach((k) => set.add(k)); return set; }, new Set()));
  const { shp, shx } = buildShpShx(features, geomType, flat);
  const dbf = buildDbf(features, columns, { keepCase: keepFieldCase });
  const name = (baseName || "export").replace(/[^a-z0-9_-]+/gi, "_").toLowerCase() || "export";
  const zipFiles = [
    { name: `${name}.shp`, data: shp },
    { name: `${name}.shx`, data: shx },
    { name: `${name}.dbf`, data: dbf },
    { name: `${name}.cpg`, data: strBytes("UTF-8") }, // #415 — the .dbf text is UTF-8
  ];
  if (credit) zipFiles.push({ name: `${name}_CREDIT.txt`, data: strBytes(`${String(credit)}
`) }); // #3659
  const wkt = prjWktFor(epsg);
  if (wkt) zipFiles.push({ name: `${name}.prj`, data: strBytes(wkt) });
  else if (epsg == null) zipFiles.push({ name: `${name}_READ_ME.txt`, data: strBytes("No .prj: the project's coordinate system was not chosen, so these are the project's own grid coordinates (a local mine grid, perhaps), with no real-world reference. Give the layer its CRS in your GIS if you know it.") }); // TASKS.csv #2295
  else zipFiles.push({ name: `${name}_READ_ME.txt`, data: strBytes(`No .prj was generated — EPSG:${epsg} isn't one of the codes GeoStrix has a built-in projection definition for (see reproject.js). This shapefile's coordinates are in EPSG:${epsg} — set that manually as the layer's CRS in your GIS software if it doesn't prompt you.`) });
  return zipFiles;
}

// =====================================================================================
// READER — TASKS.csv #190 — "Shapefile (.shp) import" (previously only listed under
// GeophysicsModule's "Also planned" list). Reads a .zip bundle (the same shape this file's own
// writer produces, and what QGIS/ArcGIS "Export as Shapefile" also produces) back into the same
// { features: [{geometry, attributes}], geomType } shape buildVectorFeatures/buildShapefileZip
// already use, PLUS a flattened row-array form (shapefileFeaturesToRows) that plugs directly into
// the app's existing CSV-shaped import pipelines (ViewerModule's commitImportData/ImportMappingModal
// and GeophysicsModule's parseBlockModelCSV both already just want an array of plain {col: value}
// row objects — that's exactly what Papa.parse produces from a CSV, so a shapefile/GeoPackage import
// only has to produce the SAME shape, not a parallel import pipeline).
// =====================================================================================

// ---------- binary reader helpers ----------
class ByteReader {
  constructor(bytes) { this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); this.bytes = bytes; this.off = 0; }
  u8() { return this.dv.getUint8(this.off++); }
  i32be() { const v = this.dv.getInt32(this.off, false); this.off += 4; return v; }
  i32le() { const v = this.dv.getInt32(this.off, true); this.off += 4; return v; }
  f64le() { const v = this.dv.getFloat64(this.off, true); this.off += 8; return v; }
  skip(n) { this.off += n; }
}

// ---------- ZIP reader (STORED + DEFLATE) ----------
// Real-world shapefile .zip files (QGIS/ArcGIS exports) are almost always DEFLATE-compressed, unlike
// this file's own writer (which uses STORED for simplicity). Rather than hand-rolling an inflate
// algorithm — easy to get subtly wrong — this uses the browser/Electron-Chromium's own native
// DecompressionStream('deflate-raw'), available since Chromium 103 (this app ships Electron 28,
// Chromium ~120), so DEFLATE entries decompress correctly with zero new code and zero new dependency.
// TASKS.csv #351 — per-entry and whole-archive ceilings (see inflate.js), declared sizes checked BEFORE
// inflating, every offset bounds-checked, and only the files a shapefile layer needs are decompressed.
const ZIP_ENTRY_MAX = 512 * MB, ZIP_TOTAL_MAX = 1024 * MB;
const ZIP_WANTED = /\.(shp|shx|dbf|prj|cpg|qml)$/i;
// Reads the ZIP central directory (from the end, via the End-Of-Central-Directory record) rather
// than scanning local file headers sequentially — the standard, robust way to enumerate a ZIP's
// entries regardless of any padding/prepended data. Returns { name -> Uint8Array } of every entry's
// decompressed bytes.
export async function readZipEntries(zipBytes, wanted = ZIP_WANTED) {
  const bytes = zipBytes instanceof Uint8Array ? zipBytes : new Uint8Array(zipBytes);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Find EOCD signature (0x06054b50) scanning backward — comment field (if any) makes its offset
  // variable, so search the last 64KB+22 bytes (the max possible EOCD position) rather than assuming
  // it's the last 22 bytes exactly.
  let eocd = -1;
  const searchStart = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= searchStart; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(tr("Not a valid .zip file (no end-of-central-directory record found)."));
  const entryCount = dv.getUint16(eocd + 10, true);
  const centralStart = dv.getUint32(eocd + 16, true);

  const entries = {};
  let off = centralStart;
  const corrupt = () => new Error(tr("Corrupt .zip (an entry points outside the file)."));
  for (let i = 0; i < entryCount; i++) {
    if (off + 46 > bytes.length) throw corrupt();
    if (dv.getUint32(off, true) !== 0x02014b50) throw new Error(tr("Corrupt .zip central directory."));
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const declaredSize = dv.getUint32(off + 24, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const localOff = dv.getUint32(off + 42, true);
    if (off + 46 + nameLen > bytes.length) throw corrupt();
    const name = new TextDecoder().decode(bytes.subarray(off + 46, off + 46 + nameLen));
    off += 46 + nameLen + extraLen + commentLen;
    if (!wanted.test(name)) { entries[name] = null; continue; } // listed, never decompressed
    if (declaredSize > ZIP_ENTRY_MAX) throw new Error(tr("\"{name}\" in this .zip says it is {v} MB uncompressed — over the {v2} MB limit.", { name, v: Math.round(declaredSize / MB), v2: ZIP_ENTRY_MAX / MB }));
    if (localOff + 30 > bytes.length) throw corrupt();
    // Jump to the local file header to find where the actual (possibly differently-ordered/sized)
    // compressed data starts — its own name/extra field lengths can differ from the central record's.
    const lMethod = dv.getUint16(localOff + 8, true);
    const lNameLen = dv.getUint16(localOff + 26, true);
    const lExtraLen = dv.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > bytes.length) throw corrupt();
    const raw = bytes.subarray(dataStart, dataStart + compSize);
    entries[name] = { method: lMethod ?? method, raw: new Uint8Array(raw) };
  }
  const out = {};
  let total = 0;
  for (const [name, e] of Object.entries(entries)) {
    if (!e) { out[name] = null; continue; }
    const data = e.method === 8 ? await inflateCapped(e.raw, "deflate-raw", Math.min(ZIP_ENTRY_MAX, ZIP_TOTAL_MAX - total), `"${name}" in this .zip`) : e.raw; // 0 = STORED, 8 = DEFLATE
    total += data.byteLength;
    if (total > ZIP_TOTAL_MAX) throw new Error(tr("This .zip expands to more than {v} MB — not imported.", { v: ZIP_TOTAL_MAX / MB }));
    out[name] = data;
  }
  return out;
}

// ---------- SHP reader ----------
// Handles Point/PointZ (1/11) and PolyLine/PolyLineZ/Polygon/PolygonZ (3/13/5/15) — the shapes this
// app can actually use (a polygon's ring is read the same way a polyline's vertex list is; this app
// has no polygon-fill rendering, so a polygon import comes in as its outline, which is enough to see/
// snap to in the 3D view or re-derive attributes from). Any other shape type present in the file is
// SKIPPED with a returned count (surfaced as a notice by the caller) rather than silently dropped —
// matches the "no silent truncation" approach the rest of this app already follows (e.g. the surface-
// modelling sanitization pass in ViewerModule's runSurfaceStack).
// TASKS.csv #415 — also the "measured" variants (PointM 21, PolyLineM 23, PolygonM 25: same layout as the
// plain types plus M values, which are ignored) and MultiPoint (8 / 18 / 28), whose points each become their
// own feature carrying the record's attributes.
const SUPPORTED_SHAPE_TYPES = new Set([1, 11, 21, 3, 13, 23, 5, 15, 25, 8, 18, 28]);
function parseShp(shpBytes) {
  const r = new ByteReader(shpBytes);
  r.off = 100; // skip the fixed 100-byte header (file code, 5 unused words, file length, version, shape type, bbox) — nothing in it is needed to read records
  const geoms = [];
  let skippedCount = 0;
  while (r.off < shpBytes.length) {
    if (r.off + 8 > shpBytes.length) break;
    r.i32be(); // record number (1-based) — unused, records are read in file order
    const contentWords = r.i32be();
    const recordEnd = r.off + contentWords * 2;
    const shapeType = r.i32le();
    if (shapeType === 0) { geoms.push(null); r.off = recordEnd; continue; } // null shape
    if (!SUPPORTED_SHAPE_TYPES.has(shapeType)) { skippedCount++; geoms.push(null); r.off = recordEnd; continue; }
    if (shapeType === 1 || shapeType === 11 || shapeType === 21) {
      // PointZ record layout is ShapeType, X, Y, Z, M — read sequentially, Z only present for type 11.
      const x = r.f64le(), y = r.f64le();
      const zVal = shapeType === 11 ? r.f64le() : 0;
      geoms.push({ type: "point", pts: [[x, y, zVal]] });
    } else if (shapeType === 8 || shapeType === 18 || shapeType === 28) {
      // MultiPoint: bbox, numPoints, points[] [, Zrange, Z[]] [, Mrange, M[]]
      r.skip(32);
      const n = r.i32le();
      const xy = [];
      for (let i = 0; i < n; i++) { const x = r.f64le(); const y = r.f64le(); xy.push([x, y]); }
      const z = new Array(n).fill(0);
      if (shapeType === 18) { r.skip(16); for (let i = 0; i < n; i++) z[i] = r.f64le(); }
      const pts = xy.map(([x, y], i) => [x, y, z[i]]);
      geoms.push(pts.length ? { type: "point", pts: pts.slice(0, 1), multi: pts } : null);
    } else {
      // PolyLine/PolyLineZ/Polygon/PolygonZ share one binary layout: bbox, numParts, numPoints,
      // parts[], points[] (X,Y pairs) [, Zrange, Z[]] [, Mrange, M[]]. Multi-part features collapse
      // to their FIRST part only (this app's own writer never produces multi-part features, and
      // supporting every ring of a multi-ring polygon import isn't needed for "see it in 3D / recover
      // attributes" — noted here rather than silently mishandled).
      r.skip(32); // bbox (4 doubles)
      const numParts = r.i32le();
      const numPoints = r.i32le();
      const partsStart = r.off;
      r.skip(numParts * 4);
      const firstPartStart = numParts > 0 ? new DataView(shpBytes.buffer, shpBytes.byteOffset + partsStart, 4).getInt32(0, true) : 0;
      const firstPartEnd = numParts > 1 ? new DataView(shpBytes.buffer, shpBytes.byteOffset + partsStart + 4, 4).getInt32(0, true) : numPoints;
      const xy = [];
      for (let i = 0; i < numPoints; i++) { const x = r.f64le(); const y = r.f64le(); xy.push([x, y]); }
      let z = new Array(numPoints).fill(0);
      if (shapeType === 13 || shapeType === 15) {
        r.skip(16); // Zmin, Zmax
        for (let i = 0; i < numPoints; i++) z[i] = r.f64le();
      }
      const pts = xy.slice(firstPartStart, firstPartEnd).map(([x, y], i) => [x, y, z[firstPartStart + i] ?? 0]);
      // TASKS.csv #316 — also keep EVERY part (all rings of a polygon, all lines of a multi-part
      // polyline) as `parts`, for map layers that need holes/multipart units. `pts` is unchanged.
      const partStarts = [];
      for (let p = 0; p < numParts; p++) partStarts.push(new DataView(shpBytes.buffer, shpBytes.byteOffset + partsStart + p * 4, 4).getInt32(0, true));
      const parts = partStarts.map((s, p) => {
        const e = p + 1 < partStarts.length ? partStarts[p + 1] : numPoints;
        return xy.slice(s, e).map(([x, y], i) => [x, y, z[s + i] ?? 0]);
      }).filter((part) => part.length);
      geoms.push({ type: (shapeType === 5 || shapeType === 15) ? "polygon" : "polyline", pts, parts });
    }
    r.off = recordEnd;
  }
  return { geoms, skippedCount };
}

// ---------- DBF reader ----------
// TASKS.csv #415 — which text encoding a .dbf uses. A .cpg sidecar names it (QGIS writes "UTF-8"; ArcGIS
// writes e.g. "UTF-8", "1252" or "ISO 88591"). Without one, the records are tried as strict UTF-8 first — text
// in a single-byte code page almost never happens to be valid UTF-8 once it has any accented letter — and
// fall back to Windows-1252 (a superset of ASCII / Latin-1, what old ArcGIS and most DBF tools wrote).
export function dbfEncoding(cpgText, dbfBytes) {
  const c = String(cpgText || "").trim().toUpperCase().replace(/\s+/g, "");
  if (c) {
    let label = null;
    if (/^(UTF-?8|65001)$/.test(c)) label = "utf-8";
    else if (/^\d{3,4}$/.test(c)) label = c.length === 4 && c.startsWith("125") ? `windows-${c}` : `ibm${c}`;
    else if (/^ISO-?8859-?\d{1,2}$/.test(c)) label = `iso-8859-${c.match(/^ISO-?8859-?(\d{1,2})$/)[1]}`; // "ISO-8859-1", ArcGIS's "ISO 88591"
    else label = c.toLowerCase();
    try { new TextDecoder(label); return label; } catch { /* unknown label: sniff below */ }
  }
  if (dbfBytes) {
    const headerLen = new DataView(dbfBytes.buffer, dbfBytes.byteOffset, dbfBytes.byteLength).getUint16(8, true);
    const body = dbfBytes.subarray(headerLen);
    if (body.some((b) => b >= 0x80)) {
      try { new TextDecoder("utf-8", { fatal: true }).decode(body); return "utf-8"; } catch { /* not UTF-8 */ }
    }
  }
  return "windows-1252";
}
function parseDbf(dbfBytes, encoding = "windows-1252") {
  const dv = new DataView(dbfBytes.buffer, dbfBytes.byteOffset, dbfBytes.byteLength);
  const numRecords = dv.getUint32(4, true);
  const headerLen = dv.getUint16(8, true);
  const recordLen = dv.getUint16(10, true);
  const fields = [];
  let off = 32;
  while (dbfBytes[off] !== 0x0d && off < headerLen) {
    let name = "";
    for (let i = 0; i < 11; i++) { const c = dbfBytes[off + i]; if (c === 0) break; name += String.fromCharCode(c); }
    const type = String.fromCharCode(dbfBytes[off + 11]);
    const len = dbfBytes[off + 16];
    const dec = dbfBytes[off + 17];
    fields.push({ name: name.trim(), type, len, dec });
    off += 32;
  }
  const dec = new TextDecoder(encoding); // #415 — from the .cpg, or sniffed (dbfEncoding); was always Latin-1
  const rows = [];
  let recOff = headerLen;
  for (let i = 0; i < numRecords && recOff < dbfBytes.length; i++) {
    const deleted = dbfBytes[recOff] === 0x2a;
    let fieldOff = recOff + 1;
    const row = {};
    fields.forEach((f) => {
      const raw = dec.decode(dbfBytes.subarray(fieldOff, fieldOff + f.len)).trim();
      // TASKS.csv #4150 — dBase fills a number it could not hold (overflow, never measured) with asterisks: no value, not NaN (shown as the text 'NaN', or read as a negative)
      if (f.type === "N" || f.type === "F") { const n = raw === "" || /^\*+$/.test(raw) ? null : Number(raw); row[f.name] = Number.isNaN(n) ? null : n; }
      else if (f.type === "L") row[f.name] = raw === "" ? null : /^[YyTt]/.test(raw);
      else row[f.name] = raw;
      fieldOff += f.len;
    });
    // TASKS.csv #706 — a deleted record keeps its SLOT (null): the .shp keeps every record and features are paired with
    // rows by index, so skipping it moved every later feature's attributes onto the previous geometry.
    rows.push(deleted ? null : row);
    recOff += recordLen;
  }
  return rows;
}

// ---------- public entry points ----------
// Parses a .zip (or already-split .shp/.dbf bytes) into { features, geomType, skippedCount }, the
// same shape buildShapefileZip's own INPUT uses — a natural round-trip. geomType is inferred from
// whichever shape type the file's geometries actually are ('point'|'polyline'|'polygon'); a file
// containing more than one basename's worth of .shp (rare, but zips CAN bundle multiple layers) only
// reads the FIRST .shp/.dbf pair found — surfaced via `otherBaseNames` so the caller can tell the user
// if anything got left out rather than silently reading just one of several.
// TASKS.csv #288 (QGIS-specialist review) — `otherBaseNames` was only ever a COUNT, so a multi-layer
// zip (a BC Mineral Titles Online claims package, most provincial open-data bundles) could say "3
// other shapefiles were skipped" but gave the user no way to import a SPECIFIC one — re-dropping the
// file just re-read the same first layer forever. The zip central-directory reader already has the
// real names, so they're returned as `layerNames` and `layerName` (which one this call actually read),
// and `wantLayer` lets the caller ask for one of them by name. `otherBaseNames` is kept exactly as it
// was so nothing that already reads it changes behavior.
// TASKS.csv #627 — the zip's names are listed first and ONLY the chosen layer's files are decompressed. It used to
// inflate every .shp/.dbf in the archive to import one of them, so a province-wide bundle (BC Surficial Geology:
// many layers, over 1 GB unpacked) hit the whole-archive ceiling part-way through and failed with "expands to more
// than 7 MB" — the 7 MB being what was left of the 1 GB allowance — and was slow and memory-hungry even when it fit.
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export async function listZipNames(zipBytes) {
  return Object.keys(await readZipEntries(zipBytes, /(?!)/)); // central directory only — nothing decompressed
}
// TASKS.csv #4797 — a layer's file by extension, whatever its case (EXPORT.DBF beside export.shp): the exact spelling first, else the one file
// matching without case that is not another layer's own; two such files are refused, not guessed
function layerFile(names, base, ext, bases) {
  const exact = `${base}.${ext}`;
  if (names.includes(exact)) return exact;
  const found = names.filter((n) => { const stem = n.slice(0, -ext.length - 1); return n.toLowerCase() === exact.toLowerCase() && (stem === base || !bases.includes(stem)); });
  if (found.length > 1) throw new Error(tr("This .zip has both \"{a}\" and \"{b}\": keep one.", { a: found[0], b: found[1] }));
  return found[0] ?? null;
}
export async function parseShapefileZip(zipBytes, wantLayer = null) {
  const shpNames = (await listZipNames(zipBytes)).filter((n) => /\.shp$/i.test(n));
  if (!shpNames.length) throw new Error(tr("No .shp file found inside this .zip."));
  const baseNames = Array.from(new Set(shpNames.map((n) => n.replace(/\.shp$/i, ""))));
  // An unknown/stale requested name falls back to the first layer rather than throwing — the caller's
  // picker is built from `layerNames`, so this only happens if the two ever get out of sync.
  const base = (wantLayer && baseNames.includes(wantLayer)) ? wantLayer : baseNames[0];
  const entries = await readZipEntries(zipBytes, new RegExp(`^${escapeRe(base)}\\.(shp|dbf|prj|cpg)$`, "i"));
  const at = (ext) => entries[layerFile(Object.keys(entries), base, ext, baseNames)];
  // TASKS.csv #223 — the .prj sidecar (if the zip bundles one) was previously ignored entirely. Text-
  // decode it and hand it along so the caller can run it through reproject.js's guessEpsgFromPrjWkt.
  const prjBytes = at("prj");
  const prjWkt = prjBytes ? new TextDecoder().decode(prjBytes) : null;
  const cpgBytes = at("cpg"); // #415 — the .dbf's text encoding
  const cpg = cpgBytes ? new TextDecoder().decode(cpgBytes) : null;
  const parsed = parseShapefileParts({ shp: at("shp"), dbf: at("dbf"), cpg }, baseNames.length - 1, prjWkt);
  return { ...parsed, layerNames: baseNames, layerName: base };
}
// Parses raw .shp (+ optional .dbf) bytes directly — used when the user drops loose .shp/.dbf/.shx
// files together (grouped by basename) rather than a zip, matching how a lot of real-world shapefiles
// actually arrive (unzipped, straight off a USB drive or an old FTP archive).
export function parseShapefileParts({ shp, dbf, cpg = null }, otherBaseNames = 0, prjWkt = null) {
  if (!shp) throw new Error(tr("No .shp data found."));
  const { geoms, skippedCount } = parseShp(shp);
  const attrRows = dbf ? parseDbf(dbf, dbfEncoding(cpg, dbf)) : [];
  let deletedCount = 0; // #706 — a record flagged deleted in the .dbf drops its shape too (as OGR does)
  const features = geoms.flatMap((g, i) => {
    if (dbf && attrRows[i] === null) { deletedCount++; return []; }
    if (!g) return [];
    const attributes = attrRows[i] || {};
    if (g.multi) return g.multi.map((pt) => ({ geometry: [pt], parts: [[pt]], attributes })); // #415 MultiPoint
    return [{ geometry: g.pts, parts: g.parts || [g.pts], attributes }];
  });
  if (!features.length) throw new Error(tr("No usable Point/PolyLine/Polygon features found in this shapefile (or every feature's shape type isn't one GeoStrix reads)."));
  const geomType = geoms.find((g) => g)?.type || "point";
  return { features, geomType, skippedCount, deletedCount, otherBaseNames, hasAttributes: !!dbf, prjWkt };
}

// Flattens { features, geomType } into plain row objects — x/y/z taken from the FIRST vertex of each
// feature's geometry (the natural choice for BOTH a point feature, where that's the only vertex, and
// a polyline/polygon feature being imported as a collar/block-centroid-style point layer) — plus
// every DBF attribute column, so the result plugs directly into the exact same CSV-row-shaped import
// pipelines (ViewerModule's ImportMappingModal/commitImportData, GeophysicsModule's
// parseBlockModelCSV) a Papa.parse CSV result already produces, with zero separate import code path.
export function shapefileFeaturesToRows({ features, geomType }) {
  const rows = features.map((f) => {
    const [x, y, z] = f.geometry[0] || [];
    const row = { ...f.attributes, x, y };
    if (!("z" in f.attributes) || (z !== undefined && z !== 0)) row.z = z; // TASKS.csv #4150 — a flat point (no z, or a PointZ whose z is 0: found live) has no z of its own: the table's own z field (measured elevations) is kept
    if (geomType !== "point" && f.geometry.length > 1) {
      const [x2, y2, z2] = f.geometry[f.geometry.length - 1];
      row.x2 = x2; row.y2 = y2; row.z2 = z2; // end vertex, kept alongside so a trace/interval's far end isn't discarded
    }
    return row;
  });
  const headers = Array.from(rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set()));
  return { rows, headers };
}
