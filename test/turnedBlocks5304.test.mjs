// TASKS.csv #5304 — a block model turned onto a mine grid, at any turn: pits, stopes, grade shells, UBC and slice export, joins and density from a model say "Estimate
// again" (lib/turnedBlocks.js); Grade-tonnage and an estimate set's other elements are unchanged. SYNTHETIC blocks; the move is the app's own.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { mineGridFields } from "../src/lib/mineGridCopy.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { blocksRefused, isTurned } from "../src/lib/turnedBlocks.js";
import { gradeCandidate, notOfferedGrades } from "../src/lib/gradeCandidate.js";
import { blockCalc, calcModelRecord, joinRefusal } from "../src/lib/blockCalc.js";
import { joinLattice, setMembersOf, withSetColumns } from "../src/lib/estimateSet.js";
import { applyLimits, setJoin } from "../src/lib/setLimits.js";
import { blockModelLattice } from "../src/lib/estimationMeta.js";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";
import { makeVoxelShellWith } from "../src/modules/viewer/voxelShellRun.js";

const X = 648000, Y = 5349000, SAY = "Estimate again: the blocks are turned.";
const cells = (of) => Array.from({ length: 10 * 12 * 3 }, (_, n) => { const i = n % 10, j = Math.floor(n / 10) % 12, k = Math.floor(n / 120); return { x: X + 10 + 20 * i, y: Y + 10 + 20 * j, z: 200 + 4 * k, dx: 20, dy: 20, dz: 4, value: of(i, j, k) }; });
const inside = (i, j) => i > 2 && i < 8 && j > 2 && j < 9;
const model = (id, element, unit, of, more = {}) => ({ id, name: id, source: "estimate-idw2", min: 0, max: 70, cells: cells(of), params: { tool: "Grade estimation", element, unit, set: { id: "s", elements: ["Fe", "SiO2"], primary: "Fe" } }, ...more });
const models = () => [model("Fe", "Fe", "%", (i, j, k) => (inside(i, j) ? 60 + k : 20)), model("SiO2", "SiO2", "%", (i, j) => i + j), { ...model("SG", "Density", "t/m³", () => 3), params: { element: "Density", unit: "t/m³" } }];
async function moved(rotationDeg, list = models()) {
  const p = emptyFields(); p.voxelModels = list;
  p.project = { ...p.project, name: "SYN", epsg: 26917, crsSet: true, mineGrid: { name: "Mine", tie: tieFromOrigin({ lx: 5000, ly: 8000, wx: X, wy: Y, rotationDeg, scale: 1, epsg: 26917 }) } };
  return JSON.parse(JSON.stringify((await mineGridFields(p)).fields.voxelModels)); // as read back from its file
}
const shellOf = async (m) => { const said = [], added = []; await makeVoxelShellWith({ setNotices: (f) => said.push(...f([])), addUndrilledSolid: (s) => added.push(s) }, { ...m, threshold: 55, rangeMax: 70 }); return { said: said.map((n) => n.text ?? n).join(" "), added }; };

test("before the move every one of these works; at any turn each says the same sentence", async () => {
  const was = models();
  assert.ok(gradeCandidate(was[0])); assert.equal(blocksRefused(...was), null); assert.equal((await shellOf(was[0])).added.length, 1); assert.ok((await buildModelExportZip(was[0], 26917)).zip);
  assert.equal(joinRefusal(blockModelLattice(was[0]), was[1]), null);
  for (const deg of [0.5, 24.3, 90, -31]) {
    const [fe, si] = await moved(deg), at = `${deg} degrees`;
    assert.ok(isTurned(fe), at);
    // pits and stopes: not offered, with the sentence in place of "not a grade"; and a run that already holds one stops
    assert.equal(gradeCandidate(fe), false, at);
    assert.deepEqual(notOfferedGrades([fe, si]), { units: [], other: [], turned: ["Fe", "SiO2"] }, at);
    assert.equal(blocksRefused(null, was[1], fe), `Fe: ${SAY}`, at);
    const shell = await shellOf(fe); assert.equal(shell.added.length, 0, at); assert.ok(shell.said.includes(SAY), shell.said);
    assert.deepEqual(await buildModelExportZip(fe, 26917), { error: SAY }, at);
    assert.equal(joinRefusal(null, si, { firstIrregular: true }), SAY, at); assert.equal(joinRefusal(blockModelLattice(was[0]), si), SAY, at);
  }
});

test("Grade-tonnage is unchanged, with the set's other elements beside it and as limits", async () => {
  const was = models(), sum = (m, list) => gradeTonnageTable(list || m.cells, { cutoffs: [0, 30, 61], density: 3, unit: "%" }).map((r) => [r.blocks ?? r.count, r.tonnes, r.grade ?? r.meanGrade].map((v) => +Number(v).toFixed(6)));
  const limited = (m, all) => { const o = setMembersOf(m, all); assert.deepEqual(o.map((x) => x.name), ["SiO2"]); return applyLimits(m.cells, setJoin(joinLattice(m), o.map((x) => ({ element: "SiO2", unit: "%", name: x.name, cells: x.cells }))), [{ op: "max", value: 9 }]).cells; };
  const extra = (m, all) => { const w = withSetColumns(m, all); return m.cells.map((c) => w.exportExtra[0].get(c)); };
  for (const deg of [0.5, 24.3]) {
    const now = await moved(deg);
    assert.deepEqual(sum(now[0]), sum(was[0]), `${deg} degrees`);
    assert.ok(limited(was[0], was).length > 50); assert.deepEqual(sum(null, limited(now[0], now)), sum(null, limited(was[0], was)));
    assert.deepEqual(extra(now[0], now), extra(was[0], was));
  }
  // a member estimated again on the copy is on a grid of its own: no longer one set with the turned ones
  const now = await moved(24.3); assert.deepEqual(setMembersOf({ ...now[0], cells: was[0].cells, turnedDeg: undefined }, now), []);
});

test("one turned model is still calculated alone, and the new model keeps the mark; VTK still writes every block", async () => {
  const [fe] = await moved(24.3); assert.equal(joinRefusal(null, fe, { first: true }), null);
  const inputs = [{ var: "Fe", model: fe }], result = await blockCalc(inputs, "Fe * 2");
  assert.equal(calcModelRecord({ name: "Double", unit: "%", formula: "Fe * 2", inputs, result }).turnedDeg, fe.turnedDeg);
  const plain = [{ var: "Fe", model: models()[0] }]; assert.equal("turnedDeg" in calcModelRecord({ name: "D", unit: "%", formula: "Fe * 2", inputs: plain, result: await blockCalc(plain, "Fe * 2") }), false);
  const v = blockModelToVtk(fe, "t"); assert.notEqual(v.kind, "image");
});

test("each run that needs the blocks side by side asks first; the density menu and the model's card say it too", () => {
  const src = (f) => fs.readFileSync(`src/components/${f}.jsx`, "utf8");
  for (const f of ["PitShellPane", "NestedPitsPane", "PitDesignPane", "StopesPane", "DesignStringsPane"]) { assert.match(src(f), /const twice = blocksRefused\(model/, f); assert.match(src(f), /if \(twice\) \{[^}]*return;/, f); }
  assert.match(src("NotOfferedGrades"), /turned\.length > 0 && .*turnedText\(\)/);
  assert.match(src("GradeTonnageModal"), /turnedDensity && <option disabled>\{turnedText\(\)\}<\/option>/);
  assert.match(src("BlockModelCard"), /isTurned\(model\) && <small data-turned=/);
});
