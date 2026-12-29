// TASKS.csv #6031 — a project with no coordinate system: a collar import asked for one, but samples with one row like a latitude / longitude (0, 0) and every outcrop
// structure file went in with no question. All three ask the same way now. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { askCrsForRows } from "../src/modules/viewer/importPipelineCrs.js";
import { runImport } from "./helpers/importPipeline.mjs";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const win = new EventTarget(); globalThis.window ??= win;
const asked = []; let answer = null;
window.addEventListener("geostrix-request-project-crs", (e) => { asked.push(e.detail); e.detail.resolve(answer); });
const ask = async (o) => { asked.length = 0; const got = await askCrsForRows({ file: "t.csv", x: "X", y: "Y", ...o }); return { got, ...asked[0] }; };
const rows = [[498000, 6502000], [498040, 6502010], [0, 0]].map(([X, Y]) => ({ X, Y }));

test("the question names the file and gives the window the points and what they are", async () => {
  answer = 28351;
  const a = await ask({ rows });
  assert.equal(a.got, 28351); assert.equal(a.points.length, 3); assert.equal(a.what, "points");
  assert.equal(a.reason, "t.csv: which coordinate system are these coordinates in? No conversion is made.");
  assert.equal((await ask({ rows, what: "collars" })).what, "collars");
});
test("the window counts the points that come in, when the import leaves rows out", async () => {
  answer = null;
  assert.equal((await ask({ rows, points: [{ x: 498000, y: 6502000 }, { x: 498040, y: 6502010 }] })).points.length, 2);
  assert.match(src("components/SurfaceMappingPanel.jsx"), /askCrsForRows\([^\n]*points: out\.rows \}\)/);
});
test("structures: one table at a time, and the files left are said beside a workbook's own note", () => assert.match(src("components/SurfaceMappingPanel.jsx"), /if \(all\.length > 1\) setStructMsg\(\(m\) => \(\{ ok: false, text: \[m\?\.text, tr\("\{skipped\} other file\(s\) skipped\."/));
test("later is null, another project shown is undefined", async () => {
  answer = null; assert.equal((await ask({ rows })).got, null);
  answer = undefined; assert.equal((await ask({ rows })).got, undefined);
});
test("what the file says of its grid is said for samples and structures as for collars", async () => {
  answer = null;
  const mga = rows.slice(0, 2).map((r) => ({ E: r.X, N: r.Y, GRID: "MGA94_51" }));
  assert.equal((await ask({ rows: mga, x: "E", y: "N" })).suggested, 28351);
  const zones = await ask({ rows: rows.slice(0, 2).map((r) => ({ MGA_E: r.X, MGA_N: r.Y })), x: "MGA_E", y: "MGA_N" });
  assert.ok(zones.family?.codes.length > 1); assert.match(zones.reason, /pick the zone where these points land/);
  const small = await ask({ rows: [1000, 1025, 1050, 1075].map((X) => ({ X, Y: X / 2 })) });
  assert.match(small.reason, /4 of 4 points have eastings 1,?000–1,?075/);
  for (const s of [zones.reason, small.reason]) assert.doesNotMatch(s, /collar/);
});
test("a collar import still asks through it, once, and takes the answer", async () => {
  answer = 28351; asked.length = 0;
  const allRows = rows.slice(0, 2).map((r, i) => ({ H: "A" + i, ...r, Z: 300 }));
  const S = await runImport({ project: { name: "Synthetic", epsg: 3156, crsSet: false }, modal: { target: "collars", fileName: "c.csv", headers: ["H", "X", "Y", "Z"], allRows, rowCount: 2, units: "m", mapping: { hole_id: "H", x: "X", y: "Y", z: "Z" }, customFields: [] } }, (P) => P.commitImport());
  assert.equal(asked.length, 1); assert.equal(asked[0].what, "collars"); assert.equal(S.collars.length, 2); assert.equal(S.project.epsg, 28351);
});
test("samples and structures: asked whenever there is no CRS, no mine grid and none given, whatever a row looks like", () => {
  const g = src("modules/GeochemModule.jsx"), p = src("components/SurfaceMappingPanel.jsx");
  assert.match(g, /if \(project\?\.crsSet === false && !project\?\.localGrid [^\n]*&& !fromEpsg && !mineSrc [^\n]*\{[^\n]*\n\s*const picked = await askCrsForRows\(/);
  assert.match(p, /if \(project\?\.crsSet === false && !project\?\.localGrid && !p\.sourceEpsg && !p\.typed && !p\.inProject\) \{\n\s*const a = await askCrsForRows\(/);
  assert.ok(p.indexOf("await askCrsForRows(") < p.indexOf("setStructureCodeClasses(picked)"), "asked before anything is changed");
  assert.match(p, /projectTargetEpsg\(project\)\) \|\| askedEpsg/);
  assert.doesNotMatch(p, /if \(!dst \|\| project\?\.crsSet === false\)/, "true and magnetic north use the CRS just chosen");
});
test("the window's words are in every language", () => {
  const keys = [...src("modules/viewer/importPipelineCrs.js").matchAll(/tr\("((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`));
  assert.ok(keys.length >= 9);
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(src(`locales/${l}.json`)); for (const k of keys) assert.ok(d[k], `${l}: ${k}`); }
});
