// TASKS.csv #4991 (audit 32, GS-338) — with the vegetation mask on, only the bands the formula uses were checked: B11 / B12 = 0.4 / 0.2 stayed 2
// with a NaN NIR, a red at the file's declared NoData (65535) or a NIR of 0, so a pixel whose vegetation could not be judged passed as bare
// ground. The NIR and red now get the index's own checks (finite, above 0, not NoData, above 0 after conversion); a pixel that fails is left
// out and counted apart (vegUnknown), not as vegetated. Made-up reflectances.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { evaluateIndex } from "../src/lib/spectralIndices.js";

const mapping = { B4: 1, B8: 2, B11: 3, B12: 4 }, veg = { nir: "B8", red: "B4", max: 0.4 };
const run = (nir, red, opts = {}) => evaluateIndex([[red], [nir], [0.4], [0.2]].map((a) => Float32Array.from(a)), mapping, "B11 / B12", { veg, ...opts });

test("missing NIR or red: the pixel is left out and counted as undecided, not vegetated", () => {
  for (const [nir, red, why] of [[NaN, 0.1, "NaN NIR"], [0, 0.1, "zero NIR"], [0.3, NaN, "NaN red"], [0.3, -0.01, "negative red"]]) {
    const r = run(nir, red);
    assert.ok(Number.isNaN(r.values[0]), why);
    assert.equal(r.vegUnknown, 1, why);
    assert.equal(r.vegetated, 0, why);
  }
});

test("a red at the declared NoData is undecided", () => {
  const r = run(0.3, 65535, { isNoData: (v) => v === 65535 });
  assert.ok(Number.isNaN(r.values[0]));
  assert.equal(r.vegUnknown, 1);
});

test("NoData and zero are judged on the file's values, then the converted ones", () => {
  const S = (a) => Float32Array.from(a);
  // Sentinel-2 offset: DN 1000 is reflectance 0 after the offset, which is no reflectance
  const r = evaluateIndex([S([1000]), S([3000]), S([5000]), S([3000])], mapping, "B11 / B12", { veg, encoding: "s2offset" });
  assert.equal(r.vegUnknown, 1);
  assert.ok(Number.isNaN(r.values[0]));
});

test("valid inputs: bare ground kept, vegetation left out, nothing undecided", () => {
  const bare = run(0.3, 0.25);
  assert.equal(bare.values[0], 2);
  assert.equal(bare.vegUnknown, 0);
  const green = run(0.8, 0.1);
  assert.ok(Number.isNaN(green.values[0]));
  assert.equal(green.vegetated, 1);
  assert.equal(green.vegUnknown, 0);
});

test("with the mask off, missing NIR does not matter", () => {
  const r = evaluateIndex([[NaN], [NaN], [0.4], [0.2]].map((a) => Float32Array.from(a)), mapping, "B11 / B12");
  assert.equal(r.values[0], 2);
  assert.equal(r.vegUnknown, 0);
});

test("the index dialog says how many pixels were left out undecided", () => {
  const s = fs.readFileSync(new URL("../src/components/SpectralIndexModal.jsx", import.meta.url), "utf8");
  assert.match(s, /vegUnknown/);
});
