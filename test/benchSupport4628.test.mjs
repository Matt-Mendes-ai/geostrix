// TASKS.csv #4628 (audit GS-01) — with 'Only blocks classed interpolated', the summary dropped a block estimated from samples on one side
// (cell.oneSided, #4231) but the bench table, and the set's other-element means, kept it: the benches added up to 4 t / 8 g against 2 t / 2 g.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable, gradeTonnageByBench } from "../src/lib/gradeTonnage.js";
import { setJoin, memberMeans, memberMeansByBench } from "../src/lib/setLimits.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ""} ${a} != ${b}`);
const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
const cell = (z, value, extra = {}) => ({ x: 0.5, y: 0.5, z, dx: 1, dy: 1, dz: 1, value, support: "interpolated", ...extra });

test("the audit's two blocks: the benches add up to the summary, filtered or not", () => {
  const cells = [cell(0.5, 1), cell(1.5, 3, { oneSided: true })];
  for (const [interpolatedOnly, blocks, tonnes, metal, share] of [[true, 1, 2, 2, 1], [false, 2, 4, 8, 0.5]]) {
    const opts = { density: 2, unit: "ppm", interpolatedOnly };
    const [row] = gradeTonnageTable(cells, { ...opts, cutoffs: [0] });
    const benches = gradeTonnageByBench(cells, { ...opts, cutoff: 0, benchH: 1, datum: 0 });
    for (const [name, got] of [["summary", row], ["benches", { blocks: sum(benches, "blocks"), tonnes: sum(benches, "tonnes"), metal: sum(benches, "metal") }]]) {
      near(got.blocks, blocks, `${name} blocks (only ${interpolatedOnly})`);
      near(got.tonnes, tonnes, `${name} tonnes`);
      near(got.metal, metal, `${name} metal`);
    }
    near(row.interpolatedShare, share, "summary share");
    near(benches.reduce((s, b) => s + b.interpolatedShare * b.volumeM3, 0) / sum(benches, "volumeM3"), share, "benches' share");
  }
});

// blocks 4 m tall centred on a bench floor or off it, a density each, one block with none
const mixed = [
  cell(10, 1.3, { dz: 4 }), cell(13, 2.7, { dz: 4, oneSided: true }), cell(17, 0.9, { dz: 4, support: "extrapolated" }),
  cell(21, 4.1, { dz: 4, coverage: 0.35 }), cell(25, 3.3, { dz: 4 }), cell(29, 5.2, { dz: 4, oneSided: true }),
];
const rho = new Map([[mixed[0], 2.61], [mixed[1], 3.05], [mixed[2], 2.74], [mixed[3], 2.92], [mixed[5], 2.55]]);

test("variable densities, blocks crossing bench boundaries: unrounded sums agree", () => {
  for (const interpolatedOnly of [true, false]) {
    for (const densityOf of [null, (c) => rho.get(c) ?? null]) {
      for (const cutoff of [0, 2]) {
        const opts = { density: 2.7, unit: "ppm", interpolatedOnly, densityOf };
        const [row] = gradeTonnageTable(mixed, { ...opts, cutoffs: [cutoff] });
        const benches = gradeTonnageByBench(mixed, { ...opts, cutoff, benchH: 3, datum: 0.4 });
        const tag = `only ${interpolatedOnly}, per block ${!!densityOf}, cut-off ${cutoff}`;
        // a bench with no density at all keeps its volume and no tonnes (#3270, told apart by #4629): the row counts only blocks with a density
        const counted = densityOf ? benches.filter((b) => b.tonnes != null) : benches;
        near(sum(counted, "volumeM3"), row.volumeM3, `volume (${tag})`);
        near(sum(counted, "tonnes"), row.tonnes, `tonnes (${tag})`);
        near(sum(counted, "metal"), row.metal, `metal (${tag})`);
        near(counted.reduce((s, b) => s + b.interpolatedShare * b.volumeM3, 0) / row.volumeM3, row.interpolatedShare, `share (${tag})`);
      }
    }
  }
});

test("the set's other elements: the same blocks as the row and its benches", () => {
  const cells = [cell(0.5, 1), cell(1.5, 3, { oneSided: true })];
  const join = setJoin({ dx: 1, dy: 1, dz: 1, ox: 0, oy: 0, oz: 0 }, [{ element: "Ag", unit: "ppm", cells: [{ ...cells[0], value: 10 }, { ...cells[1], value: 90 }] }]);
  near(memberMeans(cells, join, { cutoffs: [0], interpolatedOnly: true })[0].means[0].mean, 10, "row mean");
  const by = memberMeansByBench(cells, join, { cutoff: 0, benchH: 1, interpolatedOnly: true });
  assert.equal(by.length, 1);
  near(by[0].means[0].mean, 10, "bench mean");
  near(memberMeans(cells, join, { cutoffs: [0] })[0].means[0].mean, 50, "unfiltered");
});
