// TASKS.csv #5026 (Codex audit 34, GS-372) — within a logged unit, rock of another unit is not dilution and counts toward no minimum length
import test from "node:test";
import assert from "node:assert/strict";
import { clipAssaysToUnit } from "../src/lib/accumulation.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { row, units } from "./helpers/interceptRef.mjs";

const litho = (...iv) => iv.map(([from, to, value]) => ({ hole_id: "H1", from, to, value }));
const run = (assays, unit, o = {}) => computeBestIntercepts(clipAssaysToUnit(assays, unit, "A"), "Au", "ppm", units, { cutoff: 1, maxInternalDilution: 2, ...o }).map((c) => [c.hole_id, c.from, c.to, c.intervals]);

test("#5026 unit A at 0-1 and 3-4 m of a 4 m sample is two 1 m intercepts, none of 3 m", () => {
  const unit = litho([0, 1, "A"], [1, 3, "B"], [3, 4, "A"]);
  assert.deepEqual(run([row("H1", 0, 4, 3)], unit, { minLength: 3 }), []);
  assert.deepEqual(run([row("H1", 0, 4, 3)], unit), [["H1", 0, 1, 1], ["H1", 3, 4, 1]]);
});

test("#5026 touching records of the unit are one stretch", () => {
  assert.deepEqual(run([row("H1", 0, 4, 3)], litho([0, 2, "A"], [2, 4, "A"]), { minLength: 3 }), [["H1", 0, 4, 1]]);
});

test("#5026 a gap in the assays inside one stretch of the unit is still bridged", () => {
  assert.deepEqual(run([row("H1", 0, 1, 3), row("H1", 2, 3, 3)], litho([0, 3, "A"]), { minLength: 3 }), [["H1", 0, 3, 2]]);
});
