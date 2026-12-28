// TASKS.csv #5928 — a restored or imported body keeps its shape when the view learns its origin. The bodies are put back before the drillhole build has set the
// origin, so full map coordinates went into 32-bit numbers (0.5 m steps at northing 6,562,000, 1 m past 8,388,608) and the rounded corners were then moved.
// Made-up veins only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { cornerNormals, drawnCorners, placeCorners, rebaseBodies, savedCorners } from "../src/lib/bodyCorners.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { pointInDomain } from "../src/lib/viewer/faultSide.js";
import { apply, applyPreview, placeAnchor, revertPreview, undo } from "../src/lib/sculptActions.js";

const NOWHERE = { x: 0, y: 0, z: 0 }, PLACES = [["N 6,562,000", 458300, 6562000], ["N 9,200,000", 612400, 9200000], ["a mine grid", 10250, 20140]];
const cm = (v) => Math.round(v * 100) / 100, read = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a closed vein 200 m long, 100 m down dip, t thick, striking east and dipping 60 degrees; corners to the centimetre, as a project file keeps them
function vein(e, n, t, nu = 20, nv = 10) {
  const dip = Math.PI / 3, v = [], idx = [], at = (s, i, j) => (s * (nu + 1) * (nv + 1)) + i * (nv + 1) + j;
  for (const s of [0, 1]) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = (i / nu) * 200 + 0.137, d = (j / nv) * 100, w = (s - 0.5) * t;
    v.push(cm(e + u), cm(n - d * Math.cos(dip) + w * Math.sin(dip) + 0.263), cm(350 - d * Math.sin(dip) - w * Math.cos(dip)));
  }
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { quad(at(0, i, j), at(0, i + 1, j), at(0, i + 1, j + 1), at(0, i, j + 1)); quad(at(1, i, j), at(1, i, j + 1), at(1, i + 1, j + 1), at(1, i + 1, j)); }
  for (let i = 0; i < nu; i++) { quad(at(0, i, 0), at(1, i, 0), at(1, i + 1, 0), at(0, i + 1, 0)); quad(at(0, i, nv), at(0, i + 1, nv), at(1, i + 1, nv), at(1, i, nv)); }
  for (let j = 0; j < nv; j++) { quad(at(0, 0, j), at(0, 0, j + 1), at(1, 0, j + 1), at(1, 0, j)); quad(at(0, nu, j), at(1, nu, j), at(1, nu, j + 1), at(0, nu, j + 1)); }
  return { vertices: v, indices: idx };
}
const body = (array, indices) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(array, 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices), 1)); g.computeVertexNormals(); return new THREE.Mesh(g); };
const volume = (m) => computeMeshVolume(m.geometry).volumeM3;
// as the 3D view restores it from the project, at the origin it has then
const restore = (s, o) => { const mesh = body(placeCorners(new Float32Array(s.vertices.length), s.vertices, o), s.indices); return { mesh, saved: { uuid: mesh.geometry.uuid, version: 0, vertices: s.vertices, indices: s.indices } }; };
const worst = (mesh, o, world) => { const w = savedCorners({ uuid: "", index: mesh.geometry.index, attributes: { position: { array: mesh.geometry.attributes.position.array.slice(), count: world.length / 3, itemSize: 3, version: 0 } } }, o).vertices; let d = 0; for (let i = 0; i < world.length; i++) d = Math.max(d, Math.abs(w[i] - world[i])); return d; };

for (const [where, e, n] of PLACES) test(`a 0.4 m vein at ${where} has the same volume after the view learns its origin`, () => {
  const s = vein(e, n, 0.4), o = { x: e + 60.4, y: n - 31.7, z: 402.3 }, right = volume(restore(s, o).mesh), { mesh, saved } = restore(s, NOWHERE);
  assert.ok(right > 7000 && right < 9000, String(right));
  rebaseBodies({ v: mesh }, { v: saved }, NOWHERE, o);
  assert.ok(Math.abs(volume(mesh) / right - 1) < 1e-4, `${volume(mesh)} for ${right}`);
  assert.ok(worst(mesh, o, s.vertices) < 0.011, "every corner within the centimetre it was saved to");
});

