// TASKS.csv #5150 (audit 40, GS-487) — two length-weighted P90s disagreed on identical input: Thresholds' (plotting positions, interpolated) gave 18.5 for twenty one-metre grades 1-20 where
// Best intercepts' and Grade statistics' default cut-off (a step rule) gave 18, so a value of 18 qualified under one tool and not the other. ONE definition now: lengthQuantile, the
// quantile of the length distribution Grade statistics' own median, Q1 and Q3 already use (#4917): the value the cumulative length reaches p of the total in, the midpoint of the two
// values where it lands on a boundary. Splitting an interval or changing the length unit does not move it, and equal lengths give the usual quantile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { populationSummary, candidateThresholds } from "../src/lib/thresholds.js";
import { gradeQuantile } from "../src/lib/interceptSuggest.js";
import { lengthQuantile } from "../src/lib/arrayStats.js";

const rowsOf = (vals, ws) => vals.map((v, i) => { const from = ws.slice(0, i).reduce((a, b) => a + b, 0); return { hole_id: "H1", from, to: from + ws[i], values: { Au: v } }; });
const thresholdP90 = (vals, ws) => candidateThresholds(populationSummary(vals, 0, ws)).values.p90;

test("twenty one-metre grades 1-20: Thresholds, Best intercepts and Grade statistics' cut-off give the same P90", () => {
  const vals = Array.from({ length: 20 }, (_, i) => i + 1), ws = vals.map(() => 1);
  const t = thresholdP90(vals, ws), b = gradeQuantile(rowsOf(vals, ws), "Au", 0.9), g = lengthQuantile(vals, ws, 0.9);
  assert.equal(t, b); assert.equal(b, g);
  assert.equal(g, 18.5, "the cumulative length reaches 18 of 20 m exactly at the boundary of 18 and 19");
});

test("unequal support: the same number from every tool, for 200 random populations and for P90, P95 and P98", () => {
  let seed = 42; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let k = 0; k < 200; k++) {
    const n = 12 + Math.floor(rnd() * 40);
    const vals = Array.from({ length: n }, () => +(rnd() * 20 + 0.01).toFixed(3)), ws = Array.from({ length: n }, () => +(0.25 + rnd() * 4).toFixed(2));
    const c = candidateThresholds(populationSummary(vals, 0, ws)).values;
    assert.equal(c.p90, lengthQuantile(vals, ws, 0.9), `p90 case ${k}`);
    assert.equal(c.p95, lengthQuantile(vals, ws, 0.95), `p95 case ${k}`);
    assert.equal(c.p98, lengthQuantile(vals, ws, 0.98), `p98 case ${k}`);
    assert.equal(gradeQuantile(rowsOf(vals, ws), "Au", 0.9), lengthQuantile(vals, ws, 0.9), `Best intercepts case ${k}`);
  }
});

test("splitting an interval or changing the length unit does not move the P90", () => {
  const vals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ws = [1, 2, 1, 1, 3, 1, 2, 1, 1, 3];
  const base = thresholdP90(vals, ws);
  assert.equal(thresholdP90(vals, ws.map((w) => w * 1000)), base, "metres or millimetres");
  const split = [...vals.slice(0, 4), 5, 5, ...vals.slice(5)], sw = [...ws.slice(0, 4), 1.5, 1.5, ...ws.slice(5)];
  assert.equal(thresholdP90(split, sw), base, "a 3 m sample logged as two 1.5 m ones");
});

test("Grade statistics' default P90 cut-off reads the same length quantile, not the step rule", () => {
  const g = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(g, /p90: lengthQuantile\(prob\.vs, prob\.ws, 0\.9\)/);
  assert.doesNotMatch(g, /weightedPercentile\(prob\.vs, prob\.ws, 90\)/);
});
