// TASKS.csv #4636 (audit of 5dd0fc2, GS-16) — sanitizeMesh returned at once when every vertex was finite, so a face pointing past the
// vertex array survived: vertices (0,0,0), (1,0,0), (0,1,0) with faces [0,1,2] and [0,1,3] kept both and said 0 dropped. Every face is
// now checked on its own (three whole-number indices into the array), with or without bad vertices. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeMesh } from "../src/lib/meshSanitize.js";

const tri = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];

test("#4636 the audit's case: [0,1,3] on three vertices is dropped and counted", () => {
  const r = sanitizeMesh(tri, [[0, 1, 2], [0, 1, 3]]);
  assert.deepEqual(r.faces, [[0, 1, 2]]);
  assert.equal(r.droppedFaces, 1);
  assert.equal(r.invalidFaces, 1);
  assert.equal(r.badVertices, 0);
  assert.equal(r.vertices, tri, "the vertices untouched (the same array)");
});

test("#4636 negative, fractional, out-of-range and malformed faces, with finite vertices", () => {
  const v = [...tri, [1, 1, 0]];
  const faces = [[0, 1, 2], [-1, 1, 2], [0, 1.5, 2], [0, 1, 4], [0, 1], [0, 1, 2, 3], null, "0,1,2", [0, "1", 2], [0, NaN, 2], [1, 3, 2]];
  const r = sanitizeMesh(v, faces);
  assert.deepEqual(r.faces, [[0, 1, 2], [1, 3, 2]]);
  assert.deepEqual([r.droppedFaces, r.invalidFaces, r.badVertices], [9, 9, 0]);
});

test("#4636 the same faces with a bad vertex too: both kinds dropped, counted apart", () => {
  const v = [...tri, [1, 1, NaN], [2, 0, 0]];
  const r = sanitizeMesh(v, [[0, 1, 2], [1, 3, 2], [0, 1, 7], [0.5, 1, 2], [1, 4, 2]]);
  assert.deepEqual(r.faces, [[0, 1, 2], [1, 4, 2]]);
  assert.deepEqual([r.badVertices, r.droppedFaces, r.invalidFaces], [1, 3, 2]);
  assert.ok(r.vertices.flat().every(Number.isFinite), "the bad vertex moved onto a finite one");
});

test("#4636 nothing left: no faces, the vertices kept; a clean mesh comes back as it went in", () => {
  const r = sanitizeMesh(tri, [[0, 1, 3], [5, 6, 7]]);
  assert.deepEqual(r.faces, []);
  assert.deepEqual([r.droppedFaces, r.invalidFaces], [2, 2]);
  const faces = [[0, 1, 2]], ok = sanitizeMesh(tri, faces);
  assert.equal(ok.faces, faces);
  assert.deepEqual([ok.droppedFaces, ok.invalidFaces, ok.badVertices], [0, 0, 0]);
  assert.deepEqual(sanitizeMesh(tri, undefined).faces, []);
});

test("#4636 the run uses the cleaned faces whenever any were dropped, and says which kind", () => {
  const s = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(s, /if \(clean\.badVertices \|\| clean\.droppedFaces\) \{/);
  assert.match(s, /\(GemPy returned no usable triangles\)/);
  assert.match(s, /badFaces\.push\(/);
});
