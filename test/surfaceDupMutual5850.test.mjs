// TASKS.csv #5850 — duplicates that name each other (both halves of a pair labelled Duplicate) are paired once, and the ones with no pair are counted
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { duplicatePairsSurface, duplicateStats, firstOfDuplicatePairs, surfacePairRow, parentColumn, mergeQcRecords, qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";
import { waSurface } from "../src/lib/sampleWa.js";

const U = { Au: "ppm", Cu: "ppm" };
const dup = (sample_id, parent_id, Au, more = {}) => ({ kind: "duplicate", source: "inserted", dupType: "field", sample_id, parent_id, values: Au == null ? {} : { Au }, ...more });
const run = (records, samples = [], el = "Au", o = {}) => { const p = duplicatePairsSurface(records, samples, el, U, o); return { pairs: p.map((q) => [q.parent_id, q.v1, q.sample_id, q.v2]), noPair: p.noPair, ambiguous: p.ambiguous, all: p }; };

test("two duplicates that name each other are one pair, the first listed as the original", () => {
  const r = run([dup("A", "B", 1), dup("B", "A", 3)]);
  assert.deepEqual([r.pairs, r.noPair], [[["A", 1, "B", 3]], 0]);
  assert.equal(r.all[0].rpd, 100);
  assert.deepEqual(duplicateStats(r.all).byType.field, { n: 1, within: 0, limit: 30 });
});

test("a duplicate with its original among the samples pairs with it, and a second row of that original is not paired again", () => {
  const s = [{ sample_id: "A", values: { Au: 1 } }];
  const r = run([dup("A", "B", 9), dup("B", "A", 2)], s);
  assert.deepEqual([r.pairs, r.noPair], [[["A", 1, "B", 2]], 1]);
});

test("no pair: an original that is nowhere, one that names another sample, or another medium", () => {
  assert.deepEqual([run([dup("A", "Z", 1)]).pairs, run([dup("A", "Z", 1)]).noPair], [[], 1]);
  assert.equal(run([dup("A", null, 1)]).noPair, 1);
  assert.deepEqual([run([dup("A", "B", 1), dup("B", "C", 2)]).pairs.length, run([dup("A", "B", 1), dup("B", "C", 2)]).noPair], [0, 2]);
  assert.equal(run([dup("A", "B", 1, { medium: "soil" }), dup("B", "A", 2, { medium: "rock chip" })]).noPair, 2);
  assert.equal(run([dup("A", "A", 1)]).noPair, 1, "a duplicate that names itself is not a pair");
});

test("a half with no result for the element makes no pair; only the half with a result is counted", () => {
  const r = run([dup("A", "B", 1), dup("B", "A", null)]);
  assert.deepEqual([r.pairs, r.noPair], [[], 1]);
  assert.equal(run([dup("A", "B", null), dup("B", "A", null)]).noPair, 0);
});

test("a pair with an over-range half is judged by its range, and never counted as without one", () => { // #6020: it was left out without a word
  const r = run([dup("A", "B", 1), dup("B", "A", 10, { over: ["Au"] })]);
  assert.deepEqual([r.pairs.length, r.noPair, r.all[0].fails], [1, 0, true], "1 and more than 10 fail whatever it is");
  assert.equal(run([dup("A", "B", 12), dup("B", "A", 10, { over: ["Au"] })]).all[0].unresolved, true);
});

test("two records of one id to choose from are ambiguous, not paired by guess", () => {
  const r = run([dup("A", "B", 1), dup("B", "A", 2), dup("B", "A", 5)]);
  assert.deepEqual([r.pairs.length, r.ambiguous], [0, 1]);
  assert.equal(r.noPair + r.ambiguous, 3, "every duplicate with a result is paired or counted");
});

test("the Edinburgh Park soils: 44 pairs for gold and 1 duplicate without one, where 13 were found", () => {
  const { samples, qc, elements } = waSurface(fs.readFileSync(new URL("../sample_data/gsq_edinburgh_park/soils.csv", import.meta.url), "utf8"), "soil");
  const p = duplicatePairsSurface(qc, samples, "Au", Object.fromEntries(elements.map((e) => [e.symbol, e.unit])));
  assert.deepEqual([p.length, p.noPair, p.ambiguous], [44, 1, 0]);
  const used = p.flatMap((q) => [q.sample_id, q.parent_id]);
  assert.equal(new Set(p.map((q) => [q.sample_id, q.parent_id].sort().join())).size, 44, "no pair twice");
  assert.equal(new Set(used).size, 88);
});

// Matt's rule of 2026-12-26: the first listed of such a pair stays a sample
const FILE = ["ID", "E", "N", "Type", "Medium", "Duplicate of"].map((h) => h), row = (...v) => Object.fromEntries(FILE.map((h, i) => [h, v[i]]));
const MAP = { sample_id: "ID", x: "E", y: "N", qcType: "Type", medium: "Medium" };
const firsts = (rows, typeAs = null, map = MAP) => [...firstOfDuplicatePairs(rows, surfacePairRow(map, parentColumn(FILE), typeAs, (v) => (String(v ?? "") === "" ? NaN : Number(v)))).values()];

test("of two duplicates that name each other the first listed stays a sample", () => {
  assert.deepEqual(firsts([row("A", 1, 2, "Duplicate", "soil", "B"), row("S", 3, 4, "Sample", "soil", ""), row("B", 1, 2, "Duplicate", "Soil", "A")]), [["A", "B"]]);
  assert.deepEqual(firsts([row("B", 1, 2, "DUP", "soil", "A"), row("A", 1, 2, "DUP", "soil", "B")]), [["B", "A"]], "by the order in the file");
  assert.deepEqual(firsts([row("A", 1, 2, "Twin", "soil", "B"), row("B", 1, 2, "Twin", "soil", "A")], { Twin: "duplicate" }), [["A", "B"]], "a label the user answered");
});

test("every other duplicate stays one", () => {
  const D = "Duplicate", none = (why, ...rows) => assert.deepEqual(firsts(rows), [], why);
  none("its original is a sample", row("A", 1, 2, "Sample", "soil", ""), row("B", 1, 2, D, "soil", "A"));
  none("the original names it back but is no duplicate", row("A", 1, 2, "Sample", "soil", "B"), row("B", 1, 2, D, "soil", "A"));
  none("a chain", row("A", 1, 2, D, "soil", "B"), row("B", 1, 2, D, "soil", "C"), row("C", 1, 2, D, "soil", "A"));
  none("itself", row("A", 1, 2, D, "soil", "A"));
  none("another medium", row("A", 1, 2, D, "soil", "B"), row("B", 1, 2, D, "rock chip", "A"));
  none("an id marked twice", row("A", 1, 2, D, "soil", "B"), row("B", 1, 2, D, "soil", "A"), row("B", 1, 2, D, "soil", "A"));
  none("an id that is a sample too", row("A", 1, 2, "Sample", "soil", ""), row("A", 1, 2, D, "soil", "B"), row("B", 1, 2, D, "soil", "A"));
  none("no place for a sample", row("A", "", "", D, "soil", "B"), row("B", 1, 2, D, "soil", "A"));
  assert.deepEqual(firsts([row("A", 1, 2, D, "soil", "B"), row("B", 1, 2, D, "soil", "A")], null, { ...MAP, sample_id: null }), [], "no id column");
});

test("a file imported again: the first half's old record goes, the pair is counted once", () => {
  const rec = (id, parent) => ({ ...qcRecordFromFileRow({ sample_id: id, type: "Duplicate", values: { Au: 1 }, parent_id: parent }), file: "s.csv" });
  const old = [rec("A", "B"), rec("B", "A"), rec("A", "Z")], m = mergeQcRecords(old, [rec("B", "A")], new Map([["A", "B"]]));
  assert.deepEqual(m.records.map((r) => [r.sample_id, r.parent_id]), [["B", "A"], ["A", "Z"]], "a duplicate of another sample is not touched");
  assert.equal(m.replaced, 1);
  const p = run(m.records.slice(0, 1), [{ sample_id: "A", values: { Au: 1 } }]);
  assert.deepEqual([p.pairs.length, p.noPair], [1, 0]);
  assert.equal(mergeQcRecords(old, []).records.length, 3, "without pairs nothing is dropped");
});

test("the import, its window and the sample loader use the one rule", () => {
  const src = (f) => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
  for (const f of ["modules/GeochemModule.jsx", "lib/importRowsGeochem.js" /* the window counts by it: #6033 */, "lib/sampleWa.js"]) assert.match(src(f), /firstOfDuplicatePairs\(/, f);
  const { samples, qc } = waSurface(fs.readFileSync(new URL("../sample_data/gsq_edinburgh_park/soils.csv", import.meta.url), "utf8"), "soil");
  assert.deepEqual([samples.length, new Set(samples.map((s) => s.x + "|" + s.y)).size, qc.filter((r) => r.kind === "duplicate").length], [1102, 1065, 45]);
  assert.deepEqual([samples.filter((s) => s.values.Au != null).length, samples.filter((s) => s.bdl?.includes("Au")).length], [1101, 638]);
});

test("the window says how many have no pair", () => {
  assert.match(fs.readFileSync(new URL("../src/components/SurfaceQaqcPanel.jsx", import.meta.url), "utf8"), /pairs\.noPair > 0 && chip\(tr\("Without a pair"\), pairs\.noPair, AMBER\)/);
});
