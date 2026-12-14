// TASKS.csv #4864 (audit 24, GS-217) — a block clipped by a solid kept the right volume (its share inside) but the benches split that volume over
// the block's full height: a 2 m cube centred at z 4 with only its upper half inside the box (4..24) gave the floors at 3 and 4 m 2 m³ each,
// where all 4 m³ lie on the floor at 4. The share sampling now keeps where in the block's height the inside part is. Synthetic box.
import test from "node:test";
import assert from "node:assert/strict";
import { blocksInsideSolid, gradeTonnageByBench, gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { setJoin, memberMeansByBench } from "../src/lib/setLimits.js";

const box = (() => {
  const v = [[4, 4, 4], [24, 4, 4], [24, 24, 4], [4, 24, 4], [4, 4, 24], [24, 4, 24], [24, 24, 24], [4, 24, 24]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { positions: Float64Array.from(v.flat()), indices: Uint32Array.from(f.flat()) };
})();
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const cube = (z, value = 1) => ({ x: 10, y: 10, z, dx: 2, dy: 2, dz: 2, value });

test("the upper half inside: its whole 4 m³ on the bench that holds it, none below, and the total unchanged", () => {
  const r = blocksInsideSolid([cube(4)], box.positions, box.indices, { mode: "share", samples: 2 });
  assert.equal(r.partial, 1);
  const benches = gradeTonnageByBench(r.cells, { cutoff: 0, benchH: 1, datum: 0, density: 2 });
  const at = (rl) => benches.find((b) => b.floorRL === rl);
  assert.equal(at(3), undefined, "nothing on the floor at 3 m (outside the solid)");
  near(at(4).volumeM3, 4, "floor 4 volume");
  near(at(4).tonnes, 8, "floor 4 tonnes");
  near(benches.reduce((s, b) => s + b.volumeM3, 0), gradeTonnageTable(r.cells, { cutoffs: [0] })[0].volumeM3, "benches add up to the table");
});

test("the lower half inside (the top face cuts it): all on the lower bench; a wholly inside block still splits by height", () => {
  const r = blocksInsideSolid([cube(24), cube(10)], box.positions, box.indices, { mode: "share", samples: 2 });
  const benches = gradeTonnageByBench(r.cells, { cutoff: 0, benchH: 1, datum: 0 });
  const at = (rl) => benches.find((b) => b.floorRL === rl);
  near(at(23).volumeM3, 4, "floor 23");
  assert.equal(at(24), undefined, "nothing above the solid");
  near(at(9).volumeM3, 4, "inside block, lower half");
  near(at(10).volumeM3, 4, "inside block, upper half");
});

test("the set members' means per bench use the same split", () => {
  const r = blocksInsideSolid([cube(4, 1)], box.positions, box.indices, { mode: "share", samples: 2 });
  const lat = { dx: 2, dy: 2, dz: 2, ox: 9, oy: 9, oz: 3 };
  const join = setJoin(lat, [{ element: "Cu", unit: "%", name: "Cu", cells: [{ x: 10, y: 10, z: 4, value: 0.5 }] }]);
  const rows = memberMeansByBench(r.cells, join, { cutoff: 0, benchH: 1, datum: 0 });
  const floors = rows.map((b) => b.floorRL).sort((a, b) => a - b);
  assert.deepEqual(floors, [4]);
});
