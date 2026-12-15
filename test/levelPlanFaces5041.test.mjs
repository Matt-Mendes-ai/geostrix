// TASKS.csv #5041 (Codex audit 35, GS-387) — an RL on the face two levels share drew both blocks, their translucent fills mixed by their order
import test from "node:test";
import assert from "node:assert/strict";
import { voxelPlanRects } from "../src/lib/levelPlan.js";

const cell = (x, z, value, dx = 10, dz = 2) => ({ x, y: 5, z, dx, dy: dx, dz, value });
const at = (cells, rl) => voxelPlanRects(cells, rl).map((r) => r.value).sort();

test("on a shared face the upper block alone, in either order; just above and below as before", () => {
  const cells = [cell(5, 0, 3), cell(5, 2, 7)];
  for (const c of [cells, [...cells].reverse()]) {
    assert.deepEqual(at(c, 1), [7]);
    assert.deepEqual(at(c, 0.99), [3]);
    assert.deepEqual(at(c, 1.01), [7]);
  }
});

test("the model's top and bottom faces, and a step, keep their blocks", () => {
  const cells = [cell(5, 0, 3), cell(5, 2, 7), cell(15, 0, 4)];
  assert.deepEqual(at(cells, 3), [7]);
  assert.deepEqual(at(cells, -1), [3, 4]);
  assert.deepEqual(at(cells, 1), [4, 7], "the column with nothing above keeps its top block");
});

test("sub-blocks on either side of the face", () => {
  const quarters = (z, value) => [2.5, 7.5].flatMap((x) => [2.5, 7.5].map((y) => ({ x, y, z, dx: 5, dy: 5, dz: 2, value })));
  assert.deepEqual(at([cell(5, 2, 7), ...quarters(0, 3)], 1), [7]);
  assert.deepEqual(at([cell(5, 0, 3), ...quarters(2, 7)], 1), [7, 7, 7, 7]);
});

test("a block the cut-off hides does not take the face from the shown one under it", async () => {
  const fs = await import("node:fs");
  assert.match(fs.readFileSync("src/modules/viewer/levelPlanBuild.js", "utf8"), /voxelPlanRects\(model\.cells\.filter\(\(c\) => ctx\.voxelCellShown\(model, c\)\), rl\)/);
});
