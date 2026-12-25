// TASKS.csv #5762, #5768 (Matt's decision, 2026-12-25) — one density rule in every tool that gives tonnes from a block model: the densities kept with the blocks, unless one is typed in
// that tool. The same made-up model in every tool against the figure by hand: 4 x 4 x 2 blocks of 10 m, 32,000 m³; kept 3.0 gives 96,000 t, typed 2.5 gives 80,000 t
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blockDensities, densityRule, weighedModel, densityFileText } from "../src/lib/blockDensity.js";
import { shellTonnes } from "../src/lib/shellTonnes.js";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { computeTonnage } from "../src/lib/volumetrics.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { densityFrom } from "../src/lib/blockDensity.js";
import { runPitShell, runPitSeries, pitSettingsCells } from "../src/lib/pitShell.js";
import { benchedPit, shellFloors } from "../src/lib/pitDesign.js";
import { modelWithCodeDensity } from "../src/lib/densityByCode.js";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { blockColumnsOf } from "../src/lib/stopeOutlinesClient.js";
import { stopeRuns } from "../src/lib/stopeRuns.js";
import { blockModelGrid, gridPanels } from "../src/lib/flatPanels.js";
import { solidTonnage } from "../src/lib/stringSolids.js";
import { blockDensityText } from "../src/components/BlockModelDensity.js";

const X = 500000, Y = 5000000;
const made = (rho, value = () => 2) => {
  const cells = [];
  for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const d = rho(i, j, k);
    cells.push({ x: X + 5 + 10 * i, y: Y + 5 + 10 * j, z: 985 + 10 * k, dx: 10, dy: 10, dz: 10, value: value(i, j, k), ...(d ? { density: d } : {}) });
  }
  return { id: "m1", name: "Made-up", cells, params: { element: "Au", unit: "g/t" } };
};
const near = (a, b, what = "") => assert.ok(Math.abs(a - b) <= 1e-6 * Math.abs(b), `${what} ${a} and ${b}`);
const sum = (cells, of) => cells.reduce((s, c) => s + 1000 * (of(c) ?? 0), 0);

const bare = made(() => null), three = made(() => 3), two = made((i, j, k) => (k ? 2.6 : 4.1)), gap = made((i, j, k) => (k ? 2.6 : i + j ? 4.1 : null));

test("the rule: typed, else the blocks', else none; a block without one is left out, or at the mean where the rock must be moved", () => {
  assert.equal(densityRule(bare.cells, ""), null);
  near(sum(bare.cells, densityRule(bare.cells, 2.5).of), 80000);
  near(sum(three.cells, densityRule(three.cells, "").of), 96000);
  near(sum(three.cells, densityRule(three.cells, "2.5").of), 80000);
  for (const no of ["", null, undefined, 0, "0", -1, "x"]) near(sum(three.cells, densityRule(three.cells, no).of), 96000);
  near(sum(two.cells, densityRule(two.cells, "").of), 107200);
  const out = densityRule(gap.cells, ""), filled = densityRule(gap.cells, "", { fill: true });
  near(sum(gap.cells, out.of), 103100);
  assert.equal(out.from.none, 1);
  near(filled.from.mean, 103100 / 31000);
  near(sum(gap.cells, filled.of), 103100 + 103100 / 31);
});

test("the mean is by volume, a partial block by the part it holds", () => {
  const cells = [{ dx: 10, dy: 10, dz: 10, density: 3 }, { dx: 10, dy: 10, dz: 10, density: 2, coverage: 0.5 }, { dx: 10, dy: 10, dz: 10 }];
  const d = blockDensities(cells);
  near(d.mean, 4000 / 1500); near(d.tonnes, 4000);
  assert.deepEqual([d.min, d.max, d.none], [2, 3, 1]);
  assert.equal(blockDensities([cells[2]]), null);
  assert.equal(blockDensities(null), null);
});

