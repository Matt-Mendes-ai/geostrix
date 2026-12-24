// TASKS.csv #5634 — spectra by depth: the two plain tables, the 2 nm 16-bit storage, the match on continuum-removed absorption depths and the
// match log. All readings are made from the bundled library spectra or from made-up curves.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readTable, readReadings, readSampleList, wavelengthOf, scaleOf, depthInName, gridFor, onGrid } from "../src/lib/spectra/table.js";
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
  assert.deepEqual(out.left, { noHole: 1, noDepth: 1, empty: 1 });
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
