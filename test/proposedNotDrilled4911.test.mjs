// TASKS.csv #4911 (Codex audit 27, GS-263) — a collar marked planned counted as an existing pad and was offered as an as-drilled hole
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixedCosts } from "../src/lib/drillProgram.js";

test("a proposed collar is no pad until it is drilled", () => {
  const planned = [{ x: 0, y: 0 }], rates = { __perPad: 1000 };
  const collar = (status) => [{ hole_id: "P1", x: 2, y: 0, attrs: { status } }];
  assert.deepEqual([fixedCosts(planned, [], rates).fixed, fixedCosts(planned, collar("planned"), rates).fixed, fixedCosts(planned, collar("drilled"), rates).fixed], [1000, 1000, 0]);
});

test("the as-drilled list leaves proposed collars out", () => {
  const p = fs.readFileSync("src/components/PlannedHoleTargeting.jsx", "utf8");
  assert.match(p, /\(c\) => c\.hole_id === drilledId \|\| \(!isProposedCollar\(c\) && !holeAttitudeAssumed/);
});
