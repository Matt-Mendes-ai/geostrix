// TASKS.csv #5505 (Codex geology review) — a ray that met the edge two triangles share counted it twice, so a void was counted as rock. Made-up
// boxes: the reviewer's aligned cavity, the faces in other orders, and three nested shells.
import test from "node:test";
import assert from "node:assert/strict";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { validateSolid } from "../src/lib/meshValidate.js";

const F = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const box = (x, y, z, a, b = a, c = a) => [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].flatMap((q) => [x + q[0] * a, y + q[1] * b, z + q[2] * c]);
const inv = (f) => f.flatMap((_, i) => (i % 3 ? [] : [f[i], f[i + 2], f[i + 1]]));
const mesh = (boxes, flip) => ({ P: boxes.flat(), I: boxes.flatMap((_, k) => (flip[k] ? inv(F) : F).map((i) => i + 8 * k)) });
const volume = ({ P, I }) => computeMeshVolume({ attributes: { position: { count: P.length / 3, getX: (i) => P[3 * i], getY: (i) => P[3 * i + 1], getZ: (i) => P[3 * i + 2] } }, index: { count: I.length, getX: (i) => I[i] } }).volumeM3;
const orders = (I) => { const t = []; for (let i = 0; i < I.length; i += 3) t.push(I.slice(i, i + 3)); return [t, [...t].reverse(), [...t.slice(5), ...t.slice(0, 5)]].map((o) => o.flat()); };

test("a void whose ray meets a shared edge stays empty, in any face order", () => {
  const { P, I } = mesh([box(0, 0, 0, 20), box(2, 8.5341796875, 9.880859375, 9)], [false, true]);
  for (const o of orders(I)) {
    assert.ok(Math.abs(volume({ P, I: o }) - 7271) < 1e-6, String(volume({ P, I: o })));
    assert.equal(validateSolid(P, o).selfIntersectingPairs, 0);
  }
});

test("three nested shells", () => {
  const m = mesh([box(0, 0, 0, 30), box(5, 5, 5, 20), box(10, 10, 10, 10)], [false, true, false]);
  assert.ok(Math.abs(volume(m) - (27000 - 8000 + 1000)) < 1e-6);
  assert.equal(validateSolid(m.P, m.I).selfIntersectingPairs, 0);
});
