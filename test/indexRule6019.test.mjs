// TASKS.csv #6019 — the anomaly map and the Evidence overlay read one pathfinder recipe by two rules: with Ag, Pb, Mn and Sb at one number and Zn, Cd, As spread, the overlay
// scored every sample (three elements) and the map none (it asked for four of seven, flat ones included). One rule now. Made-up soils.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anomalyClasses, pathfinderIndex, PATHFINDER_PRESETS } from "../src/lib/anomalyMap.js";
import { sampleValues, indexReport } from "../src/lib/evidence.js";
import { anomalyClassRows } from "../src/lib/tableExports.js";

const units = Object.fromEntries(["Ag", "Pb", "Zn", "Mn", "Cd", "Sb", "As", "Cu", "Mo", "Au"].map((e) => [e, "ppm"]));
const n = 120, soils = Array.from({ length: n }, (_, i) => ({ sample_id: `S${i}`, x: i * 10, y: 0, medium: "soil", values: {
  Ag: 0.25, Pb: 1, Mn: 50, Sb: 0.5, Zn: 20 + ((i * 37) % 97), Cd: 0.1 + ((i * 11) % 23) / 10, As: 3 + ((i * 7) % 31), Cu: 10 + ((i * 13) % 41) } }));
const map = (samples, c) => anomalyClasses(samples, { mode: "index", ...c }, { units });
const card = (samples, preset) => sampleValues(samples, { kind: "index", preset }, units).map((q) => q.value);
const same = (samples, preset) => {
  const a = map(samples, { preset }).values, b = card(samples, preset);
  samples.forEach((_, i) => { const x = Number.isFinite(a?.[i]) ? a[i] : null, y = Number.isFinite(b[i]) ? Math.round(b[i] * 1000) / 1000 : null; assert.equal(x, y, `${preset}, sample ${i}`); });
  return b.filter(Number.isFinite).length;
};

test("three usable of seven: both score every sample, with one number", () => {
  assert.equal(same(soils, "crd"), n);
  const r = map(soils, { preset: "crd" });
  assert.match(r.label, /mean robust z of Zn, Cd, As \(3 of 7 elements\)/);
  assert.ok(r.notes.some((q) => q.params?.list === "Ag, Pb, Mn, Sb" && /No spread/.test(q.text)), "the flat ones are named");
  assert.ok(anomalyClassRows(soils, r, { crs: "local" }).some((row) => Object.values(row).some((v) => /3 of 7 elements/.test(String(v)))), "in the file");
});

test("a sample needs two of the usable ones and at least half", () => {
  const few = soils.map((s, i) => (i === 5 ? { ...s, values: { Zn: 60 } } : i === 6 ? { ...s, values: { Zn: 60, As: 9 } } : s));
  assert.equal(same(few, "crd"), n - 1);
  assert.ok(Number.isNaN(card(few, "crd")[5]), "one element is not an index"); assert.ok(Number.isFinite(card(few, "crd")[6]));
  const five = pathfinderIndex([{ values: {} }], ["a", "b", "c", "d", "e"], { a: 1, b: 1, c: 1, d: 1, e: 1 }, () => "", (sym) => new Map("ab".includes(sym) ? [[0, 1]] : [[1, 1]]));
  assert.deepEqual([five.need, five.used.length], [3, 5]); assert.ok(Number.isNaN(five.values[0]), "two of five");
});

test("one usable element is no index on the map either, and it says so", () => {
  const r = map(soils, { preset: "porphyry" }); // Cu spread; Ag flat; Mo, Au never reported
  assert.equal([...(r.values || [])].filter(Number.isFinite).length, 0); assert.equal([...r.classOf].filter((c) => c >= 0).length, 0);
  assert.ok(r.notes.some((q) => /Needs two or more elements with a spread/.test(q.text) && q.params.n === 4));
  assert.equal(same(soils, "porphyry"), 0);
});

test("every preset: the two agree", () => { for (const p of PATHFINDER_PRESETS) same(soils, p.id); });

test("the card's name counts the elements that count, not those assayed", () => {
  assert.deepEqual([indexReport(soils, "crd", units).used.length, indexReport(soils, "crd", units).all.length], [3, 7]);
  const e = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8");
  assert.match(e, /const nameOf = \(l\) =>/); assert.match(e, /label: nameOf\(l\), shape: l\.shape/, "in the saved overlay and its raster's record"); assert.match(e, /scoreBlockers\(layers\.map\(\(l\) => \(\{ \.\.\.l, label: nameOf\(l\) \}\)\)/, "in the warning about the cells left out");
});
