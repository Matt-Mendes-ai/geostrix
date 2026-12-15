// TASKS.csv #4989 (audit 32, GS-336) — the matched filter compared a cube stored as reflectance x 10,000 with a reference in 0-1 reflectance:
// the target pixel scored -0.556 instead of 1 (the reference sat inside the background, nowhere near the target). The spectral angle does
// not care about scale; the matched filter does. The reference is put on the cube's scale first: when the medians of the two are more than
// ~30 times apart (10^1.5; a mineral is never that far from a scene in the same units) it is scaled by the nearest power of ten, and the
// result says by how much. Made-up cube.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { matchMap, referenceScale } from "../src/lib/spectralMatch.js";

const B = 10, px = [(i) => 0.1 + 0.01 * i, (i) => 0.2 + 0.01 * i, (i) => 0.3 + 0.02 * i, (i) => 0.1 + 0.01 * i, (i) => 0.15 + 0.012 * i];
const cube = (s) => Array.from({ length: B }, (_, i) => Float32Array.from(px.map((f) => f(i) * s)));
const ref = Array.from({ length: B }, (_, i) => 0.3 + 0.02 * i);
const round = (m) => Array.from(m, (v) => +v.toFixed(3));

test("a cube in reflectance x 10,000 and a 0-1 reference: the same matched-filter scores as in reflectance", () => {
  const want = matchMap(cube(1), "mf", ref);
  assert.equal(want.map[2].toFixed(3), "1.000");
  const got = matchMap(cube(10000), "mf", ref);
  assert.deepEqual(round(got.map), round(want.map));
  assert.equal(got.refScale, 10000);
  assert.equal(want.refScale, 1);
});

test("a reference in percent against a reflectance cube", () => {
  const got = matchMap(cube(1), "mf", ref.map((v) => v * 100));
  assert.deepEqual(round(got.map), round(matchMap(cube(1), "mf", ref).map));
  assert.equal(got.refScale, 0.01);
});

test("a reference merely brighter than the scene is not rescaled", () => {
  assert.equal(referenceScale(cube(1), ref.map((v) => v * 5)), 1);
  assert.equal(referenceScale(cube(1), ref.map((v) => v / 5)), 1);
  assert.equal(referenceScale(cube(10000), ref), 10000);
  assert.equal(referenceScale(cube(100), ref), 100);
});

test("blank pixels and NoData do not set the scale; no reference or no pixels is 1", () => {
  const c = cube(10000); c[0][0] = -9999; c[3][1] = NaN;
  assert.equal(referenceScale(c, ref, (v) => v === -9999), 10000);
  assert.equal(referenceScale(c, null), 1);
  assert.equal(referenceScale([new Float32Array(0)], ref), 1);
});

test("the spectral angle is unchanged by the scale", () => {
  assert.deepEqual(round(matchMap(cube(10000), "sam", ref).map), round(matchMap(cube(1), "sam", ref).map));
});

test("the hyperspectral note says when the reference was rescaled", () => {
  const s = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.match(s, /stats\?\.refScale/);
});
