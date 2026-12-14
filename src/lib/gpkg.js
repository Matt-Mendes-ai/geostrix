// TASKS.csv #190/#191 — GeoPackage (.gpkg) export + import for vector layers, using sql.js (a MIT-
// licensed WebAssembly build of real SQLite: https://github.com/sql-js/sql.js). Unlike shapefile.js's
// hand-rolled binary writer/reader — a small, well-documented, non-relational format that was cheap to
// implement from scratch — a GeoPackage file IS a SQLite database file (the OGC GeoPackage spec is
// built directly on top of the SQLite file format, down to requiring a specific `application_id`
// PRAGMA and specific system tables), so a spec-compliant .gpkg genuinely needs a real SQLite engine
// to read or write correctly. sql.js is the standard way to get one inside a browser/Electron
// renderer with zero native compilation. Ships one extra ~650KB .wasm asset (bundled by Vite via the
// `?url` import below), which is a reasonable, well-precedented trade for a format that otherwise
// can't be produced correctly at all.
//
// Feature model matches shapefile.js exactly on purpose — { features: [{geometry, attributes}],
// geomType: 'point'|'polyline'|'polygon' } — so the same buildVectorFeatures() output ViewerModule's
// shapefile export already builds also works here unchanged, and gpkgFeaturesToRows (below) mirrors
// shapefileFeaturesToRows so both formats plug into the exact same CSV-row-shaped import pipelines.
//
// Geometry encoding: GeoPackage's own binary geometry format is an 8-byte "GeoPackageBinaryHeader"
// (magic "GP", version, flags, srs_id) followed by a standard ISO WKB geometry (no envelope is
// written here — the flags byte says so — since GeoPackage readers must compute one on demand anyway
// and omitting it keeps the writer simpler with no loss of validity). Only Point/PointZ (WKB type
// 1/1001) and LineString/LineStringZ (WKB type 2/1002) are written/read — the same scope shapefile.js
// covers (this app's own data is never a polygon on write; on import, a polygon ring is read the same
// way a polyline's vertex list is, matching shapefile.js's own "polygon comes in as its outline"
// approach).

import initSqlJs from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { prjWktFor } from "./shapefile.js";
import { crsName } from "./reproject.js";
import { guessEpsgFromPrjWkt } from "./reprojectMore.js"; // TASKS.csv #3590 // TASKS.csv #415
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { polygonsFromRings, closeRing } from "./polygonRings.js"; // TASKS.csv #728 / #1025

let sqlPromise = null;
function loadSQL() {
  if (!sqlPromise) sqlPromise = initSqlJs({ locateFile: () => sqlWasmUrl });
  return sqlPromise;
}

const GPKG_APPLICATION_ID = 0x47504b47; // "GPKG" as a big-endian uint32, per the OGC spec
const GPKG_USER_VERSION = 10300; // "1.3.0" encoded as Major*10000+Minor*100+Patch, per the spec

