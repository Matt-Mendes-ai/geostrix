// TASKS.csv #6051 — an elevation model or a grid that names no CRS, in a project with no CRS: a terrain went in without a word, a raster with a message. The project's CRS is asked,
// once for the files picked together and before any is stored. The real panes over the real store; made-up grids.
import test from "node:test";
import assert from "node:assert/strict";
import { panes, open, file } from "./helpers/crsAsk.mjs";
import { tiff, X0, YTOP } from "./helpers/demTiff.mjs";

const B = await panes("Geophysics", "Raster"), NONE = 32767; // GeoTIFF: user-defined, no code
const terrain = (s, C, h) => h(C.Geophysics, { embedded: true, forcePane: "terrain" }), raster = (s, C, h) => h(C.Raster, { embedded: true });
const grid = (o) => tiff({ w: 12, h: 12, epsg: NONE, ...o }), west = X0 - 5, south = YTOP - 115;
const corner = (a) => [a.points[0].x, a.points[0].y];

test("an elevation model with no CRS: asked before it is the terrain, with its corners", async (t) => {
  const w = await open(t, B, terrain, { answer: 32609 }); await w.pick(/tif/, [grid({ name: "dem.tif" })], 700);
  assert.equal(w.asked.length, 1); assert.equal(w.asked[0].had.terrain, 0); assert.ok(Math.abs(corner(w.asked[0])[0] - west) < 11 && Math.abs(corner(w.asked[0])[1] - south) < 11, String(corner(w.asked[0])));
  assert.equal(w.had().terrain, 1); assert.equal(w.v.s.project.epsg, 32609); assert.match(w.asked[0].reason, /^dem\.tif: /);
});
test("grids with no CRS: one question for the two, before either is stored; put off, both go in as they are", async (t) => {
  for (const answer of [32609, null]) {
    const w = await open(t, B, raster, { answer }); await w.pick(/tif/, [grid({ name: "mag.tif" }), grid({ name: "rad.tif", x0: X0 + 400 })], 900);
    assert.deepEqual(w.asked.map((a) => a.had.rasters), [0]); assert.equal(w.had().rasters, 2); assert.ok(Math.abs(w.v.s.rasters[0].bbox[0] - west) < 11);
  }
});
test("not asked: a grid that names its CRS, a project with a CRS, a local grid", async (t) => {
  for (const [f, setup] of [[grid({ epsg: 32609, name: "a.tif" })], [grid({ name: "c.tif" }), (s) => s.setEpsg(32609)], [grid({ name: "d.tif" }), (s) => s.setLocalGrid("Mine")]]) {
    for (const [pane, key] of [[terrain, "terrain"], [raster, "rasters"]]) { const w = await open(t, B, pane, { setup }); await w.pick(/tif/, [f], 600); assert.equal(w.asked.length, 0, `${f.name} ${key}`); assert.equal(w.had()[key], 1); }
  }
});
