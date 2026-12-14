// TASKS.csv #4708 — a lag bin is centred on k × the lag and takes each pair once, so its half-width cannot pass half the lag: the
// control stops at 0.5 (a larger value used to be accepted and changed nothing). Both ends of the lag range.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { experimentalVariogram } from "../src/lib/variogram.js";

const pair = (h) => [{ x: 0, y: 0, z: 0, value: 1, hole_id: "A" }, { x: h, y: 0, z: 0, value: 3, hole_id: "B" }];
const counts = (h, lagTolerance) => experimentalVariogram(pair(h), { lagDistance: 10, nLags: 2, lagTolerance }).bins.map((b) => b.nPairs);

test("bins are [k - 0.5, k + 0.5) lags: from half a lag to just under the last lag and a half", () => {
  for (const tol of [0.5, 0.75, 1]) {
    assert.deepEqual(counts(4.99, tol), [0, 0], `under the first bin (${tol})`);
    assert.deepEqual(counts(5, tol), [1, 0]);
    assert.deepEqual(counts(13, tol), [1, 0]);
    assert.deepEqual(counts(24.99, tol), [0, 1]);
    assert.deepEqual(counts(25, tol), [0, 0], `past the last bin (${tol})`);
  }
  assert.deepEqual(counts(13, 0.2), [0, 0], "a narrower bin still leaves pairs out");
});

test("the control stops at 0.5", () => {
  const m = fs.readFileSync(new URL("../src/components/VariogramModal.jsx", import.meta.url), "utf8");
  assert.match(m, /max="0\.5" step="0\.05" value=\{lagTolerance\}/);
});