// ---------- WKB writer (ISO extended, Z-only, byte order 1 = little-endian) ----------
function wkbPointZ(x, y, z) {
  const buf = new ArrayBuffer(1 + 4 + 24);
  const dv = new DataView(buf);
  dv.setUint8(0, 1);
  dv.setUint32(1, 1001, true); // PointZ
  dv.setFloat64(5, x, true); dv.setFloat64(13, y, true); dv.setFloat64(21, z ?? 0, true);
  return new Uint8Array(buf);
}
function wkbLineStringZ(pts) {
  const n = pts.length;
  const buf = new ArrayBuffer(1 + 4 + 4 + n * 24);
  const dv = new DataView(buf);
  let off = 0;
  dv.setUint8(off, 1); off += 1;
  dv.setUint32(off, 1002, true); off += 4; // LineStringZ
  dv.setUint32(off, n, true); off += 4;
  pts.forEach(([x, y, z]) => { dv.setFloat64(off, x, true); off += 8; dv.setFloat64(off, y, true); off += 8; dv.setFloat64(off, z ?? 0, true); off += 8; });
  return new Uint8Array(buf);
}
// TASKS.csv #1025 — a multi-part line (a map layer's contact in several pieces) as one MultiLineStringZ
function wkbMultiLineStringZ(parts) {
  const lines = parts.map(wkbLineStringZ);
  const out = new Uint8Array(9 + lines.reduce((s, l) => s + l.length, 0));
  const dv = new DataView(out.buffer);
  dv.setUint8(0, 1); dv.setUint32(1, 1005, true); dv.setUint32(5, lines.length, true);
  let off = 9;
  lines.forEach((l) => { out.set(l, off); off += l.length; });
  return out;
}
// TASKS.csv #728 — polygons: every ring of a feature (its `parts`, as the readers return them) is classified by
// containment - a ring inside another ring is a hole of the smallest outer ring holding it - and written as one
// MultiPolygonZ (what QGIS writes for polygon layers). Rings are closed (first vertex repeated) as WKB requires.
// (the ring helpers live in polygonRings.js since #1025, shared with the shapefile writer)
export { polygonsFromRings };
function wkbMultiPolygonZ(polygons) {
  const closed = polygons.map((rings) => rings.map(closeRing));
  let size = 1 + 4 + 4;
  closed.forEach((rings) => { size += 1 + 4 + 4; rings.forEach((r) => { size += 4 + r.length * 24; }); });
  const dv = new DataView(new ArrayBuffer(size));
  let off = 0;
  const u8 = (v) => { dv.setUint8(off, v); off += 1; }, u32 = (v) => { dv.setUint32(off, v, true); off += 4; }, f64 = (v) => { dv.setFloat64(off, v, true); off += 8; };
  u8(1); u32(1006); u32(closed.length); // MultiPolygonZ
  closed.forEach((rings) => { u8(1); u32(1003); u32(rings.length); rings.forEach((r) => { u32(r.length); r.forEach(([x, y, z]) => { f64(x); f64(y); f64(z ?? 0); }); }); });
  return new Uint8Array(dv.buffer);
}
// flags byte: bit0=1 (header ints are little-endian), bits1-3=0 (no envelope), bit5=0 (not empty).
function gpbBlob(wkbBytes, srsId) {
  const out = new Uint8Array(8 + wkbBytes.length);
  out[0] = 0x47; out[1] = 0x50; // "GP" magic
  out[2] = 0; // version 0
  out[3] = 0x01; // flags
  new DataView(out.buffer).setInt32(4, srsId, true);
  out.set(wkbBytes, 8);
  return out;
}

// ---------- WKB reader ----------
// TASKS.csv #316 — returns { type, pts, parts, nextOff }. `pts` keeps its original meaning (a
// polygon's FIRST outer ring / a line's vertices / a point) so every existing caller (Boundaries,
// collar/CSV-row import) is unchanged. `parts` is new: EVERY ring of every polygon and every line of a
// multi-line, as separate vertex lists — a geology map needs holes (an inlier of one unit inside
// another) and multipart units, which "outer ring only" silently filled in or dropped. Multi* types
// (4/5/6) are now read instead of skipped: QGIS writes MultiPolygon for almost every polygon layer.
// Also honours M and ZM dimensions (ISO 2001-3999) — the old reader treated only 1001-1999 as having a
// third ordinate and would have mis-stepped through an M or ZM geometry's bytes.
function readWkbGeometry(dv, off) {
  const le = dv.getUint8(off) === 1; off += 1;
  const rawType = dv.getUint32(off, le); off += 4;
  // ISO: +1000 Z, +2000 M, +3000 ZM. EWKB-style high flag bits (0x80000000 Z, 0x40000000 M) handled too.
  let type = rawType & 0x0fffffff;
  let hasZ = (rawType & 0x80000000) !== 0;
  let hasM = (rawType & 0x40000000) !== 0;
  if (type > 3000) { hasZ = true; hasM = true; type -= 3000; }
  else if (type > 2000) { hasM = true; type -= 2000; }
  else if (type > 1000) { hasZ = true; type -= 1000; }
  const readCoord = () => {
    const x = dv.getFloat64(off, le); off += 8;
    const y = dv.getFloat64(off, le); off += 8;
    const z = hasZ ? dv.getFloat64(off, le) : undefined; if (hasZ) off += 8; // #4794 — a 2D vertex has no height, not 0
    if (hasM) off += 8;
    return hasZ ? [x, y, z] : [x, y];
  };
  const readRing = () => {
    const n = dv.getUint32(off, le); off += 4;
    const ring = [];
    for (let i = 0; i < n; i++) ring.push(readCoord());
    return ring;
  };
  if (type === 1) { const pt = readCoord(); return { type: "point", pts: [pt], parts: [[pt]], nextOff: off }; }
  if (type === 2) { const pts = readRing(); return { type: "polyline", pts, parts: [pts], nextOff: off }; }
  if (type === 3) {
    const numRings = dv.getUint32(off, le); off += 4;
    const parts = [];
    for (let r = 0; r < numRings; r++) parts.push(readRing());
    return { type: "polygon", pts: parts[0] || [], parts, nextOff: off };
  }
  if (type === 4 || type === 5 || type === 6) {
    const numGeoms = dv.getUint32(off, le); off += 4;
    const parts = [];
    let baseType = null;
    for (let g = 0; g < numGeoms; g++) {
      const sub = readWkbGeometry(dv, off);
      if (!sub) return null;
      off = sub.nextOff;
      baseType = baseType || sub.type;
      parts.push(...sub.parts);
    }
    const outType = type === 4 ? "point" : type === 5 ? "polyline" : "polygon";
    return { type: baseType || outType, pts: parts[0] || [], parts, nextOff: off };
  }
  return null; // GeometryCollection / curves etc. — caller skips + counts it
}
// Strips the GeoPackageBinaryHeader (validates the "GP" magic) and returns the WKB geometry parsed
// from what follows, honoring the flags byte's envelope-length bits so envelope bytes (if any — e.g.
// a file written by QGIS, which always includes one) are skipped correctly rather than assumed absent.
function parseGpbBlob(bytes) {
  if (bytes.length < 8 || bytes[0] !== 0x47 || bytes[1] !== 0x50) return null; // not a GeoPackage geometry blob
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = bytes[3];
  const envelopeCode = (flags >> 1) & 0x07;
  const envelopeLen = [0, 32, 48, 48, 64][envelopeCode] || 0;
  const isEmpty = (flags >> 4) & 0x01;
  if (isEmpty) return null;
  const off = 8 + envelopeLen;
  return readWkbGeometry(dv, off);
}