test("the model a mining tool weighs: no density of its own left when one is typed, every block with one when not", () => {
  const typed = weighedModel(three, "2.5"), own = weighedModel(gap, ""), none = weighedModel(bare, "");
  assert.equal(typed.density, 2.5);
  assert.ok(typed.model.cells.every((c) => !(c.density > 0)));
  assert.deepEqual(typed.from, { typed: 2.5, over: true });
  assert.equal(weighedModel(bare, "2.5").model, bare);
  assert.deepEqual(weighedModel(bare, "2.5").from, { typed: 2.5 });
  near(own.density, 103100 / 31000);
  near(sum(own.model.cells, (c) => c.density), 103100 + 103100 / 31);
  assert.equal(three.cells[0].density, 3); // the project's blocks are not changed
  assert.deepEqual([none.density, none.from], [null, null]);
});

test("a waste density typed in the tool wins for the waste; the blocks' own stay for the ore", () => {
  const w = weighedModel(three, "", { waste: "2.2" });
  assert.ok(w.model.cells.every((c) => c.oreDensity === 3 && c.density === undefined));
  assert.equal(w.from.waste, 2.2);
});

test("the source is said on the screen and in a file", () => {
  assert.equal(blockDensityText(densityRule(two.cells, "").from), "Block densities 2.6–4.1, mean 3.35.");
  assert.equal(blockDensityText(densityRule(gap.cells, "").from), "Block densities 2.6–4.1, mean 3.33. 1 without one left out.");
  assert.equal(blockDensityText(weighedModel(gap, "").from), "Block densities 2.6–4.1, mean 3.33. 1 without one at the mean.");
  assert.equal(blockDensityText(densityRule(two.cells, 2.5).from), "Your density, not the blocks'.");
  assert.equal(blockDensityText(null), "");
  assert.equal(densityFileText(densityRule(two.cells, "").from), "block densities 2.6 to 4.1, mean 3.35 t/m3, kept in the block model");
  assert.equal(densityFileText(densityRule(gap.cells, "").from), "block densities 2.6 to 4.1, mean 3.33 t/m3, kept in the block model; 1 block(s) without one left out");
  assert.equal(densityFileText(weighedModel(gap, "").from), "block densities 2.6 to 4.1, mean 3.33 t/m3, kept in the block model; 1 block(s) without one at the mean");
  assert.equal(densityFileText(densityRule(two.cells, 2.5).from), "2.5 t/m3, entered by the user, not the blocks' own");
  assert.equal(densityFileText(densityRule(bare.cells, 2.5).from), "2.5 t/m3, entered by the user");
  assert.equal(densityFileText(weighedModel(three, "", { waste: 2.2 }).from), "block densities 3, mean 3 t/m3, kept in the block model; waste 2.2 t/m3, entered by the user");
});

