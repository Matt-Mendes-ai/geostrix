// TASKS.csv #5667 — the Block calculator's model lost the partial blocks of its inputs: whole blocks, so more volume, tonnes and metal. It now keeps the
// share (the smallest where the inputs differ, and says how many), the counts, the class, the domain and the density. "Shell at this range" counted
// whole blocks too. SYNTHETIC blocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockCalc, calcModelRecord } from "../src/lib/blockCalc.js";
import { gradeTonnageTable, gradeTonnageByBench } from "../src/lib/gradeTonnage.js";
import { voxelShell } from "../src/lib/voxelShell.js";
import { shellCellsVolume } from "../src/lib/undrilledZones.js";

const near = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const SHARE = [1, 0.5, 0.25, 0.8];
// 4 x 4 x 4 blocks of 10 x 10 x 5 m
const grid = (value, extra = () => ({}), dz = () => 5) => {
  const cells = [];
  let z = 0;
  for (let k = 0; k < 4; k++) { const h = dz(k); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) cells.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: z + h / 2, dx: 10, dy: 10, dz: h, value: value(i, j, k), ...extra(i, j, k) }); z += h; }
  return cells;
};
const grade = (i, j, k) => 1 + i + j + k, partial = (i) => ({ coverage: SHARE[i] });
const m = (name, cells) => ({ id: name, name, params: { element: name, unit: "g/t" }, cells });
const calc = (inputs, f) => blockCalc(inputs.map((x) => ({ var: x.name, model: x })), f);
const table = (cells) => gradeTonnageTable(cells, { cutoffs: [0, 3, 5, 7], density: 2.5, unit: "ppm" });
const same = (a, b, what) => { assert.equal(a.length, b.length, what); a.forEach((r, i) => { near(r.volumeM3, b[i].volumeM3, `${what} ${i} volume`); near(r.tonnes, b[i].tonnes, `${what} ${i} tonnes`); near(r.metal ?? 0, b[i].metal ?? 0, `${what} ${i} metal`); }); };

test("the value unchanged: the same volume, tonnes and metal by cut-off and by bench", async () => {
  const au = m("Au", grid(grade, partial)), r = await calc([au], "Au * 1");
  assert.deepEqual(r.cells.map((c) => c.coverage), au.cells.map((c) => c.coverage));
  same(table(r.cells), table(au.cells), "cut-off");
  const bench = (cells) => gradeTonnageByBench(cells, { cutoff: 0, benchH: 10, datum: 0, density: 2.5, unit: "ppm" });
  same(bench(r.cells), bench(au.cells), "bench");
  assert.equal(r.sharesDiffer, 0);
});

test("a model off one regular grid, alone: its shares too", async () => {
  const au = m("Au", grid(grade, partial, (k) => (k < 2 ? 5 : 8))), r = await calc([au], "Au * 1");
  same(table(r.cells), table(au.cells), "cut-off");
});

test("inputs that differ: the smallest share, and how many blocks; a whole block beside a partial one is not a difference to say", async () => {
  const au = m("Au", grid(grade, partial)), ag = m("Ag", grid(grade, (i) => ({ coverage: i === 1 ? 0.3 : SHARE[i] }))), cu = m("Cu", grid(grade));
  const r = await calc([au, ag], "Au + Ag");
  assert.deepEqual(r.cells.slice(0, 4).map((c) => c.coverage), [1, 0.3, 0.25, 0.8]);
  assert.equal(r.sharesDiffer, 16);
  const rec = calcModelRecord({ name: "s", unit: "g/t", formula: "Au + Ag", inputs: [{ var: "Au", model: au }, { var: "Ag", model: ag }], result: r });
  assert.equal(rec.params.blocksWithSmallestShare, 16);
  const w = await calc([cu, au], "Cu + Au"); // Cu says no share: whole blocks
  assert.deepEqual(w.cells.slice(0, 4).map((c) => c.coverage), SHARE);
  assert.equal(w.sharesDiffer, 0);
  assert.ok((await calc([cu], "Cu * 2")).cells.every((c) => !("coverage" in c)), "no share made up");
});

test("counts, domain and density: the weakest of the inputs that say, a domain or a density only when they agree", async () => {
  const one = (o) => [{ x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 2, ...o }];
  const a = m("a", one({ nSamples: 8, supportIndex: 0.6, holeShare: 0.4, nearestSampleM: 12, domain: "Upper", density: 2.7 }));
  const b = m("b", one({ nSamples: 5, supportIndex: 0.8, holeShare: 0.7, nearestSampleM: 20, oneSided: true, domain: "Upper", density: 2.7 })), plain = m("c", one({}));
  const { value: _v, x: _x, y: _y, z: _z, dx: _dx, dy: _dy, dz: _dz, ...says } = (await calc([a, b, plain], "a + b + c")).cells[0];
  assert.deepEqual(says, { nSamples: 5, supportIndex: 0.6, holeShare: 0.7, nearestSampleM: 20, domain: "Upper", oneSided: true, density: 2.7 });
  const d = (await calc([a, m("b", one({ domain: "Lower", density: 3.1 }))], "a + b")).cells[0];
  assert.ok(!("domain" in d) && !("density" in d));
});

test("Shell at this range: the volume of the blocks is their filled volume, here and in Undrilled zones", () => {
  const cells = grid(grade, partial), full = cells.reduce((s, c) => s + 500 * c.coverage, 0), r = voxelShell({ cells }, { lo: 0 });
  near(r.cellVolumeM3, full, "shell");
  near(shellCellsVolume({ params: { cellsInRange: r.cellsInside, cellVolumeM3: r.cellVolumeM3 } }).volumeM3, full, "undrilled zones");
});