// ---------- public: build a .gpkg from one or more vector layers ----------
// layers: [{ name, features: [{geometry, parts?, attributes}], geomType: 'point'|'polyline'|'polygon', epsg }]
// Returns a Uint8Array of the complete SQLite/.gpkg file.
export async function buildGeoPackage(layers) {
  const SQL = await loadSQL();
  const db = new SQL.Database();
  db.run(`PRAGMA application_id = ${GPKG_APPLICATION_ID};`);
  db.run(`PRAGMA user_version = ${GPKG_USER_VERSION};`);
  db.run(`
    CREATE TABLE gpkg_spatial_ref_sys (
      srs_name TEXT NOT NULL, srs_id INTEGER NOT NULL PRIMARY KEY,
      organization TEXT NOT NULL, organization_coordsys_id INTEGER NOT NULL,
      definition TEXT NOT NULL, description TEXT
    );
    CREATE TABLE gpkg_contents (
      table_name TEXT NOT NULL PRIMARY KEY, data_type TEXT NOT NULL, identifier TEXT UNIQUE,
      description TEXT DEFAULT '', last_change DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE, srs_id INTEGER,
      CONSTRAINT fk_gc_r_srs_id FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys(srs_id)
    );
    CREATE TABLE gpkg_geometry_columns (
      table_name TEXT NOT NULL, column_name TEXT NOT NULL, geometry_type_name TEXT NOT NULL,
      srs_id INTEGER NOT NULL, z TINYINT NOT NULL, m TINYINT NOT NULL,
      CONSTRAINT pk_geom_cols PRIMARY KEY (table_name, column_name),
      CONSTRAINT uk_gc_table_name UNIQUE (table_name),
      CONSTRAINT fk_gc_tn FOREIGN KEY (table_name) REFERENCES gpkg_contents(table_name),
      CONSTRAINT fk_gc_srs FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys(srs_id)
    );
  `);
  // The two "undefined" SRS rows every conformant GeoPackage must have, plus WGS84 (srs_id 4326) —
  // matches what QGIS/GDAL themselves always pre-populate a new .gpkg with.
  db.run(`INSERT INTO gpkg_spatial_ref_sys VALUES
    ('Undefined cartesian SRS', -1, 'NONE', -1, 'undefined', 'undefined cartesian coordinate reference system'),
    ('Undefined geographic SRS', 0, 'NONE', 0, 'undefined', 'undefined geographic coordinate reference system'),
    ('WGS 84 geodetic', 4326, 'EPSG', 4326, 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]', 'longitude/latitude coordinates in WGS 84');`);

  const usedSrsIds = new Set([-1, 0, 4326]);
  // TASKS.csv #4803 — one table per layer: names that clean alike ('A B', 'A-B'), differ only by case or past 60 characters, or match a
  // GeoPackage system table get a number; the layer's own label stays in gpkg_contents.identifier (unique too)
  const tables = new Set(["gpkg_spatial_ref_sys", "gpkg_contents", "gpkg_geometry_columns", "sqlite_sequence"]), labels = new Set();
  layers.forEach((layer) => {
    if (!layer.features?.length) return;
    const epsg = Number(layer.epsg);
    // #415 — no CRS: GeoStrix coordinates are metres, so "undefined cartesian" (-1), not "undefined geographic" (0)
    const srsId = Number.isFinite(epsg) && epsg > 0 ? epsg : -1;
    if (!usedSrsIds.has(srsId)) {
      const wkt = prjWktFor(srsId) || "undefined";
      db.run("INSERT INTO gpkg_spatial_ref_sys (srs_name, srs_id, organization, organization_coordsys_id, definition) VALUES (?, ?, 'EPSG', ?, ?);", [crsName(srsId) || `EPSG:${srsId}`, srsId, srsId, wkt]);
      usedSrsIds.add(srsId);
    }

    const stem = (layer.name || "layer").replace(/[^a-zA-Z0-9_]+/g, "_").replace(/^(\d)/, "_$1").slice(0, 60) || "layer";
    let tableName = stem;
    for (let k = 2; tables.has(tableName.toLowerCase()); k++) tableName = `${stem.slice(0, 59 - String(k).length)}_${k}`;
    tables.add(tableName.toLowerCase());
    let label = layer.name || tableName;
    for (let k = 2; labels.has(label); k++) label = `${layer.name || tableName} (${k})`;
    labels.add(label);
    const columns = Array.from(layer.features.reduce((set, f) => { Object.keys(f.attributes || {}).forEach((k) => set.add(k)); return set; }, new Set()));
    // TASKS.csv #1067 — a NaN / Infinity (a blank or rejected dip) is NULL, not a reason to make the column TEXT of "NaN"
    const isNull = (v) => v == null || v === "" || (typeof v === "number" && !Number.isFinite(v));
    // TASKS.csv #1063 — sanitized names de-duplicated case-insensitively ("Mag (nT)" / "Mag_nT_", "Au" / "AU") and kept
    // off the table's own fid / geom columns: each of those aborted the export with "duplicate column name"
    const taken = new Set(["fid", "geom"]);
    const colDefs = columns.map((col) => {
      const numeric = layer.features.every((f) => { const v = f.attributes[col]; return isNull(v) || typeof v === "number"; });
      const base = col.replace(/[^a-zA-Z0-9_]+/g, "_").replace(/^(\d)/, "_$1") || "field";
      let safeName = base;
      for (let k = 1; taken.has(safeName.toLowerCase()); k++) safeName = `${base}_${k}`;
      taken.add(safeName.toLowerCase());
      // TASKS.csv #3719 (a) — a column of whole numbers (a year, a hole number) is INTEGER: 'year' read 2023.0 in QGIS where the shapefile holds 2023
      const whole = numeric && layer.features.some((f) => !isNull(f.attributes[col])) && layer.features.every((f) => { const v = f.attributes[col]; return isNull(v) || Number.isSafeInteger(v); });
      return { safeName, origName: col, sqlType: whole ? "INTEGER" : numeric ? "REAL" : "TEXT" };
    });
    const multiLine = layer.geomType === "polyline" && layer.features.some((f) => f.parts?.filter((q) => q.length >= 2).length > 1); // #1025
    const geomTypeName = { point: "POINT", polyline: multiLine ? "MULTILINESTRING" : "LINESTRING", polygon: "MULTIPOLYGON" }[layer.geomType];
    if (!geomTypeName) throw new Error(tr("GeoPackage export: unsupported geometry type \"{type}\".", { type: layer.geomType })); // #728: was written as a point
    // #1063 — the geometry column declared with its geometry type (GeoPackage Req 25 / 31), not BLOB
    db.run(`CREATE TABLE "${tableName}" (fid INTEGER PRIMARY KEY AUTOINCREMENT, geom ${geomTypeName}${colDefs.length ? ", " + colDefs.map((c) => `"${c.safeName}" ${c.sqlType}`).join(", ") : ""});`);
    db.run("INSERT INTO gpkg_geometry_columns VALUES (?, 'geom', ?, ?, 1, 0);", [tableName, geomTypeName, srsId]);

    let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
    const insertSQL = `INSERT INTO "${tableName}" (geom${colDefs.length ? ", " + colDefs.map((c) => `"${c.safeName}"`).join(", ") : ""}) VALUES (?${colDefs.length ? ", " + colDefs.map(() => "?").join(", ") : ""});`;
    const stmt = db.prepare(insertSQL);
    layer.features.forEach((f) => {
      const wkb = layer.geomType === "polyline" ? (multiLine ? wkbMultiLineStringZ(f.parts?.length ? f.parts.filter((q) => q.length >= 2) : [f.geometry]) : wkbLineStringZ(f.geometry)) : layer.geomType === "polygon" ? wkbMultiPolygonZ(polygonsFromRings(f.parts?.length ? f.parts : [f.geometry])) : wkbPointZ(...f.geometry[0]);
      const blob = gpbBlob(wkb, srsId);
      (layer.geomType !== "point" && f.parts?.length ? f.parts.flat() : f.geometry).forEach(([x, y]) => { if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; });
      const values = [blob, ...colDefs.map((c) => { const v = f.attributes[c.origName]; return isNull(v) ? null : (c.sqlType !== "TEXT" ? Number(v) : String(v)); })];
      stmt.run(values);
    });
    stmt.free();
    if (!Number.isFinite(xmin)) { xmin = ymin = xmax = ymax = 0; }
    db.run("INSERT INTO gpkg_contents (table_name, data_type, identifier, description, min_x, min_y, max_x, max_y, srs_id) VALUES (?, 'features', ?, ?, ?, ?, ?, ?, ?);", [tableName, label, layer.credit ? String(layer.credit) : "", xmin, ymin, xmax, ymax, srsId]); // description: the data owner's credit (TASKS.csv #3659)
  });

  const bytes = db.export();
  db.close();
  return bytes;
}

