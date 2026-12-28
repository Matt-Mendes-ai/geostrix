// TASKS.csv #5516 — the rock units of an imported block model: what the CSV, OMF and geoh5 readers keep of a unit column. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { guessBlockModelMapping, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { elementsToProjectObjects } from "../src/lib/omfImport.js";
import { unitBlocks, scanColumn, mostVolume, MAX_UNITS } from "../src/lib/rockUnits.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";

const X0 = 500000, Y0 = 6200000;
// n x n x n blocks of 10 m; over(row, i, j, k) fills the other columns
const grid = (n, over, size = 10) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) out.push({ X: X0 + (i + 0.5) * size, Y: Y0 + (j + 0.5) * size, Z: 100 + (k + 0.5) * size, ...over(i, j, k, i * n * n + j * n + k) }); return out; };
const load = (rows, attrs = ["AU"], max = 1e6, more = {}) => importBlockModelAttrs(rows, "made_up", { ...guessBlockModelMapping(Object.keys(rows[0]), rows).mapping, ...more }, attrs, max);
const names = (m, col) => { const v = unitBlocks(m, col); return v.cells.map((c) => v.valueLabels[c.value] ?? null); };
const volumes = (m, col) => { const v = unitBlocks(m, col), o = {}; for (const c of v.cells) { const u = v.valueLabels[c.value] ?? "none"; o[u] = (o[u] || 0) + c.dx * c.dy * c.dz * (c.coverage ?? 1); } return o; };

test("#5516 text and code columns are kept beside the grade; a measurement is named with how many values it has", () => {
  const rows = grid(6, (i, j, k, t) => ({ AU: 0.1 + t * 0.013, LITH: k > 3 ? "Andesite" : i < 2 ? " Basalt " : "Dyke", ROCK: [0, 10, 20][i % 3], SG: 2.7 + t / 1000, I: i }));
  const [m] = load(rows), r = m.rockUnits;
  assert.deepEqual(r.columns.map(({ ids, ...c }) => c), [
    { name: "AU", n: 216 },
    { name: "LITH", n: 3, kind: "text", units: ["Andesite", "Basalt", "Dyke"], blank: 0 },
    { name: "ROCK", n: 3, kind: "codes", units: ["0", "10", "20"], blank: 0 },
    { name: "SG", n: 216 },
  ], "a block index (I) is no unit column");
  assert.deepEqual(names(m, "LITH"), rows.map((q) => q.LITH.trim()));
  assert.deepEqual(names(m, "ROCK"), rows.map((q) => String(q.ROCK)), "a third of the blocks at 0 is a code here, not air");
  assert.equal(unitBlocks(m, "AU"), null);
  assert.equal(r.at, undefined, "the blocks are the model's own: only a byte a block is added");
});

test("#5516 a model without a unit column is exactly what it was", () => {
  const rows = grid(5, (i, j, k, t) => ({ AU: 0.1 + t * 0.013, SG: 2.7 + t / 1000 }));
  const [m] = load(rows);
  assert.ok(!("rockUnits" in m) && !("unitsTwice" in m));
  assert.deepEqual(Object.keys(m), ["attr", "raw", "repeats", "badRows", "part", "inferred", "air", "guessed", "logMean", "cells", "factors"]);
});

test("#5516 more than 50 different names or codes is no unit column; 50 is", () => {
  const col = (n, f) => scanColumn("C", 200, (i) => f(i % n));
  assert.equal(col(MAX_UNITS, (v) => `u${v}`).units.length, 50);
  assert.deepEqual(col(MAX_UNITS + 1, (v) => `u${v}`), { name: "C", n: 51 });
  assert.equal(col(MAX_UNITS, (v) => v).kind, "codes");
  assert.deepEqual(col(51, (v) => v), { name: "C", n: 51 });
  assert.deepEqual(col(4, (v) => v + 0.5), { name: "C", n: 4 }, "not whole numbers");
  assert.deepEqual(col(3, (v) => [10, "20A", "NA"][v]).units, ["10", "20A"], "a name beside a number: text; NA: none");
  assert.equal(col(1, () => ""), null, "an empty column");
});

