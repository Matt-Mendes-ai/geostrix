// TASKS.csv #5097 (audit GS-443) — an even count's median ratio is the mean of the two middle ratios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { logVsAssay } from "../src/lib/downholeLogs.js";

const run = (vals) => logVsAssay(vals.map((v, i) => ({ hole_id: "A", from: i, to: i + 1, values: { eU: v } })), "eU", vals.map((_, i) => ({ hole_id: "A", from: i, to: i + 1, values: { U: 1 } })), "U", { U: "ppm" });

test("#5097 median ratio", () => {
  assert.equal(run([1, 2, 8, 9]).medianRatio, 5);
  assert.equal(run([9, 1, 2]).medianRatio, 2);
});
