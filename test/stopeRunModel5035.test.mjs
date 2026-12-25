// TASKS.csv #5035 (Codex audit 35, GS-381) — the block model of a stope run is found by its id: by name, the panels and the top-cut note
// could read another model of the same name, or the model chosen now
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runModel } from "../src/lib/stopeRuns.js";

const models = [{ id: "a", name: "Sheet", cells: [] }, { id: "b", name: "Sheet", cells: [1] }, { name: "no id", cells: [] }];

test("two models of one name: the run's own", () => {
  assert.equal(runModel(models, { model: "Sheet", inputs: { modelId: "b" } }), models[1]);
  assert.equal(runModel(models, { model: "Sheet", inputs: { modelId: "a" } }), models[0]);
});

test("renamed: still found; deleted: none, not one of the same name", () => {
  assert.equal(runModel([{ id: "b", name: "Renamed" }], { model: "Sheet", inputs: { modelId: "b" } }).name, "Renamed");
  assert.equal(runModel([models[0]], { model: "Sheet", inputs: { modelId: "b" } }), null);
  assert.equal(runModel(models, null), null);
});

test("a model without an id is its name", () => {
  assert.equal(runModel(models, { model: "no id", inputs: { modelId: "no id" } }), models[2]);
});

test("the pane: panels and top-cut note from the run's model, and a note when it is gone", () => {
  const p = fs.readFileSync("src/components/StopesPane.jsx", "utf8");
  assert.doesNotMatch(p, /m\.name === res\.model/);
  assert.match(p, /const ran = runModel\(models, res\)/);
  assert.match(p, /<TopCutNote model=\{ran\}/);
  assert.match(p, /<FlatPanels model=\{ranWeighed\}/); assert.match(p, /ranWeighed = useMemo\(\(\) => \(ran && res \? weighedModel\(ran, /);
});

test("the panels say the model is gone", () => {
  assert.match(fs.readFileSync("src/components/FlatPanels.jsx", "utf8"), /if \(!model\) return /);
});
