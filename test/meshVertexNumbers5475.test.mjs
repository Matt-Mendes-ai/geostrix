// TASKS.csv #5475 — a vertex whose coordinate cannot be read keeps its number: later faces still use the right points, and the faces
// that use it are counted.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSolidFile } from "../src/lib/solidImport.js";

const vtx = ([x, y, z]) => `0\nVERTEX\n8\nL\n70\n192\n10\n${x}\n20\n${y}\n30\n${z}\n`;
const rec = (f) => "0\nVERTEX\n8\nL\n70\n128\n" + f.map((n, i) => `${71 + i}\n${n}\n`).join("");
const dxf = (pts, faces) => "0\nSECTION\n2\nENTITIES\n0\nPOLYLINE\n8\nL\n70\n64\n" + pts.map(vtx).join("") + faces.map(rec).join("") + "0\nSEQEND\n0\nENDSEC\n0\nEOF\n";
// the corners of each triangle, as points
const tris = (m) => { const p = m.parts[0]; const out = []; for (let i = 0; i < p.indices.length; i += 3) out.push([0, 1, 2].map((k) => Array.from(p.positions.slice(p.indices[i + k] * 3, p.indices[i + k] * 3 + 3)).join(",")).join(" ")); return out; };

for (const [label, bad] of [["X", ["x", 0, 0]], ["Y", [1, "x", 0]], ["Z", [1, 0, "x"]]]) {
  test(`DXF polyface: a mesh vertex with a bad ${label} keeps its number`, () => {
    const m = parseSolidFile("a.dxf", dxf([[0, 0, 0], bad, [1, 1, 0], [0, 1, 0], [5, 5, 5]], [[1, 3, 4], [1, 2, 3]]));
    assert.deepEqual(tris(m), ["0,0,0 1,1,0 0,1,0"]);
    assert.match(m.note, /1 face\(s\) with a bad vertex number/);
  });
}

test("OBJ: an unreadable v line keeps its number", () => {
  const m = parseSolidFile("a.obj", "v 0 0 0\nv x 0 0\nv 1 1 0\nv 0 1 0\nv 5 5 5\nf 1 3 4\nf 1 2 3\nf -5 -3 -2\n");
  assert.deepEqual(tris(m), ["0,0,0 1,1,0 0,1,0", "0,0,0 1,1,0 0,1,0"]);
  assert.match(m.note, /1 face\(s\) with a bad vertex number/);
});

test("GOCAD numbers its vertices in the file, so nothing shifts", () => {
  const m = parseSolidFile("a.ts", "GOCAD TSurf 1\nHEADER {\nname:s\n}\nTFACE\nVRTX 1 0 0 0\nVRTX 2 x 0 0\nVRTX 3 1 1 0\nVRTX 4 0 1 0\nTRGL 1 3 4\nTRGL 1 2 3\nEND\n");
  assert.deepEqual(tris(m), ["0,0,0 1,1,0 0,1,0"]);
  assert.match(m.note, /line\(s\) skipped/);
});
