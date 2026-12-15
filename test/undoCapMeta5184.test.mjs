// TASKS.csv #5184 (Codex audit 42, GS-519) — the page and the label of an undo step are kept against the step's snapshot object (WeakMaps), and the two history caps
// (undoMapLayerCap, undoTableCap) replace a step by a copy when they drop a big layer or table from it: the copy had no page and no label, so Undo stayed on the page it was on.
// carryStepMeta moves them to the copy. Synthetic steps.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carryStepMeta, pageAfterUndo } from "../src/lib/layoutPageUndo.js";
import { capUndoTables } from "../src/lib/undoTableCap.js";
import { capRemovedMapLayers } from "../src/lib/undoMapLayerCap.js";

const big = (n) => Array.from({ length: n }, (_, i) => ({ i }));
const pages = [{ id: "A", elements: [] }, { id: "B", elements: [] }];
test("#5184 carryStepMeta: a replaced step keeps its page and label; the unchanged ones are not touched", () => {
  const a = { n: 1 }, b = { n: 2 }, b2 = { n: 2, copy: true };
  const page = new WeakMap([[a, "A"], [b, "B"]]), label = new WeakMap([[b, "edited"]]);
  carryStepMeta([a, b], [a, b2], [page, label]);
  assert.equal(page.get(b2), "B");
  assert.equal(label.get(b2), "edited");
  assert.equal(page.get(a), "A");
  const same = [a, b]; assert.equal(carryStepMeta(same, same, [page]), 0);
});
test("#5184 the table cap: the replaced step still brings Undo to its page", () => {
  const bigLayer = (id) => ({ id, name: id, rows: big(5) });
  const s0 = { layoutPages: pages, customLayers: [bigLayer("c1")] }, s1 = { layoutPages: pages, customLayers: [] };
  const page = new WeakMap([[s0, "A"], [s1, "B"]]), label = new WeakMap([[s0, "step zero"]]);
  const r = capUndoTables([s0, s1], [{ customLayers: [] }], { keep: 0, big: 3 });
  assert.notEqual(r.steps[0], s0, "the cap replaced the step");
  assert.equal(page.get(r.steps[0]), undefined, "(the loss, before the fix)");
  carryStepMeta([s0, s1], r.steps, [page, label]);
  assert.equal(pageAfterUndo(pages, pages, "B", page.get(r.steps[0])), "A", "Undo shows page A");
  assert.equal(label.get(r.steps[0]), "step zero");
});
test("#5184 the map layer cap: the same", () => {
  const f = Array.from({ length: 10 }, (_, i) => ({ geometry: { coordinates: [i, i] } }));
  const s0 = { layoutPages: pages, mapLayers: [{ id: "m", name: "m", features: f }] };
  const page = new WeakMap([[s0, "A"]]);
  const r = capRemovedMapLayers([s0], [[]], { keep: 0, big: 1 });
  assert.notEqual(r.steps[0], s0, "the cap replaced the step");
  assert.equal(page.get(r.steps[0]), undefined, "(the loss, before the fix)");
  carryStepMeta([s0], r.steps, [page]);
  assert.equal(page.get(r.steps[0]), "A");
});
test("#5184 wired in the store after both caps", () => {
  const st = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(st, /carryStepMeta\(/);
  assert.ok((st.match(/carryStepMeta\(/g) || []).length >= 2, "after the map layer cap and the table cap");
});
