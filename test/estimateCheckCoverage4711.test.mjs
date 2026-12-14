// TASKS.csv #4711 — Check this estimate weighs a composite by its ASSAYED length, as the estimator does: the composite mean and the swaths gave a
// 10 m window with 10 % assayed the weight of 10 m. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { compositeMean, swath } from "../src/lib/estimateCheck.js";

const full = { x: 0, y: 0, z: 0, value: 1, length: 10, coverage: 1 };
const part = { x: 0, y: 0, z: 0, value: 10, length: 10, coverage: 0.1 };
const cells = [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 2 }];

test("the composite mean and the swaths use assayed lengths", () => {
  assert.equal(compositeMean([full, part]).toFixed(3), "1.818");
  for (const axis of ["x", "y", "z"]) assert.equal(swath(cells, cells, [full, part], axis)[0].composite.toFixed(3), "1.818", axis);
});

test("without coverage, or without a length, the weights are unchanged", () => {
  assert.equal(compositeMean([{ value: 1, length: 3 }, { value: 5, length: 1 }]), 2);
  assert.equal(compositeMean([{ value: 1 }, { value: 5 }]), 3);
});
