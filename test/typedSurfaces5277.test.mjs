// TASKS.csv #5277 (step b) — a big surface's world copy in the store (what the #52 sync-out keeps for saving, tabs and the tools) is typed arrays, not plain number arrays:
// a plain array of doubles or ints costs 8 bytes an element IN the 4 GB V8 heap, which filled with a few dozen 1M-triangle meshes; Float64Array / Uint32Array hold the same numbers
// outside it, a third smaller. The saved file must not change by a byte. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { sceneVertsToWorldFlat, TYPED_MIN_VERTICES } from "../src/lib/meshFlat.js";
import { compactSurfaces, expandSurfaces, COMPACT_MIN_VERTICES } from "../src/lib/compactSurfaces.js";

const r2 = (v) => Math.round(v * 100) / 100;
function grid(n, seed = 1) { // an n x n terrain grid in scene coordinates (x east, y up, z south), index Uint32
  const pos = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = i * 7.31 + seed; pos[k + 1] = Math.sin(i / 5 + seed) * 40 + j * 0.37; pos[k + 2] = j * 6.77; }
  let t = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], t); t += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
const origin = { x: 500000.4, y: 6100000.7, z: 12.3 };

test("the typed world copy holds exactly the numbers the plain one did", () => {
  const g = grid(60), plain = sceneVertsToWorldFlat(g, origin, r2), typed = sceneVertsToWorldFlat(g, origin, r2, true);
  assert.ok(typed.vertices instanceof Float64Array && typed.indices instanceof Uint32Array);
  assert.equal(typed.vertices.length, plain.vertices.length);
  assert.equal(typed.indices.length, plain.indices.length);
  for (let i = 0; i < plain.vertices.length; i++) assert.equal(typed.vertices[i], plain.vertices[i]);
  for (let i = 0; i < plain.indices.length; i++) assert.equal(typed.indices[i], plain.indices[i]);
});

test("a Uint32 index is shared with the geometry, not copied (12 bytes a triangle); a 16-bit or missing one is widened", () => {
  const g = grid(40);
  assert.equal(sceneVertsToWorldFlat(g, origin, r2, true).indices, g.index.array);
  const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]), 3)); h.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  const w = sceneVertsToWorldFlat(h, origin, r2, true);
  assert.ok(w.indices instanceof Uint32Array); assert.deepEqual([...w.indices], [0, 1, 2]);
  h.setIndex(null);
  assert.deepEqual([...sceneVertsToWorldFlat(h, origin, r2, true).indices], [0, 1, 2]);
});

test("the threshold is the compact format's: below it a surface stays plain and readable in the file", () => {
  assert.equal(TYPED_MIN_VERTICES, COMPACT_MIN_VERTICES);
});

const surface = (id, g, typed) => ({ id, name: id, type: "imported", ...sceneVertsToWorldFlat(g, origin, r2, typed) });

test("saving: typed and plain surfaces compact to the same bytes", () => {
  const g = grid(70, 3), a = compactSurfaces([surface("a", g, false)])[0], b = compactSurfaces([surface("a", g, true)])[0];
  assert.ok(a.compactMesh && b.compactMesh);
  assert.deepEqual(b.compactMesh, a.compactMesh);
  assert.equal(JSON.stringify(b), JSON.stringify(a));
});

test("a typed surface that cannot be compacted still serialises as number arrays (never as {\"0\":..})", () => {
  const g = grid(60); const s = surface("a", g, true); s.vertices[5] = NaN;
  const out = compactSurfaces([s])[0];
  assert.ok(Array.isArray(out.vertices) && Array.isArray(out.indices));
  assert.ok(JSON.stringify(out).startsWith('{"id":"a"'));
  assert.equal(JSON.parse(JSON.stringify(out)).indices.length, s.indices.length);
});

test("loading: a big surface expands to typed arrays with the same numbers, a small one stays plain, and saving it again re-encodes nothing", () => {
  const big = surface("big", grid(70, 5), false), small = { id: "s", name: "s", vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
  const saved = JSON.parse(JSON.stringify(compactSurfaces([big, small])));
  assert.ok(saved[0].compactMesh && !saved[0].vertices && Array.isArray(saved[1].vertices));
  const [b, s] = expandSurfaces(saved);
  assert.ok(b.vertices instanceof Float64Array && b.indices instanceof Uint32Array);
  assert.equal(b.vertices.length, big.vertices.length);
  for (let i = 0; i < big.vertices.length; i++) assert.ok(b.vertices[i] === big.vertices[i], `vertex ${i}`); // === : a rounded -0 loads as 0, as it always did
  for (let i = 0; i < big.indices.length; i++) assert.equal(b.indices[i], big.indices[i]);
  assert.ok(Array.isArray(s.vertices) && Array.isArray(s.indices));
  const again = compactSurfaces([b])[0];
  assert.deepEqual(again.compactMesh, saved[0].compactMesh);
  assert.equal(compactSurfaces([b])[0].compactMesh, again.compactMesh, "cached: the same object");
});

test("a project saved by the old plain arrays and one saved by typed arrays are the same text", () => {
  const g = grid(80, 9);
  const text = (typed) => JSON.stringify({ generatedSurfaces: compactSurfaces([surface("x", g, typed)]) });
  assert.equal(text(true), text(false));
});

test("a typed surface with no index also serialises as plain arrays", () => {
  const out = compactSurfaces([{ id: "e", vertices: new Float64Array(9000), indices: new Uint32Array(0) }])[0];
  assert.ok(Array.isArray(out.vertices) && Array.isArray(out.indices) && out.indices.length === 0);
});

test("reprojecting a typed surface keeps it typed", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/lib/projectReproject.js", import.meta.url), "utf8");
  assert.match(src, /const out = ArrayBuffer\.isView\(v\) \? new Float64Array\(v\.length\) : new Array\(v\.length\)/);
});
