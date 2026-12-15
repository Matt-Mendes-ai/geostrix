// TASKS.csv #4878 (Codex audit 25, GS-230) — a block at or above the cut-off that loses money is still ore: it was charged processing and reported as waste
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell } from "../src/lib/pitShell.js";

const cell = (x, value, z = 0.5) => ({ x, y: 0.5, z, dx: 1, dy: 1, dz: 1, value });
const costs = { miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45, size: 2 };

test("a product specification: both blocks that meet it are ore", () => {
  // 51 % Fe earns 1 $/t against 2 $/t of processing: it meets the 50 % specification all the same
  const r = runPitShell({ ...costs, unit: "%", element: "Fe", priceBasis: "product", price: 10, refGrade: 60, adjPerUnit: 1, recovery: 100, typedCutoff: 50, cells: [cell(0.5, 60), cell(1.5, 51)] });
  assert.equal(r.oreT, 4);
  assert.equal(r.wasteT, 4);
  assert.ok(Math.abs(r.meanGrade - 55.5) < 1e-6, String(r.meanGrade));
  assert.equal(r.money, 2 * (10 - 2) + 2 * (1 - 2) - 8 * 1); // the loss stays in the money
});

test("a typed cut-off on a metal: the same", () => {
  const r = runPitShell({ ...costs, unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, typedCutoff: 1, cells: [cell(0.5, 10), cell(1.5, 1.5)] });
  assert.equal(r.oreT, 4);
  assert.equal(r.money, 2 * (10 - 2) + 2 * (1.5 - 2) - 8 * 1);
});
