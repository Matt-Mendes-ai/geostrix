// TASKS.csv #4695 — a solid's block id was 2 + (number of contacts) + s, but the labels are [above the tops, each unit once, the solids]:
// a unit with a top AND a base (two contacts, one unit) moved every solid one slot, so a closed Ore cube's cells took an id with no label
// (erased from the counts, no shell) or the next solid's name. Ids now come from the label table. Synthetic geometry only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { surfacesToBlock } from "../src/lib/surfaceSolids.js";
import { unitShell, meshVolume } from "../src/lib/unitVolumes.js";
import { box } from "./helpers/meshBoxes.mjs";

const plane = (name, z, extra = {}) => ({ name, ...extra, positions: new Float64Array([-1, -1, z, 5, -1, z, 5, 5, z, -1, 5, z]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
const build = (tops, solids) => surfacesToBlock({ tops, solids, extent: [0, 4, 0, 4, 0, 4], cell: 1, extend: false });
const cellsOf = (block, name) => {
  const id = block.labels.indexOf(name) + 1, [nx, ny, nz] = block.resolution, out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) if (block.ids[i * ny * nz + j * nz + k] === id) out.push([i, j, k].join(","));
  return out.sort();
};
const everyIdHasALabel = (block) => { for (const id of block.ids) if (id) assert.ok(block.labels[id - 1], `id ${id} has a label`); };
const oreCells = (() => { const out = []; for (let i = 1; i < 3; i++) for (let j = 1; j < 3; j++) for (let k = 1; k < 3; k++) out.push([i, j, k].join(",")); return out.sort(); })();

for (const withBase of [false, true]) {
  test(`a closed Ore cube in Host ${withBase ? "with a top and a base" : "with a top only"}: 56 Host + 8 Ore, the right cells, Ore's shell`, () => {
    const tops = [plane("Host top", 4, { unit: "Host" }), ...(withBase ? [plane("Host base", 0, { unit: "Host", role: "base" })] : [])];
    const r = build(tops, [box("Ore", [1, 1, 1], [3, 3, 3])]);
    everyIdHasALabel(r.block);
    assert.deepEqual(r.counts, { Host: 56, Ore: 8 });
    assert.deepEqual(cellsOf(r.block, "Ore"), oreCells);
    const s = unitShell(r.block, "Ore");
    assert.ok(s, "Ore has a shell");
    assert.equal(s.cells, 8);
    assert.ok(Math.abs(meshVolume(s.positions, s.indices) - 8) < 1e-9);
    const labelled = Object.values(r.counts).reduce((a, b) => a + b, 0) * r.cellVolume;
    assert.equal(labelled, 64, "the labelled volume is the box");
  });
}

test("a second solid with a top and a base: 55 Host + 8 Ore + 1 Vein, and a later solid still wins where they overlap", () => {
  const tops = [plane("Host top", 4, { unit: "Host" }), plane("Host base", 0, { unit: "Host", role: "base" })];
  const r = build(tops, [box("Ore", [1, 1, 1], [3, 3, 3]), box("Vein", [0, 0, 0], [1, 1, 1])]);
  everyIdHasALabel(r.block);
  assert.deepEqual(r.counts, { Host: 55, Ore: 8, Vein: 1 });
  assert.deepEqual(cellsOf(r.block, "Vein"), ["0,0,0"]);
  assert.deepEqual(cellsOf(r.block, "Ore"), oreCells);
  for (const u of ["Host", "Ore", "Vein"]) { const s = unitShell(r.block, u); assert.equal(s.cells, r.counts[u], u); }
  // overlap: a Vein over one Ore cell takes it (the later solid)
  const r2 = build(tops, [box("Ore", [1, 1, 1], [3, 3, 3]), box("Vein", [1, 1, 1], [2, 2, 2])]);
  assert.deepEqual(r2.counts, { Host: 56, Ore: 7, Vein: 1 });
  assert.deepEqual(cellsOf(r2.block, "Vein"), ["1,1,1"]);
});
