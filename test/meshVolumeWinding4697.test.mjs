// TASKS.csv #4697 — computeMeshVolume took Math.abs of the whole mesh's signed sum: two separate cubes, one wound inside-out, cancelled to
// 0 m3 (a comparison said -100 % for an unchanged body), and a cube with one flipped triangle still said watertight with a wrong volume
// (0.667 m3 at the origin, 332.667 at 1000 m). Each closed component is now oriented by its own edges, and signed by containment: a
// shell inside another is a cavity whatever its winding. Synthetic geometry only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { compareSurfaceGeometry, geometryLike } from "../src/lib/surfaceVersions.js";
import { buildMeshQuery, closestPointOnMesh } from "../src/lib/meshQuery.js";
import { box, join, flipped } from "./helpers/meshBoxes.mjs";

const vol = (m) => computeMeshVolume(geometryLike(m.positions, m.indices));
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const flipOne = (m, t) => { const ix = Uint32Array.from(m.indices); [ix[3 * t + 1], ix[3 * t + 2]] = [ix[3 * t + 2], ix[3 * t + 1]]; return { ...m, indices: ix }; };

test("two separate cubes, the second wound inside-out: 2 m3, and a comparison with the outward pair says nothing changed", () => {
  const good = join(box("a", [0, 0, 0], [1, 1, 1]), box("b", [2, 0, 0], [3, 1, 1]));
  const mixed = join(box("a", [0, 0, 0], [1, 1, 1]), flipped(box("b", [2, 0, 0], [3, 1, 1])));
  near(vol(good).volumeM3, 2);
  const v = vol(mixed);
  near(v.volumeM3, 2);
  assert.equal(v.watertight, true);
  const r = compareSurfaceGeometry(good, mixed, { buildMeshQuery, closestPointOnMesh, computeMeshVolume });
  near(r.volumeDeltaM3, 0);
  near(r.volumeDeltaPct, 0);
});

test("a whole shell wound inside-out still has its volume", () => {
  near(vol(flipped(box("a", [0, 0, 0], [2, 1, 1]))).volumeM3, 2);
});

test("one flipped triangle: the face's winding is resolved from its neighbours, wherever the cube is", () => {
  for (const at of [0, 1000]) {
    const v = vol(flipOne(box("a", [at, at, at], [at + 1, at + 1, at + 1]), 2)); // a triangle of the top face
    assert.ok(v.windingConflicts > 0, "the conflict is reported");
    near(v.volumeM3, 1, 1e-6);
    assert.equal(v.watertight, true);
  }
});

test("a cavity subtracts, whichever way it is wound; a body inside the cavity adds", () => {
  const outer = box("o", [0, 0, 0], [4, 4, 4]), cavity = box("c", [1, 1, 1], [3, 3, 3]), core = box("k", [1.5, 1.5, 1.5], [2.5, 2.5, 2.5]);
  near(vol(join(outer, flipped(cavity))).volumeM3, 64 - 8, 1e-9); // wound as a cavity
  near(vol(join(outer, cavity)).volumeM3, 64 - 8, 1e-9); // wound outward: still inside the outer shell
  near(vol(join(outer, flipped(cavity), core)).volumeM3, 64 - 8 + 1, 1e-9);
});

test("two closed blocks sharing an edge, one wound inside-out: each is oriented by itself (2 m3, as #2907 with consistent winding)", () => {
  const a = box("a", [0, 0, 0], [1, 1, 1]), b = box("b", [1, 1, 0], [2, 2, 1]);
  const m = join(a, b);
  // weld b's vertices on the shared edge to a's
  const p = m.positions, ix = Uint32Array.from(m.indices);
  const key = (i) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`, first = new Map();
  for (let i = 0; i < p.length / 3; i++) if (!first.has(key(i))) first.set(key(i), i);
  for (let k = 0; k < ix.length; k++) ix[k] = first.get(key(ix[k]));
  near(vol({ positions: p, indices: ix }).volumeM3, 2, 1e-9);
  const half = Uint32Array.from(ix); for (let t = 12; t < 24; t++) [half[3 * t + 1], half[3 * t + 2]] = [half[3 * t + 2], half[3 * t + 1]];
  near(vol({ positions: p, indices: half }).volumeM3, 2, 1e-9);
});

test("a closed surface that cannot be oriented (a 6-vertex projective plane) gives no volume, and a comparison no volume change", () => {
  const positions = Float64Array.from([0, 0, 1, 0.9, 0.1, 0.3, 0.2, 0.9, 0.2, -0.8, 0.4, 0.1, -0.5, -0.7, 0.2, 0.4, -0.8, 0.3]);
  const indices = Uint32Array.from([[1, 2, 3], [1, 3, 4], [1, 4, 5], [1, 5, 6], [1, 6, 2], [2, 3, 5], [3, 4, 6], [4, 5, 2], [5, 6, 3], [6, 2, 4]].flat().map((i) => i - 1));
  const rp2 = { positions, indices }, v = vol(rp2);
  assert.equal(v.openEdgeCount, 0, "every edge in two triangles");
  assert.equal(v.watertight, false);
  assert.equal(v.volumeM3, 0);
  const cube = box("c", [0, 0, 0], [1, 1, 1]);
  const r = compareSurfaceGeometry(cube, rp2, { buildMeshQuery, closestPointOnMesh, computeMeshVolume });
  assert.equal(r.bothClosed, false);
  assert.equal(r.volumeDeltaPct, null);
});

test("an open sheet is still open, with no volume claimed", () => {
  const sheet = { positions: new Float64Array([0, 0, 0, 1, 0, 0, 1, 1, 0]), indices: new Uint32Array([0, 1, 2]) };
  const v = vol(sheet);
  assert.equal(v.watertight, false);
  assert.equal(v.openEdgeCount, 3);
});