// ---------- public: parse a .gpkg into { layers: [{name, features, geomType, epsg, skippedCount}] } ----------
export async function parseGeoPackage(gpkgBytes) {
  const SQL = await loadSQL();
  const db = new SQL.Database(gpkgBytes instanceof Uint8Array ? gpkgBytes : new Uint8Array(gpkgBytes));
  try {
    const contentsRes = db.exec("SELECT table_name, srs_id FROM gpkg_contents WHERE data_type = 'features';");
    if (!contentsRes.length) throw new Error(tr("No feature tables found in this GeoPackage (gpkg_contents has no data_type='features' rows)."));
    const geomColRes = db.exec("SELECT table_name, column_name, srs_id FROM gpkg_geometry_columns;");
    const geomColByTable = {};
    (geomColRes[0]?.values || []).forEach(([table, col, srsId]) => { geomColByTable[table] = { col, srsId }; });
    const srsRes = db.exec("SELECT srs_id, organization, organization_coordsys_id, definition FROM gpkg_spatial_ref_sys;");
    const epsgBySrsId = epsgBySrsRows(srsRes[0]?.values || []);

    const layers = [];
    for (const [tableName] of contentsRes[0].values) {
      const geomInfo = geomColByTable[tableName];
      if (!geomInfo) continue; // no registered geometry column — not something this app can render
      const rowsRes = db.exec(`SELECT * FROM "${tableName}";`);
      if (!rowsRes.length) { layers.push({ name: tableName, features: [], geomType: "point", epsg: epsgBySrsId[geomInfo.srsId], skippedCount: 0 }); continue; }
      layers.push(...layersFromRows(tableName, rowsRes[0].columns, rowsRes[0].values, geomInfo.col, epsgBySrsId[geomInfo.srsId]));
    }
    return { layers };
  } finally {
    db.close();
  }
}

