// TASKS.csv #4620 — Surpac DTM solids: the .dtm's triangles on the points of its .str, one part per object. Synthetic files only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isSurpacDtm, parseSurpacDtm, surpacDtmStrName, surpacStrPoints, surpacDtmSolid } from "../src/lib/surpacDtm.js";
import { solidCheckNote } from "../src/lib/solidCheckNote.js";

// a 10 m cube at E 500100-500110, N 6200200-6200210, Z 300-310; the .str stores Y (northing) before X (easting)
const corners = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
const rec = (sn, [dx, dy, dz]) => `${sn}, ${(6200200 + dy).toFixed(3)}, ${(500100 + dx).toFixed(3)}, ${(300 + dz).toFixed(3)},`;
const cubeStr = [
  "cube,13-Dec-26,,ssi_styles:styles.ssi",
  "0,           0.000,           0.000,           0.000,           0.000,           0.000,           0.000",
  ...corners.slice(0, 4).map((c) => rec(1, c)),
  "0, 0.000, 0.000, 0.000,",
  ...corners.slice(4).map((c) => rec(1, c)),
  "0, 0.000, 0.000, 0.000,",
  "0, 0.000, 0.000, 0.000, END",
].join("\r\n");
// 12 outward triangles by corner, from 1; in the file the null record after corner 4 is point 5 (#5376), and Surpac's facing is in Y, X, Z
const inFile = ([a, b, c]) => [a, c, b].map((p) => (p > 4 ? p + 1 : p));
const faces = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
const dtmText = (head = "cube.str,13-Dec-26,,ssi_styles:styles.ssi", objects = [[1, faces]]) => [
  head,
  "0,           0.000,           0.000,           0.000,           0.000,           0.000,           0.000",
  ...objects.flatMap(([id, fs]) => [`OBJECT, ${id},`, `TRISOLATION, 1, neighbours=yes,validated=true,closed=yes`, ...fs.map((f, i) => `${i + 1}, ${inFile(f).join(", ")}, 0, 0, 0, 0`)]),
  "END",
].join("\r\n");

test("a .dtm is told by its name and its axis record; its string file is named on line 1", () => {
  assert.equal(isSurpacDtm(dtmText(), "cube.dtm"), true);
  assert.equal(isSurpacDtm(dtmText(), "cube.txt"), false);
  assert.equal(isSurpacDtm("x\ny\nz", "cube.dtm"), false);
  assert.equal(surpacDtmStrName(dtmText()), "cube.str");
  assert.equal(surpacDtmStrName("pit1,13-Dec-26,,"), "pit1.str", "the header may leave off .str");
  assert.equal(surpacDtmStrName("C:\\data\\pit1.str,13-Dec-26"), "pit1.str", "a folder in the header is dropped");
});

test("the string file's points are numbered in file order, null records counted and the END record left out", () => {
  const p = surpacStrPoints(cubeStr);
  assert.equal(p.length, 10 * 3, "8 corners and 2 null records");
  assert.ok(Number.isNaN(p[12]) && Number.isNaN(p[27]), "a null record has no coordinates");
  assert.deepEqual([...p.slice(0, 3)], [500100, 6200200, 300], "easting from field 3, northing from field 2");
  assert.deepEqual([...p.slice(21, 24)], [500110, 6200210, 310]);
});

test("the cube comes in as one closed solid at its real coordinates", () => {
  const dtm = parseSurpacDtm(dtmText());
  assert.equal(dtm.objects.length, 1);
  assert.equal(dtm.objects[0].shells[0].closed, true);
  const s = surpacDtmSolid(dtm, cubeStr, "cube");
  assert.equal(s.format, "Surpac DTM");
  assert.equal(s.parts.length, 1);
  assert.equal(s.parts[0].layer, "cube");
  assert.equal(s.triangleCount, 12);
  assert.equal(s.vertexCount, 8);
  assert.ok(s.parts[0].positions instanceof Float64Array && s.parts[0].indices instanceof Uint32Array);
  // triangle 1 is corners 1, 3, 2
  const at = (k) => [...s.parts[0].positions.slice(3 * s.parts[0].indices[k], 3 * s.parts[0].indices[k] + 3)];
  assert.deepEqual([at(0), at(1), at(2)], [[500100, 6200200, 300], [500110, 6200210, 300], [500110, 6200200, 300]]);
  assert.match(solidCheckNote(s.parts, () => "cube"), /^Checked as solids: 1 closed,/, "closed and consistently wound: the import says so");
});

test("two objects are two surfaces; each keeps only the points it uses", () => {
  const s = surpacDtmSolid(parseSurpacDtm(dtmText(undefined, [[1, faces.slice(0, 2)], [7, faces.slice(2, 4)]])), cubeStr, "pair");
  assert.deepEqual(s.parts.map((p) => p.layer), ["object 1", "object 7"]);
  assert.deepEqual(s.parts.map((p) => p.positions.length / 3), [4, 4]);
  assert.equal(s.triangleCount, 4);
});

