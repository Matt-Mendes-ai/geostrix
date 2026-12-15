// TASKS.csv #4917 — the length-weighted median and quartiles are read off the cumulative length: splitting or merging intervals, or the length
// unit, cannot move them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lengthQuantile } from "../src/lib/probPlot.js";
import { median } from "../src/lib/arrayStats.js";

const q = (pairs, p) => lengthQuantile(pairs.map((x) => x[0]), pairs.map((x) => x[1]), p);
const PS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

test("splitting, merging and rescaling leave every quantile where it was", () => {
  const whole = [[1, 6], [9, 4]];
  const split = [...Array.from({ length: 6 }, () => [1, 1]), ...Array.from({ length: 4 }, () => [9, 1])];
  const cm = whole.map(([v, L]) => [v, L * 100]);
  for (const p of PS) {
    assert.equal(q(split, p), q(whole, p), `split, p ${p}`);
    assert.equal(q(cm, p), q(whole, p), `cm, p ${p}`);
  }
  assert.equal(q(whole, 0.5), 1, "6 of the 10 m are at 1");
});

test("equal lengths give the usual median, odd and even, and a boundary takes the midpoint", () => {
  for (const vals of [[1, 2, 3], [4, 1, 3, 2], [7], [5, 5, 9, 9]]) assert.equal(q(vals.map((v) => [v, 1.5]), 0.5), median(vals), String(vals));
  assert.equal(q([[1, 2], [9, 2]], 0.5), 5);
  assert.equal(q([[1, 0.1], [2, 0.2], [3, 0.3]], 0.5), 2.5, "0.1 + 0.2 is half of 0.6 despite rounding");
});

test("zero-length rows hold nothing, and no length is no answer", () => {
  assert.equal(q([[1, 1], [100, 0], [3, 1]], 0.5), 2);
  assert.equal(q([[1, 0]], 0.5), null);
});

test("Grade statistics reads its length-weighted quantiles from it", () => {
  const g = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(g, /const quantile = weights \? \(p\) => lengthQuantile\(values, w, p\) : \(p\) => quantileSorted\(sorted, p\);/);
});
