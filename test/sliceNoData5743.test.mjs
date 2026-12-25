// TASKS.csv #5743 — a depth slice declared -99999 as no data even when a block held exactly -99999, so a GIS lost that block. The slices then
// take a value the model does not hold, as the GOCAD export does (#5687). Made-up blocks only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fromArrayBuffer } from "geotiff";
import { depthSliceTiffs, tensorFromCells } from "../src/lib/modelExport.js";

const read = async (values) => {
  // a 2 x 2 level with one place empty
  const cells = values.map((value, i) => ({ x: 500000 + (i % 2) * 10, y: 6000000 + Math.floor(i / 2) * 10, z: 100, dx: 10, dy: 10, dz: 5, value }));
  const out = depthSliceTiffs(cells, tensorFromCells(cells), 32609);
  const img = await (await fromArrayBuffer(out.files[0].data.slice().buffer)).getImage();
  return { out, nodata: img.getGDALNoData(), px: Array.from((await img.readRasters())[0]) };
};

test("#5743 a block of -99999 is a value in the slice, not no data", async () => {
  const { out, nodata, px } = await read([-99999, 2, 3]);
  assert.notEqual(nodata, -99999);
  assert.equal(out.noData, nodata);
  assert.deepEqual(px.filter((v) => v !== nodata).sort((a, b) => a - b), [-99999, 2, 3]);
  assert.equal(px.filter((v) => v === nodata).length, 1);
});

test("#5743 without one, -99999 is the no-data value as before", async () => {
  const { nodata, px } = await read([1, 2, 3]);
  assert.equal(nodata, -99999);
  assert.equal(px.filter((v) => v === -99999).length, 1);
});
