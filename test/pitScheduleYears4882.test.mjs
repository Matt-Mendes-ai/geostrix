// TASKS.csv #4882 (Codex audit 25, GS-234) — a cell was booked whole in the year it was finished: years over the mining rate, and empty ones
import test from "node:test";
import assert from "node:assert/strict";
import { runPitSeries } from "../src/lib/pitShell.js";

const cell = (x) => ({ x, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 10 }); // 2 t of ore, margin 14
const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45 };
const close = (a, b) => { assert.equal(a.length, b.length, `${a}`); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} != ${b}`)); };

test("a cell across year boundaries is split between them, each part discounted from its own middle", () => {
  const r = runPitSeries({ ...econ, cells: [cell(0.5)] }, [1], { rate: 0.75, discountPct: 10 });
  close(r.yearly.map((y) => y.rockT), [0.75, 0.75, 0.5]);
  close(r.yearly.map((y) => y.oreT), [0.75, 0.75, 0.5]);
  close(r.yearly.map((y) => y.cash), [5.25, 5.25, 3.5]);
  close([r.runs[0].years], [8 / 3]);
  close([r.runs[0].npv], [5.25 / 1.1 ** 0.5 + 5.25 / 1.1 ** 1.5 + 3.5 / 1.1 ** (7 / 3)]);
  close([r.runs[0].undiscounted], [14]);
});

test("exact boundaries, and several cells across one year", () => {
  close(runPitSeries({ ...econ, cells: [cell(0.5)] }, [1], { rate: 1 }).yearly.map((y) => y.rockT), [1, 1]);
  close(runPitSeries({ ...econ, cells: [cell(0.5), cell(1.5), cell(2.5)] }, [1], { rate: 5 }).yearly.map((y) => y.rockT), [5, 1]);
});
