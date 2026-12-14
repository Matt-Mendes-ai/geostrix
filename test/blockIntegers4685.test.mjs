// TASKS.csv #4685 (audit GS-58) — a whole-number block attribute above 16,777,216 came back rounded from the
// Float32 columns (16777217 reopened as 16777216). Synthetic cells only.
import test from "node:test";
import assert from "node:assert/strict";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

const reopen = (cells) => {
  const [c] = compactVoxelModels([{ id: "v", source: "csv", cells }]);
  assert.ok(c.compactCells, "written as columns");
  const stored = JSON.parse(JSON.stringify(c));
  return { cols: stored.compactCells.cols, cells: expandVoxelModels([stored])[0].cells };
};
const block = (i, extra) => ({ x: 500000 + i * 10, y: 6200000, z: 900, dx: 10, dy: 10, dz: 10, value: 0.1 * i, ...extra });

test("#4685 large whole numbers in a block attribute come back exact", () => {
  const cells = Array.from({ length: 5 }, (_, i) => block(i, { blockId: 16777216 + i }));
  assert.deepEqual(reopen(cells).cells, cells);
});

test("#4685 also where some cells lack the number or hold null", () => {
  const cells = [block(0, { blockId: 16777217 }), block(1, {}), block(2, { blockId: null }), block(3, { blockId: 2026121300001 })];
  assert.deepEqual(reopen(cells).cells, cells);
});

test("#4685 ordinary numbers keep the small columns", () => {
  const cells = Array.from({ length: 50 }, (_, i) => block(i, { nSamples: i, share: i / 7 }));
  const { cols } = reopen(cells);
  for (const k of ["x", "y", "z", "nSamples", "share"]) assert.ok(!cols[k].f64, k);
});
