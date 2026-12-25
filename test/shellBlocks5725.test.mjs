// TASKS.csv #5725 (Matt's yes, 2026-12-25) — the volume and tonnes of "Shell at this range" are its blocks', a partial block by its filled share: the surface drawn
// through the blocks' centres held 280,112 / 207,667 / 144,221 m³ round the same 216,000 m³ of blocks, by where Min stood between the two values. The
// picture is as it was. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { computeTonnage } from "../src/lib/volumetrics.js";
import { shellFigure, withShell, settleShells, shellAsMade } from "../src/lib/shellVolume.js";
import { solidChoices } from "../src/lib/solidChoices.js";
import { shellCellsVolume } from "../src/lib/undrilledZones.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { compareSurfaceGeometry } from "../src/lib/surfaceVersions.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { installEpsgRegistry, epsgRegistryLoaded } from "../src/lib/crsDefs.js";
import { fieldsFromPayload, payloadFromFields } from "../src/lib/projectFields.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// nx x ny x nz blocks of 10 m; of(i, j, k) -> { value, coverage? }
const grid = (nx, ny, nz, of, d = 10) => {
  const cells = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ x: 500005 + i * d, y: 6200005 + j * d, z: 105 + k * d, dx: d, dy: d, dz: d, ...of(i, j, k) });
  return { id: "m1", name: "Model A", property: "Zn", cells };
};
const within = (a, lo, hi) => a >= lo && a <= hi;
const body = grid(10, 10, 10, (i, j, k) => ({ value: [i, j, k].every((a) => within(a, 2, 7)) ? 5 : 1 }));
const partial = grid(10, 10, 10, (i, j, k) => ({ value: [i, j, k].every((a) => within(a, 2, 7)) ? 5 : 1, ...(k === 7 && within(i, 2, 7) && within(j, 2, 7) ? { coverage: 0.5 } : {}) }));
// 5 x 5 x 5 and 2 x 2 x 2 blocks
const two = grid(14, 9, 9, (i, j, k) => ({ value: [i, j, k].every((a) => within(a, 2, 6)) || (within(i, 10, 11) && within(j, 3, 4) && within(k, 3, 4)) ? 5 : 1 }));
const made = (model, { lo, hi = Infinity, largestOnly = false }) => {
  const r = voxelShell(model, { lo, hi, largestOnly });
  const { volumeM3, params } = shellRecord(model, { lo, hi }, r, largestOnly && r.bodies > 1);
  return { id: "s1", name: "shell", type: "geophysical_shell", density: 2.7, positions: r.positions, indices: r.indices, mesh: r.volumeM3, params: { ...params, volumeM3: Math.round(volumeM3) } };
};
const saw = (s) => withShell(s, { watertight: true, volumeM3: s.mesh }).volumeM3;
// as v0.2.43 and before saved it: the surface's volume, the sum of the blocks rounded, no word on where the figure is from
const before = (s, o = {}) => { const { blockVolumeM3: _b, surfaceVolumeM3, modelId: _m, cellsKept: _c, ...p } = s.params; return { ...s, params: { ...p, volumeM3: surfaceVolumeM3, ...o } }; };

for (const min of [1.5, 3, 4.5]) test(`a sharp body holds its 216 blocks at Min ${min}, and Grade-tonnage says the same`, () => {
  const s = made(body, { lo: min }), [row] = gradeTonnageTable(body.cells, { cutoffs: [min], density: 2.7 });
  assert.equal(saw(s), 216000);
  assert.equal(row.volumeM3, saw(s));
  assert.equal(computeTonnage(saw(s), s.density), row.tonnes);
  assert.ok(Math.abs(s.mesh - 216000) > 5000, "the surface itself is as it was");
});

test("partial blocks count by their filled share", () => {
  const s = made(partial, { lo: 3 }), [row] = gradeTonnageTable(partial.cells, { cutoffs: [3], density: 2.7 });
  assert.equal(saw(s), 198000);
  assert.deepEqual([row.volumeM3, row.tonnes], [saw(s), computeTonnage(saw(s), 2.7)]);
});

test("a band with a Max, and blocks of a size with decimals: not rounded to a whole m³", () => {
  const m = grid(8, 8, 8, (i) => ({ value: i }), 3.3), s = made(m, { lo: 2.5, hi: 4.5 });
  const own = m.cells.filter((c) => c.value >= 2.5 && c.value <= 4.5).reduce((a, c) => a + c.dx * c.dy * c.dz, 0);
  assert.equal(saw(s), own);
  assert.ok(!Number.isInteger(own));
});

