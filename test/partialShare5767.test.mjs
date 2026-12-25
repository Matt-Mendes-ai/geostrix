// TASKS.csv #5767 — a partly filled block (coverage, from a file) counts for its filled share where Grade-tonnage speaks of the shell beside it, and in the gravity / magnetic response of
// a unit model; both took it whole. Made-up data. By hand: 32 blocks of 1,000 m3, one of them 40 % filled -> 31,400 m3; at 0.2 t/m3 over the rock around it, 6,280 t (whole: 32,000 and 6,400)
import test from "node:test";
import assert from "node:assert/strict";
import { shellComparison } from "../src/lib/shellCompare.js";
import { modelBody } from "../src/lib/geologyForward.js";

const cells = (value) => Array.from({ length: 32 }, (_, n) => ({ x: 5 + 10 * (n % 4), y: 5 + 10 * (Math.floor(n / 4) % 4), z: 5 + 10 * Math.floor(n / 16), dx: 10, dy: 10, dz: 10, value, ...(n === 21 ? { coverage: 0.4 } : {}) }));
const box = { v: [-1, -1, -1, 41, -1, -1, 41, 41, -1, -1, 41, -1, -1, -1, 21, 41, -1, 21, 41, 41, 21, -1, 41, 21], i: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
const shell = [{ id: "s", name: "Shell", closed: true, vertices: box.v, indices: box.i, params: { tool: "numeric grade shell", element: "Au", cutoff: 1 } }];
const mass = (b) => b.cells.reduce((a, c) => a + c[3] * c[4] * c[5] * c[6], 0);

test("the model's volume beside the shell takes a partial block by its share", () => {
  assert.equal(Math.round(shellComparison({ cells: cells(2), params: { element: "Au" } }, shell).modelM3), 31400);
});

test("so does the response of a unit model: the rest of the block is the rock around it", () => {
  const units = { cells: cells(1), colorMode: "discrete", valueLabels: { 1: "Unit A" } }, b = modelBody(units, { 1: 2.9 }, 2.7);
  assert.equal(Math.round(mass(b)), 6280);
  assert.equal(b.cells.length, 32);
});

test("a block with nothing in it is not sent; one without a share is whole", () => {
  const list = cells(1); list[0].coverage = 0; delete list[21].coverage;
  const b = modelBody({ cells: list, colorMode: "discrete", valueLabels: { 1: "Unit A" } }, { 1: 2.9 }, 2.7);
  assert.equal(b.cells.length, 31);
  assert.equal(Math.round(mass(b)), 6200);
});
