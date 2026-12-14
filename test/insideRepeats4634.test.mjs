// TASKS.csv #4634 (audit of 5dd0fc2, GS-14) — the inside test counts ray crossings by parity, so a solid whose triangles are all repeated
// counts every crossing twice: a unit cube with its 12 triangles repeated stays closed (18 non-manifold edges) and a 0.1 m block at its centre
// is outside, so the grade-tonnage solid filter keeps no cells. A pair of identical triangles is also what two closed blocks sharing a face
// give, and there parity cancelling the pair is right (their union). So repeats are dropped only when cancelling them leaves the solid empty
// or open while one copy of each is closed. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { buildMeshQuery, isPointInsideMesh, isMeshClosed } from "../src/lib/meshQuery.js";
import { blocksInsideSolid } from "../src/lib/gradeTonnage.js";

// an axis-aligned box as 8 vertices and 12 outward triangles (flat arrays)
function box(x0, y0, z0, x1, y1, z1, base = 0) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { positions: v.flat(), indices: f.flat().map((i) => i + base) };
}
const cube = box(0, 0, 0, 1, 1, 1);
const reversed = (idx) => { const r = []; for (let t = 0; t < idx.length; t += 3) r.push(idx[t], idx[t + 2], idx[t + 1]); return r; };
const block = { x: 0.5, y: 0.5, z: 0.5, dx: 0.1, dy: 0.1, dz: 0.1, v: 1 };
const inside = (positions, indices, p) => isPointInsideMesh(buildMeshQuery(positions, indices), p);
const keptBoth = (positions, indices) => ["centre", "share"].map((mode) => blocksInsideSolid([block], positions, indices, { mode }).cells.length);

test("#4634 the audit's case: the unit cube's 12 triangles repeated keep the centre block inside, by centre and by share", () => {
  assert.deepEqual(keptBoth(cube.positions, cube.indices), [1, 1], "the cube as it is");
  const twice = [...cube.indices, ...cube.indices];
  const c = isMeshClosed(cube.positions, twice);
  assert.deepEqual([c.closed, c.nonManifoldEdges], [true, 18], "closed with 18 non-manifold edges, as the audit found");
  assert.deepEqual(keptBoth(cube.positions, twice), [1, 1]);
  assert.equal(inside(cube.positions, twice, { x: 1.5, y: 0.5, z: 0.5 }), false, "and outside stays outside");
});

test("#4634 repeats whatever the winding or the vertex numbers: reversed copies, copies on their own vertices, three copies", () => {
  assert.deepEqual(keptBoth(cube.positions, [...cube.indices, ...reversed(cube.indices)]), [1, 1], "a reversed copy");
  const own = box(0, 0, 0, 1, 1, 1, 8);
  assert.deepEqual(keptBoth([...cube.positions, ...own.positions], [...cube.indices, ...own.indices]), [1, 1], "a copy on vertices of its own");
  assert.deepEqual(keptBoth(cube.positions, [...cube.indices, ...cube.indices, ...cube.indices]), [1, 1], "three copies");
  const q = buildMeshQuery(cube.positions, [...cube.indices, ...cube.indices]);
  assert.deepEqual(q.repeats, { dropped: 12, sets: 12 }, "the query says what it dropped");
  assert.equal(buildMeshQuery(cube.positions, cube.indices).repeats, null);
});

test("#4634 two closed blocks sharing a face (the face twice, opposite ways) are their union, as before", () => {
  const a = box(0, 0, 0, 1, 1, 1), b = box(1, 0, 0, 2, 1, 1, 8);
  const P = [...a.positions, ...b.positions], I = [...a.indices, ...b.indices];
  for (const p of [{ x: 0.5, y: 0.5, z: 0.5 }, { x: 1.5, y: 0.5, z: 0.5 }, { x: 0.95, y: 0.4, z: 0.6 }]) assert.equal(inside(P, I, p), true, `inside at ${p.x}`);
  assert.equal(inside(P, I, { x: 2.5, y: 0.5, z: 0.5 }), false);
  assert.equal(buildMeshQuery(P, I).repeats, null, "nothing dropped");
  assert.deepEqual(["centre", "share"].map((mode) => blocksInsideSolid([{ ...block, x: 1.5 }, block], P, I, { mode }).cells.length), [2, 2]);
});

test("#4634 two closed cubes touching along an edge: each inside, nothing dropped", () => {
  const a = box(0, 0, 0, 1, 1, 1), b = box(1, 1, 0, 2, 2, 1, 8);
  const P = [...a.positions, ...b.positions], I = [...a.indices, ...b.indices];
  assert.equal(inside(P, I, { x: 0.5, y: 0.5, z: 0.5 }), true);
  assert.equal(inside(P, I, { x: 1.5, y: 1.5, z: 0.5 }), true);
  assert.equal(inside(P, I, { x: 1.5, y: 0.5, z: 0.5 }), false);
  assert.equal(buildMeshQuery(P, I).repeats, null);
});

test("#4634 an open mesh with a repeated triangle is left as it is (no inside to save)", () => {
  const open = cube.indices.slice(3); // one triangle short
  const q = buildMeshQuery(cube.positions, [...open, ...open.slice(0, 3)]);
  assert.deepEqual(q.repeats, { dropped: 0, sets: 1 }, "found, not dropped");
});