test("Largest body only: the kept body's own blocks, not a share of all", () => {
  const all = made(two, { lo: 3 }), one = made(two, { lo: 3, largestOnly: true });
  assert.equal(saw(all), 133000);
  assert.equal(saw(one), 125000);
  assert.equal(one.params.cellsKept, 125);
  assert.deepEqual(shellCellsVolume(one), { cells: 125, volumeM3: 125000, model: "Model A" });
  // a lattice coarser than the blocks: the blocks of the body that was kept
  const r = voxelShell(two, { lo: 3, largestOnly: true }, { maxNodes: 500 });
  assert.ok(r.coarsened && r.bodies === 2, `${r.bodies} bodies`);
  assert.deepEqual([r.keptCells, r.keptVolumeM3], [125, 125000]);
  // one body: ticked or not, all of it
  assert.equal(saw(made(body, { lo: 3, largestOnly: true })), 216000);
});

test("saved earlier: the figure becomes the blocks', marked; the range or a changed model never makes one up", () => {
  const old = before(made(body, { lo: 3 }));
  assert.notEqual(old.params.volumeM3, 216000);
  // before the project's models are looked at, the record's own sum already serves
  assert.deepEqual(shellFigure(old), { m3: 216000, earlier: true });
  const [now] = settleShells([old], [body]);
  assert.deepEqual(shellFigure(now), { m3: 216000, earlier: true });
  assert.equal(now.params.volumeM3, 216000);
  assert.equal(now.params.surfaceVolumeM3, old.params.volumeM3);
  assert.equal(settleShells([now], [body])[0], now, "once");
  assert.equal(shellFigure(made(body, { lo: 3 })).earlier, false);
});

test("saved earlier from partial blocks counted whole (before #5667): the model gives their filled share while it is as it was", () => {
  const old = before(made(partial, { lo: 3 }), { cellVolumeM3: 216000 });
  assert.equal(shellFigure(settleShells([old], [partial])[0]).m3, 198000);
  for (const models of [[], [{ ...partial, name: "Other" }], [{ ...partial, cells: partial.cells.map((c, i) => (i === 222 ? { ...c, value: 1 } : c)) }]]) {
    assert.equal(shellFigure(settleShells([old], models)[0]).m3, 216000, "the stored figure, as it is");
  }
});

test("saved earlier with Largest body only: the drawn surface's volume, and said so", () => {
  const old = before(made(two, { lo: 3, largestOnly: true }));
  const [now] = settleShells([old], [two]);
  assert.deepEqual(shellFigure(now), { m3: null, earlier: true });
  assert.equal(saw(now), now.mesh);
  assert.equal(now.params.volumeM3, old.params.volumeM3);
  assert.equal(shellCellsVolume(now), null, "no count made up by share");
});

test("the model deleted or changed since: the stored figure, and the row can say so", () => {
  const s = made(body, { lo: 3 });
  assert.equal(shellAsMade(s, [body]), true);
  assert.equal(shellAsMade(s, [{ ...body, name: "Renamed" }]), true, "by its id");
  assert.equal(shellAsMade(s, []), false);
  assert.equal(shellAsMade(s, [{ ...body, cells: body.cells.map((c) => ({ ...c, value: c.value / 2 })) }]), false);
  assert.equal(saw(s), 216000);
});

test("a shell sculpted or cut since holds what its own mesh holds", () => {
  const s = made(body, { lo: 3 });
  for (const more of [{ manuallyEdited: true }, { truncatedBy: [{ cutter: "Fault 1" }] }]) {
    const e = { ...s, params: { ...s.params, ...more } };
    assert.equal(saw(e), s.mesh);
    assert.equal(shellFigure(e).m3, null);
  }
  assert.equal(shellFigure({ type: "vein_solid", params: { volumeM3: 5 } }), null, "no other solid");
  const open = { watertight: false, volumeM3: 0 };
  assert.equal(withShell(s, open).volumeM3, 0, "an open mesh has no volume");
});

