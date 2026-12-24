// TASKS.csv #5640 — a scattered block model is drawn as instanced boxes when its face mesh would pass the byte budget. Made-up blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { rectilinearGrid, buildExposedFaces, FACE_BYTES, BOX_BYTES, FACE_BUDGET_BYTES } from "../src/lib/voxelFaces.js";

const block = (n, keep) => {
  const out = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (keep(i, j, k)) out.push({ x: i * 10, y: j * 10, z: k * 10, dx: 10, dy: 10, dz: 10, value: 1 });
  return out;
};
const faces = (cells, opts) => buildExposedFaces(cells, rectilinearGrid(cells), { x: 0, y: 0, z: 0 }, () => [10, 20, 30], opts);

test("the bytes of a face and of a box are what the mesh and the instances hold", () => {
  const m = faces(block(2, () => true));
  assert.equal((m.positions.byteLength + m.normals.byteLength + m.colors.byteLength + m.indices.byteLength) / m.faces, FACE_BYTES);
  assert.equal(BOX_BYTES, 16 * 4 + 3 * 4);
});

test("a chequerboard over the budget is left to boxes; a solid of the same size stays a mesh", () => {
  const scattered = block(48, (i, j, k) => (i + j + k) % 2 === 0), solid = block(48, () => true);
  assert.ok(faces(scattered), "no budget asked: as before");
  assert.equal(faces(scattered, { maxBytes: FACE_BUDGET_BYTES }), null);
  assert.ok(faces(solid, { maxBytes: FACE_BUDGET_BYTES }).faces === 6 * 48 * 48);
});

test("over the budget but lighter than boxes: still a mesh", () => {
  assert.ok(faces(block(20, () => true), { maxBytes: 1000 }), "2,400 faces are lighter than 8,000 boxes");
});
