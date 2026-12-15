// TASKS.csv #4876 (Codex audit 25, GS-228) — a flatter upper slope gets its room on the grid: the walls were cut off and the margin inflated
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell, runPitSeries } from "../src/lib/pitShell.js";

const cell = (x, y, value) => ({ x, y, z: 0.5, dx: 1, dy: 1, dz: 1, value });
const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 70, upperSlope: { slopeDeg: 45, rl: 0 } };
const ground = { groundAt: () => 6 };
const ore = [cell(0.5, 0.5, 10000)];
// barren blocks six cells out: they widen the grid and change nothing else
const padded = [...ore, ...[[-5.5, -5.5], [6.5, -5.5], [-5.5, 6.5], [6.5, 6.5]].map(([x, y]) => cell(x, y, 0))];

test("the shell: the same pit with or without barren blocks round it", () => {
  for (const cells of [ore, padded]) {
    const r = runPitShell({ ...econ, cells }, ground);
    assert.equal(Math.round(r.rockT), 356);
    assert.equal(Math.round(r.money), 19640);
    assert.equal(r.touchesEdge, false);
  }
});

test("the series sizes its grid the same way", () => {
  const { runs } = runPitSeries({ ...econ, cells: ore }, [1], ground);
  assert.equal(Math.round(runs[0].rockT), 356);
  assert.equal(Math.round(runs[0].moneyBase), 19640);
});

test("a slope change part way up", () => {
  const inputs = { ...econ, upperSlope: { slopeDeg: 45, rl: 1 } };
  const a = runPitShell({ ...inputs, cells: ore }, ground), b = runPitShell({ ...inputs, cells: padded }, ground);
  assert.equal(a.rockT, b.rockT);
  assert.equal(a.money, b.money);
});
