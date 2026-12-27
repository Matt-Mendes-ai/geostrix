// TASKS.csv #5928 — a project that holds only solids (Matt's yes, 2026-12-27): nothing gave its 3D view an origin, so a solid stood at full map coordinates in
// 32-bit numbers and a 0.4 m vein of 8,062 m3 read 10,660. The solids' own centre is the origin then, and the camera goes with it. Made-up boxes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { anchorOnBodies, drawnCorners, placeCorners, rebaseBodies } from "../src/lib/bodyCorners.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";

const NOWHERE = { x: 0, y: 0, z: 0 }, E = 458300.13, N = 6562000.27, Z = 310.4;
const read = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const IDX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
// a slab 200 x 0.4 x 100 m, its low corner at e, n, z
const slab = (e = E, n = N, z = Z) => { const v = []; for (const k of [0, 100]) for (const [i, j] of [[0, 0], [200, 0], [200, 0.4], [0, 0.4]]) v.push(e + i, n + j, z + k); return v; };
const mesh = (array) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(array, 3)); g.setIndex(IDX); return new THREE.Mesh(g); };
const volume = (m) => computeMeshVolume(m.geometry).volumeM3;
// a view with these bodies drawn at `o`; cam: { radius, target }
const view = (bodies, o, cam) => { const s = { meshes: {}, saved: {}, origin: { ...o }, placed: 0, fits: 0, rounds: 0, cam: { theta: 0.785, phi: 1.047, radius: cam?.radius ?? 600, target: new THREE.Vector3(...(cam?.target || [0, 0, 0])) } };
  bodies.forEach((w, i) => { const m = mesh(placeCorners(new Float32Array(w.length), w, o)); s.meshes[i] = m; s.saved[i] = { uuid: m.geometry.uuid, version: 0, vertices: w }; }); return s; };
const anchor = (s, opened) => anchorOnBodies({ meshes: s.meshes, saved: s.saved, origin: s.origin, cam: s.cam, opened, fit: () => { s.fits++; }, moveTo: (to) => { rebaseBodies(s.meshes, s.saved, s.origin, to); s.origin = to; } });
const lookedAt = (s) => [s.cam.target.x + s.origin.x, s.origin.y - s.cam.target.z, s.cam.target.y + s.origin.z];
const near = (a, b, tol = 0.02) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < tol, `${a} for ${b}`));

test("a solid imported into an empty project: the origin is its centre, and the picture does not move", () => {
  const w = slab(), s = view([], NOWHERE, { radius: 290, target: [E + 100, Z + 50, -(N + 0.2)] });
  s.meshes.a = mesh(drawnCorners(w, NOWHERE)); // as the importer draws it, before it is saved
  assert.ok(Math.abs(volume(s.meshes.a) / 8000 - 1) > 0.05, "the fault: " + volume(s.meshes.a));
  const before = lookedAt(s);
  assert.equal(anchor(s, true), true);
  near([s.origin.x, s.origin.y, s.origin.z], [E + 100, N + 0.2, Z + 50], 1);
  near(lookedAt(s), before); assert.equal(s.cam.radius, 290); assert.equal(s.fits, 0);
});

test("opened with a camera saved by an earlier version (full map coordinates), or by this one: it looks at the same place", () => {
  const w = slab(), at = [E + 140, N - 20, Z + 30], c = [E + 100, N + 0.2, Z + 50];
  for (const from of [NOWHERE, { x: 700000, y: 5000000, z: 100 }]) { // a fresh window, and a window that had another project's origin
    const old = view([w], from, { radius: 250, target: [at[0], at[2], -at[1]] });
    anchor(old, true); near(lookedAt(old), at, 1); assert.equal(old.fits, 0);
    const now = view([w], from, { radius: 250, target: [at[0] - c[0], at[2] - c[2], c[1] - at[1]] });
    anchor(now, true); near(lookedAt(now), at, 1); assert.equal(now.fits, 0);
  }
});

test("opened with no saved camera, or one that looks at nothing: the solids are framed", () => {
  for (const cam of [undefined, { radius: 250, target: [90000, 0, 90000] }]) { const s = view([slab()], NOWHERE, cam); anchor(s, true); assert.equal(s.fits, 1); }
});

test("the volume of a thin solid is right once the project has its origin", () => {
  for (const n of [N, 9200000.27]) { const s = view([slab(E, n)], NOWHERE); anchor(s, true); assert.ok(Math.abs(volume(s.meshes[0]) / 8000 - 1) < 1e-3, String(volume(s.meshes[0]))); }
});

test("nothing moves for an edit or a second solid close by, nor without any solid", () => {
  const s = view([slab()], NOWHERE); anchor(s, true); const o = s.origin;
  s.meshes.b = mesh(placeCorners(new Float32Array(24), slab(E + 900), o));
  assert.equal(anchor(s, false), false); assert.equal(s.origin, o);
  assert.equal(anchor(view([], NOWHERE), true), false);
  s.meshes.c = mesh(placeCorners(new Float32Array(24), slab(E + 60000), o));
  assert.equal(anchor(s, false), true, "a solid 60 km away: the centre of them all"); assert.equal(anchor(s, false), false, "and once is enough");
});

test("the 3D view asks for it only when nothing else gives an origin, and the rest of the scene follows", () => {
  const vm = read("modules/ViewerModule.jsx"), sc = read("modules/viewer/drillholeScene.js");
  assert.match(sc, /noAnchorRef\.current = !collars\.length && !anchorBbox/); assert.match(sc, /noAnchorRef\.current = false/);
  assert.match(vm, /if \(!noAnchorRef\.current \|\| buildDefer\.skip\(\)\) return;/);
  assert.match(vm, /syncImplicitOrigin\(\); buildDefer\.mark\(\);/);
});
