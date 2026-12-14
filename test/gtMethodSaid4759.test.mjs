// TASKS.csv #4759 — Grade x thickness chosen as kriging with no variogram for GT or thickness is inverse distance: the plan, the long
// section and their exports say so, and a plan with one of the two fitted names the other. Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planGridOK } from "../src/lib/planKriging.js";
import * as planKriging from "../src/lib/planKriging.js";
import { gridMethodText } from "../src/lib/planGridExport.js";
import { sectionGridsOK } from "../src/lib/longSection.js";

const holes = Array.from({ length: 9 }, (_, i) => ({ x: (i % 3) * 50, y: Math.floor(i / 3) * 50, gt: 6, thicknessM: 2 }));
const vg = { model: "spherical", nugget: 0.1, sill: 1, range: 100 };
const grid = (vgGT, vgTh) => planGridOK(holes, { cell: 10, radius: 100, pad: 50, vgGT, vgTh });

test("a grid with neither variogram is inverse distance, with one it is kriging", () => {
  assert.equal(grid(null, null).method, "idw");
  assert.equal(grid(vg, null).method, "ok");
  assert.equal(grid(null, vg).method, "ok");
  assert.equal(gridMethodText(grid(null, null)), "inverse distance squared");
  assert.equal(gridMethodText(grid(vg, vg)), "ordinary kriging");
  assert.equal(gridMethodText(grid(vg, null)), "ordinary kriging (thickness by inverse distance squared: no variogram)");
  assert.equal(gridMethodText(grid(null, vg)), "ordinary kriging (GT by inverse distance squared: no variogram)");
});

test("the long section says the same, and keeps the reason", () => {
  const pts = holes.map((h) => ({ along: h.x, elev: h.y, gt: h.gt, thicknessM: h.thicknessM, grade: 3 }));
  const g = sectionGridsOK(pts, { cell: 10, radius: 100 }, planKriging);
  assert.equal(g.method, "idw", "one value everywhere: no variogram");
  assert.equal(g.vgGT.fit, null);
});

test("the dialogs read the grid's method for the text and keep the per-variable lines", () => {
  const src = (p) => fs.readFileSync(new URL(`../src/components/${p}`, import.meta.url), "utf8");
  const plan = src("GradeThicknessModal.jsx");
  assert.match(plan, /\{runMethod === "ok" && ok\?\.grid && \[\[ok\.vgGT, tr\("GT"\)\]/, "why it fell back stays on screen");
  assert.match(plan, /intercepts at \$\{cut\} \$\{shownGrade\}, \$\{gridMethodText\(grid\)\},/, "the CSV header");
  const long = src("LongSectionGT.jsx");
  assert.match(long, /\$\{gridMethodText\(grid\)\} \(\$\{\+grid\.cell\.toFixed\(1\)\} m cells/, "the figure's footer");
  assert.match(long, /setMsg\(grid\.vgGT \?/);
});