test("the lists of solids, a comparison and an exported file give the same figure", () => {
  const s = made(body, { lo: 3 });
  assert.equal(solidChoices([s]).closed[0].volumeM3, 216000);
  const q = () => null, m = { positions: s.positions, indices: s.indices };
  const r = compareSurfaceGeometry(m, m, { buildMeshQuery: q, closestPointOnMesh: q, computeMeshVolume: () => ({ watertight: true, volumeM3: s.mesh, triangleCount: 1 }) }, { surfaces: [s, { ...s, params: before(s).params }] });
  assert.deepEqual([r.a.volumeM3, r.b.volumeM3, r.volumeDeltaM3], [216000, 216000, 0]);
  const vol = withShell(s, { watertight: true, volumeM3: s.mesh });
  const text = provenanceLines("S", s.params, { epsg: 26909, volumeM3: vol.volumeM3, surfaceM3: vol.surfaceM3, densityTPerM3: 2.7, appVersion: "1" }).join("\n");
  assert.match(text, /Volume: 216000\.0 m3, the blocks in range \(in-situ, dry, undiluted, no recovery applied\); the surface drawn round them encloses 207666\.\d m3/);
  assert.doesNotMatch(text, /COUNT of model blocks|\? cells|undefined/, "not a unit volume's lines");
});

test("the reopened project: a shell saved earlier opens with the blocks' volume, and saves it", () => {
  const { positions, mesh: _m, ...meta } = before(made(body, { lo: 3 }));
  const file = JSON.parse(JSON.stringify({ version: 1, collars: [], voxelModels: [body], generatedSurfaces: [{ ...meta, vertices: Array.from(positions), indices: Array.from(meta.indices) }] }));
  const open = fieldsFromPayload(file, "p"), [s] = open.generatedSurfaces;
  assert.deepEqual(shellFigure(s), { m3: 216000, earlier: true });
  const again = fieldsFromPayload(JSON.parse(JSON.stringify(payloadFromFields({ ...open, voxelModels: [] }))), "p").generatedSurfaces[0];
  assert.deepEqual(shellFigure(again), { m3: 216000, earlier: true }, "the model deleted later");
});

test("a project moved out of feet: the shell's volume goes with its blocks", () => {
  if (!epsgRegistryLoaded()) installEpsgRegistry(JSON.parse(src("../src/lib/epsgRegistry.json")));
  const at = (m) => ({ ...m, cells: m.cells.map((c) => ({ ...c, x: c.x + 1140000, y: c.y - 5900000 })) }), foot = at(body), pair = at(two);
  const file = (s) => { const { positions, mesh: _m, ...meta } = s; return { ...meta, vertices: positions, indices: s.indices }; };
  const live = { project: { epsg: 2285 }, collars: [{ hole_id: "DH-1", x: 1640100, y: 300100, z: 100 }], voxelModels: [foot, { ...pair, id: "m2" }],
    generatedSurfaces: [file(made(foot, { lo: 3 })), file({ ...made({ ...pair, id: "m2" }, { lo: 3, largestOnly: true }), id: "s2" })] };
  const { fields } = reprojectProject(live, 2285, 6596), [a, b] = fields.generatedSurfaces;
  const holds = (m, n) => fields.voxelModels[m].cells.filter((c) => c.value >= 3).slice(0, n).reduce((v, c) => v + c.dx * c.dy * c.dz, 0);
  assert.ok(holds(0, 216) < 21000, "216,000 ft² x m is about 20,067 m³");
  assert.ok(Math.abs(shellFigure(a).m3 - holds(0, 216)) < 1e-6);
  assert.ok(Math.abs(shellFigure(b).m3 - holds(1, 125)) < 1e-6);
  assert.equal(a.params.volumeM3, Math.round(shellFigure(a).m3));
  assert.ok(a.params.surfaceVolumeM3 > 0 && a.params.surfaceVolumeM3 !== a.params.volumeM3);
  const gone = reprojectProject({ ...live, voxelModels: [live.voxelModels[1]] }, 2285, 6596).fields.generatedSurfaces[0];
  assert.equal(shellFigure(gone).m3, null, "its model gone: the surface's own, and said so");
});

test("the card, the volume page and the export read it", () => {
  assert.match(src("../src/modules/ViewerModule.jsx"), /setExpandedSurfaceVolume\(\{ \.\.\.withShell\(/);
  assert.match(src("../src/modules/viewer/exportSurface.js"), /withShell\(surf, /);
  assert.match(src("../src/components/SurfaceCompareModal.jsx"), /\{ surfaces: \[surfA, surfB\] \}/);
});
