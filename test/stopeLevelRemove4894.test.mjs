// TASKS.csv #4894 (Codex audit 26, GS-246) — levels 0 and 0.4 m were one choice: removing it took both
import test from "node:test";
import assert from "node:assert/strict";
import { stopeRuns, stopeIdsOnLevel } from "../src/lib/stopeRuns.js";

const surfaces = [0, 0.4, 0.8, 1.2000000000000002].map((levelRL, i) => ({ id: `s${i}`, type: "stope", params: { runId: "r", levelRL, tonnes: 1 } }));

test("#4894 each level is its own choice and returns only its own stopes", () => {
  const [run] = stopeRuns(surfaces);
  assert.deepEqual(run.levels, [0, 0.4, 0.8, 1.2]);
  run.levels.forEach((rl, i) => assert.deepEqual(stopeIdsOnLevel(surfaces, "r", rl), [`s${i}`], String(rl)));
});
