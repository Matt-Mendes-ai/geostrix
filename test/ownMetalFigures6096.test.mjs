// TASKS.csv #6096 (found by side 6; in released versions too) — a gold and silver estimate in one run: silver kept gold's composites' grades and metal carriers number for number, and Grade-tonnage
// read them (its Composites / blocks column and "Half of the metal is in k of n composites"). Each element now has its own; a set saved before says "Not recorded". SYNTHETIC drilling only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { runEstimation } from "../src/lib/estimationClient.js";
import { metalRecord } from "../src/lib/metalCarriers.js";
import { MEMBER_OWN_KEYS, ownRecord } from "../src/lib/estimateSet.js";
import { gradeCautions } from "../src/lib/gradeCautions.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// nine holes, 2 m composites; gold in one 50 g/t composite, silver spread evenly: their metal is carried very differently
const au = [], AG = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let z = -1; z > -60; z -= 2) { au.push({ hole_id: `H${i}${j}`, x: 20 * i, y: 20 * j, z, value: i === 1 && j === 1 && z === -31 ? 50 : 0.05, length: 2, domain: z > -25 ? "OX" : "FR" }); AG.push(20 + 5 * rnd()); }
const ag = au.map((p, i) => ({ ...p, value: AG[i] })), bounds = { xmin: -5, xmax: 45, ymin: -5, ymax: 45, zmin: -60, zmax: 0 };
const base = { bounds, cellSize: 5, searchRadius: 40, maxSamples: 12, carry: true };
const near = (a, b, label) => { assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9 * (1 + Math.abs(b[i]))) assert.fail(`${label}: ${i}: ${a[i]} against ${b[i]}`); };

test("silver estimated in gold's search is credited with its own metal, as in a run of its own (inverse distance, nearest, MLS, by domain, inside a solid)", () => {
  const v = [[10, 10, -40], [30, 10, -40], [30, 30, -40], [10, 30, -40], [10, 10, -20], [30, 10, -20], [30, 30, -20], [10, 30, -20]].flat(), f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flat();
  const carryInside = { positions: Float32Array.from(v), indices: Uint32Array.from(f) };
  for (const [label, o] of [["idw2", { method: "idw2" }], ["idw3", { method: "idw3" }], ["nn", { method: "nn" }], ["mls1", { method: "mls1" }], ["domains", { method: "idw2", restrictToDomain: true }], ["solid", { method: "idw2", carryInside }]]) {
    const r = estimateBlockModel(au, { ...base, ...o, columns: true, members: { values: [Float64Array.from(AG)] } }), own = estimateBlockModel(ag, { ...base, ...o, columns: true });
    assert.equal(r.memberCarry.length, 1); near(r.memberCarry[0], own.carry, label); near(r.carry, estimateBlockModel(au, { ...base, ...o, columns: true }).carry, `${label}: gold unchanged`);
    if (label !== "nn" && label !== "solid") assert.ok(metalRecord("Au", au, r.carry).metalCarriers.halfFrom * 5 < metalRecord("Ag", ag, r.memberCarry[0]).metalCarriers.halfFrom, label);
  }
  assert.equal(estimateBlockModel(au, { ...base, method: "idw2", carry: false, columns: true, members: { values: [Float64Array.from(AG)] } }).memberCarry, undefined, "not asked for, not worked out");
});
test("the run hands the members' credits on; the worker transfers them", async () => {
  const r = await runEstimation("block", au, { ...base, method: "idw2", members: { values: [Float64Array.from(AG)] } }), own = await runEstimation("block", ag, { ...base, method: "idw2" });
  near(r.memberCarry[0], own.carry, "client"); assert.match(read("../src/lib/estimation.worker.js"), /\(result\.memberCarry \|\| \[\]\)\.map\(\(a\) => a\.buffer\)/);
});
test("the record says whose figures they are", () => {
  const { compositeGrades: g, metalCarriers: c } = metalRecord("Ag", ag, estimateBlockModel(ag, { ...base, method: "idw2" }).carry, "Shell");
  assert.deepEqual([g.element, g.n, g.quantiles.length, c.element, c.composites, c.inside], ["Ag", ag.length, 200, "Ag", ag.length, "Shell"]);
  assert.ok(g.quantiles[0] >= 20 && g.quantiles[199] <= 25, "silver's grades, not gold's"); assert.equal("inside" in metalRecord("Ag", ag, null).compositeGrades, false); assert.equal(metalRecord("Ag", ag, null).metalCarriers, undefined);
});

const set = { id: "s", elements: ["Au", "Ag"], primary: "Au" }, kept = { compositeGrades: { quantiles: [0.1, 5], n: 270 }, metalCarriers: { halfFrom: 1, composites: 270, tenHighestShare: 0.9 }, estimateCheck: { departPct: 40, blocks: 9 }, drilledBlocks: { holes: 9, holesWithNone: 0 } };
test("a set saved before: silver's borrowed figures are left out and said so, with no caution from them; gold and a model outside a set keep theirs", () => {
  const cautions = (p) => gradeCautions({ params: ownRecord(p).params, tr: (s) => s, fmtNum: String }), old = { element: "Ag", unit: "ppm", set, capValue: 90, ...kept }, r = ownRecord(old);
  assert.equal(r.notRecorded, true); assert.deepEqual(Object.keys(r.params), ["element", "unit", "set", "capValue"]); assert.ok(old.metalCarriers, "the model itself is not changed"); assert.deepEqual(cautions(old), []);
  for (const p of [{ element: "Au", set, ...kept }, { element: "Au", ...kept }]) { assert.deepEqual(ownRecord(p), { params: p, notRecorded: false }); assert.equal(cautions(p).length, 2); }
  const half = ownRecord({ ...old, ownChecks: true }); assert.deepEqual([half.notRecorded, !!half.params.estimateCheck, !!half.params.metalCarriers], [true, true, false], "saved between #6077 and #6096");
  const now = { ...old, ownChecks: true, compositeGrades: { ...kept.compositeGrades, element: "Ag" }, metalCarriers: { ...kept.metalCarriers, element: "Ag" } }; assert.equal(ownRecord(now).params, now);
  assert.deepEqual(ownRecord({ element: "Ag", set }), { params: { element: "Ag", set }, notRecorded: false }, "nothing kept, nothing to say"); assert.deepEqual(ownRecord(undefined), { params: {}, notRecorded: false });
});
test("the dialog: no figure of the first element is left on the others, and each is worked out from the element's own composites", () => {
  for (const k of ["compositeGrades", "metalCarriers", "holeIds", "readingsUnderCoverage", "compositingSkipped", "varianceScale", "krigingDrift", "keptAboveCollarSurface", "estimateCheck", "drilledBlocks", "farShare"]) assert.ok(MEMBER_OWN_KEYS.includes(k), k);
  const m = read("../src/components/GradeEstimationModal.jsx");
  assert.match(m, /\.\.\.metalRecord\(el, mp, me\.carry, msh\?\.name\), holeIds: \[\.\.\.new Set\(mp\.map\(\(q\) => q\.hole_id\)\)\]/); assert.match(m, /carry: true, \.\.\.\(msh\?\.solid \? \{ carryInside: msh\.solid \} : \{\}\) \/\* #6096 \*\/ \}/, "an element with a run of its own is credited too");
  const g = read("../src/components/GradeTonnageModal.jsx"); assert.match(g, /ownRecord\(model\?\.params\)/); assert.match(g, /gradeCautions\(\{ params: ownP,/); assert.doesNotMatch(g, /params\??\.(compositeGrades|metalCarriers|estimateCheck)/);
});
