// TASKS.csv #5048 (Codex audit 35, GS-394) — the figure's footer says what estimated its values: no fit, one fit, two fits (#4759), and the
// nodes where kriging could not be solved and inverse distance stayed
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gridMethodText } from "../src/lib/planGridExport.js";

const ok = (gt, thickness, fallback = 0) => ({ method: gt || thickness ? "ok" : "idw", kriged: { gt, thickness }, fallback });

test("no fit, one, two; and the unsolved node values counted", () => {
  assert.equal(gridMethodText(ok(false, false)), "inverse distance squared");
  assert.equal(gridMethodText(ok(true, true)), "ordinary kriging");
  assert.match(gridMethodText(ok(true, false)), /thickness by inverse distance/);
  assert.equal(gridMethodText(ok(true, true, 3)), "ordinary kriging (3 node value(s) by inverse distance squared: no solution)");
  assert.match(gridMethodText(ok(true, false, 2)), /thickness by inverse distance.*2 node value\(s\)/);
});

test("the note behind More does not claim a variogram for each, nor the dashed outline whatever the mask", () => {
  const c = fs.readFileSync("src/components/LongSectionGT.jsx", "utf8");
  assert.doesNotMatch(c, /a variogram fitted to each/);
  assert.doesNotMatch(c, /the panels stop at the outline of the pierce points/);
});
