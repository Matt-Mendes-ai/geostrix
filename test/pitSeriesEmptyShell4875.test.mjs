// TASKS.csv #4875 (Codex audit 25, GS-227) — a shell that does not hold the smaller shells' blocks is scheduled from its own: no borrowed cash or years
import test from "node:test";
import assert from "node:assert/strict";
import { runPitSeries } from "../src/lib/pitShell.js";

// the audit's stack: ore is dense (4 t), waste light (1 t). Above factor 1 the upper block turns into 4 t of marginal ore and nothing pays
const cell = (x, z, value) => ({ x, y: 0.5, z, dx: 1, dy: 1, dz: 1, value });
const stack = [cell(0.5, 0.5, 3.5), cell(0.5, 1.5, 1.9)];
const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 4, wasteDensity: 1, slopeDeg: 70 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`);

test("an empty shell has no cash and no years", () => {
  const { runs, yearly, bestNpv } = runPitSeries({ ...econ, cells: stack }, [1, 1.06, 1.1], { rate: 5, discountPct: 0 });
  assert.deepEqual(runs.map((r) => r.blocks), [2, 0, 0]);
  near(runs[0].years, 1);
  near(runs[0].npv, 1);
  for (const r of runs.slice(1)) assert.deepEqual([r.years, r.npv, r.undiscounted, r.moneyBase], [0, 0, 0, 0]);
  assert.equal(bestNpv, 0);
  assert.equal(yearly.length, 1);
  near(yearly[0].cash, 1);
});

test("a shell that loses some blocks and keeps others: its cash is its own margin", () => {
  const cells = [...stack, cell(10.5, 1.5, 10)]; // a second pit that pays at every factor
  const { runs, yearly } = runPitSeries({ ...econ, cells }, [1, 1.06], { rate: 5, discountPct: 0 });
  assert.ok(runs[1].blocks > 0 && runs[1].blocks < runs[0].blocks);
  for (const r of runs) { near(r.undiscounted, r.moneyBase); near(r.npv, r.moneyBase); near(r.years, r.rockT / 5); }
  near(yearly.reduce((t, y) => t + y.rockT, 0), runs[1].rockT); // the schedule is the largest factor's pit
});

test("shells that nest are still mined as pushbacks", () => {
  const cells = [cell(0.5, 1.5, 10), cell(0.5, 0.5, 4), cell(10.5, 1.5, 3.2)];
  const { runs } = runPitSeries({ ...econ, density: 2, wasteDensity: 2, cells }, [0.5, 1], { rate: 1, discountPct: 10 });
  assert.ok(runs[1].blocks > runs[0].blocks);
  for (const r of runs) near(r.undiscounted, r.moneyBase);
  assert.ok(runs[1].years > runs[0].years);
});
