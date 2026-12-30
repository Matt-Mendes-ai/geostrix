// TASKS.csv #6068 — the slope is carried through open air: a step the pattern leaves out as implied by two shorter ones was lost when the cell between
// them held no rock, so a cliff past open ground was left standing over the pit. The numbers are worked by hand or an outside solver's (PyMineFlow
// 0.1.0, run on this computer), kept as plain numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell, solvePit, buildPitGrid, pitEconomics } from "../src/lib/pitShell.js";

const total = (g, mined) => { let v = 0, n = 0; for (let q = 0; q < mined.length; q++) if (mined[q]) { v += g.value[q]; n++; } return [n, v]; };

test("ore at the foot of a cliff, by hand: 3 + 2 + 1 blocks of the cliff come with it", () => {
  const nx = 8, nz = 5, value = new Float64Array(nx * nz), rockT = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (k === 0 || i >= 3) { value[k * nx + i] = k === 0 && i === 1 ? 10 : -1; rockT[k * nx + i] = 1; }
  const g = { nx, ny: 1, nz, dx: 10, dy: 10, dz: 10, x0: 0, y0: 0, z0: 0, value, rockT }, s = solvePit(g, 45);
  assert.deepEqual(total(g, s.mined), [7, 4]);
  assert.equal(s.profit, 4);
  for (let q = 0; q < value.length; q++) if (s.mined[q]) assert.ok(rockT[q] > 0, "air is never mined");
});

const rough = (seed) => {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, nx = 14, ny = 9, nz = 8, n = nx * ny * nz, value = new Float64Array(n), rockT = new Float32Array(n);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const h = rnd() < 0.5 ? 2 : 3 + Math.floor(rnd() * 6); for (let k = 0; k < Math.min(h, nz); k++) { const q = (k * ny + j) * nx + i; rockT[q] = 1; value[q] = rnd() < 0.06 ? 20 + Math.floor(rnd() * 120) : -1 - Math.floor(rnd() * 5); } }
  return { nx, ny, nz, dx: 10, dy: 10, dz: 10, x0: 0, y0: 0, z0: 0, value, rockT };
};
test("rough ground: the pits an outside solver finds", () => {
  for (const [seed, slope, blocks, value] of [[1, 45, 240, 1405], [1, 38, 253, 1357], [9, 45, 206, 1368], [15, 45, 285, 2388], [23, 45, 159, 987], [23, 38, 171, 953], [27, 45, 209, 1115], [29, 45, 240, 1855]]) {
    const g = rough(seed);
    assert.deepEqual(total(g, solvePit(g, slope).mined), [blocks, value], `seed ${seed}, ${slope} degrees`);
  }
});

const ore = () => { const c = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) for (let k = 0; k < 3; k++) c.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: -5 - 10 * k, dx: 10, dy: 10, dz: 10, value: 2.5 }); return c; };
const cliff = (deg) => (x) => Math.min(150, Math.max(0, (x - 160) * Math.tan((deg * Math.PI) / 180))); // 40 m of open ground, then the hill
const inputs = { unit: "g/t", element: "Au", price: 1800, priceUnit: "oz", recovery: 90, miningCost: 3, processingCost: 15, density: 2.7, slopeDeg: 45 };
test("a steep hill past 40 m of open ground", () => {
  for (const [deg, blocks, cents] of [[50, 640, 12943403460], [60, 1168, 12548718556], [75, 1906, 11819786876]]) {
    const r = runPitShell({ ...inputs, cells: ore() }, { groundAt: cliff(deg) });
    assert.equal(r.blocks, blocks, `${deg} degrees`); assert.ok(Math.abs(r.money - cents / 100) < 50); assert.equal(r.touchesEdge, false);
  }
});

test("a plan limit still holds, and blocks in the air stay out", () => {
  const cells = [...ore(), { x: 165, y: 65, z: 215, dx: 10, dy: 10, dz: 10, value: 9 }]; // the last one hangs over the hill
  const o = { slopeDeg: 45, density: 2.7, economics: pitEconomics({ ...inputs, cells }), miningCost: 3, processingCost: 15, groundAt: cliff(75) };
  const g = buildPitGrid(cells, { ...o, limitM: 0 }), s = solvePit(g, 45);
  assert.equal(g.oreAboveGroundBlocks, 1);
  for (let q = 0; q < s.mined.length; q++) if (s.mined[q]) assert.ok(g.rockT[q] > 0 && g.value[q] > -1e14);
});

test("flat ground: no empty cell is taken into the solve", () => {
  const g = buildPitGrid(ore(), { slopeDeg: 45, density: 2.7, economics: pitEconomics({ ...inputs, cells: ore() }), miningCost: 3, processingCost: 15, groundAt: () => 0 });
  const s = solvePit(g, 45);
  let rock = 0; for (const t of g.rockT) if (t > 0) rock++;
  assert.ok(s.nodes <= rock);
});
