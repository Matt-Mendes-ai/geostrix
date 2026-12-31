// TASKS.csv #6126 (Codex, v0.2.49: solids, finding 4) — cut solids kept slivers that had no area left once drawn or exported, and still counted as valid.
import test from "node:test";
import assert from "node:assert/strict";
import { solidBoolean, clipSolidBySurface } from "../src/lib/solidBoolean.js";
import { validateSolid, isValidSolid } from "../src/lib/meshValidate.js";
import { mendFlat } from "../src/lib/mendFlat.js";
import { unitShell, meshVolume } from "../src/lib/unitVolumes.js";
import { marchingCubes } from "../src/lib/marchingCubes.js";

const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const box = (x0, y0, z0, x1 = x0 + 10, y1 = y0 + 10, z1 = z0 + 10) => ({ positions: Float64Array.from([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].flat()), indices: Uint32Array.from(F.flat()) });
const FORMS = { "as cut": (x) => x, "drawn (32 bits)": Math.fround, "exported (4 decimals)": (x) => +x.toFixed(4) };
const clean = (r, name, forms = Object.keys(FORMS)) => { for (const k of forms) { const v = validateSolid(Float64Array.from(r.positions, FORMS[k]), r.indices); assert.equal(v.degenerateTriangles, 0, `${name}, ${k}`); assert.ok(isValidSolid(v), `${name}, ${k}: ${JSON.stringify(v)}`); } };

for (const [at, both] of [[[5, 3, 2], 5 * 7 * 8], [[5, 0, 0], 500], [[5, 5, 0], 250], [[2, 2, 5], 8 * 8 * 5]]) test(`#6126 a 10 m cube and another at ${at.join(", ")}: no triangle without area, by hand ${both} m3 shared`, () => {
  for (const [op, want] of [["intersection", both], ["union", 2000 - both], ["difference", 1000 - both]]) {
    const r = solidBoolean(box(0, 0, 0), box(...at), op);
    clean(r, op);
    assert.ok(Math.abs(r.volumeM3 - want) < 0.25, `${op}: ${r.volumeM3} m3, by hand ${want}`); // the second cube is moved by a millimetre
    assert.ok(Math.abs(meshVolume(r.positions, r.indices) - r.volumeM3) < 1e-9, "the volume said is the mesh's own");
  }
});

test("#6126 blocks cut at their own faces, and a shell clipped by a level", () => {
  let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 12; k++) {
    const n = 5, ids = Array.from({ length: n ** 3 }, () => (rnd() < 0.6 ? 2 : 1)), s = unitShell({ extent: [0, 50, 0, 50, 0, 50], resolution: [n, n, n], ids, labels: [null, "X"] }, "X"), cells = (f) => 1000 * ids.filter((v, q) => v === 2 && f(Math.floor(q / 25), Math.floor(q / 5) % 5, q % 5)).length;
    const r = solidBoolean(s, box(-5, -5, -5, 20, 55, 30), "intersection"), want = cells((i, j, z) => i < 2 && z < 3);
    assert.ok(r.closed && Math.abs(r.volumeM3 - want) < 2e-3 * 8000, `${r.volumeM3} m3, by hand ${want}`);
    const v = validateSolid(Float64Array.from(r.positions, FORMS["exported (4 decimals)"]), r.indices);
    assert.deepEqual([v.openEdges, v.nonManifoldEdges, v.nonManifoldVertices, v.windingConflicts, v.degenerateTriangles, v.selfIntersectingPairs], [0, 0, 0, 0, 0, 0]);
  }
  const N = 14, f = new Float32Array(N ** 3); for (let q = 0; q < f.length; q++) f[q] = 5 - Math.hypot((q % N) - 6.5, (Math.floor(q / N) % N) - 6.5, Math.floor(q / N / N) - 6.5);
  const m = marchingCubes(f, N, N, N, 0, { spacing: { x: 10, y: 10, z: 10 } }), ball = { positions: Float64Array.from(m.vertices.flat()), indices: Uint32Array.from(m.faces.flat()) };
  const c = clipSolidBySurface(ball, { positions: Float64Array.from([-50, -50, 60, 200, -50, 60, 200, 200, 60, -50, 200, 60]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) }, { keep: "negative" });
  assert.ok(c.closed); clean(c, "ball", ["as cut", "exported (4 decimals)"]);
});

test("#6126 a mesh with nothing that narrow is left alone, and a small one is not drawn together", () => {
  const b = box(0, 0, 0); assert.equal(mendFlat(b), b);
  const m = mendFlat(box(0, 0, 0, 0.003, 0.003, 0.003), 0.005), v = validateSolid(m.positions, m.indices);
  assert.ok(v.triangles > 0 && v.openEdges === 0 && meshVolume(m.positions, m.indices) > 0);
});
