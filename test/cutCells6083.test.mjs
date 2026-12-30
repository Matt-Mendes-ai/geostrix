// TASKS.csv #6083 — a magnetic model's cells beside a sensor end at the ground: the same bottom, a lower top. Everything that needs one regular grid
// still reads the model, volumes stay as cut, and a file of whole cells says so. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { wholeCells, wholeCellsNote } from "../src/lib/cutCells.js";
import { resultToVoxelModel } from "../src/lib/inversion.js";
import { blockModelLattice } from "../src/lib/estimationMeta.js";
import { modelLevels, defaultPlanLevel, topLevelWithValues } from "../src/lib/surfacePlan.js";
import { rectilinearGrid, buildExposedFaces } from "../src/lib/voxelFaces.js";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { shellFills } from "../src/lib/undrilledZones.js";
import { volumeElementFromModel } from "../src/lib/omfWriter.js";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { ubcOctreeFromCells } from "../src/lib/ubcOctree.js";
import { blockCalc, calcModelRecord, joinRefusal } from "../src/lib/blockCalc.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";
import { voxelColumnRL } from "../src/lib/evidenceSources.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

const X = 500000, Y = 6200000, D = 20;
// 6 x 5 x 4 cells of 20 m; the top ones of the first two columns end 5 m and 13 m over their bottom
const cutTo = new Map([["0,0,3", 5], ["1,0,3", 13]]);
function result(cut = cutTo) {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], value: [], support: [] };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 4; k++) {
    const h = cut.get(`${i},${j},${k}`) ?? D;
    c.x.push(X + (i + 0.5) * D); c.y.push(Y + (j + 0.5) * D); c.z.push(900 + k * D + h / 2); c.dx.push(D); c.dy.push(D); c.dz.push(h);
    c.value.push(k === 3 ? 0.05 : 0.01); c.support.push(1);
  }
  return { method: "mag", style: "smooth", cells: c, mesh: { cutAtGround: cut.size, takenOut: 0 } };
}
const modelOf = (cut) => ({ id: "m", ...resultToVoxelModel(result(cut), { surveyName: "Made up" }) });
const model = modelOf(), full = modelOf(new Map());

