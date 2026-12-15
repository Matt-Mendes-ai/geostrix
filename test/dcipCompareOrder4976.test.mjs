// TASKS.csv #4976 — comparing two models gives the same answer whatever order the cells come in
import test from "node:test";
import assert from "node:assert/strict";
import { compareBlockModels } from "../src/lib/dcipArray.js";

const cell = (x, value, dx = 10) => ({ x, y: 5, z: 0, dx, dy: 10, dz: 10, value });
// reference centres on the shared faces x = 10, 30, 50, …: the cell to the east owns them
const A = Array.from({ length: 30 }, (_, i) => cell(10 + 20 * i, i + 1));
const B = Array.from({ length: 30 }, (_, i) => [cell(5 + 20 * i, 30 - i), cell(15 + 20 * i, i + 1)]).flat();
const shuffled = (v) => v.map((c, i) => [(i * 37) % v.length, c]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

test("#4976 a point on a shared face has one owner in every order", () => {
  const first = compareBlockModels(A, B);
  assert.equal(first.rank, 1);
  for (const [a, b] of [[A, [...B].reverse()], [A, shuffled(B)], [[...A].reverse(), B]]) assert.deepEqual(compareBlockModels(a, b), first);
});
test("#4976 overlapping cells: the smallest is used, in every order", () => {
  const big = { x: 300, y: 5, z: 0, dx: 1000, dy: 10, dz: 10, value: 1000 };
  const small = A.map((c) => ({ ...c, dx: 4 }));
  const r = compareBlockModels(A, [big, ...small]);
  assert.equal(r.rank, 1);
  assert.deepEqual(compareBlockModels(A, [...small, big]), r);
});
test("#4976 the outer face of the last cell still matches", () => {
  const b = A.map((c) => ({ ...c, x: c.x - 5 }));
  assert.equal(compareBlockModels(A, b).n, 30);
});
