// TASKS.csv #4916 — Above cut-off: a second element assayed over only part of an interval weighs by the metres it covers, not the whole
// interval, so splitting an interval does not move its mean.
import { test } from "node:test";
import assert from "node:assert/strict";
import { overlapMeans, aboveCutoffRows, gradeStatsCsvRows } from "../src/lib/cutoffTable.js";

const seg = (from, to, value) => ({ hole_id: "A", from, to, value });
const ag = [seg(0, 1, 100), seg(10, 20, 10)];
const run = (main, other = ag, weighted = true) =>
  aboveCutoffRows(main.map((s) => s.value), main.map((s) => s.to - s.from), [1], { weighted, also: { Ag: overlapMeans(main, other) } })[0];

test("the covered metres weigh the mean, and splitting an interval does not move it", () => {
  const whole = run([seg(0, 10, 2), seg(10, 20, 2)]);
  const split = run([seg(0, 1, 2), seg(1, 10, 2), seg(10, 20, 2)]);
  assert.ok(Math.abs(whole.also.Ag - 200 / 11) < 1e-9, String(whole.also.Ag));
  assert.ok(Math.abs(split.also.Ag - whole.also.Ag) < 1e-9);
  assert.equal(whole.alsoLength.Ag, 11);
  assert.equal(whole.length, 20);
});

test("full and absent coverage", () => {
  const full = run([seg(10, 20, 2)]);
  assert.equal(full.also.Ag, 10);
  assert.equal(full.alsoLength.Ag, 10);
  const none = run([seg(30, 40, 2)]);
  assert.equal(none.also.Ag, null);
  assert.equal(none.alsoLength.Ag, 0);
});

test("unweighted stays one vote per sample that has a value", () => {
  assert.equal(run([seg(0, 10, 2), seg(10, 20, 2)], ag, false).also.Ag, 55);
});

test("plain arrays (surface samples) have no metres", () => {
  const r = aboveCutoffRows([2, 2], null, [1], { also: { Ag: [4, 6] } })[0];
  assert.equal(r.also.Ag, 5);
  assert.equal(r.alsoLength.Ag, null);
});

test("the CSV says over how many metres each second element was assayed", () => {
  const out = gradeStatsCsvRows([{ domain: "All" }], [run([seg(0, 10, 2), seg(10, 20, 2)])], { unit: "ppm", alsoUnits: { Ag: "ppm" }, lengths: true, weighted: true });
  const head = out.find((r) => Array.isArray(r) && String(r[0]).startsWith("cutoff_")), row = out[out.indexOf(head) + 1];
  assert.equal(row[head.indexOf("metres_Ag")], "11.00");
});
