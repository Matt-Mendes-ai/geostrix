// TASKS.csv #5063 (audit 36, GS-409) — enclosedBodies dropped specks (bodies under BODY_MIN_CELLS blocks) but took closingShare from the whole
// marching-cubes mesh: an interior body plus one isolated block at the grid's corner kept the same 27 m³ body, yet its closing share went from
// 0 to over 0 (the speck's vertices sit on the grid's edge, the closing wall) and the body was labelled "artificial". The share is now taken
// over the vertices the body keeps. Synthetic grid.
import test from "node:test";
import assert from "node:assert/strict";
import { enclosedBodies } from "../src/lib/geomlBodies.js";

const N = 9;
function grid(inside) {
  const x = [], y = [], z = [], probability = [];
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    x.push(500000 + i); y.push(6500000 + j); z.push(100 + k);
    probability.push(inside(i, j, k) ? 0.9 : 0.1);
  }
  return { cell: 1, x, y, z, probability };
}
const core = (i, j, k) => i >= 3 && i <= 5 && j >= 3 && j <= 5 && k >= 3 && k <= 5;

test("an interior body is natural, with or without a discarded corner speck", () => {
  const a = enclosedBodies(grid(core), { level: 0.5 });
  const b = enclosedBodies(grid((i, j, k) => core(i, j, k) || (i === 0 && j === 0 && k === 0)), { level: 0.5 });
  assert.equal(a.closingShare, 0);
  assert.equal(b.droppedSpecks, 1, "the corner block is a speck");
  assert.ok(Math.abs(a.volumeM3 - b.volumeM3) < 1e-9, `${a.volumeM3} vs ${b.volumeM3}`);
  assert.equal(b.closingShare, 0, "the speck's wall is gone with it");
});

test("a body that reaches the grid's edge keeps its closing wall", () => {
  const edge = enclosedBodies(grid((i, j, k) => i <= 4 && j >= 2 && j <= 6 && k >= 2 && k <= 6), { level: 0.5 });
  assert.ok(edge.positions.length && edge.closingShare > 0, String(edge.closingShare));
});
