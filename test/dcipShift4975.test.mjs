// TASKS.csv #4975 — which cells count as supported does not depend on where the mesh sits
import test from "node:test";
import assert from "node:assert/strict";
import { cells3d } from "../src/lib/dcip3d.js";

// cells [x, y, z, width, support]
const result = (list, sx, sy) => ({ cells: {
  x: list.map((c) => c[0] + sx), y: list.map((c) => c[1] + sy), z: list.map((c) => c[2]), dx: list.map((c) => c[3]), dy: list.map((c) => c[3]), dz: list.map((c) => c[3]),
  support: list.map((c) => c[4]), v: list.map((_, i) => i + 1) } });
const kept = (list, sx, sy) => cells3d(result(list, sx, sy), "v", { cutoff: 0.5 }).map((c) => c.value);
const SHIFTS = [0, 5, 3.7, -2.5, 500000.25];

test("#4975 an edge-touching neighbour gets no support, wherever the mesh is", () => {
  for (const s of SHIFTS) assert.deepEqual(kept([[5, 5, 0, 10, 1], [15, 5, 10, 10, 0]], s, s), [1], `shift ${s}`);
});
test("#4975 overlapping footprints of mixed sizes still share a column", () => {
  const list = [[5, 5, 0, 10, 1], [10, 10, 15, 20, 0], [25, 5, 15, 10, 0]];
  for (const s of SHIFTS) assert.deepEqual(kept(list, s, 0), [1, 2], `shift ${s}`);
});
test("#4975 centres rounded to the millimetre do not spill into the next column", () => {
  assert.deepEqual(kept([[5.0004, 5, 0, 10, 1], [14.9996, 5, 10, 10, 0]], 7.3, 0), [1]);
});
