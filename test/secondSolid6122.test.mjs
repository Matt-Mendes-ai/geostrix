// TASKS.csv #6122 (Codex, v0.2.49: metal, finding 4; library only, no window does this) — blocks already cut by one solid and given to a second: the shares were multiplied and where the
// first solid lay in the block was forgotten. The same upper half twice gave 250 m3 (it is 500), the upper and then the lower half 250 (it is none).
import test from "node:test";
import assert from "node:assert/strict";
import { blocksInsideSolid } from "../src/lib/gradeTonnage.js";

const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flat();
const slab = (a, b) => [[0, 0, a], [10, 0, a], [10, 10, a], [0, 10, a], [0, 0, b], [10, 0, b], [10, 10, b], [0, 10, b]].flat(), cube = { x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 2 };
const share = (cells, a, b, indices = F) => blocksInsideSolid(cells, slab(a, b), indices, { mode: "share" }).cells;

test("#6122 a second solid on blocks the first one cut is refused, not guessed", () => {
  const upper = share([cube], 5, 10);
  assert.equal(upper[0].coverage, 0.5);
  for (const [a, b] of [[5, 10], [0, 5]]) assert.throws(() => share(upper, a, b), /already cut by a solid/);
  const open = F.slice(3), sampled = share([cube], 5, 10, open); // an open mesh is sampled: the same rule
  assert.throws(() => share(sampled, 0, 5), /already cut by a solid/);
});

test("#6122 blocks the first solid holds whole, and merged blocks with a share of their own, go through as before", () => {
  assert.equal(share(share([cube], 0, 10), 5, 10)[0].coverage, 0.5);
  assert.equal(share([{ ...cube, coverage: 0.5 }], 5, 10)[0].coverage, 0.25);
});
