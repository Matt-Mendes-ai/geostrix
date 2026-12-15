// TASKS.csv #4919 — median Y / X of an even number of samples is the mean of the two middle ratios, not the upper one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { xyStats } from "../src/lib/geochemXY.js";

const axis = (k) => ({ label: k, element: true, unit: "ppm", value: (s) => s[k] });
const ratios = (ys) => xyStats(axis("x"), axis("y"), ys.map((y) => ({ x: 1, y })), {}).medianRatio;

test("even, odd and empty sets", () => {
  assert.equal(ratios([1, 9, 1, 9]), 5);
  assert.equal(ratios([9, 1, 2]), 2);
  assert.ok(Number.isNaN(ratios([])));
});
