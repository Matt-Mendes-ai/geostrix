// TASKS.csv #4995 (audit 32, GS-342) — the RX / matched-filter background took every step-th pixel by POSITION: in 40,000 pixels alternating
// missing and valid, a step of 2 landed only on missing ones (no background at all), the same pixels shifted by one gave 20,000, and 39,999
// valid pixels under a cap of 20,000 were all taken (step 1). It now samples among the valid pixels themselves: at most `max`, evenly spread
// over them in raster order. Made-up spectra.
import test from "node:test";
import assert from "node:assert/strict";
import { background } from "../src/lib/spectralMatch.js";

const spec = (i) => [1 + (i % 7), 2 + (i % 5), 3 + (i % 3)];
const cube = (n, missing) => Array.from({ length: n }, (_, i) => (missing(i) ? null : spec(i)));

test("an alternating mask, either way round, keeps a full background", () => {
  assert.equal(background(cube(40000, (i) => i % 2 === 0), { max: 20000 })?.n, 20000);
  assert.equal(background(cube(40000, (i) => i % 2 === 1), { max: 20000 })?.n, 20000);
  assert.equal(background(cube(40001, (i) => i % 2 === 0), { max: 20000 })?.n, 20000);
});

test("the cap holds just below and above its multiples", () => {
  for (const [n, want] of [[19999, 19999], [20000, 20000], [20001, 20000], [39999, 20000], [40001, 20000]]) {
    assert.equal(background(cube(n, () => false), { max: 20000 }).n, want, `n ${n}`);
  }
});

test("the sample is spread over the whole raster, not its start", () => {
  // a ramp: the first half dark, the second bright; a sample of the first part only would have the dark mean
  const n = 30000, px = Array.from({ length: n }, (_, i) => (i < n / 2 ? [1, 1, 1] : [3, 3, 3]).map((v, k) => v + 0.001 * ((i + k) % 3)));
  const bg = background(px, { max: 1000 });
  assert.equal(bg.n, 1000);
  assert.ok(Math.abs(bg.mean[0] - 2) < 0.01, String(bg.mean[0]));
});

test("fewer than two valid pixels is no background", () => {
  assert.equal(background(cube(10, (i) => i !== 3)), null);
});
