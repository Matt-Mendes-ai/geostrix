// TASKS.csv #4906 (Codex audit 27, GS-258) — a money budget was not checked when a rate existed for another hole type only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fitGradeModel } from "../src/lib/drillPlanner/holePrediction.js";
import { candidateHoles, selectProgram } from "../src/lib/drillPlanner/program.js";
import { suggestProgram } from "../src/lib/drillPlanner/service.js";
import { rateFor } from "../src/lib/drillProgram.js";

test("the rate is the type's, else the untyped one, never another type's", () => {
  assert.deepEqual([rateFor({ RC: 100 }, "DD"), rateFor({ RC: 100 }, "RC"), rateFor({ "": 50 }, "DD"), rateFor({ RC: 100 }, ""), rateFor(null, "")], [null, 100, 50, null, null]);
});

test("no rate for the type: nothing is picked under a budget", () => {
  const points = [];
  for (let h = 0; h < 4; h++) for (let k = 0; k < 10; k++) points.push({ x: h * 30, y: (h % 2) * 30, z: -k * 2, value: 1 + ((h + k) % 5), hole_id: `D${h}` });
  const model = fitGradeModel(points);
  const { candidates } = candidateHoles([{ id: "a", x: 45, y: 15, z: 0 }], { azimuths: [0], dips: [-60], maxLength: 20 });
  const prescored = { [candidates[0].id]: { pred: { pHit: 1, gt: [1, 1, 1], gtMean: 1, varM: 1, length: [1, 1, 1], totalM: [1, 1, 1] } } };
  const run = (rates, type) => selectProgram(model, candidates, { cutoff: 1, maxInternalDilution: 0, minLength: 0 }, { rates, type, prescored, runs: 10, limits: { maxHoles: 1, budget: 10 } }).chosen.length;
  assert.equal(run({ RC: 100 }, "DD"), 0);
  assert.equal(run({ DD: 0.1 }, "DD"), 1);
});

test("the program says the rate is missing instead of running without the budget", async () => {
  const s = { collars: [{ hole_id: "D0", x: 0, y: 0, z: 0, length: 50 }], project: { drillRates: { RC: 100 } } };
  const r = await suggestProgram(s, {}, { budget: 10, hole_type: "DD" });
  assert.match(r.error || "", /No drilling rate for DD holes/);
  assert.match(fs.readFileSync("src/components/DrillProgramSection.jsx", "utf8"), /const hasRate = rateFor\(rates, type\) != null;/);
});
