// TASKS.csv #4151 (review #4143) — a terrain grid in a raster format (a Geosoft / Surfer .grd, a .gxf, an ER Mapper .ers) becomes the terrain:
// the start dialog takes it (with its side files) as a terrain, the terrain importer reads it with the raster readers, its .prj names its
// CRS, a Geosoft .gi beside it gets no card, and a file it cannot read is named with the formats it reads. A synthetic Surfer 6 grid.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDEMFiles } from "../src/lib/raster.js";
import { rowsDemTile } from "../src/lib/gridDemTile.js";
import { groundFileKind, groundSplit, whatIsThis } from "../src/lib/startChecklist.js";

const NE = 21, NV = 16, X0 = 600000, Y0 = 6100000, D = 25;
const z = (x, y) => 500 + 0.01 * (x - X0) + 0.02 * (y - Y0);
function surfer6() { // rows south -> north, as Surfer writes them
  const s = new DataView(new ArrayBuffer(56 + NE * NV * 4));
  "DSBB".split("").forEach((ch, i) => s.setUint8(i, ch.charCodeAt(0))); s.setInt16(4, NE, true); s.setInt16(6, NV, true);
  [X0, X0 + D * (NE - 1), Y0, Y0 + D * (NV - 1), 0, 2000].forEach((v, i) => s.setFloat64(8 + 8 * i, v, true));
  for (let r = 0; r < NV; r++) for (let c = 0; c < NE; c++) s.setFloat32(56 + 4 * (r * NE + c), z(X0 + c * D, Y0 + r * D), true);
  return s.buffer;
}
const fileOf = (name, body) => ({ name, arrayBuffer: async () => (typeof body === "string" ? new TextEncoder().encode(body).buffer : body.slice(0)), text: async () => (typeof body === "string" ? body : "") });
const PRJ_26909 = 'PROJCS["NAD_1983_UTM_Zone_9N",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],'
  + 'PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",-129.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
const at = (t, x, y) => { // the terrain at the node nearest (x, y), less the plane there
  const [x0, y0, x1, y1] = t.bbox, i = Math.round(((x - x0) / (x1 - x0)) * (t.gridW - 1)), j = Math.round(((y1 - y) / (y1 - y0)) * (t.gridH - 1));
  return t.elevations[j * t.gridW + i] - z(x0 + (i / (t.gridW - 1)) * (x1 - x0), y1 - (j / (t.gridH - 1)) * (y1 - y0)); // against the plane at that node
};

test("#4151: a Surfer .grd is read as the terrain, north row first, in the CRS its .prj names", async () => {
  const grd = fileOf("site_DTM_25m.grd", surfer6());
  const t = await parseDEMFiles([fileOf("site_DTM_25m.grd.gi", "\u0001binary"), grd, fileOf("site_DTM_25m.prj", PRJ_26909)], 26909, null, { gridMax: 64 });
  assert.equal(t.name, "site_DTM_25m.grd");
  assert.equal(t.epsgTag, 26909, "from the .prj");
  assert.deepEqual(t.bbox, [X0, Y0, X0 + D * (NE - 1), Y0 + D * (NV - 1)]);
  for (const [x, y] of [[X0, Y0], [X0 + 500, Y0 + 375], [X0 + 250, Y0 + 100]]) assert.ok(Math.abs(at(t, x, y)) < 0.01, `${x},${y}: ${at(t, x, y)} m off`);
  const noTag = await parseDEMFiles([fileOf("g.grd", surfer6())], 26909, null, { gridMax: 64 });
  assert.equal(noTag.epsgTag, null, "no CRS of its own: the start dialog's place picker asks");
  const cut = await parseDEMFiles([fileOf("g.grd", surfer6())], 26909, null, { cropTo: [X0 + 100, Y0 + 100, X0 + 200, Y0 + 200], gridMax: 64 });
  assert.ok(cut.readPixels < NE * NV / 2 && cut.cropped, `read ${cut.readPixels}`);
  assert.ok(Math.abs(at(cut, X0 + 150, Y0 + 150)) < 0.01);
});

test("#4151: the tile thins a big grid to readMax nodes a side and keeps no-data", () => {
  const n = 101, values = new Float64Array(n * n).map((_, i) => (i === 0 ? 1e30 : i));
  const t = rowsDemTile({ name: "g.gxf", values, ncols: n, nrows: n, x0: 0, y0: 0, dx: 1, dy: 1, dummy: 1e30 }, { readMax: 11 });
  assert.deepEqual([t.srcW, t.srcH, t.resampled], [11, 11, true]);
  assert.deepEqual(t.bbox, [0, 0, 100, 100]);
  assert.ok(Number.isNaN(t.band[10 * 11]), "the south-west node (the first value) is no-data, last row first column");
  assert.equal(t.band[0], (n - 1) * n, "the north-west node");
});

test("#4151: the start dialog takes a grid and its side files as the terrain; a .gi gets no card", () => {
  assert.deepEqual(["dtm.grd", "dtm.GXF", "dtm.ers", "mag.tif"].map(groundFileKind), ["terrain", "terrain", "terrain", "terrain"]);
  const names = (l) => l.map((f) => f.name);
  const s = groundSplit(["dtm.grd.gi", "collars.csv", "dtm.grd", "dtm.grd.xml", "dtm.prj", "other.prj"].map((name) => ({ name })));
  assert.deepEqual(names(s.terrain), ["dtm.grd", "dtm.grd.gi", "dtm.grd.xml", "dtm.prj"]);
  assert.deepEqual(names(s.rest), ["collars.csv", "other.prj"]);
  assert.deepEqual(names(groundSplit([{ name: "dem.ers" }, { name: "dem" }]).terrain), ["dem.ers", "dem"], "an ER Mapper header and its data file");
  assert.equal(whatIsThis("dtm.grd.gi"), null);
});

test("#4151: a file the terrain importer cannot read is named, with the formats it reads", async () => {
  await assert.rejects(parseDEMFiles([fileOf("notes.tif", "plain text")], 26909), (e) => /"notes\.tif" is not a GeoTIFF, \.grd, \.gxf or \.ers terrain \(.+\)\./.test(e.message));
  await assert.rejects(parseDEMFiles([fileOf("bad.grd", new ArrayBuffer(600))], 26909), /"bad\.grd" is not a GeoTIFF, \.grd, \.gxf or \.ers terrain \(Not a Geosoft or Surfer binary grid/);
});
