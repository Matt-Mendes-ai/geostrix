// TASKS.csv #4716 — a duplicate's parent: the row its parent id names, told apart by hole, batch and interval, the same whatever the row order; a
// named parent that is not there is counted, not replaced by whatever shares the interval. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { duplicatePairs } from "../src/lib/qaqc.js";

const row = (hole_id, sample_id, au, more = {}) => ({ hole_id, from: 0, to: 1, sample_id, values: { Au: au }, ...more });
const dup = (hole_id, parent_id, au, more = {}) => row(hole_id, "D1", au, { sample_type: "Field dup", parent_id, ...more });
const pairs = (rows, opts) => duplicatePairs(rows, "Au", { Au: "ppm" }, undefined, opts);
const both = (rows) => [pairs(rows), pairs([...rows].reverse())];

test("two holes use one sample id: the duplicate's own hole, in either order", () => {
  for (const p of both([row("H", "P", 1), row("H2", "P", 9), dup("H", "P", 1)])) {
    assert.equal(p.length, 1);
    assert.deepEqual([p[0].original_hole, p[0].rpd, p[0].how], ["H", 0, "parent id"]);
    assert.equal(p.unmatched, 0);
  }
});

test("batch, then interval, decide between parents the hole cannot", () => {
  const rows = [row("H", "P", 1, { certificate: "C1" }), row("H2", "P", 9, { certificate: "C2" }), dup("QC", "P", 9, { certificate: "C2" })];
  for (const p of both(rows)) assert.equal(p[0].original_hole, "H2");
  const byDepth = [row("H", "P", 1), { ...row("H2", "P", 9), from: 5, to: 6 }, dup("QC", "P", 1)];
  for (const p of both(byDepth)) assert.equal(p[0].original_hole, "H");
});

test("nothing tells the parents apart: not paired, counted", () => {
  for (const p of both([row("H", "P", 1), row("H2", "P", 9), dup("QC", "P", 1)])) {
    assert.equal(p.length, 0);
    assert.equal(p.unmatched, 1);
  }
});

test("a named parent that is not there is not replaced by the interval's other sample", () => {
  const p = pairs([row("H", "P", 1), dup("H", "Z", 1)]);
  assert.equal(p.length, 0);
  assert.equal(p.unmatched, 1);
});

test("originals without sample ids still pair on the interval, and say the parent was not found", () => {
  const p = pairs([row("H", null, 1), dup("H", "Z", 1)]);
  assert.equal(p[0].how, "same interval, parent not found");
});

test("no parent id: the interval, then the name, as before; a duplicate with neither is counted", () => {
  const p = pairs([row("H", "P", 1), dup("H", null, 1), dup("H-DUP", null, 1), dup("NOWHERE", null, 1)]);
  assert.deepEqual(p.map((x) => x.how), ["same interval", "name"]);
  assert.equal(p.unmatched, 1);
});

test("the same original imported twice is one parent", () => {
  assert.equal(pairs([row("H", "P", 1), row("H", "P", 1), dup("QC", "P", 1)]).length, 1);
});
