// TASKS.csv #5757 — the lattice a range shell records (where its blocks start, and their size; #5727) stayed in the old coordinate system when the project moved to another:
// Undrilled zones then tested the shell on blocks beside the model's, or on 10 m blocks where the model's had become 3.05 m. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { undrilledZones, shellOwnCells, shellOrigin } from "../src/lib/undrilledZones.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { installEpsgRegistry, epsgRegistryLoaded } from "../src/lib/crsDefs.js";

if (!epsgRegistryLoaded()) installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const within = (a) => a >= 12 && a <= 16;
// 30 x 30 x 30 blocks of 10 (the shell's 125 are in the middle), its lower corner at (e, n)
const modelAt = (e, n) => {
  const cells = [];
  for (let k = 0; k < 30; k++) for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) cells.push({ x: e + 5 + i * 10, y: n + 5 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, value: [i, j, k].every(within) ? 5 : 1 });
  return { id: "m1", name: "Model A", cells };
};
const project = (epsg, e, n, forget = false) => {
  const m = modelAt(e, n), r = voxelShell(m, { lo: 3 }), { params } = shellRecord(m, { lo: 3, hi: Infinity }, r, false);
  if (forget) delete params.latticeOriginM; // a shell made before #5727
  return { project: { epsg }, collars: [{ hole_id: "DH-1", x: e + 150, y: n + 150, z: 400 }], voxelModels: [m], generatedSurfaces: [{ id: "s1", name: "shell", type: "geophysical_shell", vertices: r.positions, indices: r.indices, params }] };
};
const unitOf = (p) => { const s = p.generatedSurfaces[0]; return { ...s, positions: s.vertices }; };
// how far the lattice is from the faces of the model's own block in the middle of the shell, in blocks: 0 or whole
const beside = (p) => {
  const u = unitOf(p), o = shellOrigin(u, p.voxelModels), { cellM } = shellOwnCells(u), c = p.voxelModels[0].cells[14 + 30 * (14 + 30 * 14)], off = (v) => Math.abs(v - Math.round(v));
  assert.ok(Math.abs(cellM - c.dx) < 1e-3, `blocks of ${cellM}, the model's ${c.dx}`);
  return Math.max(off((c.x - c.dx / 2 - o[0]) / cellM), off((c.y - c.dy / 2 - o[1]) / cellM));
};
const count = (p) => { const u = unitOf(p), own = shellOwnCells(u); return undrilledZones({ solid: u, traces: [], coverM: 30, ...own, origin: shellOrigin(u, p.voxelModels) }); };

for (const forget of [false, true]) {
  const how = forget ? " (made before the lattice was recorded)" : "";
  test(`moved by a shift: the same blocks as before${how}`, () => {
    const was = project(26909, 500000, 6200000, forget), now = reprojectProject(was, 26909, 26909, { transform: (x, y) => [x + 1234.56, y - 777.77] }).fields;
    assert.ok(beside(was) < 1e-3);
    assert.ok(beside(now) < 1e-3, `${beside(now)} of a block beside the model's`);
    assert.equal(count(now).unitCells, count(was).unitCells);
  });
  test(`to the next UTM zone, the grid turned by 5 degrees: on the model's block in the middle of the shell${how}`, () => {
    const now = reprojectProject(project(26909, 687000, 6200000, forget), 26909, 26910).fields;
    assert.ok(beside(now) < 1e-3, `${beside(now)} of a block beside the model's`);
  });
  test(`out of feet: the blocks' size too${how}`, () => {
    const was = project(2285, 1640000, 300000, forget), now = reprojectProject(was, 2285, 6596).fields;
    assert.ok(beside(now) < 1e-3, `${beside(now)} of a block beside the model's`);
    const a = count(was), b = count(now);
    assert.equal(b.unitCells, a.unitCells);
    assert.ok(Math.abs(b.unitCells * b.cellVolume - 125 * now.voxelModels[0].cells[0].dx ** 2 * 10) < 1);
  });
}
test("the elevations, and a surface that records no lattice, are left alone", () => {
  const was = project(26909, 687000, 6200000);
  was.generatedSurfaces.push({ ...was.generatedSurfaces[0], id: "s2", params: { tool: "other" } });
  const [a, b] = reprojectProject(was, 26909, 26910).fields.generatedSurfaces;
  assert.equal(a.params.latticeOriginM[2], was.generatedSurfaces[0].params.latticeOriginM[2]);
  assert.equal(a.params.latticeSpacingM[2], 10);
  assert.deepEqual(b.params, { tool: "other" });
});
