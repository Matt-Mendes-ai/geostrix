// TASKS.csv #5463 — a DXF face that could not be used is said in the import note, as for OBJ.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSolidFile } from "../src/lib/solidImport.js";

const dxf = (e) => `0\nSECTION\n2\nENTITIES\n${e}0\nENDSEC\n0\nEOF\n`;
const face = (pts) => "0\n3DFACE\n8\nL\n" + pts.map((p, k) => p.map((v, a) => (v === null ? "" : `${10 * (a + 1) + k}\n${v}\n`)).join("")).join("");
const good = face([[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 0]]);
const vtx = (p) => `0\nVERTEX\n8\nL\n70\n192\n10\n${p[0]}\n20\n${p[1]}\n30\n${p[2]}\n`;
const rec = (f) => "0\nVERTEX\n8\nL\n70\n128\n" + f.map((n, i) => `${71 + i}\n${n}\n`).join("");
const mesh = (faces) => "0\nPOLYLINE\n8\nL\n70\n64\n" + [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]].map(vtx).join("") + faces.map(rec).join("") + "0\nSEQEND\n";
const read = (body) => parseSolidFile("a.dxf", dxf(body));

test("a 3DFACE with a missing or non-number corner is counted", () => {
  const m = read(good + face([[0, 0, 0], [2, 0, 0], [2, 2, null], [2, 2, null]]) + face([[0, 0, 0], ["x", 0, 0], [2, 2, 0], [2, 2, 0]]) + face([[0, 0, 0], [3, 0, 0], [3, 3, 0], ["x", 3, 0]]));
  assert.equal(m.triangleCount, 2, "what is kept is unchanged: the fourth face keeps its first triangle");
  assert.match(m.note, /3 face\(s\) with a bad vertex number/);
});

test("a polyface face pointing past the vertices is counted", () => {
  const m = read(mesh([[1, 2, 3], [1, 9, 10]]));
  assert.equal(m.triangleCount, 1);
  assert.match(m.note, /1 face\(s\) with a bad vertex number/);
});

test("a polyface face trimmed by one bad index is counted", () => {
  const m = read(mesh([[1, 3, 4, 99]]));
  assert.equal(m.triangleCount, 1);
  assert.match(m.note, /1 face\(s\) with a bad vertex number/);
});

test("sound faces say nothing, triangles with no fourth corner or a zero fourth index included", () => {
  assert.doesNotMatch(read(good + face([[0, 0, 0], [1, 0, 0], [0, 1, 0]])).note, /bad vertex/);
  assert.doesNotMatch(read(mesh([[1, 2, 3, 0], [1, -3, 4]])).note, /bad vertex/);
});
