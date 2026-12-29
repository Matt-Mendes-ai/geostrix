// TASKS.csv #5516 (Matt's yes, 2026-12-28) — a block-model file with nothing but rock units is a model of units: a colour and a name each, never a grade. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { guessBlockModelMapping, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { elementsToProjectObjects } from "../src/lib/omfImport.js";
import { parseGeoh5 } from "../src/lib/geoh5.js";
import { geoh5FixtureBytes } from "./helpers/geoh5Fixture.mjs";
import { withLook, unitLook } from "../src/lib/unitLook.js";
import { colorForLithology } from "../src/lib/layers.js";
import { categoricalModels, forwardModels, modelBody, typedColumn, unitChoices, unitModel, unitShares } from "../src/lib/geologyForward.js";
import { gradeCandidate, notOfferedGrades } from "../src/lib/gradeCandidate.js";
import { offersGradeTonnage } from "../src/lib/gradeTonnage.js";
import { tonnageModels } from "../src/lib/tonnageModels.js";
import { estimateSources } from "../src/lib/drillPlanner/predictionInputs.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

const grid = (n, over) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) out.push({ X: 500005 + i * 10, Y: 6200005 + j * 10, Z: 105 + k * 10, ...over(i, j, k) }); return out; };
const guess = (rows) => guessBlockModelMapping(Object.keys(rows[0]), rows);
const load = (rows, attrs, max = 1e6) => { const g = guess(rows); return importBlockModelAttrs(rows, "made_up", g.mapping, attrs || g.defaultAttributes, max); };
const model = (m, over = {}) => ({ id: "v1", name: `made_up (${m.attr})`, source: "csv", cells: m.cells, rockUnits: m.rockUnits, ...unitLook(m.units), ...over });
const label = (m) => m.cells.map((c) => m.valueLabels[c.value]);

test("#5516 only a file without a measurement is a model of units", () => {
  const text = grid(4, (i, j, k) => ({ CLASS: k ? "Measured" : "Indicated", LITH: i ? "Andesite" : "Dyke" })), g = guess(text);
  assert.equal(g.mapping.units, true);
  assert.deepEqual([g.attributes, g.defaultAttributes], [["LITH", "CLASS"], ["LITH"]], "the rock first");
  assert.deepEqual(guess(grid(4, (i) => ({ ROCKCODE: 10 * (i % 3) }))).defaultAttributes, ["ROCKCODE"], "codes, by the column's name");
  // a grade, however few and whole its values, is what it always was
  for (const [name, f] of [["AU", (i) => i], ["SB_PPM", (i) => 5 * i], ["VALUE", (i) => i]]) {
    const q = guess(grid(4, (i) => ({ [name]: f(i), LITH: i ? "A" : "B", ZONE: i })));
    assert.ok(!("units" in q.mapping), name); assert.ok(q.attributes.includes(name) && !q.attributes.includes("LITH"));
  }
  assert.ok(!("units" in guess(grid(5, (i, j, k) => ({ NAME: `b${i}-${j}-${k}` }))).mapping), "a name for each block is no unit");
  assert.ok(!("units" in guess(grid(4, () => ({}))).mapping));
});

test("#5516 CSV: a cell is its unit; the blocks without one are kept for the calculation, not drawn", () => {
  const rows = grid(6, (i, j, k) => ({ LITH: k === 5 ? "" : i < 2 ? "Dyke" : "Andesite", ROCK: 100 + (j % 2) })), [m] = load(rows), v = model(m);
  assert.deepEqual(m.units, ["Andesite", "Dyke"]);
  assert.deepEqual(label(v), rows.filter((r) => r.LITH).map((r) => r.LITH));
  assert.deepEqual([v.cells.length, m.rockUnits.n, m.rockUnits.shown], [180, 216, "LITH"]);
  assert.deepEqual(v.cells[0], { x: 500005, y: 6200005, z: 105, dx: 10, dy: 10, dz: 10, value: 2 });
  assert.ok(v.stops.every((s) => s.color === colorForLithology(s.label)), "the colours of the logs");
  assert.equal(load(rows, ["LITH", "ROCK"]).length, 2, "a model a column ticked");
});

