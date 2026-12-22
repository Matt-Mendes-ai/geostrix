// TASKS.csv #5320 — a small terrain held as a Float32Array ("Terrain from the model's top", "Smooth its steps") was saved as an object {"0":…}, so it came back with no list of elevations.
// It is now written as a list, and a file already saved that way is repaired when it opens (the numbers are all in it).
import test from "node:test";
import assert from "node:assert/strict";
import { compactTerrain, expandTerrain } from "../src/lib/projectFields.js";

const terrain = (elevations) => ({ nx: 3, ny: 2, bbox: [0, 0, 1, 1], elevations });
const trip = (t) => expandTerrain(JSON.parse(JSON.stringify(compactTerrain(t))));

test("a small typed terrain comes back as a list with the same values", () => {
  const back = trip(terrain(new Float32Array([1, 2.5, 3, 4, 5, 6.25])));
  assert.ok(Array.isArray(back.elevations));
  assert.deepEqual(back.elevations, [1, 2.5, 3, 4, 5, 6.25]);
});

test("a file saved with the object form is repaired on opening", () => {
  const stored = JSON.parse(JSON.stringify(terrain(new Float32Array([10, 20, 30, 40, 50, 60]))));
  assert.ok(!Array.isArray(stored.elevations), "what the old save wrote");
  const back = expandTerrain(stored);
  assert.deepEqual(back.elevations, [10, 20, 30, 40, 50, 60]);
  assert.equal(back.nx, 3);
});

test("lists, large terrains and no terrain are as before", () => {
  const t = terrain([1, 2, 3, 4, 5, 6]);
  assert.equal(compactTerrain(t), t);
  assert.equal(expandTerrain(t), t);
  assert.equal(expandTerrain(undefined), null);
  const big = terrain(new Float32Array(50000).map((_, i) => i));
  const back = trip(big);
  assert.deepEqual([back.elevations.length, back.elevations[49999]], [50000, 49999]);
});
