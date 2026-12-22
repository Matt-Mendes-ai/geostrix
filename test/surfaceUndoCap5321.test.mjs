// TASKS.csv #5321 (data loss review, finding 6) — Undo of deleting many model surfaces brings them all back: the kept meshes are capped by memory, never
// part of one step, and what cannot come back is counted. The real store and the real hook.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mount, mesh, B } from "./helpers/interpHarness.mjs";
const { bury, GRAVE_BYTES } = B.undo;
const list = (n, p = "s") => Array.from({ length: n }, (_, i) => ({ id: `${p}${i}` }));

test("#5321 20 surfaces deleted together all come back with one Undo, and Redo / Undo again", async () => {
  const m = await mount();
  await m.run(() => m.s.newProject()); await m.settle();
  await m.addSurfaces(list(20)); await m.settle();
  await m.run(() => list(20).forEach((s) => m.remove(s.id))); await m.settle();
  assert.equal(m.surfaces.length, 0);
  await m.run(() => m.s.undo(), 200); await m.settle();
  assert.deepEqual(m.surfaces.map((s) => s.id), list(20).map((s) => s.id));
  assert.equal(Object.keys(m.meshes.current).length, 20);
  await m.run(() => m.s.redo(), 200); await m.settle();
  await m.run(() => m.s.undo(), 200); await m.settle();
  assert.deepEqual([m.surfaces.length, m.said.length], [20, 0]);
  await m.unmount();
});

test("#5321 over the memory cap the oldest step goes whole, the newest never; Undo then says how many cannot come back", async () => {
  const m = await mount(), half = Math.ceil(GRAVE_BYTES * 0.4);
  await m.run(() => m.s.newProject()); await m.settle();
  for (const s of [...list(2, "a"), ...list(3, "b")]) m.meshes.current[s.id] = { ...mesh(8), geometry: { attributes: { position: { array: { byteLength: half } } }, dispose() {} } };
  await m.addSurfaces([...list(2, "a"), ...list(3, "b")]); await m.settle();
  await m.run(() => list(2, "a").forEach((s) => m.remove(s.id))); await m.settle();
  await m.run(() => list(3, "b").forEach((s) => m.remove(s.id))); await m.settle();
  assert.deepEqual([...m.grave.keys()], ["b0", "b1", "b2"], "1.2 times the cap, but one step");
  await m.run(() => m.s.undo(), 200); await m.settle();
  assert.deepEqual([m.surfaces.map((s) => s.id), m.said.length], [["b0", "b1", "b2"], 0]);
  for (let i = 0; i < 3 && !m.said.length; i++) { await m.run(() => m.s.undo(), 200); await m.settle(); }
  assert.equal(m.said.length, 1); assert.match(m.said[0].text, /^2 deleted item\(s\) can't come back/);
  assert.equal(m.surfaces.length, 3);
  await m.unmount();
});

test("#5321 bury: steps, sizes and what is handed back", () => {
  const g = new Map(), it = (n) => ({ mesh: { geometry: { attributes: { position: { array: { byteLength: n } } } } } });
  g.step = 1; for (const id of ["a", "b"]) assert.deepEqual(bury(g, id, it(40), 100), []);
  g.step = 2; assert.deepEqual(bury(g, "c", it(40), 100).length, 2, "both of step 1");
  assert.deepEqual([...g.keys()], ["c"]);
  assert.deepEqual(bury(g, "d", it(400), 100), []);
  assert.deepEqual([...g.keys()], ["c", "d"]);
});

test("#5321 wiring: the view gives the hook its notices", () => {
  assert.match(readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), /useSurfaceUndo\(\{[^\n]*setNotices[^\n]*\}\)/);
});
