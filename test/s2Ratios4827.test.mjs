// TASKS.csv #4827 — ratios, vegetation-stress indices and RGB composites from Grant Boxer's Sent2_Processing_Plugin v1.23.0. Synthetic values;
// the expected numbers are worked by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INDEX_PRESETS, SENSORS, compileExpression } from "../src/lib/spectralIndices.js";
import { productOutputs, rgbComposite, reflectanceBands } from "../src/lib/s2Products.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const v = { B1: 0.04, B2: 0.05, B3: 0.08, B4: 0.1, B5: 0.15, B6: 0.3, B7: 0.4, B8: 0.45, B8A: 0.5, B11: 0.25, B12: 0.2 };
const at = (id) => compileExpression(INDEX_PRESETS.find((p) => p.id === id).expr, SENSORS.sentinel2.roles).fn(v);

test("#4827 the plugin's ratios", () => {
  near(at("s2_fe_oxides"), 0.25 / 0.45);
  near(at("s2_fe_silicates"), 0.2 / 0.25);
  near(at("s2_gossan"), 0.25 / 0.1);
});

test("#4827 the seven vegetation-stress ratios", () => {
  const want = { s2_vs_sr1: 0.5, s2_vs_sr4: 0.08 / 0.3, s2_vs_sr6: 1.5, s2_vs_ari: 1 / 0.08 - 1 / 0.15, s2_vs_nd8: 0.3 / 0.5, s2_vs_sr9: 3.75, s2_vs_nd3: -0.01 / 0.09 };
  for (const [id, x] of Object.entries(want)) near(at(id), x);
  assert.equal(INDEX_PRESETS.filter((p) => p.veg).length, 7);
});

test("#4827 every band of every preset can be chosen and fetched", () => {
  const assets = readFileSync(new URL("../src/lib/imageryFetch.js", import.meta.url), "utf8").match(/const S2_ASSETS = \{[^}]*\}/)[0];
  for (const r of SENSORS.sentinel2.roles) assert.match(assets, new RegExp(`\\b${r}: "`), r);
  for (const p of INDEX_PRESETS.filter((p) => p.sensor === "sentinel2" && p.expr)) compileExpression(p.expr, SENSORS.sentinel2.roles);
});

test("#4827 a composite stretches each channel from its 0.05 to its 99.5 percentile; a pixel missing a channel is transparent", () => {
  const n = 1000, ramp = Float32Array.from({ length: n }, (_, i) => i), double = Float32Array.from(ramp, (x) => 2 * x), hole = Float32Array.from(ramp);
  hole[3] = NaN;
  const [r, g, b, a] = rgbComposite([ramp, double, hole]);
  // percentile (linear): position p x (n - 1) -> lo = 0.4995, hi = 994.005; 500 -> (500 - 0.4995) / 993.5055 x 255 = 128.2
  assert.equal(r[500], 128); assert.equal(g[500], 128); assert.equal(r[0], 0); assert.equal(r[999], 255);
  assert.equal(a[500], 255); assert.equal(a[3], 0);
});

test("#4827 the composites are the plugin's: B12, B4, B2 and B11/B12, B8A/B12, B8A/B3", () => {
  const rows = { B2: [0.1, 0.2], B3: [0.1, 0.1], B4: [0.3, 0.1], B8A: [0.4, 0.2], B11: [0.2, 0.4], B12: [0.2, 0.1] };
  const bands = Object.values(rows).map((x) => Float32Array.from(x));
  const map = Object.fromEntries(Object.keys(rows).map((k, i) => [k, i + 1]));
  const picture = (id) => productOutputs(INDEX_PRESETS.find((p) => p.id === id))[0].make(reflectanceBands(bands, map, Object.keys(map)));
  // two pixels: each channel's lower value becomes (about) 0, its higher 255
  const geo = picture("s2_rgb_geology").rgba, reg = picture("s2_rgb_regolith").rgba;
  assert.deepEqual(geo.slice(0, 3).map((c) => Array.from(c)), [[255, 0], [255, 0], [0, 255]]);
  // B8A / B12 is 2 in both pixels: a channel with no spread is black, as the plugin makes it
  assert.deepEqual(reg.slice(0, 3).map((c) => Array.from(c)), [[0, 255], [0, 0], [255, 0]]);
  assert.deepEqual(INDEX_PRESETS.find((p) => p.id === "s2_rgb_regolith").rgb, ["B11/B12", "B8A/B12", "B8A/B3"]);
});
