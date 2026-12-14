// TASKS.csv #4872 (audit 24, GS-225) — the mean-grade curve dropped to 0 above the highest grade: two blocks at grade 1 with cut-offs 0, 1 and 2
// give means [1, 1, null], and the dialog drew [1, 1, 0] as one line (meanGrade || 0), as if grade fell with a rising cut-off. Since #4629 the
// curve is drawn in runs (curveRuns) from the means as they are: an unknown mean ends the line, a real 0 is a point. This pins both.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gradeTonnageTable, curveRuns } from "../src/lib/gradeTonnage.js";

const blk = (x, value) => ({ x, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value });

test("a cut-off above the highest grade ends the grade line; it does not fall to 0", () => {
  const rows = gradeTonnageTable([blk(0.5, 1), blk(1.5, 1)], { cutoffs: [0, 1, 2], density: 2 });
  const gr = rows.map((r) => r.meanGrade);
  assert.deepEqual(gr, [1, 1, null]);
  assert.deepEqual(curveRuns(rows.map((r) => r.cutoff), gr), [[[0, 1], [1, 1]]]);
});

test("a populated row at grade 0 keeps its 0 on the line", () => {
  const rows = gradeTonnageTable([blk(0.5, 0), blk(1.5, 0)], { cutoffs: [0, 1], density: 2 });
  assert.deepEqual(rows.map((r) => r.meanGrade), [0, null]);
  assert.deepEqual(curveRuns([0, 1], rows.map((r) => r.meanGrade)), [[[0, 0]]]);
});

test("the dialog draws the grade line from the means as they are, in runs", () => {
  const s = fs.readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");
  assert.match(s, /gr = rows\.map\(\(r\) => r\.meanGrade\);/);
  assert.match(s, /\{curve\(gr, sg, /);
  assert.doesNotMatch(s, /meanGrade \|\| 0/);
});
