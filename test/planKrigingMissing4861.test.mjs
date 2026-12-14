// TASKS.csv #4861 (Codex audit 23, GS-214) — the plan variogram read each value with Number(), so a missing grade-thickness (null or blank) was a
// measured 0: 12 holes with the first five missing counted 12 points and 66 pairs and fitted a 17.37 m range from 7 real values, under the fit's
// minimum of 10. The gridding already skipped them. Both now share one rule (planValue: a number, or a non-blank numeric string; never null or
// blank), a measured 0 stays an observation, and the fit reports how many holes had no value. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { planVariogram } from "../src/lib/planKriging.js";
import { planValue, planGrid } from "../src/lib/accumulation.js";

const holes = (first5) => Array.from({ length: 12 }, (_, i) => ({ x: i, y: 0, gt: i < 5 ? first5 : i, thicknessM: 1, hole_id: `DH-${i}` }));

test("missing values are not zeros: 7 real values are too few to fit", () => {
  for (const missing of [null, undefined, "", "  "]) {
    const r = planVariogram(holes(missing), "gt", 2);
    assert.equal(r.n, 7, String(missing));
    assert.equal(r.fit, null);
    assert.equal(r.why, "few");
    assert.equal(r.nMissing, 5);
  }
});

test("a measured 0 (a barren hole) is an observation", () => {
  const r = planVariogram(holes(0), "gt", 2);
  assert.equal(r.n, 12);
  assert.equal(r.nMissing, 0);
});

test("one rule for fitting and gridding", () => {
  assert.equal(planValue(0), 0);
  assert.equal(planValue("3.5"), 3.5);
  for (const v of [null, undefined, "", " ", "n/a", NaN, Infinity]) assert.equal(planValue(v), null, String(v));
  const g = planGrid(holes(null), { cell: 1, radius: 0.4 });
  let est = 0; for (const v of g.gt) if (Number.isFinite(v)) est++;
  assert.equal(est, 7); // a node on each hole with a value, none on the five without
});
