// TASKS.csv #5613 — the volumes a block estimate reports: at or above the grade shell's cut-off, in the whole grid and inside the shell, and the
// share of it more than one hole spacing from every sample. Made-up blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { volumeAbove, farShare, volumeText } from "../src/lib/estimateVolumes.js";

const cells = [0, 10, 20, 30].map((x, i) => ({ x, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: [3, 1, 0.5, 2][i] }));
const columns = { n: 4, dx: 10, dy: 10, dz: 10, x: Float64Array.of(0, 10, 20, 30), y: new Float64Array(4), z: new Float64Array(4), value: Float64Array.of(3, 1, 0.5, 2) };

test("the volume at or above the cut-off, from cells or from the worker's columns, with the blocks a trim drops left out", () => {
  for (const blocks of [cells, columns]) {
    assert.equal(volumeAbove(blocks, 1), 3000);
    assert.equal(volumeAbove(blocks, 1, (x) => x < 25), 2000);
  }
  assert.equal(volumeAbove([], 1), 0);
});

test("the share more than a distance from every sample, by volume, of the blocks at or above the cut-off (all of them without one)", () => {
  const samples = [{ x: 0, y: 0, z: 0 }];
  assert.equal(farShare(cells, samples, 15, 1), 1 / 3, "3 blocks reach the cut-off; the one at 30 m is farther than 15 m");
  assert.equal(farShare(cells, samples, 15), 0.5, "no cut-off: every block");
  assert.equal(farShare(cells, samples, 30, 1), 0, "exactly one spacing away is not more than it");
  assert.equal(farShare(cells, [], 15), null); assert.equal(farShare(cells, samples, 0), null); assert.equal(farShare(cells, samples, 15, 9), null);
});

test("volumes read in Mm³ from 100,000 m³, else in m³", () => {
  assert.equal(volumeText(4123000), "4.12 Mm³");
  assert.equal(volumeText(5000), `${(5000).toLocaleString()} m³`);
});
