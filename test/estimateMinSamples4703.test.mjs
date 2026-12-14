// TASKS.csv #4703 — Min samples/block is checked on the samples actually used, after the per-hole limit (it was checked on the candidates, so a
// capped block was estimated from fewer). Synthetic: a 1 m block at the origin.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid, makeSupportClassifier } from "../src/lib/estimation.js";

const pt = (x, value, hole_id) => ({ x, y: 0, z: 0, value, hole_id, length: 1 });
const oneHole = [pt(2, 5, "A"), pt(3, 10, "A"), pt(4, 20, "A"), pt(5, 30, "A")];
const grid = {
  bounds: { xmin: -0.5, xmax: 0.5, ymin: -0.5, ymax: 0.5, zmin: -0.5, zmax: 0.5 }, cellSize: { dx: 1, dy: 1, dz: 1 },
  searchRadius: 100, minSamples: 4, maxSamples: 8, minHoles: 1, maxPerHole: 1, variogram: { model: "spherical", nugget: 0, sill: 1, range: 50 },
};

test("a per-hole cap that leaves fewer than Min samples estimates nothing, in every method", () => {
  for (const method of ["nn", "idw1", "idw2", "idw3", "mls1", "ok"]) {
    assert.deepEqual(estimateBlockModel(oneHole, { ...grid, method }).cells, [], method);
    assert.equal(estimateDenseGrid(oneHole, { ...grid, method }).estimated, 0, `${method} (shell grid)`);
  }
});

test("the same four samples without a cap are all used", () => {
  const r = estimateBlockModel(oneHole, { ...grid, method: "idw2", maxPerHole: 0 });
  assert.equal(r.cells.length, 1);
  assert.equal(r.cells[0].nSamples, 4);
});

test("Max samples below Min samples estimates nothing", () => {
  assert.deepEqual(estimateBlockModel(oneHole, { ...grid, method: "idw2", maxSamples: 2, maxPerHole: 0 }).cells, []);
});

test("enough holes under the cap still estimate, and the support classifier agrees either way", () => {
  const four = oneHole.map((p, i) => ({ ...p, hole_id: "H" + i }));
  assert.equal(estimateBlockModel(four, { ...grid, method: "idw2" }).cells[0].nSamples, 4);
  assert.notEqual(makeSupportClassifier(four, grid)(0, 0, 0).cls, "unsupported");
  assert.equal(makeSupportClassifier(oneHole, grid)(0, 0, 0).cls, "unsupported");
});
