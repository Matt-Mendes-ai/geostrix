// TASKS.csv #5089 (audit GS-435) — a run past the end of the surveyed hole is not placed at the toe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchSheets, positionFromTraces } from "../src/lib/sheetCorrelation.js";

const traces = ["A", "B"].map((hole_id, i) => ({ hole_id, pts: [{ md: 0, x: i * 50, y: 0, z: 0 }, { md: 100, x: i * 50, y: -100, z: 0 }] }));
const positionAt = positionFromTraces(traces);

test("#5089 outside the trace is not a position; its ends are", () => {
  assert.equal(positionAt("A", 100.5), null);
  assert.equal(positionAt("A", -1), null);
  assert.ok(positionAt("A", 100) && positionAt("A", 0));
});

test("#5089 runs below the toe are left as they are; a run crossing it is counted", () => {
  const run = (hole_id, from, to) => ({ hole_id, code: "P", from, to, rows: [{ hole_id, from, to }] });
  const rowKey = (r) => `${r.hole_id}|${r.from}`, sheetAtt = { mode: "typed", dip: "0", dipDir: "0", gap: "1" };
  const past = matchSheets({ runs: [run("A", 101, 102), run("B", 200, 201)], bases: ["P"], positionAt, sheetAtt, assign: {}, rowKey });
  assert.equal(past.matched.size, 0);
  const cross = matchSheets({ runs: [run("A", 98, 101), run("B", 98, 99)], bases: ["P"], positionAt, sheetAtt, assign: {}, rowKey });
  assert.equal(cross.results[0].past, 1);
});
