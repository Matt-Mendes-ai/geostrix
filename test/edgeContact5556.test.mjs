// TASKS.csv #5556 — two bodies whose edges meet exactly on each other's triangle edges passed the overlap check in some triangulations (made-up cubes)
import test from "node:test";
import assert from "node:assert/strict";
import { validateSolid } from "../src/lib/meshValidate.js";

const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
// a box with each face cut along the diagonal its bit asks for
const box = (o, s, bits, base) => {
  const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].flatMap((p) => p.map((x, d) => o[d] + s[d] * x)), i = [];
  F.forEach((f, k) => { const q = (bits >> k) & 1 ? [f[1], f[2], f[3], f[0]] : f; i.push(q[0], q[1], q[2], q[0], q[2], q[3]); });
  return { v, i: i.map((x) => x + base) };
};
const crossing = (o1, s1, o2, s2, bits) => { const a = box(o1, s1, bits & 63, 0), b = box(o2, s2, bits >> 6, 8); return validateSolid([...a.v, ...b.v], [...a.i, ...b.i]).selfIntersectingPairs > 0; };
const count = (o2, s2, W) => { let n = 0; for (let bits = 0; bits < 4096; bits++) if (crossing(W, [10, 10, 10], o2.map((x, d) => x + W[d]), s2, bits)) n++; return n; };

for (const [where, W] of [["at the origin", [0, 0, 0]], ["at world coordinates", [456789, 6234567, 1234]]]) {
  test(`two 10 m cubes 5 m apart on each axis cross in every one of the 4,096 triangulations, ${where}`, () => {
    assert.equal(count([5, 5, 5], [10, 10, 10], W), 4096);
  });
  test(`bodies that share a face, half a face, an edge or a corner, and one inside the other, stay sound, ${where}`, () => {
    for (const [o, s] of [[[10, 0, 0], [10, 10, 10]], [[10, 5, 5], [10, 10, 10]], [[10, 10, 0], [10, 10, 10]], [[10, 10, 10], [10, 10, 10]], [[2.5, 2.5, 10], [5, 5, 5]], [[2.5, 2.5, 2.5], [5, 5, 5]]]) {
      for (let bits = 0; bits < 4096; bits += 37) assert.equal(crossing(W, [10, 10, 10], o.map((x, d) => x + W[d]), s, bits), false, `${o} ${bits}`);
    }
  });
}
