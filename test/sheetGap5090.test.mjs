// TASKS.csv #5090 / #5091 / #5092 (audit GS-436..438) — the gap is the largest distance across one sheet; blank = the median run, 0 is 0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { correlateSheets, matchSheets } from "../src/lib/sheetCorrelation.js";

const up = { x: 0, y: 0, z: 1 };
const placed = (depths) => depths.map((d, i) => ({ run: { hole_id: `H${i}`, from: d - 0.5, to: d + 0.5 }, p: { x: i * 10, y: 0, z: -d } }));
const sizes = (r) => r.sheets.map((s) => s.runs.length);

test("#5090 a chain of neighbours does not exceed the gap", () => {
  const r = correlateSheets(placed([1.5, 2.3, 3.1, 3.9]), up, 1);
  assert.deepEqual(sizes(r), [2, 2]);
  assert.ok(r.spread <= 1);
});

test("#5090 the split is at the widest break, not wherever the gap first runs out", () => {
  assert.deepEqual(sizes(correlateSheets(placed([0, 0.9, 1.1, 1.2]), up, 1)), [1, 3]);
});

const match = (depths, lens, gap) => matchSheets({ runs: depths.map((d, i) => ({ hole_id: `H${i}`, code: "P", from: d - lens[i] / 2, to: d + lens[i] / 2, rows: [] })), bases: ["P"],
  positionAt: (h, md) => ({ x: Number(h.slice(1)) * 10, y: 0, z: -md }), sheetAtt: { mode: "typed", dip: "0", dipDir: "0", gap }, assign: {}, rowKey: () => "" });

test("#5091 0 is a gap of 0; blank is the median run length", () => {
  assert.equal(match([10, 10.5], [4, 4], "0").results[0].sheets, 2);
  const even = match([10, 15.5], [1, 9], "");
  assert.equal(even.results[0].gap, 5);
  assert.equal(even.results[0].sheets, 2);
  assert.equal(match([10, 14, 30], [1, 5, 9], "").results[0].gap, 5);
});

test("#5092 runs exactly one gap apart match, however the depths round", () => {
  assert.deepEqual(sizes(correlateSheets(placed([1.1, 2.1]), up, 1)), [2]);
  assert.deepEqual(sizes(correlateSheets(placed([2.2, 3.2000000000000006]), up, 1)), [2]);
  assert.deepEqual(sizes(correlateSheets(placed([1, 2.01]), up, 1)), [1, 1]);
});
