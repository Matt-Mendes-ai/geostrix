// TASKS.csv #6005 (Codex data integrity review 4) — one damaged block model, surface, custom layer or interval table took every other of its kind with it. Each is checked by itself: only the bad one is
// left out, and named. Open, save under another name, reopen; Restore for the shown tab and one behind it. What refers to the missing one stays as it is, as after a delete.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, answer } from "./helpers/saveHarness.mjs";
import { compactTable } from "../src/lib/compactTable.js";
import { compactSurfaces } from "../src/lib/compactSurfaces.js";
import { compactVoxelModels, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";

const N = 2000, LEFT = Symbol.for("geostrix.leftOut"), copy = (v) => JSON.parse(JSON.stringify(v));
const model = (id, name) => ({ id, name, value_label: "Fe %", params: { tool: "test" }, cells: Array.from({ length: 27 }, (_, i) => ({ x: 500000 + (i % 3) * 10, y: 6200000 + ((i / 3 | 0) % 3) * 10, z: (i / 9 | 0) * 10, dx: 10, dy: 10, dz: 10, value: i / 3 })) });
const surface = (id, name, more = {}) => ({ id, name, ...more, vertices: Array.from({ length: N * 3 }, (_, i) => (i % 3) * 5 + i * 0.01), indices: Array.from({ length: 30 }, (_, i) => (i * 67) % N) });
const table = (more) => compactTable(Array.from({ length: N }, (_, i) => ({ hole_id: "R", from: i, to: i + 1, ...more(i) })));
const good = () => copy({
  version: PROJECT_VERSION, project: { name: "P", epsg: 26909, crsSet: true }, collars: collar("R"),
  layers: { litho: table((i) => ({ code: i % 2 ? "A" : "B" })), alt: table(() => ({ code: "SER" })), structure: [{ hole_id: "R", depth: 5, alpha: 30 }] },
  customLayers: ["Gamma", "Density", "Sonic"].map((n) => ({ id: `cl_${n}`, name: n, type: "numeric", rows: table((i) => ({ value: i })) })),
  voxelModels: compactVoxelModels([model("a", "Fe"), model("b", "Cu"), model("c", "Au")]), generatedSurfaces: compactSurfaces([surface("s1", "Hanging wall"), surface("s2", "Cu shell", { params: { modelId: "b", blockModel: "Cu", sourceId: "s1" } }), surface("s3", "Footwall")]),
  // what refers to a model, a surface, a layer
  explicitSurfaces: [{ id: "e", name: "E", picks: [], surfaceId: "s2", boundedBy: { surfaceId: "s2" } }], sections: [{ id: "x", name: "X", x1: 0, y1: 0, x2: 1, y2: 1, scope: { voxelModelIds: ["a", "b"], layerKeys: ["litho", "cl_Density"] } }],
  evidenceOverlay: { layers: [{ id: "v", kind: "voxel", ref: "b" }] }, viewerUiState: { customVisible: { cl_Gamma: true, cl_Density: true } }, modelDomains: [{ id: "d", name: "D", surfaceId: "s2" }],
});
const cut = (c) => { c.b64 = c.b64.slice(0, -8); };
const CASES = [
  ["a block model", "voxelModels (Cu, value)", (d) => cut(d.voxelModels[1].compactCells.cols.value), (s) => [s.voxelModels.map((m) => m.name), ["Fe", "Au"]]],
  ["a block model with a wrong count", "voxelModels (Cu)", (d) => { d.voxelModels[1].compactCells.n++; }, (s) => [s.voxelModels.map((m) => m.name), ["Fe", "Au"]]],
  ["a surface", "generatedSurfaces (Cu shell)", (d) => { d.generatedSurfaces[1].compactMesh.n--; }, (s) => [s.generatedSurfaces.map((m) => m.name), ["Hanging wall", "Footwall"]]],
  ["a custom layer", "customLayers (Density, value)", (d) => { d.customLayers[1].rows.cols.value.n = d.customLayers[1].rows.cols.value.n.replace("7,", "7e,"); }, (s) => [s.customLayers.map((l) => l.name), ["Gamma", "Sonic"]]],
  ["an interval table", "layers (alt)", (d) => { d.layers.alt.n++; }, (s) => [[s.layers.litho.length, s.layers.alt.length, s.layers.structure.length], [N, 0, 1]]],
];
const others = (s) => [s.voxelModels.length, s.generatedSurfaces.length, s.customLayers.length, s.layers.litho.length];
const refs = (s) => copy([s.explicitSurfaces[0].surfaceId, s.sections[0].scope, s.evidenceOverlay, s.modelDomains]);

for (const [what, name, spoil, see] of CASES) test(`${what}: only that one is left out and named; saved and opened again the others are there, and the file is as it was`, { timeout: 90000 }, async () => {
  const d = good(), sound = refs(good()); spoil(d); const text = JSON.stringify(d), file = "C:/p/bad.geostrix.json";
  reset(); fake.disk.set(file, text); const m = await mount();
  try {
    const open = async (f) => { let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: fake.disk.get(f), filePath: f, name: f.split("/").pop() }); }, 400); return r; };
    const r = await open(file); assert.deepEqual(r.dropped, [name]); assert.deepEqual(...see(m.s)); const n = others(m.s); assert.equal(n.filter((v) => v === 0).length, 0, "no other kind went with it"); assert.deepEqual(refs(m.s), sound);
    const { done } = await m.save(); const w = await answer(m, { filePath: "C:/p/new.geostrix.json" }); assert.equal(w.via, "saveFile", "Save asks where"); assert.equal((await done).ok, true); assert.equal(fake.disk.get(file), text);
    await m.run(() => m.s.closeWorkspaceTab(m.s.activeTabId), 200); const again = await open("C:/p/new.geostrix.json"); assert.deepEqual(again.dropped, []); assert.deepEqual(...see(m.s)); assert.deepEqual(others(m.s), n);
  } finally { await m.unmount(); }
  reset(); fake.autosave = JSON.stringify({ ...d, backgroundTabs: [{ name: "Behind", payload: { ...d, project: { name: "Behind" } } }] }); const kept = fake.autosave, w = await mount();
  try {
    let found; await w.run(async () => { found = await w.s.checkAutosave(); }, 400); assert.deepEqual(found.damaged, [name, `Behind: ${name}`]); assert.equal(fake.kept[0], kept);
    await w.run(() => w.s.restoreAutosave(found.data), 200); assert.deepEqual(...see(w.s)); await w.run(() => w.s.switchToTab(w.s.workspaceTabs.find((t) => t.name === "Behind").id), 500); assert.equal(w.s.project.name, "Behind"); assert.deepEqual(...see(w.s));
  } finally { await w.unmount(); }
});

test("two bad ones, one with no name, an entry that is no model; the sound ones are the same objects", () => {
  const d = good(); cut(d.voxelModels[0].compactCells.cols.value); d.voxelModels[2].compactCells.n = "27"; delete d.voxelModels[2].name; delete d.voxelModels[2].id; d.voxelModels.push(null, "x"); d.generatedSurfaces.unshift(null);
  const out = withoutBadCounts(d); assert.deepEqual(out[LEFT], ["voxelModels (Fe, value)", "voxelModels (no. 3)", "voxelModels (no. 4)", "voxelModels (no. 5)", "generatedSurfaces (no. 1)"]);
  assert.equal(out.voxelModels.length, 1); assert.equal(out.voxelModels[0], d.voxelModels[1]); assert.equal(out.customLayers, d.customLayers); assert.equal(out.layers, d.layers);
});
