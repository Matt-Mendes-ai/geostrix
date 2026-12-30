// TASKS.csv #6067 — a pit beside higher ground gets the room its walls need: the grid was sized from the ground over the block model alone, so the hill
// next to it was cut off at the grid's edge (less waste, a higher margin). The expected pits are an outside solver's (PyMineFlow 0.1.0, run on this
// computer on a grid wide enough for the hill), kept as plain numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { runPitShell, runPitSeries, buildPitGrid, pitEconomics, solvePit, pitSurface } from "../src/lib/pitShell.js";
import { wallLine, wallRoom, meetsOutside } from "../src/lib/pitRoom.js";
import { idwGround } from "../src/lib/collarGround.js";

const tan = (a) => Math.tan((a * Math.PI) / 180);
const ore = (benches, value = 2.5) => { const c = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) for (let k = 0; k < benches; k++) c.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: -5 - 10 * k, dx: 10, dy: 10, dz: 10, value }); return c; };
const hillFrom = (x0, deg, high = 150) => (x) => Math.min(high, Math.max(0, (x - x0) * tan(deg)));
const inputs = (cells, slopeDeg, more = {}) => ({ cells, unit: "g/t", element: "Au", price: 1800, priceUnit: "oz", recovery: 90, miningCost: 3, processingCost: 15, density: 2.7, slopeDeg, ...more });
const options = (inp, groundAt, more = {}) => ({ slopeDeg: inp.slopeDeg, sectorSlopes: inp.sectorSlopes, upperSlope: inp.upperSlope, density: 2.7, economics: pitEconomics(inp), miningCost: 3, processingCost: 15, groundAt, ...more });

test("a hill beside the ore: the pit an outside solver finds", () => {
  // benches of ore, pit slope, hill slope, blocks mined, margin in cents
  for (const [benches, slope, hill, blocks, cents] of [[6, 45, 0, 1696, 25502550624], [6, 45, 30, 2210, 25206052056], [6, 45, 40, 2762, 24630926438], [6, 45, 50, 3664, 23666192494], [6, 45, 60, 4666, 22826651954], [6, 40, 35, 2838, 24732751270], [6, 40, 45, 3850, 23524814850]]) {
    const r = runPitShell(inputs(ore(benches), slope), { groundAt: hillFrom(120, hill) });
    assert.equal(r.blocks, blocks, `hill ${hill}`);
    assert.ok(Math.abs(r.money - cents / 100) < 50, `hill ${hill}: ${r.money} against ${cents / 100}`);
    assert.equal(r.touchesEdge, false);
    structuredClone(r); // it crosses from the worker
  }
});

test("flat ground, and a mountain no wall can reach, leave the grid as it was", () => {
  const inp = inputs(ore(6), 45), dims = (g) => [g.nx, g.ny, g.nz, g.x0, g.y0, g.z0, g.dx, g.dy, g.dz];
  const flat = dims(buildPitGrid(inp.cells, options(inp, () => 0)));
  assert.deepEqual(flat, [24, 24, 6, -60, -60, -60, 10, 10, 10]);
  assert.deepEqual(dims(buildPitGrid(inp.cells, options(inp, (x) => (x > 2000 ? 1500 : 0)))), flat); // the 45 degree wall is 1,820 m up out there
  // a summit inside the grid's corner that no wall meets adds no benches
  assert.deepEqual(dims(buildPitGrid(inp.cells, options(inp, (x, y) => (x > 170 && y > 170 ? 5 : 0)))), flat);
});

test("the room keeps the grid on the blocks' lattice and the cells at their size", () => {
  const inp = inputs(ore(6), 45), g = buildPitGrid(inp.cells, options(inp, (x) => hillFrom(0, 35)(-x)));
  assert.ok(g.x0 < -100, "room on the hill's side");
  assert.ok(g.x0 % 10 === 0 && g.y0 % 10 === 0);
  assert.deepEqual([g.dx, g.dy, g.dz, g.coarsened], [10, 10, 10, false]);
});

