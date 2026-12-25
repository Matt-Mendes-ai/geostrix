// TASKS.csv #5761 — a block model that lists a block twice: "Shell at this range" counted it twice in its volume and tonnes, Grade-tonnage once (#5549). Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { settleShells, shellFigure, shellAsMade, withShell } from "../src/lib/shellVolume.js";
import { shellTonnes } from "../src/lib/shellTonnes.js";
import { shellCellsVolume, shellFills } from "../src/lib/undrilledZones.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { repeatedBlocks } from "../src/lib/repeatedBlocks.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { makeVoxelShellWith } from "../src/modules/viewer/voxelShellRun.js";

const cells = [];
for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
  const body = [i, j, k].every((a) => a === 2 || a === 3);
  cells.push({ x: 500005 + i * 10, y: 6200005 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, value: body ? 5 : 1, density: 3, ...(body && k === 3 ? { coverage: 0.5 } : {}) });
}
const body = cells.filter((c) => c.value === 5), M3 = 6000; // 4 whole blocks and 4 half ones
const one = { id: "m1", name: "Model A", property: "Zn", cells }, twice = { ...one, cells: [...cells, ...body.map((c) => ({ ...c }))] };
const clash = { ...one, cells: [...cells, { ...body[0], value: 7 }] };
const made = (model, largestOnly = false) => {
  const r = voxelShell(model, { lo: 3, largestOnly }), { volumeM3, params } = shellRecord(model, { lo: 3, hi: Infinity }, r, largestOnly && r.bodies > 1);
  return { id: "s1", name: "shell", type: "geophysical_shell", params: { ...params, volumeM3: Math.round(volumeM3) } };
};
const asSaved = { id: "s1", name: "shell", type: "geophysical_shell", params: { model: "Model A", modelId: "m1", property: "Zn", rangeLow: 3, rangeHigh: null, cellsInRange: 16, cellVolumeM3: 2 * M3, volumeM3: 7300, largestBodyOnly: false } };

test("#5761 the shell's blocks, volume and tonnes count a repeated block once, as Grade-tonnage does", () => {
  const s = made(twice), t = shellTonnes(s, [twice]);
  assert.equal(s.params.cellsInRange, 8); assert.equal(shellFigure(s).m3, M3); assert.equal(t.tonnes, M3 * 3);
  const row = gradeTonnageTable(repeatedBlocks(twice.cells).cells, { cutoffs: [3], density: 3 });
  const gt = (row.rows || row)[0]; assert.ok(Math.abs(gt.tonnes - t.tonnes) < 1e-6, JSON.stringify(gt));
});

test("#5761 the drawn surface is the one of the model without the repeats", () => {
  const a = voxelShell(one, { lo: 3 }), b = voxelShell(twice, { lo: 3 });
  assert.deepEqual(b.positions, a.positions); assert.equal(b.cellVolumeM3, a.cellVolumeM3); assert.equal(b.keptCells, a.keptCells);
});

test("#5761 Largest body only: the kept body's own blocks, once", () => {
  const far = { x: 500055, y: 6200055, z: 155, dx: 10, dy: 10, dz: 10, value: 5, density: 3 }, m = { ...twice, cells: twice.cells.map((c) => (c.x === far.x && c.y === far.y && c.z === far.z ? far : c)) };
  const s = made(m, true);
  assert.equal(s.params.cellsKept, 8); assert.equal(shellFigure(s).m3, M3); assert.equal(shellTonnes(s, [m]).tonnes, M3 * 3);
});

test("#5761 Undrilled zones and the exported file read the same volume", () => {
  const s = made(twice);
  assert.deepEqual([shellCellsVolume(s).cells, shellCellsVolume(s).volumeM3], [8, M3]);
  assert.equal(shellFills(s, [twice]).length, 4 * 4, "each half-filled block once");
  assert.match(provenanceLines("shell", s.params, { volumeM3: withShell(s, { volumeM3: 5800, watertight: true }).volumeM3, surfaceM3: 5800 }).join("\n"), /6000(\.0)? m3, the blocks in range/);
});

test("#5761 a shell saved before, counted twice, is counted once on opening; its model is still as it was", () => {
  const [s] = settleShells([asSaved], [twice]);
  assert.equal(shellFigure(s).m3, M3); assert.equal(s.params.volumeM3, M3); assert.equal(s.params.cellsInRange, 8); assert.equal(s.params.cellVolumeM3, M3);
  assert.ok(shellAsMade(s, [twice])); assert.equal(shellTonnes(s, [twice]).tonnes, M3 * 3);
  const [gone] = settleShells([asSaved], []); assert.equal(shellFigure(gone).m3, 2 * M3, "no model: as recorded"); assert.equal(gone.params.cellsInRange, 16);
});

test("#5761 rows that differ: no shell and no tonnes, and the block is named, as Grade-tonnage refuses them", async () => {
  assert.equal(voxelShell(clash, { lo: 3 }), null);
  assert.equal(shellTonnes({ params: { ...asSaved.params, cellsInRange: 9, cellVolumeM3: M3 + 1000, blockVolumeM3: M3 + 1000 } }, [clash]), null);
  const said = [], added = [];
  await makeVoxelShellWith({ setNotices: (f) => said.push(...f([])), addUndrilledSolid: (s) => added.push(s) }, { ...clash, threshold: 3 });
  assert.equal(added.length, 0); assert.match(said.map((x) => x.text ?? x.message ?? String(x)).join(), /1 block\(s\) listed twice with different values/);
});

test("#5761 repeats counted once are said", async () => {
  const said = [], added = [];
  await makeVoxelShellWith({ setNotices: (f) => said.push(...f([])), addUndrilledSolid: (s) => added.push(s) }, { ...twice, threshold: 3 });
  assert.equal(added[0].volumeM3, M3); assert.match(said.map((x) => x.text ?? x.message ?? String(x)).join(" | "), /8 repeated block\(s\) counted once/);
});
