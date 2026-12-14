// TASKS.csv #4873 (audit 24, extending GS-01 / #4628) — with 'Only blocks classed interpolated', the set members' means and metal tested the
// support alone, not the shared test (interpolated and not one-sided, #4231): two unit blocks classed interpolated, only the second one-sided,
// 9 % Cu only in the second; at 2 t/m³ and cut-off 0 the primary counted the first block only, yet the secondary CSV gave 0.18 t Cu. The members
// now count the primary's blocks (#4628's surrounded); with no Cu on the counted block the metal is blank (#4868) and the mean blank.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { setJoin, memberMeans, memberMeansByBench, memberMeanColumns, memberMetalColumns } from "../src/lib/setLimits.js";

const lat = { dx: 1, dy: 1, dz: 1, ox: 0, oy: 0, oz: 0 };
const a = { x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, support: "interpolated" };
const b = { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, support: "interpolated", oneSided: true };
const join = setJoin(lat, [{ element: "Cu", unit: "%", name: "Cu", cells: [{ x: 1.5, y: 0.5, z: 0.5, value: 9 }] }]);
const members = [{ element: "Cu", unit: "%" }];

test("interpolated only: the primary and the member count the same block, so Cu is blank, not 0.18 t", () => {
  const [row] = gradeTonnageTable([a, b], { cutoffs: [0], density: 2, unit: "%", interpolatedOnly: true });
  assert.equal(row.blocks, 1);
  assert.equal(row.tonnes, 2);
  const means = memberMeans([a, b], join, { cutoffs: [0], interpolatedOnly: true });
  assert.equal(means[0].means[0].mean, null);
  assert.equal(means[0].means[0].covered, 0);
  assert.equal(memberMeanColumns(means, [{ col: "Cu_pct", element: "Cu" }])[0].mean_Cu_pct, "");
  assert.equal(memberMetalColumns(means, members, { perBlock: false, rho: 2 })[0].Cu_t, "");
  const [bench] = memberMeansByBench([a, b], join, { cutoff: 0, benchH: 1, datum: 0, interpolatedOnly: true });
  assert.equal(bench.means[0].mean, null);
});

test("every block counted (the box off): the one-sided block's 9 % Cu counts, 0.18 t", () => {
  const means = memberMeans([a, b], join, { cutoffs: [0] });
  assert.equal(means[0].means[0].mean, 9);
  assert.equal(memberMetalColumns(means, members, { perBlock: false, rho: 2 })[0].Cu_t, 0.18);
});
