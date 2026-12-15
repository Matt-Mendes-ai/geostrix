// TASKS.csv #4951 — a Workbench inversion whose layer depths differ by station keeps each station's own. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { fdemFromWorkbenchInv, modelPoints, layersOf } from "../src/lib/fdem.js";

const w = (bot1, bot2 = bot1.map((b) => b + 100)) => {
  const n = bot1.length, fill = (v) => Array(n).fill(v);
  return { n, header: { "NUMBER OF LAYERS": "3" }, cols: ["X", "Y", "ELEVATION", "RHO_1", "RHO_2", "RHO_3", "DEP_BOT_1", "DEP_BOT_2"], epsg: null,
    col: { X: bot1.map((_, k) => k * 10), Y: fill(0), LINE_NO: fill(1), ELEVATION: fill(500), RHO_1: fill(10), RHO_2: fill(20), RHO_3: fill(40), DEP_BOT_1: bot1, DEP_BOT_2: bot2 } };
};
const depths = (inv) => modelPoints({ x: [0, 10, 20], y: [0, 0, 0], z: [500, 500, 500] }, inv.result).rows.map((q) => q.depth);

test("#4951 each station's first layer sits at the middle of its own depth", () => {
  const inv = fdemFromWorkbenchInv(w([10, 40]));
  assert.deepEqual(depths(inv), [5, 60, 160, 20, 90, 190]);
  assert.deepEqual(layersOf(inv.result, 1), [40, 100]);
  assert.deepEqual(layersOf(inv.result, 0), [10, 100]);
});
test("#4951 one grid for all stays one grid", () => {
  const inv = fdemFromWorkbenchInv(w([10, 10]));
  assert.deepEqual(inv.result.thick, [10, 100]);
  assert.equal(inv.result.thickBy, undefined);
});
test("#4951 a station with a missing or upward boundary is left out and counted", () => {
  const inv = fdemFromWorkbenchInv(w([NaN, 40, 30], [110, 140, 20]));
  assert.equal(inv.result.condMs[0], null);
  assert.equal(inv.result.condMs[2], null);
  assert.equal(inv.badDepths, 2);
  assert.deepEqual(inv.result.thick, [40, 100]);
  assert.deepEqual(depths(inv), [20, 90, 190]);
});
