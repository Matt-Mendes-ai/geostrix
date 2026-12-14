// TASKS.csv #4923 (audit 28, GS-275) — a constant column has no correlation: twelve copies of 0.1 against twelve of 0.2 gave r = 1
// (the means' rounding left residuals that passed the exact zero-variance test). r is undefined (null, a blank CSV cell) and n is kept,
// on pearson(), on the matrix's raw and log Pearson, and a near-constant column still correlates. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { pearson, correlate, correlationMatrix } from "../src/lib/correlation.js";
import { correlationRows } from "../src/lib/analysisExports.js";

const x = Array(12).fill(0.1), y = Array(12).fill(0.2), z = Array.from({ length: 12 }, (_, i) => 1 + i);

test("pearson() of two constant decimal columns is undefined", () => {
  assert.equal(pearson(x, y), null);
  assert.equal(pearson(x, z), null);
  assert.deepEqual(correlate(x, y, "pearson"), { r: null, n: 12 });
  assert.deepEqual(correlate(x, y, "log"), { r: null, n: 12 });
});

test("the matrix keeps n and gives no r, on raw and log values, with gaps or none", () => {
  for (const method of ["pearson", "log", "spearman"]) {
    const m = correlationMatrix({ x, y, z }, ["x", "y", "z"], method);
    assert.deepEqual(m.x.y, { r: null, n: 12 }, method);
    assert.deepEqual(m.x.z, { r: null, n: 12 }, method);
    const gx = [...x, null], gy = [null, ...y];
    assert.deepEqual(correlationMatrix({ gx, gy }, ["gx", "gy"], method).gx.gy, { r: null, n: 11 }, `${method}, gapped`);
  }
  assert.equal(correlationRows(["x", "y"], correlationMatrix({ x, y }, ["x", "y"], "pearson")).rows[0].y, "");
});

test("a near-constant column still correlates", () => {
  const near = [...Array(11).fill(0.1), 0.1000001], other = [...Array(11).fill(0.2), 0.3];
  const r = correlationMatrix({ near, other }, ["near", "other"], "pearson").near.other.r;
  assert.ok(Math.abs(r - 1) < 1e-6, `r = ${r}`);
  assert.ok(Math.abs(pearson(near, other) - 1) < 1e-6);
});
