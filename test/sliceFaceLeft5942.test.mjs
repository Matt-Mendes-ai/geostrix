// TASKS.csv #5942 (Matt, v0.2.47) — with a 3D slice with a thickness on, a block model's cut face stayed in the view: under another project's holes, and
// with the slice off. The face is a mesh of its own beside the model's; the voxel rebuild took the model's mesh away and left the face. Real three.js
// meshes and a made-up model; rebuild() does what ViewerModule's voxel effect does (its lines are checked in the last test).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { applySliceFace } from "../src/lib/viewer/sliceModelFace.js";

const model = (id, dx = 0, more = {}) => {
  const cells = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 4; k++) cells.push({ x: dx + i * 50 + 25, y: j * 50 + 25, z: k * 50 + 25, dx: 50, dy: 50, dz: 50, value: i + j + k });
  return { id, name: id, cells, dx: 50, dy: 50, dz: 50, visible: true, opacity: 0.85, threshold: 0, ...more };
};
function scene() {
  const root = new THREE.Group(), group = new THREE.Group(), meshes = { current: {} }, planes = { current: [] }, freed = { geometry: 0, material: 0, map: 0 }, seen = new Set();
  root.add(group);
  const slab = (z, t) => { const n = new THREE.Vector3(0, 1, 0); planes.current = [new THREE.Plane(n.clone().negate(), z + t / 2), new THREE.Plane(n.clone(), -(z - t / 2))]; };
  const take = (id) => { const m = meshes.current[id]; group.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); delete meshes.current[id]; };
  const rebuild = (models) => { // every model again, as after a change of cut-off, colours or slice
    Object.keys(meshes.current).forEach((id) => { if (!models.some((m) => m.id === id)) take(id); });
    for (const m of models) {
      if (meshes.current[m.id]) take(m.id);
      if (!m.cells.some((c) => c.value >= m.threshold)) continue; // no cell shown: no mesh
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), m.cells.length);
      mesh.visible = m.visible; mesh.userData.srcModel = m; group.add(mesh); meshes.current[m.id] = mesh;
    }
  };
  const faces = () => {
    const f = []; root.traverse((o) => { if (o.name === "voxelSliceFace") f.push(o); });
    for (const o of f) if (!seen.has(o)) { seen.add(o); for (const [k, r] of [["geometry", o.geometry], ["material", o.material], ["map", o.material.map]]) r.addEventListener("dispose", () => { freed[k]++; }); }
    return f;
  };
  const face = (models, on = true) => { const out = applySliceFace({ voxelMeshesRef: meshes, slicePlanesRef: planes, voxelModels: models, on, origin: { x: 0, y: 0, z: 0 } }); faces(); return out; };
  return { group, meshes, planes, slab, rebuild, face, faces, freed, off: () => { planes.current = []; } };
}
const sliced = (models) => { const s = scene(); s.slab(100, 50); s.rebuild(models); s.face(models); return s; };
const all = (n) => ({ geometry: n, material: n, map: n });

test("#5942 another project: its models' faces go with them, at once and with what they hold on the graphics card", () => {
  const s = sliced([model("a"), model("b", 400)]);
  assert.equal(s.faces().length, 2);
  s.rebuild([]); // the other project has none
  assert.equal(s.faces().length, 0, "before the slice's own update runs: a snapshot taken now has none either"); assert.deepEqual(s.freed, all(2)); assert.equal(s.group.children.length, 0);
  s.off(); s.face([], false); assert.equal(s.faces().length, 0); assert.deepEqual(s.freed, all(2), "freed once");
});

test("#5942 a model deleted beside another: only its own face goes", () => {
  const a = model("a"), b = model("b", 400), s = sliced([a, b]), mine = s.meshes.current.b.userData.sliceFaceMesh;
  s.rebuild([b]); s.face([b]);
  assert.equal(s.faces().length, 1); assert.equal(s.faces()[0], s.meshes.current.b.userData.sliceFaceMesh); assert.notEqual(s.faces()[0], mine);
  assert.deepEqual(s.freed, all(2), "the deleted model's, and the kept one's old face");
});

test("#5942 the slice off: the model is built again and no face is left; with only the thickness set to 0 the boxes come back", () => {
  const a = model("a"), s = sliced([a]);
  s.off(); s.rebuild([a]); assert.equal(s.faces().length, 0); s.face([a], false);
  assert.equal(s.faces().length, 0); assert.equal(s.meshes.current.a.material.visible, true); assert.deepEqual(s.freed, all(1));
  const z = sliced([a]); assert.equal(z.meshes.current.a.material.visible, false);
  z.face([a], false); assert.equal(z.faces().length, 0); assert.equal(z.meshes.current.a.material.visible, true);
});

test("#5942 the cut-off or colours changed while sliced: one face, the new one; none when the cut-off leaves no cell", () => {
  let a = model("a"); const s = sliced([a]);
  for (const more of [{ threshold: 3 }, { min: 0, max: 5 }, { colorMode: "discrete" }]) { const old = s.faces()[0]; a = { ...a, ...more }; s.rebuild([a]); s.face([a]); assert.equal(s.faces().length, 1); assert.notEqual(s.faces()[0], old); }
  assert.deepEqual(s.freed, all(3));
  a = { ...a, threshold: 1e9 }; s.rebuild([a]); s.face([a]); assert.equal(s.faces().length, 0); assert.deepEqual(s.freed, all(4));
});

test("#5942 a hidden model's face is hidden with it and comes back; moving the slice keeps one face a model", () => {
  let a = model("a"); const b = model("b", 400), s = sliced([a, b]);
  a = { ...a, visible: false }; s.meshes.current.a.visible = false; s.face([a, b]); // a display-only change: the mesh stays
  assert.deepEqual(s.faces().map((f) => f.visible).sort(), [false, true]);
  a = { ...a, visible: true }; s.meshes.current.a.visible = true; s.face([a, b]); assert.deepEqual(s.faces().map((f) => f.visible), [true, true]);
  for (const z of [60, 80, 120]) { s.slab(z, 50); s.face([a, b]); assert.equal(s.faces().length, 2); }
  assert.deepEqual(s.freed, all(10)); // 2 + 2 + 3 x 2
  s.rebuild([]); assert.equal(s.faces().length, 0); assert.deepEqual(s.freed, all(12));
});

test("#5942 the view takes a model's mesh away with its group's remove(), which is what takes the face; nothing is added to the view's own file", () => {
  const v = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), e = v.slice(v.indexOf("// ---- rebuild voxel / block models"), v.indexOf("const sliceFaceReduce = useSliceModelFace"));
  assert.match(e, /group\.remove\(mesh\);/); assert.match(e, /if \(prev\) \{ group\.remove\(prev\);/);
  assert.equal((e.match(/delete voxelMeshesRef\.current\[/g) || []).length, 2, "the two places a mesh leaves: each removes it from its group");
  assert.doesNotMatch(v, /voxelSliceFace|sliceFaceMesh/);
});
