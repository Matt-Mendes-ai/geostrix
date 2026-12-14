// TASKS.csv #4884 (Codex audit 25, GS-236) — a slope the form accepts left no precedence pattern, and the run threw
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell, runPitSeries, precedenceArcs } from "../src/lib/pitShell.js";

const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45 };
const cell = (dz = 1) => ({ x: 0.5, y: 0.5, z: dz / 2, dx: 1, dy: 1, dz, value: 10 });

test("89 degrees and steeper: vertical steps, and a pit", () => {
  for (const slope of [89, 89.5]) {
    assert.ok(precedenceArcs(1, 1, 1, slope)?.length > 0, String(slope));
    for (const extra of [{ slopeDeg: slope }, { upperSlope: { slopeDeg: slope, rl: 0 } }, { sectorSlopes: { N: slope } }]) {
      assert.equal(runPitShell({ ...econ, ...extra, cells: [cell()] }).blocks, 1);
      assert.equal(runPitSeries({ ...econ, ...extra, cells: [cell()] }, [1]).runs[0].blocks, 1);
    }
  }
});

test("blocks no pattern can be drawn on: said, not thrown", () => {
  const inputs = { ...econ, cells: [cell(10)] }; // 10 m high, 1 m across: one level up reaches ten columns out
  for (const r of [runPitShell(inputs), runPitSeries(inputs, [1]), runPitShell({ ...econ, upperSlope: { slopeDeg: 40, rl: 0 }, cells: [cell(10)] })]) {
    assert.equal(r.failed, "slope");
    assert.deepEqual(r.cell, [1, 10]);
  }
});