test("a shell of a value range: 96,000 t, 80,000 t with 2.5 typed for it, and its file says which", () => {
  // a layer of waste round the made-up body, so the shell closes
  const cells = [];
  for (let k = -1; k < 3; k++) for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) {
    const body = i >= 0 && i < 4 && j >= 0 && j < 4 && k >= 0 && k < 2;
    cells.push({ x: X + 5 + 10 * i, y: Y + 5 + 10 * j, z: 985 + 10 * k, dx: 10, dy: 10, dz: 10, value: body ? 2 : 0, density: body ? 3 : 2.2 });
  }
  const model = { id: "m2", name: "Made-up", cells }, r = voxelShell(model, { lo: 1, hi: Infinity }), { volumeM3, params } = shellRecord(model, { lo: 1, hi: Infinity }, r, false);
  const shell = { id: "s1", type: "geophysical_shell", params: { ...params, volumeM3: Math.round(volumeM3) } }, own = shellTonnes(shell, [model]);
  near(own.tonnes, 96000);
  assert.equal(blockDensityText(densityFrom("", own)), "Block densities 3, mean 3.");
  const typed = densityFrom(2.5, own);
  near(computeTonnage(volumeM3, typed.typed), 80000);
  assert.equal(blockDensityText(typed), "Your density, not the blocks'.");
  const lines = (over) => provenanceLines("shell", {}, { volumeM3, densityTPerM3: 2.5, densityOver: over }).join("\n");
  assert.match(lines(true), /Bulk density used for tonnage: 2\.5 t\/m3 \(entered by the user, not the blocks' own densities; assumed, not measured\)/);
  assert.match(lines(false), /2\.5 t\/m3 \(assumed, not measured\)/);
  assert.equal(densityFrom(3, own).over, undefined); // typed the same as the blocks' one density: nothing set aside
});

// ---- the pits: the whole body is ore (or its lower half, where said), under flat ground at 1,000 m
const G = () => 1000, base = { unit: "g/t", element: "Au", price: 2000, priceUnit: "oz", recovery: 90, miningCost: 3, processingCost: 15, slopeDeg: 45, revenueFactor: 1 };
const floor = []; for (let y = -60; y <= 100; y += 10) for (let x = -60; x <= 100; x += 10) floor.push(X + x, Y + y, x >= -5 && x <= 45 && y >= -5 && y <= 45 ? 980 : 1000);
const pits = (model, inputs) => {
  const w = modelWithCodeDensity(model, inputs, {}, [], []), run = { ...base, ...inputs, density: w.density, cells: w.model.cells };
  const d = benchedPit(shellFloors(Float64Array.from(floor), G), { groundAt: G, cells: w.model.cells, cutoff: 1, density: w.density, wasteDensity: inputs.wasteDensity || null, benchH: 10, berm: 3, batterDeg: 70 });
  const s = runPitSeries(run, [1], { groundAt: G });
  return { shell: runPitShell(run, { groundAt: G }), series: (s.runs || s.shells || s)[0], design: d.totals, from: w.from };
};

test("pit shell, nested pits and pit design: 96,000 t kept, 80,000 t typed, and a block with none at the mean", () => {
  for (const [model, typed, t] of [[three, "", 96000], [three, 2.5, 80000], [bare, 2.5, 80000], [two, "", 107200], [two, null, 107200], [gap, "", 103100 + 103100 / 31]]) {
    const r = pits(model, { density: typed });
    near(r.shell.oreT, t, "shell"); near(r.series.oreT, t, "nested"); near(r.design.oreT, t, "design");
  }
});

test("waste blocks with a density of their own weigh by it in the design as in the shell; a typed waste density wins for the waste", () => {
  const half = made((i, j, k) => (k ? 2 : 3), (i, j, k) => (k ? 0 : 2)); // ore below at 3.0, waste above at 2.0: mean 2.5
  const volume = (d) => pits(half, { density: 1 }).design.rockT - 32000 + d; // m³ of the design's rock outside the blocks (every rock at 1)
  const r = pits(half, { density: "" }), out = volume(0);
  near(r.design.oreT, 48000); near(r.shell.oreT, 48000);
  near(r.design.wasteT, 32000 + 2.5 * out);
  const w = pits(half, { density: "", wasteDensity: 2.2 });
  near(w.design.oreT, 48000); near(w.shell.oreT, 48000);
  near(w.design.wasteT, 2.2 * (16000 + out));
  near(w.shell.wasteT / r.shell.wasteT, 2.2 * (16000 + (r.shell.wasteT - 32000) / 2.5) / r.shell.wasteT, "shell waste");
  const typed = pits(half, { density: 2.5, wasteDensity: 2.2 });
  near(typed.design.oreT, 40000); near(typed.design.wasteT, 2.2 * (16000 + out));
});

test("a pit's files carry the density and its source; one saved before does not say", () => {
  assert.deepEqual(pitSettingsCells({ density: null, densityFrom: pits(two, { density: "" }).from }), { density_t_m3: 3.35, density_source: "block densities 2.6 to 4.1, mean 3.35 t/m3, kept in the block model" });
  assert.deepEqual(pitSettingsCells({ density: 2.5, densityFrom: pits(two, { density: 2.5 }).from }), { density_t_m3: 2.5, density_source: "2.5 t/m3, entered by the user, not the blocks' own" });
  assert.deepEqual(pitSettingsCells({ density: 2.5 }), { density_t_m3: 2.5 });
});

test("a pit whose model lost its densities, or is gone: the mean it was run with", () => {
  const { from } = pits(two, { density: "" });
  for (const m of [bare, null]) { const w = modelWithCodeDensity(m, { density: null, densityFrom: from }, {}, [], []); near(w.density, 3.35); assert.deepEqual(w.from, from); }
});

test("a pit area: the mean of the whole model, as the box shows it", () => {
  const cut = { ...two, cells: two.cells.slice(0, 20) };
  near(modelWithCodeDensity(cut, { density: "" }, {}, [], [], undefined, two).density, 3.35);
});

// ---- stopes, flat-body panels and solids from design strings: the whole body is above the cut-off
const box = { v: Float64Array.from([-1, -1, 979, 41, -1, 979, 41, 41, 979, -1, 41, 979, -1, -1, 1001, 41, -1, 1001, 41, 41, 1001, -1, 41, 1001].map((a, i) => a + [X, Y, 0][i % 3])), i: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) };
test("stope outlines, flat-body panels and design-string solids: 96,000 t kept, 80,000 t typed, and a block with none at the mean", () => {
  for (const [model, typed, t] of [[three, "", 96000], [three, "2.5", 80000], [bare, "2.5", 80000], [two, "", 107200], [gap, "", 103100 + 103100 / 31]]) {
    const w = weighedModel(model, typed), st = stopeOutlines(w.model, { cutoff: 1, levelH: 10, density: w.density });
    near(st.totals.tonnes, t, "stopes"); near(st.totals.oreTonnes, t, "stopes above the cut-off");
    const panels = gridPanels(blockModelGrid(w.model.cells, 1, { density: w.density }), { panelM: 40, gtCut: 1, density: w.density }).totals;
    near(panels.tonnes, t, "panels"); near(panels.grade, 2); near(panels.thick, 20);
    near(solidTonnage(box.v, box.i, w.model.cells, w.density).tonnes, t, "solid");
  }
});

