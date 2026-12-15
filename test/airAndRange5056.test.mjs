// TASKS.csv #5056 (audit 36, GS-402) — clipBlocks left a block above the ground before its distance test, so its outOfRange flag stayed false.
// The closed bodies and grade shells close against outOfRange and, with "cut at the topography" off, are not cut at the ground: a grid with
// every block in the air and beyond the model's range kept no block, yet drew a closed body. The two masks are now evaluated independently;
// the counts stay disjoint (air: above the ground; far: below it and out of range), so the run's note still adds up. Synthetic grid.
import test from "node:test";
import assert from "node:assert/strict";
import { clipBlocks } from "../src/lib/geomlClip.js";
import { enclosedBodies } from "../src/lib/geomlBodies.js";

const ground = () => 0;                         // flat ground at z = 0
const near = (x) => x < 50;                     // the samples reach x < 50 only

test("all four air / range combinations", () => {
  const blocks = [{ x: 10, y: 0, z: 5 }, { x: 90, y: 0, z: 5 }, { x: 10, y: 0, z: -5 }, { x: 90, y: 0, z: -5 }];
  const r = clipBlocks(blocks, { ground, near });
  assert.deepEqual(r.keep, [false, false, true, false]);
  assert.deepEqual(r.outOfRange, [false, true, false, true]);
  assert.equal(r.air, 2);
  assert.equal(r.far, 1);
  const noGround = clipBlocks(blocks, { ground: null, near });
  assert.deepEqual(noGround.keep, [true, false, true, false]);
  assert.deepEqual(noGround.outOfRange, [false, true, false, true]);
});

test("a grid all in the air and out of range draws no body, cut at the ground or not", () => {
  const n = 6, cell = 1, x = [], y = [], z = [], probability = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    x.push(100 + i * cell); y.push(j * cell); z.push(10 + k * cell);
    probability.push(i > 0 && i < n - 1 && j > 0 && j < n - 1 && k > 0 && k < n - 1 ? 0.9 : 0.1);
  }
  const b = { cell, x, y, z, probability };
  const pts = Array.from(x, (xx, i) => ({ x: xx, y: y[i], z: z[i] }));
  const r = clipBlocks(pts, { ground, near });
  assert.equal(r.keep.filter(Boolean).length, 0);
  assert.ok(r.outOfRange.every(Boolean));
  for (const groundAt of [null, ground]) {
    const body = enclosedBodies(b, { level: 0.5, dropped: r.outOfRange, groundAt });
    assert.ok(!(body.positions.length && body.closed && body.volumeM3 > 0), `groundAt ${groundAt ? "on" : "off"}: ${body.volumeM3}`);
  }
  // the control: the same grid within range does draw a body when not cut at the ground
  const inRange = clipBlocks(pts, { ground, near: () => true });
  assert.ok(enclosedBodies(b, { level: 0.5, dropped: inRange.outOfRange, groundAt: null }).volumeM3 > 0);
});
