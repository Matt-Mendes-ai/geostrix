// TASKS.csv #487 — Cartography > Reproject a file, for files that are not tables: a zipped shapefile (every
// layer in the zip) is read, every vertex moved from one CRS to another, and written back as a new zip with
// a .prj for the new CRS. Nothing is imported into the project. Heights (z) are unchanged, as everywhere in
// GeoStrix (no vertical datum model). Pure apart from the zip / DBF work in shapefile.js.
import { parseShapefileZip, buildZip, readZipEntries, prjWktFor } from "./shapefile.js";
import { pointTransform, crsName, getProj4DefSync } from "./reproject.js";
import { guessEpsgFromPrjWkt, reprojectGrid } from "./reprojectMore.js"; // TASKS.csv #3590
import { fromArrayBuffer } from "geotiff";
import { writeGeoTiff, freeNoData } from "./geotiffWrite.js"; // TASKS.csv #1038 — geotiff.js header, one loop for the pixels
import { demNodeBbox, epsgFromGeoKeys, tiffTurn, turnBands } from "./raster.js";
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { guessGeophysColumns } from "./geophysColumns.js"; // TASKS.csv #2588
import { gridCoordinateColumns } from "./gridColumns.js"; // TASKS.csv #2588
import { mineToProject, projectToMine } from "./mineGrid.js"; // TASKS.csv #2812; projectToMine: #5305
import { mineReaches, mineGridToProject, tieReaches, tieGridToLocal } from "./rasterTie.js"; // TASKS.csv #2812; the last two: #5305

// zipBytes -> { layers: [{ name, epsg (from its .prj, or null), features, geomType }] }
export async function readShapefileLayers(zipBytes) {
  const first = await parseShapefileZip(zipBytes);
  const layers = [];
  for (const name of first.layerNames) {
    const p = name === first.layerName ? first : await parseShapefileZip(zipBytes, name);
    layers.push({ name, epsg: guessEpsgFromPrjWkt(p.prjWkt), hasPrj: !!p.prjWkt, features: p.features, geomType: p.geomType, skipped: p.skippedCount || 0 });
  }
  return { layers };
}