// #415 — an EPSG-tagged row gives the code; a custom row (organization "NONE", or a user-defined CRS QGIS wrote) is recognised from
// its WKT definition, as a shapefile's .prj is. -1 / 0 are "undefined". rows: [srs_id, organization, organization_coordsys_id, definition]
export function epsgBySrsRows(rows) {
  const epsgBySrsId = {};
  rows.forEach(([srsId, org, orgCode, definition]) => {
    if (String(org).toUpperCase() === "EPSG" && Number(orgCode) > 0) epsgBySrsId[srsId] = Number(orgCode);
    else if (Number(srsId) > 0) { const g = guessEpsgFromPrjWkt(definition); if (g) epsgBySrsId[srsId] = g; }
  });
  return epsgBySrsId;
}

// One feature table's rows (arrays in `cols` order, the geometry as a GeoPackage blob) as layers. Shared by the whole-file read above
// and the main-process read of a big file (TASKS.csv #1716, gpkgInPlace.js). TASKS.csv #4796 — one layer per geometry type: a table of
// mixed types (declared GEOMETRY) took its first feature's, and a line after a point kept one vertex.
const FAMILY = { point: "points", polyline: "lines", polygon: "polygons" };
export function layersFromRows(tableName, cols, values, geomCol, epsg) {
  const geomIdx = cols.indexOf(geomCol);
  const fidIdx = cols.indexOf("fid");
  const byType = new Map(); // geometry type -> its features
  let skippedCount = 0;
  values.forEach((row) => {
    const blob = row[geomIdx];
    const parsed = blob instanceof Uint8Array ? parseGpbBlob(blob) : null;
    if (!parsed) { skippedCount++; return; }
    if (!byType.has(parsed.type)) byType.set(parsed.type, []);
    const features = byType.get(parsed.type);
    const attributes = {};
    cols.forEach((c, i) => { if (i !== geomIdx && i !== fidIdx) attributes[c] = row[i]; });
    // #728 — a MultiPoint is one feature per point, as shapefile.js reads it (#415): same layer, same row count
    if (parsed.type === "point" && parsed.parts.length > 1) parsed.parts.forEach((pt) => features.push({ geometry: pt, parts: [pt], attributes: { ...attributes } }));
    else features.push({ geometry: parsed.pts, parts: parsed.parts, attributes });
  });
  if (!byType.size) return [{ name: tableName, features: [], geomType: "point", epsg, skippedCount }];
  const name = (geomType) => (byType.size > 1 ? `${tableName} (${FAMILY[geomType]})` : tableName);
  return Array.from(byType, ([geomType, features], i) => ({ name: name(geomType), features, geomType, epsg, skippedCount: i ? 0 : skippedCount }));
}

