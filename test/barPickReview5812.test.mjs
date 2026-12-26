// TASKS.csv #5812 to #5815 (review of the changes since v0.2.44) — the strips and bars beside the holes: cut by the 3D slice with their hole, behind
// what stands in front of them, clear of a tube drawn with a pixel width, and found as before in far less time. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { pickBar, barItemAt, inFrontOfBar } from "../src/lib/viewer/barPick.js";
import { traceBarsMesh } from "../src/lib/viewer/traceBars.js";
import { BAR_PX, BAR_GAP_PX, followTube } from "../src/lib/viewer/traceBarsSize.js";

const W = 900, H = 600, rect = { left: 0, top: 0, width: W, height: H }, origin = { x: 0, y: 0, z: 0 };
const persp = (x, y, z, at = [0, 0, 0]) => { const c = new THREE.PerspectiveCamera(45, W / H, 1, 100000); c.position.set(x, y, z); c.lookAt(...at); c.updateMatrixWorld(true); return c; };
const ortho = () => { const c = new THREE.OrthographicCamera(-450, 450, 300, -300, 1, 5000); c.position.set(300, 900, 500); c.lookAt(0, 0, 0); c.updateMatrixWorld(true); return c; };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function made(n, more) {
  const mid = new Float32Array(n * 3), dir = new Float32Array(n * 3), bar = new Float32Array(n * 3), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) { d.set(rnd() - 0.5, -rnd() - 0.2, rnd() - 0.5).normalize(); mid.set([(rnd() - 0.5) * 700, (rnd() - 0.5) * 500, (rnd() - 0.5) * 700], i * 3); d.toArray(dir, i * 3); bar.set([1 + rnd() * 30, Math.floor(rnd() * 4), rnd()], i * 3); }
  return { n, mid, dir, bar, bars: [], ...more };
}
// the same placement written the long way, with three's own projection (as it was before #5815)
function plainPick(pick, camera, w, h, px, py, tol = 3) {
  const v = new THREE.Vector3(), d3 = new THREE.Vector3();
  let best = null;
  for (let i = 0; i < pick.n; i++) {
    const at = (a) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], [len, lane, f] = at(pick.bar), m = at(pick.mid), d = at(pick.dir);
    const end = (s) => { v.set(m[0] + d[0] * len * s, m[1] + d[1] * len * s, m[2] + d[2] * len * s).project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, v.z]; };
    const a = end(-0.5), b = end(0.5);
    if (a[2] > 1 || b[2] > 1 || a[2] < -1 || b[2] < -1) continue;
    d3.set(...d).transformDirection(camera.matrixWorldInverse);
    const pl = Math.hypot(d3.x, d3.y), sx = pl > 1e-3 ? d3.y / pl : 1, sy = pl > 1e-3 ? d3.x / pl : 0;
    const abx = b[0] - a[0], aby = b[1] - a[1], ab2 = abx * abx + aby * aby, rx = px - a[0], ry = py - a[1], s = rx * sx + ry * sy;
    let { width = BAR_PX, gap = BAR_GAP_PX } = pick, clearPx = 0;
    if (pick.clear > 0) {
      d3.set(...m).applyMatrix4(camera.matrixWorldInverse);
      const p = camera.projectionMatrix.elements;
      clearPx = (pick.clear * p[5] * 0.5 * h) / (p[15] === 1 ? 1 : Math.max(1e-6, -d3.z));
      ({ width, gap } = followTube(clearPx, width, gap));
    }
    const s0 = clearPx + (pick.base || 0) + gap + lane * (width + gap), s1 = s0 + Math.max(0, f) * width;
    if (s < s0 - tol || s > s1 + tol) continue;
    const ox = rx - s * sx, oy = ry - s * sy;
    let t = 0.5;
    if (ab2 < 1) { if (Math.hypot(ox, oy) > tol) continue; } else {
      t = (ox * abx + oy * aby) / ab2;
      const slack = tol / Math.sqrt(ab2);
      if (t < -slack || t > 1 + slack || Math.abs(ox * aby - oy * abx) / Math.sqrt(ab2) > tol) continue;
      t = Math.max(0, Math.min(1, t));
    }
    const depth = (a[2] + b[2]) / 2;
    if (!best || depth < best.depth) best = { i, t, depth };
  }
  return best;
}

test("#5815 the bars found are the same as before, from any side, near or far", () => {
  let found = 0, asked = 0;
  for (const camera of [persp(900, 500, 900), persp(0, 1500, 1), persp(60, 40, 90), persp(9000, 4000, 9000), ortho()]) for (const more of [{}, { width: 8, gap: 6, base: 42, clear: 1.5 }]) {
    const pick = made(1500, more);
    for (let k = 0; k < 120; k++) {
      const px = rnd() * W, py = rnd() * H, a = pickBar(pick, camera, W, H, px, py), b = plainPick(pick, camera, W, H, px, py);
      asked++;
      assert.equal(a?.i, b?.i);
      if (!a) continue;
      found++;
      assert.ok(Math.abs(a.t - b.t) < 1e-6 && Math.abs(a.depth - b.depth) < 1e-9);
    }
  }
  assert.ok(found > 200 && found < asked, `${found} of ${asked}`);
});

