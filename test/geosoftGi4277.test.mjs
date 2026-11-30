// TASKS.csv #4277 (Kendal review) — a Geosoft grid's coordinate system is in its '.grd.gi' side file (a binary compound file whose projection block
// names the CRS), and GeoStrix never read it: the grids were taken as the project's CRS, the note said 'no readable CRS tag', and a .gi dropped with
// its grid was left out without a word. Synthetic bytes, no contractor's file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geosoftGiCrs, sideFileCrs } from "../src/lib/geosoftXml.js";
import { rasterFileSet } from "../src/lib/rasterSideFiles.js";
import { mapsDropRoutes } from "../src/lib/mapLayerBuild.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a compound-file signature, binary filler, then a projection block with its name among other printable runs
const giBytes = (name) => {
  const parts = [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], Array(64).fill(0), [...Buffer.from("LOC_XO\0")], [1, 2, 3], [...Buffer.from(" JPI")], [0, 0, 7]];
  if (name) parts.push([...Buffer.from(name)], [0, 0x9a, 0x11], [...Buffer.from("WGS 84")], [0], [...Buffer.from("EPSG")]);
  parts.push(Array(32).fill(0xff));
  return new Uint8Array(parts.flat());
};
const file = (name, bytes) => ({ name, text: async () => Buffer.from(bytes).toString("latin1"), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });

test("#4277 the CRS named in a .gi, matched to a known CRS by its full name", () => {
  assert.deepEqual(geosoftGiCrs(giBytes("WGS 84 / UTM zone 9N")), { epsg: 32609, name: "WGS 84 / UTM zone 9N" });
  assert.deepEqual(geosoftGiCrs(giBytes("NAD83 / UTM zone 10N")), { epsg: 26910, name: "NAD83 / UTM zone 10N" });
  assert.deepEqual(geosoftGiCrs(giBytes("Moon 2000 / UTM zone 9N")), { epsg: null, name: "Moon 2000 / UTM zone 9N" }, "named, but no CRS GeoStrix knows");
  assert.equal(geosoftGiCrs(giBytes(null)), null);
});

test("#4277 a .gi is paired with its grid, kept with it on a Maps drop, and read after the .xml and the .prj", async () => {
  const grd = { name: "SYN_TMI_25m.grd" }, gi = { name: "SYN_TMI_25m.grd.gi" };
  const set = rasterFileSet([grd, gi]);
  assert.equal(set.images[0].gi, gi);
  assert.deepEqual(set.orphans, []);
  assert.deepEqual(rasterFileSet([gi]).orphans, [gi], "alone it places nothing");
  assert.deepEqual(mapsDropRoutes(["SYN_TMI_25m.grd", "SYN_TMI_25m.grd.gi"]).raster, ["SYN_TMI_25m.grd", "SYN_TMI_25m.grd.gi"]);
  const g = file("SYN_TMI_25m.grd.gi", giBytes("WGS 84 / UTM zone 9N"));
  assert.deepEqual(await sideFileCrs({ gi: g }), { sideCrs: { epsg: 32609, from: "SYN_TMI_25m.grd.gi" }, unread: null });
  const prj = file("SYN_TMI_25m.prj", new Uint8Array(Buffer.from('PROJCS["NAD_1983_UTM_Zone_9N",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000],PARAMETER["False_Northing",0],PARAMETER["Central_Meridian",-129],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0],UNIT["Meter",1]]')));
  assert.equal((await sideFileCrs({ prj, gi: g })).sideCrs.from, "SYN_TMI_25m.prj", "a .prj wins over the .gi");
  assert.deepEqual(await sideFileCrs({ gi: file("x.grd.gi", giBytes(null)) }), { sideCrs: null, unread: "x.grd.gi" });
});

test("#4277 every raster door reads it and the pickers take .gi", () => {
  for (const p of ["modules/RasterModule.jsx", "modules/GeophysicsModule.jsx", "modules/viewer/importPipelineImpl.js"]) {
    const s = src(p);
    assert.match(s, /await sideFileCrs\(/, p);
    assert.match(s, /"\\"\{file\}\\" was not read: set Source CRS\."/, p);
  }
  assert.match(src("lib/raster.js"), /\(await sideFileCrs\(im\)\)\.sideCrs\?\.epsg/);
  assert.match(src("modules/RasterModule.jsx"), /accept="[^"]*\.prj,\.gi"/);
  assert.match(src("modules/GeophysicsModule.jsx"), /accept="\.tif,\.tiff,\.grd,\.gxf,\.ers,\.xml,\.prj,\.gi"/);
});
