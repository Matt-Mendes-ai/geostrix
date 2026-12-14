// TASKS.csv #4854 — a block's share from a picked log is worked out from the weights that made its value. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel } from "../src/lib/estimation.js";

const bounds = { xmin: -0.5, xmax: 0.5, ymin: -0.5, ymax: 0.5, zmin: -0.5, zmax: 0.5 }, cellSize = { dx: 1, dy: 1, dz: 1 };
const pt = (x, value, logFrac, coverage) => ({ x, y: 0, z: 0, value, logFrac, hole_id: "H" + x, length: 1, ...(coverage ? { coverage } : {}) });
const share = (points, method) => estimateBlockModel(points, { bounds, cellSize, method, searchRadius: 10, logShare: true }).cells[0].fromLog || 0;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} vs ${b}`);

test("#4854 nearest neighbour credits only the sample it took", () => {
  near(share([pt(2, 10, 0), pt(-3, 100, 1)], "nn"), 0);
  near(share([pt(2, 10, 1), pt(-3, 100, 0)], "nn"), 1);
});
test("#4854 a part-assayed sample weighs its assayed length, as in the estimate", () => {
  const w2 = 1 / 4, w3 = 0.1 / 9;
  near(share([pt(2, 10, 0), pt(-3, 100, 1, 0.1)], "idw2"), (w3 * 100) / (w2 * 10 + w3 * 100));
});
test("#4854 a block on a measured sample owes the log nothing", () => {
  near(share([pt(0, 10, 0), pt(-3, 100, 1)], "idw2"), 0);
});
test("#4854 kriging credits by its own weights", () => {
  const vg = { model: "spherical", nugget: 0, sill: 1, range: 10 };
  const run = (points) => estimateBlockModel(points, { bounds, cellSize, method: "ok", searchRadius: 10, logShare: true, variogram: vg }).cells[0];
  const a = run([pt(2, 10, 0), pt(-3, 100, 1)]), w = (a.value - 10) / 90; // two samples: the second's weight, read off the value
  near(a.fromLog, (w * 100) / a.value);
});