test("#5516 waste without a grade, and air with a flagged one, keep their unit; the drawn model stays as it was", () => {
  const rows = grid(8, (i, j, k, t) => ({ AU: k > 5 ? -99 : k < 2 ? "" : 0.5 + t * 0.001, LITH: k > 5 ? "AIR" : k < 2 ? "Waste" : k === 3 && i === 0 ? "" : "Ore" }));
  const bare = load(rows.map(({ LITH, ...r }) => r))[0], [m] = load(rows);
  assert.deepEqual(m.cells, bare.cells);
  assert.ok(m.cells.length < rows.length);
  assert.deepEqual([m.rockUnits.n, m.rockUnits.cells], [512, m.cells.length]);
  assert.deepEqual(volumes(m, "LITH"), { none: 8000, Ore: 248000, Waste: 128000, AIR: 128000 });
  assert.equal(m.rockUnits.columns.find((c) => c.name === "LITH").blank, 8);
  const at = new Map(rows.map((r) => [`${r.X},${r.Y},${r.Z}`, r.LITH || null])), v = unitBlocks(m, "LITH");
  v.cells.forEach((c) => assert.equal(v.valueLabels[c.value] ?? null, at.get(`${c.x},${c.y},${c.z}`)));
});

test("#5516 joined blocks take the unit with most of the volume, never a mean", () => {
  assert.deepEqual([...mostVolume(3, 3, (add) => { add(0, 1, 5); add(0, 3, 6); add(1, 1, 1); add(1, 1, 1); add(1, 3, 1.5); add(2, 0, 2); add(2, 2, 2); })], [3, 1, 2], "the same volume: a unit before none");
  // 10 and 30 in one joined block gave 20
  const rows = grid(8, (i, j, k, t) => ({ AU: 1 + t * 0.001, ROCK: k % 2 === 0 || (i + j) % 2 ? 10 : 30 }));
  const [m] = load(rows, ["AU"], 64);
  assert.ok(m.factors && m.cells.length <= 64);
  assert.deepEqual(new Set(names(m, "ROCK")), new Set(["10"]), "three blocks in four are 10");
  assert.equal(m.rockUnits.cells, m.cells.length, "joined as the model is");
});

test("#5516 a sub-blocked model with gaps, joined: a small block counts by its volume, and the rock's volume is kept", () => {
  const rows = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    if (i === 5 && j === 5) continue; // a gap
    if (i === 2) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) rows.push({ X: X0 + i * 20 + 5 + a * 10, Y: Y0 + j * 20 + 5 + b * 10, Z: 105 + c * 10, DX: 10, DY: 10, DZ: 10, AU: 1.23, LITH: a ? "Dyke" : "Andesite" });
    else rows.push({ X: X0 + i * 20 + 10, Y: Y0 + j * 20 + 10, Z: 110, DX: 20, DY: 20, DZ: 20, AU: 0.51 + i, LITH: "Andesite" });
  }
  const whole = load(rows)[0], v = volumes(whole, "LITH");
  assert.deepEqual(v, { Andesite: 256000, Dyke: 24000 });
  const joined = load(rows, ["AU"], 12)[0], w = volumes(joined, "LITH");
  assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b) - 280000) < 1, "the gap is not filled");
});

test("#5516 a block listed twice: once; with two units the column is not kept, and that is said", () => {
  const rows = grid(4, (i, j, k, t) => ({ AU: 1 + t * 0.01, LITH: i ? "A" : "B", ROCK: j }));
  const [m] = load([...rows, { ...rows[5] }, { ...rows[9], LITH: "C" }]);
  assert.equal(m.rockUnits.n, 64);
  assert.deepEqual(m.rockUnits.columns.map((c) => c.name), ["AU", "ROCK"]);
  assert.deepEqual(m.unitsTwice.map((u) => [u.name, u.n]), [["LITH", 1]]);
});

test("#5516 saved and reopened: the same blocks and units; a byte a block", () => {
  const rows = grid(10, (i, j, k, t) => ({ AU: k > 7 ? "" : 0.1 + t * 0.013, LITH: ["A", "B", "C"][(i + j) % 3] }));
  const [m] = load(rows), model = { id: "v1", name: "made_up (AU)", cells: m.cells, rockUnits: m.rockUnits };
  const text = JSON.stringify(compactVoxelModels([model])), [back] = expandVoxelModels(JSON.parse(text));
  assert.deepEqual(unitBlocks(back, "LITH"), unitBlocks(model, "LITH"));
  const { rockUnits, ...bare } = model, grew = text.length - JSON.stringify(compactVoxelModels([bare])).length;
  assert.ok(grew < 1000 * 1.4 + 200 * 3 * 5.4 + 700, `${grew} bytes`);
});

test("#5516 a changed list of cells is not read with the old units; the 1 / x copy leaves them out", () => {
  const [m] = load(grid(4, (i, j, k, t) => ({ AU: 1 + t, LITH: "A" }))), model = { name: "m", cells: m.cells, rockUnits: m.rockUnits };
  assert.equal(unitBlocks({ ...model, cells: model.cells.slice(1) }, "LITH"), null);
  assert.ok(!("rockUnits" in reciprocalModel(model).model));
});

