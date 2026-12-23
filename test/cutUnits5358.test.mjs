// TASKS.csv #5358 — units cut at the new ground: the volume the pit takes from each, on synthetic boxes.
import test from "node:test";
import assert from "node:assert/strict";
import { runSolidToolJob } from "../src/lib/solidToolsJob.js";

const terrain = { bbox: [0, 0, 1000, 1000], gridW: 101, gridH: 101, elevations: Array.from({ length: 101 * 101 }, (_, i) => 500 + (i % 101)) };
function box(x0, y0, z0, x1, y1, z1, lid = true) {
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], P = [];
  for (const z of [z0, z1]) for (const [x, y] of c) P.push(x, y, z);
  const I = [0, 2, 1, 0, 3, 2];
  if (lid) I.push(4, 5, 6, 4, 6, 7);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(i, j, j + 4, i, j + 4, i + 4); }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}
const units = [
  { id: "deep", ...box(300, 300, 450, 700, 600, 520) }, // the pit takes 200 x 100 x 20
  { id: "far", ...box(800, 800, 450, 900, 900, 500) },
  { id: "below", ...box(300, 300, 300, 700, 600, 400) }, // under the pit floor
];

for (const turned of [false, true]) {
  test(`only the unit the pit reaches is cut, with its volume within 1 % (pit wound ${turned ? "one way" : "the other"})`, () => {
    const pit = box(403, 397, 500, 603, 497, 600, false);
    if (turned) for (let i = 0; i < pit.indices.length; i += 3) [pit.indices[i], pit.indices[i + 1]] = [pit.indices[i + 1], pit.indices[i]];
    const r = runSolidToolJob({ kind: "merge", mesh: pit, terrain, fill: false, units });
    assert.deepEqual(r.units.map((u) => u.id), ["deep"]);
    assert.ok(Math.abs(r.units[0].removedM3 - 400000) < 4000, String(r.units[0].removedM3));
    assert.equal(r.units[0].closed, true);
  });
}
