// TASKS.csv #4740 — reducing a grid whose size is not a multiple of the factor left a narrower last block placed half a cell beyond
// its data. The kept cells now cover the source cells exactly. Made-up ramps.
import test from "node:test";
import assert from "node:assert/strict";
import { makeValueGrid } from "../src/lib/rasterRows.js";

const ramp = (nx, ny) => Array.from({ length: nx * ny }, (_, k) => (k % nx) + 1000 * Math.floor(k / nx));
const reduce = (nx, ny) => makeValueGrid(ramp(nx, ny), nx, ny, 0, ny - 1, 1, 1, (v) => !Number.isFinite(v));
const check = (nx, ny) => {
  const g = reduce(nx, ny);
  for (const [I, J] of [[0, 0], [g.nx - 1, 0], [0, g.ny - 1], [g.nx - 1, g.ny - 1], [g.nx >> 1, g.ny >> 1]]) {
    const x = g.x0 + I * g.dx, y = g.yTop - J * g.dy, want = x + 1000 * (ny - 1 - y);
    assert.ok(Math.abs(g.values[J * g.nx + I] - want) <= (ny > 2 ? 140 : 0.15), `${nx}x${ny} cell ${I},${J}: ${g.values[J * g.nx + I]} at ${x},${y}`);
  }
  // the cells' outer edges are the source cells' outer edges
  assert.ok(Math.abs(g.x0 - g.dx / 2 + 0.5) < 1e-9 && Math.abs(g.x0 + (g.nx - 0.5) * g.dx - (nx - 0.5)) < 1e-9);
  assert.ok(Math.abs(g.yTop + g.dy / 2 - (ny - 0.5)) < 1e-9 && Math.abs(g.yTop - (g.ny - 0.5) * g.dy + 0.5) < 1e-9);
  return g;
};

test("odd sizes: every kept value sits at its own coordinate", () => {
  const g = check(513, 2);
  assert.equal(g.nx, 257);
  assert.ok(g.x0 + (g.nx - 1) * g.dx <= 512, "no node past the data");
  check(1025, 2);
  check(2, 513);
  check(1279, 3);
});

test("a size the factor divides is the plain block mean, as before", () => {
  const g = reduce(1024, 2);
  assert.deepEqual([g.nx, g.ny, g.x0, g.dx, g.values[0], g.values[g.nx - 1]], [512, 1, 0.5, 2, 500.5, 1522.5]);
  assert.deepEqual([g.minValues[0], g.maxValues[0]], [0, 1001]);
});

test("no-data cells are left out of the mean", () => {
  const v = ramp(513, 1); v[512] = NaN;
  const g = makeValueGrid(v, 513, 1, 0, 0, 1, 1, (x) => !Number.isFinite(x));
  assert.ok(Math.abs(g.values[256] - 511) < 0.01, `${g.values[256]}`);
});
