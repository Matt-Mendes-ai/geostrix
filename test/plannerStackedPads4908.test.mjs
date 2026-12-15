// TASKS.csv #4908 (Codex audit 27, GS-260) — collars stacked on two underground levels became one pad half way between them
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { padsFromCollars } from "../src/lib/drillPlanner/program.js";

test("a pad's collars are close in plan and in elevation", () => {
  const at = (hole_id, x, z) => ({ hole_id, x, y: 0, z });
  const stacked = padsFromCollars([at("A", 0, 100), at("B", 0, 300), at("C", 1, 100.5)]);
  assert.deepEqual(stacked.map((p) => [p.holes, Math.round(p.z)]), [[["A", "C"], 100], [["B"], 300]]);
  assert.equal(padsFromCollars([at("A", 0, 100), at("B", 6, 102), at("C", 3, 98)]).length, 1, "a fan on a slope is one pad");
});

test("a saved program's pads are found again by level", () => {
  const ui = fs.readFileSync("src/components/DrillProgramSection.jsx", "utf8"), service = fs.readFileSync("src/lib/drillPlanner/service.js", "utf8");
  // the pads ticked are saved by position, level and kind (#5120); read back by programInputs.js, by level (#4908)
  assert.match(ui, /pads\.filter\(\(p\) => !unticked\.has\(p\.id\)\)\.map\(\(p\) => \(\{ x: p\.x, y: p\.y, z: p\.z, isNew: !!p\.isNew \}\)\)/);
  assert.match(fs.readFileSync("src/lib/drillPlanner/programInputs.js", "utf8"), /const near = \(t, p, m\) => Math\.hypot\(t\.x - p\.x, t\.y - p\.y\) <= m && !\(Math\.abs\(t\.z - p\.z\) > m\);/);
  assert.match(service, /pads: pads\.map\(\(p\) => \(\{ x: p\.x, y: p\.y, z: p\.z \}\)\)/);
});
