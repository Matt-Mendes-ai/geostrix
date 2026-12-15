// TASKS.csv #5085 (Codex audit 37, GS-431) — four holes with A at 0-1 m, B at 50-51 m and A at 100-101 m read as B inside A in four of four holes
// ('it cuts the other rocks'), though 49 m unlogged on each side say nothing of what touches B; and A rows at 0-1 and 99-100 m merged into one 0-100 m
// run. Runs now break at gaps (beyond 1 mm, as the runs read contacts: modellingCodes.js codedRuns), and a rock is inside another only where it
// touches that rock above and below. Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { runsByHole, stackOrder, suggestBody } from "../src/lib/auto/autoUnits.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const logs = (rows) => HOLES.flatMap((hole_id) => rows.map(([from, to, value]) => ({ hole_id, from, to, value })));

test("gaps are no contacts: B logged alone between A rows is not inside A; logged against A it is", () => {
  const gapped = stackOrder(logs([[0, 1, "A"], [50, 51, "B"], [100, 101, "A"]]));
  assert.equal(gapped.units.find((u) => u.unit === "B").inside, 0);
  assert.equal(suggestBody(logs([[0, 1, "A"], [50, 51, "B"], [100, 101, "A"]])), null);
  const full = stackOrder(logs([[0, 50, "A"], [50, 51, "B"], [51, 101, "A"]]));
  assert.equal(full.units.find((u) => u.unit === "B").inside, 4);
  assert.equal(suggestBody(logs([[0, 50, "A"], [50, 51, "B"], [51, 101, "A"]])).unit, "B");
});

test("rows of one unit apart are two runs; touching rows are one", () => {
  const runs = runsByHole(logs([[0, 1, "A"], [99, 100, "A"]])).get("DH-23-001");
  assert.deepEqual(runs.map((r) => [r.from, r.to]), [[0, 1], [99, 100]]);
  assert.deepEqual(runsByHole(logs([[0, 1, "A"], [1, 2, "A"]])).get("DH-23-001").map((r) => [r.from, r.to]), [[0, 2]]);
});
