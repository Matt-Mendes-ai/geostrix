// TASKS.csv #4796 — a GeoPackage table of mixed geometry types took its first feature's: a line after a point was imported as its first vertex
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { blob, withBlobs } from "./helpers/gpkgRaw.mjs";
register("./helpers/viteUrlLoader.mjs", import.meta.url);
const { buildGeoPackage, parseGeoPackage, gpkgFeaturesToRows } = await import("../src/lib/gpkg.js");

const POINT = blob(1001, [1, 2, 10]), LINE = blob(1002, [[3, 4, 10], [5, 6, 10]]), POLY = blob(1003, [[[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 0]]]);
async function table(blobs) {
  const features = blobs.map((_, i) => ({ geometry: [[0, 0, 0]], attributes: { name: `f${i + 1}` } }));
  const made = await buildGeoPackage([{ name: "geo", features, geomType: "point", epsg: 26910 }]);
  return (await parseGeoPackage(await withBlobs(made, "geo", blobs))).layers;
}
const shape = (layers) => layers.map((l) => [l.name, l.geomType, l.features.map((f) => f.attributes.name), l.epsg]);

test("#4796 a point then a line: two layers, the line whole", async () => {
  const layers = await table([POINT, LINE]);
  assert.deepEqual(shape(layers), [["geo (points)", "point", ["f1"], 26910], ["geo (lines)", "polyline", ["f2"], 26910]]);
  const r = gpkgFeaturesToRows(layers[1]).rows[0];
  assert.deepEqual([r.x, r.y, r.x2, r.y2], [3, 4, 5, 6]);
});

test("#4796 a line then a point, and points with polygons", async () => {
  assert.deepEqual(shape(await table([LINE, POINT])), [["geo (lines)", "polyline", ["f1"], 26910], ["geo (points)", "point", ["f2"], 26910]]);
  const layers = await table([POINT, POLY, POINT]);
  assert.deepEqual(shape(layers), [["geo (points)", "point", ["f1", "f3"], 26910], ["geo (polygons)", "polygon", ["f2"], 26910]]);
  assert.equal(layers[1].features[0].geometry.length, 4);
});

test("#4796 one family stays one layer under the table's name, multi-part lines included", async () => {
  const multi = blob(1005, [[[0, 0, 0], [1, 1, 0]], [[2, 2, 0], [3, 3, 0]]]);
  const layers = await table([LINE, multi]);
  assert.deepEqual(shape(layers), [["geo", "polyline", ["f1", "f2"], 26910]]);
  assert.equal(layers[0].features[1].parts.length, 2);
});

test("#4796 a feature that cannot be read is counted once", async () => {
  const layers = await table([POINT, LINE, Uint8Array.from([1, 2, 3])]);
  assert.equal(layers.reduce((n, l) => n + l.skippedCount, 0), 1);
});
