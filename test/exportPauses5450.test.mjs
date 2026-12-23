// TASKS.csv #5450 — a large surface or block model was written in one block of up to 11 s: its volume, its text, the DXF's code page. Each is in
// steps now, run in one go or with pauses: the same bytes. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { exportSurfaceOBJ, exportSurfaceTS, exportSurfaceDXF } from "../src/lib/meshExport.js";
import { surfaceToVtk, surfaceVtkSteps } from "../src/lib/vtkExport.js";
import { computeMeshVolume, meshVolumeSteps } from "../src/lib/volumetrics.js";
import { dxfFileContent, dxfFileContentPaced } from "../src/lib/dxfEncode.js";
import { tensorFromCells, ubcModelText, buildModelExportZip } from "../src/lib/modelExport.js";
import { pacedSteps, runSteps } from "../src/lib/compactTable.js";

const grid = (n) => {
  const pos = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i * 2.5, Math.sin(i / 7) * 10 + j * 0.01, -j * 2.5);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
};
const origin = { x: 612345.678, y: 5789012.345, z: 950 };
// a pause that waits every time it is asked, and counts
const always = () => { const p = () => { p.n++; return Promise.resolve(); }; p.n = 0; return p; };
const text = (b) => new TextDecoder().decode(b).replace(/Exported: [^\n]+/g, "Exported: T"); // the export time differs between two calls

test("OBJ, TSurf and DXF: with pauses the same file as in one go, around the size of one piece", async () => {
  const by = { exportSurfaceOBJ, exportSurfaceTS, exportSurfaceDXF };
  for (const n of [0, 1, 22, 23, 60]) for (const [name, write] of Object.entries(by)) { // 0, 2, 968, 1058 and 7200 triangles
    const g = grid(n), pause = always();
    const paced = await write("Shell A", g, origin, { tool: "test" }, {}, { pause });
    assert.ok(paced instanceof Uint8Array);
    assert.equal(text(paced), text(write("Shell A", g, origin, { tool: "test" }, {}, { bytes: true })), `${name} ${n}`);
    assert.equal(text(paced), write("Shell A", g, origin, { tool: "test" }).replace(/Exported: [^\n]+/g, "Exported: T"), `${name} ${n}, as a string`);
    if (n === 60) assert.ok(pause.n >= 7, `${name}: ${pause.n} pauses`);
  }
});

test("a DXF with an extrapolated margin keeps its two layers with pauses", async () => {
  const g = grid(30), supported = Uint8Array.from({ length: 1800 }, (_, i) => (i % 3 ? 1 : 0));
  const paced = text(await exportSurfaceDXF("Vein", g, origin, null, {}, { pause: always(), supported }));
  assert.equal(paced, text(exportSurfaceDXF("Vein", g, origin, null, {}, { bytes: true, supported })));
  assert.equal(paced.match(/\nVein_EXTRAPOLATED\n/g).length, 600);
});

test("VTK and the volume: the same with pauses", async () => {
  const v = Array.from({ length: 5000 }, (_, i) => [i, i / 7, -i]), t = Array.from({ length: 15000 }, (_, i) => (i * 7) % 5000), s = Array.from({ length: 5000 }, (_, i) => i % 2);
  const p = always();
  assert.equal(await pacedSteps(surfaceVtkSteps("s", v, t, "n", s), p), surfaceToVtk("s", v, t, "n", s));
  assert.ok(p.n >= 3);
  const ball = new THREE.SphereGeometry(50, 120, 80), welded = new THREE.IcosahedronGeometry(50, 1), sheet = grid(80);
  for (const g of [ball, welded, sheet]) { const q = always(); assert.deepEqual(await pacedSteps(meshVolumeSteps(g), q), computeMeshVolume(g)); if (g !== welded) assert.ok(q.n >= 2); }
  assert.equal(computeMeshVolume(sheet).watertight, false);
});

test("the DXF's code page: a letter in the header, in a late piece, and none at all", async () => {
  const head = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n", body = "0\n3DFACE\n8\nS\n10\n612345.6780\n".repeat(80000); // 2.6 MB: three pieces
  for (const content of [`999\nGeoStrix \u2014 output\n${head}${body}`, `${head}${body}8\nFaja s\u00edlice\n${body}`]) {
    const bytes = new TextEncoder().encode(content), out = await dxfFileContentPaced(bytes);
    assert.deepEqual(out, dxfFileContent(bytes)); assert.deepEqual(out, dxfFileContent(content));
    assert.equal(new TextDecoder("windows-1252").decode(out), content.replace("\u2014", "-").replace("AC1009\n", "AC1009\n9\n$DWGCODEPAGE\n3\nANSI_1252\n"));
  }
  const plain = new TextEncoder().encode(head + body);
  assert.equal(await dxfFileContentPaced(plain), plain);
});

test("the UBC model: its text is the cells in the format's order, and the package asks for pauses all along", async () => {
  const cells = [];
  for (let k = 0; k < 10; k++) for (let j = 0; j < 40; j++) for (let i = 0; i < 50; i++) if ((i + j + k) % 9) cells.push({ x: 4e5 + i * 10 + 5, y: 6e6 + j * 10 + 5, z: 900 - k * 5, dx: 10, dy: 10, dz: 5, value: i + j * 100 + k / 8, support: (i % 10) / 10 });
  const want = [];
  for (let j = 0; j < 40; j++) for (let i = 0; i < 50; i++) for (let k = 0; k < 10; k++) want.push((i + j + k) % 9 ? i + j * 100 + k / 8 : -99999);
  assert.equal(ubcModelText(cells, tensorFromCells(cells)), `${want.join("\n")}\n`);
  const pause = always(), r = await buildModelExportZip({ name: "m", source: "import", params: {}, cells }, 26909, pause);
  assert.ok(pause.n >= 20, `${pause.n}`);
  const zip = new TextDecoder("latin1").decode(r.zip);
  assert.ok(zip.includes(`${want.join("\n")}\n`)); assert.ok(r.files.includes("m_support.mod") && r.files.includes("m.omf") && r.files.some((f) => f.endsWith(".tif")));
});

test("runSteps and pacedSteps give the generator's own answer, and an error comes out of both", async () => {
  const count = function* (n) { for (let i = 0; i < n; i++) yield; return n; };
  assert.equal(runSteps(count(5)), 5); assert.equal(await pacedSteps(count(5), () => null), 5); assert.equal(await pacedSteps(count(0)), 0);
  const bad = function* () { yield; throw new Error("no"); };
  assert.throws(() => runSteps(bad()), /no/); await assert.rejects(pacedSteps(bad(), () => null), /no/);
});

test("the surface export takes its copy before the first pause, and one file is not started twice", () => {
  const src = readFileSync(new URL("../src/modules/viewer/exportSurface.js", import.meta.url), "utf8");
  assert.match(src, /geometry = mesh\.geometry\.clone\(\), origin = \{ \.\.\.originRef\.current \};[^\n]*\r?\n\s+const vol = await pacedSteps\(meshVolumeSteps\(geometry\), pause\)/);
  assert.equal(src.match(/originRef\.current/g).length, 1); assert.equal(src.match(/mesh\.geometry\./g).length, 1);
  assert.match(src, /if \(writing\.has\(key\)\) return;/); assert.match(src, /finally \{\r?\n\s+writing\.delete\(key\);/);
});
