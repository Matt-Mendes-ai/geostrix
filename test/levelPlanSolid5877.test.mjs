// TASKS.csv #5877 (option B, Matt 2026-12-31) — on a level plan a block model is drawn solid, as in the 3D View and a section (it was at 0.55, the stripes too). What a
// solid cell would hide or drown is drawn over it: the grid with its numbers, and a white edge under the thin line from a hole mark to its name.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/components/LevelPlanWindow.jsx", import.meta.url), "utf8"), fig = src.slice(src.indexOf("const figure = ("), src.indexOf("const screen = () =>"));
const at = (s) => { const i = fig.indexOf(s); assert.ok(i > 0, `not in the figure: ${s}`); return i; };

test("a model's cells and stripes are solid", () => {
  const cells = fig.slice(at("data.voxelSlices.map((v)"), at("data.surfaceCuts.map("));
  assert.match(cells, /fill=\{r\.color\}/); assert.match(cells, /fill=\{r\.band\}/); assert.match(cells, /data-stripes/);
  assert.doesNotMatch(cells, /opacity/i);
});

test("the grid and its numbers are drawn over the model and under the holes", () => {
  for (const g of ["gx.map(", "gy.map("]) assert.ok(at(g) > at("data-stripes") && at(g) < at("data.surfaceCuts.map(") && at(g) < at("dw.ctx &&"), g);
});

test("over a model the line from a hole mark to its name has a white edge, under the marks, the runs and the names", () => {
  const edge = at("data-leader-edges");
  assert.match(fig.slice(edge - 120, edge + 300), /data\.voxelSlices\.length > 0[\s\S]*stroke="#ffffff"/);
  assert.ok(edge > at("gy.map(") && edge < at("dw.ctx &&") && edge < at("dw.pcAll &&") && edge < at("idLabels.placed.map((l) => <g"));
});

test("every text and the scale bar on the plan read over a dark cell: a white edge, unseen on white paper", () => {
  const texts = fig.match(/<text [^]*?>/g);
  assert.ok(texts.length >= 7); for (const t of texts) assert.match(t, /\{\.\.\.HALO\}|paintOrder="stroke"/, t.slice(0, 90));
  assert.match(fig, /<path d="M0,-14[^>]*\{\.\.\.HALO\}/); assert.match(fig, /<rect width=\{barM \* s\}[^>]*\{\.\.\.HALO\}/);
});
