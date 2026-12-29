// TASKS.csv #4852 — 'no radius' reaches every sample, along a squashed trend too (it was the grid's diagonal, measured in the trend's stretched frame). Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unlimitedReach, estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";

const bounds = { xmin: -5, xmax: 5, ymin: -5, ymax: 5, zmin: -5, zmax: 5 }, cellSize = { dx: 10, dy: 10, dz: 10 };
const flat = { basis: { major: { x: 1, y: 0, z: 0 }, semiMajor: { x: 0, y: 1, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1, minor: 5 } };
const rot = (() => { const c = Math.SQRT1_2; return { basis: { major: { x: c, y: 0, z: c }, semiMajor: { x: 0, y: 1, z: 0 }, minor: { x: -c, y: 0, z: c } }, scales: { major: 1, semiMajor: 2, minor: 20 } }; })();
const pt = (z, x = 0, value = 42) => ({ x, y: 0, z, value, hole_id: "H" + x + z, length: 1 });

test("#4852 one sample inside the grid fills the block, isotropic, flattened or rotated and flattened", () => {
  for (const trend of [null, flat, rot]) {
    const points = [pt(4)];
    const searchRadius = unlimitedReach([points], bounds, trend);
    const est = estimateBlockModel(points, { bounds, cellSize, method: "idw2", searchRadius, ...(trend ? { trend } : {}) });
    assert.deepEqual(est.cells.map((c) => c.value), [42], JSON.stringify(trend?.scales));
  }
});

test("#4852 the reach covers the farthest sample from every block, members' samples included, and a dense grid gets it too", () => {
  const points = [pt(0), pt(300, 700, 1)], searchRadius = unlimitedReach([[points[0]], [points[1]]], bounds, flat);
  assert.ok(searchRadius >= Math.hypot(705, 5, 305 * 5));
  const g = estimateDenseGrid([points[1]], { bounds, cellSize, method: "idw2", searchRadius, trend: flat });
  assert.ok(Array.from(g.values).every((v) => v === 1), "dense grid filled");
});

test("#4852 the dialog uses it for the estimate, the check and the record; the high-grade reach stays a share of the grid diagonal", () => {
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.ok(!/searchRadius > 0 \? searchRadius : gridDiagonal, minSamples/.test(m), "estimate");
  assert.match(m, /unlimitedReach\(\[estPts, \.\.\.prep\.map\(\(q\) => q\.mp\)\], bounds, trendOpts, alongRun\?\.surface\)/);
  assert.match(m, /highGrade: \{ \.\.\.highGrade, radiusM: highGradeRadiusM \}/);
});
