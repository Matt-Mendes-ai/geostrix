// TASKS.csv #4913 (Codex audit 27, GS-265) — the suggested program priced a DD hole at the untyped rate, the planned-hole summary asked for a DD rate
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { costByType } from "../src/lib/drillProgram.js";
import { holeCost } from "../src/lib/drillPlanner/program.js";

test("the untyped rate prices a named type in both, and is marked", () => {
  const rates = { "": 10 };
  assert.equal(holeCost({ length: 120 }, rates, { type: "DD" }).cost, 1200);
  const s = costByType([{ type: "DD", length: 120 }, { type: "", length: 10 }], rates);
  assert.equal(s.totalCost, 1300);
  assert.deepEqual(s.rows.map((r) => [r.type, r.cost, r.fallback]), [["DD", 1200, true], ["", 100, false]]);
  assert.equal(costByType([{ type: "DD", length: 120 }], { "": 10, DD: 20 }).rows[0].fallback, false);
  assert.match(fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8"), /r\.fallback \? tr\(" \(untyped rate\)"\)/);
});
