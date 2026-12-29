// TASKS.csv #6032 — on a local mine grid Geological Mapping > File CRS said "else the project CRS (not chosen yet)": a map file with no CRS is read on the grid.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as grid from "../src/lib/mineGrid.js";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("the mine grid by its name, or without one", () => {
  assert.equal(grid.mineGridLabel({ name: " Mine 1 " }), "the mine grid \"Mine 1\"");
  assert.equal(grid.mineGridLabel({ name: "", tie: { epsg: 28351 } }), "the mine grid");
});
test("File CRS and the point survey's line say the file's own CRS, else that grid; a project with no CRS and no grid is still 'not chosen yet'", () => {
  const s = src("components/SurfaceMappingPanel.jsx");
  assert.ok(s.includes('defaultText={onLocalGrid(project) ? tr("from the file, else {crs}", { crs: mineGridLabel(project.localGrid) })'));
  assert.ok(s.includes('else the project CRS ({v})", { v: project?.crsSet === false ? tr("not chosen yet")'));
  assert.ok(src("modules/geophysics/SurveyPane.jsx").includes("projectCrs = onLocalGrid(project) ? mineGridLabel(project.localGrid)"));
});
