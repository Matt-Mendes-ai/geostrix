// TASKS.csv #4741 — the GeoTIFF exports wrote -9999 as no-data: a real -9999 came back missing. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { fromArrayBuffer } from "geotiff";
import { terrainToGeoTIFFArrayBuffer } from "../src/lib/raster.js";
import { gridToGeoTIFF, rasterExportNote } from "../src/lib/gridExport.js";
import { freeNoData } from "../src/lib/geotiffWrite.js";

const decode = async (buf) => { const img = await (await fromArrayBuffer(buf)).getImage(); const nd = img.getGDALNoData(); return { nd, values: Array.from((await img.readRasters())[0], (v) => (v === nd ? null : v)) }; };
const values = [-9999, 0, -5, 12.5, NaN, -9999.0001, 100, -99999, 7];
const want = (v) => (Number.isFinite(v) ? Math.fround(v) : null);

test("terrain: a masked node is no-data, a real -9999 is not", async () => {
  const mask = new Uint8Array(2); mask[0] = 1 << 1; // node 1
  const back = await decode(terrainToGeoTIFFArrayBuffer({ bbox: [0, 0, 20, 20], gridW: 3, gridH: 3, elevations: values, noDataMask: mask }, 26909));
  assert.equal(back.nd, terrainToGeoTIFFArrayBuffer.lastNoData);
  assert.equal(back.nd, -999999);
  assert.deepEqual(back.values, values.map((v, i) => (i === 1 ? null : want(v))));
});

test("value grids: the same, and the note names the value written", async () => {
  const f = Float32Array.from(values);
  const back = await decode(gridToGeoTIFF({ nx: 3, ny: 3, x0: 0, yTop: 20, dx: 10, dy: 10, bands: [{ values: f }], epsg: 26909 }));
  assert.equal(back.nd, -999999);
  assert.deepEqual(back.values, values.map(want));
  const note = rasterExportNote({ name: "g", grid: { nx: 3, ny: 3, dx: 10, values: Buffer.from(f.buffer).toString("base64") } });
  assert.match(note, /no data -999999\./);
});

test("-9999 stays the usual value when nothing collides", () => {
  assert.equal(freeNoData([[1, 2, NaN]]), -9999);
  assert.equal(freeNoData([[-9999]]), -99999);
});
