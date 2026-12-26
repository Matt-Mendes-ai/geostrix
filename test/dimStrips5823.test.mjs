// TASKS.csv #5823 (review of the changes since v0.2.44) — "Dim others" left the strips and bars beside the other holes at full strength. They fade with
// their holes, those of a highlighted hole stay, and everything comes back when the highlight goes. Made-up holes.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { traceBarsMesh } from "../src/lib/viewer/traceBars.js";

const ctx2d = () => ({ font: "", fillStyle: "", textBaseline: "", measureText: (t) => ({ width: String(t).length * 16 }), fillRect() {}, fillText() {}, beginPath() {}, arc() {}, fill() {} });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: ctx2d }) };
const { syncHighlight, tickHighlight, undimAll, DIM_FACTOR } = await import("../src/modules/viewer/holeHighlightScene.js");

const tube = { uTubeMinPx: { value: 1.5 }, uTubeMaxPx: { value: 1e9 } };
function scene() {
  const root = new THREE.Group(), holes = new THREE.Group(), bars = new THREE.Group(); root.name = "root"; bars.name = "trace_bars"; root.add(holes, bars);
  const ids = ["SYN-1", "SYN-2", "SYN-3"], traces = ids.map((hole_id, i) => ({ hole_id, pts: [{ md: 0, x: i * 50, y: 0, z: 0 }, { md: 100, x: i * 50, y: -100, z: 0 }] }));
  const mesh = traceBarsMesh(ids.flatMap((hole_id) => [0, 1, 2].map((k) => ({ hole_id, from: k * 10, to: k * 10 + 10, lane: 0, f: 1, v: k }))), (h) => ({ at: (md) => ({ x: ids.indexOf(h) * 50, y: -md, z: 0 }) }), (lane, b) => ["#ff0000", "#00ff00", "#0000ff"][b.v], { clear: 2, tube });
  mesh.name = "custom_strips"; bars.add(mesh);
  return { root, groups: { holes }, traces, bars, mesh };
}
const strength = (m) => m.uniforms.uOpacity.value; // what the shader draws with

test("#5823 the other holes' strips fade, the highlighted hole's stay, and all come back", () => {
  const s = scene(), m = s.mesh.material;
  let o = syncHighlight(s.root, s.groups, s.traces, ["SYN-2"], { dim: true });
  assert.equal(strength(m), DIM_FACTOR); assert.equal(m.transparent, true); assert.equal(m.depthWrite, false);
  const sub = o.userData.subs.find(([, name]) => name === "trace_bars")[0], copy = sub.children[0];
  assert.equal(copy.geometry.instanceCount, 3, "SYN-2's three strips, no other's");
  assert.equal(strength(copy.material), 1);
  assert.deepEqual([...copy.geometry.getAttribute("aMid").array], [50, -5, 0, 50, -15, 0, 50, -25, 0]);
  assert.deepEqual([...copy.geometry.getAttribute("aColour").array].map(Math.round), [1, 0, 0, 0, 1, 0, 0, 0, 1], "in their own colours");
  for (const u of ["uTubeMinPx", "uTubeMaxPx", "uViewportH"]) assert.equal(copy.material.uniforms[u], m.uniforms[u], `${u} is one with the strips': a change of the tube's width moves both`);
  s.bars.visible = false; tickHighlight(o, s.groups, new THREE.PerspectiveCamera(), 800, 600); assert.equal(sub.visible, false);
  s.bars.visible = true; tickHighlight(o, s.groups, new THREE.PerspectiveCamera(), 800, 600); assert.equal(sub.visible, true);
  o = syncHighlight(s.root, s.groups, s.traces, ["SYN-2"], { dim: false, prev: o });
  assert.equal(strength(m), 1, "Dim others off");
  o = syncHighlight(s.root, s.groups, s.traces, ["SYN-1"], { dim: true, prev: o }); assert.equal(strength(m), DIM_FACTOR);
  o = syncHighlight(s.root, s.groups, s.traces, [], { prev: o });
  assert.equal(o, null); assert.equal(strength(m), 1); assert.equal(m.transparent, false); assert.equal(m.depthWrite, true);
  undimAll();
});

test("#5823 no strips drawn, or none on the highlighted hole: the highlight works as before", () => {
  const s = scene(); s.bars.clear();
  const o = syncHighlight(s.root, s.groups, s.traces, ["SYN-2"], { dim: true });
  assert.ok(!o.userData.subs.some(([, name]) => name === "trace_bars")); syncHighlight(s.root, s.groups, s.traces, [], { prev: o });
});

test("#5823 bars made again, or taken away, are told to the highlight", () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const hook = read("lib/viewer/useTraceBars.js");
  assert.match(hook, /if \(!drawn\) \{ onBuilt\?\.\(\); return undefined; \}/);
  assert.match(hook, /g\.add\(m\); \}\n {4}\}\n {4}onBuilt\?\.\(\);\n {4}\}\)\.catch/);
  assert.match(read("modules/ViewerModule.jsx"), /useTraceBars\(\{[^\n]*onBuilt: hl\.refresh/);
});

// Found with the strips: on a project of 90,000 intervals the tubes have two materials (side and end), and the highlight stopped at "clone is not a function".
test("#5823 a batch with a material for its side and one for its ends is dimmed and copied too", () => {
  const s = scene(), mats = [new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial({ opacity: 0.8 })];
  const litho = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1), mats, 3);
  litho.userData.batchMembers = ["SYN-1", "SYN-2", "SYN-3"].map((holeId) => ({ visible: true, userData: { holeId } }));
  s.groups.litho = new THREE.Group(); s.root.add(s.groups.litho); s.groups.litho.add(litho);
  const o = syncHighlight(s.root, s.groups, s.traces, ["SYN-2"], { dim: true }), copy = o.userData.subs.find(([, name]) => name === "litho")[0].children[0];
  assert.equal(copy.count, 1);
  assert.deepEqual(copy.material.map((m) => m.opacity), [1, 0.8]);
  assert.deepEqual(mats.map((m) => +m.opacity.toFixed(4)), [DIM_FACTOR, 0.8 * DIM_FACTOR].map((x) => +x.toFixed(4)));
  syncHighlight(s.root, s.groups, s.traces, [], { prev: o });
  assert.deepEqual(mats.map((m) => m.opacity), [1, 0.8]);
});
