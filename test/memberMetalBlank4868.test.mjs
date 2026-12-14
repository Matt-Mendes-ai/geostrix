// TASKS.csv #4868 (audit 24, GS-221) — a set member with no value on the counted blocks exported its contained metal as a measured 0: one counted
// block, one density (2 t/m³), no Cu estimated there -> mean blank, covered 0 %, yet Cu_t and Cu_mlb read 0. Unknown is now blank; a measured
// 0 % Cu is 0; nothing at the cut-off is 0 t (known). Both density modes. Synthetic blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { setJoin, memberMeans, memberMetalColumns } from "../src/lib/setLimits.js";

const lat = { dx: 1, dy: 1, dz: 1, ox: 0, oy: 0, oz: 0 };
const blk = { x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 };
const members = [{ element: "Cu", unit: "%" }];
const run = (cuCells, { cutoffs = [0], perBlock = false } = {}) => {
  const j = setJoin(lat, [{ element: "Cu", unit: "%", name: "Cu", cells: cuCells }]);
  const rows = memberMeans([blk], j, { cutoffs, densityOf: perBlock ? () => 2 : null });
  return memberMetalColumns(rows, members, { perBlock, rho: perBlock ? null : 2 });
};

for (const perBlock of [false, true]) {
  const mode = perBlock ? "a density per block" : "one density";
  test(`${mode}: no Cu on the counted block -> blank, not 0`, () => {
    const [r] = run([], { perBlock });
    assert.equal(r.Cu_t, "");
    assert.equal(r.Cu_mlb, "");
  });
  test(`${mode}: a measured 0 % Cu -> 0; 1 % -> 0.02 t`, () => {
    assert.equal(run([{ x: 0.5, y: 0.5, z: 0.5, value: 0 }], { perBlock })[0].Cu_t, 0);
    assert.equal(run([{ x: 0.5, y: 0.5, z: 0.5, value: 1 }], { perBlock })[0].Cu_t, 0.02);
  });
  test(`${mode}: nothing at the cut-off -> 0 t (known)`, () => {
    const [, above] = run([{ x: 0.5, y: 0.5, z: 0.5, value: 1 }], { perBlock, cutoffs: [0, 5] });
    assert.equal(above.Cu_t, 0);
  });
}