// TASKS.csv #549 — a reprojection changes the coordinates and NOTHING else. This used to read every layer into
// GeoStrix's feature model and write a new shapefile from it, which changed the schema: 2D shapes came back as Z
// (POINT -> POINTZ, z = 0), N(10,0) tenure numbers as N(19,6) reals, D dates and L booleans as text, MultiPoint
// records split into one feature per point, M values dropped. Now the .shp record bytes are copied and only the
// X / Y doubles (and the record / file bounding boxes) are rewritten; the .dbf, .cpg and .qml are copied byte for
// byte; the .shx gets the new file bounding box (its offsets don't change); the .prj is replaced. Spatial-index
// sidecars (.sbn / .sbx / .qix) are left out — they index the old coordinates and GIS software rebuilds them.
// Z, M, part structure, shape type, record order and null shapes are untouched.
//
// Returns { shp: Uint8Array, records, vertices, failed, unsupported } — `T(x, y)` -> [x, y].
export function reprojectShpBytes(shpBytes, T, { zAdd = 0 } = {}) {
  const shp = new Uint8Array(shpBytes); // a copy
  const dv = new DataView(shp.buffer, shp.byteOffset, shp.byteLength);
  if (shp.length < 100 || dv.getInt32(0, false) !== 9994) throw new Error(tr("Not a shapefile .shp (bad file code)."));
  let records = 0, vertices = 0, failed = 0, unsupported = 0;
  let fx0 = Infinity, fy0 = Infinity, fx1 = -Infinity, fy1 = -Infinity;
  // moves n points starting at byte `at`; returns the bbox of the (moved) points
  const movePoints = (at, n) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const o = at + i * 16;
      let x = dv.getFloat64(o, true), y = dv.getFloat64(o + 8, true);
      const q = Number.isFinite(x) && Number.isFinite(y) ? T(x, y) : null;
      if (q && Number.isFinite(q[0]) && Number.isFinite(q[1])) { x = q[0]; y = q[1]; dv.setFloat64(o, x, true); dv.setFloat64(o + 8, y, true); vertices++; }
      else failed++;
      if (Number.isFinite(x) && Number.isFinite(y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return [x0, y0, x1, y1];
  };
  const grow = (b) => { if (b[0] < fx0) fx0 = b[0]; if (b[1] < fy0) fy0 = b[1]; if (b[2] > fx1) fx1 = b[2]; if (b[3] > fy1) fy1 = b[3]; };
  const setBox = (at, b) => { if (Number.isFinite(b[0])) b.forEach((v, k) => dv.setFloat64(at + k * 8, v, true)); };
  let off = 100;
  while (off + 12 <= shp.length) {
    const words = dv.getInt32(off + 4, false), rec = off + 8, end = rec + words * 2;
    if (words < 2 || end > shp.length) break;
    records++;
    const type = dv.getInt32(rec, true);
    if (type === 1 || type === 11 || type === 21) grow(movePoints(rec + 4, 1));
    else if (type === 8 || type === 18 || type === 28) { const b = movePoints(rec + 40, dv.getInt32(rec + 36, true)); setBox(rec + 4, b); grow(b); }
    else if ([3, 5, 13, 15, 23, 25, 31].includes(type)) {
      const np = dv.getInt32(rec + 36, true), n = dv.getInt32(rec + 40, true);
      const b = movePoints(rec + 44 + np * (type === 31 ? 8 : 4), n); // a MultiPatch also has a part-type per part
      setBox(rec + 4, b); grow(b);
    } else if (type !== 0) unsupported++;
    off = end;
  }
  if (Number.isFinite(fx0)) setBox(36, [fx0, fy0, fx1, fy1]);
  const zRaised = zAdd ? raiseZ(dv, shp.length, zAdd) : false; // TASKS.csv #5305
  return { shp, records, vertices, failed, unsupported, zRaised };
}

// TASKS.csv #5305 — a mine grid's RL datum on a Z shapefile: every Z (and the Z ranges) raised by `add`, unless the file's Z values are all 0
// (no height written). -> whether it was
function raiseZ(dv, length, add) {
  const at = []; // byte offsets of every z and z-range double
  const vals = []; // the z values themselves (not the ranges)
  for (let off = 100; off + 12 <= length;) {
    const rec = off + 8, end = rec + dv.getInt32(off + 4, false) * 2;
    if (end > length || end <= rec + 2) break;
    const type = dv.getInt32(rec, true);
    if (type === 11) { at.push(rec + 20); vals.push(rec + 20); }
    else if (type === 13 || type === 15 || type === 31 || type === 18) {
      const np = type === 18 ? 0 : dv.getInt32(rec + 36, true), n = dv.getInt32(rec + (type === 18 ? 36 : 40), true);
      const P = type === 18 ? rec + 40 : rec + 44 + np * (type === 31 ? 8 : 4), Z = P + n * 16;
      at.push(Z, Z + 8);
      for (let i = 0; i < n; i++) { at.push(Z + 16 + i * 8); vals.push(Z + 16 + i * 8); }
    }
    off = end;
  }
  if (!vals.some((o) => dv.getFloat64(o, true) !== 0)) return false;
  for (const o of at) dv.setFloat64(o, dv.getFloat64(o, true) + add, true);
  if (length >= 84) for (const o of [68, 76]) dv.setFloat64(o, dv.getFloat64(o, true) + add, true); // the header's Z range
  return true;
}

// The .shx for a .shp: the original's records with the new file bbox, or rebuilt from the .shp when the zip had none.
function shxFor(shp, shxBytes) {
  const header = shp.subarray(0, 100);
  if (shxBytes && shxBytes.length >= 100) { const shx = new Uint8Array(shxBytes); shx.set(header.subarray(36, 100), 36); return shx; }
  const dv = new DataView(shp.buffer, shp.byteOffset, shp.byteLength), idx = [];
  for (let off = 100; off + 8 <= shp.length;) { const words = dv.getInt32(off + 4, false); idx.push([off / 2, words]); off += 8 + words * 2; }
  const shx = new Uint8Array(100 + idx.length * 8);
  shx.set(header);
  const sv = new DataView(shx.buffer);
  sv.setInt32(24, shx.length / 2, false);
  idx.forEach(([o, w], i) => { sv.setInt32(100 + i * 8, o, false); sv.setInt32(104 + i * 8, w, false); });
  return shx;
}

// fromEpsg: null = each layer's own .prj. Returns { bytes (the new zip), report: [{ name, from, features, vertices, failed, unsupported }] }.
// mine (TASKS.csv #2812): { mg, name } — the files' numbers are on that mine grid (lib/mineGrid.js), taken to toEpsg through its tie
export async function reprojectShapefileZip(zipBytes, fromEpsg, toEpsg, { mine = null, toMine = null } = {}) {
  const entries = await readZipEntries(zipBytes);
  const names = Object.keys(entries);
  const bases = [...new Set(names.filter((n) => /\.shp$/i.test(n)).map((n) => n.replace(/\.shp$/i, "")))];
  if (!bases.length) throw new Error(tr("No .shp file found inside this .zip."));
  const entry = (base, ext) => { const k = names.find((n) => n.toLowerCase() === `${base}.${ext}`.toLowerCase()); return k && entries[k] ? { name: k, data: entries[k] } : null; };
  const wkt = toMine ? null : prjWktFor(toEpsg);
  const files = [], report = [];
  for (const base of bases) {
    const prj = entry(base, "prj");
    const epsg = prj ? guessEpsgFromPrjWkt(new TextDecoder().decode(prj.data)) : null;
    if (mine) { // #2812 — the mine grid's tie, not a .prj
      const M = mineToProject(mine.mg, toEpsg), T = (x, y) => M(x, y);
      const r = reprojectShpBytes(entry(base, "shp").data, T);
      files.push({ name: `${base}.shp`, data: r.shp }, { name: `${base}.shx`, data: shxFor(r.shp, entry(base, "shx")?.data) });
      for (const ext of ["dbf", "cpg", "qml"]) { const e = entry(base, ext); if (e) files.push({ name: e.name, data: e.data }); }
      if (wkt) files.push({ name: `${base}.prj`, data: new TextEncoder().encode(wkt) });
      report.push({ name: base, from: null, fromName: mineGridLabel(mine), features: r.records, vertices: r.vertices, failed: r.failed, unsupported: r.unsupported, noDbf: !entry(base, "dbf") });
      continue;
    }
    const from = fromEpsg ? Number(fromEpsg) : epsg;
    if (!from) throw new Error(tr(prj ? "\"{base}\" has a .prj GeoStrix doesn't recognize — choose its CRS under \"From\"." : "\"{base}\" has no .prj — choose its CRS under \"From\".", { base }));
    const onGrid = toMine ? toMineTransform(toMine, from) : null; // #5305
    const T = onGrid || pointTransform(from, toEpsg);
    if (!T) throw new Error(tr("Can't convert from EPSG:{from} to EPSG:{toEpsg}.", { from, toEpsg }));
    const r = reprojectShpBytes(entry(base, "shp").data, T, { zAdd: toMine?.rlOffset || 0 });
    files.push({ name: `${base}.shp`, data: r.shp }, { name: `${base}.shx`, data: shxFor(r.shp, entry(base, "shx")?.data) });
    for (const ext of ["dbf", "cpg", "qml"]) { const e = entry(base, ext); if (e) files.push({ name: e.name, data: e.data }); }
    if (wkt) files.push({ name: `${base}.prj`, data: new TextEncoder().encode(wkt) });
    else if (toMine) files.push({ name: `${base}_READ_ME.txt`, data: new TextEncoder().encode(mineReadMe(toMine, r.zRaised)) });
    else files.push({ name: `${base}_READ_ME.txt`, data: new TextEncoder().encode(`No .prj was generated — EPSG:${toEpsg} isn't one of the codes GeoStrix has a built-in projection definition for. The coordinates are in EPSG:${toEpsg}; set that as the layer's CRS in your GIS software.`) });
    report.push({ name: base, from, features: r.records, vertices: r.vertices, failed: r.failed, unsupported: r.unsupported, zRaised: r.zRaised, noDbf: !entry(base, "dbf") });
  }
  return { bytes: buildZip(files), report };
}

// TASKS.csv #5305 — CRS -> mine grid through the tie's inverse; throws when the tie cannot be reached from `from`
function toMineTransform(toMine, from) {
  if (!tieReaches(toMine.mg.tie, from)) throw new Error(tr("Can't convert from EPSG:{from} to EPSG:{toEpsg}.", { from, toEpsg: toMine.mg.tie.epsg }));
  const T = projectToMine(toMine.mg, from);
  return (x, y) => T(x, y);
}
// the note that travels with a mine-grid shapefile (export file text stays English)
const mineReadMe = (m, zRaised) => `Coordinates are on the mine grid${m.name ? ` "${m.name}"` : ""} (metres), not a geographic coordinate system, so there is no .prj.\r\nGrid tie: EPSG:${m.mg.tie.epsg}, rotation ${m.mg.tie.rotationDeg.toFixed(4)} deg, scale ${m.mg.tie.scale.toFixed(8)}.\r\nZ: ${m.rlOffset ? (zRaised ? `raised by ${m.rlOffset} m to the grid RL (RL = elevation + ${m.rlOffset}).` : `no heights to raise; grid RL = elevation + ${m.rlOffset}.`) : "as they were."}\r\n`;

export function reportShapefileText(report, toEpsg, { toMine = null } = {}) {
  const lines = report.map((r) => `${r.name}: ${r.features.toLocaleString()} feature(s), ${r.vertices.toLocaleString()} vertices from ${r.fromName || crsName(r.from) || `EPSG:${r.from}`}` // fromName: #2812
    + (r.failed ? `; ${r.failed} vertices could not be converted and were kept as they were` : "")
    + (r.unsupported ? `; ${r.unsupported} record(s) of a shape type GeoStrix doesn't know were copied unchanged` : ""));
  if (toMine) return tr("Saved {report} layer(s) on {grid}, with no .prj. Only the coordinates changed. {lines}.", { report: report.length, grid: mineGridLabel(toMine), lines: lines.join(". ") })
    + (report.some((r) => r.zRaised) ? " " + tr("Z values raised by {off} m to the grid RL.", { off: toMine.rlOffset }) : "");
  return tr("Saved {report} layer(s) in {v}, each with a new .prj. Only the coordinates changed; shape types, Z / M, parts and the attribute table are as they were. {lines}.", { report: report.length, v: crsName(toEpsg) || tr("EPSG:{toEpsg}", { toEpsg }), lines: lines.join(". ") });
}

// ---------------------------------------------------------------------------------------------
// TASKS.csv #487 — a GeoTIFF (any number of bands) warped from one CRS to another and written as a new
// GeoTIFF, like `gdalwarp -t_srs`. Grid nodes are pixel centres (PixelIsArea, the usual case; demNodeBbox
// handles PixelIsPoint). The output covers the projected corners' bounding box with about the same number
// of pixels as the input; pixels outside the source footprint are nodata (float) or 0 (integer data without
// a nodata value — gdalwarp's default). Integer bands (classes, RGB imagery) use nearest-node sampling so no
// value is invented; float bands (DEMs, geophysics grids) use bilinear. Everything is held in memory at once,
// so a cap keeps it within reach of modest hardware.
export const GEOTIFF_REPROJECT_MAX_SAMPLES = 25_000_000; // width x height x bands: ~200 MB of float64 while warping, plus input and output

export async function readGeoTiffInfo(buf) {
  const ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const tiff = await fromArrayBuffer(ab);
  const image = await tiff.getImage();
  let epsg = null;
  try { epsg = epsgFromGeoKeys(image.getGeoKeys()); } catch { /* no geokeys */ } // #707 — 32767 resolved from its citation
  let noData = null;
  try { const nd = image.getGDALNoData(); if (Number.isFinite(nd)) noData = nd; } catch { /* optional */ }
  return { image, epsg, noData, width: image.getWidth(), height: image.getHeight(), bands: image.getSamplesPerPixel() };
}

// mine (TASKS.csv #2812): { mg, name } — the GeoTIFF's numbers are on that mine grid: each band resampled into toEpsg through the grid's tie,
// nearest node (lib/rasterTie.js mineGridToProject: a rotated grid turns the pixels, so no value is invented), its own tag set aside
export async function reprojectGeoTiff(buf, fromEpsg, toEpsg, { mine = null, toMine = null } = {}) {
  const info = await readGeoTiffInfo(buf);
  const { image, width: w, height: h, bands: nb } = info;
  if (mine) return mineGeoTiff(info, toEpsg, mine);
  if (toMine) return toMineGeoTiff(info, fromEpsg ? Number(fromEpsg) : info.epsg, toMine); // #5305
  const from = fromEpsg ? Number(fromEpsg) : info.epsg;
  if (!from) throw new Error(tr("This GeoTIFF has no EPSG code in its tags — choose its CRS under \"From\"."));
  const fromDef = getProj4DefSync(from), toDef = getProj4DefSync(toEpsg);
  if (!fromDef || !toDef) throw new Error(tr("Can't convert from EPSG:{from} to EPSG:{toEpsg}.", { from, toEpsg }));
  if (w * h * nb > GEOTIFF_REPROJECT_MAX_SAMPLES) throw new Error(tr("This GeoTIFF is {w} × {h} × {nb} band(s) — over the {v} million-value limit for reprojecting in GeoStrix. Use QGIS / gdalwarp for a file this size.", { w: w.toLocaleString(), h: h.toLocaleString(), nb, v: (GEOTIFF_REPROJECT_MAX_SAMPLES / 1e6).toFixed(0) }));
  let nodes;
  try { nodes = demNodeBbox(image); } catch (err) { if (err.code === "rotated") throw err; throw new Error(tr("This GeoTIFF has no georeferencing (bounding box).")); } // #560; #786 — matched by code: the message is translated
  const [xmin, ymin, xmax, ymax] = nodes;
  const src = turnBands(await image.readRasters(), w, h, tiffTurn(image)); // one typed array per band; north-up, west first (#5513)
  const Ctor = src[0].constructor;
  const isFloat = Ctor === Float32Array || Ctor === Float64Array;
  const nearest = !isFloat;
  const bandsF = src.map((b) => {
    const f = new Float64Array(b.length);
    for (let i = 0; i < b.length; i++) { const v = b[i]; f[i] = info.noData !== null && v === info.noData ? NaN : v; }
    return f;
  });
  // size: the corner cover in the target CRS, with pixels as big as the source's there — the projected
  // footprint's own area (shoelace over the 4 corners) shared by the source's cells, not the larger cover's
  const probe = reprojectGrid({ xmin, ymin, xmax, ymax, gridW: 2, gridH: 2, band: new Float64Array(4) }, fromDef, toDef, 2, 2);
  const [txmin, tymin, txmax, tymax] = probe.bbox;
  const T = pointTransform(from, toEpsg);
  const q = [[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax]].map(([x, y]) => T(x, y));
  const area = Math.abs(q.reduce((s, [x, y], i) => { const [x2, y2] = q[(i + 1) % 4]; return s + x * y2 - x2 * y; }, 0)) / 2;
  const px = Math.sqrt(area / Math.max(1, (w - 1) * (h - 1)));
  const outW = Math.max(2, Math.round((txmax - txmin) / px) + 1), outH = Math.max(2, Math.round((tymax - tymin) / px) + 1);
  const g = reprojectGrid({ xmin, ymin, xmax, ymax, gridW: w, gridH: h, bands: bandsF }, fromDef, toDef, outW, outH, { nearest });
  const fill = info.noData !== null ? info.noData : isFloat ? freeNoData(g.bandsOut) : 0; // #4741
  const OutCtor = isFloat ? Float32Array : Ctor;
  const out = new OutCtor(outW * outH * nb); // pixel-interleaved, as geotiff.js writes it
  let empty = 0;
  for (let i = 0; i < outW * outH; i++) {
    let allNaN = true;
    for (let b = 0; b < nb; b++) {
      const v = g.bandsOut[b][i];
      if (Number.isFinite(v)) { out[i * nb + b] = v; allNaN = false; } else out[i * nb + b] = fill;
    }
    if (allNaN) empty++;
  }
  const [bx0, by0, bx1, by1] = g.bbox;
  const pw = (bx1 - bx0) / (outW - 1), ph = (by1 - by0) / (outH - 1);
  const geographic = /\+proj=longlat/.test(toDef);
  const meta = {
    width: outW, height: outH,
    ModelPixelScale: [pw, ph, 0],
    ModelTiepoint: [0, 0, 0, bx0 - pw / 2, by1 + ph / 2, 0], // pixel (0,0)'s outer corner (PixelIsArea)
    GTModelTypeGeoKey: geographic ? 2 : 1,
    GTRasterTypeGeoKey: 1,
    ...(geographic ? { GeographicTypeGeoKey: Number(toEpsg) } : { ProjectedCSTypeGeoKey: Number(toEpsg) }),
    ...(nb === 3 && !isFloat ? { PhotometricInterpretation: 2 } : {}),
    ...(info.noData !== null || isFloat ? { GDAL_NODATA: String(fill) } : {}),
  };
  const bytes = new Uint8Array(writeGeoTiff(out, meta));
  return { bytes, report: { from, width: w, height: h, bands: nb, outW, outH, pixel: pw, resampling: nearest ? "nearest" : "bilinear", emptyFraction: empty / (outW * outH), geographic } };
}

const mineGridLabel = (mine) => (mine?.name ? tr("the mine grid \"{name}\"", { name: mine.name }) : tr("the mine grid")); // #2812
// a GeoTIFF's bands through `resample(nodeGrid)` (nearest node: a turned grid makes no in-between values), written with `geoKeys`
async function resampledGeoTiff(info, resample, geoKeys, emptyMessage) {
  const { image, width: w, height: h, bands: nb } = info;
  if (w * h * nb > GEOTIFF_REPROJECT_MAX_SAMPLES) throw new Error(tr("This GeoTIFF is {w} × {h} × {nb} band(s) — over the {v} million-value limit for reprojecting in GeoStrix. Use QGIS / gdalwarp for a file this size.", { w: w.toLocaleString(), h: h.toLocaleString(), nb, v: (GEOTIFF_REPROJECT_MAX_SAMPLES / 1e6).toFixed(0) })); // #2812: the same limit and message
  let nodes;
  try { nodes = demNodeBbox(image); } catch (err) { if (err.code === "rotated") throw err; throw new Error(tr("This GeoTIFF has no georeferencing (bounding box).")); }
  const [xmin, ymin, xmax, ymax] = nodes;
  const src = turnBands(await image.readRasters(), w, h, tiffTurn(image)); // #5513
  const Ctor = src[0].constructor, isFloat = Ctor === Float32Array || Ctor === Float64Array;
  const outs = src.map((b) => {
    const values = new Float64Array(b.length);
    for (let i = 0; i < b.length; i++) { const v = b[i]; values[i] = info.noData !== null && v === info.noData ? NaN : v; }
    return resample({ nx: w, ny: h, x0: xmin, yTop: ymax, dx: (xmax - xmin) / Math.max(1, w - 1), dy: (ymax - ymin) / Math.max(1, h - 1), values }, Math.max(w, h));
  });
  const g0 = outs[0];
  if (!g0 || !g0.valid) throw new Error(emptyMessage);
  const outW = g0.nx, outH = g0.ny, fill = info.noData !== null ? info.noData : isFloat ? freeNoData(outs.map((o) => o.values)) : 0; // #4741
  const out = new (isFloat ? Float32Array : Ctor)(outW * outH * nb);
  let empty = 0;
  for (let i = 0; i < outW * outH; i++) {
    let allNaN = true;
    for (let b = 0; b < nb; b++) { const v = outs[b].values[i]; if (Number.isFinite(v)) { out[i * nb + b] = v; allNaN = false; } else out[i * nb + b] = fill; }
    if (allNaN) empty++;
  }
  const pw = g0.dx, ph = g0.dy, bx0 = g0.x0, by1 = g0.yTop;
  const meta = {
    width: outW, height: outH, ModelPixelScale: [pw, ph, 0], ModelTiepoint: [0, 0, 0, bx0 - pw / 2, by1 + ph / 2, 0], GTRasterTypeGeoKey: 1, ...geoKeys,
    ...(nb === 3 && !isFloat ? { PhotometricInterpretation: 2 } : {}), ...(info.noData !== null || isFloat ? { GDAL_NODATA: String(fill) } : {}),
  };
  const bytes = new Uint8Array(writeGeoTiff(out, meta));
  return { bytes, report: { width: w, height: h, bands: nb, outW, outH, pixel: pw, resampling: "nearest", emptyFraction: empty / (outW * outH) } };
}
async function mineGeoTiff(info, toEpsg, mine) {
  const toDef = getProj4DefSync(toEpsg);
  if (!toDef || !mineReaches(mine.mg, toEpsg)) throw new Error(tr("Can't take the mine grid to EPSG:{toEpsg} through its tie.", { toEpsg }));
  const geographic = /\+proj=longlat/.test(toDef);
  const keys = { GTModelTypeGeoKey: geographic ? 2 : 1, ...(geographic ? { GeographicTypeGeoKey: Number(toEpsg) } : { ProjectedCSTypeGeoKey: Number(toEpsg) }) };
  const r = await resampledGeoTiff(info, (g, max) => mineGridToProject(g, mine.mg, toEpsg, max * 2), keys, tr("None of the GeoTIFF lands in EPSG:{toEpsg} through the mine grid's tie.", { toEpsg }));
  return { bytes: r.bytes, report: { ...r.report, from: null, fromName: mineGridLabel(mine), geographic } };
}
// TASKS.csv #5305 — the other way: resampled onto the mine grid's own north, tagged user-defined (32767: the grid is no CRS, and no tag at all would read as WGS 84); values unchanged, a DEM's
// heights too (grid RL = elevation + the datum: the report says so)
async function toMineGeoTiff(info, from, toMine) {
  if (!from) throw new Error(tr("This GeoTIFF has no EPSG code in its tags — choose its CRS under \"From\"."));
  const def = getProj4DefSync(from);
  if (!def || !tieReaches(toMine.mg.tie, from)) throw new Error(tr("Can't convert from EPSG:{from} to EPSG:{toEpsg}.", { from, toEpsg: toMine.mg.tie.epsg }));
  const geographic = /\+proj=longlat/.test(def); // a source in degrees: its own pixel count, not twice it
  const r = await resampledGeoTiff(info, (g, max) => tieGridToLocal(g, toMine.mg.tie, from, geographic ? max : max * 2), { GTModelTypeGeoKey: 1, ProjectedCSTypeGeoKey: 32767 }, tr("None of the GeoTIFF lands on the mine grid through its tie."));
  return { bytes: r.bytes, report: { ...r.report, from, geographic: false, toName: mineGridLabel(toMine), rlOffset: toMine.rlOffset || 0 } };
}

export function reportGeoTiffText(r, toEpsg) {
  const size = r.geographic ? `${(r.pixel * 3600).toFixed(2)} arc-second` : `${r.pixel.toFixed(2)} m`;
  return tr("Saved a {outW} × {outH} GeoTIFF ({bands} band(s), {size} pixels, {resampling} resampling) in {v2}, from {v3} ({width} × {height}).", { outW: r.outW.toLocaleString(), outH: r.outH.toLocaleString(), bands: r.bands, size, resampling: r.resampling, v2: r.toName || crsName(toEpsg) || tr("EPSG:{toEpsg}", { toEpsg }), v3: r.fromName || crsName(r.from) || tr("EPSG:{from}", { from: r.from }), /* fromName: #2812 */ width: r.width.toLocaleString(), height: r.height.toLocaleString() })
    + (r.rlOffset ? " " + tr("Values are unchanged: if this is a DEM, add {off} m for the grid RL.", { off: r.rlOffset }) : "") // #5305
    + (r.emptyFraction > 0.001 ? tr(" {v}% of it lies outside the original footprint (the corners of the new rectangle) and is nodata.", { v: (r.emptyFraction * 100).toFixed(1) }) : "");
}

// TASKS.csv #1017 — a table's x / y columns reprojected (was inline in CartographyModule.jsx): every row kept with two new
// columns; a blank or non-numeric coordinate gives blanks (a blank cell is missing, not 0) and is counted in `bad`;
// 8 decimals of a degree for a geographic target, 3 of a metre otherwise (#1036). T: (x, y) -> [x, y].
// TASKS.csv #2461 (review #2325, WA uranium) — With From = WGS 84 lon / lat on MGA eastings and northings (570,000 / 6,687,000) the file
// would have held 4,201,421 E / 24,572,327 N with 0 bad rows. Under a geographic From, a pair outside +-180 / +-90 is no longitude /
// latitude: it is a bad row (left blank), and degreesOutOfRange counts them for the pane before Save.
const outsideDegrees = (x, y) => Math.abs(x) > 180 || Math.abs(y) > 90;
export function degreesOutOfRange(rows, xCol, yCol, sample = 500) {
  let checked = 0, outside = 0, example = null;
  const step = Math.max(1, Math.floor((rows || []).length / sample));
  for (let i = 0; i < (rows || []).length; i += step) {
    const x = Number(rows[i][xCol]), y = Number(rows[i][yCol]);
    if (rows[i][xCol] === "" || rows[i][yCol] === "" || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    checked++;
    if (outsideDegrees(x, y)) { outside++; if (!example) example = [x, y]; }
  }
  return { checked, outside, example };
}
// TASKS.csv #2588 (review #2486, WA lithium) — the same check for a UTM / MGA From: eastings no zone has (false easting 500,000 m: about
// 166,000 to 834,000, so outside 100,000-900,000) or northings no hemisphere has (outside 0-10,000,000). The company collar file's mine-grid
// columns (GBMG_East 7,307.62) under From = MGA zone 50 were 'reprojected' with 0 bad rows and named GBMG_East_EPSG28350.
const outsideUtm = (x, y) => x < 100000 || x > 900000 || y < 0 || y > 10000000;
export const isUtmCrs = (epsg) => /\+proj=utm\b/.test(getProj4DefSync(Number(epsg)) || "");
export function utmOutOfRange(rows, xCol, yCol, sample = 500) {
  let checked = 0, outside = 0, example = null;
  const step = Math.max(1, Math.floor((rows || []).length / sample));
  for (let i = 0; i < (rows || []).length; i += step) {
    const x = Number(rows[i][xCol]), y = Number(rows[i][yCol]);
    if (rows[i][xCol] === "" || rows[i][yCol] === "" || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    checked++;
    if (outsideUtm(x, y)) { outside++; if (!example) example = [x, y]; }
  }
  return { checked, outside, example };
}
// #2588 — the X / Y columns 'A file' opens on: a pair named after a map grid (MGA_E / MGA_N, GDA94_East, AMG_E ...; lib/gridColumns.js,
// the collar import's names) before a local or mine grid's (GBMG_East, Local_E), and before a lone word match; a plain x / easting /
// longitude column still wins. -> { x, y, prefix, geographic }
const PLAIN_XY = new Set(["x", "easting", "east", "e", "utm_e", "utme", "lon", "long", "longitude"]);
export function fileXYColumns(headers) {
  const g = guessGeophysColumns(headers);
  const pairs = gridCoordinateColumns(headers);
  if (pairs.length && !(g.x && PLAIN_XY.has(String(g.x).trim().toLowerCase()))) return { x: pairs[0].x, y: pairs[0].y, prefix: pairs[0].prefix, geographic: false };
  return { x: g.x, y: g.y, prefix: null, geographic: g.geographic };
}
// #2588 — the From a grid-named pair implies on this project: MGA_ / GDA_ columns on an MGA project, UTM_ on a UTM one (the same datum
// when the prefix names one). null when the names say nothing, or something else.
export function fromForGridPrefix(prefix, projectEpsg) {
  const p = String(prefix || "").toLowerCase(), name = crsName(Number(projectEpsg)) || "";
  if (!p || !name) return null;
  const family = /^(mga|gda)/.test(p) ? /MGA zone/.test(name) : /^utm/.test(p) ? /UTM zone/.test(name) : false;
  if (!family) return null;
  if (/2020/.test(p) && !/2020/.test(name)) return null;
  if (/94/.test(p) && !/GDA94/.test(name)) return null;
  return Number(projectEpsg);
}
// fromGeographic (#2461): the From CRS is longitude / latitude; fromUtm (#2588): a UTM / MGA From, whose out-of-range pairs are bad rows
export function reprojectTableRows(rows, { xCol, yCol, xName, yName, T, geographic, fromGeographic = false, fromUtm = false }) {
  let bad = 0;
  const num = (v) => (v === "" || v == null ? NaN : Number(v));
  const out = rows.map((r) => {
    const x = num(r[xCol]), y = num(r[yCol]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (fromGeographic && outsideDegrees(x, y)) || (fromUtm && outsideUtm(x, y))) { bad++; return { ...r, [xName]: "", [yName]: "" }; }
    const [nx, ny] = T(x, y);
    return { ...r, [xName]: +nx.toFixed(geographic ? 8 : 3), [yName]: +ny.toFixed(geographic ? 8 : 3) };
  });
  return { rows: out, bad };
}

// TASKS.csv #2130 (review #2013, Woodjam) — a table that says its own CRS: Woodjam's soil CSV has srid_source = 26910 on every row (the
// collar importer reads it, DATA.md), but 'A file' left From blank. A srid / epsg / crs column (srid_source, epsg_code, crs_in ...; not an
// output / target one) whose filled rows all hold the same known EPSG code. -> { epsg, col } | null
export function sridColumnEpsg(headers, rows) {
  const col = (headers || []).find((h) => /^(srid|epsg|crs)(_?(source|src|in|input|code|from))?$/i.test(String(h).trim()));
  if (!col) return null;
  let v = null;
  for (const r of rows || []) {
    const s = String(r?.[col] ?? "").trim().replace(/^epsg:/i, "");
    if (!s) continue;
    const n = Number(s);
    if (!Number.isInteger(n) || n <= 0 || (v != null && v !== n)) return null;
    v = n;
  }
  return v != null && crsName(v) ? { epsg: v, col } : null;
}

// TASKS.csv #2130 — a table's rows as GeoJSON points (RFC 7946: WGS 84 longitude / latitude, 8 decimals), every column a property.
// T: the From CRS -> EPSG:4326 transform. Rows with no usable X / Y are left out and counted. -> { geojson (text), points, bad }
export function rowsToGeoJSON(rows, { xCol, yCol, T, fromGeographic = false, fromUtm = false }) {
  const num = (v) => (v === "" || v == null ? NaN : Number(v));
  const features = [];
  let bad = 0;
  for (const r of rows || []) {
    const x = num(r[xCol]), y = num(r[yCol]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (fromGeographic && outsideDegrees(x, y)) || (fromUtm && outsideUtm(x, y))) { bad++; continue; }
    const [lon, lat] = T(x, y);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || outsideDegrees(lon, lat)) { bad++; continue; }
    features.push({ type: "Feature", geometry: { type: "Point", coordinates: [+lon.toFixed(8), +lat.toFixed(8)] }, properties: { ...r } });
  }
  return { geojson: JSON.stringify({ type: "FeatureCollection", features }), points: features.length, bad };
}
