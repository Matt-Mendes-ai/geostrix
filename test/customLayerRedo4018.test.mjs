// TASKS.csv #4018 — Redo of a custom-layer removal left the layer in the sidebar, and an Undo put the restored layer at the END of the list. The
// view's list is the project's list since #5718, so it drops and orders as the project does.
import test from "node:test";
import assert from "node:assert/strict";
import { customView } from "./helpers/customView.mjs";

const all = Object.fromEntries("abcdz".split("").map((id) => [id, { id, name: "layer " + id }]));
const L = (...ids) => ids.map((id) => all[id]);

test("#4018 removal, Undo and Redo: the view holds what the project holds, in its order", () => {
  const v = customView();
  const see = (ids, fresh) => assert.deepEqual(v.sync(L(...ids), fresh).list.map((l) => l.id), ids);
  see(["a", "b", "c", "d"], true);
  see(["a", "c", "d"]);
  see(["a", "b", "c", "d"]);
  see(["a", "d"]);
  see(["a", "b", "c", "d"]);
  assert.equal(v.root.children.length, 4);
  assert.deepEqual(Object.keys(v.groups).sort(), ["a", "b", "c", "d"]);
});

test("#4018 a layer that did not change stays the same object (nothing is built again)", () => {
  const v = customView(), list = L("a", "b");
  const one = v.sync(list, true).list, two = v.sync([...list, all.c]).list;
  assert.equal(two[0], one[0]);
  assert.equal(two[1], one[1]);
});
