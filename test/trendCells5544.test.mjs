// TASKS.csv #5544 — thin-body cells under a chosen trend (one cube in the trend's volume-keeping frame, so sized by its short axis) and in a typed flat
// search. Made-up holes and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { thinTrendCell, thinBodyCells } from "../src/lib/viewer/thinBodyCells.js";
import { trendCellM } from "../src/lib/trendCell.js";
import { trendInUse } from "../src/lib/trend.js";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";

const rad = Math.PI / 180, trend = (o) => ({ id: "t1", name: "Lens", dip: 35, dipAzimuth: 90, pitch: 0, ratios: { max: 5, int: 5, min: 1 }, ...o });
function drill({ step = 50, depth, inside }) { // vertical holes on a grid, 2 m samples
  const collars = [], samples = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const hole_id = `DH-${i}-${j}`, x = i * step, y = j * step; collars.push({ hole_id, x, y, z: 0, length: depth });
    for (let d = 0; d < depth; d += 2) { const z = -(d + 1), g = inside(x, y, z); samples.push({ hole_id, x, y, z, from: d, to: d + 2, value: g ?? 0.02 * (1 + ((i * 7 + j * 3 + d) % 5) / 10) }); }
  }
  return { collars, samples, unit: "%" };
}
const dipping = (t) => (x, y, z) => (Math.abs((z + 130 + Math.tan(35 * rad) * (x - 125)) * Math.cos(35 * rad)) <= t / 2 ? 3 + ((x + y) % 7) / 10 : null);
const LENS = drill({ depth: 260, inside: dipping(8) }), THICK = drill({ depth: 400, inside: dipping(120) });

test("under a trend the cell's short side is about half the body's thickness, never a larger cell", () => {
  const r = thinTrendCell(LENS.samples, 1, trend(), { cellM: 25 });
  assert.ok(r && r.cell < 25, JSON.stringify(r));
  const short = trendCellM(trend(), r.cell)[2];
  assert.ok(short <= r.thickM / 2 + 1e-9 && short > r.thickM / 4, `${short} m across a body of ${r.thickM} m`);
  assert.equal(thinTrendCell(LENS.samples, 1, trend(), { cellM: r.cell }), null, "already as fine");
});

test("a thick body keeps its cells, and so does a cell the trend already makes thin enough", () => {
  assert.equal(thinTrendCell(THICK.samples, 1, trend(), { cellM: 25 }), null);
  assert.equal(thinTrendCell(LENS.samples, 1, trend({ ratios: { max: 20, int: 20, min: 1 } }), { cellM: 25 }), null); // 3.4 m across
});

test("the thickness is read across the trend, not across the plane the grades would give", () => {
  const along = thinTrendCell(LENS.samples, 1, trend(), { cellM: 25 }), across = thinTrendCell(LENS.samples, 1, trend({ dip: 55, dipAzimuth: 270 }), { cellM: 25 });
  assert.ok(across.thickM < along.thickM, `${across.thickM} and ${along.thickM}`);
});

test("over the block count the cell grows until it fits", () => {
  const blocksOf = (c) => 1e6 / c ** 3 * 100, r = thinTrendCell(LENS.samples, 1, trend(), { cellM: 25, blocksOf, maxBlocks: 50000 });
  assert.ok(r.fitted && blocksOf(r.cell) <= 50000 && r.cell < 25, JSON.stringify(r));
  assert.equal(thinTrendCell(LENS.samples, 1, trend(), { cellM: 25, blocksOf, maxBlocks: 10 }), null);
});

test("a flat search: the height follows the vertical thickness, whatever plane the grades lie in", () => {
  const r = thinBodyCells(LENS.samples, 1, { cellM: 25, spacingM: 50, searchM: 150, flat: true });
  assert.equal(r.cell, 25);
  assert.ok(r.cellHeight >= 3 && r.cellHeight <= 6, JSON.stringify(r)); // 8 m across a 35-degree dip is 9.8 m up
});

test("the guided Grade model sizes its cell under the project's trend; a trend that is gone counts as none", () => {
  const plain = autoGradeShell({ ...THICK, trend: trend() }).values, thin = autoGradeShell({ ...LENS, trend: trend() });
  assert.equal(plain.cellSize, 25);
  assert.ok(thin.values.cellSize < 25 && thin.values.cellHeight === undefined, JSON.stringify(thin.values));
  assert.match(thin.reasons.find((r) => r.field === "cellSize").text, /about [\d.]+ m thick/);
  const st = { trends: [trend()], use: { gradeShell: "t1", explicit: "t9" } };
  assert.equal(trendInUse(st, "gradeShell").name, "Lens");
  assert.equal(trendInUse(st, "explicit"), null);
  assert.equal(trendInUse(null, "gradeShell"), null);
});

test("the run, the pane's button and both guided doors use them", () => {
  const src = (f) => readFileSync(new URL(`../src/modules/viewer/${f}`, import.meta.url), "utf8");
  assert.match(src("../../lib/viewer/shellCell.js"), /thinTrendCell\(points, cutoff, anisotropy\.trend,/); // #5932
  assert.match(src("panes/GradeShellPane.jsx"), /res\.finer\.cellHeight \?\? ""/);
  for (const f of ["guided/GuidedTool.jsx", "guided/guidedRun.js"]) assert.match(src(f), /gradeTrend: trendInUse\(store\.structuralTrends, "gradeShell"\)/);
});
