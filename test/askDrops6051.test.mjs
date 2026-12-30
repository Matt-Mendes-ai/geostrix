// TASKS.csv #6051 — lines (.dxf, .pl, .str), a grid with no CRS, a GOCAD Voxet and a solid dropped on the 3D View, in a project with no CRS, went in with a message at most. The project's
// CRS is asked, once for the files dropped together and before any is stored. The real import code; made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import "./helpers/crsAsk.mjs"; // window and document
import { dxf, square, X, Y, file } from "./helpers/crsAsk.mjs";
import { runImport } from "./helpers/importPipeline.mjs";
import { tiff } from "./helpers/demTiff.mjs";
import { buildStore, wait } from "./helpers/twoTabStore.mjs";

const pline = `GOCAD PLine 1\nHEADER {\nname:contact\n}\nILINE\n${square().map(([x, y], i) => `VRTX ${i + 1} ${x} ${y} 10`).join("\n")}\nSEG 1 2\nSEG 2 3\nSEG 3 4\nEND\n`;
const str = ["made-up,01-Jan-20,Test strings,", "0, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000", ...square().slice(0, 4).map(([x, y]) => `1, ${y}.000, ${x}.000, 10.000, `), "0, 0.000, 0.000, 0.000, ", "0, 0.000, 0.000, 0.000, END"].join("\n");
const voxet = () => { const b = new DataView(new ArrayBuffer(48)); for (let i = 0; i < 12; i++) b.setFloat32(i * 4, i + 1, false);
  return [file("v.vo", ["GOCAD Voxet 1", "HEADER {", "name:test", "}", `AXIS_O ${X} ${Y} -50`, "AXIS_U 30 0 0", "AXIS_V 0 10 0", "AXIS_W 0 0 20", "AXIS_MIN 0 0 0", "AXIS_MAX 1 1 1", "AXIS_N 3 2 2", ...[1, 2].flatMap((k) => [`PROPERTY ${k} P${k}`, `PROP_FILE ${k} p${k}@@`, `PROP_ESIZE ${k} 4`, `PROP_ETYPE ${k} IEEE`, `PROP_NO_DATA_VALUE ${k} -99999`]), "END"].join("\n")), file("p1@@", b.buffer), file("p2@@", b.buffer)]; };
const LINES = { ".dxf": () => [file("a.dxf", dxf(square()))], ".pl": () => [file("a.pl", pline)], ".str": () => [file("a.str", str)], "a grid": () => [tiff({ w: 12, h: 12, epsg: 32767, name: "g.tif" })], "a Voxet of two properties": voxet };

async function drop(t, files, { answer = null, project = { name: "Synthetic", epsg: 3156, crsSet: false } } = {}) {
  const asked = [], stored = [];
  let S0 = null;
  const on = (e) => { asked.push({ ...e.detail, had: stored.length }); if (answer) S0.project = { ...S0.project, epsg: answer, crsSet: true }; e.detail.resolve(answer); };
  window.addEventListener("geostrix-request-project-crs", on);
  const S = await runImport({ project, base: { addBoundary: (b) => stored.push(b), addRaster: (r) => stored.push(r), addVoxelModel: (m) => stored.push(m) } }, async (P, s) => { S0 = s; await P.handleDrop({ preventDefault() {}, dataTransfer: { files } }); await wait(300); });
  window.removeEventListener("geostrix-request-project-crs", on);
  return { S, asked, stored };
}
for (const [kind, make] of Object.entries(LINES)) test(`${kind}: asked once, before it is stored`, async (t) => {
  const r = await drop(t, make(), { answer: 32609 });
  assert.deepEqual(r.asked.map((a) => a.had), [0]); assert.ok(r.stored.length >= 1); assert.ok(r.asked[0].points.every((p) => Math.abs(p.x - X) < 200)); assert.equal(r.S.project.epsg, 32609);
});
test("dropped together: one question, put off too, and all go in as they are", async (t) => {
  for (const answer of [32609, null]) { const r = await drop(t, [...LINES[".dxf"](), ...LINES[".str"](), ...LINES["a grid"](), ...voxet()], { answer }); assert.equal(r.asked.length, 1); assert.equal(r.stored.length, 5); }
});
test("not asked: a project with a CRS, a local grid, degrees", async (t) => {
  for (const [files, project] of [[LINES[".dxf"](), { epsg: 32609, crsSet: true }], [LINES[".dxf"](), { epsg: 3156, crsSet: false, localGrid: { name: "Mine" } }], [[file("d.dxf", dxf(square(-130, 56, 0.1)))], undefined]]) {
    const r = await drop(t, files, project ? { project } : {}); assert.equal(r.asked.length, 0); assert.equal(r.stored.length, 1);
  }
});

const face = (x) => ["0", "SECTION", "2", "ENTITIES", "0", "3DFACE", "8", "PIT", ...[[x, Y, 0], [x + 50, Y, 0], [x, Y + 50, 20], [x, Y + 50, 20]].flatMap(([a, b, c], i) => [`1${i}`, a, `2${i}`, b, `3${i}`, c]), "0", "ENDSEC", "0", "EOF"].join("\n");
test("two solids picked together: one question before either is listed; put off, both keep their numbers", async (t) => {
  const B = await buildStore(`export { importSolidFile } from "./src/modules/viewer/importSolid.js"; export { pickedTogether } from "./src/modules/viewer/importPipelineCrs.js"; export { Group } from "three";`);
  for (const answer of [32609, null]) {
    const asked = [], ref = { current: { project: { epsg: 3156, crsSet: false }, collars: [] } }; let list = [];
    const on = (e) => { asked.push(list.length); if (answer) ref.current.project = { epsg: answer, crsSet: true }; setTimeout(() => e.detail.resolve(answer), 50); };
    window.addEventListener("geostrix-request-project-crs", on);
    const c = { setTaskProgress() {}, setNotices() {}, project: ref.current.project, importStateRef: ref, originRef: { current: { x: X, y: Y, z: 0 } }, implicitMeshesRef: { current: {} }, implicitGroupRef: { current: new B.Group() }, setImplicitSurfaces: (f) => { list = f(list); }, fitBox() {} };
    const files = [file("pit.dxf", face(X)), file("stope.dxf", face(X + 100))]; B.pickedTogether(files);
    await B.importSolidFile(c, files[0]); await B.importSolidFile(c, files[1]);
    window.removeEventListener("geostrix-request-project-crs", on);
    assert.deepEqual(asked, [0]); assert.equal(list.length, 2); assert.match(list[1].params.crsAssumed, answer ? /EPSG:32609/ : /CRS not set/);
  }
});
