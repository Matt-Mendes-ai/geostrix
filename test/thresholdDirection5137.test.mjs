// TASKS.csv #5137 (Codex audit 40, GS-474) — a depletion rule (Mean − 2 SD, #3173) flags the low side: the map coloured the one low sample
// anomalous while both threshold CSVs marked it "no" and the nineteen higher ones "yes" (the exports always read >=). The table, the map and
// both CSVs now share the rule's direction: below, at and above the threshold, for a depletion and an enrichment. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { thresholdRows, drillThresholdRows } from "../src/lib/analysisExports.js";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { populations, candidateThresholds, intervalLength } from "../src/lib/thresholds.js";

const units = { Na2O: "%" };
const vals = [2, ...Array(19).fill(10)];
const samples = vals.map((v, i) => ({ sample_id: `S-${i + 1}`, x: i * 10, y: 0, medium: "soil", values: { Na2O: v } }));
const assays = vals.map((v, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, values: { Na2O: v } }));
const opts = (data, method, weightOf = null) => {
  const pops = populations(data, { valueOf: (s) => s.values.Na2O, keyOf: () => "All", ...(weightOf ? { weightOf } : {}) }).map((p) => ({ ...p, cand: candidateThresholds(p.summary) }));
  return { symbol: "Na2O", unit: "%", units, pops, keyOf: () => "All", method, methodLabel: method };
};

test("the audit's case: Mean − 2 SD (depletion) flags the 2, not the nineteen 10s, in both exports", () => {
  for (const [rowsOf, data, w] of [[thresholdRows, samples, null], [drillThresholdRows, assays, intervalLength]]) {
    const rows = rowsOf(data, opts(data, "amean2sdLow", w));
    assert.ok(Math.abs(rows[0].threshold - 6.0223) < 1e-3);
    assert.deepEqual(rows.map((r) => r.anomalous), ["yes", ...Array(19).fill("no")]);
  }
});

test("below, at and above the threshold: the same verdicts in the map and both CSVs, for a depletion and an enrichment", () => {
  const three = [2, 6, 10, ...Array(9).fill(10)]; // 12 samples: no small-population pooling on the map
  const s3 = three.map((v, i) => ({ sample_id: `S-${i + 1}`, x: i * 10, y: 0, medium: "soil", values: { Na2O: v } }));
  const a3 = three.map((v, i) => ({ hole_id: "DH-23-002", from: i, to: i + 1, values: { Na2O: v } }));
  for (const [method, direction, want] of [["amean2sdLow", "below", ["yes", "yes", "no"]], ["p90", undefined, ["no", "yes", "yes"]]]) {
    const fixed = (data) => { const o = opts(data, method); o.pops = o.pops.map((p) => ({ ...p, cand: { ...p.cand, values: { ...p.cand.values, [method]: 6 } } })); return o; };
    assert.deepEqual(thresholdRows(s3, fixed(s3)).slice(0, 3).map((r) => r.anomalous), want, method);
    assert.deepEqual(drillThresholdRows(a3, fixed(a3)).slice(0, 3).map((r) => r.anomalous), want, method);
    const saved = { symbol: "Na2O", unit: "%", groupBy: "none", method, methodLabel: method, values: { All: 6 }, decided: "2026-12-15", ...(direction ? { direction } : {}) };
    const map = anomalyClasses(s3, { mode: "element", symbol: "Na2O", scheme: "threshold" }, { units, thresholds: [saved] });
    assert.deepEqual([0, 1, 2].map((i) => (map.classOf[i] >= map.anomalousFrom ? "yes" : "no")), want, `map ${method}`);
  }
});