test("the room when it does not fit the limit: the cells keep their size, and the pit says it is cut off", () => {
  const inp = inputs(ore(6), 45), groundAt = hillFrom(120, 50), full = buildPitGrid(inp.cells, options(inp, groundAt)), n = full.nx * full.ny * full.nz;
  const g = buildPitGrid(inp.cells, options(inp, groundAt, { maxCells: Math.round(n * 0.4) }));
  assert.ok(g.nx * g.ny * g.nz <= n * 0.4); assert.equal(g.dx, 10); assert.equal(g.dz, 10); assert.equal(g.coarsened, false);
  assert.equal(pitSurface(g, solvePit(g, 45).mined).touchesEdge, true);
  assert.equal(pitSurface(full, solvePit(full, 45).mined).touchesEdge, false);
});

test("ground left outside is only a warning for a pit whose wall reaches it", () => {
  const line = wallLine(0, 45), pit = [{ x: 0, y: 0, z: 0 }];
  assert.equal(meetsOutside(pit, [{ x: 100, y: 0, g: 101 }], line), true);
  assert.equal(meetsOutside(pit, [{ x: 100, y: 0, g: 99 }], line), false);
  assert.equal(meetsOutside([{ x: 0, y: 0, z: 50 }], [{ x: 100, y: 0, g: 101 }], line), false); // a shallower pit of the same series
});

test("nested pits: each run carries its own figures and its own warning", () => {
  const inp = inputs(ore(6), 45), groundAt = hillFrom(120, 40), { runs } = runPitSeries(inp, [0.5, 1], { groundAt }), one = runPitShell(inp, { groundAt });
  assert.equal(runs[1].blocks, 2762); assert.equal(Math.round(runs[1].moneyBase), Math.round(one.money));
  assert.deepEqual(runs.map((r) => r.touchesEdge), [false, false]);
});

test("an upper slope and a flatter wall sector get their room beside a hill too", () => {
  const groundAt = hillFrom(120, 30), padded = [...ore(6), ...[[-395, -395], [595, 595], [-395, 595], [595, -395]].map(([x, y]) => ({ x, y, z: -55, dx: 10, dy: 10, dz: 10, value: 0 }))];
  for (const more of [{ upperSlope: { slopeDeg: 36, rl: 0 } }, { sectorSlopes: { E: 37 } }]) {
    const a = runPitShell(inputs(ore(6), 45, more), { groundAt }), b = runPitShell(inputs(padded, 45, more), { groundAt }); // b: barren blocks far out widen the grid by hand
    assert.equal(a.touchesEdge, false); assert.equal(a.blocks, b.blocks); assert.ok(Math.abs(a.money - b.money) < 1);
  }
});

test("a plan limit needs no room far past it", () => {
  const inp = inputs(ore(6), 45), groundAt = hillFrom(120, 40), free = buildPitGrid(inp.cells, options(inp, groundAt)), held = buildPitGrid(inp.cells, options(inp, groundAt, { limitM: 60 }));
  assert.ok(held.nx < free.nx);
  assert.equal(pitSurface(held, solvePit(held, 45).mined).touchesEdge, false);
});

test("the search: it ends with the ground, and at the highest a collar surface can be", () => {
  const box = { x0: 0, x1: 100, y0: 0, y1: 100 }, line = wallLine(0, 45);
  let looks = 0;
  const some = wallRoom({ box, base: 50, cell: 10, line, groundAt: (x, y) => { looks++; return x > -200 && x < 300 && y > -200 && y < 300 ? 0 : NaN; } });
  assert.deepEqual([some.w, some.e, some.met.length], [50, 50, 0]); assert.ok(looks < 4000);
  const at = idwGround([{ x: 0, y: 0, z: 40 }, { x: 90, y: 90, z: 70 }]);
  assert.equal(at.max, 70);
  looks = 0; const counted = (x, y) => { looks++; return at(x, y); }; counted.max = at.max;
  wallRoom({ box, base: 80, cell: 10, line, groundAt: counted });
  assert.equal(looks, 0); // the wall is above every collar already
});