test("a grade is the tonnes' mean where the densities differ", () => {
  const model = made((i, j, k) => (k ? 2 : 4), (i, j, k) => (k ? 1 : 4)), w = weighedModel(model, ""), by = (4 * 4 + 2 * 1) / 6; // by volume it would be 2.5
  near(stopeOutlines(w.model, { cutoff: 1, levelH: 20, density: w.density }).totals.grade, by);
  near(gridPanels(blockModelGrid(w.model.cells, 1, { density: w.density }), { panelM: 40, gtCut: 1, density: w.density }).totals.grade, by);
  near(solidTonnage(box.v, box.i, w.model.cells, w.density).meanGrade, by);
});

test("the stopes' worker gets each block's density, and a saved run says which one it took", () => {
  const c = blockColumnsOf(gap);
  assert.deepEqual([c.density[0], c.density[1], c.density[31]], [NaN, 4.1, 2.6]);
  const stope = (p) => ({ id: "a", type: "stope", params: { runId: "r1", tonnes: 10, ...p } }), { from } = weighedModel(two, "");
  assert.deepEqual(stopeRuns([stope({ density: null, densityFrom: from })])[0].densityFrom, from);
  assert.equal(stopeRuns([stope({ density: 2.5 })])[0].density, 2.5);
});

test("an exported pit, stope or solid says its density in words", () => {
  const text = provenanceLines("Stope", { tool: "stope outlines by level", densityFrom: weighedModel(two, "").from, inputs: { price: 5, densityFrom: weighedModel(two, 2.5).from } }, {}).join("\n");
  assert.match(text, /block densities 2\.6 to 4\.1, mean 3\.35 t\/m3, kept in the block model/);
  assert.match(text, /2\.5 t\/m3, entered by the user, not the blocks' own/);
});

test("the mining panes: the box starts empty with the mean in grey, and the source is saved and shown", () => {
  for (const f of ["StopesPane", "DesignStringsPane"]) {
    const s = readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8");
    assert.match(s, /weighedModel\(model, (f|solid)\.density\)/, f);
    assert.match(s, /placeholder(:|=\{keptMean \?) String\(\+keptMean\.toFixed\(2\)\)/, f);
    assert.match(s, /densityFrom: (res\.densityFrom|w\.from) \/\* #5762 \*\//, f);
    assert.match(s, /blockDensityText\(/, f);
  }
});
