// TASKS.csv #5302b — Compare's split draw (src/modules/viewer/compareView.js): two viewports of one camera, each side drawing only its outputs, and
// everything put back after the frame; the Difference cells in scene coordinates. Synthetic meshes and cells only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { makeSplit, differenceMesh, DIFFER_COLOUR } from "../src/modules/viewer/compareView.js";

const fakeRenderer = () => {
  const log = [];
  return { log, setViewport: (...a) => log.push(["viewport", ...a]), setScissor: (...a) => log.push(["scissor", ...a]), setScissorTest: (on) => log.push(["test", on]) };
};
const refsOf = (meshes) => ({ implicitMeshesRef: { current: meshes }, voxelMeshesRef: { current: {} } });

test("#5302 two viewports of one perspective camera: each half its own outputs, then all as it was", () => {
  const meshes = { c1: { visible: true }, c2: { visible: false }, F1: { visible: true } };
  const split = makeSplit(refsOf(meshes), [new Map([["c1", true], ["c2", false]]), new Map([["c1", false], ["c2", true]])]);
  const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 1000), r = fakeRenderer(), seen = [];
  split(r, camera, { clientWidth: 801, clientHeight: 400 }, () => seen.push({ c1: meshes.c1.visible, c2: meshes.c2.visible, F1: meshes.F1.visible, aspect: camera.aspect }));
  assert.deepEqual(seen, [{ c1: true, c2: false, F1: true, aspect: 400 / 400 }, { c1: false, c2: true, F1: true, aspect: 401 / 400 }], "A on the left, B on the right; the shared fault on both");
  assert.deepEqual(r.log.filter((x) => x[0] === "viewport"), [["viewport", 0, 0, 400, 400], ["viewport", 400, 0, 401, 400], ["viewport", 0, 0, 801, 400]]);
  assert.deepEqual([meshes.c1.visible, meshes.c2.visible, camera.aspect], [true, false, 2], "the view as it was");
  assert.deepEqual(r.log.filter((x) => x[0] === "test").map((x) => x[1]), [true, false]);
});

test("#5302 an orthographic camera keeps its scale: each half shows half the width about its centre", () => {
  const camera = new THREE.OrthographicCamera(-200, 200, 100, -100, 0.1, 1000), widths = [];
  makeSplit(refsOf({}), [new Map(), new Map()])(fakeRenderer(), camera, { clientWidth: 800, clientHeight: 400 }, () => widths.push([camera.left, camera.right]));
  assert.deepEqual(widths, [[-100, 100], [-100, 100]]);
  assert.deepEqual([camera.left, camera.right], [-200, 200]);
});

test("#5302 Difference: one view, the sides' own outputs hidden for the frame only; a missing mesh is no error", () => {
  const meshes = { c1: { visible: true } }, seen = [];
  makeSplit(refsOf(meshes), [new Map([["c1", false], ["gone", false]])])(fakeRenderer(), new THREE.PerspectiveCamera(), { clientWidth: 10, clientHeight: 10 }, () => seen.push(meshes.c1.visible));
  assert.deepEqual([seen, meshes.c1.visible], [[false], true]);
});

test("#5302 the differing cells sit at their world centres in scene axes (x E, y up, z -N), in the one colour, with both units per cell", () => {
  const origin = { x: 500000, y: 6200000, z: 0 };
  const mesh = differenceMesh({ centres: Float64Array.from([500105, 6200205, -55, 500115, 6200205, -55]), size: [10, 20, 5], a: ["AND", "TUF"], b: ["TUF", ""] }, origin);
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  mesh.getMatrixAt(1, m); p.setFromMatrixPosition(m);
  assert.deepEqual([p.x, p.y, p.z], [115, -55, -205]);
  assert.equal(mesh.count, 2);
  mesh.geometry.computeBoundingBox();
  const s = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.deepEqual([s.x, s.y, s.z], [10, 5, 20], "E width, then the cell height up, then the N width");
  assert.equal(`#${mesh.material.color.getHexString()}`, DIFFER_COLOUR);
  assert.deepEqual([mesh.userData.a[1], mesh.userData.b[1]], ["TUF", ""]);
});

test("#5302 Clip to a boundary and Offset copy moved to viewer/importSolid.js, loaded on use (the startup bundle)", () => {
  const vm = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), is = readFileSync(new URL("../src/modules/viewer/importSolid.js", import.meta.url), "utf8");
  assert.ok(!/clipSurfaceToArea|import\("..\/lib\/offsetSurface\.js"\)/.test(vm), "no longer in ViewerModule");
  assert.match(is, /export async function makeClippedSurface\(c, s\)/);
  assert.match(is, /export async function makeOffsetSurface\(c, s\)/);
  assert.match(vm, /surfaceTool\("makeClippedSurface", s\)/);
  assert.match(vm, /if \(viewCentre\.split\) viewCentre\.split\(renderer, camera, mount, main\); else main\(\);/, "the render loop's one hook");
});

test("#5302 the section window is sent the pair: both places ViewerModule hands a section over pass `compare` on", () => {
  const vm = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.equal((vm.match(/voxelSlices, compare, surfaceTraces[^\n]*= await buildSectionPayload\(/g) || []).length, 2);
  assert.equal((vm.match(/openSectionOrSay\(\{ id[^\n]*compare \/\* #5302 \*\/,/g) || []).length, 2);
  assert.equal((vm.match(/await buildSectionPayload\(/g) || []).length, 2, "a third place would need it too");
});