test("the origin moves again later (new holes, another area): still the saved shape, there and back", () => {
  const s = vein(458300, 6562000, 0.4), A = { x: 458360, y: 6561970, z: 400 }, B = { x: 458400, y: 6562010, z: 398 }, { mesh, saved } = restore(s, NOWHERE), right = volume(restore(s, A).mesh);
  let at = NOWHERE;
  for (const to of [A, B, NOWHERE, B, A]) { rebaseBodies({ v: mesh }, { v: saved }, at, to); at = to; if (to !== NOWHERE) assert.ok(Math.abs(volume(mesh) / right - 1) < 2e-4, `${volume(mesh)} for ${right}`); }
});

test("a solid imported before there is an origin is saved, and later drawn, with the file's corners", () => {
  const s = vein(612400, 9200000, 0.4), o = { x: 612460, y: 9199970, z: 400 }, mesh = body(drawnCorners(Float64Array.from(s.vertices), NOWHERE), s.indices), saved = savedCorners(mesh.geometry, NOWHERE);
  assert.deepEqual(Array.from(saved.vertices), s.vertices);
  rebaseBodies({ v: mesh }, { v: saved }, NOWHERE, o);
  assert.ok(worst(mesh, o, s.vertices) < 0.011);
  // the holes land in the same step as the solid: nothing is saved yet when the origin arrives
  const early = body(drawnCorners(Float64Array.from(s.vertices), NOWHERE), s.indices);
  rebaseBodies({ v: early }, {}, NOWHERE, o);
  assert.ok(worst(early, o, s.vertices) < 0.011);
  assert.deepEqual(Array.from(savedCorners(early.geometry, o).vertices), s.vertices);
});

test("an edit in place is never undone by the saved corners", () => {
  const s = vein(458300, 6562000, 2), A = { x: 458360, y: 6561970, z: 400 }, { mesh, saved } = restore(s, A), pos = mesh.geometry.attributes.position;
  pos.array[1] += 5; pos.needsUpdate = true; // a brush, not saved yet
  rebaseBodies({ v: mesh }, { v: saved }, A, { x: 478360, y: 6561970, z: 400 });
  assert.ok(Math.abs(pos.array[1] + 400 - (s.vertices[2] + 5)) < 0.01);
  // the entry of another geometry (a rebuilt body) is not used either
  const other = restore(vein(458300, 6562000, 5), A).mesh, v0 = volume(other);
  rebaseBodies({ v: other }, { v: saved }, A, NOWHERE); rebaseBodies({ v: other }, { v: saved }, NOWHERE, A);
  assert.ok(volume(other) > v0 * 0.7);
});

test("a small move shifts a body made in this session as before: no rounding to the centimetre", () => {
  const o = { x: 458360, y: 6561970, z: 400 }, a = Float32Array.from([0.123456, 1.5, 2.25, 10.0321, 1.5, 2.25, 0.123456, 9.5, 2.25]), mesh = body(a, [0, 1, 2]), saved = savedCorners(mesh.geometry, o);
  rebaseBodies({ v: mesh }, { v: saved }, o, { x: 458361, y: 6561970, z: 400 });
  assert.ok(Math.abs(a[0] + 1 - 0.123456) < 1e-6);
});

test("the normals come from the saved corners: the ones three.js works out at the right origin", () => {
  const s = vein(612400, 9200000, 0.4), want = restore(s, { x: 612460, y: 9199970, z: 400 }).mesh.geometry.attributes.normal.array, got = cornerNormals(s.vertices, s.indices);
  assert.equal(got.length, want.length);
  for (let i = 0; i < want.length; i++) assert.ok(Math.abs(got[i] - want[i]) < 1e-3, `${i}: ${got[i]} for ${want[i]}`);
});

test("the simplified drawing copy moves with its body", () => {
  const s = vein(458300, 6562000, 2), o = { x: 458360, y: 6561970, z: 400 }, { mesh, saved } = restore(s, NOWHERE), child = new THREE.Mesh(new THREE.BufferGeometry());
  mesh.geometry.computeBoundingSphere(); child.geometry.boundingSphere = mesh.geometry.boundingSphere.clone(); mesh.userData.lod = { child };
  rebaseBodies({ v: mesh }, { v: saved }, NOWHERE, o);
  assert.ok(child.geometry.boundingSphere.center.length() < 500, "culled by where it was, it would not be drawn");
});

