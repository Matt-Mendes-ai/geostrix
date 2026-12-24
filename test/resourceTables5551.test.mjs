// TASKS.csv #5550-#5553 — four counts of the resource tables: small volumes in the Grade-tonnage CSV, a bench with no density at all, limits in either order, and points at
// one plan position in Spatial analysis
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable, gradeTonnageByBench, gradeTonnageRows, metalOf, metalColumns } from "../src/lib/gradeTonnage.js";
import { applyLimits } from "../src/lib/setLimits.js";
import { voronoiDecluster, positionMeans } from "../src/lib/voronoiDecluster.js";
import { declusteredStats } from "../src/lib/geoprocessing.js";

const c = { x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 10 }, cu = { metal: metalOf("%"), columns: metalColumns(metalOf("%"), "Cu"), vname: "Cu" };

test("#5551: a 0.5 m block keeps its volume and tonnes in the CSV, benches add up to the table, large figures stay whole", () => {
  const small = [{ ...c, dx: 0.5, dy: 0.5, dz: 0.5 }];
  const [r] = gradeTonnageRows(gradeTonnageTable(small, { cutoffs: [1], density: 2, unit: "%" }), { density: 2, ...cu });
  assert.deepEqual([r.volume_m3, r.tonnes], [0.125, 0.25]);
  const blocks = Array.from({ length: 7 }, (_, i) => ({ ...c, dx: 1.1, dy: 1.3, dz: 0.7, x: 5 + i * 2, z: 0.35 + i * 0.7 })), o = { density: 2.71, unit: "%" };
  const [all] = gradeTonnageRows(gradeTonnageTable(blocks, { cutoffs: [1], ...o }), { density: 2.71, ...cu }), benches = gradeTonnageRows(gradeTonnageByBench(blocks, { cutoff: 1, benchH: 1, ...o }), { density: 2.71, ...cu });
  for (const k of ["volume_m3", "tonnes"]) assert.ok(Math.abs(benches.reduce((s, b) => s + b[k], 0) - all[k]) < 1e-4 * all[k], k);
  const [big] = gradeTonnageRows([{ cutoff: 1, blocks: 1, volumeM3: 123456789.4, meanGrade: 1, tonnes: 333333333.6, metal: 1 }], { density: 2.7, ...cu });
  assert.deepEqual([big.volume_m3, big.tonnes], [123456789, 333333334]);
});

test("#5553: a bench where no block has a density counts them all; its tonnes stay blank", () => {
  const mixed = [{ ...c, dx: 1, dy: 1, dz: 1, z: 0.5 }, { ...c, dx: 1, dy: 1, dz: 1, z: 0.5, x: 6 }, { ...c, dx: 1, dy: 1, dz: 1, z: 1.5, x: 6 }];
  const out = gradeTonnageRows(gradeTonnageByBench(mixed, { cutoff: 1, benchH: 1, unit: "%", densityOf: (b) => (b.x === 5 ? 2 : null) }), { density: "from the density model", ...cu });
  assert.deepEqual(out.map((b) => [b.bench_floor_rl, b.blocks, b.tonnes, b.blocks_no_density, b.volume_no_density_m3, b.volume_only_no_density]), [[1, 1, "", 1, 1, "yes"], [0, 1, 2, 1, 1, "no"]]);
});

test("#5552: the counts of the limits do not hang on their order", () => {
  const vals = [[undefined, 9], [9, undefined], [undefined, 1], [1, 1], [9, 9], [undefined, undefined]];
  const run = (flip) => { const r = applyLimits(vals.map((v, i) => ({ i })), { members: [{}, {}], valueAt: (b, m) => vals[b.i][flip ? 1 - m : m] }, [{ value: 4, op: "max" }, { value: 4, op: "max" }]); return { kept: r.cells.map((b) => b.i), failed: r.failed, missing: flip ? [...r.missing].reverse() : r.missing }; };
  assert.deepEqual(run(false), { kept: [3], failed: 3, missing: [3, 2] }); assert.deepEqual(run(true), run(false));
});

test("#5550: points at one plan position take the mean of their values, in any order of the file", () => {
  const P = [[1, 1, 0], [1, 1, 100], [9, 1, 1], [1, 9, 1], [9, 9, 1], [9, 9, NaN]], b = { xmin: 0, xmax: 10, ymin: 0, ymax: 10 };
  for (const list of [P, [...P].reverse(), [P[1], P[0], P[5], P[2], P[4], P[3]]]) {
    const r = voronoiDecluster(...[0, 1, 2].map((k) => Float64Array.from(list, (p) => p[k])), b);
    assert.deepEqual([r.n, r.shared, r.naiveMean, +r.declusteredMean.toFixed(9)], [4, 2, 13.25, 13.25]);
    assert.ok(Math.abs(declusteredStats(list.map(([x, y, value]) => ({ x, y, value })), b).declusteredMean - 13.25) < 1e-9);
  }
  const v = Float64Array.from([1, 2]), one = positionMeans(Float64Array.from([0, 1]), Float64Array.from([0, 0]), v); assert.equal(one.vs, v); assert.equal(one.shared, 0);
});
