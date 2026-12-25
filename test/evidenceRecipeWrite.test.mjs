import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRecipeWriter, recipeToSave } from "../src/lib/evidenceRecipe.js";

const card = (key, x = {}) => ({ key, low: 0, high: 1, ...x });
const recipe = (layers, x = {}) => ({ layers, operator: "gamma", gamma: 0.9, ...x });
// the project's value after the pane's writes: what the writer returns, else the same object as before
const run = (saved, kept, recipes) => {
  const write = createRecipeWriter();
  return recipes.reduce((v, r) => { const next = write(r, kept, v); return next === undefined ? v : next; }, saved);
};

for (const [name, keys, gone] of [["all sources missing", ["a", "b"], ["a", "b"]], ["some missing", ["a", "b"], ["b"]], ["none missing", ["a", "b"], []]]) {
  test(`opening a saved setup with ${name} leaves the project's value the same object`, () => {
    const saved = recipe(keys.map((k) => card(k))), kept = saved.layers.filter((l) => gone.includes(l.key));
    const opened = recipe(saved.layers.filter((l) => !gone.includes(l.key)));
    assert.equal(run(saved, kept, [opened, structuredClone(opened)]), saved);
  });
}

test("a change keeps the sources that could not be found", () => {
  const saved = recipe([card("a"), card("b")]), kept = [saved.layers[1]];
  const next = run(saved, kept, [recipe([card("a")]), recipe([card("a", { high: 2 })])]);
  assert.deepEqual(next.layers.map((l) => [l.key, l.high]), [["a", 2], ["b", 1]]);
  assert.deepEqual(run(saved, kept, [recipe([card("a")]), recipe([])]).layers.map((l) => l.key), ["b"], "the last card removed");
});

test("with none missing, removing the last card clears the saved setup, and going back to the opening state is written", () => {
  const saved = recipe([card("a")]), open = recipe([card("a")]);
  assert.equal(run(saved, [], [open, recipe([])]), null);
  assert.equal(run(saved, [], [open, recipe([card("a")], { gamma: 0.5 }), open]).gamma, 0.9);
  assert.equal(run(null, [], [recipe([]), recipe([], { gamma: 0.5 })]), null, "a setting with no card saves nothing");
  assert.equal(recipeToSave(recipe([card("a")]), [card("a", { high: 9 })]).layers.length, 1, "a source found again is not listed twice");
});

test("the pane writes through the writer only, and only once the saved setup is read", () => {
  const p = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8");
  assert.equal(p.match(/setEvidenceOverlay\(/g).length, 1);
  assert.match(p, /if \(!ready\) return;\s*const next = writer\(recipe, kept\.current, evidenceOverlay\);/);
});