test("the side of a fault is asked of the fault where it is now", () => {
  const A = { x: 458360, y: 6561970, z: 400 }, B = { x: 461360, y: 6561970, z: 400 }, w = [], idx = [], N = 40; // a folded, upright fault: the side depends on the nearest triangle
  for (let i = 0; i <= N; i++) for (const z of [0, 800]) w.push(458400 + 150 * Math.sin(i / 3), 6561000 + i * 50, z);
  for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
  const { mesh, saved } = restore({ vertices: w, indices: idx }, A), at = [];
  for (let i = 0; i < 400; i++) at.push([458200 + ((i * 37) % 400), 6561030 + (i * 49) % 1900]);
  const inside = ([e, n], o) => pointInDomain({ x: e - o.x, y: 0, z: o.y - n }, { constraints: [{ faultId: "f", side: 1 }] }, { f: mesh }), before = at.map((p) => inside(p, A));
  assert.ok(before.includes(true) && before.includes(false));
  rebaseBodies({ f: mesh }, { f: saved }, A, B);
  assert.deepEqual(at.map((p) => inside(p, B)), before);
});

// ---- sculpt: what it keeps to put back is in the coordinates of the origin it was kept at
const stage = (mesh, origin) => { const said = [], c = { targetId: "v", radius: 30, offset: 0, axis: "vertical", surfaces: [{ id: "v" }], meshesRef: { current: { v: mesh } }, groupRef: { current: new THREE.Group() }, originRef: { current: origin }, anchorRef: { current: null }, historyRef: { current: {} }, markerRef: { current: null }, notify: (n) => said.push(n) };
  for (const k of ["setTargetId", "setRadiusState", "setOffsetState", "setAxisState", "setAnchorInfo", "setHistoryDepth", "setImplicitSurfaces", "onGeometryEdited"]) c[k] = () => {}; return c; };
test("sculpt: undo and a preview taken back after the origin moved leave the body whole", () => {
  const s = vein(458300, 6562000, 5), A = { x: 458360, y: 6561970, z: 400 }, B = { x: 459360, y: 6561470, z: 390 }, { mesh, saved } = restore(s, A), c = stage(mesh, A), centre = () => ({ x: s.vertices[0] - c.originRef.current.x, y: s.vertices[2] - c.originRef.current.z, z: c.originRef.current.y - s.vertices[1] });
  const move = (from, to) => { rebaseBodies({ v: mesh }, { v: saved }, from, to); c.originRef.current = to; };
  placeAnchor(c, "v", centre(), 30); applyPreview(c, c.anchorRef.current, 4, "vertical"); c.offset = 4; apply(c);
  assert.ok(worst(mesh, A, s.vertices) > 3, "sculpted");
  move(A, B);
  assert.ok(worst(mesh, B, s.vertices) > 3 && worst(mesh, B, s.vertices) < 5, "the edit is kept");
  undo(c, "v");
  assert.ok(worst(mesh, B, s.vertices) < 0.011, `undone: ${worst(mesh, B, s.vertices)}`);
  placeAnchor(c, "v", centre(), 30); applyPreview(c, c.anchorRef.current, 4, "vertical");
  move(B, A); revertPreview(c);
  assert.ok(worst(mesh, A, s.vertices) < 0.011, `taken back: ${worst(mesh, A, s.vertices)}`);
});

test("the 3D view and the importers use it, and the open card is worked out again", () => {
  const vm = read("modules/ViewerModule.jsx"), imp = read("modules/viewer/importSolid.js");
  assert.match(vm, /rebaseBodies\(/); assert.match(vm, /savedCorners\(geo, o\)/); assert.match(vm, /cornerNormals\(verts, idx\)/);
  assert.match(vm, /\}, \[expandedSurfaceId, implicitSurfaces, bodiesPlaced\]\);/);
  assert.match(vm, /!live\.has\(id\) && !surfaceGrave\.current\.has\(id\)/, "a removed body kept for Undo keeps its saved corners");
  assert.equal((imp.match(/drawnCorners\(/g) || []).length, 5);
  assert.doesNotMatch(imp + vm, /scene\[i \+ 2\] = o\.y - (?!allV)/, "no body is placed by hand (allV: a contact taken down needs the terrain, so its origin is known)");
});
