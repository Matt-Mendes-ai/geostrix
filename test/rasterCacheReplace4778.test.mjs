// TASKS.csv #4778 — a raster or a section image replaced under the same id takes the new picture and bounds; an opacity change keeps the
// mesh and its texture. Made-up pictures.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { syncRasterDrapes, syncSectionImages } from "../src/lib/viewer/sceneBuilders.js";

globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }), createElement: () => ({ getContext: () => null }) };
const origin = { x: 0, y: 0, z: 0 };
const span = (mesh) => { mesh.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(mesh); return [b.min.x, b.max.x]; };
const watch = (mesh) => { const seen = { geometry: 0, texture: 0 }; mesh.geometry.addEventListener("dispose", () => seen.geometry++); mesh.material.map.addEventListener("dispose", () => seen.texture++); return seen; };

test("a flat raster: new bounds or a new picture under the same id replace it, opacity does not", () => {
  const group = new THREE.Group(), cache = {};
  const run = (r) => { syncRasterDrapes(group, cache, [r], { origin, terrain: null, renderer: null }); return cache.r1; };
  const r = { id: "r1", bbox: [0, 0, 100, 100], dataUrl: "data:image/png;base64,AAAA", drapeMode: "flat", elevation: 0, opacity: 0.8 };
  const first = run(r), seen = watch(first);
  assert.equal(run({ ...r, opacity: 0.3 }), first, "opacity in place");
  assert.equal(first.material.opacity, 0.3);
  const wider = run({ ...r, bbox: [0, 0, 200, 100] });
  assert.deepEqual(span(wider), [0, 200]);
  assert.deepEqual(seen, { geometry: 1, texture: 1 }, "the old one is released");
  const repainted = run({ ...r, bbox: [0, 0, 200, 100], dataUrl: "data:image/png;base64,BBBB" });
  assert.notEqual(repainted.material.map, wider.material.map, "same length, another picture");
  assert.equal(group.children.length, 1);
});

test("a section image and a curtain: a picture of the same length, or new column positions, replace the mesh", () => {
  const group = new THREE.Group(), cache = {};
  const run = (im) => { syncSectionImages(group, cache, [im], { origin, renderer: null }); return cache.s; };
  const im = { id: "s", dataUrl: "data:image/png;base64,AAAA", corners: [[0, 0, 10], [10, 0, 10], [10, 0, 0], [0, 0, 0]] };
  const first = run(im), seen = watch(first);
  assert.equal(run({ ...im, opacity: 0.5 }), first);
  const second = run({ ...im, dataUrl: "data:image/png;base64,BBBB" });
  assert.notEqual(second, first);
  assert.deepEqual(seen, { geometry: 1, texture: 1 });
  const strip = { id: "s", dataUrl: im.dataUrl, strip: { top: [[0, 0, 10], [5, 0, 10], [10, 0, 10]], bottom: [[0, 0, 0], [5, 0, 0], [10, 0, 0]], u: [0, 0.5, 1] } };
  const curtain = run(strip);
  const moved = run({ ...strip, strip: { ...strip.strip, u: [0, 0.8, 1] } });
  assert.notEqual(moved, curtain, "the picture's columns moved");
  assert.equal(moved.geometry.getAttribute("uv").getX(2), Math.fround(0.8));
});

test("#6004 a raster whose picture was damaged and left out draws nothing, and its old mesh goes", () => {
  const group = new THREE.Group(), cache = {}, r = { id: "r1", bbox: [0, 0, 100, 100], dataUrl: "data:image/png;base64,AAAA", drapeMode: "flat" };
  const run = (list) => syncRasterDrapes(group, cache, list, { origin, terrain: null, renderer: null });
  run([r]); assert.equal(group.children.length, 1);
  run([{ ...r, dataUrl: undefined }, { ...r, id: "r2", dataUrl: null }]); assert.equal(group.children.length, 0); assert.deepEqual(Object.keys(cache), []);
});
