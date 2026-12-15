// TASKS.csv #4981 — a constant model has no rank correlation and no peak; ties at the top 2 % all count
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareBlockModels } from "../src/lib/dcipArray.js";

const models = (f) => Array.from({ length: 30 }, (_, i) => ({ x: 10 * i, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: f(i) }));
const A = models((i) => i + 1);

test("#4981 constant against anything: no rank, no offset, medians still given", () => {
  for (const [a, b] of [[A, models(() => 5)], [models(() => 5), A]]) {
    const r = compareBlockModels(a, b);
    assert.deepEqual([r.rank, r.offsetM, r.n], [null, null, 30]);
    assert.ok(r.medianA > 0 && r.medianB > 0);
  }
});
test("#4981 cells tied at the top threshold are all in the peak, in either order", () => {
  const B = models((i) => (i < 10 ? 1 : 9));
  const r = compareBlockModels(A, B);
  assert.equal(r.topB.x, (10 + 29) * 10 / 2);
  assert.deepEqual(compareBlockModels(A, [...B].reverse()), r);
  assert.deepEqual(compareBlockModels([...A].reverse(), B).topB, r.topB);
});
test("#4981 the panel words it instead of printing a number", () => {
  assert.match(readFileSync(new URL("../src/components/Dcip3dArrayPanel.jsx", import.meta.url), "utf8"), /c\.rank == null \?/);
});
