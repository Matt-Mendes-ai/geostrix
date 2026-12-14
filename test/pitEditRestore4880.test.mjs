// TASKS.csv #4880 (Codex audit 25, GS-232) — Edit puts back everything a shell was run with: it lost the density table, the upper slope and the
// extra grades' prices
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { formFromInputs, alsoFromParams } from "../src/lib/pitForm.js";

const EMPTY = { price: "", priceUnit: "", recovery: "", revenueFactor: "1", size: "", unit: "", sectorSlopes: {}, penalties: [], densityByCode: {}, densityLayer: "", upperDeg: "", upperRL: "", weathMode: "", weathThick: "", weathCode: "", weathDensity: "", byModelId: "", byPrice: "", byPriceUnit: "", byRecovery: "", areaId: "", typedCutoff: "", priceBasis: "metal", limitM: "" };

test("the saved inputs come back as the form holds them", () => {
  const f = formFromInputs({ price: 2000, priceUnit: "oz", recovery: 90, revenueFactor: 1, size: null, densityLayer: "litho", densityByCode: { A: 2.6, B: 3 }, upperSlope: { slopeDeg: 35, rl: 100 }, limitM: 0, sectorSlopes: { N: 40 }, weathered: { density: 1.8, thicknessM: 12 }, by: { modelId: "ag", price: 25, priceUnit: "oz", recovery: 80 }, penalties: [{ modelId: "p", limit: 1, perUnit: 2, label: "P" }], areaId: "a1", areaRing: [[0, 0]], alsoPrices: [null] }, EMPTY);
  assert.deepEqual(f.densityByCode, { A: "2.6", B: "3" });
  assert.deepEqual([f.upperDeg, f.upperRL, f.limitM, f.size, f.areaId, f.priceBasis], ["35", "100", "0", "", "a1", "metal"]);
  assert.deepEqual([f.weathMode, f.weathThick, f.weathDensity], ["thick", "12", "1.8"]);
  assert.deepEqual([f.byModelId, f.byPrice, f.byRecovery], ["ag", "25", "80"]);
  assert.deepEqual(f.penalties, [{ modelId: "p", limit: "1", perUnit: "2" }]);
  assert.equal(f.sectorSlopes.N, "40");
  assert.equal(f.sectorSlopes.S, "");
  assert.ok(!("areaRing" in f) && !("alsoPrices" in f) && !("by" in f));
  assert.deepEqual(formFromInputs(null, EMPTY).densityByCode, {});
});

test("the extra grades and their prices come back; a penalty's own grade is not ticked", () => {
  const models = [{ id: "cu", name: "Cu" }, { id: "p", name: "P" }, { id: "s", name: "S" }];
  const params = { otherGrades: [{ modelId: "cu", blockModel: "Cu", pricing: { price: 4, priceUnit: "lb", recovery: 85 } }, { blockModel: "S" }, { modelId: "p", blockModel: "P" }], inputs: { priceBasis: "product", penalties: [{ modelId: "p" }] } };
  assert.deepEqual(alsoFromParams(params, models), { alsoIds: ["cu", "s"], alsoPx: { cu: { price: "4", priceUnit: "lb", recovery: "85" } } });
  assert.deepEqual(alsoFromParams({ ...params, inputs: { ...params.inputs, alsoIds: ["p", "gone"] } }, models).alsoIds, ["p"]); // saved as ticked
  assert.deepEqual(alsoFromParams(undefined, models), { alsoIds: [], alsoPx: {} });
});

test("the pane: Edit and a reopened pane use them, the ticks are saved, the saved outline is offered", () => {
  const p = fs.readFileSync("src/components/PitShellPane.jsx", "utf8");
  assert.match(p, /setF\(\{ \.\.\.formFromInputs\(inp, EMPTY\), areaId/);
  assert.match(p, /setAlsoIds\(also\.alsoIds\); setAlsoPx\(also\.alsoPx\)/);
  assert.match(p, /alsoIds: alsoChosen\.map\(/);
  assert.match(p, /\{offered\.map\(/);
});
