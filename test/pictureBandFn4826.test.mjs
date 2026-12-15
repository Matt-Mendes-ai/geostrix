// TASKS.csv #4826 — a band function may make a picture (a class map, a composite): red, green, blue and alpha, taken nearest-pixel so class
// colours are never averaged, with no value grid. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { multibandTiff, stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
const { parseGeoTIFF } = await import("../src/lib/raster.js");
const rgba = () => ({ rgba: [[255, 0, 0, 9], [0, 255, 0, 9], [0, 0, 255, 9], [255, 255, 0, 255]].map((c) => Float32Array.from(c)) });
const file = () => multibandTiff([Float32Array.from([1, 2, 3, 4]), Float32Array.from([1, 1, 1, 1])], 4, 1);

test("#4826 a picture keeps its transparency and has no values", async () => {
  const r = await parseGeoTIFF(file(), { bandFn: rgba });
  // pixel 0 red, 1 green, 2 blue but transparent (alpha 0), 3 the dark opaque one
  assert.deepEqual(Array.from(r.pixels.data), [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 0, 9, 9, 9, 255]);
  assert.equal(r.grid, null);
});

test("#4826 a picture too big for the texture is thinned, not averaged", async () => {
  const r = await parseGeoTIFF(file(), { bandFn: rgba, maxSide: 2 });
  assert.equal(r.pixels.width, 2);
  const px = Array.from(r.pixels.data);
  assert.deepEqual(px.slice(0, 4), [0, 255, 0, 255], "the pixel at the cell's centre");
  assert.deepEqual(px.slice(4, 8), [9, 9, 9, 255]);
});
