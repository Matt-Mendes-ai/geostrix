// TASKS.csv #5302 — picking while Compare splits the 3D view: a pointer in either half meets what is drawn under it in that half (the view's rays and
// projections took the whole canvas for one view, so a hover tip named another hole and a measured point was elsewhere). Synthetic objects only.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { setPicking } from "../src/modules/viewer/compareView.js";
import { viewCentre } from "../src/lib/viewCentreShare.js";
import { pickBar, barItemAt } from "../src/lib/viewer/barPick.js";

afterEach(() => setPicking(null));
const W = 801, H = 400;
const view = (camera, meshes = {}) => ({ implicitMeshesRef: { current: meshes }, voxelMeshesRef: { current: {} }, mountRef: { current: { clientWidth: W, clientHeight: H } }, orthoTopRef: { current: { camera: () => camera } } });
const persp = () => { const c = new THREE.PerspectiveCamera(45, W / H, 0.1, 5000); c.position.set(0, 0, 100); c.lookAt(0, 0, 0); c.updateMatrixWorld(true); return c; };
const ortho = () => { const c = new THREE.OrthographicCamera(-100.125, 100.125, 50, -50, 0.1, 5000); c.position.set(0, 0, 100); c.lookAt(0, 0, 0); c.updateMatrixWorld(true); return c; };
// where the split draws a point in half k: the half's own viewport and aspect, as makeSplit sets them
function drawnAt(camera, p, k) {
  const half = Math.floor(W / 2), x0 = k ? half : 0, w = k ? W - half : half, c = camera.clone();
  if (c.isPerspectiveCamera) c.aspect = w / H; else { const hw = ((c.right - c.left) * w) / W / 2; c.left = -hw; c.right = hw; }
  c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  const q = p.clone().project(c);
  return [x0 + ((q.x + 1) / 2) * w, ((1 - q.y) / 2) * H];
}
const ndc = ([x, y]) => new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1);
const ball = (name, x, y, z = 0, visible = true) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.5), new THREE.MeshBasicMaterial()); m.position.set(x, y, z); m.visible = visible; m.userData.tip = name; m.updateMatrixWorld(true); return m; };
const two = [new Map(), new Map()];

for (const [kind, make] of [["perspective", persp], ["orthographic", ortho]]) {
  test(`#5302 ${kind}: the hole drawn under the pointer is the one hit, in either half`, () => {
    const cam = make(), balls = [ball("DH-1", -15, 5), ball("DH-2", 0, 0), ball("DH-3", 12, -8)];
    setPicking(view(cam), two);
    for (const k of [0, 1]) for (const b of balls) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc(drawnAt(cam, b.position, k)), cam);
      assert.equal(rc.intersectObjects(balls, false)[0]?.object.userData.tip, b.userData.tip, `half ${k ? "B" : "A"}`);
    }
  });
}

test("#5302 a half's own surfaces only: the other side's is not hit, and one hidden in the live view but drawn in this half is", () => {
  const cam = persp(), a = ball("contact A", 0, 0, 5, true), b = ball("contact B", 0, 0, 0, false), hole = ball("DH-1", 0, 0, -5);
  setPicking(view(cam, { sa: a, sb: b }), [new Map([["sa", true], ["sb", false]]), new Map([["sa", false], ["sb", true]])]);
  const at = (k) => { const rc = new THREE.Raycaster(); rc.setFromCamera(ndc(drawnAt(cam, new THREE.Vector3(), k)), cam); return rc.intersectObjects([a, b, hole], false).filter((h) => h.object.visible !== false).map((h) => h.object.userData.tip).filter((x, i, l) => l.indexOf(x) === i); };
  assert.deepEqual(at(0), ["contact A", "DH-1"]);
  assert.deepEqual(at(1), ["contact B", "DH-1"]);
  assert.equal(b.visible, false, "the live view's own state is untouched");
});

test("#5302 Difference (one view): no shift; neither side's own surface is hit", () => {
  const cam = persp(), a = ball("contact A", 10, 0), hole = ball("DH-1", 10, 0, -5);
  setPicking(view(cam, { sa: a }), [new Map([["sa", false]])]);
  const p = new THREE.Vector3(10, 0, 0).project(cam), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(p.x, p.y), cam);
  assert.equal(rc.intersectObjects([a, hole], false)[0].object.userData.tip, "DH-1");
  assert.equal(viewCentre.fullX, undefined);
});

test("#5302 other cameras (the compass, a section) and the view after Compare closes pick as before", () => {
  const cam = persp(), other = persp(), x = new THREE.Vector2(0.4, 0.1), plain = new THREE.Raycaster();
  plain.setFromCamera(x, cam);
  const dir = plain.ray.direction.toArray();
  setPicking(view(cam), two);
  const o = new THREE.Raycaster(); o.setFromCamera(x, other);
  assert.deepEqual(o.ray.direction.toArray(), dir);
  const s = new THREE.Raycaster(); s.setFromCamera(x, cam);
  assert.notDeepEqual(s.ray.direction.toArray(), dir);
  assert.deepEqual(x.toArray(), [0.4, 0.1], "the caller's vector is not changed");
  setPicking(null);
  s.setFromCamera(x, cam);
  assert.deepEqual(s.ray.direction.toArray(), dir);
  assert.equal(viewCentre.fullX, undefined);
});

test("#5302 what is found by projection (a trace bar) is found in the half it is drawn in", () => {
  const cam = persp(), pick = { n: 1, mid: Float32Array.from([10, 0, 0]), dir: Float32Array.from([0, 1, 0]), bar: Float32Array.from([10, 0, 1]), bars: [{ hole_id: "DH-1", from: 0, to: 10, v: 3, lane: 0 }] };
  const group = { children: [{ name: "custom_bars", userData: { barPick: pick, barLanes: [{ lane: 0, layer: { name: "Synthetic" }, field: "value" }] } }] };
  const whole = new THREE.Vector3(10, 0, 0).project(cam), px = ((whole.x + 1) / 2) * W, rect = { left: 20, top: 0, width: W, height: H };
  const dx = [-8, -5, 5, 8].find((d) => pickBar(pick, cam, W, H, px + d, H / 2, 0)); // the side of the trace the bar stands on
  assert.ok(dx, "the bar is found in the whole view");
  setPicking(view(cam), two);
  for (const k of [0, 1]) {
    const [x] = drawnAt(cam, new THREE.Vector3(10, 0, 0), k);
    assert.equal(barItemAt(group, cam, rect, 20 + x + dx, H / 2, { x: 0, y: 0, z: 0 })?.hole, "DH-1", `half ${k ? "B" : "A"}`);
  }
  assert.equal(barItemAt(group, cam, rect, 20 + px + dx, H / 2, { x: 0, y: 0, z: 0 }), null, "not where the whole view would have it");
});
