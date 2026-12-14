// TASKS.csv #4881 (Codex audit 25, GS-233) — nothing pays at factor 1 but a larger factor has a pit: the series threw a TypeError
import test from "node:test";
import assert from "node:assert/strict";
import { runPitSeries } from "../src/lib/pitShell.js";

// grade 2.5 g/t at 1 $/g against 2 $/t processing and 1 $/t mining: -1 $ on 2 t... half a dollar a tonne short at factor 1, +2 at factor 2
const inputs = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45, cells: [{ x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 2.5 }] };

test("the larger factor's shell is reported, with its margin at the entered price", () => {
  const { runs, bestMoney } = runPitSeries(inputs, [1, 2], { rate: 1, discountPct: 0 });
  assert.deepEqual(runs.map((r) => r.blocks), [0, 1]);
  assert.deepEqual([runs[1].moneyBase, runs[1].moneyScaled], [-1, 4]);
  assert.deepEqual([runs[0].oreT, runs[0].years, runs[0].npv, runs[0].positions], [0, 0, 0, null]);
  assert.equal(runs[1].years, 2);
  assert.ok(bestMoney >= 0);
});

test("nothing at any factor is still no pit", () => {
  assert.equal(runPitSeries(inputs, [0.5, 1]).empty, true);
});
