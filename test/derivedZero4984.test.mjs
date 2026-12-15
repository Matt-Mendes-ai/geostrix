// TASKS.csv #4984 (audit 32, GS-331) — a file's NoData value is a code for MISSING INPUT: it was also applied to the band a spectral function
// derived from the file, so a perfect spectral match (angle 0) or a zero difference in a file declaring NoData = 0 became blank and
// transparent. The sentinel now masks the source values only; a derived band is missing only where it is not a number. Made-up 2 x 2 cubes.
import test from "node:test";
import assert from "node:assert/strict";
import { multibandTiff, stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
const { parseGeoTIFF } = await import("../src/lib/raster.js");
const { matchMap } = await import("../src/lib/spectralMatch.js");
const { b64ToF32 } = await import("../src/lib/inversion.js");
const values = (r) => Array.from(typeof r.grid.values === "string" ? b64ToF32(r.grid.values) : r.grid.values);
const alpha = (r) => Array.from(r.pixels.data).filter((_, i) => i % 4 === 3);

test("a perfect match (angle 0) survives a file whose NoData is 0; a pixel with a missing band stays blank", async () => {
  const bands = Array.from({ length: 10 }, (_, b) => Float32Array.from([1, 1 + b * 0.1, b === 4 ? 0 : 2 - b * 0.1, 1 + (b % 2)]));
  const r = await parseGeoTIFF(multibandTiff(bands, 2, 2, { noData: 0 }), { bandFn: (bs, isNoData) => matchMap(bs, "sam", Array(10).fill(1), { isNoData }).map });
  const v = values(r);
  assert.equal(v[0], 0, "the perfect match");
  assert.ok(v[1] > 0 && v[3] > 0);
  assert.ok(Number.isNaN(v[2]), "band 5 holds the NoData value: the input is missing");
  assert.deepEqual(alpha(r), [255, 255, 0, 255]);
});

test("a zero difference and a flat result are values, not gaps", async () => {
  const a = Float32Array.from([3, 5, 7, 0]), b = Float32Array.from([3, 4, 9, 2]);
  const r = await parseGeoTIFF(multibandTiff([a, b], 2, 2, { noData: 0 }), {
    bandFn: ([x, y], isNoData) => Float32Array.from(x, (v, i) => (isNoData(v) || isNoData(y[i]) ? NaN : v - y[i])),
  });
  assert.deepEqual(values(r).map((v) => (Number.isNaN(v) ? "blank" : v)), [0, 1, -2, "blank"]);
  assert.deepEqual(alpha(r), [255, 255, 255, 0]);
});

test("a file with no bandFn still treats its NoData value as missing", async () => {
  const r = await parseGeoTIFF(multibandTiff([Float32Array.from([0, 2, 3, 4])], 2, 2, { noData: 0 }), {});
  assert.ok(Number.isNaN(values(r)[0]));
  assert.equal(alpha(r)[0], 0);
});
