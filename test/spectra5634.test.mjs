// TASKS.csv #5634 — spectra by depth: the two plain tables, the 2 nm 16-bit storage, the match on continuum-removed absorption depths and the
// match log. All readings are made from the bundled library spectra or from made-up curves.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readTable, readReadings, readSampleList, wavelengthOf, scaleOf, depthInName, namesGiveDepths, gridFor, onGrid } from "../src/lib/spectra/table.js";
import { prepareLibrary, matchReading, continuumRemoved, absorptions, sampleAt, LEFT_OUT, LIMITS } from "../src/lib/spectra/match.js";
import { renameInSpectra, deleteInSpectra } from "../src/lib/holeEdit.js";
import { emptyFields, fieldsFromPayload, projectJson } from "../src/lib/projectFields.js";
import { rowsOf } from "../src/lib/rowTable.js";
import { packSet, valuesOf, holeReadings, nearestReading, logRow, countOf, NO_MATCH } from "../src/lib/spectra/sets.js";

const doc = JSON.parse(fs.readFileSync(new URL("../src/lib/usgsSpectraSubset.json", import.meta.url), "utf8"));
const lib = prepareLibrary(doc);
const libWl = Array.from({ length: doc.wavelengthNm.count }, (_, i) => doc.wavelengthNm.from + i * doc.wavelengthNm.step);
const values = (name) => doc.spectra.find((s) => s.name === name).values.map((x) => (x > 0 ? x : NaN));
const reading = (v) => ({ grid: { from: 350, step: 5 }, v: Float64Array.from(v) });
const match = (v) => matchReading(lib, reading(v).grid, reading(v).v);

test("a column header that is a wavelength", () => {
  assert.equal(wavelengthOf("350"), 350);
  assert.equal(wavelengthOf(" 2205.5 nm "), 2205.5);
  assert.equal(wavelengthOf("2.205"), 2205);
  assert.equal(wavelengthOf("0.45 µm"), 450);
  for (const h of ["Au_ppm", "hole_id", "12", "5000", "", "2200 m"]) assert.equal(wavelengthOf(h), null, h);
});

test("the scale of a file's reflectance, and a depth in a column name", () => {
  assert.equal(scaleOf([0.2, 0.6, 1.1]), 1);
  assert.equal(scaleOf([20, 60, 99]), 100);
  assert.equal(scaleOf([2000, 6000]), 10000);
  assert.equal(depthInName("SP_AB12_152.4m"), 152.4);
  assert.equal(depthInName("core 7"), 7);
  assert.equal(depthInName("white ref"), null);
});

const wl = Array.from({ length: 24 }, (_, i) => 2100 + 10 * i);
const row = (k) => wl.map((w) => (40 + k - 10 * Math.exp(-(((w - 2200) / 25) ** 2))).toFixed(3));

test("one reading per row: per cent, gaps, an unknown hole, from / to and depth only", () => {
  const text = [["Hole ID", "From", "To", "Depth", ...wl].join(","), ["a-1", "10", "11", "", ...row(0)].join(","), ["A-1", "", "", "25.5", ...row(1)].join(","),
    ["ZZ-9", "1", "2", "", ...row(2)].join(","), ["A-1", "", "", "", ...row(3)].join(","), ["A-1", "30", "31", "", ...wl.map(() => "-999")].join(",")].join("\n");
  const t = readTable(text);
  assert.equal(t.layout, "rows");
  assert.deepEqual(t.guess, { hole: 0, depth: 3, from: 1, to: 2 });
  const out = readReadings(t, t.guess, ["A-1"]);
  assert.equal(out.scale, 100);
  assert.deepEqual(out.grid, { from: 2100, step: 2, n: 116 });
  assert.deepEqual(out.readings.map((r) => [r.hole, r.at, r.to]), [["A-1", 10, 11], ["A-1", 25.5, null]]);
  assert.deepEqual(out.left, { noHole: 1, noDepth: 1, pastEnd: 0, empty: 1 });
  assert.deepEqual(out.unknown, ["ZZ-9"]);
  assert.ok(Math.abs(out.readings[0].v[50] - 0.3) < 1e-4, "2200 nm is the made absorption: 30 %");
});

