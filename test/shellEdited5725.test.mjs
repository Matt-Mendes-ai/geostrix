// TASKS.csv #5725 (follow-up) — a range shell sculpted, cut or with a piece taken out holds what its own mesh holds. Its record's volumeM3, which Compare and the settings
// list print, is left as it was: opening a saved project, or moving it out of feet, wrote the blocks' figure there. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { settleShells, shellFigure } from "../src/lib/shellVolume.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { diffParams } from "../src/lib/surfaceVersions.js";
import { installEpsgRegistry, epsgRegistryLoaded } from "../src/lib/crsDefs.js";

if (!epsgRegistryLoaded()) installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const within = (a) => a >= 2 && a <= 7, cells = [];
for (let k = 0; k < 10; k++) for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) cells.push({ x: 1640005 + i * 10, y: 300005 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, value: [i, j, k].every(within) ? 5 : 1 });
const model = { id: "m1", name: "Model A", cells }, r = voxelShell(model, { lo: 3 }), { volumeM3, params } = shellRecord(model, { lo: 3, hi: Infinity }, r, false);
const made = { id: "s1", name: "shell", type: "geophysical_shell", vertices: r.positions, indices: r.indices, params: { ...params, volumeM3: Math.round(volumeM3) } };
// as saved before #5725
const { blockVolumeM3: _b, surfaceVolumeM3, modelId: _m, ...rest } = made.params, before = { ...made, params: { ...rest, volumeM3: surfaceVolumeM3 } };

for (const [how, mark] of [["sculpted", { manuallyEdited: true, manualEditCount: 1 }], ["cut", { truncatedBy: [{ cutter: "Topography" }] }]]) {
  test(`${how}, saved before: opened as it was saved`, () => {
    const s = { ...before, params: { ...before.params, ...mark, volumeM3: 150000 } }, [now] = settleShells([s], [model]);
    assert.deepEqual(now.params, s.params);
    assert.equal(diffParams(s.params, now.params).outcomes.length, 0);
    assert.equal(shellFigure(now).m3, null, "what its mesh holds");
  });
  test(`${how}, out of feet: its own mesh's volume, never the blocks'`, () => {
    const mesh = Math.round(r.volumeM3), s = { ...made, params: { ...made.params, ...mark, volumeM3: mesh } }; // as a piece taken out records it
    const [now] = reprojectProject({ project: { epsg: 2285 }, collars: [{ hole_id: "DH-1", x: 1640100, y: 300100, z: 100 }], voxelModels: [model], generatedSurfaces: [s] }, 2285, 6596).fields.generatedSurfaces;
    const k = 0.3048006 ** 2;
    assert.ok(Math.abs(now.params.volumeM3 - mesh * k) < 10, `${now.params.volumeM3} for ${mesh * k}`);
    assert.equal(now.params.blockVolumeM3, undefined);
  });
}
test("one neither sculpted nor cut takes the blocks' figure as before", () => {
  assert.equal(settleShells([before], [model])[0].params.volumeM3, 216000);
});
