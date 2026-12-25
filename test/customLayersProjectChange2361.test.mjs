// TASKS.csv #2361 (review #2325, WA uranium) — on a project change the 3D View keeps nothing of the closed project's layers
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { customView } from "./helpers/customView.mjs";

const local = [{ id: "a", name: "Strat unit" }, { id: "b", name: "Drilling method" }];

test("a project change keeps nothing of the old list, and the same ids get new groups", () => {
  const v = customView();
  v.sync(local, true);
  const old = v.groups.a;
  assert.deepEqual(v.sync([], true).list, []);
  assert.deepEqual(v.root.children, []);
  assert.deepEqual(Object.keys(v.groups), []);
  const reopened = v.sync([{ id: "a", name: "Strat unit" }], true);
  assert.deepEqual(reopened.made, ["a"]);
  assert.notEqual(v.groups.a, old);
});

test("only the custom layers' groups are taken out of the scene", () => {
  const v = customView();
  v.groups.litho = { name: "litho" };
  v.sync(local, true);
  v.sync([], true);
  assert.deepEqual(Object.keys(v.groups), ["litho"]);
});

test("a group an import already built is used, not made twice", () => {
  const v = customView();
  v.groups.a = { name: "a" };
  v.root.add(v.groups.a);
  assert.deepEqual(v.sync(local, false).made, ["b"]);
  assert.equal(v.root.children.length, 2);
});

test("the view's list follows the store's project counter", () => {
  const s = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(s, /const fresh = customSeqRef\.current !== viewerUiStateSeq; customSeqRef\.current = viewerUiStateSeq;/);
  assert.match(s, /\}, \[storeCustomLayers, sceneReady, viewerUiStateSeq\]\);/);
  // the store bumps the counter on New, Open, a tab switch and a tab close (all through newProject / loadProjectPayload)
  const store = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.ok((store.match(/setViewerUiStateSeq\(\(s\) => s \+ 1\)/g) || []).length >= 2);
});
