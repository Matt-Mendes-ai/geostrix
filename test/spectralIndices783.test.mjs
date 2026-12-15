// TASKS.csv #783 — spectral indices: the expression language, the presets, per-pixel evaluation and blanks.
import test from "node:test";
import assert from "node:assert/strict";
import { compileExpression, evaluateIndex, darkFloor, INDEX_PRESETS, SENSORS } from "../src/lib/spectralIndices.js";

test("expressions: precedence, right-associative power, unary minus, brackets", () => {
  const f = (s, env = {}) => compileExpression(s).fn(env);
  assert.equal(f("1+2*3"), 7);
  assert.equal(f("(1+2)*3"), 9);
  assert.equal(f("2^3^2"), 512);
  assert.equal(f("-2^2"), -4);
  assert.equal(f("2**3"), 8);
  assert.equal(f("a/b", { a: 3, b: 4 }), 0.75);
  assert.equal(f("1e2 + .5"), 100.5);
});

test("bad expressions say what is wrong, and nothing outside the language runs", () => {
  assert.throws(() => compileExpression("B4/"), /ends too early/);
  assert.throws(() => compileExpression("(B4"), /not closed/);
  assert.throws(() => compileExpression("B4/B9", ["B2", "B4"]), /Unknown band "B9"/);
  assert.throws(() => compileExpression("alert(1)", ["B2"]), /Unknown band "alert"/);
  assert.throws(() => compileExpression("B2;B3", ["B2", "B3"]), /Unexpected ";"/);
  assert.throws(() => compileExpression(""), /empty/);
});

test("every preset compiles against its sensor's bands", () => {
  for (const p of INDEX_PRESETS.filter((p) => !p.uses) /* #4826: a product lists its bands and has no expression */) {
    const { uses } = compileExpression(p.expr, SENSORS[p.sensor].roles);
    assert.ok(uses.length >= 2, p.id);
  }
});

test("quartz index on emissivity: quartz-like pixel high, featureless pixel ~1, blanks counted", () => {
  // bands 10..14: quartz's reststrahlen doublet lowers bands 10 and 12 against band 11, so QI = B11^2 / (B10 B12) > 1
  const b10 = [0.85, 0.95, 0, 0.9], b11 = [0.93, 0.95, 0.9, 0.9], b12 = [0.86, 0.95, 0.9, NaN], b13 = [0.96, 0.95, 0.9, 0.9], b14 = [0.96, 0.95, 0.9, 0.9];
  const r = evaluateIndex([b10, b11, b12, b13, b14], SENSORS.aster_tir.defaultBands, "B11*B11/(B10*B12)");
  assert.ok(r.values[0] > 1.15, String(r.values[0]));
  assert.ok(Math.abs(r.values[1] - 1) < 1e-6);
  assert.ok(Number.isNaN(r.values[2]) && Number.isNaN(r.values[3])); // a 0 fill and a NaN
  assert.equal(r.blank, 2);
});

test("mapping errors and file nodata", () => {
  assert.throws(() => evaluateIndex([[1], [1]], { B4: 3, B2: 1 }, "B4/B2"), /mapped to band 3, but the file has 2/);
  const r = evaluateIndex([[0.2, -9999], [0.1, 0.1]], { B4: 1, B2: 2 }, "B4/B2", { isNoData: (v) => v === -9999 });
  assert.ok(Math.abs(r.values[0] - 2) < 1e-6); assert.ok(Number.isNaN(r.values[1]));
});

