// TASKS.csv #5302a — two interpretations' unit blocks on one grid (lib/interpretationCompare.js). A synthetic layer cake: A without fault F2, B with F2
// dropping the east half 60 m, so the volumes that differ can be worked out by hand. Made-up units and numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { commonGrid, labelAt, compareBlocks, largestDifferences, differCells, NONE } from "../src/lib/interpretationCompare.js";

const O = { x: 500000, y: 6200000, z: -400 }; // the box's low corner: 400 x 400 x 400 m
// a block as unitBlockOf gives it: unit(x, y, z) over a box of dims cells of size cell
function mk(dims, cell, units, unit, origin = O) {
  const codes = new Uint8Array(dims[0] * dims[1] * dims[2]);
  for (let ix = 0; ix < dims[0]; ix++) for (let iy = 0; iy < dims[1]; iy++) for (let iz = 0; iz < dims[2]; iz++) {
    const u = unit(origin.x + (ix + 0.5) * cell[0], origin.y + (iy + 0.5) * cell[1], origin.z + (iz + 0.5) * cell[2]);
    codes[(ix * dims[1] + iy) * dims[2] + iz] = u ? units.indexOf(u) + 1 : 0;
  }
  return { dims, origin, cell, units, codes };
}
const cake = (drop) => (x, y, z) => { const d = x - O.x >= 200 ? drop : 0; return z > -100 - d ? "TUF" : z > -260 - d ? "AND" : "BAS"; };
const noF2 = mk([40, 40, 40], [10, 10, 10], ["TUF", "AND", "BAS"], cake(0));
const withF2 = mk([40, 40, 40], [10, 10, 10], ["TUF", "AND", "BAS"], cake(60));
const Mm3 = (v) => Math.round(v / 1e4) / 100;

test("#5302a without F2 vs with F2: the east half's two 60 m slabs differ, 9.6 of 64 Mm³ (15 %)", () => {
  const r = compareBlocks(noF2, withF2);
  assert.deepEqual(r.names, ["TUF", "AND", "BAS", NONE]);
  assert.equal(Mm3(r.totalM3), 64);
  assert.equal(Mm3(r.differM3), 9.6);
  assert.equal(r.share, 0.15);
  // rows A, columns B: AND in A where B still has TUF (60 x 200 x 400 m), BAS in A where B has AND
  assert.equal(Mm3(r.m3[1][0]), 4.8); assert.equal(Mm3(r.m3[2][1]), 4.8);
  assert.equal(r.m3[0][1], 0, "nowhere is A younger than B");
  assert.deepEqual(largestDifferences(r).map((d) => [d.a, d.b, Mm3(d.m3)]), [["AND", "TUF", 4.8], ["BAS", "AND", 4.8]]);
  assert.deepEqual(r.perUnit.map((p) => [p.unit, Mm3(p.a), Mm3(p.b), Mm3(p.diff)]), [["TUF", 16, 20.8, 4.8], ["AND", 25.6, 25.6, 0], ["BAS", 22.4, 17.6, -4.8]]);
  const cells = differCells(r);
  assert.equal(cells.centres.length / 3, 2 * 20 * 40 * 6, "two slabs of 6 cells under each of 20 x 40 columns");
  assert.ok(cells.centres.every((v, i) => i % 3 !== 0 || v >= O.x + 200), "all east of F2");
  assert.deepEqual([...new Set(cells.a.map((u, i) => `${u}/${cells.b[i]}`))].sort(), ["AND/TUF", "BAS/AND"], "the units on hover");
  assert.equal(compareBlocks(noF2, noF2).share, 0);
});

test("#5302a units are matched by name, not by block code; a unit only one has is its own row", () => {
  const reversed = mk([40, 40, 40], [10, 10, 10], ["BAS", "AND", "TUF"], cake(0));
  assert.equal(compareBlocks(noF2, reversed).share, 0, "another strat order over the same units");
  const dyke = mk([40, 40, 40], [10, 10, 10], ["TUF", "AND", "BAS", "DYK"], (x, y, z) => (x - O.x < 20 ? "DYK" : cake(0)(x, y, z)));
  const r = compareBlocks(noF2, dyke);
  assert.deepEqual(r.names, ["TUF", "AND", "BAS", "DYK", NONE]);
  assert.equal(Mm3(r.differM3), 3.2, "a 20 m wide dyke across the box (20 x 400 x 400 m)");
  assert.deepEqual(r.perUnit.find((p) => p.unit === "DYK"), { unit: "DYK", a: 0, b: 3.2e6, diff: 3.2e6 });
});

test("#5302a the common grid at the finer cell; cells above the terrain left out; B's box smaller: only what both cover counts (#6104)", () => {
  const coarse = mk([20, 20, 20], [20, 20, 20], ["TUF", "AND", "BAS"], cake(60));
  assert.deepEqual(commonGrid(coarse, noF2), { dims: [40, 40, 40], origin: O, cell: [10, 10, 10] }, "the finer cell");
  assert.equal(Mm3(compareBlocks(coarse, noF2).differM3), 9.6, "the same answer from a 20 m block");
  const capped = commonGrid(noF2, withF2, 8000);
  assert.deepEqual(capped.dims, [20, 20, 20]); assert.deepEqual(capped.cell, [20, 20, 20]);
  const r = compareBlocks(noF2, withF2, { groundAt: () => -50 });
  assert.equal(Mm3(r.totalM3), 56, "the top 50 m is above the ground");
  assert.equal(compareBlocks(noF2, withF2, { groundAt: () => NaN }).totalM3, r.totalM3 + 8e6, "no terrain there: kept");
  const west = mk([20, 40, 40], [10, 10, 10], ["TUF", "AND", "BAS"], cake(0)); // B covers only the west half
  const w = compareBlocks(noF2, west);
  assert.deepEqual([w.share, Mm3(w.totalM3), Mm3(w.onlyA), w.onlyB], [0, 32, 32, 0], "the east half is A's alone, not a difference"); assert.equal(w.m3[0][3], 0);
  assert.equal(labelAt(west, O.x + 300, O.y + 10, O.z + 10), NONE);
  assert.equal(labelAt(noF2, O.x + 5, O.y + 5, O.z + 395), "TUF");
});
