// TASKS.csv #5472 — how a Sentinel-2 layer was made is kept with it; loose bands with no metadata that sit at the floor of 1 are said.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromArrayBuffer } from "geotiff";
import { writeGeoTiff } from "../src/lib/geotiffWrite.js";
import { readS2Files } from "../src/lib/sentinel2Read.js";

const openTiff = async (f) => fromArrayBuffer(await f.arrayBuffer());
const tif = (name, values) => {
  const body = writeGeoTiff(Uint16Array.from(values), { width: 10, height: 10, BitsPerSample: [16], SampleFormat: [1], ModelPixelScale: [10, 10, 0], ModelTiepoint: [0, 0, 0, 500000, 6100100, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 32610 });
  const f = new File([body], name); Object.defineProperty(f, "webkitRelativePath", { value: name }); return f;
};

test("#5472 loose bands: what was done is returned, and many pixels at 1 are said", async () => {
  const held = await readS2Files([tif("B04.tif", Array.from({ length: 100 }, (_, i) => (i < 5 ? 1 : 3000))), tif("B03.tif", new Array(100).fill(2000))], ["B4", "B3"], { openTiff });
  assert.deepEqual(held.made, { offsets: null, quantification: null, baseline: "" });
  assert.match(held.note, /5(\.0)?% pixels at 1/);
  const clean = await readS2Files([tif("B04.tif", new Array(100).fill(3000))], ["B4"], { openTiff });
  assert.doesNotMatch(clean.note, /pixels at 1/);
});

test("#5472 the layer keeps it, for a fetched scene and a file", () => {
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(src("../src/lib/imageryFetch.js"), /made: \{ offsets: /);
  assert.equal(src("../src/components/SpectralIndexModal.jsx").match(/\.\.\.madeRef\.current/g)?.length, 2, "the index and the products");
});
