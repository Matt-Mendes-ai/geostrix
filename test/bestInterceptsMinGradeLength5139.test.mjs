// TASKS.csv #5139 (audit 40, GS-476) — 'Min grade × length' was compared with the grade × length in the STORED unit while the table shows it in the unit chosen under
// 'Show in': a 2 m intercept at 5,000 ppm reads 1 % × m, a minimum of 2 was typed meaning 2 % × m, and it stayed because the filter compared 2 with 10,000 ppm × m. The box is
// typed in the unit shown (stored like the cut-off), its label says so, and it is cleared when the element's unit changes (a number never crosses into another unit, #4194 (1)).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromDisplay, toDisplay } from "../src/lib/displayUnits.js";
import { interceptGradeLength } from "../src/lib/geochem.js";

const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("2 % × m typed for a 1 % × m intercept hides it once converted to the stored unit", () => {
  const r = { length: 2, avgGrade: 5000, unsampledM: 0 };
  const glStored = interceptGradeLength(r);
  assert.equal(toDisplay(glStored, "ppm", "%"), 1, "the table reads 1 % × m");
  assert.ok(!(glStored >= fromDisplay(2, "ppm", "%") - 1e-9), "a minimum of 2 % × m hides it");
  assert.ok(glStored >= fromDisplay(1, "ppm", "%") - 1e-9, "a minimum of 1 % × m keeps it");
});

test("the box is typed in the unit shown and stored in the stored unit; its label names the unit", () => {
  const box = s.slice(s.indexOf('{tr("Min grade × length")}'), s.indexOf('{tr("Min grade × length")}') + 600);
  assert.match(box, /\{dispUnit\} × m/, "the label says the unit");
  assert.match(box, /value=\{shownBox\(minGradeLen\)\}/, "the box shows the stored minimum in the unit shown");
  assert.match(box, /setMinGradeLen\(Math\.max\(0, toStored\(v \?\? 0\)\)\)/, "typed in the unit shown, stored in the stored unit");
});

test("a change of the element's unit clears the minimum, as the Including cut-off and the top cut", () => {
  const ch = s.slice(s.indexOf("const changeSymbol"), s.indexOf("const [maxInternalDilution"));
  assert.match(ch, /setIncludeCutoff\(""\); setTopCut\(""\); setMinGradeLen\(0\)/);
});
