// TASKS.csv #6124 (Codex, v0.2.49: solids, finding 2) — a unit volume that touches itself along an edge was called closed while that edge had four faces; one that touches itself at a corner passed the solid check.
import test from "node:test";
import assert from "node:assert/strict";
import { unitShell, slabShell, meshVolume } from "../src/lib/unitVolumes.js";
import { validateSolid, isValidSolid } from "../src/lib/meshValidate.js";
import { splitPinches } from "../src/lib/pinches.js";

const shell = (ids, res, d = 10) => unitShell({ extent: res.flatMap((n) => [0, n * d]), resolution: res, ids, labels: [null, "X"] }, "X");
const near = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${m || ""} ${a} != ${b}`);

test("#6124 the audit's case: ten 10 m cells round two empty ones that meet along an edge", () => {
  const s = shell(Array.from({ length: 12 }, (_, i) => (i === 1 || i === 10 ? 1 : 2)), [2, 2, 3]), v = validateSolid(s.positions, s.indices);
  assert.deepEqual([v.openEdges, v.nonManifoldEdges, v.nonManifoldVertices, v.windingConflicts, v.selfIntersectingPairs, v.degenerateTriangles], [0, 0, 0, 0, 0, 0]);
  assert.equal(isValidSolid(v), true);
  near(meshVolume(s.positions, s.indices), 10000);
});

test("#6124 every pattern of eight cells gives a clean solid of its cells' volume", () => {
  for (let p = 1; p < 256; p++) {
    const ids = Array.from({ length: 8 }, (_, i) => ((p >> i) & 1 ? 2 : 1)), s = shell(ids, [2, 2, 2]), v = validateSolid(s.positions, s.indices);
    assert.ok(isValidSolid(v), `pattern ${ids.join("")}: ${JSON.stringify(v)}`);
    near(meshVolume(s.positions, s.indices), 1000 * ids.filter((i) => i === 2).length, ids.join(""));
  }
});

test("#6124 a vertex with two fans is not a valid solid", () => {
  // two tetrahedra on one shared vertex
  const m = { positions: Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0, 0, -1, 0, 0, 0, -1]), indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3, 0, 4, 5, 0, 6, 4, 0, 5, 6, 4, 6, 5]) };
  const v = validateSolid(m.positions, m.indices);
  assert.equal(v.nonManifoldVertices, 1); assert.equal(isValidSolid(v), false);
  const s = splitPinches(m), w = validateSolid(s.positions, s.indices);
  assert.equal(s.split, 1); assert.equal(isValidSolid(w), true); near(meshVolume(s.positions, s.indices), meshVolume(m.positions, m.indices));
});

test("#6124 random blocks, and a solid with nothing pinched is the same object", () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let r = 0; r < 12; r++) {
    const ids = Array.from({ length: 216 }, () => (rnd() < 0.5 ? 2 : 1)), s = shell(ids, [6, 6, 6]), v = validateSolid(s.positions, s.indices);
    assert.deepEqual([v.openEdges, v.nonManifoldEdges, v.nonManifoldVertices, v.windingConflicts], [0, 0, 0, 0]);
    near(meshVolume(s.positions, s.indices), 1000 * ids.filter((i) => i === 2).length);
  }
  const c = shell([2], [1, 1, 1]); assert.equal(splitPinches(c), c);
});

test("#6124 a layer that thins to nothing along a line inside it", () => {
  const nx = 5, ny = 4, top = new Float32Array(nx * ny).fill(10), base = Float32Array.from(top, (z, i) => z - Math.abs((i % nx) - 2) * 3);
  const s = slabShell({ nx, ny, xmin: 0, ymax: 40, cellX: 10, cellY: 10, tops: [top, base], zmin: -50, zmax: 50 }, 0), v = validateSolid(s.positions, s.indices);
  assert.deepEqual([v.openEdges, v.nonManifoldEdges, v.nonManifoldVertices, v.windingConflicts], [0, 0, 0, 0]);
});
