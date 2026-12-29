// TASKS.csv #6004 (Codex data integrity review 3) — a compact field whose counts hold and whose contents do not: a numeric column without its base opened as NaN blocks, a dictionary code outside the
// dictionary as a blank, "1e" as 1. Named with the model or table and the column, and left out; the file stays as it is. Through Open, and through Restore for the shown tab and another one.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { compactTable, expandTable } from "../src/lib/compactTable.js";
import { compactSurfaces } from "../src/lib/compactSurfaces.js";
import { compactPointRows, expandPointRows } from "../src/lib/compactRows.js";
import { compactVoxelModels, expandVoxelModels, compactTerrain, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { f32ToB64 } from "../src/lib/base64.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";

const N = 2000, LEFT = Symbol.for("geostrix.leftOut"), copy = (v) => JSON.parse(JSON.stringify(v));
const rows = Array.from({ length: N }, (_, i) => ({ hole_id: i < 900 ? "R" : "S", from: i, to: i + 1, sample_id: `s${i}`, values: { Au: i % 7 ? i / 10 : undefined, Cu: i * 1e-9, ...(i % 5 ? {} : { Ag: null }) }, ...(i % 3 ? {} : { note: null }) }));
const model = (name, more = {}) => ({ id: name, name, cells: Array.from({ length: 40 }, (_, i) => ({ x: 500000 + i, y: 6200000, z: 3, dx: 1, dy: 1, dz: 1, value: i / 3, ...(i % 2 ? { kind: "a" } : {}), sure: i % 4 === 0, ...(i % 3 ? { kv: i % 2 ? null : 0.5 } : {}), ...more })) });
const points = Array.from({ length: N }, (_, i) => ({ x: 500000.25 + i, y: (62000000 + i) / 10, z: i % 9 ? i : null, value: (5600012 + i) / 100, zAgl: Math.sqrt(i), fid: 20000001 + i, line: i % 11 ? "L1" : undefined }));
const surface = (id) => ({ id, name: id, vertices: Array.from({ length: N * 3 }, (_, i) => (i % 3) * 5 + i * 0.01), indices: Array.from({ length: 30 }, (_, i) => (i * 67) % N) });
const good = () => copy({
  version: PROJECT_VERSION, project: { name: "P" }, collars: collar("R"), assays: compactTable(rows), survey: compactTable(rows.map((r) => ({ hole_id: r.hole_id, depth: r.from, dip: -60.5, azimuth: 1e-7 }))), surfaceSamples: compactTable(rows.map((r) => ({ sample_id: r.sample_id, x: r.from, y: 1, values: { Au: 1 } }))),
  layers: { geophys_pts: compactPointRows(points), litho: compactTable(rows.map((r) => ({ hole_id: "R", from: r.from, to: r.to, code: r.from % 2 ? "A" : "B" }))) },
  customLayers: [{ id: "c", name: "Gamma", rows: compactTable(rows.map((r) => ({ hole_id: "R", depth: r.from, value: 1 }))) }], voxelModels: compactVoxelModels([model("Fe blocks"), model("Cu blocks")]), generatedSurfaces: compactSurfaces([surface("Shell")]),
  terrain: compactTerrain({ bbox: [0, 0, 1, 1], gridW: 201, gridH: 201, elevations: Array.from({ length: 201 * 201 }, (_, i) => i % 100) }),
});
// one value of a comma-joined column
const token = (col, key, at, v) => { const a = col[key].split(","); a[at] = v; col[key] = a.join(","); };
const cellsOf = (d) => d.voxelModels[0].compactCells.cols, pts = (d) => d.layers.geophys_pts;
const f32At = (col, i, v) => { const a = new Float32Array(Uint8Array.from(atob(col.b64), (c) => c.charCodeAt(0)).buffer); a[i] = v; col.b64 = f32ToB64(a); };

const BAD = [
  ["a block column without its base", "voxelModels (Fe blocks, y)", (d) => { delete cellsOf(d).y.base; }],
  ["a base that is text", "voxelModels (Fe blocks, x)", (d) => { cellsOf(d).x.base = "500000"; }],
  ["one value for all blocks, and no value", "voxelModels (Fe blocks, dx)", (d) => { delete cellsOf(d).dx.base; }],
  ["a block's code outside the dictionary", "voxelModels (Fe blocks, kind)", (d) => f32At(cellsOf(d).kind, 1, 7)],
  ["a block's code that is no whole number", "voxelModels (Fe blocks, kind)", (d) => f32At(cellsOf(d).kind, 1, 0.5)],
  ["a block dictionary that is no list", "voxelModels (Fe blocks, kind)", (d) => { cellsOf(d).kind.dict = "a"; }],
  ["a yes / no that is neither", "voxelModels (Fe blocks, sure)", (d) => f32At(cellsOf(d).sure, 1, 3)],
  ["text that is no base64", "voxelModels (Fe blocks, value)", (d) => { const c = cellsOf(d).value; c.b64 = `*${c.b64.slice(1)}`; }],
  ...["1e", "-", ".", "1.2.3", "abc", "NaN", "null", "Infinity", "1e999", " ", "--1", "1e+", "12a"].map((t) => [`the number "${t}"`, "assays (Au)", (d) => token(d.assays.nested.cols.Au, "n", 5, t)]),
  ["the last number of a column", "assays (to)", (d) => token(d.assays.cols.to, "n", N - 1, "1e")],
  ["a code past the dictionary", "assays (hole_id)", (d) => token(d.assays.cols.hole_id, "c", 5, "2")],
  ["a code below -1", "assays (hole_id)", (d) => token(d.assays.cols.hole_id, "c", 5, "-2")],
  ["a code that is no whole number", "assays (hole_id)", (d) => token(d.assays.cols.hole_id, "c", 5, "0.5")],
  ["a table with no columns", "assays", (d) => { delete d.assays.cols; }], ["a point survey with none", "layers (geophys_pts)", (d) => { delete pts(d).cols; }], ["blocks with none", "voxelModels (Fe blocks)", (d) => { delete d.voxelModels[0].compactCells.cols; }],
  ["codes and no dictionary", "assays (hole_id)", (d) => { delete d.assays.cols.hole_id.d; }],
  ["two columns", "assays (from, Au)", (d) => { token(d.assays.cols.from, "n", 1, "x"); token(d.assays.nested.cols.Au, "n", 1, "x"); }],
  ["a survey's number", "survey (dip)", (d) => token(d.survey.cols.dip, "n", 3, "-60.5.1")],
  ["a surface sample's number", "surfaceSamples (x)", (d) => token(d.surfaceSamples.cols.x, "n", 3, "e5")],
  ["an interval layer's code", "layers (litho, code)", (d) => token(d.layers.litho.cols.code, "c", 3, "9")],
  ["a custom layer's number", "customLayers (Gamma, value)", (d) => token(d.customLayers[0].rows.cols.value, "n", 3, "?")],
  ["a point survey without its base", "layers (geophys_pts, x)", (d) => { delete pts(d).base; }],
  ["a point survey whose base is text", "layers (geophys_pts, x)", (d) => { pts(d).base = ["500000", "6200000"]; }],
  ["a point survey's decimal column without its start", "layers (geophys_pts, value)", (d) => { delete pts(d).dec.value.o; }],
  ["a point survey's code", "layers (geophys_pts, line)", (d) => { pts(d).text.line.codes[3] = 1; }],
  ["a point survey's code that is null", "layers (geophys_pts, line)", (d) => { pts(d).text.line.codes[3] = null; }],
  ["a point survey's fiducials cut short", "layers (geophys_pts, fid)", (d) => { pts(d).fid64 = pts(d).fid64.slice(0, -8); }],
];
const only = (d, field) => ({ version: d.version, project: d.project, collars: d.collars, [field]: d[field] });

test("each fault is named with its item and column, and nothing of the payload given is changed", () => {
  for (const [what, name, spoil] of BAD) {
    const d = good(); spoil(d); const was = JSON.stringify(d), out = withoutBadCounts(d);
    assert.deepEqual(out[LEFT], [name], what); assert.equal(JSON.stringify(d), was, what);
  }
});

test("what the app writes passes as the same object, blanks and nulls and absent codes with it, and reads back the same", () => {
  const d = good(); assert.equal(withoutBadCounts(d), d);
  assert.deepEqual(expandTable(copy(d.assays)), rows.map((r) => { const { values, ...o } = r; return { ...o, values: copy(values) }; }).map((r) => copy(r)));
  assert.deepEqual(copy(expandVoxelModels(copy(d.voxelModels))[0].cells[2]), { ...copy(model("x").cells[2]), x: 500002 }); assert.equal(expandPointRows(copy(pts(d)))[0].z, null);
});

test("older and foreign forms open as before: codes as a list, a model without its key list, a base of null, .5, 5., 1E5, +5", () => {
  const d = good(); d.assays.cols.hole_id.c = d.assays.cols.hole_id.c.split(",").map(Number); d.survey.cols.hole_id.c = d.survey.cols.hole_id.c.split(","); d.survey.cols.hole_id.c[4] = "";
  ["0.5", ".5", "5.", "1E5", "+5", "-0", "1e-300", "1.7976931348623157e+308", "123456789012345678901234567890"].forEach((t, i) => token(d.assays.nested.cols.Au, "n", i, t));
  const old = compactVoxelModels([{ id: "o", cells: Array.from({ length: 5 }, (_, i) => ({ x: i, y: 1, z: 1, dx: 1, dy: 1, dz: 1, value: i, support: 1 })) }])[0], v12 = copy(old); delete v12.compactCells.keys; v12.compactCells.cols.support = { base: null, b64: f32ToB64([1, 2, 3, 4, 5]) }; d.voxelModels.push(v12);
  assert.equal(withoutBadCounts(d), d); assert.deepEqual(expandTable(copy(d.assays)).slice(0, 5).map((r) => r.values.Au), [0.5, 0.5, 5, 100000, 5]); assert.equal(expandVoxelModels([v12])[0].cells[4].support, 5);
  const nan = compactVoxelModels([model("NaN"), { id: "u", cells: [{ x: Infinity, y: 1, z: 1, value: NaN }, { x: 1, y: 1, z: 1, value: 2 }] }]); assert.equal(withoutBadCounts({ voxelModels: copy(nan) })[LEFT], undefined, "an estimate that holds a NaN");
  const empty = { assays: { __compactTable: 1, n: 0, cols: {} } }; assert.equal(withoutBadCounts(empty), empty);
});

for (const [what, name, spoil] of [BAD[0], BAD[3], BAD[8], BAD[22], BAD[32]]) test(`${what}: Open and Restore leave it out and name it, the file kept`, { timeout: 60000 }, async () => {
  const d = good(); spoil(d); const field = name.split(" ")[0], text = JSON.stringify(only(d, field)), hollow = (s) => (field === "layers" ? s.layers.geophys_pts.length + s.layers.litho.length : s[field].length);
  reset(); const m = await mount();
  try {
    let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: text, filePath: "C:/p/bad.geostrix.json", name: "bad.geostrix.json" }); }, 400);
    assert.deepEqual(r.dropped, [name]); assert.equal(m.s.collars.length, 1); assert.equal(m.s.workspaceTabs[0].filePath, null, "Save asks where"); assert.ok(hollow(m.s) === 0 || field !== "assays");
  } finally { await m.unmount(); }
  reset(); fake.autosave = JSON.stringify({ project: { name: "Front" }, collars: collar("A"), ...{ [field]: d[field] }, backgroundTabs: [{ name: "Behind", payload: only(d, field) }] }); const kept = fake.autosave, w = await mount();
  try {
    let found; await w.run(async () => { found = await w.s.checkAutosave(); }, 400);
    assert.deepEqual(found.damaged, [name, `Behind: ${name}`]); assert.equal(fake.kept[0], kept); await w.run(() => w.s.restoreAutosave(found.data), 200); assert.equal(w.s.collars[0].hole_id, "A");
  } finally { await w.unmount(); }
});
