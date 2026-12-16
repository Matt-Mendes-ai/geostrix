// TASKS.csv #4666 — Grant Boxer's Sentinel-2 processing in GeoStrix: his iron-mineral limits as named, documented defaults the user can
// change (and a raster records the ones it was made with), and his credit in Help > Third-party licences. The methods themselves came in
// #4826-#4828 (s2IronMinerals4826, s2Ratios4827, s2Pca4828). Synthetic 3 x 3 scene, the same as #4826's.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FE_LIMITS } from "../src/lib/spectralIndices.js";
import { ironMinerals, productOutputs } from "../src/lib/s2Products.js";
import { bundledData } from "../scripts/third-party-licenses.mjs";

const B3 = [0.20, 0.10, 0.06, 0.10, 0.08, 0.08, 0, 0.20, 0.10];
const B4 = [0.15, 0.195, 0.204, 0.12, 0.03, 0.05, 0.1, 0.14, 0.085];
const B8 = [0.22, 0.25, 0.25, 0.15, 0.40, 0.02, 0.2, 0.20, 0.11];
const bands = () => ({ B3: Float32Array.from(B3, (v) => v || NaN), B4: Float32Array.from(B4), B8: Float32Array.from(B8) });
const copy = (o) => JSON.parse(JSON.stringify(o));

test("#4666 Grant's limits are named defaults: Cudahy's ratio classes, the peaks +-5 nm, NDVI 0-0.3 and NDWI <= 0", () => {
  assert.deepEqual(copy(FE_LIMITS), {
    ratio: { goethite: [0.6, 0.9], jarosite: [1.8, 2.1], hematite: [3.3, 3.5] },
    peak: { goethite: [775, 785], jarosite: [730, 740], hematite: [845, 855] },
    ndvi: [0, 0.3], ndwiMax: 0,
  });
  assert.ok(Object.isFrozen(FE_LIMITS) && Object.isFrozen(FE_LIMITS.ratio.goethite), "the defaults cannot be changed by accident");
  const src = fs.readFileSync("src/lib/spectralIndices.js", "utf8"), at = src.indexOf("export const FE_LIMITS"), note = src.slice(at - 900, at);
  for (const re of [/Grant Boxer/, /Sent2_Processing_Plugin v1\.23\.0/, /Cudahy/, /Van der Werff/, /Remote Sens\. 2026, 18, 2240/]) assert.match(note, re, "the source is cited where the defaults are");
});

test("#4666 the defaults give what #4826 gave; changed limits change the classes and the mask", () => {
  const before = ironMinerals(bands(), { method: "ratio", mask: true });
  assert.deepEqual([...before.classes], [1, 2, 3, 0, 255, 255, 255, 1, 1]);
  assert.deepEqual([...ironMinerals(bands(), { method: "ratio", mask: true, limits: FE_LIMITS }).classes], [...before.classes]);
  const L = copy(FE_LIMITS);
  L.ratio.goethite = [0.72, 0.9]; // pixel 7 (0.70) falls out; pixel 0 (0.75) and 8 (0.85) stay
  assert.deepEqual([...ironMinerals(bands(), { method: "ratio", mask: true, limits: L }).classes], [1, 2, 3, 0, 255, 255, 255, 0, 1]);
  L.ndwiMax = 0.9; L.ndvi = [-1, 0.3]; // the water pixel (NDWI 0.6, NDVI -0.43, ratio 0.625) is kept and classed; vegetation (NDVI 0.86) is still masked
  const r = ironMinerals(bands(), { method: "ratio", mask: true, limits: L });
  assert.deepEqual([...r.classes], [1, 2, 3, 0, 255, 0, 255, 0, 1]);
  assert.equal(r.masked, 1);
  L.ratio.goethite = [0.6, 0.9];
  assert.equal(ironMinerals(bands(), { method: "ratio", mask: true, limits: L }).classes[5], 1);
});

test("#4666 each iron-mineral raster records the limits it was made with", () => {
  const preset = { id: "s2_femin_ratio", femin: "ratio" };
  const L = copy(FE_LIMITS); L.ratio.hematite = [3.2, 3.6];
  const outs = productOutputs(preset, { mask: true, limits: L });
  assert.equal(outs.length, 2);
  for (const o of outs) assert.deepEqual(o.meta(), { limits: { ratio: L.ratio, ndvi: [0, 0.3], ndwiMax: 0 } });
  assert.deepEqual(productOutputs(preset, { mask: false })[0].meta(), { limits: { ratio: copy(FE_LIMITS.ratio) } }, "no mask: no mask limits");
});

test("#4666 the dialog: the limits in a closed fold under the iron-mineral options, with the source and a reset", () => {
  const m = fs.readFileSync("src/components/SpectralIndexModal.jsx", "utf8");
  assert.match(m, /<MoreFold summary=\{tr\("Limits"\)\}/);
  assert.match(m, /productOutputs\(product, \{ mask: maskFe, components: pcCount, limits: feLimits \}\)/);
  assert.match(m, /tr\("Defaults: \{source\}\.", \{ source: "Grant Boxer, Sent2_Processing v1\.23\.0/);
  assert.match(m, /setFeLimits\(FE_LIMITS\)/);
});

test("#4666 Help > Third-party licences credits Grant Boxer's methods, used with his permission", () => {
  const g = bundledData().find((x) => /Grant Boxer/.test(x.name));
  assert.ok(g, "listed");
  assert.match(g.license, /permission/i);
  assert.match(g.text, /Sent2_Processing_Plugin v1\.23\.0/);
  assert.match(g.text, /2026-12-14/);
  assert.match(g.text, /\.SAFE/);
});
