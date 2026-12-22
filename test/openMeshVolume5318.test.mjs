// TASKS.csv #5318 (numbers review, finding 7) — an open mesh has no volume computeMeshVolume can vouch for. It returned a sum taken part by
// part about each part's own vertex, which is meaningless unless every part is closed (16 to 67 % low on clipped and combined solids). Now 0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { solidBoolean } from "../src/lib/solidBoolean.js";

const geometry = (positions, indices) => ({
  attributes: { position: { count: positions.length / 3, getX: (k) => positions[3 * k], getY: (k) => positions[3 * k + 1], getZ: (k) => positions[3 * k + 2] } },
  index: { count: indices.length, getX: (k) => indices[k] },
});
function box(x, y, z, dx, dy, dz) {
  const p = [];
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.push(x + i * dx, y + j * dy, z + k * dz);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return { positions: Float64Array.from(p), indices: Uint32Array.from(q.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) };
}

test("a closed box far from the origin still measures", () => {
  const b = box(512000, 6123000, -300, 100, 80, 60);
  const v = computeMeshVolume(geometry(b.positions, b.indices));
  assert.equal(v.watertight, true);
  assert.ok(Math.abs(v.volumeM3 - 480000) < 1e-3, String(v.volumeM3));
});

test("a box with a face missing gives no volume, and says it is open", () => {
  const b = box(512000, 6123000, -300, 100, 80, 60);
  const v = computeMeshVolume(geometry(b.positions, b.indices.slice(0, -6)));
  assert.equal(v.watertight, false);
  assert.ok(v.openEdgeCount > 0);
  assert.equal(v.volumeM3, 0);
});

test("the intersection of two boxes, whose seam edges do not match up, gives no volume rather than a wrong one", () => {
  const a = box(512000, 6123000, -300, 100, 80, 60), c = box(512033.3, 6123021.7, -282.9, 100, 80, 60);
  const r = solidBoolean(a, c, "intersection");
  const v = computeMeshVolume(geometry(r.positions, r.indices));
  assert.equal(v.watertight, false);
  assert.equal(v.volumeM3, 0);
});
