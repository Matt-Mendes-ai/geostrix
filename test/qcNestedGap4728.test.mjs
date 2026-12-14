// TASKS.csv #4728 — Data QC measured a log gap from the previous row's end, while the overlap check used the furthest covered end: lithology
// 0-100, 10-20, 100-120 m gave the right overlap warning plus an 80 m "unlogged" gap that is not there. The gap is now measured from the
// furthest end covered so far, in the one-block and the sliced run. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { runDataQC, runDataQCSliced } from "../src/lib/dataQC.js";

const args = (litho) => ({ project: { name: "t" }, collars: [{ hole_id: "DH-23-001", x: 0, y: 0, z: 400, azimuth: 0, dip: 90, length: 120 }], survey: [], layers: { litho }, boundaries: [], assays: [] });
const rows = (third) => [{ hole_id: "DH-23-001", from: 0, to: 100, value: "AND" }, { hole_id: "DH-23-001", from: 10, to: 20, value: "QV" }, { hole_id: "DH-23-001", from: third, to: 120, value: "AND" }];
const lith = (r) => r.issues.filter((i) => i.category === "Lithology").map((i) => i.message);

test("a row nested in a longer one: the overlap is said, no gap behind it", async () => {
  for (const r of [runDataQC(args(rows(100))), await runDataQCSliced(args(rows(100)), { sliceMs: 1 })]) {
    const m = lith(r);
    assert.ok(m.some((s) => /Overlapping intervals: 0–100m \(AND\) and 10–20m \(QV\)/.test(s)), m.join(" | "));
    assert.ok(!m.some((s) => /^Gap of/.test(s)), m.join(" | "));
  }
});

test("a real gap after the nested row is measured from the furthest covered end: 100 to 105 m is 5 m", async () => {
  for (const r of [runDataQC(args(rows(105))), await runDataQCSliced(args(rows(105)), { sliceMs: 1 })]) {
    const gaps = lith(r).filter((s) => /^Gap of/.test(s));
    assert.deepEqual(gaps, ["Gap of 5.0m between 100m and 105m (unlogged interval)."]);
  }
});

test("plain consecutive rows: the gap as before", () => {
  const r = runDataQC(args([{ hole_id: "DH-23-001", from: 0, to: 30, value: "AND" }, { hole_id: "DH-23-001", from: 42, to: 120, value: "AND" }]));
  assert.deepEqual(lith(r).filter((s) => /^Gap of/.test(s)), ["Gap of 12.0m between 30m and 42m (unlogged interval)."]);
});