test("a plain DTM surface with no OBJECT / TRISOLATION records still reads", () => {
  const text = ["cube.str,,", "0, 0.000, 0.000, 0.000,", "1, 1, 3, 2, 0, 0, 0", "2, 1, 4, 3, 0, 0, 0", "END"].join("\n");
  const s = surpacDtmSolid(parseSurpacDtm(text), cubeStr, "floor");
  assert.equal(s.triangleCount, 2);
  assert.equal(s.parts[0].layer, "floor");
});

test("the wrong string file, a binary file and a DTM with no triangles are refused with the reason", () => {
  const short = cubeStr.split("\r\n").slice(0, 5).concat("0, 0.000, 0.000, 0.000, END").join("\n"); // 3 points
  const big = parseSurpacDtm(dtmText(undefined, [[1, [[6, 7, 8]]]]));
  assert.throws(() => surpacDtmSolid(big, short), /triangles use point 9, the file has 3/);
  // some triangles fit: those are kept and the rest counted
  const mixed = surpacDtmSolid(parseSurpacDtm(dtmText(undefined, [[1, [[1, 2, 3], [6, 7, 8]]]])), short);
  assert.equal(mixed.triangleCount, 1);
  assert.equal(mixed.skippedTriangles, 1);
  assert.match(mixed.note, /triangles skipped \(points missing from the string file\): 1/);
  assert.throws(() => parseSurpacDtm("cube.str\u0000\u0001binary"), /binary DTM/);
  assert.throws(() => surpacStrPoints("x\u0000y"), /binary string file/);
  assert.throws(() => surpacDtmSolid(parseSurpacDtm("cube.str,,\n0, 0, 0, 0,\nEND"), cubeStr), /no triangles/);
});

// TASKS.csv #5376 — GitHub issue 28 (Michael Headlam)
const volume = (s) => s.parts.reduce((v, p) => { for (let k = 0; k < p.indices.length; k += 3) {
  const [a, b, c] = [0, 1, 2].map((j) => p.positions.slice(3 * p.indices[k + j], 3 * p.indices[k + j] + 3));
  v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; }, 0);
const tetStr = ["tet,21-Dec-26,,", "0, 0.000, 0.000, 0.000,", "1, 0.000, 0.000, 0.000,", "1, 0.000, 10.000, 0.000,", "1, 10.000, 0.000, 0.000,", "0, 0.000, 0.000, 0.000,",
  "1, 0.000, 0.000, 10.000,", "0, 0.000, 0.000, 0.000, END"].join("\n");
const tet = (faces) => parseSurpacDtm(["tet.str,,", "0, 0.000, 0.000, 0.000,", "OBJECT, 1,", "TRISOLATION, 1, closed=yes", ...faces.map((f, i) => `${i + 1}, ${f.join(", ")}, 0, 0, 0`), "END"].join("\n"));

test("#5376 a point after a null record keeps Surpac's number: the solid is whole and faces outward", () => {
  const s = surpacDtmSolid(tet([[1, 2, 3], [1, 5, 2], [2, 5, 3], [3, 5, 1]].map(([a, b, c]) => [a, c, b])), tetStr, "tet"); // the apex is point 5
  assert.equal(s.triangleCount, 4);
  assert.equal(s.skippedTriangles, 0);
  assert.ok(Math.abs(Math.abs(volume(s)) - 1000 / 6) < 1e-9);
  assert.ok(Math.abs(volume(surpacDtmSolid(parseSurpacDtm(dtmText()), cubeStr, "cube")) - 1000) < 1e-3, "outward: +1,000 m³");
});

test("#5376 a triangle on a null record is skipped and counted; one with a repeated corner is left out and counted", () => {
  const s = surpacDtmSolid(tet([[1, 2, 3], [1, 2, 4], [2, 2, 5]]), tetStr, "tet");
  assert.equal(s.triangleCount, 1);
  assert.equal(s.skippedTriangles, 1);
  assert.match(s.note, /points missing from the string file\): 1, triangles left out \(a corner repeated\): 1/);
});

test("the importers route a .dtm with its .str: the solid button, a drop and the Browser panel", () => {
  const solid = readFileSync(new URL("../src/modules/viewer/importSolid.js", import.meta.url), "utf8");
  assert.match(solid, /\\\.\(dtm\|str\)\$\/i\.test\(file\.name\) \? await readSurpacDtm\(file, extras\)/);
  const pipe = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(pipe, /importSolidFile\(f, grouped\.files\)/, "a dropped .dtm is handed the other dropped files");
  assert.match(pipe, /readSiblingFiles\(filePath, \[surpacDtmStrName\(head\)/, "the Browser panel reads the named .str from the same folder");
  const meta = readFileSync(new URL("../src/lib/solidImportMeta.js", import.meta.url), "utf8");
  assert.match(meta, /"\.dxf,\.obj,\.msh,\.ts,\.gp,\.dtm,\.str"/);
  assert.match(readFileSync(new URL("../electron/main.js", import.meta.url), "utf8"), /"\.dtm", \/\/ TASKS\.csv #4620/);
  assert.match(readFileSync(new URL("../src/components/DbBrowserPanel.jsx", import.meta.url), "utf8"), /"\.str", "\.dtm"\]/);
});