// Mirrors shapefile.js's shapefileFeaturesToRows — same flattening rule (first vertex ->
// x/y/z, last vertex of a multi-vertex geometry -> x2/y2/z2), so a .gpkg and a .zip shapefile import
// through the identical downstream mapping/commit code with no format-specific special-casing.
// TASKS.csv #4794 — z: the geometry's own height, else the table's (a 2D geometry, or a Z of 0 as in #4150); both, when they differ, with
// the table's as z_table. A table with a height column under another name keeps it unshadowed; one with none reads z = 0, as a shapefile.
const HEIGHT_COL = /^(z|elev|elevation|elev_m|elevation_m|rl|rl_m|utm_z|z_m|height|altitude|alt_ahd|alt_msl)$/i;
export function gpkgFeaturesToRows({ features, geomType }) {
  const rows = features.map((f) => {
    const row = { ...f.attributes };
    const tableHeight = Object.keys(f.attributes).some((k) => HEIGHT_COL.test(k));
    const put = ([x, y, z] = [], end) => {
      row[`x${end}`] = x; row[`y${end}`] = y;
      const key = `z${end}`, own = f.attributes[key];
      if (!z && (tableHeight || own != null)) return;
      if (own != null && own !== "" && Number(own) !== z && z) row[`${key}_table`] = own;
      row[key] = z ?? 0;
    };
    put(f.geometry[0], "");
    if (geomType !== "point" && f.geometry.length > 1) put(f.geometry[f.geometry.length - 1], "2");
    return row;
  });
  const headers = Array.from(rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set()));
  return { rows, headers };
}
