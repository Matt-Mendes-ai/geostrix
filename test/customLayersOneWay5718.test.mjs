// TASKS.csv #5718 — released v0.2.40 to v0.2.42 lost custom layers: the 3D View kept a second copy of the list, and from the open of a project on
// the two copies changed places on every render, so a Save could write none. The view now has no list of its own.
import test from "node:test";
import assert from "node:assert/strict";
import { viewerWithSidebar } from "./helpers/viewerSource.mjs";
import { customView } from "./helpers/customView.mjs";
import { viewLayerWrite } from "../src/modules/viewer/customLayerSync.js";
import { fieldsFromPayload } from "../src/lib/projectFields.js";
import { deleteInRows, mapCustomLayers, renameInRows } from "../src/lib/holeEdit.js";

const row = (hole_id, depth) => ({ hole_id, depth, value: "x" });
const layer = (id, name, rows = [row("A", 1), row("A", 2), row("B", 1)]) => ({ id, name, rows });
const shape = (list) => list.map((l) => [l.id, l.rows.length]);

test("the view writes the project's custom layers only as an edit, never from an effect", () => {
  const vm = viewerWithSidebar();
  assert.equal((vm.match(/setStoreCustomLayers\(/g) || []).length, 1);
  assert.match(vm, /const setCustomLayers = useCallback\(\(u\) => setStoreCustomLayers\(viewLayerWrite\(u\)\), \[setStoreCustomLayers\]\);/);
  assert.doesNotMatch(vm, /mirrorCustomLayers/);
});

test("delete a hole, rename one, Undo: the view follows the project, each layer once, and never changes it", () => {
  const v = customView();
  const start = [layer("c1", "one"), layer("c2", "two")];
  const first = v.sync(start, true);
  assert.deepEqual(shape(first.list), [["c1", 3], ["c2", 3]]);
  assert.deepEqual(first.made, ["c1", "c2"]);
  const gone = mapCustomLayers(start, (rows) => deleteInRows(rows, "B")); // what the store's deleteHole does
  const after = v.sync(gone);
  assert.deepEqual(shape(after.list), [["c1", 2], ["c2", 2]]);
  assert.deepEqual(after.made, [], "the same groups: nothing is added to the scene twice");
  assert.deepEqual(shape(v.sync(start).list), [["c1", 3], ["c2", 3]], "Undo: back once, not twice");
  const renamed = mapCustomLayers(start, (rows) => renameInRows(rows, "A", "Z"));
  assert.equal(v.sync(renamed).list[0].rows[0].hole_id, "Z");
  assert.deepEqual(start.map((l) => Object.keys(l)), [["id", "name", "rows"], ["id", "name", "rows"]], "the project's own records are untouched");
  assert.equal(v.root.children.length, 2);
});

test("in every order of the steps, what the project holds is what the person did", () => {
  const a = layer("c1", "one"), b = layer("c2", "two");
  const orders = [["sync", "edit", "sync"], ["edit", "sync", "sync"], ["sync", "sync", "edit"], ["edit", "edit", "sync"]];
  for (const order of orders) {
    const v = customView();
    let store = [a, b];
    for (const step of order) {
      if (step === "sync") v.sync(store);
      else store = viewLayerWrite((p) => p.filter((l) => l.id !== "c2"))(store);
      assert.ok(store.some((l) => l === a), `${order.join(" ")}: the layer nobody removed is there at every moment`);
    }
    assert.deepEqual(shape(store), order.includes("edit") ? [["c1", 3]] : [["c1", 3], ["c2", 3]]);
  }
  // a view that has not caught up yet, or was just remounted (empty), writes nothing on its own
  const store = [a, b];
  assert.equal(viewLayerWrite((p) => p)(store), store);
});

test("a project with a layer twice under one id opens with the fuller one, and says so", () => {
  const dropped = [];
  const two = layer("c1", "one", [row("A", 1), row("A", 2)]), three = layer("c1", "one");
  const out = fieldsFromPayload({ customLayers: [two, three, layer("c2", "two"), layer("c2", "other")] }, "p", dropped);
  assert.deepEqual(out.customLayers.map((l) => [l.id, l.name, l.rows.length]), [["c1", "one", 3], ["c2", "two", 3], ["c2_2", "other", 3]]);
  assert.deepEqual(dropped, ["one (2)"]);
  const clean = [];
  assert.equal(fieldsFromPayload({ customLayers: [layer("c1", "one")] }, "p", clean).customLayers.length, 1);
  assert.deepEqual(clean, []);
});
