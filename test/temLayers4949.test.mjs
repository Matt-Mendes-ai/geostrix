// TASKS.csv #4949 — the inversion's layers reach the bottom depth asked for, with few layers too (the engine has the same rule: test_em1d.py).
import test from "node:test";
import assert from "node:assert/strict";
import { layerThicknesses } from "../src/lib/temInvert.js";

const sum = (a) => a.reduce((t, v) => t + v, 0);
for (const [n, first, bottom] of [[2, 3, 300], [3, 3, 300], [4, 3, 300], [3, 0.01, 2000], [20, 3, 300], [40, 0.5, 500]]) {
  test(`#4949 ${n} layers from ${first} m reach ${bottom} m`, () => {
    const t = layerThicknesses(n, first, bottom);
    assert.equal(t.length, n - 1);
    assert.ok(Math.abs(sum(t) - bottom) < 1e-6 * bottom, `${sum(t)} vs ${bottom}`);
    if (n > 2) assert.ok(Math.abs(t[0] - Math.min(first, bottom / (n - 1))) < 1e-9);
  });
}
