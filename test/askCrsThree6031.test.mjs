// TASKS.csv #6031 (Matt, 2026-12-29: "yes" to all three) — in a project with no coordinate system a point survey in metres, a terrain from a points file and a block model
// CSV went in with no question. They ask as collars, samples and structures do. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { askCrsIfUnset } from "../src/modules/viewer/importPipelineCrs.js";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
globalThis.window ??= new EventTarget();
const asked = []; let answer = () => null;
window.addEventListener("geostrix-request-project-crs", (e) => { asked.push(e.detail); setTimeout(() => e.detail.resolve(answer(e.detail)), 5); });
const rows = [[498000, 6502000], [498040, 6502010], ["", ""]].map(([X, Y]) => ({ X, Y })), file = (over) => ({ file: "p.csv", headers: ["X", "Y"], rows, x: "X", y: "Y", ...over });

test("no CRS and no mine grid: asked, with the points; a project that has one, or a mine grid, is not", async () => {
  answer = () => 28351;
  assert.equal(await askCrsIfUnset(() => ({ crsSet: false }), file({ points: rows.slice(0, 1).map((r) => ({ x: r.X, y: r.Y })) })), 28351);
  assert.deepEqual([asked.length, asked[0].points.length, asked[0].what], [1, 1, "points"]);
  for (const p of [{ crsSet: true, epsg: 28351 }, { epsg: 28351 }, { crsSet: false, localGrid: { name: "Made-up" } }, null]) assert.equal(await askCrsIfUnset(() => p, file()), null);
  assert.equal(asked.length, 1);
});
test("later is null; another project shown during the question is undefined; shown before it, nothing is asked and the rows go into their own project (#5487)", async () => {
  asked.length = 0; answer = () => null;
  assert.equal(await askCrsIfUnset(() => ({ crsSet: false }), file()), null);
  answer = () => undefined; assert.equal(await askCrsIfUnset(() => ({ crsSet: false }), file()), undefined);
  assert.equal(asked.length, 2);
  assert.equal(await askCrsIfUnset(() => ({ crsSet: false }), file({ gone: () => true })), null);
  assert.equal(asked.length, 2, "nothing is asked over another project");
});
test("files dropped together: one question at a time, and the CRS chosen for the first serves the next", async () => {
  asked.length = 0; let project = { crsSet: false };
  answer = () => { setTimeout(() => { project = { crsSet: true, epsg: 28351 }; }, 15); return 28351; }; // the store shows it a moment later
  const got = await Promise.all(["a.csv", "b.csv", "c.csv"].map((f) => askCrsIfUnset(() => project, file({ file: f }))));
  assert.deepEqual([got, asked.length], [[28351, null, null], 1]);
  asked.length = 0; project = { crsSet: false }; answer = () => null;
  await Promise.all(["a.csv", "b.csv"].map((f) => askCrsIfUnset(() => project, file({ file: f }))));
  assert.deepEqual(asked.map((a) => a.reason.slice(0, 5)), ["a.csv", "b.csv"], "after Decide later the next is asked, as collars are");
});
test("each import asks before it stores anything, only when nothing states a CRS, and stops when taken down", () => {
  const g = src("modules/GeophysicsModule.jsx"), b = src("components/blockModelActions.js");
  const part = (s, a, z) => { const i = s.indexOf(a), j = s.indexOf(z, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
  const one = part(g, "const importFile = async (file) => {", "replaceSurveyPoints(l.geophys_pts, good)");
  assert.match(one, /if \(!mineSrc && !srcEpsg\) \{ const a = await askCrsIfUnset\([^\n]*points: good, gone: here \}\); if \(a === undefined\) return;/);
  const picker = part(g, "const confirmImportXYZ = async (", "replaceSurveyPoints(l.geophys_pts, mapped)");
  assert.match(picker, /if \(!mineSrc && !statedEpsg\) \{ const a = await askCrsIfUnset\([^\n]*points: mapped, gone \}\); if \(a === undefined\) return;/);
  const many = part(g, "const { files, gpsFiles, keepEvery } = batch;", "replaceSurveyPoints(l.geophys_pts, points)");
  assert.match(many, /if \(!mineSrc && !srcEpsg && !asked && mapped\.length\) \{ asked = true; const a = await askCrsIfUnset\([^\n]*points: mapped, gone: here \}\); if \(a === undefined\) return;[^\n]*target = a;/);
  const ground = part(g, "const importPointsTerrain = async (file) => {", "await finishPointsTerrain({ points, lines, what, name: file.name");
  assert.match(ground, /if \(!inDegrees\) \{ const a = await askCrsIfUnset\([^\n]*points: all \}\); if \(a === undefined\) return;/);
  const model = part(b, "const importMappedBlockModel = async (", "blockModelAttrsAsync(p,");
  assert.match(model, /await askCrsIfUnset\([^\n]*x: mapping\.x, y: mapping\.y \}\) === undefined\) return;/);
});
test("the point survey's message says (none) in the reader's language", () => {
  const g = src("modules/GeophysicsModule.jsx");
  assert.doesNotMatch(g, /\|\| "\(none\)"/); assert.match(g, /v: cols\.z \|\| tr\("\(none\)"\)/);
  for (const l of ["es", "pt", "fr", "ar"]) assert.notEqual(JSON.parse(src(`locales/${l}.json`))["(none)"] ?? "(none)", "(none)", l);
});
// Matt, 2026-12-29: "yes, have them do all three" — UBC meshes, GOCAD SGrid and geoh5 block models
test("a mesh's outline: four corners of its blocks", async () => {
  const { cellCornersXY } = await import("../src/modules/viewer/importPipelineCrs.js");
  assert.deepEqual(cellCornersXY([{ x: 498005, y: 6502005, dx: 10, dy: 10 }, { x: 498025, y: 6502015, dx: 10, dy: 10 }]), [{ x: 498000, y: 6502000 }, { x: 498030, y: 6502000 }, { x: 498000, y: 6502020 }, { x: 498030, y: 6502020 }]);
  assert.equal(cellCornersXY([]), null);
});
test("UBC, SGrid and geoh5 block models ask before they store anything, once for the files, never over another project, and are not lost when it is taken down", () => {
  const b = src("components/blockModelActions.js"), part = (a, z) => { const i = b.indexOf(a), j = b.indexOf(z, i); assert.ok(i >= 0 && j > i, a); return b.slice(i, j); };
  assert.match(b, /const askCrs = async \(job, file, points\) => isPlace\(points\) && askCrsIfUnset\(\(\) => projectNow\.current, \{ file, headers: \[\], rows: \[\], points, gone: \(\) => !job\.isLive\(\) \}\);/);
  assert.match(part("const importUBC = async", "addVoxelModel("), /await ask\(meshFile\.name, mesh\);/);
  assert.match(part("const importSgrid = async", "addVoxelModel("), /await askCrs\(job, sg\.name, /);
  assert.match(part("const importOmf = async", "landed(job)"), /const at = opts\.volume \? null : importCornersXY\(res\); if \(at\) await askCrs\(job, file\.name, at\);/);
});
