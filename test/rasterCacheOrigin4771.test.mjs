// TASKS.csv #4771 — a draped raster holds elevations relative to the scene origin: when the origin's elevation moves (collars added far
// above), the cached drape must end where a fresh build would. Made-up terrain, collars and picture.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { syncRasterDrapes } from "../src/lib/viewer/sceneBuilders.js";

// TextureLoader needs an <img>; a stub is enough here (no texture is drawn)
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }), createElement: () => ({ getContext: () => null }) };

const terrain = { id: "t1", bbox: [0, 0, 100, 100], gridW: 3, gridH: 3, elevations: Array(9).fill(100) };
const collars = [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => ({ x, y, z: 100 }));
const base = { id: "r1", bbox: [0, 0, 100, 100], dataUrl: "data:image/png;base64,AA==", opacity: 0.8 };
const worldZ = (mesh, origin) => { mesh.updateMatrixWorld(true); const v = new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute("position"), 0).applyMatrix4(mesh.matrixWorld); return v.y + origin.z; };

for (const [name, raster, opts] of [["on a terrain", { ...base, drapeMode: "terrain" }, { terrain }], ["on the collars", { ...base, drapeMode: "collars" }, { terrain: null, collars }], ["flat", { ...base, drapeMode: "flat", elevation: 105 }, { terrain: null }]]) {
  test(`a raster ${name} stays at its world elevation when the origin's elevation moves`, () => {
    const low = { x: 50, y: 50, z: 100 }, high = { x: 50, y: 50, z: 200 };
    const group = new THREE.Group(), cache = {};
    syncRasterDrapes(group, cache, [raster], { origin: low, renderer: null, ...opts });
    const before = worldZ(cache.r1, low);
    syncRasterDrapes(group, cache, [raster], { origin: high, renderer: null, ...opts });
    assert.ok(Math.abs(worldZ(cache.r1, high) - before) < 1e-3, `${before} became ${worldZ(cache.r1, high)}`);
    assert.equal(group.children.length, 1);
  });
}
