// TASKS.csv #5345 — the "P90 - P10" model of a geoML grade run is a spread, not a grade. It carries the run's parameters (element, unit), so Grade-tonnage listed it
// and, being the last model added, opened on it; a block-model export named its column as the grade. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tonnageModels, openingModel } from "../src/lib/tonnageModels.js";
import { offersGradeTonnage } from "../src/lib/gradeTonnage.js";
import { readFileSync } from "node:fs";
import { valueColumnName, valueUnit } from "../src/lib/blockModelExport.js";
import { calcVarFor } from "../src/lib/blockCalc.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

const cells = [{ x: 0, y: 0, z: 0, dx: 50, dy: 50, dz: 50, value: 1 }];
const params = { tool: "geoML grade model", element: "Cu", unit: "%" };
const grade = { id: "g", name: "geoML — Cu (%)", source: "geoml", cells, params: { ...params, value: "predicted grade (back-transformed mean)" } };
const spread = { id: "s", name: "geoML — Cu P90 − P10 from 50 simulations", source: "geoml", cells, params: { ...params, value: "P90 - P10 of 50 simulations" } };
const prob = { id: "p", name: "geoML — P(VOLC)", source: "geoml", cells, params: { tool: "geoML domain model", value: "probability of the unit (0-1)" } };
const unc = { id: "u", name: "geoML — uncertainty (VOLC)", source: "geoml", cells, params: { tool: "geoML domain model", value: "uncertainty of the indicator" } };
const old = (m) => ({ ...m, params: undefined }); // saved before geoML models kept their parameters

test("Grade-tonnage opens on geoML's grade, not on the spread added after it", () => {
  assert.equal(openingModel(tonnageModels([grade, spread])).id, "g");
});
test("a spread, a probability and an uncertainty are not grades: not listed, and no table on their cards", () => {
  assert.deepEqual(tonnageModels([grade, spread, prob, unc]).map((m) => m.id), ["g"]);
  for (const m of [spread, prob, unc, old(spread), old(prob), old(unc)]) assert.equal(offersGradeTonnage(m), false, m.name);
});
test("the grade keeps its table, renamed or saved before models kept their parameters", () => {
  for (const m of [grade, old(grade), { ...grade, name: "Cu, uncertainty run 2" }]) assert.equal(offersGradeTonnage(m), true, m.name);
  assert.equal(offersGradeTonnage({ ...spread, name: "Cu final" }), false, "a renamed spread is still one");
});
test("an exported spread is not named as the grade; the grade's column is unchanged", () => {
  assert.equal(valueColumnName(grade), "Cu_pct");
  assert.equal(valueColumnName(spread), "P90_P10_Cu_pct");
  assert.equal(valueUnit(spread), "%");
  assert.equal(valueColumnName({ ...spread, property: "my name" }), "my_name", "a typed property wins, as before");
});
test("with several grades it opens on the last one, whatever was added after it, and the panel names it", () => {
  const second = { ...grade, id: "g2", name: "geoML — Cu (%) 2" }, idw = { id: "i", name: "Cu estimate (idw2, 10m)", source: "estimate-idw2", cells, params: { element: "Cu" } };
  assert.equal(openingModel(tonnageModels([grade, spread, second, { ...spread, id: "s2" }])).id, "g2");
  assert.equal(openingModel(tonnageModels([idw, grade, spread, prob, unc])).id, "g");
  assert.equal(openingModel(tonnageModels([grade, spread, idw])).id, "i");
  assert.equal(openingModel(tonnageModels([spread])), null, "a spread alone: no table offered");
  assert.match(readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8"), /title=\{tr\("Grade-tonnage: \{name\}", \{ name: model\.name \}\)\}/);
});
test("the block calculator and the model's card do not call the spread by its element alone", () => {
  assert.equal(calcVarFor(grade), "Cu");
  assert.equal(calcVarFor(spread), "P90_P10_Cu");
  const card = geophysicsSource();
  assert.equal((card.match(/from the estimate", \{ el: isGeomlSpread\(model\) \? `\$\{model\.params\.element\} P90 − P10` : model\.params\.element/g) || []).length, 2);
});
