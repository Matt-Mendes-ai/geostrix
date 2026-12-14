// TASKS.csv #4853 — a high-grade limit is in the logged units: a log run compares the sample's own value with it, not its log10. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";
import { logPoints, unlogValue } from "../src/lib/numericSources.js";
import { packPoints, unpackPoints } from "../src/lib/pointColumns.js";

const bounds = { xmin: -0.5, xmax: 0.5, ymin: -0.5, ymax: 0.5, zmin: -0.5, zmax: 0.5 }, cellSize = { dx: 1, dy: 1, dz: 1 };
const pt = (x, value) => ({ x, y: 0, z: 0, value, hole_id: "H" + x, length: 1 });
const run = (values, min) => {
  const { points } = logPoints([pt(-2, values[0]), pt(8, values[1])]);
  const est = estimateBlockModel(unpackPoints(packPoints(points)), { bounds, cellSize, method: "idw2", searchRadius: 10, highGrade: { min, factor: 0.5 } });
  return unlogValue(est.cells[0].value);
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test("#4853 a logged run keeps a high sample to its reduced radius (8 m away, 5 m allowed)", () => {
  near(run([1, 100], 10), 1);
  near(run([1, 100], 100), 1); // at the cutoff counts as high
});
test("#4853 below the cutoff it informs the block as before, and a zero floored for the log is still a zero", () => {
  assert.ok(run([1, 100], 101) > 1.05);
  assert.ok(run([1, 0], 0.001) < 1); // the zero (floored to half the smallest positive) is below the cutoff
});
test("#4853 the dense grid applies it too", () => {
  const { points } = logPoints([pt(-2, 1), pt(8, 100)]);
  const g = estimateDenseGrid(points, { bounds, cellSize, method: "idw2", searchRadius: 10, highGrade: { min: 10, factor: 0.5 } });
  near(unlogValue(g.values[0]), 1);
});
