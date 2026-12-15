// TASKS.csv #5065 (audit 36, GS-411) — a geoML grade model's saved parameters took the inducing points and iterations from the quality
// preset: on 60 composites at Fast the add-on uses 20 inducing points (a third of the composites, at least 20), yet 200 was saved, and a
// training that stopped early saved its cap as the iterations run. gradeRunCounts keeps what was asked and what the add-on reports apart.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gradeRunCounts } from "../src/lib/geomlPlan.js";

const fast = { inducing: 200, iterations: 150 };

test("a small, capped training set and a run that stopped before its limit", () => {
  assert.deepEqual(gradeRunCounts({ inducing_points: 20, iterations: { cap: 150, run: 87 } }, fast),
    { inducingPointsRequested: 200, inducingPoints: 20, iterationsCap: 150, iterationsRun: 87 });
});

test("an add-on that reports nothing: unknown, never the preset", () => {
  assert.deepEqual(gradeRunCounts({}, fast), { inducingPointsRequested: 200, inducingPoints: null, iterationsCap: 150, iterationsRun: null });
});

test("the panel saves them", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  const g = s.slice(s.indexOf("const gparams = {"), s.indexOf("\n", s.indexOf("const gparams = {")));
  assert.match(g, /\.\.\.gradeRunCounts\(res, QUALITY\[quality\]\.grade\)/);
  assert.doesNotMatch(g, /inducingPoints: QUALITY/);
  assert.doesNotMatch(g, /iterations: QUALITY/);
});
