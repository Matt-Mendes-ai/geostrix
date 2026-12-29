// TASKS.csv #4686 (audit GS-59) — a compact field whose stated count does not match its data is left empty and named, through Open and
// through Restore, instead of opening as blank assays, NaN cells, a bad triangle or a mismatched terrain.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { compactTable } from "../src/lib/compactTable.js";
import { compactSurfaces } from "../src/lib/compactSurfaces.js";
import { compactPointRows } from "../src/lib/compactRows.js";
import { compactTerrain, compactVoxelModels } from "../src/lib/projectFields.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";

const N = 2000;
const rows = Array.from({ length: N }, (_, i) => ({ hole_id: "R", from: i, to: i + 1, values: { Au: i % 7 ? i / 10 : undefined }, ...(i % 3 ? {} : { note: "x" }) }));
const vertices = Array.from({ length: N * 3 }, (_, i) => (i % 3) * 5 + i * 0.01);
const indices = Array.from({ length: 30 }, (_, i) => (i * 67) % N);
const good = () => JSON.parse(JSON.stringify({
  project: { name: "Counted" }, collars: collar("R"), assays: compactTable(rows),
  layers: { geophys_pts: compactPointRows(Array.from({ length: N }, (_, i) => ({ x: i, y: i, value: i, line: "L1" }))), litho: compactTable(rows.map((r) => ({ hole_id: "R", from: r.from, to: r.to, code: "A" }))) },
  customLayers: [{ id: "c", name: "Gamma", rows: compactTable(rows.map((r) => ({ hole_id: "R", depth: r.from, value: 1 }))) }],
  voxelModels: compactVoxelModels([{ id: "v", name: "Blocks", cells: Array.from({ length: 40 }, (_, i) => ({ x: i, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: i, ...(i % 2 ? { kind: "a" } : {}) })) }]),
  generatedSurfaces: compactSurfaces([{ id: "s", name: "Shell", vertices, indices }]),
  terrain: compactTerrain({ bbox: [0, 0, 1, 1], gridW: 201, gridH: 201, elevations: Array.from({ length: 201 * 201 }, (_, i) => i % 100) }),
}));

const BAD = [
  ["assays: the count says one more", "assays", (d) => d.assays.n++],
  ["assays: a column one short", "assays (hole_id)", (d) => { const c = Object.values(d.assays.cols)[0]; const k = c.n !== undefined ? "n" : "c"; c[k] = c[k].slice(0, c[k].lastIndexOf(",")); }],
  ["an interval layer's count", "layers (litho)", (d) => d.layers.litho.n++],
  ["a point survey's count", "layers (geophys_pts)", (d) => d.layers.geophys_pts.n++],
  ["a custom layer's count", "customLayers (Gamma)", (d) => d.customLayers[0].rows.n++],
  ["the cell count", "voxelModels (Blocks)", (d) => d.voxelModels[0].compactCells.n++],
  ["a cell column that is missing", "voxelModels (Blocks, x)", (d) => { delete d.voxelModels[0].compactCells.cols.x; }],
  ["the mesh index count", "generatedSurfaces (Shell)", (d) => d.generatedSurfaces[0].compactMesh.ni++],
  ["the vertex count below an index", "generatedSurfaces (Shell)", (d) => { const m = d.generatedSurfaces[0].compactMesh; m.n = 5; }],
  ["the terrain width", "terrain", (d) => d.terrain.gridW++],
  ["a small terrain's width", "terrain", (d) => { d.terrain = { bbox: [0, 0, 1, 1], gridW: 3, gridH: 2, elevations: [1, 2, 3, 4, 5] }; }],
];
const count = (s, name = "") => ({ assays: s.assays.length, layers: s.layers[name.includes("geophys_pts") ? "geophys_pts" : "litho"].length, customLayers: s.customLayers.length, voxelModels: s.voxelModels.length, generatedSurfaces: s.generatedSurfaces?.length ?? 0, terrain: s.terrain ? 1 : 0 });

test("what the app writes passes, and is the same object", () => {
  const d = good();
  assert.equal(withoutBadCounts(d), d);
});

test("Open and Restore of a sound file keep every field", { timeout: 60000 }, async () => {
  reset();
  const m = await mount();
  try {
    let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: JSON.stringify(good()), filePath: "C:/p/good.geostrix.json", name: "good.geostrix.json" }); }, 600);
    assert.deepEqual(r.dropped, []);
    assert.deepEqual(count(m.s), { assays: N, layers: N, customLayers: 1, voxelModels: 1, generatedSurfaces: 1, terrain: 1 });
  } finally { await m.unmount(); }
});

for (const [what, name, spoil] of BAD) { // named with its item and column since #6004
  const field = name.split(" ")[0];
  test(`${what}: named, left empty, the rest kept`, { timeout: 60000 }, async () => {
    const d = good(); spoil(d); const text = JSON.stringify(d);
    reset();
    const m = await mount();
    try {
      let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: text, filePath: "C:/p/bad.geostrix.json", name: "bad.geostrix.json" }); }, 600);
      assert.deepEqual(r.dropped, [name]);
      assert.equal(count(m.s, name)[field], 0);
      assert.equal(m.s.collars.length, 1);
    } finally { await m.unmount(); }
    reset(); fake.autosave = text;
    const m2 = await mount();
    try {
      let found; await m2.run(async () => { found = await m2.s.checkAutosave(); }, 600);
      assert.deepEqual(found.damaged, [name]);
      assert.equal(fake.kept[0], text, "the copy as it was is kept aside");
      await m2.run(() => m2.s.restoreAutosave(found.data), 200);
      assert.equal(count(m2.s, name)[field], 0);
    } finally { await m2.unmount(); }
  });
}

test("another tab's payload in a recovery copy is checked too, and named with its tab", { timeout: 60000 }, async () => {
  const other = good(); other.assays.n++;
  reset(); fake.autosave = JSON.stringify({ project: { name: "Front" }, collars: collar("A"), backgroundTabs: [{ name: "Behind", payload: other }] });
  const m = await mount();
  try {
    let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 600);
    assert.deepEqual(found.damaged, ["Behind: assays"]);
    await m.run(() => m.s.restoreAutosave(found.data), 200);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Behind").id), 600);
    assert.equal(m.s.assays.length, 0, "no blank rows");
  } finally { await m.unmount(); }
});
