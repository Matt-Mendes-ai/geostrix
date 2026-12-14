// TASKS.csv #4960 — the 3D point cap holds, and thinning picks among the stations that have points. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { modelPoints } from "../src/lib/fdem.js";

const run = (conds, maxPoints) => modelPoints({ x: conds.map((_, k) => k), y: conds.map(() => 0), z: conds.map(() => 100) },
  { thick: [10, 10], condMs: conds, doi: conds.map(() => null) }, { maxPoints });
const full = [1, 2, 3], two = [1, 2, null], none = [null, null, null];

test("#4960 eligible stations between empty ones are not all thinned away", () => {
  for (const conds of [[two, none, two, none], [none, two, none, two]]) {
    const out = run(conds, 2);
    assert.equal(out.rows.length, 2);
    assert.equal(out.every, 2);
  }
});
test("#4960 uneven layer counts stay within the cap, whole stations", () => {
  const out = run([full, two, full, two, full, two, full], 8);
  assert.ok(out.rows.length > 0 && out.rows.length <= 8, String(out.rows.length));
  for (const x of new Set(out.rows.map((r) => r.x))) assert.equal(out.rows.filter((r) => r.x === x).length, x % 2 ? 2 : 3);
});
test("#4960 a cap below one station keeps the top of the first", () => {
  const out = run([full, full, full], 2);
  assert.deepEqual(out.rows.map((r) => [r.x, r.depth]), [[0, 5], [0, 15]]);
});
test("#4960 under the cap nothing is thinned", () => {
  assert.equal(run([full, full], 100).rows.length, 6);
});
