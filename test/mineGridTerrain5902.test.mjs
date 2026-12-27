// TASKS.csv #5902 — a terrain file with a CRS on a local mine grid with no tie landed at its UTM numbers and the message said only "Imported"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { writeArrayBuffer } from "geotiff";
import { parseDEMFiles } from "../src/lib/raster.js";
import { failedNotice } from "../src/lib/failedNotice.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

const N = 40, dem = (tag) => ({ name: "syn.tif", arrayBuffer: async () => writeArrayBuffer(new Float32Array(N * N).fill(300), { width: N, height: N, ModelPixelScale: [10, 10, 0], ModelTiepoint: [0, 0, 0, 620000, 5800000, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ...(tag ? { ProjectedCSTypeGeoKey: tag } : { ProjectedCSTypeGeoKey: 32767, GeographicTypeGeoKey: 32767 }) /* user-defined: no EPSG */ }) });
const KEPT = "It kept its EPSG:26910 numbers. Tie the mine grid to a CRS first (Maps > Project CRS).";

test("#5902 the numbers are kept and it is said, for the file's own CRS and for one typed", async () => {
  const t = await parseDEMFiles([dem(26910)], null, null, { gridMax: 40, untiedGrid: true });
  assert.ok(t.bbox[0] > 619000); assert.equal(t.tiedNote, KEPT);
  assert.equal((await parseDEMFiles([dem(null)], null, "26910", { gridMax: 40, untiedGrid: true })).tiedNote, KEPT);
});
test("#5902 no CRS in the file (its numbers are the grid's), a tied grid, or no grid: nothing of it is said", async () => {
  assert.equal((await parseDEMFiles([dem(null)], null, null, { gridMax: 40, untiedGrid: true })).tiedNote, null);
  assert.equal((await parseDEMFiles([dem(26910)], 26910, null, { gridMax: 40 })).tiedNote, null);
  const tie = tieFromOrigin({ lx: 0, ly: 0, wx: 620000, wy: 5799800, rotationDeg: 0, scale: 1, epsg: 26910 });
  assert.match((await parseDEMFiles([dem(26910)], null, null, { gridMax: 40, tie })).tiedNote, /through the grid's tie/);
});
test("#5902 cropped to the drillholes: the refusal names the missing tie", async () => {
  const cropTo = [0, 0, 2000, 2000];
  await assert.rejects(parseDEMFiles([dem(26910)], null, null, { cropTo, gridMax: 40, untiedGrid: true }), (e) => e.said && /None of these DEM tiles overlaps .* Tie the mine grid to a CRS first \(Maps > Project CRS\)\.$/.test(e.message));
  await assert.rejects(parseDEMFiles([dem(null)], null, null, { cropTo, gridMax: 40, untiedGrid: true }), (e) => !e.said && !/Tie the mine grid/.test(e.message));
});
test("#5902 Maps > Terrain says which grid has no tie", () => assert.ok(/parseDEMFiles\(files, [^\n]*untiedGrid: onLocalGrid\(project\) && !tie/.test(readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8"))));
test("#5902 that reason is the message itself; any other stays behind More", () => {
  const n = failedNotice("Couldn't import the terrain.", Object.assign(new Error("Tie it first."), { said: true })); assert.equal(n.text, "Tie it first."); assert.ok(!n.more);
  const o = failedNotice("Couldn't import the terrain.", new Error("bad offset")); assert.match(o.text, /^Couldn't import the terrain\./); assert.ok(o.more);
});