test("the model says how many are cut, keeps them as cut, and a model with none is as before", () => {
  assert.equal(model.cutCells, 2);
  assert.equal("cutCells" in full, false);
  assert.equal(wholeCells(full), full.cells, "the same array");
  assert.equal(wholeCellsNote(full), "");
  const whole = wholeCells(model);
  assert.deepEqual(whole.map((c) => [c.x, c.y, c.z, c.dz]), full.cells.map((c) => [c.x, c.y, c.z, c.dz]));
  assert.equal(whole.filter((c, i) => c !== model.cells[i]).length, 2, "the others are the model's own");
  assert.equal(model.cells.filter((c) => c.dz < D).length, 2);
});
test("saved and opened again: still cut, still counted", () => {
  const back = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([model]))))[0];
  assert.equal(back.cutCells, 2);
  assert.deepEqual(back.cells.map((c) => c.dz), model.cells.map((c) => c.dz));
  assert.ok(blockModelLattice(back));
});
test("the plan's levels, the lattice and the joins are the whole cells'", () => {
  assert.deepEqual(modelLevels(model), modelLevels(full));
  assert.equal(defaultPlanLevel(model), defaultPlanLevel(full));
  assert.equal(topLevelWithValues(model), topLevelWithValues(full));
  assert.deepEqual(blockModelLattice(model), blockModelLattice(full));
  assert.equal(joinRefusal(blockModelLattice(full), model), null);
});
test("a calculated model: the same blocks, as cut", async () => {
  const inputs = [{ var: "a", model }, { var: "b", model: { ...full, id: "n", name: "B" } }], r = await blockCalc(inputs, "a + b");
  assert.equal(r.blocks, 120);
  const rec = calcModelRecord({ name: "Sum", unit: "SI", formula: "a + b", inputs, result: r });
  assert.equal(rec.cutCells, 2);
  assert.ok(blockModelLattice(rec));
});
test("drawn: closed over the cut cells, with the block beside them showing over their tops", () => {
  const G = rectilinearGrid(model.cells, { whole: wholeCells(model) }), F = rectilinearGrid(full.cells);
  assert.ok(G);
  assert.equal(rectilinearGrid(model.cells), null, "without the whole cells: no grid");
  const o = { x: X, y: Y, z: 900 }, a = buildExposedFaces(model.cells, G, o, () => [200, 0, 0]), b = buildExposedFaces(full.cells, F, o, () => [200, 0, 0]);
  // between the two cut ones (the taller shows), and from 1,0 to 2,0 and from both to the row behind: every side face against a cut cell is drawn, from both
  assert.equal(b.faces, 2 * (6 * 5 + 6 * 4 + 5 * 4));
  assert.equal(a.faces, b.faces + 2 + 3, "the pair both ways, and the three full neighbours' faces");
  const tops = new Set();
  for (let v = 0; v < a.positions.length / 3; v++) if (a.normals[v * 3 + 1] > 0.5) tops.add(Math.round(a.positions[v * 3 + 1]));
  assert.deepEqual([...tops].sort((p, q) => p - q), [65, 73, 80]);
});
test("a shell: one can be made, its volume is the blocks' as cut, and Undrilled zones counts them so", () => {
  const r = voxelShell(model, { lo: 0.03 });
  assert.ok(r);
  assert.equal(r.cellsInside, 30);
  assert.ok(Math.abs(r.cellVolumeM3 - (30 * 8000 - 400 * (15 + 7))) < 1e-6);
  const u = { positions: r.positions, params: shellRecord(model, { lo: 0.03, hi: Infinity }, r, false).params }, f = shellFills(u, [model]);
  assert.deepEqual([...f].filter((_, i) => i % 4 === 3).sort(), [0.25, 0.65]);
  assert.ok([...f].filter((_, i) => i % 4 === 2).every((z) => z === 970), "at the whole block's centre, where the run's grid has it");
});
test("the mean over depth counts what is left of a cut cell", () => {
  const g = { nx: 1, ny: 1, x0: X + 10, yTop: Y + 10, dx: D, dy: D }, a = voxelColumnRL(g, model, "mean").value[0], b = voxelColumnRL(g, full, "mean").value[0];
  assert.ok(Math.abs(a - (0.03 + 0.05 * 0.25) / 3.25) < 1e-6);
  assert.ok(Math.abs(b - 0.02) < 1e-6);
});
test("OMF: whole blocks, each with its share under the ground, and it says so", () => {
  const r = volumeElementFromModel(model), share = r.element.data.find((d) => d.name === "ground_share").values;
  assert.deepEqual(r.shape, [6, 5, 4]);
  assert.deepEqual([...share].filter((v) => v < 1).sort(), [0.25, 0.65]);
  assert.match(r.element.description, /2 cells beside sensors end at the ground in GeoStrix; here they are whole/);
  assert.equal(volumeElementFromModel(full).element.data.some((d) => d.name === "ground_share"), false);
});
test("the export zip: UBC files as before, the shares beside them, a line in provenance.txt", async () => {
  const text = async (z, end) => { const e = await readZipEntries(z.zip, /./), k = z.files.find((f) => f.endsWith(end)); return new TextDecoder().decode(e.get ? e.get(k) : e[k]); };
  const a = await buildModelExportZip({ ...model, params: {} }, 32609), b = await buildModelExportZip({ ...full, params: {} }, 32609);
  assert.equal(a.error, undefined);
  assert.equal(await text(a, ".msh"), await text(b, ".msh"));
  assert.deepEqual(a.files.filter((n) => !b.files.includes(n)).map((n) => n.replace(/^.*_ground/, "_ground")), ["_ground_share.mod"]);
  assert.match(await text(a, "provenance.txt"), /Cells cut at the ground: 2 cells .* so they stand above it\..*_ground_share\.mod/);
  assert.doesNotMatch(await text(b, "provenance.txt"), /cut at the ground/);
});
test("an octree model: the UBC OcTree files are of whole cells", () => {
  assert.ok(ubcOctreeFromCells(model.cells).error);
  assert.equal(ubcOctreeFromCells(wholeCells(model)).error, undefined);
});
test("VTK: each block as cut", () => {
  assert.equal(blockModelToVtk(model).kind, "voxels");
  assert.equal(blockModelToVtk(full).kind, "image");
});
