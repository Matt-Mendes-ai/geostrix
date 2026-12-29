// TASKS.csv #6053 — a block took the domain of the first of its nearest samples, so where two codes were equally near the order of the rows chose:
// reversing them moved 180 blocks above the cut-off to 225. The next nearest samples now decide, and a block still tied is left empty and counted.
// Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateBlockModel, estimateDenseGrid, crossValidate } from "../src/lib/estimation.js";

const P = (hole_id, x, y, z, value, domain) => ({ hole_id, x, y, z, value, length: 2, domain });
const four = [P("a", 0, 0, 0, 1, "A"), P("b", 0, 0, 0, 10, "B"), P("c", 10, 0, 0, 1, "A"), P("d", -10, 0, 0, 10, "B")];
const cfg = { bounds: { xmin: -45, xmax: 45, ymin: -45, ymax: 45, zmin: -25, zmax: 25 }, cellSize: { dx: 10, dy: 10, dz: 10 }, searchRadius: 100, minSamples: 1, maxSamples: 16, minHoles: 1, restrictToDomain: true, variogram: { model: "spherical", nugget: 1, sill: 10, range: 80 } };
const METHODS = ["nn", "idw2", "mls1", "ok"];
const orders = (a) => [a, [...a].reverse(), a.map((p, i) => [(i * 37) % 101, p]).sort((x, y) => x[0] - y[0]).map((q) => q[1])];
const bare = (r) => { const { carry, ...q } = r; return JSON.parse(JSON.stringify(q)); };

test("the next nearest samples choose between two codes at one place; a block they cannot choose for is empty and counted", () => {
  for (const method of METHODS) for (const o of orders(four)) {
    const r = estimateBlockModel(o, { ...cfg, method });
    assert.equal(r.domainTieBlocks, 9 * 5, `${method}: the plane half way between the two`);
    assert.equal(r.blocksSkipped, 45);
    assert.equal(r.noCodeBlocks, 0);
    for (const c of r.cells) { assert.equal(c.domain, c.x > 0 ? "A" : "B"); assert.ok(Math.abs(c.value - (c.x > 0 ? 1 : 10)) < 1e-9); }
    const w = estimateBlockModel(o, { ...cfg, method, columns: true, support: true });
    assert.deepEqual(Array.from(w.columns.value), r.cells.map((c) => c.value));
    assert.equal(w.supportCounts.unsupported, 45);
  }
});

test("three codes, two of them as near all along: only those two are tied", () => {
  const p = [...four, P("e", 0, 0, 0, 5, "C"), P("f", 0, 30, 0, 5, "C")];
  for (const o of orders(p)) {
    const r = estimateBlockModel(o, { ...cfg, method: "idw2" }), at = (x, y) => r.cells.find((c) => c.x === x && c.y === y && c.z === 0)?.domain;
    assert.deepEqual([at(0, 30), at(0, -30), at(40, 0), at(-40, 0)], ["C", undefined, "A", "B"]);
  }
});

test("a tie with samples of no code follows the same rule", () => {
  const p = four.map((q) => (q.domain === "B" ? { ...q, domain: null } : q));
  for (const o of orders(p)) {
    const r = estimateBlockModel(o, { ...cfg, method: "idw2" });
    assert.deepEqual([r.cells.length, r.noCodeBlocks, r.domainTieBlocks], [180, 180, 45]);
    const n = estimateBlockModel(o, { ...cfg, method: "idw2", noCodeAsDomain: true });
    assert.deepEqual([n.cells.length, n.noCodeBlocks, n.domainTieBlocks], [360, 0, 45]);
  }
});

test("a regular grid of holes gives the same blocks in any row order: every method, with and without the domain rule", () => {
  const p = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 5; k++) p.push(P(`H${i}${j}`, i * 20, j * 20, k * 10, 1 + ((i * 7 + j * 3 + k * 5) % 11), (i + j + (k > 2)) % 3 === 0 ? "A" : k === 4 ? null : "B"));
  const o = { ...cfg, bounds: { xmin: -5, xmax: 65, ymin: -5, ymax: 65, zmin: -5, zmax: 45 }, maxSamples: 5, searchRadius: 45, support: true };
  const trend = { basis: { major: { x: 0.8, y: 0.6, z: 0 }, semiMajor: { x: -0.6, y: 0.8, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1, minor: 1 } };
  for (const method of METHODS) for (const restrictToDomain of [true, false]) for (const extra of [{}, { minHoles: 2 }, { trend }]) {
    const [a, ...rest] = orders(p).map((q) => estimateBlockModel(q, { ...o, ...extra, method, restrictToDomain })), name = `${method} ${restrictToDomain} ${Object.keys(extra)}`;
    for (const b of rest) {
      assert.equal(b.cells.length, a.cells.length, name);
      a.cells.forEach((c, i) => { assert.ok(Math.abs(c.value - b.cells[i].value) < 1e-9, `${name}: ${c.value} ${b.cells[i].value}`); assert.equal(c.domain, b.cells[i].domain); });
      if (!extra.trend) assert.deepEqual(bare(b), bare(a), name);
    }
  }
  const g = orders(p).map((q) => Array.from(estimateDenseGrid(q, { ...o, method: "nn" }).values, String)); assert.deepEqual(g[1], g[0]); assert.deepEqual(g[2], g[0]);
  const cv = orders(p).map((q) => crossValidate(q, { ...o, method: "idw2", support: false })).map((c) => [c.n, c.skipped, +c.rmse.toFixed(9)]); assert.deepEqual(cv[1], cv[0]); assert.deepEqual(cv[2], cv[0]);
});

test("where the walk through the sample index stops, the tie is settled as it would be over every sample", () => {
  const p = [...four];
  for (let i = 1; i < 400; i++) p.push(P(`F${i % 40}`, 300 + (i % 20) * 9, 300 + Math.floor(i / 20) * 9, (i % 7) * 3, 2, i % 2 ? "A" : "B")); // enough for an index
  const near = estimateBlockModel(p, { ...cfg, searchRadius: 600, maxSamples: 2, method: "nn" }), all = estimateBlockModel(p, { ...cfg, searchRadius: 600, maxSamples: 2, method: "nn" , noReach: true });
  assert.deepEqual(near.cells, all.cells);
  assert.equal(near.domainTieBlocks, 45);
  for (const c of near.cells) assert.equal(c.domain, c.x > 0 ? "A" : "B");
});

test("wired: the dialog says how many blocks were left out for it", () => {
  assert.match(readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8"), /result\.domainTieBlocks > 0.*two \{domain\} codes tie/);
});