test("semicolons with decimal commas", () => {
  const text = [["furo", "profundidade", ...wl].join(";"), ["A-1", "12,5", ...wl.map(() => "0,45")].join(";")].join("\n");
  const t = readTable(text), out = readReadings(t, t.guess, ["A-1"]);
  assert.equal(out.readings[0].at, 12.5);
  assert.ok(Math.abs(out.readings[0].v[0] - 0.45) < 1e-6);
});

test("one reading per column: a sample list, or the depth from the names", () => {
  const text = [["wavelength", "s_12.5", "s_14"].join("\t"), ...wl.map((w, i) => [(w / 1000).toFixed(3), row(0)[i], row(1)[i]].join("\t"))].join("\n");
  const t = readTable(text);
  assert.equal(t.layout, "columns");
  assert.deepEqual(t.names, ["s_12.5", "s_14"]);
  const list = readSampleList("sample,hole,from,to\ns_12.5,A-1,12,13\ns_14,A-1,14,15\n");
  assert.deepEqual(readReadings(t, { list }, ["A-1"]).readings.map((r) => [r.at, r.to]), [[12, 13], [14, 15]]);
  assert.deepEqual(readReadings(t, { fromNames: true, holeId: "A-1" }, ["A-1"]).readings.map((r) => [r.at, r.to]), [[12.5, null], [14, null]]);
  assert.equal(readReadings(t, {}, ["A-1"]).readings.length, 0, "no depth is read from a name unless asked");
});

test("bands left out of a file stay a gap on the grid", () => {
  const w = [1000, 1002, 1004, 1006, 1100, 1102], g = gridFor(w), v = onGrid(w, [1, 1, 1, 1, 1, 1], g);
  assert.ok(Number.isNaN(v[(1050 - g.from) / 2]));
  assert.equal(v[0], 1);
  assert.equal(v[g.n - 1], 1);
});

test("the continuum is the upper hull: a straight line has no absorption, a dip has its depth", () => {
  const x = [1, 2, 3, 4, 5];
  assert.deepEqual([...continuumRemoved(x, [1, 2, 3, 4, 5])], [1, 1, 1, 1, 1]);
  assert.ok(Math.abs(continuumRemoved(x, [1, 1, 0.8, 1, 1])[2] - 0.8) < 1e-9);
});

test("a library mineral matches itself as good, whatever its brightness; minerals with nothing to see are not offered", () => {
  for (const s of lib.refs) {
    const m = match(values(s.name).map((x) => 0.6 * x));
    if (s.name === "Siderite") { assert.equal(m.quality, "none", "its deepest short-wave absorption is under the limit"); continue; }
    assert.equal(m.name, s.name);
    assert.equal(m.quality, "good", s.name);
    assert.ok(m.angle < 1);
  }
  for (const name of LEFT_OUT) assert.ok(!lib.refs.some((r) => r.name === name), name);
  assert.equal(lib.refs.length, doc.spectra.length - LEFT_OUT.length);
});

test("a featureless reading, and one that barely measured the window, have no clear match", () => {
  const flat = match(libWl.map(() => 0.4));
  assert.deepEqual([flat.quality, flat.name, flat.also], ["none", null, []]);
  const visible = match(values("Muscovite").map((x, i) => (libWl[i] < 1500 ? x : NaN)));
  assert.deepEqual([visible.quality, visible.angle], ["none", null]);
});

test("the white mica wavelength follows the feature, and is only reported for muscovite or illite", () => {
  const m = match(values("Muscovite"));
  assert.ok(m.aloh > 2190 && m.aloh < 2215, String(m.aloh));
  const shifted = match(values("Muscovite").map((x, i, a) => (i >= 2 ? a[i - 2] : x))); // 10 nm longer
  if (shifted.name === "Muscovite" || shifted.name === "Illite") assert.ok(Math.abs(shifted.aloh - m.aloh - 10) < 3, `${shifted.aloh} against ${m.aloh}`);
  assert.equal(match(values("Calcite")).aloh, null);
  assert.equal(match(values("Kaolinite")).aloh, null);
});

