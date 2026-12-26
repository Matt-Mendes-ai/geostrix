// TASKS.csv #5803 — the soft shine along the interval tubes (lib/viewer/tubeShader.js): the shader text three.js really compiles, the shine lined up
// with the tube's own axis, its fade on thin tubes, and none of it in light drawing.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { pixelTubeMaterial, shineFragment } from "../src/lib/viewer/tubeShader.js";
import { setLight } from "../src/lib/viewer/lightDrawing.js";

const compile = () => {
  const m = pixelTubeMaterial(new THREE.MeshLambertMaterial());
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  m.onBeforeCompile(sh);
  return { ...sh, key: m.customProgramCacheKey() };
};

test("the shine is in three.js's own Lambert shader: its anchors still exist, before the colour is written", () => {
  const { vertexShader: v, fragmentShader: f } = compile();
  for (const src of [v, f]) { assert.match(src, /varying vec3 vShineAxis;/); assert.match(src, /varying float vShine;/); }
  assert.match(v, /vShineAxis = normalMatrix \* mat3\(gsInst\)\[1\];/); // the tube's own axis (the unit cylinder runs up +Y)
  assert.match(v, /vShine = 0\.28 \* smoothstep\(2\.0, 6\.0, gsPx \* gsW \* gsK\);/); // the radius in pixels as drawn, floor and cap included
  const at = f.indexOf("outgoingLight = mix("), out = f.indexOf("#include <opaque_fragment>"), made = f.indexOf("vec3 outgoingLight =");
  assert.ok(made > 0 && made < at && at < out);
  assert.equal(f.split("#include <opaque_fragment>").length, 2);
});

test("light drawing has no shine, and a program of its own", () => {
  const on = compile();
  setLight(true);
  try {
    const off = compile();
    assert.notEqual(off.key, on.key); // three.js reuses a program by this key: switching light drawing must not keep the other one
    assert.doesNotMatch(off.vertexShader + off.fragmentShader, /vShine/);
    assert.equal(off.fragmentShader, THREE.ShaderLib.lambert.fragmentShader);
    assert.match(off.vertexShader, /uTubeMinPx/); // the pixel floor stays (#3643)
  } finally { setLight(false); }
});

// the shader's arithmetic, on a round tube seen from +Z
const L = new THREE.Vector3(...shineFragment("#include <opaque_fragment>").match(/gsL = vec3\(([^)]+)\)/)[1].split(",").map(Number));
const brightest = (axis, aligned) => {
  const a = axis.clone().normalize(), l = aligned ? L.clone().addScaledVector(a, -L.dot(a)).normalize() : L;
  const u = new THREE.Vector3(1, 0, 0).cross(a).normalize(), w = a.clone().cross(u);
  let best = 0;
  for (let i = 0; i < 720; i++) {
    const t = (i / 720) * 2 * Math.PI, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
    if (n.z > 0) best = Math.max(best, Math.max(0, n.dot(l)) ** 30); // the side that faces the camera
  }
  return best;
};
test("a hole pointing toward or away from the camera shines as one seen from the side", () => {
  for (const axis of [new THREE.Vector3(0.1, 1, 0), new THREE.Vector3(0.5, -1, 0), new THREE.Vector3(0.3, -1, 1.2), new THREE.Vector3(0.3, -1, -1.2)]) assert.ok(brightest(axis, true) > 0.99, axis.toArray().join());
  assert.ok(brightest(new THREE.Vector3(0.3, -1, -1.2), false) < 0.1); // what a plain highlight gives there
});
