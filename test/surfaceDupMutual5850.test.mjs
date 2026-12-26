// TASKS.csv #5850 — duplicates that name each other (both halves of a pair labelled Duplicate) are paired once, and the ones with no pair are counted
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { duplicatePairsSurface, duplicateStats } from "../src/lib/surfaceQaqc.js";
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

test("a pair with an over-range half is neither a pair nor counted as without one", () => {
  const r = run([dup("A", "B", 1), dup("B", "A", 10, { over: ["Au"] })]);
  assert.deepEqual([r.pairs.length, r.noPair], [0, 0]);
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

test("the window says how many have no pair", () => {
  assert.match(fs.readFileSync(new URL("../src/components/SurfaceQaqcPanel.jsx", import.meta.url), "utf8"), /pairs\.noPair > 0 && chip\(tr\("Without a pair"\), pairs\.noPair, AMBER\)/);
});
