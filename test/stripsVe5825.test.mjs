// TASKS.csv #5825 (review of the changes since v0.2.44) — with a vertical exaggeration the tube of a shallow hole is drawn taller, and the strip beside it
// started inside. The tube's drawn edge is worked out here from its own circle, through three's projection. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { pickBar, barItemAt, inFrontOfBar } from "../src/lib/viewer/barPick.js";
import { traceBarsMesh } from "../src/lib/viewer/traceBars.js";
import { followTube } from "../src/lib/viewer/traceBarsSize.js";
import { setVerticalExaggeration } from "../src/modules/viewer/verticalExaggeration.js";

const W = 900, H = 600, R = 2.2, rect = { left: 0, top: 0, width: W, height: H };
function view(ve, flat, pos = [0, 40, 120]) {
  const c = flat ? new THREE.OrthographicCamera(-60, 60, 40, -40, 1, 5000) : new THREE.PerspectiveCamera(45, W / H, 1, 5000);
  c.position.set(...pos); c.lookAt(0, 0, 0);
  setVerticalExaggeration(c, { current: { target: new THREE.Vector3() } }, ve);
  c.updateMatrixWorld(true);
  return c;
}
const hole = (dip) => { const a = THREE.MathUtils.degToRad(dip), d = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0); return { d, at: (md) => ({ x: d.x * (md - 10), y: d.y * (md - 10), z: 0 }) }; };
const strip = (dip) => { const h = hole(dip), m = traceBarsMesh([{ hole_id: "SYN-1", from: 0, to: 20, lane: 0, f: 1, v: "Z", layer: { id: "z", name: "Zones" } }], () => h, () => "#336699", { width: 8, gap: 6, clear: R }); m.name = "custom_strips"; return m; };
// how far the tube reaches on screen on the strip's side, in pixels from the hole's line
function tubeEdge(camera, d, side) {
  const u = new THREE.Vector3(0, 0, 1).cross(d).normalize(), w = d.clone().cross(u), v = new THREE.Vector3(), o = new THREE.Vector3().project(camera);
  let far = 0;
  for (let i = 0; i < 720; i++) {
    const t = (i / 360) * Math.PI;
    v.copy(u).multiplyScalar(R * Math.cos(t)).addScaledVector(w, R * Math.sin(t)).project(camera);
    far = Math.max(far, ((v.x - o.x) / 2 * W) * side.x + ((o.y - v.y) / 2 * H) * side.y);
  }
  return far;
}
// the first pixel of the strip, going out from the middle of the hole on either side
function stripStart(camera, mesh, d) {
  const a = new THREE.Vector3().project(camera), b = d.clone().multiplyScalar(5).project(camera), x = (b.x - a.x) * W, y = -(b.y - a.y) * H, l = Math.hypot(x, y);
  for (let s = 0; s < 300; s += 0.25) for (const k of [1, -1]) {
    const side = { x: (k * y) / l, y: (-k * x) / l }, px = (a.x + 1) / 2 * W + side.x * s, py = (1 - a.y) / 2 * H + side.y * s;
    if (pickBar(mesh.userData.barPick, camera, W, H, px, py, 0.05)) return { s, side };
  }
  return null;
}

test("#5825 the strip starts just outside the tube as drawn, at any dip and exaggeration, in both cameras", () => {
  for (const flat of [false, true]) for (const ve of [1, 2, 5, 20]) for (const dip of [2, 10, 30, 60, 88]) {
    const camera = view(ve, flat, ve > 5 ? [0, 120, 400] : undefined), { d } = hole(dip), got = stripStart(camera, strip(dip), d), what = `${flat ? "flat" : "perspective"} ${ve}x dip ${dip}`;
    assert.ok(got, what);
    const edge = tubeEdge(camera, d, got.side), { gap } = followTube(edge, 8, 6);
    assert.ok(Math.abs(got.s - edge - gap) < 1 + edge * 0.06, `${what}: strip at ${got.s.toFixed(1)} px, tube to ${edge.toFixed(1)} px`); // perspective widens the near side of a tube a little
  }
});

test("#5825 the drawing uses the same stretch as the pick", () => {
  assert.match(strip(10).material.vertexShader, /clearPx = clamp\([^;]+\) \* length\(perp \* mat3\(modelViewMatrix\)\);/);
  // GLSL's v * m is m's transpose times v: written out for one view, against the plain way
  const camera = view(5), M = new THREE.Matrix3().setFromMatrix4(camera.matrixWorldInverse), d = hole(10).d.applyMatrix3(M).normalize(), perp = d.cross(new THREE.Vector3(0, 0, 1)).setZ(0).normalize();
  const s = perp.applyMatrix3(M.clone().transpose()).length();
  assert.ok(s > 3.5 && s < 4, `a hole at 10 degrees, seen at about 41 under 5x, is ${s.toFixed(2)} times as thick across`);
});

test("#5825 a hole's own tube does not count as in front of its strip, however tall it is drawn", () => {
  const camera = view(10, false, [0, 900, 1]), mesh = strip(5); // from above: the tube's top is 10 x 2.2 m nearer
  let item = null;
  for (let y = 0; y < H && !item; y++) item = barItemAt({ children: [mesh] }, camera, rect, W / 2, y, { x: 0, y: 0, z: 0 });
  assert.ok(item);
  assert.equal(inFrontOfBar(item, { point: item.point.clone().add(new THREE.Vector3(0, R, 0)) }, camera, H), false);
  assert.equal(inFrontOfBar(item, { point: item.point.clone().add(new THREE.Vector3(0, 30, 0)) }, camera, H), true, "another hole above it does");
});