// ---- OMF and geoh5: one path (omfVolumeToCells) ----
const volume = (attributes, over = {}) => ({ kind: "volume", name: "BM", description: "", origin: [X0, Y0, 0], tensor_u: [10, 10, 20, 20], tensor_v: [10, 10], tensor_w: [5, 5, 5, 5], axis_u: [1, 0, 0], axis_v: [0, 1, 0], axis_w: [0, 0, 1], attributes: attributes(32), ...over });
const both = (n) => [
  { name: "Au", kind: "numeric", values: Array.from({ length: n }, (_, i) => (i % 8 === 0 ? NaN : i % 4 === 3 ? 1e-8 : 0.2 + i * 0.01)) },
  { name: "Lithology", kind: "category", values: Array.from({ length: n }, (_, i) => (i % 8 === 0 ? "" : i % 4 === 3 ? "Air" : i < 16 ? "Granite" : "Schist")) },
  { name: "Code", kind: "numeric", values: Array.from({ length: n }, (_, i) => (i % 8 === 0 ? -99999 : i % 2 ? 30 : 10)) },
];

test("#5516 OMF: categories, text and codes kept; the air cells of the grade keep their unit", () => {
  const { voxelModels: [m] } = elementsToProjectObjects([volume(both)], 1e6);
  assert.deepEqual(m.rockUnits.columns.map((c) => [c.name, c.kind, c.units]), [["Au", undefined, undefined], ["Lithology", "text", ["Air", "Granite", "Schist"]], ["Code", "codes", ["10", "30"]]]);
  assert.equal(m.rockUnits.n, 28, "the 4 cells with neither a grade nor a unit are no blocks");
  assert.equal(m.rockUnits.cells, m.cells.length);
  const v = unitBlocks(m, "Lithology"), air = v.cells.filter((c) => v.valueLabels[c.value] === "Air");
  assert.equal(air.length, 8);
  assert.ok(air.every((c) => c.z === 17.5 && c.dz === 5));
  const { voxelModels: [plain] } = elementsToProjectObjects([volume((n) => [{ name: "Au", kind: "numeric", values: both(n)[0].values }])], 1e6);
  assert.ok(!("rockUnits" in plain));
  const { rockUnits, ...rest } = m;
  assert.deepEqual(rest, plain, "the drawn model is what it was");
});

test("#5516 OMF merged to the budget: most of the volume, on the model's own merged blocks", () => {
  const rock = (n) => [{ name: "Au", kind: "numeric", values: Array.from({ length: n }, (_, i) => 1 + i * 0.01) }, { name: "Lith", kind: "string", values: Array.from({ length: n }, (_, i) => (Math.floor(i / 8) === 2 ? "Big" : i % 4 === 0 ? "Thin" : "Host")) }];
  const { voxelModels: [m] } = elementsToProjectObjects([volume(rock)], 8);
  assert.ok(m.cells.length <= 8);
  assert.equal(m.rockUnits.cells, m.cells.length);
  assert.ok(!names(m, "Lith").includes("Thin"));
  const total = Object.values(volumes(m, "Lith")).reduce((a, b) => a + b);
  assert.equal(total, 60 * 20 * 20);
});

test("#5516 OMF turned on its side: no units to calculate with, and the model says it is rotated", () => {
  const c = Math.cos(0.5), s = Math.sin(0.5), { voxelModels: [m] } = elementsToProjectObjects([volume(both, { axis_u: [c, s, 0], axis_v: [-s, c, 0] })], 1e6);
  assert.equal(m.rockUnits.rotated, true);
  assert.equal(unitBlocks(m, "Lithology"), null);
  assert.deepEqual(m.rockUnits.columns[1], { name: "Lithology", n: 3, kind: "text" });
});

test("#5516 OMF cropped to the drilled area: each block keeps its own unit", () => {
  const all = elementsToProjectObjects([volume(both)], 1e6).voxelModels[0], v = unitBlocks(all, "Lithology"), at = new Map(v.cells.map((c) => [`${c.x},${c.y},${c.z}`, v.valueLabels[c.value]]));
  const m = elementsToProjectObjects([volume(both)], 1e6, { crop: { x0: X0 + 12, x1: X0 + 45, y0: Y0, y1: Y0 + 30 } }).voxelModels[0], w = unitBlocks(m, "Lithology");
  assert.ok(w.cells.length > 0 && w.cells.length < v.cells.length);
  w.cells.forEach((c) => assert.equal(w.valueLabels[c.value], at.get(`${c.x},${c.y},${c.z}`)));
});
