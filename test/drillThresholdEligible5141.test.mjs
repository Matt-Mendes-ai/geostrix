// TASKS.csv #5141 (Codex audit 40, GS-478) — the drill source of Anomaly thresholds took every interval with depths: twenty lab metres graded
// 1-20 gave a P90 of 18.5, and twenty pXRF readings at 1,000 moved it to 1,000. It now reads the rows Grade statistics reads by default
// (excludeQAQC: no pXRF, no QA/QC insert, no row excluded in QAQC > Totals), in the pane and the AI app's suggest_thresholds alike. Each kind
// is tested on its own. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drillThresholdEligible } from "../src/lib/drillThresholdData.js";
import { suggestThresholds, setThreshold } from "../src/lib/mcpGeo.js";

const lab = Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, values: { Au: i + 1 } }));
const extra = {
  pXRF: Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-23-002", from: i, to: i + 1, source: "pXRF", values: { Au: 1000 } })),
  excludedTotal: Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-23-003", from: i, to: i + 1, excluded: "total", values: { Au: 1000 } })),
  standard: Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-23-004", from: i, to: i + 1, sample_type: "STD", values: { Au: 1000 } })),
};
const p90 = (assays) => suggestThresholds({ assays, assayElements: [{ symbol: "Au", unit: "ppm" }] }, { element: "Au", source: "drill" }).populations[0].rules.p90;

test("twenty lab metres 1-20: P90 18.5", () => assert.equal(p90(lab), 18.5));

for (const [kind, rows] of Object.entries(extra)) {
  test(`${kind} rows at 1,000 leave the drill P90 at 18.5`, () => {
    assert.equal(p90([...lab, ...rows]), 18.5);
    assert.equal(drillThresholdEligible([...lab, ...rows]).length, 20);
  });
}

test("rows without depths stay out; the pane reads the same helper", () => {
  assert.equal(drillThresholdEligible([...lab, { hole_id: "DH-23-005", values: { Au: 5 } }]).length, 20);
  assert.match(readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8"), /drillThresholdEligible\(assays\)/);
});

test("a saved drill threshold names its population, from the pane and the AI app", () => {
  let list = [];
  const st = { assays: lab, assayElements: [{ symbol: "Au", unit: "ppm" }], geochemThresholds: [], setGeochemThresholds: (f) => { list = f(list); } };
  setThreshold({ element: "Au", source: "drill", rule: "p90" }, st);
  assert.match(list[0]?.population || "", /^lab assays; pXRF, QA\/QC inserts and excluded rows left out$/);
  assert.match(readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8"), /population: DRILL_POPULATION/);
});
