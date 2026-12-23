// TASKS.csv #5520 (results review of v0.2.37, finding 4) — with no terrain, holes sampled from surface had their ground raised by a whole cell
// (#3580's lift ran for every sample, not only for those above the collar surface): 13 to 18 % of a flat sheet's tonnes stood above the collars.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groundNotBelowSamples } from "../src/lib/groundNotBelowSamples.js";
import { collarGround } from "../src/lib/collarGround.js";
import { estimateDenseGrid } from "../src/lib/estimation.js";
import { capFieldAtGround } from "../src/lib/groundCap.js";

// a flat sheet 7 m thick, 3 m under gently rolling ground: 7 x 7 vertical holes 50 m apart, sampled every metre from 0 m
const topo = (x, y) => 300 + 6 * Math.sin(x / 90) + 4 * Math.cos(y / 70);
const collars = [], points = [];
for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
  const x = 25 + 50 * i, y = 25 + 50 * j, z = topo(x, y), hole_id = `DH-${collars.length + 1}`;
  collars.push({ hole_id, x, y, z, length: 20 });
  for (let d = 0; d < 20; d++) points.push({ hole_id, x, y, z: z - d - 0.5, value: d >= 3 && d < 10 ? 1 : 0.05, from: d, to: d + 1, length: 1 });
}
const ground = collarGround(collars, []);

test("a sheet sampled from surface: the ground stays the collar surface, whatever the cell", () => {
  for (const cell of [5, 10, 25, 50]) {
    const g = groundNotBelowSamples(ground, points, { reachM: cell, marginM: cell / 2, collars });
    assert.equal(g.lifted, 0);
    for (const c of collars) assert.equal(g.at(c.x + 4, c.y - 3), ground(c.x + 4, c.y - 3), `${cell} m cells at ${c.hole_id}`);
  }
});

test("the same sheet as a shell at 25 m cells: no node of it is above the collar surface", () => {
  const cell = 25, bounds = { xmin: 0, xmax: 350, ymin: 0, ymax: 350, zmin: 250, zmax: 375 };
  const g = estimateDenseGrid(points, { bounds, cellSize: { dx: cell, dy: cell, dz: cell }, method: "idw2", searchRadius: 80, minSamples: 1, maxSamples: 16, minHoles: 1, maxBlocks: 1e6 });
  const at = groundNotBelowSamples(ground, points, { reachM: cell, marginM: cell / 2, collars }).at;
  const v = capFieldAtGround(g.values, g.nx, g.ny, g.nz, g.origin, g.cellSize, 0.2, at).values;
  let inside = 0, air = 0;
  for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    if (!(v[i + g.nx * (j + g.ny * k)] >= 0.2)) continue;
    inside++; if (g.origin.z + k * cell > ground(g.origin.x + i * cell, g.origin.y + j * cell)) air++;
  }
  assert.ok(inside > 50, `a real shell: ${inside} nodes`);
  assert.equal(air, 0);
});

test("a sample above the collar surface (#3580): the cell that holds it is kept, never above its own hole's collar, and only round it", () => {
  const flat = () => 100, ridge = [{ hole_id: 7, x: 50, y: 50, z: 130, length: 2 }, { hole_id: 7, x: 50, y: 50, z: 80, length: 2 }];
  const run = (cz, cell) => groundNotBelowSamples(flat, ridge, { reachM: cell, marginM: cell / 2, collars: [{ hole_id: "7", z: cz }] });
  assert.equal(run(200, 10).lifted, 1);
  assert.equal(run(200, 10).at(50, 50), 136, "its top (131 m) and half a cell");
  assert.equal(run(133, 10).at(50, 50), 133, "no higher than its own collar");
  assert.equal(run(133, 50).at(50, 50), 133, "at any cell size");
  assert.equal(run(110, 10).at(50, 50), 130, "a hole drilled upward: the sample itself is still under the ground");
  assert.equal(run(200, 10).at(80, 50), 100, "past a cell or so the collar surface is unchanged");
});

test("wiring: the three cuts pass the holes' collars and half a cell; the estimate says how many blocks it kept above the collar surface", () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const r = src("modules/viewer/modellingRuns.js");
  assert.match(r, /pts, \{ reachM: altCellReal, marginM: altCellReal \/ 2, collars, originZ: o\.z \}/);
  assert.match(r, /points, \{ reachM: gsCellReal, marginM: gsCellReal \/ 2, collars \}/);
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /marginM: cell3\.dz \/ 2, collars \}/);
  assert.match(m, /est\.keptAboveGround = /);
  assert.match(m, /result\.keptAboveGround > 0/);
});