test("limits, and the absorptions labelled", () => {
  assert.deepEqual(LIMITS, { good: 15, fair: 30, feature: 0.03, close: 8 });
  const x = lib.wl, r = continuumRemoved(x, sampleAt(350, 5, Float64Array.from(values("Calcite")), x));
  const top = absorptions(x, r)[0];
  assert.ok(Math.abs(top.nm - 2340) <= 15, `calcite's deepest at ${top.nm}`);
});

test("storage: 16-bit, gaps kept, rename and delete of a hole", () => {
  const grid = { from: 2100, step: 2, n: 3 };
  const set = packSet({ id: "s1", name: "f.csv", grid, readings: [{ hole: "B", at: 9, to: 10, v: Float32Array.of(0.1234, NaN, 1.2) }, { hole: "A", at: 4, to: null, v: Float32Array.of(0.5, 0.5, 0.5) }] });
  assert.ok(typeof set.data === "string" && set.data.length === 16);
  const back = valuesOf(JSON.parse(JSON.stringify(set)), 0);
  assert.ok(Math.abs(back[0] - 0.1234) < 5e-5 && Number.isNaN(back[1]) && Math.abs(back[2] - 1.2) < 5e-5);
  const spectra = { sets: [set] };
  assert.equal(countOf(spectra), 2);
  assert.deepEqual(holeReadings(spectra, "B").map((r) => r.i), [0]);
  assert.equal(renameInSpectra(spectra, "C", "D"), spectra);
  assert.deepEqual(renameInSpectra(spectra, "B", "B2").sets[0].hole, ["B2", "A"]);
  const gone = deleteInSpectra(spectra, "B");
  assert.deepEqual([gone.sets[0].hole, gone.sets[0].at, gone.sets[0].to], [["A"], [4], [null]]);
  assert.ok(Math.abs(valuesOf(gone.sets[0], 0)[0] - 0.5) < 5e-5);
  assert.deepEqual(deleteInSpectra(gone, "A").sets, []);
});

test("the nearest reading, inside a photo's interval", () => {
  const grid = { from: 2100, step: 2, n: 1 }, v = Float32Array.of(0.5);
  const spectra = { sets: [packSet({ id: "s", name: "f", grid, readings: [{ hole: "A", at: 5, v }, { hole: "A", at: 8, v }, { hole: "A", at: 20, to: 22, v }] })] };
  assert.equal(nearestReading(spectra, "A", 6).at, 5);
  assert.equal(nearestReading(spectra, "A", 6, 7, 12).at, 8);
  assert.equal(nearestReading(spectra, "A", 21).gap, 0);
  assert.equal(nearestReading(spectra, "A", 6, 30, 40), null);
});

test("a row of the match log: words and the angle, no per cent", () => {
  assert.deepEqual(logRow({ hole: "A", at: 5, to: null }, { name: null, quality: "none", angle: 44, also: [], deepest: 0.01234, aloh: null }), { hole_id: "A", depth: 5, value: NO_MATCH, match: "none", angle: 44, deepest: 0.012 });
  assert.deepEqual(logRow({ hole: "A", at: 5, to: 6 }, { name: "Muscovite", quality: "good", angle: 6.2, also: ["Illite"], deepest: 0.3, aloh: 2203.4 }),
    { hole_id: "A", from: 5, to: 6, value: "Muscovite", match: "good", angle: 6.2, also_close: "Illite", aloh_nm: 2203.4, deepest: 0.3 });
});

test("saved and opened again: the spectra stay with the project, and the match log's rows come back as they were", () => {
  const grid = { from: 2100, step: 2, n: 3 };
  const readings = Array.from({ length: 2500 }, (_, i) => ({ hole: i % 2 ? "B" : "A", at: i, to: i % 3 ? null : i + 0.5, v: Float32Array.of(0.1, 0.2, 0.3) }));
  const spectra = { sets: [packSet({ id: "s1", name: "f.csv", grid, readings })] };
  const rows = readings.map((r, i) => logRow(r, i % 4 ? { name: "Muscovite", quality: "good", angle: 6, also: [], deepest: 0.2, aloh: 2203 } : { name: null, quality: "none", angle: null, also: [], deepest: 0, aloh: null }));
  const live = { ...emptyFields(), project: { name: "p", epsg: 26910, crsSet: true, spectra }, customLayers: [{ id: "spectral_match", name: "Spectral match", rows }] };
  const back = fieldsFromPayload(JSON.parse(projectJson(live)), "p");
  assert.deepEqual(back.project.spectra, spectra);
  const got = back.customLayers[0].rows, list = Array.isArray(got) ? got : rowsOf(got);
  const bare = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  assert.equal(list.length, rows.length);
  for (const i of [0, 1, 2, 3, 2499]) assert.deepEqual(bare(list[i]), rows[i], `row ${i}`);
  // a file from before has no spectra and opens as it did
  const old = fieldsFromPayload(JSON.parse(projectJson(emptyFields())), "old");
  assert.equal(old.project.spectra, undefined);
});

