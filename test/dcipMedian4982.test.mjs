// TASKS.csv #4982 — the comparison's medians are the mean of the two middle values for an even count, on the raw values
import test from "node:test";
import assert from "node:assert/strict";
import { compareBlockModels, medianRelErrorPct } from "../src/lib/dcipArray.js";

const models = (n, f) => Array.from({ length: n }, (_, i) => ({ x: 10 * i, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: f(i) }));

test("#4982 even and odd counts, on values and on logs", () => {
  for (const log of [false, true]) {
    const even = compareBlockModels(models(30, (i) => i + 1), models(30, (i) => (i < 15 ? 10 : 1000)), { log });
    assert.deepEqual([even.medianA, even.medianB], [15.5, 505], `log ${log}`);
    assert.equal(compareBlockModels(models(31, (i) => i + 1), models(31, (i) => i + 1), { log }).medianA, 16);
  }
});
test("#4982 the file's median relative error", () => {
  const p = { rho: [100, 100, 100, 100], rhoErr: [1, 2, 3, 4] };
  assert.equal(medianRelErrorPct(p, [0, 1, 2, 3]), 2.5);
  assert.equal(medianRelErrorPct(p, [0, 1, 2]), 2);
  assert.equal(medianRelErrorPct(p, []), null);
});
