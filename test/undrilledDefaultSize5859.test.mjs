// TASKS.csv #5859 — the automatic block size was counted without the edge of one block the run adds on each side, so the tool could fail on its own size.
import test from "node:test";
import assert from "node:assert/strict";
import { defaultCellSize, undrilledBlockCount, undrilledZones } from "../src/lib/undrilledZones.js";

const LIMIT = 2_000_000;
// a closed box, as a unit's mesh
const box = (x, y, z) => ({
  positions: [0, 0, 0, x, 0, 0, x, y, 0, 0, y, 0, 0, 0, z, x, 0, z, x, y, z, 0, y, z],
  indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7],
});

test("a box that is 103 x 331 x 61 blocks at 5.18 m with its edge (2,079,673) gets a size that fits", () => {
  const { positions } = box(100.8 * 5.18, 328.8 * 5.18, 58.8 * 5.18);
  assert.equal(undrilledBlockCount(positions, 5.18), 103 * 331 * 61);
  for (const cover of [5, 8, 10, 25]) {
    const c = defaultCellSize(positions, cover);
    assert.ok(undrilledBlockCount(positions, c) <= LIMIT, `${cover} m: ${c} m is ${undrilledBlockCount(positions, c)} blocks`);
    assert.ok(cover > 8 || c < 5.6, `no coarser than it must be: ${c} m`);
  }
});

test("a thin sheet and a long, thin unit: the edge alone does not pass the limit", () => {
  for (const [x, y, z] of [[1000, 1000, 0.1], [2500, 900, 0.2], [0.5, 0.5, 5000], [3, 20000, 3]]) for (const cover of [8, 25]) {
    const { positions } = box(x, y, z), n = undrilledBlockCount(positions, defaultCellSize(positions, cover));
    assert.ok(n > 0 && n <= LIMIT, `${x} x ${y} x ${z} m, ${cover} m: ${n} blocks`);
  }
});

test("counted from the blocks' own corner when there is one", () => {
  const { positions } = box(522, 1703, 304), at = [2.5, 2.5, 2.5];
  assert.ok(undrilledBlockCount(positions, defaultCellSize(positions, 8, undefined, undefined, at), null, at) <= LIMIT);
});

test("the run with no typed size takes that size and does not fail; a typed size is used as typed", () => {
  const solid = box(100, 60, 0.1), traces = [[{ x: 10, y: 30, z: 5 }, { x: 10, y: 30, z: -5 }]], run = (cellM) => undrilledZones({ solid, traces, coverM: 8, cellM, maxCells: 20_000 });
  const auto = run(0);
  assert.equal(auto.cellM, defaultCellSize(solid.positions, 8, 300_000, 20_000));
  assert.equal(run(2.5).cellM, 2.5);
  assert.throws(() => run(0.3));
});