test("Undo carries the spectra with the fields: in the snapshot, watched, and put back", () => {
  const s = fs.readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(s, /snap\.spectra = live\.project\.spectra;/);
  assert.match(s, /surfaceIds, live\.project\.spectra\]\);/);
  assert.match(s, /if \(snap\.spectra !== replay\.spectra\) setProjectSpectra\(\(replay\.spectra = snap\.spectra\)\);/);
});

// TASKS.csv #5634 — a table that is not spectra is refused in words, never added (made-up tables of the shape of the files people hold)
const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const jumpy = (i, k = 1) => ((i * 7919 * k) % 101) / 100; // made-up values with no shape down the column, 0 to 1
const why = (rows) => readTable(csv(rows)).refused;

test("mineral results are said to be mineral results", () => {
  const tsa = [["Depth (m)", "to depth", "Kaolinite WX (U_SWIR Mineral)", "Muscovite (U_SWIR Mineral)", "Dickite (U_SWIR Mineral)"], ...many(30, (i) => [(0.3 + i * 0.1).toFixed(4), (0.3 + i * 0.1).toFixed(4), i % 2, 0.5, 0])];
  assert.equal(why(tsa), "minerals");
  const picks = [["Sample", "Mask", "Min1 x", "Wt1 x", "Min2 x", "Wt2 x"], ...many(20, (i) => [`T_${i + 1}`, "Off", "NULL", "NULL", "NULL", "NULL"])];
  assert.equal(why(picks), "minerals");
});

test("an assay file, a lithology log, a survey and a susceptibility log are refused: no wavelength axis", () => {
  assert.equal(why([["hole_id", "from", "to", "Au_ppm", "Cu_pct"], ...many(30, (i) => ["A-1", i * 2, i * 2 + 2, jumpy(i), jumpy(i, 3)])]), "axis");
  assert.equal(why([["SampleID", "Au_ppm", "Cu_pct"], ...many(40, (i) => [1001 + i, jumpy(i), jumpy(i, 3)])]), "axis", "sample numbers rise inside the range");
  assert.equal(why([["Tag", "Au_ppm", "Cu_pct"], ...many(40, (i) => [1001 + i, jumpy(i), jumpy(i, 3)])]), "axis", "no name to go by: the values jump as no spectrum does");
  assert.equal(why([["from", "to", "litho"], ...many(20, (i) => [300 + i * 5, 305 + i * 5, "AND"])]), "axis");
  assert.equal(why([["Depth", "Azimuth", "Dip"], ...many(20, (i) => [300 + i * 30, 120 + i * 0.1, -60 + i * 0.2])]), "axis", "a smooth survey down a named depth");
  assert.equal(why([["Depth_m", "magsus"], ...many(50, (i) => [(0.5 + i * 0.1).toFixed(2), (1 + i * 0.01).toFixed(3)])]), "axis", "depths of a few metres are not µm");
  assert.equal(why([["MD (m)", "magsus"], ...many(50, (i) => [400 + i, (1 + i * 0.01).toFixed(3)])]), "axis");
});

