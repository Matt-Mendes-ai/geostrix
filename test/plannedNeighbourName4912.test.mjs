// TASKS.csv #4912 (Codex audit 27, GS-264) — renaming a hole left its old name in its neighbour's spacing line
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planChecks, withCurrentHoles } from "../src/lib/plannedHoleChecks.js";

test("the neighbour is named as it is called now, on either side", () => {
  const plan = [{ id: "a", name: "old", x: 0, y: 0, z: 0, azimuth: 0, dip: -90, length: 50 }, { id: "b", name: "B", x: 20, y: 0, z: 0, azimuth: 0, dip: -90, length: 50 }];
  const checked = planChecks(plan, null, []);
  const now = [{ ...plan[0], name: "new" }, { ...plan[1], name: "B2" }];
  const r = withCurrentHoles(checked, now);
  assert.deepEqual(r.map((x) => [x.hole.name, x.nearestPlanned.name, x.nearestPlanned.distance]), [["new", "B2", 20], ["B2", "new", 20]]);
  assert.match(fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8"), /const results = withCurrentHoles\(checked, plannedHoles\);/);
});
