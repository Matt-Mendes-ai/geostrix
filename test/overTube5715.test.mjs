// TASKS.csv #5715 — grade markers were inside the interval tubes of their hole. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { overSpec, overFactor, overVertex, markOverTube, refreshOverTube, OVER_UNIFORMS } from "../src/lib/viewer/overTube.js";
import { assaySizeFor } from "../src/lib/viewer/assaySize.js";
import { addCompactBatch } from "../src/lib/viewer/layerBatches.js";
import { pixelTubeMaterial } from "../src/lib/viewer/tubeShader.js";
import { decideLight } from "../src/lib/viewer/lightDrawing.js";
import { overPickScale, overFactorAt } from "../src/lib/viewer/overTube.js";
import { assayLegendGroups } from "../src/lib/legendGroups.js";

// 1,000 lognormal-like made-up values per unit
const values = (scale) => Array.from({ length: 1000 }, (_, i) => scale * Math.exp(((i % 100) / 100) * 6 - 4 + (i % 7) * 0.01));
const rangeOf = (v) => { const s = [...v].sort((a, b) => a - b); return { min: s[0], p50: s[500], p90: s[900], max: s[999], n: 1000 }; };

for (const [unit, scale] of [["g/t", 1], ["%", 0.05], ["ppm", 400]]) {
  test(`${unit}: above the lowest class every marker clears the tube; the order of size by grade is kept`, () => {
    const v = values(scale), range = rangeOf(v);
    const tops = [range.p50, range.p90, range.max];
    const style = { wide: true, breaks: tops.map((max) => ({ max, color: "#000000" })) };
    for (const [breaks, lowTop] of [[style, tops[0]], [{ wide: true }, range.p50]]) {
      const { r0, rTop } = overSpec(breaks, range);
      assert.equal(r0, assaySizeFor(lowTop, range));
      for (const T of [2.2, 3.4, 5.4, 40]) {
        const sorted = [...v].sort((a, b) => a - b).map((x) => ({ x, r: assaySizeFor(x, range) }));
        const drawn = sorted.map((m) => m.r * overFactor(m.r, r0, rTop, T));
        sorted.forEach((m, i) => {
          if (m.x > lowTop && m.r > r0 + 1e-4) assert.ok(drawn[i] > T, `${m.x} ${unit} hidden in a ${T} m tube`);
          else assert.equal(drawn[i], m.r);
          if (i && m.r > sorted[i - 1].r) assert.ok(drawn[i] >= drawn[i - 1] - 1e-9);
        });
      }
      assert.equal(overFactor(rTop, r0, rTop, 0), 1); // no tube drawn: nothing changes
    }
  });
}

const tubeGeo = () => { const g = new THREE.CylinderGeometry(1, 1, 1, 6); g.translate(0, 0.5, 0); g.userData = { sharedProto: true, protoKey: "cyl6" }; return g; };
const ballGeo = () => { const g = new THREE.SphereGeometry(1, 8, 8); g.userData = { sharedProto: true, protoKey: "sph10" }; return g; };
const at = (x, s) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, 0), new THREE.Quaternion(), new THREE.Vector3(...s)).elements;

test("the tube is the widest visible interval tube; a marker is picked where it is drawn", () => {
  const scene = new THREE.Scene(), litho = new THREE.Group(), assay = new THREE.Group();
  scene.add(litho, assay);
  const tube = new THREE.Mesh(tubeGeo(), pixelTubeMaterial(new THREE.MeshBasicMaterial()));
  tube.scale.set(2.2, 10, 2.2); litho.add(tube);
  addCompactBatch(assay, ballGeo(), {}, new Float32Array(at(0, [2.1, 2.1, 2.1])), [{}], new Float32Array([1, 0, 0]));
  markOverTube(assay, { r0: 1.5, rTop: 3.8 });
  refreshOverTube(assay);
  assert.ok(Math.abs(OVER_UNIFORMS.uOverR.value - 2.2) < 1e-6);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 0, 100); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  scene.updateMatrixWorld();
  OVER_UNIFORMS.uViewportH.value = 700;
  const view = assay.children[0].userData.compact.view(0);
  const shoot = () => { const ray = new THREE.Raycaster(new THREE.Vector3(2.4, 0, 100), new THREE.Vector3(0, 0, -1)); ray.camera = camera; const hits = []; view.raycast(ray, hits); return hits; };
  const hit = shoot(); // past the true 2.1 m radius, inside the drawn one
  assert.ok(hit.length > 0);
  assert.equal(hit[0].object, view);
  litho.visible = false; refreshOverTube(assay);
  assert.equal(OVER_UNIFORMS.uOverR.value, 0);
  assert.equal(shoot().length, 0);
});

test("the shader replaces the projection and widens an along-hole marker across only", () => {
  const vs = overVertex(THREE.ShaderLib.lambert.vertexShader);
  assert.doesNotMatch(vs, /#include <project_vertex>/);
  assert.match(vs, /gsLocal\.xz \*= gsK; else gsLocal \*= gsK/);
});

test("in light drawing (a software renderer) no marker is widened: more pixels to fill", () => {
  const group = new THREE.Group();
  decideLight("SwiftShader", "on");
  try { markOverTube(group, { r0: 1.5, rTop: 3.8 }); assert.equal(group.userData.overSpec, null); } finally { decideLight("", "off"); }
  markOverTube(group, { r0: 1.5, rTop: 3.8 });
  assert.ok(group.userData.overSpec);
});

test("off (the default): no rule, no shader change, nothing per frame, picking as without it", () => {
  const range = rangeOf(values(1));
  assert.equal(overSpec(undefined, range), null);
  assert.equal(overSpec({ breaks: [{ max: 1, color: "#000000" }] }, range), null);
  const group = new THREE.Group();
  addCompactBatch(group, ballGeo(), {}, new Float32Array(at(0, [2.1, 2.1, 2.1])), [{}], new Float32Array([1, 0, 0]));
  const mesh = group.children[0], before = [mesh.onBeforeRender, mesh.material.onBeforeCompile];
  OVER_UNIFORMS.uOverR.value = 2.2; // left by a view that had it on
  markOverTube(group, overSpec({}, range));
  assert.deepEqual([mesh.onBeforeRender, mesh.material.onBeforeCompile], before);
  assert.equal(OVER_UNIFORMS.uOverR.value, 0);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  assert.equal(overPickScale(camera), null);
  assert.equal(overFactorAt(mesh, new THREE.Matrix4(), camera), 1);
});

test("the legend says width shows grade only where the wider markers are drawn", () => {
  const base = { assays: [{ values: { Au: 1 } }], assayElements: [{ symbol: "Au", unit: "g/t" }, { symbol: "Cu", unit: "%" }], assayVisible: true, assayDisplayElements: ["Au"], assayStyle: { Au: { wide: true } } };
  const label = (over) => assayLegendGroups({ ...base, widthNote: true, ...over })[0].label;
  assert.match(label(), /width = grade/);
  assert.doesNotMatch(label({ widthNote: false }), /width/);
  assert.doesNotMatch(label({ assayStyle: {} }), /width/);
  assert.doesNotMatch(label({ assayDisplayElements: ["Au", "Cu"] }), /width/);
  decideLight("SwiftShader", "on");
  try { assert.doesNotMatch(label(), /width/); } finally { decideLight("", "off"); }
});
