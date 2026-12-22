// TASKS.csv #4779 — replacing the labelled 3D grid releases each label's canvas texture, once. Made-up grid.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildGridGroup } from "../src/lib/viewer/gridGroup.js";
import { disposeThreeGroup } from "../src/lib/viewer/disposeGroup.js";

const ctx = { measureText: (s) => ({ width: 8 * s.length }), fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const grid = () => buildGridGroup({ visible: true, mode: "3d", size: 100, divisions: 5, verticalStep: 20 }, { origin: { x: 500000, y: 6000000, z: 100 }, depth: 60, topAbove: 0 }, "#888888");

test("every grid label's texture is disposed with the grid, and only once", () => {
  const group = grid(), labels = group.userData.labels.children;
  assert.ok(labels.length > 5, `${labels.length} labels`);
  const count = new Map();
  for (const s of labels) s.material.map.addEventListener("dispose", () => count.set(s, (count.get(s) || 0) + 1));
  disposeThreeGroup(group);
  assert.equal(count.size, labels.length, `${count.size} of ${labels.length} textures disposed`);
  assert.ok([...count.values()].every((n) => n === 1));
});

test("a texture the group does not own is left alone", () => {
  const group = grid(), shared = group.userData.labels.children[0];
  delete shared.userData.ownsMap;
  let n = 0;
  shared.material.map.addEventListener("dispose", () => n++);
  disposeThreeGroup(group);
  assert.equal(n, 0);
});

test("the view disposes through this function", () => {
  const v = viewerWithSidebar();
  assert.match(v, /import \{ disposeThreeGroup \} from "\.\.\/lib\/viewer\/disposeGroup\.js"/);
  assert.doesNotMatch(v, /function disposeThreeGroup/);
});