test("#5516 CSV over the budget: each merged block is one of the units, that with most volume", () => {
  const rows = grid(8, (i, j, k) => ({ ROCKTYPE: k % 2 === 0 || (i + j) % 2 ? 10 : 30 })), [m] = load(rows, null, 64);
  assert.ok(m.factors && m.cells.length <= 64);
  assert.deepEqual([...new Set(m.cells.map((c) => m.units[c.value - 1]))], ["10"]);
});

test("#5516 CSV: a block listed twice with two units is refused by name", () => {
  const rows = grid(3, (i) => ({ LITH: i ? "A" : "B" })), [m] = load([...rows, { ...rows[0], LITH: "C" }]);
  assert.equal(m.repeats.differ, 1); assert.ok(!m.cells);
});

test("#5516 the tools that expect a grade leave it out and say so", () => {
  const v = model(load(grid(4, (i) => ({ CODE: i })))[0]), isUnits = (x) => categoricalModels([v]).includes(x);
  assert.deepEqual(categoricalModels([v]), [v]);
  assert.equal(gradeCandidate(v, isUnits), false);
  assert.deepEqual(notOfferedGrades([v], isUnits), { units: [], other: [v.name], turned: [] }, "pits, nested pits and stopes print this");
  assert.equal(offersGradeTonnage(v, { categorical: !!v.valueLabels }), false);
  assert.deepEqual(tonnageModels([v]), []);
  assert.deepEqual(estimateSources([v]), []);
});

test("#5516 the forward model takes it at the column it draws; saved and reopened the same", () => {
  const m = model(load(grid(4, (i, j, k) => ({ LITH: k === 3 ? "" : i ? "Andesite" : "Sulphide", ZONE: j })))[0]);
  const [v] = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([m]))));
  assert.deepEqual(forwardModels([v]), [v]);
  assert.deepEqual(unitChoices(v).map((c) => c.name), ["LITH", "ZONE"]);
  assert.equal(typedColumn([], v), "LITH");
  assert.equal(typedColumn([{ id: "v1", column: "ZONE", method: "grav" }], v), "ZONE");
  const view = unitModel(v, "LITH");
  assert.equal(unitShares(view).none.cells, 16);
  const { cells } = modelBody(view, { 1: 2.7, 2: 4.2 }, 2.7);
  assert.equal(cells.length, 12); assert.ok(cells.every((c) => Math.abs(c[6] - 1.5) < 1e-9));
  assert.equal(unitChoices({ ...v, rockUnits: undefined }), null, "GeoStrix's own units have no columns to choose from");
});

const N = 32, volume = (attributes, over = {}) => ({ kind: "volume", name: "BM", description: "", origin: [500000, 6200000, 0], tensor_u: [10, 10, 20, 20], tensor_v: [10, 10], tensor_w: [5, 5, 5, 5], axis_u: [1, 0, 0], axis_v: [0, 1, 0], axis_w: [0, 0, 1], attributes, ...over });
const of = (f) => Array.from({ length: N }, (_, i) => f(i));
const lith = { name: "Lithology", kind: "category", values: of((i) => (i % 8 === 0 ? "" : i < 16 ? "Granite" : "Schist")), colors: of((i) => (i < 16 ? [255, 0, 10] : [0, 128, 0])) };
const zone = { name: "Zone", kind: "numeric", values: of((i) => (i % 8 === 0 ? -99999 : i % 2 ? 30 : 10)) };

test("#5516 OMF: a volume of units alone is a model of units, in the file's own colours, and its other column can be added", () => {
  const { voxelModels: [m], skipped, choices } = elementsToProjectObjects([volume([zone, lith])], 1e6), v = withLook(m);
  assert.deepEqual(skipped, []);
  assert.equal(v.name, "BM (Lithology)");
  assert.deepEqual(v.stops, [{ value: 1, color: "#ff000a", label: "Granite" }, { value: 2, color: "#008000", label: "Schist" }]);
  assert.deepEqual(label(v), lith.values.filter(Boolean));
  assert.ok(!("look" in v)); assert.deepEqual(categoricalModels([v]), [v]);
  assert.deepEqual(choices, [{ volume: "BM", shown: "Lithology", attributes: ["Lithology", "Zone"] }]);
  const other = elementsToProjectObjects([volume([zone, lith])], 1e6, { volume: "BM", attribute: "Zone", volumesOnly: true }).voxelModels[0];
  assert.deepEqual(Object.values(withLook(other).valueLabels), ["10", "30"]);
  assert.equal(other.rockUnits.shown, "Zone");
});

