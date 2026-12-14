// TASKS.csv #4710 — the support class of a block follows the same sample rules as its estimate: the method's power in the material-hole rule, and
// a missing domain read the same way whether it is null or absent. Synthetic: a 1 m block at the origin.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, makeSupportClassifier } from "../src/lib/estimation.js";

const grid = { bounds: { xmin: -0.5, xmax: 0.5, ymin: -0.5, ymax: 0.5, zmin: -0.5, zmax: 0.5 }, cellSize: { dx: 1, dy: 1, dz: 1 }, searchRadius: 100 };
// [class of the estimated block, or "unsupported" without one; the standalone classifier's class]
const both = (pts, more) => {
  const opts = { ...grid, ...more };
  const cell = estimateBlockModel(pts, { ...opts, support: true }).cells[0];
  return [cell ? cell.support : "unsupported", makeSupportClassifier(pts, { ...opts, nearHoleM: 1, bracketTol: 0.5 })(0, 0, 0).cls];
};
const line = (near, far) => [{ x: near, y: 0, z: 0, value: 1, hole_id: "A" }, { x: far, y: 0, z: 0, value: 2, hole_id: "B" }];
const hole2 = { minHoles: 2, materialHoles: true };

test("the material-hole rule uses the method's power in both", () => {
  assert.deepEqual(both(line(10, -60), { ...hole2, method: "idw1" }), ["extrapolated", "extrapolated"]);
  assert.deepEqual(both(line(10, -30), { ...hole2, method: "idw3" }), ["unsupported", "unsupported"]);
});

const around = (domain) => [[10, 10, 10, "A"], [-10, -10, -10, "B"]].map(([x, y, z, hole_id]) => ({ x, y, z, value: 1, hole_id, ...(domain === undefined ? {} : { domain }) }));

test("no domain code, null or absent: the same class from both", () => {
  for (const domain of [null, undefined, "ore"]) {
    assert.deepEqual(both(around(domain), { method: "idw2", restrictToDomain: true, noCodeAsDomain: true }), ["interpolated", "interpolated"], String(domain));
  }
  assert.deepEqual(both(around(null), { method: "idw2", restrictToDomain: true }), ["unsupported", "unsupported"]);
});
