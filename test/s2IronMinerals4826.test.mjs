// TASKS.csv #4826 — Sentinel-2 iron-mineral products (Grant Boxer, Sent2_Processing_Plugin v1.23.0). Synthetic 3 x 3 scene; the expected
// values are worked by hand from the plugin's formulas.
import test from "node:test";
import assert from "node:assert/strict";
import { reflectanceBands, parabolaPeak, ironMinerals, classPicture, FE_CLASSES } from "../src/lib/s2Products.js";

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

// pixel:   goethite jarosite hematite none  vegetation water  no data goethite(NDWI 0) goethite
const B3 = [0.20, 0.10, 0.06, 0.10, 0.08, 0.08, 0, 0.20, 0.10];
const B4 = [0.15, 0.195, 0.204, 0.12, 0.03, 0.05, 0.1, 0.14, 0.085];
const B8 = [0.22, 0.25, 0.25, 0.15, 0.40, 0.02, 0.2, 0.20, 0.11];
const bands = { B3: Float32Array.from(B3, (v) => v || NaN), B4: Float32Array.from(B4), B8: Float32Array.from(B8) };

test("#4826 the band ratio B4 / B3 and its classes, with vegetation and water masked", () => {
  const r = ironMinerals(bands, { method: "ratio", mask: true });
  near(r.values[0], 0.75); near(r.values[1], 1.95); near(r.values[2], 3.4); near(r.values[3], 1.2); near(r.values[7], 0.7); near(r.values[8], 0.85);
  for (const i of [4, 5, 6]) assert.ok(Number.isNaN(r.values[i]), `pixel ${i} is masked`);
  assert.deepEqual([...r.classes], [1, 2, 3, 0, 255, 255, 255, 1, 1]);
  assert.equal(r.masked, 2);
  assert.equal(r.invalid, 1);
});

test("#4826 without the mask vegetation and water are classed too", () => {
  const r = ironMinerals(bands, { method: "ratio", mask: false });
  near(r.values[4], 0.375); near(r.values[5], 0.625);
  assert.deepEqual([...r.classes], [1, 2, 3, 0, 0, 1, 255, 1, 1]);
  assert.equal(r.masked, 0);
});

test("#4826 the parabola through B3, B6 and B8A gives the peak's wavelength", () => {
  const at = (v) => (x) => 0.3 - 1e-6 * (x - v) ** 2;
  for (const v of [780, 735, 850, 700]) near(parabolaPeak(at(v)(560), at(v)(740), at(v)(865)), v, 0.01);
  assert.ok(Number.isNaN(parabolaPeak(0.1, 0.1 + 180e-4, 0.1 + 305e-4)), "three points on a line have no vertex");
});

test("#4826 peak classes are the 5 nm windows round 780, 735 and 850 nm", () => {
  const peaks = [780, 735, 850, 700, 786];
  const col = (x) => Float32Array.from(peaks, (v) => 0.3 - 1e-6 * (x - v) ** 2);
  const n = peaks.length, soil = { B3: col(560), B6: col(740), B8A: col(865), B4: new Float32Array(n).fill(0.2), B8: new Float32Array(n).fill(0.3) };
  const r = ironMinerals(soil, { method: "peak", mask: false });
  peaks.forEach((v, i) => near(r.values[i], v, 0.1));
  assert.deepEqual([...r.classes], [1, 2, 3, 0, 0]);
});

test("#4826 the class map: the plugin's colours, masked pixels transparent", () => {
  const p = classPicture(Uint8Array.from([0, 1, 2, 3, 255]));
  const px = (i) => [p[0][i], p[1][i], p[2][i], p[3][i]];
  assert.deepEqual(px(0), [200, 200, 200, 255]);
  assert.deepEqual(px(1), [255, 215, 0, 255]);
  assert.deepEqual(px(2), [255, 140, 0, 255]);
  assert.deepEqual(px(3), [215, 25, 28, 255]);
  assert.equal(px(4)[3], 0);
  assert.deepEqual(FE_CLASSES.map((c) => c.name), ["Unclassified", "Goethite", "Jarosite", "Hematite"]);
});

test("#4826 a file's pixels become reflectance per band; no-data, zero and below-zero are blank", () => {
  const file = [Uint16Array.from([3000, 0, 900, 65535]), Uint16Array.from([2000, 2000, 2000, 2000])];
  const r = reflectanceBands(file, { B4: 1, B3: 2 }, ["B4", "B3"], { isNoData: (v) => v === 65535, conv: (v) => (v - 1000) / 10000 });
  near(r.B4[0], 0.2); near(r.B3[0], 0.1);
  for (const i of [1, 2, 3]) assert.ok(Number.isNaN(r.B4[i]), `value ${i}`);
  assert.throws(() => reflectanceBands(file, { B4: 3 }, ["B4"]), /B4/);
});

test("#4826 each product makes its values and a class map through the raster path, and every band it reads can be fetched", async () => {
  const { stubCanvas, multibandTiff } = await import("./helpers/multibandTiff.mjs");
  stubCanvas();
  const { parseGeoTIFF } = await import("../src/lib/raster.js");
  const { b64ToF32 } = await import("../src/lib/inversion.js");
  const { INDEX_PRESETS, SENSORS } = await import("../src/lib/spectralIndices.js");
  const { productOutputs, IRON_ROLES } = await import("../src/lib/s2Products.js");
  const fetch = (await import("node:fs")).readFileSync(new URL("../src/lib/imageryFetch.js", import.meta.url), "utf8");
  const assets = fetch.match(/const S2_ASSETS = \{[^}]*\}/)[0];
  const presets = INDEX_PRESETS.filter((p) => p.femin);
  assert.equal(presets.length, 2);
  for (const p of presets) {
    assert.deepEqual(p.uses, IRON_ROLES[p.femin]);
    assert.deepEqual(p.maskUses, IRON_ROLES.mask);
    for (const r of [...p.uses, ...IRON_ROLES.mask]) { assert.ok(SENSORS.sentinel2.roles.includes(r), r); assert.match(assets, new RegExp(`\\b${r}: "`), r); }
  }
  const map = { B3: 1, B4: 2, B8: 3 }, file = multibandTiff([Float32Array.from(B3.slice(0, 4)), Float32Array.from(B4.slice(0, 4)), Float32Array.from(B8.slice(0, 4))], 4, 1);
  const [ratio, classes] = productOutputs(presets.find((p) => p.femin === "ratio"), { mask: true });
  const read = (out) => parseGeoTIFF(file, { bandFn: (bands, isNoData) => out.make(reflectanceBands(bands, map, Object.keys(map), { isNoData })) });
  const v = await read(ratio);
  const got = typeof v.grid.values === "string" ? b64ToF32(v.grid.values) : v.grid.values;
  [0.75, 1.95, 3.4, 1.2].forEach((x, i) => near(got[i], x));
  const c = await read(classes);
  assert.deepEqual(Array.from(c.pixels.data.slice(0, 8)), [255, 215, 0, 255, 255, 140, 0, 255]);
  assert.deepEqual(classes.legend.units[1], { name: "Goethite", color: "#ffd700" });
});