// TASKS.csv #789 — reflectances measured on Sentinel-2 (Mount Lyell, Tasmania, 2024-06-15): a red bare gossan pixel, a
// dark-forest pixel whose corrected blue is ~0.0001 (red/blue 50) and a sunlit canopy pixel.
test("#789 red/blue: dark pixels and vegetation no longer outrank a gossan", () => {
  const blue = [0.06, 0.0001, 0.025], red = [0.14, 0.005, 0.03], nir = [0.2, 0.15, 0.35];
  const bands = [blue, red, nir], map = { B2: 1, B4: 2, B8: 3 };
  const raw = evaluateIndex(bands, map, "B4/B2");
  assert.ok(raw.values[1] > raw.values[0], "without the floor the dark pixel outranks the gossan (the bug)");
  const r = evaluateIndex(bands, map, "B4/B2", { floor: "auto", veg: { nir: "B8", red: "B4" } });
  assert.ok(Math.abs(r.values[0] - 0.14 / 0.06) < 1e-5);
  assert.ok(Number.isNaN(r.values[1]) && Number.isNaN(r.values[2]));
  assert.deepEqual([r.blank, r.dark, r.vegetated], [2, 1, 1]);
});

test("#789 the dark floor follows the file's units (reflectance or DN x 10000)", () => {
  assert.equal(darkFloor([[0.05, 0.1, 0.2]]), 0.01);
  assert.equal(darkFloor([[500, 1000, 2000]]), 100);
  const r = evaluateIndex([[600, 1], [1400, 50]], { B2: 1, B4: 2 }, "B4/B2", { floor: "auto" });
  assert.ok(Math.abs(r.values[0] - 1400 / 600) < 1e-6); assert.ok(Number.isNaN(r.values[1])); assert.equal(r.dark, 1);
});

test("#789 Sentinel-2 and Landsat name their NIR and red bands; ASTER is not reflectance", () => {
  assert.deepEqual([SENSORS.sentinel2.nir, SENSORS.sentinel2.red, SENSORS.landsat.nir, SENSORS.landsat.red], ["B8", "B4", "B5", "B4"]);
  assert.ok(SENSORS.sentinel2.roles.includes("B8") && SENSORS.landsat.roles.includes("B5"));
  assert.ok(!SENSORS.aster_tir.reflectance);
});

// TASKS.csv #806 — ASTER VNIR-SWIR (AST_07XT, reflectance x 1000)
test("#806 ASTER VNIR-SWIR: 9 bands, reflectance x 1000, the alteration ratios pick the right pixel", () => {
  const S = SENSORS.aster_vnir_swir;
  assert.equal(S.roles.length, 9); assert.equal(S.dnScale, 1000); assert.deepEqual([S.nir, S.red], ["B3", "B2"]);
  assert.equal(darkFloor([[150, 250, 400]], 1000), 10, "1 % of x1000 reflectance is 10, not 100");
  const m = Object.fromEntries(S.roles.map((r, i) => [r, i + 1]));
  // three pixels (reflectance x 1000, bands 1-9): sericitic, advanced argillic (kaolinite / alunite), propylitic
  const px = [
    [150, 170, 200, 400, 380, 300, 370, 360, 350], // sericite: band 6 (2.20 um) low
    [150, 170, 200, 420, 300, 400, 410, 390, 380], // argillic: band 5 (2.16 um) low
    [150, 170, 200, 400, 390, 385, 360, 300, 350], // propylitic: band 8 (2.33 um) low
  ];
  const bands = S.roles.map((_, b) => px.map((p) => p[b]));
  const run = (id) => Array.from(evaluateIndex(bands, m, INDEX_PRESETS.find((p) => p.id === id).expr, { floor: "auto", dnScale: 1000 }).values);
  const best = (v) => v.indexOf(Math.max(...v));
  assert.equal(best(run("astv_sericite")), 0);
  assert.equal(best(run("astv_argillic")), 1);
  assert.equal(best(run("astv_propylitic")), 2);
  // a shadow pixel under 1 % reflectance is blanked, not ranked
  const dark = S.roles.map((_, b) => [px[0][b], 5]);
  const r = evaluateIndex(dark, m, "B4/B2", { floor: "auto", dnScale: 1000 });
  assert.ok(Number.isFinite(r.values[0]) && Number.isNaN(r.values[1]) && r.dark === 1);
});
