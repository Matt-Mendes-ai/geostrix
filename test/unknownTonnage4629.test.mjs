// TASKS.csv #4629 (audit GS-02) — a row in which no block has a density (#3270: every block kept by volume, tonnes null) was exported as 0 t,
// drawn as 0 on the curve, and said 0 blocks with no density, a count that means blocks LEFT OUT. An unknown mass stays blank, the row says it is
// by volume only, and a cut-off that nothing reaches is a true zero.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradeTonnageTable, gradeTonnageByBench, gradeTonnageRows, curveRuns } from "../src/lib/gradeTonnage.js";

const cells = [{ x: 0, y: 0, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 }, { x: 0, y: 0, z: 1.5, dx: 1, dy: 1, dz: 1, value: 3 }];
const densityOf = (c) => (c === cells[0] ? 2 : null);
const opts = { vname: "Cu_ppm", density: "by code", metal: { unit: "g" } };

test("the audit's two blocks: cut-off 0 leaves one out, cut-off 2 has a volume and no tonnes", () => {
  const [r0, r2] = gradeTonnageTable(cells, { cutoffs: [0, 2], unit: "ppm", densityOf });
  assert.deepEqual([r0.blocks, r0.tonnes, r0.noDensityBlocks, !!r0.volumeOnly], [1, 2, 1, false]);
  assert.deepEqual([r2.blocks, r2.volumeM3, r2.meanGrade, r2.tonnes, r2.metal, r2.noDensityBlocks, r2.volumeOnly], [1, 1, 3, null, null, 0, true]);
  const [a, b] = gradeTonnageRows([r0, r2], opts);
  assert.deepEqual([a.tonnes, a.metal_g, a.blocks_no_density, a.volume_only_no_density], [2, 2, 1, "no"]);
  assert.deepEqual([b.tonnes, b.metal_g, b.blocks_no_density, b.volume_only_no_density, b.volume_m3], ["", "", 1, "yes", 1]); // 1: all of its blocks (#5553)
  assert.deepEqual(Object.keys(a), Object.keys(b));
  // alone, with no row that left blocks out, the volume-only row is still told apart
  const [alone] = gradeTonnageRows([r2], opts);
  assert.deepEqual([alone.tonnes, alone.volume_only_no_density, alone.blocks_no_density], ["", "yes", alone.blocks]); // #5553
});

test("a cut-off that nothing reaches: 0 t, not blank, with a density per block or one density", () => {
  for (const o of [{ densityOf }, { density: 2.7 }]) {
    const [r] = gradeTonnageTable(cells, { cutoffs: [9], unit: "ppm", ...o });
    assert.deepEqual([r.blocks, r.volumeM3, r.meanGrade, r.tonnes, r.metal, !!r.volumeOnly], [0, 0, null, 0, 0, false]);
    const [out] = gradeTonnageRows([r], opts);
    assert.deepEqual([out.tonnes, out.metal_g, out.mean_Cu_ppm, "volume_only_no_density" in out], [0, 0, "", false]);
  }
  // without any density there is no mass to say: null as before, and no tonnes column
  const [none] = gradeTonnageTable(cells, { cutoffs: [9], unit: "ppm" });
  assert.deepEqual([none.tonnes, none.metal], [null, null]);
});

test("the bench export: the same columns as the table's, blank where the bench table shows none", () => {
  const benches = gradeTonnageByBench(cells, { cutoff: 0, benchH: 1, unit: "ppm", densityOf });
  assert.deepEqual(benches.map((b) => [b.floorRL, b.tonnes, !!b.volumeOnly]), [[1, null, true], [0, 2, false]]);
  const out = gradeTonnageRows(benches.map((b) => ({ ...b, cutoff: 0 })), opts);
  assert.deepEqual(out.map((r) => [r.bench_floor_rl, r.cutoff, r.blocks, r.volume_m3, r.tonnes, r.metal_g, r.volume_only_no_density]), [[1, 0, 1, 1, "", "", "yes"], [0, 0, 1, 1, 2, 2, "no"]]);
  assert.equal(Object.keys(out[0])[0], "bench_floor_rl");
});

test("the curve breaks where a figure is unknown", () => {
  assert.deepEqual(curveRuns([0, 1, 2, 3, 4], [5, 4, null, 2, null]), [[[0, 5], [1, 4]], [[3, 2]]]);
  assert.deepEqual(curveRuns([0, 1], [null, null]), []);
});

test("wiring: the chart, the bench export and the table use them", () => {
  const m = readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.ok(!/r\.tonnes : r\.volumeM3\) \|\| 0/.test(m) && !/Math\.round\(r\.tonnes \|\| 0\)/.test(m));
  assert.match(m, /curveRuns\(/);
  assert.match(m, /const benchOut = byBench && benchRows\.length \? gradeTonnageRows\(benchRows\.map/);
  assert.match(m, /r\.volumeOnly \? tr\("all"\)/);
});
