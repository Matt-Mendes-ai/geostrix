// TASKS.csv #5111 — the diluted-intercepts table compared the unit strings, so ppm assays under a g/t cut-off (the same number) gave no table;
// plain units are converted and the grades read in the cut-off's unit
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { miningWidthRows, comparableUnits } from "../src/lib/miningWidthIntercepts.js";

const assays = [{ hole_id: "H1", from: 10, to: 12, values: { Au: 3 } }];
const run = (cutoff, cutoffUnit) => miningWidthRows(assays, new Map(), { element: "Au", unit: "ppm", cutoffUnit, units: { Au: "ppm" }, cutoff, minWidth: 4 });

test("ppm assays against a g/t cut-off", () => {
  const [r] = run(1, "g/t");
  assert.equal(r.grade, 3); assert.equal(r.dilutedGrade, 1.5);
  assert.equal(run(4, "g/t").length, 0);
});

test("another plain unit: the cut-off converted, the grades read back in it", () => {
  const [r] = run(1000, "ppb");
  assert.equal(r.grade, 3000); assert.equal(r.dilutedGrade, 1500); assert.equal(r.gramMetres, 6000);
  assert.equal(run(4000, "ppb").length, 0);
  assert.equal(run(1, undefined)[0].grade, 3);
});

test("which pairs are compared, and the table asks", () => {
  assert.ok(comparableUnits("ppm", "g/t") && comparableUnits("%", "ppm") && comparableUnits("% Li2O", "% Li2O"));
  assert.ok(!comparableUnits("% Li2O", "%") && !comparableUnits("ppm", "") && !comparableUnits("oz/t", "g/t"));
  const c = fs.readFileSync("src/components/MiningWidthIntercepts.jsx", "utf8");
  assert.match(c, /const sameUnit = !!el && comparableUnits\(el\.unit, unit\);/);
  assert.match(c, /unit: el\.unit, cutoffUnit: unit,/);
});