test("#5815 the bar loop makes nothing new per bar", () => {
  const src = fs.readFileSync(new URL("../src/lib/viewer/barPick.js", import.meta.url), "utf8"), loop = src.slice(src.indexOf("for (let i = 0, k = 0;"), src.indexOf("if (s < s0 - tol"));
  assert.ok(loop.length > 500);
  assert.doesNotMatch(loop, /=>|new |\[\s*\(|\.project\(|\.set\(/);
});

const upright = (x, z) => [{ md: 0, x, y: 100, z }, { md: 200, x, y: -100, z }];
const strips = (holes, opts) => traceBarsMesh(holes.map(([hole_id]) => ({ hole_id, from: 0, to: 200, lane: 0, f: 1, v: 1, layer: { id: "c", name: "Alteration" } })), (h) => { const p = upright(...holes.find((x) => x[0] === h).slice(1)); return { at: (md) => ({ x: p[0].x, y: 100 - md, z: p[0].z }) }; }, () => "#336699", { width: 8, gap: 6, clear: 1.5, ...opts });
const groupOf = (mesh) => { mesh.name = "custom_strips"; return { children: [mesh] }; };
const across = (camera, mesh, y = H / 2, planes) => { for (let x = 0; x < W; x++) { const it = barItemAt(groupOf(mesh), camera, rect, x, y, origin, null, null, planes); if (it) return { x, it }; } return null; };

test("#5812 the slice cuts a strip where it cuts the hole: in the drawing and under the mouse", () => {
  const mesh = strips([["DH-1", 0, 0]]), camera = persp(0, 0, 600);
  assert.equal(mesh.material.clipping, true);
  const { vertexShader: vs, fragmentShader: fsh } = mesh.material;
  assert.match(vs, /vec4 mvPosition = p;[^\n]*\n\s*#include <clipping_planes_vertex>/);
  assert.ok(vs.indexOf("clipping_planes_vertex>") < vs.indexOf("p.xyz += perp * across")); // the point on the hole, before the strip is moved aside
  assert.match(fsh, /#include <clipping_planes_pars_fragment>[\s\S]*#include <clipping_planes_fragment>/);
  const below = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)]; // keeps what is under y = 0
  const up = H / 2 - 60, down = H / 2 + 60;
  assert.ok(across(camera, mesh, up) && across(camera, mesh, down));
  assert.equal(across(camera, mesh, up, below), null);
  assert.ok(across(camera, mesh, down, below));
});

test("#5813 what stands in front of a strip comes before it; its own hole and what is behind do not", () => {
  for (const camera of [persp(0, 0, 600), (() => { const c = new THREE.OrthographicCamera(-450, 450, 300, -300, 1, 5000); c.position.set(0, 0, 600); c.updateMatrixWorld(true); return c; })()]) {
    const { it } = across(camera, strips([["DH-1", 0, 0]]));
    const hit = (z) => ({ point: new THREE.Vector3(0, 0, z) });
    assert.equal(inFrontOfBar(it, hit(100), camera, H), true);
    assert.equal(inFrontOfBar(it, hit(1.5), camera, H), false, "its own tube");
    assert.equal(inFrontOfBar(it, hit(-100), camera, H), false);
    assert.equal(inFrontOfBar(it, null, camera, H), false);
  }
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("modules/ViewerModule.jsx"), /if \(bi && !bp\.inFrontOfBar\(bi, layerHit, orthoTop\.camera\(\), rect\.height\)/);
  assert.match(read("lib/viewer/identify.js"), /items\.findIndex\(\(it\) => !inFrontOfBar\(barItem, it, camera, rect\.height\)\)/);
});

test("#5814 a strip stays clear of a tube drawn with a pixel width, and follows a change of it", () => {
  const tube = { uTubeMinPx: { value: 1.5 }, uTubeMaxPx: { value: 1e9 } }, mesh = strips([["DH-1", 0, 0]], { tube }), camera = persp(0, 0, 9000); // the tube is far under a pixel wide there
  const out = () => Math.abs(W / 2 - across(camera, mesh).x);
  const near = () => { let best = 1e9; for (let x = 0; x < W; x++) if (pickBar(mesh.userData.barPick, camera, W, H, x, H / 2, 0)) best = Math.min(best, Math.abs(x - W / 2)); return best; };
  const thin = near();
  tube.uTubeMinPx.value = 12; tube.uTubeMaxPx.value = 12; // "exactly 12 px"
  assert.ok(near() >= 12 + 2 && thin < 8, `${thin} then ${near()}`);
  assert.ok(out() > 0);
  assert.equal(mesh.material.uniforms.uTubeMinPx, tube.uTubeMinPx); // the drawing reads the same number
  assert.match(mesh.material.vertexShader, /clearPx = clamp\(uClearM \/ pxToView, uTubeMinPx, uTubeMaxPx\)/);
  assert.match(fs.readFileSync(new URL("../src/lib/viewer/useTraceBars.js", import.meta.url), "utf8"), /tube: tubeUniformsFor\("litho"\)/);
});