test("the first column is an axis: one rising or falling value a row, in nm or µm", () => {
  const head = ["Wavelength (micrometers)", "a"], body = many(30, (i) => [(2.1 + i * 0.01).toFixed(2), (0.4 + i * 0.001).toFixed(3)]);
  assert.equal(readTable(csv([head, ...body])).wl[0], 2100);
  assert.deepEqual(readTable(csv([head, ...[...body].reverse()])).wl.slice(0, 2), [2390, 2380], "falling is an axis too");
  assert.equal(why([head, ...body, body[3]]), "axis", "not steadily rising");
  assert.equal(why([head, ...body, ["", "0.4"]]), "axis", "a row with no wavelength");
  assert.equal(why([head, ...body, ["9", "0.4"]]), "axis", "9000 nm: outside the range");
  assert.equal(why([["nm", "a"], ...many(30, (i) => [i * 100, 0.4])]), "axis", "starts at 0");
});

test("a depth past the end of the hole is left out and counted", () => {
  const text = csv([["hole", "depth", ...wl], ["A-1", "12", ...row(0)], ["A-1", "25.5", ...row(1)], ["B-2", "900", ...row(2)]]);
  const t = readTable(text), out = readReadings(t, t.guess, [{ hole_id: "A-1", length: 20 }, { hole_id: "B-2" }]);
  assert.deepEqual(out.readings.map((r) => [r.hole, r.at]), [["A-1", 12], ["B-2", 900]], "a hole with no length has no end to check");
  assert.equal(out.left.pastEnd, 1);
});

test("a number that is the same in every name is no depth", () => {
  assert.equal(namesGiveDepths(["TSA700 a", "TSA700 b"]), false);
  assert.equal(namesGiveDepths(["s_12.5"]), false);
  assert.equal(namesGiveDepths(["white ref", "black ref"]), false);
  assert.equal(namesGiveDepths(["s_12.5", "s_14", "white ref"]), true);
});

test("the box offers the depth from names only when they differ, and says one hole", () => {
  const src = fs.readFileSync(new URL("../src/components/SpectraDialog.jsx", import.meta.url), "utf8");
  assert.match(src, /\{!perRow && !list && namesGiveDepths\(table\.names\) && /);
  assert.match(src, /tr\("Holes"\)\} <b>\{holes\}<\/b>/); // #5779: the numbers are chips, so 1 hole reads "Holes 1"
});

// Main's probe of the other direction (2026-12-24): tables that must be read
const wlTable = (head, wls, k = 1, sep = ",", noise = 0, level = 0.4, depth = 0.1) => {
  const shake = (i, c) => noise * (((i * 37 + c * 17) % 11) / 5 - 1); // made-up noise, -1 to 1 times the level
  return [[head, ...Array.from({ length: k }, (_, c) => `s_${c + 1}`)].join(sep), ...wls.map((w, i) => [w, ...Array.from({ length: k }, (_, c) => (level * (1 + shake(i, c)) - depth * level * Math.exp(-(((Number(w) - (w < 10 ? 2.2 : 2200)) / (w < 10 ? 0.025 : 25)) ** 2))).toFixed(5))].join(sep))].join("\n");
};
const nmSteps = many(40, (i) => 2100 + i * 5);

test("a column headed as a wavelength is read, however flat and noisy the reading", () => {
  for (const head of ["Wavelength", "Wavelength (nm)", "nm", "µm"]) {
    const wls = head === "µm" ? nmSteps.map((w) => (w / 1000).toFixed(3)) : nmSteps;
    const t = readTable(wlTable(head, wls, 1, ",", 0.02, 0.04, 0));
    assert.equal(t.layout, "columns", head);
    assert.equal(t.wl[0], 2100, head);
  }
});

test("tables that must be read: noise, a detector step, per cent, falling, tabs, 10 nm steps, depths as names, no header name", () => {
  const ok = (text, why) => assert.equal(readTable(text).layout, "columns", why);
  ok(wlTable("", nmSteps, 6, ",", 0.02), "six readings, no header name");
  ok(wlTable("", nmSteps, 1, ",", 0, 40), "per cent");
  ok(wlTable("X", [...nmSteps].reverse(), 2, "\t"), "falling, tabs");
  ok(wlTable("Wavelength", many(30, (i) => 2000 + i * 10), 3, ",", 0.15), "15 % noise, 10 nm steps");
  ok([["nm", "12.5", "14"], ...many(60, (i) => [1800 + i, (i < 30 ? 0.41 : 0.47) + i * 0.0005, 0.5 - i * 0.0005])].map((r) => r.join(",")).join("\n"), "a step at 1830 nm");
});
