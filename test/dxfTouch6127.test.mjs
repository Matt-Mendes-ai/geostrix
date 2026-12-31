// TASKS.csv #6127 (Codex, v0.2.49: solids, finding 5) — two blocks that only touch came back from a DXF as one: its faces repeat their corners, and joining equal corners gave the shared edge four faces.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSolidFile } from "../src/lib/solidImport.js";
import { validateSolid, isValidSolid } from "../src/lib/meshValidate.js";
import { solidCheckNote } from "../src/lib/solidCheckNote.js";
import { meshVolume } from "../src/lib/unitVolumes.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { exportSurfaceDXF } from "../src/lib/meshExport.js";
import { BufferGeometry, Float32BufferAttribute } from "three";

const cube = (x, y, z, d = 10) => { const v = [[x, y, z], [x + d, y, z], [x + d, y + d, z], [x, y + d, z], [x, y, z + d], [x + d, y, z + d], [x + d, y + d, z + d], [x, y + d, z + d]]; return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map((t) => t.map((i) => v[i])); };
const file = (tris) => ["0", "SECTION", "2", "ENTITIES", ...tris.flatMap((t) => ["0", "3DFACE", "8", "ORE", ...[t[0], t[1], t[2], t[2]].flatMap((p, k) => [`${10 + k}`, p[0].toFixed(4), `${20 + k}`, p[1].toFixed(4), `${30 + k}`, p[2].toFixed(4)])]), "0", "ENDSEC", "0", "EOF"].join("\n");
const read = (tris) => { const r = parseSolidFile("t.dxf", file(tris)); assert.equal(r.parts.length, 1); return { ...r, part: r.parts[0], v: validateSolid(r.parts[0].positions, r.parts[0].indices) }; };
const O = [556000, 7783000, 400];

for (const [name, other] of [["along an edge", [10, 10, 0]], ["at a corner", [10, 10, 10]]]) test(`#6127 two 10 m cubes that touch only ${name}`, () => {
  const { part, v, vertexCount } = read([...cube(...O), ...cube(...O.map((o, i) => o + other[i]))]);
  assert.deepEqual([v.openEdges, v.nonManifoldEdges, v.nonManifoldVertices, v.windingConflicts], [0, 0, 0, 0]);
  assert.equal(isValidSolid(v), true);
  assert.equal(vertexCount, 16); assert.equal(part.positions.length, 48);
  assert.ok(Math.abs(meshVolume(part.positions, part.indices) - 2000) < 1e-6);
  // the note does not ask for the corners to be welded: that would join the two again
  assert.match(solidCheckNote([part], () => "ORE"), /^Checked as solids: 1 closed/);
});

test("#6127 a mesh whose faces turn both ways is judged by its nesting as before, and an open one keeps its shared corners", () => {
  const mixed = [...cube(0, 0, 0), ...cube(10, 10, 0)].map((t, i) => (i % 5 ? t : [t[0], t[2], t[1]])), m = read(mixed);
  assert.equal(m.part.positions.length, 42); assert.equal(m.v.nonManifoldEdges, 1);
  assert.match(solidCheckNote([m.part], () => "ORE"), /shared by more than two triangles/);
  assert.equal(read(cube(0, 0, 0).slice(1)).part.positions.length, 24);
});

test("#6127 written by GeoStrix and read again: the same volume and no shared edge", () => {
  const tris = [...cube(0, 0, 0), ...cube(10, 10, 0)], g = new BufferGeometry();
  const { part } = read(tris); // scene: x, z, -y
  g.setAttribute("position", new Float32BufferAttribute(Array.from({ length: part.positions.length / 3 }, (_, i) => [part.positions[3 * i], part.positions[3 * i + 2], -part.positions[3 * i + 1]]).flat(), 3)); g.setIndex(Array.from(part.indices));
  const back = parseSolidFile("b.dxf", exportSurfaceDXF("b", g, { x: O[0], y: O[1], z: O[2] })).parts[0], v = validateSolid(back.positions, back.indices);
  assert.equal(isValidSolid(v), true); assert.ok(Math.abs(meshVolume(back.positions, back.indices) - 2000) < 1e-3);
  assert.ok(Math.abs(computeMeshVolume(g).volumeM3 - 2000) < 1e-3);
});
