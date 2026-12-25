// TASKS.csv #5727 — the covered share of a unit does not depend on where the block grid sits. By hand: vertical holes on a 50 m grid that each cover 25 m leave
// 1 - pi x 25^2 / 50^2 of the unit open. Blocks counted whole on a grid of round coordinates, half a block beside the model's, gave 64 % covered.
import test from "node:test";
import assert from "node:assert/strict";
import { voxelShell } from "../src/lib/voxelShell.js";
import * as UZ from "../src/lib/undrilledZones.js";

const TRUE = (100 * Math.PI * 25 ** 2) / 50 ** 2; // 78.54 %
const hole = (x, y) => [{ x, y, z: 700 }, { x, y, z: 200 }];
const share = (r) => (100 * r.coveredCells) / r.unitCells;
// 3 x 5 squares of 50 m, 30 m thick, a hole at the centre of each; 10 m model blocks centred at `at`, at + 10, ...
function hand(at = 5) {
  const cells = [], traces = [], e = at - 5;
  for (let i = 0; i < 15; i++) for (let j = 0; j < 25; j++) for (let k = 0; k < 3; k++) cells.push({ x: at + 10 * i, y: at + 10 * j, z: 440 + 10 * k, dx: 10, dy: 10, dz: 10, value: 5 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) traces.push(hole(e + 25 + 50 * i, e + 25 + 50 * j));
  return { cells, traces };
}
const unitOf = (h, params = {}) => { const s = voxelShell({ cells: h.cells }, { lo: 1 }); return { positions: s.positions, indices: s.indices, params: { model: "M", latticeSpacingM: s.spacing, latticeOriginM: s.origin, ...params } }; };
const run = (unit, traces, models) => { const own = UZ.shellOwnCells(unit); return UZ.undrilledZones({ solid: unit, traces, coverM: 25, ...own, origin: UZ.shellOrigin?.(unit, models), minZoneM3: null, minZoneBlocks: 8 }); };

test("#5727 the hand case: 78.5 % covered, on the model's own blocks, wherever they sit", () => {
  for (const at of [5, 0, 3.7]) {
    const h = hand(at), r = run(unitOf(h), h.traces);
    assert.equal(r.unitCells, 1125, `the model's blocks, centred at ${at}`);
    assert.ok(Math.abs(share(r) - TRUE) < 1, `${share(r)} at ${at}`);
    const left = r.zones.reduce((a, z) => a + z.volumeM3, 0) + r.ignored.cells * r.cellVolume;
    assert.ok(Math.abs(left - r.uncoveredCells * r.cellVolume) < 0.01, "the zones and those left out add up to what is open");
  }
});

test("#5727 a shell saved before the corner was recorded takes it from its block model, while that is there", () => {
  const h = hand(0), old = unitOf(h, { latticeOriginM: undefined });
  assert.equal(run(old, h.traces, [{ name: "M", cells: h.cells }]).unitCells, 1125);
  assert.equal(UZ.shellOrigin(old, []), null);
  assert.equal(UZ.shellOrigin(unitOf(h, { latticeOriginM: undefined, coarsened: 2 }), [{ name: "M", cells: h.cells }]), null, "drawn on a coarser grid");
  assert.equal(UZ.shellOrigin(unitOf(h, { latticeSpacingM: [10, 5, 10] })), null, "blocks not square in plan");
});

test("#5727 the share hardly moves with the grid when holes reach only 2 to 3 blocks", () => {
  const p = [0, 500, 0, 500, 400, 420], v = [];
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) v.push(p[x], p[y], p[z]);
  const solid = { positions: v, indices: [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3] };
  for (const cellM of [8, 10, 12.5]) {
    const got = [];
    for (const o of [0, 1.3, 2.5, 5]) {
      const traces = []; for (let i = -1; i < 11; i++) for (let j = -1; j < 11; j++) traces.push(hole(o + 50 * i, o + 50 * j));
      got.push(share(UZ.undrilledZones({ solid, traces, coverM: 25, cellM, origin: [0, 0, 0] })));
    }
    for (const g of got) assert.ok(Math.abs(g - TRUE) < 2, `${cellM} m blocks: ${got.map((x) => x.toFixed(1))}`);
  }
});
