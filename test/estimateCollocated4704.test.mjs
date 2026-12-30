// TASKS.csv #4704 — samples that disagree at a block centre give their length-weighted mean with a non-zero kriging variance, in any input order
// (the first one found was taken, with a variance of 0). Synthetic: a 1 m block at the origin.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";

const pt = (x, value, hole_id, more = {}) => ({ x, y: 0, z: 0, value, hole_id, length: 1, ...more });
const grid = {
  bounds: { xmin: -0.5, xmax: 0.5, ymin: -0.5, ymax: 0.5, zmin: -0.5, zmax: 0.5 }, cellSize: { dx: 1, dy: 1, dz: 1 },
  searchRadius: 100, variogram: { model: "spherical", nugget: 0, sill: 1, range: 50 },
};
const METHODS = ["nn", "idw1", "idw2", "idw3", "mls1", "ok"];
const run = (pts, method, more = {}) => estimateBlockModel(pts, { ...grid, method, ...more });

test("conflicting samples at the block centre: the mean, whatever the order, flagged", () => {
  const pts = [pt(0, 1, "A"), pt(0, 9, "B"), pt(10, 6, "C")];
  for (const method of METHODS) {
    for (const p of [pts, [...pts].reverse()]) {
      const r = run(p, method);
      assert.equal(r.cells[0].value, 5, method);
      assert.equal(r.conflictBlocks, 1, method);
      if (method === "ok") assert.equal(r.cells[0].kv, 16);
      assert.equal(estimateDenseGrid(p, { ...grid, method }).values[0], 5, `${method} (shell grid)`);
    }
  }
});

test("lengths weigh the mean, and Max samples 1 still sees both", () => {
  const pts = [pt(0, 9, "B", { length: 3 }), pt(0, 1, "A")];
  assert.equal(run(pts, "idw2").cells[0].value, 7);
  assert.equal(run(pts, "idw2", { maxSamples: 1 }).cells[0].value, 7);
});

test("identical duplicates and a single hit are unchanged and not flagged", () => {
  for (const pts of [[pt(0, 4, "A"), pt(0, 4, "B"), pt(10, 6, "C")], [pt(0, 4, "A"), pt(10, 6, "C")]]) {
    const r = run(pts, "ok");
    assert.equal(r.cells[0].value, 4);
    assert.equal(r.cells[0].kv, 0);
    assert.equal(r.conflictBlocks, undefined);
  }
});

test("another domain's sample at the same point is not a conflict under domain restriction", () => {
  const pts = [pt(0, 1, "A", { domain: "ore" }), pt(0, 9, "B", { domain: "waste" })];
  assert.equal(run(pts, "idw2", { restrictToDomain: true }).domainTieBlocks, 1); // nothing else says which: empty and counted (#6053)
  const r = run([...pts, pt(3, 2, "A", { domain: "ore" })], "idw2", { restrictToDomain: true });
  assert.equal(r.conflictBlocks, undefined);
  assert.deepEqual([r.cells[0].value, r.cells[0].domain], [1, "ore"]);
});

test("a set's member takes its own mean over the same samples", () => {
  const pts = [pt(0, 1, "A"), pt(0, 9, "B")];
  const r = estimateBlockModel(pts, { ...grid, method: "idw2", columns: true, members: { values: [[10, 30]] } });
  assert.equal(r.columns.mv[0][0], 20);
});
