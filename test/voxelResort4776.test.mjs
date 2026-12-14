// TASKS.csv #4776 — the back-to-front sort ran only after the camera moved: a see-through model added (or rebuilt, or turned see-through)
// under a still camera kept its build order and blended wrongly until the camera moved
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { makeVoxelResorter } from "../src/lib/viewer/voxelSort.js";

// two see-through blocks along z, nearest to a camera at z = 100 first (the wrong order)
function blocks() {
  const cells = [10, -10].map((z) => ({ x: 0, y: 0, z, dx: 1, dy: 1, dz: 1, r: 200, g: 100, b: 50 }));
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5 }), 2);
  cells.forEach((c, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, c.z)));
  mesh.userData.transparentCells = cells;
  return mesh;
}
const firstZ = (mesh) => mesh.instanceMatrix.array[14];
const camAt = (z) => { const c = new THREE.PerspectiveCamera(); c.position.set(0, 0, z); return c; };
const frames = (run, camera, meshes, from, to) => { for (let t = from; t <= to; t += 16) run(t, camera, meshes); };

test("#4776 a layer added under a still camera is sorted, and so is a rebuilt one", () => {
  const run = makeVoxelResorter(), camera = camAt(100), a = blocks();
  frames(run, camera, [a], 0, 600);
  assert.equal(firstZ(a), -10);
  const b = blocks();
  assert.equal(firstZ(b), 10);
  frames(run, camera, [a, b], 1000, 1400);
  assert.equal(firstZ(b), -10, "added");
  const c = blocks(); // a threshold change builds a new mesh
  frames(run, camera, [a, c], 2000, 2400);
  assert.equal(firstZ(c), -10, "rebuilt");
});

test("#4776 a face mesh hidden or opaque while the camera moved is sorted when it blends again, the camera still", () => {
  const run = makeVoxelResorter(), camera = camAt(100), other = blocks();
  const geometry = new THREE.BufferGeometry(), quad = (z) => [-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z];
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from([...quad(10), ...quad(-10)]), 3));
  geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), 1));
  const faces = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5 }));
  faces.userData.faceSort = true;
  const first = () => faces.geometry.index.array[0];
  frames(run, camera, [faces, other], 0, 600);
  assert.equal(first(), 4, "the quad at -10 first, seen from +z");
  for (const [off, on] of [[() => { faces.material.transparent = false; }, () => { faces.material.transparent = true; }], [() => { faces.visible = false; }, () => { faces.visible = true; }]]) {
    const z = -camera.position.z;
    off(); camera.position.z = z; frames(run, camera, [faces, other], 1000, 1600); // the camera goes round to the other side
    on(); frames(run, camera, [faces, other], 2000, 2600);
    assert.equal(first(), z > 0 ? 4 : 0);
  }
});

test("#4776 the camera throttle stays: nothing is re-sorted while it moves, or again while nothing changes", () => {
  const run = makeVoxelResorter(), camera = camAt(100), a = blocks();
  frames(run, camera, [a], 0, 600);
  const version = () => a.instanceMatrix.version, v0 = version();
  frames(run, camera, [a], 1000, 1600);
  assert.equal(version(), v0, "still camera, nothing new");
  for (let t = 2000; t < 2600; t += 16) { camera.position.z = 100 - (t - 2000); run(t, camera, [a]); }
  assert.equal(version(), v0, "mid-orbit");
  frames(run, camera, [a], 2600, 3000);
  assert.equal(version(), v0 + 1, "once it stops");
});

test("#4776 the viewer's frame loop runs it over the block models", () => {
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /resortTransparentVoxels\(now, camera, Object\.values\(voxelMeshesRef\.current\)\);/);
});
