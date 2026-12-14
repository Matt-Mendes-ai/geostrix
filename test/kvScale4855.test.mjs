// TASKS.csv #4855 — a kriging variance from a log10 run says it is in log10 squared, not the grade's unit squared. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { krigingVarianceLabel } from "../src/lib/estimationMeta.js";

test("#4855 the label carries the scale the variance was computed on", () => {
  assert.match(krigingVarianceLabel("ppm", "data units").value, /^kriging variance \(ppm squared\)/);
  assert.equal(krigingVarianceLabel("ppm", "data units").name, "kriging variance (data layout, not a grade error)");
  const log = krigingVarianceLabel("ppm", "log10");
  assert.match(log.value, /^kriging variance \(log10 of ppm, squared; not on the ppm scale\)/);
  assert.match(log.name, /log10 scale/);
});
test("#4855 the run records the scale and the variance model uses it", () => {
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.match(m, /method === "ok" \? \{ varianceScale: logInfo \? "log10" : "data units" \}/);
  assert.match(m, /krigingVarianceLabel\(unit, result\.params\.varianceScale\)/);
});
test("#4855 exports and Identify label a log10 variance as log10, not the unit squared", async () => {
  const { derivedValue } = await import("../src/lib/blockModelExport.js");
  const m = (varianceScale) => ({ source: "kriging-variance", params: { element: "Au", unit: "ppm", varianceScale } });
  assert.deepEqual(derivedValue(m("data units")), { property: "KV_Au_ppm2", unit: "ppm squared" });
  assert.deepEqual(derivedValue(m("log10")), { property: "KV_Au_log10", unit: "log10 ppm, squared" });
});
