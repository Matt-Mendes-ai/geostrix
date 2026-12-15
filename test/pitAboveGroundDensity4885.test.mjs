// TASKS.csv #4885 (Codex audit 25, GS-237) — the ore left out above the ground is weighed at the block's own density, as the pit weighs it
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell } from "../src/lib/pitShell.js";

const cell = (x, extra = {}) => ({ x, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 10, ...extra });
const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45 };
const run = (second) => runPitShell({ ...econ, cells: [cell(0.5), second] }, { groundAt: (x) => (x < 1 ? 1 : 0) });

test("a block with its own density, and one only partly filled", () => {
  const own = run(cell(1.5, { density: 4 }));
  assert.deepEqual([own.oreAboveGroundBlocks, own.oreAboveGroundT], [1, 4]);
  assert.equal(run(cell(1.5)).oreAboveGroundT, 2);
  assert.equal(run(cell(1.5, { density: 4, coverage: 0.5 })).oreAboveGroundT, 2);
});