test("#5516 OMF: with a grade among the attributes the volume is what it was", () => {
  const au = { name: "Au", kind: "numeric", values: of((i) => i) }, m = elementsToProjectObjects([volume([lith, au])], 1e6).voxelModels[0];
  assert.equal(m.name, "BM (Au)"); assert.ok(!("look" in m) && !("shown" in m.rockUnits));
});

test("#5516 OMF of units merged, cropped and turned", () => {
  const joined = elementsToProjectObjects([volume([lith])], 8);
  assert.ok(joined.voxelModels[0].cells.length <= 8 && joined.voxelModels[0].cells.every((c) => c.value === 1 || c.value === 2));
  assert.match(joined.notes.join(" "), /merged by the unit with most volume/);
  const all = new Map(elementsToProjectObjects([volume([lith])], 1e6).voxelModels[0].cells.map((c) => [`${c.x},${c.y},${c.z}`, c.value]));
  const part = elementsToProjectObjects([volume([lith])], 1e6, { crop: { x0: 500012, x1: 500045, y0: 6200000, y1: 6200030 } }).voxelModels[0];
  assert.ok(part.cells.length > 0 && part.cells.length < all.size);
  part.cells.forEach((c) => assert.equal(c.value, all.get(`${c.x},${c.y},${c.z}`)));
  const c = Math.cos(0.5), s = Math.sin(0.5), turned = elementsToProjectObjects([volume([lith], { axis_u: [c, s, 0], axis_v: [-s, c, 0] })], 1e6).voxelModels[0];
  assert.equal(turned.cells.length, 28); assert.equal(turned.rockUnits.rotated, true);
});

test("#5516 geoh5 takes the same path: its reference data alone is a model of units", async () => {
  const { elements } = await parseGeoh5(await geoh5FixtureBytes({ blockUnits: true })), bm = elements.find((e) => e.kind === "volume" && e.attributes.some((a) => a.kind === "string"));
  const { voxelModels: [m] } = elementsToProjectObjects([{ ...bm, attributes: bm.attributes.filter((a) => a.kind === "string") }], 1e6, {}, "geoh5"), v = withLook(m);
  assert.equal(v.source, "geoh5"); assert.ok(v.cells.length > 0 && label(v).every(Boolean)); assert.deepEqual(categoricalModels([v]), [v]);
});

test("#5516 the typical densities and susceptibilities are on the help card in every language", async () => {
  const { readFileSync } = await import("node:fs");
  for (const l of ["", "es/", "pt-br/", "fr/", "ar/"]) {
    const page = readFileSync(new URL(`../website/${l}help/geophysics/mag-grav-inversion.html`, import.meta.url), "utf8"), card = page.slice(0, page.indexOf('data-fold="'));
    assert.match(card, /3[.,]5–4[.,]5/, l); assert.match(card, /0[.,]001–0[.,]01/, l);
    if (l) assert.doesNotMatch(card, /massive sulphide 3.5/, "not in English");
  }
});

test("#5516 a pane whose title is split in two names its help page, or it has no ?", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  let n = 0;
  for (const f of readdirSync(new URL("../src/", import.meta.url), { recursive: true }).filter((q) => /\.jsx$/.test(q))) for (const tag of readFileSync(new URL(`../src/${String(f).replace(/\\/g, "/")}`, import.meta.url), "utf8").match(/<TaskPaneHeader [^\n]*titleAndSub\([^\n]*/g) || []) { n++; assert.match(tag, /helpId=/, `${f}: ${tag.slice(0, 120)}`); }
  assert.ok(n >= 2);
});
