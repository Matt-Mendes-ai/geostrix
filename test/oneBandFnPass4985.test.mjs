// TASKS.csv #4985 (audit 32, GS-332) — a spectral import ran its band function twice, on the picture's sample (at most 2,048 a side) and
// on the value grid's, and each pass guessed the reflectance encoding from its own pixels: a 4,096 x 1 Sentinel-2 file alternating
// (4000, 2000) with (800, 400) read 'Sentinel-2 offset' on the picture (every second pixel) and 'DN / 10,000' on the grid, so the picture
// showed a ratio of 3 and the grid 2, and the notice reported the last pass. The function now runs once, on the grid's read; the picture is
// that result shrunk. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { multibandTiff, stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
const { parseGeoTIFF } = await import("../src/lib/raster.js");
const { detectEncoding, evaluateIndex } = await import("../src/lib/spectralIndices.js");
const { b64ToF32 } = await import("../src/lib/inversion.js");
const values = (r) => Array.from(typeof r.grid.values === "string" ? b64ToF32(r.grid.values) : r.grid.values);

const n = 4096;
const swir1 = Float32Array.from({ length: n }, (_, i) => (i % 2 ? 800 : 4000)), swir2 = Float32Array.from({ length: n }, (_, i) => (i % 2 ? 400 : 2000));

test("one encoding for the picture and the grid, guessed from the grid's pixels", async () => {
  const used = [];
  const r = await parseGeoTIFF(multibandTiff([swir1, swir2], n, 1), {
    bandFn: (bands, isNoData) => {
      const enc = detectEncoding([bands[0], bands[1]], "sentinel2");
      used.push(enc);
      return evaluateIndex(bands, { B11: 1, B12: 2 }, "B11/B12", { isNoData, encoding: enc }).values;
    },
  });
  assert.deepEqual(used, ["scaled"], "one pass, on every pixel");
  const v = values(r);
  assert.ok(v.every((x) => Math.abs(x - 2) < 1e-6), "DN / 10,000 keeps the ratio at 2 everywhere");
  assert.ok(Array.from(r.pixels.data).filter((_, i) => i % 4 === 3).every((a) => a === 255));
});

test("a small file is read once too, and the picture and the grid hold the same values", async () => {
  let calls = 0;
  const a = Float32Array.from([1, 2, 3, 4]), b = Float32Array.from([2, 2, 2, 2]);
  const r = await parseGeoTIFF(multibandTiff([a, b], 2, 2), { bandFn: ([x, y]) => { calls++; return Float32Array.from(x, (v, i) => v / y[i]); } });
  assert.equal(calls, 1);
  assert.deepEqual(values(r), [0.5, 1, 1.5, 2]);
});
