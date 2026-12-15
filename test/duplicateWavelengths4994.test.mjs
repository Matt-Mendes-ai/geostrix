// TASKS.csv #4994 (audit 32, GS-341) — five bands all labelled 2,200 nm (reflectance 1, 0.9, 0.7, 0.9, 1) gave a feature depth of -Infinity,
// counted as valid: the continuum hull divided by a zero span. Bands at the same wavelength are now averaged into one (the policy), the bands
// are put in wavelength order, a window needs five distinct wavelengths, and only a finite depth counts as valid. Made-up spectra.
import test from "node:test";
import assert from "node:assert/strict";
import { featureMap } from "../src/lib/hyperspectral.js";

const px = (vals) => vals.map((v) => Float32Array.of(v));

test("five bands at one wavelength: not a window (no -Infinity depth counted valid)", () => {
  assert.throws(() => featureMap(px([1, 0.9, 0.7, 0.9, 1]), [2200, 2200, 2200, 2200, 2200]), /band/);
});

test("distinct wavelengths: depth 0.3 at 2,190 nm (unchanged)", () => {
  const r = featureMap(px([1, 0.9, 0.7, 0.9, 1]), [2120, 2150, 2190, 2220, 2260]);
  assert.ok(Math.abs(r.depth[0] - 0.3) < 1e-6);
  assert.equal(r.valid, 1);
});

test("a repeated wavelength is averaged into one band", () => {
  const r = featureMap(px([1, 0.9, 0.7, 0.71, 0.9, 1]), [2120, 2150, 2190, 2190, 2220, 2260]);
  assert.ok(Math.abs(r.depth[0] - 0.295) < 1e-6, String(r.depth[0]));
  assert.equal(r.valid, 1);
  assert.ok(Number.isFinite(r.wavelength[0]));
});

test("bands given out of order give the same answer as in order", () => {
  const a = featureMap(px([1, 0.9, 0.7, 0.9, 1]), [2120, 2150, 2190, 2220, 2260]);
  const b = featureMap(px([0.9, 1, 1, 0.7, 0.9]), [2220, 2260, 2120, 2190, 2150]);
  assert.ok(Math.abs(a.depth[0] - b.depth[0]) < 1e-6);
  assert.ok(Math.abs(a.wavelength[0] - b.wavelength[0]) < 1e-6);
});

test("four distinct wavelengths among six bands is too few", () => {
  assert.throws(() => featureMap(px([1, 0.9, 0.7, 0.7, 0.9, 0.9]), [2120, 2150, 2190, 2190, 2220, 2220]), /band/);
});
