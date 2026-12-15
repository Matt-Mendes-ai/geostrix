// TASKS.csv #4928 — the Grade statistics CSV keeps a trace grade: a mean of 0.00001 % is not written as 0.0000.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeStatsCsvRows, aboveCutoffRows, csvNumber } from "../src/lib/cutoffTable.js";
import { gradeStatsRows } from "../src/lib/analysisExports.js";

test("small values keep six figures, the rest read as before", () => {
  for (const [v, text] of [[0.00001, "0.00001"], [0.001234567, "0.00123457"], [1e-7, "1e-7"], [-0.00002, "-0.00002"], [0, "0.0000"], [0.5, "0.5000"], [54, "54.0000"], [12345.678901, "12345.6789"]])
    assert.equal(csvNumber(v), text, String(v));
});

test("cut-off rows: the mean and the second element's mean round-trip, percent and ppm", () => {
  const cut = aboveCutoffRows([0.00001, 0.000001], [1, 1], [0.000005], { weighted: true, also: { Ag: [0.00002, 3] } });
  const out = gradeStatsCsvRows([{ domain: "All" }], cut, { unit: "%", alsoUnits: { Ag: "ppm" }, lengths: true, weighted: true });
  const head = out.find((r) => Array.isArray(r) && String(r[0]).startsWith("cutoff_")), row = out[out.indexOf(head) + 1];
  assert.equal(Number(row[head.indexOf("mean__")]), 0.00001);
  assert.equal(Number(row[head.indexOf("mean_Ag_ppm")]), 0.00002);
});

test("per-domain rows the same way", () => {
  const stats = { n: 2, mean: 0.00001, median: 0.00001, stdev: 0, cv: 0, min: 0, max: 0.00002, q1: 0.000005, q3: 0.000015 };
  const [r] = gradeStatsRows([{ key: "All", plainMean: 0.00001, stats }], { unit: "%", weighted: true });
  const u = Object.keys(r).find((k) => k.startsWith("mean_")).slice(5);
  for (const [k, v] of [["mean", 0.00001], ["mean_unweighted", 0.00001], ["median", 0.00001], ["max", 0.00002], ["q1", 0.000005], ["q3", 0.000015], ["min", 0]])
    assert.equal(Number(r[`${k}_${u}`]), v, k);
});
