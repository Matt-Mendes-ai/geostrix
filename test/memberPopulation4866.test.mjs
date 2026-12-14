// TASKS.csv #4866 (audit 24, GS-219) — a set member's mean could come wholly from blocks the row leaves out: two 1 m³ blocks at 1 ppm on one
// bench, only A with a density (2), only B with Cu (9 %). The row's tonnes are A's, yet the Cu mean read 9 % (B's, by volume) beside 0 %
// covered: the member fell back to volume whenever its own tonnage weight was 0. The row decides the weighting: by tonnes when the row has
// any, and then no mean (a blank CSV cell) when no block with a density has the member; by volume only when the whole row is volume-only.
import test from "node:test";
import assert from "node:assert/strict";
import { setJoin, memberMeans, memberMeansByBench, memberMeanColumns } from "../src/lib/setLimits.js";

const lat = { dx: 1, dy: 1, dz: 1, ox: 0, oy: 0, oz: 0 };
const A = { x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 }, B = { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 };
const join = (cells) => setJoin(lat, [{ element: "Cu", unit: "%", name: "Cu", cells }]);
const densA = (c) => (c.x < 1 ? 2 : null);

test("the row has tonnes (A) but only the excluded block (B) has Cu: no mean, 0 % covered, a blank CSV cell", () => {
  const j = join([{ x: 1.5, y: 0.5, z: 0.5, value: 9 }]);
  const [r] = memberMeans([A, B], j, { cutoffs: [0], densityOf: densA });
  assert.equal(r.means[0].mean, null);
  assert.equal(r.means[0].covered, 0);
  const [csv] = memberMeanColumns([r], [{ col: "Cu_pct", element: "Cu" }]);
  assert.equal(csv.mean_Cu_pct, "");
  const [bench] = memberMeansByBench([A, B], j, { cutoff: 0, benchH: 1, datum: 0, densityOf: densA });
  assert.equal(bench.means[0].mean, null);
  assert.equal(bench.means[0].covered, 0);
});

test("the counted block has Cu: its value, tonnage-weighted, whatever the excluded block holds", () => {
  const j = join([{ x: 0.5, y: 0.5, z: 0.5, value: 3 }, { x: 1.5, y: 0.5, z: 0.5, value: 9 }]);
  const [r] = memberMeans([A, B], j, { cutoffs: [0], densityOf: densA });
  assert.equal(r.means[0].mean, 3);
  const [bench] = memberMeansByBench([A, B], j, { cutoff: 0, benchH: 1, datum: 0, densityOf: densA });
  assert.equal(bench.means[0].mean, 3);
});

test("a measured 0 % Cu in the counted block is a mean of 0, not a blank", () => {
  const j = join([{ x: 0.5, y: 0.5, z: 0.5, value: 0 }, { x: 1.5, y: 0.5, z: 0.5, value: 9 }]);
  const [r] = memberMeans([A, B], j, { cutoffs: [0], densityOf: densA });
  assert.equal(r.means[0].mean, 0);
  assert.equal(memberMeanColumns([r], [{ col: "Cu_pct", element: "Cu" }])[0].mean_Cu_pct, 0);
});

test("a row with no density anywhere stays volume-weighted", () => {
  const j = join([{ x: 1.5, y: 0.5, z: 0.5, value: 9 }]);
  const [r] = memberMeans([A, B], j, { cutoffs: [0], densityOf: () => null });
  assert.equal(r.means[0].mean, 9);
  assert.equal(r.means[0].covered, 0.5);
  const [bench] = memberMeansByBench([A, B], j, { cutoff: 0, benchH: 1, datum: 0, densityOf: () => null });
  assert.equal(bench.means[0].mean, 9);
  const [one] = memberMeans([A, B], j, { cutoffs: [0] });
  assert.equal(one.means[0].mean, 9);
});
