// TASKS.csv #4626 (audit of 5dd0fc2) — pointsToMeshDistance searched a uniform grid in growing cube shells, enumerating each whole
// (2r+1)^3 cube for its surface cells, over empty space and cells already passed: contacts hundreds of metres from a fine mesh took
// seconds each (200 contacts 300-600 m above a 5 m, 320,000-triangle mesh: 46 s). It is now a bounding-volume tree searched nearest
// box first. These tests hold it to a brute-force reference (every triangle, the same distSqPointTriangle), maxDist included, and keep
// the distant case inside a time budget. Synthetic meshes only.
import test from "node:test";
import assert from "node:assert/strict";
import { pointsToMeshDistance, triangleTree, distSqPointTriangle } from "../src/lib/surfaceSpread.js";
import { loadGuard } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — fixed millisecond budgets scale with the machine's load

const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
// an N x N grid of spacing h over an undulating surface (two triangles a cell)
function mesh(N, h, { z0 = 0, amp = 40, x0 = 0, y0 = 0 } = {}) {
  const verts = [], faces = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) verts.push([x0 + i * h, y0 + j * h, z0 + amp * Math.sin((i * h) / 300) * Math.cos((j * h) / 250)]);
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; faces.push([a, a + 1, a + N], [a + 1, a + N + 1, a + N]); }
  return { verts, faces };
}
// the reference: every triangle, the same squared-distance function, the same maxDist rule
const brute = (points, verts, faces, maxDist = Infinity) => points.map((p) => {
  let best = Infinity;
  for (const [a, b, c] of faces) { const d = distSqPointTriangle(p, verts[a], verts[b], verts[c]); if (d < best) best = d; }
  const dist = Math.sqrt(best);
  return dist <= maxDist ? dist : Infinity;
});

test("#4626 distant contacts on a fine mesh: the same distances as every triangle, quickly", () => {
  const { verts, faces } = mesh(121, 5); // 600 m, 5 m cells, 28,800 triangles
  const r = rng(7);
  const pts = [
    ...Array.from({ length: 40 }, () => [r() * 600, r() * 600, (r() - 0.5) * 60]), // near: within the undulation
    ...Array.from({ length: 40 }, () => [r() * 600, r() * 600, 300 + r() * 400]), // far above
    ...Array.from({ length: 30 }, () => [1500 + r() * 2000, -800 + r() * 2000, -500 + r() * 1500]), // kilometres off to the side
    [300, 300, -2000], [-5000, -5000, 0], [0, 0, 0], [600, 600, 0], [5, 5, 0], // below, far corner, on corners and on an edge
  ];
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  const t0 = performance.now();
  const got = pointsToMeshDistance(pts, verts, faces);
  const ms = performance.now() - t0;
  assert.deepEqual(got, brute(pts, verts, faces), "identical, point for point");
  assert.ok(ms < lg.limit(1500), `${ms.toFixed(0)} ms for ${pts.length} points on ${faces.length} triangles`);
});

test("#4626 a small mesh at increasing distances (10 m to 50 km, straight off and diagonally): exact, and no slower far away", () => {
  const { verts, faces } = mesh(21, 5); // 100 m, 800 triangles
  const pts = [];
  for (const d of [10, 100, 1000, 10000, 50000]) pts.push([50, 50, d], [100 + d, 50, 0], [100 + d, 100 + d, d], [-d, -d, -d]);
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  const t0 = performance.now();
  const got = pointsToMeshDistance(pts, verts, faces);
  const ms = performance.now() - t0;
  assert.deepEqual(got, brute(pts, verts, faces));
  assert.ok(ms < lg.limit(200), `${ms.toFixed(0)} ms for 20 points up to 50 km away`);
});

test("#4626 maxDist: Infinity past it, the exact distance within it, as before", () => {
  const base = mesh(41, 10), other = mesh(41, 10, { z0: 12, amp: 55 });
  for (const maxDist of [5, 20, 60, Infinity]) {
    assert.deepEqual(pointsToMeshDistance(base.verts, other.verts, other.faces, { maxDist }), brute(base.verts, other.verts, other.faces, maxDist), `maxDist ${maxDist}`);
  }
  // a point exactly maxDist above a flat triangle is kept, a hair past it is not
  const flat = { verts: [[0, 0, 0], [100, 0, 0], [0, 100, 0]], faces: [[0, 1, 2]] };
  assert.deepEqual(pointsToMeshDistance([[10, 10, 25], [10, 10, 25.001]], flat.verts, flat.faces, { maxDist: 25 }), [25, Infinity]);
});

test("#4626 awkward meshes: skewed triangle sizes, one triangle, stacked duplicates, no faces, a point that is not a number", () => {
  const r = rng(11);
  // triangles from 0.01 m to 300 m, scattered (a midpoint split on a skewed spread)
  const verts = [], faces = [];
  for (let k = 0; k < 600; k++) {
    const s = 0.01 * 1.02 ** k, x = r() * 5000, y = r() * 5000, z = r() * 500;
    verts.push([x, y, z], [x + s, y, z + s / 3], [x, y + s, z - s / 2]); faces.push([3 * k, 3 * k + 1, 3 * k + 2]);
  }
  const pts = Array.from({ length: 80 }, () => [r() * 7000 - 1000, r() * 7000 - 1000, r() * 2000 - 700]);
  assert.deepEqual(pointsToMeshDistance(pts, verts, faces), brute(pts, verts, faces));
  // the same triangle ten times over: every centre equal, one leaf of ten
  const dup = { verts: [[0, 0, 0], [10, 0, 0], [0, 10, 0]], faces: Array.from({ length: 10 }, () => [0, 1, 2]) };
  assert.deepEqual(pointsToMeshDistance([[3, 3, 4], [20, 20, 0]], dup.verts, dup.faces), brute([[3, 3, 4], [20, 20, 0]], dup.verts, dup.faces));
  assert.deepEqual(pointsToMeshDistance([[1, 1, 1]], [], []), [Infinity]);
  assert.deepEqual(pointsToMeshDistance([[NaN, 0, 0]], dup.verts, dup.faces), [Infinity]);
});

test("#4626 the tree on its own: nearest gives the triangle and the squared distance, and honours a starting bound", () => {
  const { verts, faces } = mesh(31, 20);
  const tree = triangleTree(verts, faces), p = [123, 456, 300];
  const all = faces.map(([a, b, c]) => distSqPointTriangle(p, verts[a], verts[b], verts[c])), min = Math.min(...all);
  const got = tree.nearest(p);
  assert.equal(got.d2, min);
  assert.equal(all[got.f], min);
  assert.deepEqual(tree.nearest(p, min / 2, 99), { d2: min / 2, f: 99 }, "nothing closer than a bound already below the nearest");
  assert.deepEqual(tree.nearest(p, Infinity, -1, 1), { d2: Infinity, f: -1 }, "nothing within lim");
});
