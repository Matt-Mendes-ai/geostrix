// TASKS.csv #4313 (re-test of #3838) — the flat map view (#4262) was sized at the orbit target's depth: with the target down a hole ~60 m under the
// ground, a point read under the cursor before a drawing tool opened was ~25 m from where the same pixel clicked once it had. The flat view now
// matches the perspective one at the ground under the view centre. Synthetic cameras only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { syncOrthoTop, orthoGroundFrame, createOrthoTop } from "../src/modules/viewer/orthoTop.js";
import { collarSurfaceAt } from "../src/modules/viewer/pickGround.js";

const orbit = (o = {}) => ({ theta: 0.7, phi: 0.02, radius: 340, target: new THREE.Vector3(120, -60, -310), ...o }); // the target 60 m under the ground (y 0)
const persp = (aspect = 1.6) => { const c = new THREE.PerspectiveCamera(45, aspect, 0.1, 5e6); c.updateProjectionMatrix(); return c; };
const place = (cam, cs) => { cam.position.set(cs.target.x + cs.radius * Math.sin(cs.phi) * Math.sin(cs.theta), cs.target.y + cs.radius * Math.cos(cs.phi), cs.target.z + cs.radius * Math.sin(cs.phi) * Math.cos(cs.theta)); cam.lookAt(cs.target); cam.updateMatrixWorld(true); return cam; };
const onGround = (cam, ndc, y = 0) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), cam); return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3()); };
const PIXELS = [{ x: 0, y: 0 }, { x: -0.4, y: -0.6 }, { x: 0.25, y: 0.7 }, { x: 0.8, y: -0.5 }]; // off the view centre, as the re-test's (700,720) / (850,330)

test("a pixel shows the same ground point before the tool opens (perspective) and after (the flat view)", () => {
  const cs = orbit(), p = place(persp(), cs);
  const was = syncOrthoTop(new THREE.OrthographicCamera(), p, cs); // the target's depth, as #4262 sized it
  const now = syncOrthoTop(new THREE.OrthographicCamera(), p, cs, 0);
  let worstWas = 0, worstNow = 0;
  for (const ndc of PIXELS) {
    const a = onGround(p, ndc), b0 = onGround(was, ndc), b = onGround(now, ndc);
    worstWas = Math.max(worstWas, Math.hypot(a.x - b0.x, a.z - b0.z)); worstNow = Math.max(worstNow, Math.hypot(a.x - b.x, a.z - b.z));
  }
  assert.ok(worstWas > 15, `before: ${worstWas.toFixed(1)} m (the re-test: 24-28 m)`);
  assert.ok(worstNow < 1.5, `now: ${worstNow.toFixed(2)} m`); // the Top view's 1.15° tilt only (perspective keystone at the frame's edge)
  // a measured distance on the ground reads the same in both views (128.2 m against 154.8 m in the re-test)
  const d = (cam) => { const u = onGround(cam, PIXELS[1]), v = onGround(cam, PIXELS[2]); return Math.hypot(u.x - v.x, u.z - v.z); };
  assert.ok(Math.abs(d(now) / d(p) - 1) < 0.01 && Math.abs(d(was) / d(p) - 1) > 0.1, `${d(p)} ${d(now)} ${d(was)}`);
});

test("no ground (null), the camera under the ground, or the ground at the target: the frame of before", () => {
  const cs = orbit(), p = place(persp(), cs);
  const base = orthoGroundFrame(p, cs, null);
  assert.equal(base.cx, cs.target.x); assert.equal(base.cz, cs.target.z);
  assert.deepEqual(orthoGroundFrame(p, cs, 500), base); // above the camera: nothing to match
  const at = orthoGroundFrame(p, cs, cs.target.y);
  assert.ok(Math.abs(at.halfH - base.halfH) < 1e-6 * base.halfH && Math.abs(at.cx - cs.target.x) < 1e-9);
});

test("the controller asks for the ground on every update; the view and the collar surface give it", () => {
  const cs = { current: orbit() }, p = place(persp(), cs.current);
  let asked = 0;
  const ctl = createOrthoTop(p, cs, null, () => { asked++; return 0; });
  ctl.setTool(true);
  assert.ok(ctl.on && asked === 1);
  assert.ok(Math.abs(ctl.camera().top - orthoGroundFrame(p, cs.current, 0).halfH) < 1e-9);
  const collars = [{ x: 0, y: 0, z: 800 }, { x: 100, y: 0, z: 810 }, { x: 0, y: 100, z: 820 }, { x: 100, y: 100, z: 830 }];
  assert.ok(Number.isFinite(collarSurfaceAt(collars, 50, 50)) && Number.isNaN(collarSurfaceAt(null, 50, 50)));
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /createOrthoTop\(camera, camState, setFlatMapOn, \(cs\) => orthoGroundRef\.current\?\.\(cs\) \?\? null\)/);
  assert.match(v, /const z = terrain \? terrainGroundAt\(terrain, E, N\) : groundCollarsRef\.current \? collarSurfaceAt\(groundCollarsRef\.current, E, N\) : NaN;/);
});
