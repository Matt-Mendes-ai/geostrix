// TASKS.csv #4879 (Codex audit 25, GS-231) — a priced or penalty model that is gone, or on another grid, was dropped without a word
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runPitShell, runPitSeries } from "../src/lib/pitShell.js";
import { seriesModels } from "../src/lib/pitForm.js";

const cell = (x, value) => ({ x, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value });
const main = [cell(0.5, 60)], here = [cell(0.5, 3)], elsewhere = [cell(100.5, 3)];
const product = { unit: "%", element: "Fe", priceBasis: "product", price: 10, refGrade: 60, adjPerUnit: 0, recovery: 100, typedCutoff: 50, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45, penalties: [{ limit: 1, perUnit: 2 }], cells: main };
const also = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45, cells: main, alsoPrices: [{ unit: "g/t", element: "Ag", price: 1, priceUnit: "g", recovery: 100 }] };

test("a penalty or priced model that matches no block stops the run", () => {
  assert.equal(runPitShell({ ...product, penaltyCells: [{ cells: here }] }).money, 2 * (10 - 4 - 2) - 2);
  for (const run of [(i) => runPitShell(i), (i) => runPitSeries(i, [1])]) {
    assert.deepEqual(run({ ...product, penaltyCells: [{ cells: elsewhere }] }), { failed: "pen-grid", which: 0 });
    assert.deepEqual(run({ ...product, penaltyCells: [{ cells: [] }] }), { failed: "pen-grid", which: 0 });
    assert.deepEqual(run({ ...also, alsoCells: [{ cells: elsewhere }] }), { failed: "also-grid", which: 0 });
  }
  // a grade that is only reported may miss: nothing is paid or charged by it
  assert.ok(runPitShell({ ...also, alsoPrices: [null], alsoCells: [{ cells: elsewhere }] }).blocks > 0);
});

test("the saved shell's models: found by id then by name; a priced or penalty one that is gone is listed", () => {
  const models = [{ id: "m1", name: "Ag renamed", cells: [] }, { id: "m2", name: "SiO2", cells: [] }];
  const params = { otherGrades: [{ modelId: "m1", blockModel: "Ag", pricing: {} }, { blockModel: "SiO2" }, { blockModel: "gone, reported only" }], inputs: { priceBasis: "product", penalties: [{ modelId: "m2", modelName: "old name" }] } };
  const ok = seriesModels(params, models);
  assert.deepEqual([ok.also.map((x) => x.m.id), ok.penalty.map((m) => m.id), ok.lost], [["m1", "m2"], ["m2"], []]);
  const bad = seriesModels(params, []);
  assert.deepEqual(bad.lost, ["Ag", "old name"]);
  // re-estimated on another grid since the shell was run
  assert.deepEqual(seriesModels(params, models.map((m) => ({ ...m, cells: elsewhere })), { cells: main }).lost, ["Ag", "old name"]);
  assert.deepEqual(seriesModels(params, models.map((m) => ({ ...m, cells: here })), { cells: main }).lost, []);
  // re-estimated on another grid since the shell was run
  assert.deepEqual(seriesModels(params, models.map((m) => ({ ...m, cells: elsewhere })), { cells: main }).lost, ["Ag", "old name"]);
  assert.deepEqual(seriesModels(params, models.map((m) => ({ ...m, cells: here })), { cells: main }).lost, []);
});

test("the panes: ids saved, the series held while one is gone", () => {
  const pane = fs.readFileSync("src/components/PitShellPane.jsx", "utf8"), nested = fs.readFileSync("src/components/NestedPitsPane.jsx", "utf8");
  assert.match(pane, /modelId: used\[k\]\?\.id \?\? used\[k\]\?\.name/);
  assert.match(nested, /seriesModels\(lastPit\?\.params, voxelModels, model\)/);
  assert.match(nested, /disabled: !factors\.length \|\| byMissing \|\| areaMissing \|\| lost\.length > 0/);
});
