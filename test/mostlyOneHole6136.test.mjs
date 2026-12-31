// TASKS.csv #6136 (Codex, v0.2.49: support, finding 2) — a block with 99.38 % of its weight from one hole read 0 % one-hole volume in the grade-tonnage CSV, while the pit, stope,
// voxel shell and planned-hole checks count it. one_hole_pct stays (literally one hole); mostly_one_hole_pct is the volume by their rule (95 %), blank where the weights are not known.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable, gradeTonnageByBench, gradeTonnageRows, blocksInsideSolid } from "../src/lib/gradeTonnage.js";
import { oneHoleBlock, ONE_HOLE_SHARE } from "../src/lib/modelSupport.js";
import { estimateBlockModel } from "../src/lib/estimation.js";

const block = (z, more) => ({ x: 5, y: 5, z, dx: 10, dy: 10, dz: 10, value: 2, support: "interpolated", ...more });
const four = [block(5, { nHoles: 2, holeShare: 0.949 }), block(15, { nHoles: 2, holeShare: 0.95 }), block(25, { nHoles: 4, holeShare: 0.993803 }), block(35, { nHoles: 1 })];
const csv = (rows) => gradeTonnageRows(rows, { vname: "Zn_pct" });

test("#6136 94.9 % does not count; 95 %, 99.38 % and a true one-hole block do", () => {
  assert.equal(ONE_HOLE_SHARE, 0.95);
  assert.deepEqual(four.map(oneHoleBlock), [false, true, true, true]);
  const [r] = gradeTonnageTable(four, { cutoffs: [0], unit: "%", density: 3 });
  assert.equal(r.singleHoleShare, 0.25); assert.equal(r.mostlyOneHoleShare, 0.75);
  const [c] = csv([r]);
  assert.equal(c.one_hole_pct, 25); assert.equal(c.mostly_one_hole_pct, 75);
  // Codex's block on its own: 0 % before, beside a pit that calls it one hole's
  const [x] = csv(gradeTonnageTable([four[2]], { cutoffs: [0] }));
  assert.deepEqual([x.one_hole_pct, x.mostly_one_hole_pct], [0, 100]);
});

test("#6136 Codex's case from the estimate itself: four holes, 99.38 % of the weight from the nearest", () => {
  const pts = [[2, 2], [-65, 45], [45, -65], [-50, -50]].flatMap(([x, y], h) => [-2, 2].map((z) => ({ hole_id: "H" + h, x, y, z, value: 2, length: 2 })));
  const e = estimateBlockModel(pts, { method: "idw2", minHoles: 2, minSamples: 3, maxSamples: 12, searchRadius: 100, bracketTol: 1, cellSize: 2, noReach: true, support: true, bounds: { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 } });
  assert.ok(Math.abs(e.cells[0].holeShare - 0.993803) < 1e-6, String(e.cells[0].holeShare));
  const [r] = csv(gradeTonnageTable(e.cells, { cutoffs: [0], unit: "%", density: 3 }));
  assert.deepEqual([r.one_hole_pct, r.mostly_one_hole_pct], [0, 100]);
});

test("#6136 shares are of the volume counted: above the cut-off, with a density, inside a solid", () => {
  const cells = four.map((c, i) => ({ ...c, value: i, density: i === 2 ? null : 3 }));
  assert.equal(gradeTonnageTable(cells, { cutoffs: [2] })[0].mostlyOneHoleShare, 1);
  const [d] = gradeTonnageTable(cells, { cutoffs: [0], unit: "%", densityOf: (c) => c.density });
  assert.ok(Math.abs(d.singleHoleShare - 1 / 3) < 1e-12 && Math.abs(d.mostlyOneHoleShare - 2 / 3) < 1e-12);
  const v = [[0, 0, 5], [10, 0, 5], [10, 10, 5], [0, 10, 5], [0, 0, 20], [10, 0, 20], [10, 10, 20], [0, 10, 20]].flat(), f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flat();
  const part = blocksInsideSolid(four, v, f, { mode: "share" }).cells; // half the 94.9 % block, all of the 95 % one
  assert.ok(Math.abs(gradeTonnageTable(part, { cutoffs: [0] })[0].mostlyOneHoleShare - 2 / 3) < 1e-12);
});

test("#6136 weights not known: said, never 0", () => {
  const old = four.map(({ holeShare: _h, ...c }) => c), [r] = gradeTonnageTable(old, { cutoffs: [0] });
  assert.equal(r.singleHoleShare, 0.25); assert.equal(r.mostlyOneHoleShare, null);
  assert.equal(csv([r])[0].mostly_one_hole_pct, "not known"); assert.equal(csv([r])[0].one_hole_pct, 25);
  // one block without its weights is enough, and only in the rows that count it
  const mixed = [{ ...old[0], value: 1 }, ...four.slice(1)];
  assert.deepEqual(gradeTonnageTable(mixed, { cutoffs: [0, 2] }).map((q) => q.mostlyOneHoleShare), [null, 1]);
  // each block literally from one hole needs no weights
  assert.equal(gradeTonnageTable([block(5, { nHoles: 1 })], { cutoffs: [0] })[0].mostlyOneHoleShare, 1);
  // a support class but no count of holes; and a model that says nothing of holes or support keeps its columns
  assert.equal(csv(gradeTonnageTable([block(5)], { cutoffs: [0] }))[0].mostly_one_hole_pct, "not known");
  const plain = csv(gradeTonnageTable([block(5, { support: undefined })], { cutoffs: [0] }))[0];
  assert.ok(!("mostly_one_hole_pct" in plain) && !("one_hole_pct" in plain));
  // nothing at the cut-off: no share, not "not known"
  assert.equal(csv(gradeTonnageTable(four, { cutoffs: [0, 9] }))[1].mostly_one_hole_pct, "");
});

test("#6136 the benches carry both shares too", () => {
  const b = gradeTonnageByBench(four, { cutoff: 0, benchH: 20 });
  assert.deepEqual(b.map((r) => [r.floorRL, r.singleHoleShare, r.mostlyOneHoleShare]), [[20, 0.5, 1], [0, 0, 0.5]]);
  const c = csv(b.map((r) => ({ ...r, cutoff: 0 })));
  assert.deepEqual(c.map((r) => [r.one_hole_pct, r.mostly_one_hole_pct]), [[50, 100], [0, 50]]);
  assert.equal(gradeTonnageByBench(four.map(({ holeShare: _h, ...q }) => q), { cutoff: 0, benchH: 20 })[1].mostlyOneHoleShare, null);
  const d = gradeTonnageByBench(four.map((q, i) => ({ ...q, density: i === 0 ? null : 3 })), { cutoff: 0, benchH: 20, densityOf: (q) => q.density });
  assert.equal(d[1].mostlyOneHoleShare, 1);
});
