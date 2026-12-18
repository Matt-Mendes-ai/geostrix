// TASKS.csv #5234 — a layer-cake unit whose thickness picks all lie on one line (a single fence of holes) got one mean thickness everywhere:
// the thin-plate spline cannot be fitted to collinear picks, and the fallback was their mean, so the unit missed its own picks (1, 2.5 and
// 4 m modelled 2.5 m: a 1.5 m miss in the model check). Now the field varies along the line through the picks (linear between them, held
// at the end picks' values beyond them) and is constant across it. Synthetic holes and numbers only (DH-23-0xx ids).
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, fieldThrough, gridAt, CAKE_MISS_M } from "../src/lib/layerCake.js";

test("#5234 fieldThrough: picks in a line are honoured, linear between them, constant across the line and beyond its ends", () => {
  // a north-east fence: (0, 0) 1 m, (100, 100) 2.5 m, (300, 300) 4 m
  const f = fieldThrough([{ x: 100, y: 100, v: 2.5 }, { x: 0, y: 0, v: 1 }, { x: 300, y: 300, v: 4 }]);
  for (const [x, y, v] of [[0, 0, 1], [100, 100, 2.5], [300, 300, 4]]) assert.ok(Math.abs(f(x, y) - v) < 1e-9, `pick (${x}, ${y}): ${f(x, y)}`);
  assert.ok(Math.abs(f(50, 50) - 1.75) < 1e-9, "halfway between the first two");
  assert.ok(Math.abs(f(200, 200) - 3.25) < 1e-9, "halfway between the last two");
  assert.ok(Math.abs(f(50 + 80, 50 - 80) - 1.75) < 1e-9, "across the line: the same as on it");
  assert.ok(Math.abs(f(-200, -200) - 1) < 1e-9 && Math.abs(f(900, 900) - 4) < 1e-9, "beyond the ends: the end picks' values");
  // two picks are a line too
  const g = fieldThrough([{ x: 0, y: 0, v: 2 }, { x: 0, y: 200, v: 3 }]);
  assert.ok(Math.abs(g(40, 100) - 2.5) < 1e-9 && Math.abs(g(0, 0) - 2) < 1e-9 && Math.abs(g(0, 200) - 3) < 1e-9);
  // two picks at one place (a hole logged twice): their mean there
  const h = fieldThrough([{ x: 0, y: 0, v: 1 }, { x: 0, y: 0, v: 3 }, { x: 0, y: 100, v: 4 }]);
  assert.ok(Math.abs(h(0, 0) - 2) < 1e-9 && Math.abs(h(0, 100) - 4) < 1e-9);
  // one pick, or picks not in a line: as before (its value; the spline through them)
  assert.equal(fieldThrough([{ x: 5, y: 5, v: 7 }])(100, -40), 7);
  const s = fieldThrough([{ x: 0, y: 0, v: 1 }, { x: 100, y: 0, v: 2 }, { x: 0, y: 100, v: 3 }]);
  assert.ok(Math.abs(s(100, 0) - 2) < 1e-9 && Math.abs(s(50, 50) - 2.5) < 1e-9, "a plane through three picks");
});

test("#5234 a unit picked in three holes of one fence is its logged thickness at each, and the model check says so", () => {
  // 4 x 3 holes 250 m apart; UL's top logged only in the west fence (three holes on x = -375), 1, 2.5 and 4 m above UM's
  const holes = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: -375 + 250 * i, y: 250 - 250 * j });
  const line = holes.filter((h) => h.x === -375), specs = [
    { meshName: "UL", points: line.map((h, q) => ({ x: h.x, y: h.y, z: 30 + [1, 2.5, 4][q], hole_id: h.id })) },
    { meshName: "UM", points: holes.map((h) => ({ x: h.x, y: h.y, z: 30, hole_id: h.id })) },
    { meshName: "UN", points: holes.map((h) => ({ x: h.x, y: h.y, z: 10, hole_id: h.id })) },
  ];
  const r = layerCake(specs, [-562.5, 562.5, -387.5, 387.5, -100, 100], [69, 48, 20]);
  const t = (x, y) => gridAt(r.slabs.tops[0], r.grid, x, y) - gridAt(r.slabs.tops[1], r.grid, x, y);
  line.forEach((h, q) => assert.ok(Math.abs(t(h.x, h.y) - [1, 2.5, 4][q]) <= CAKE_MISS_M, `${h.id}: ${t(h.x, h.y).toFixed(3)} m, logged ${[1, 2.5, 4][q]} m`));
  const miss = r.report.thicknessMiss.find((m) => m.unit === "UL");
  assert.ok(miss && miss.worst <= CAKE_MISS_M, `UL misses ${miss?.worst} m`);
  // east of the fence, the same thickness as on it at that northing
  assert.ok(Math.abs(t(300, 0) - 2.5) <= CAKE_MISS_M, `east of the fence: ${t(300, 0).toFixed(3)}`);
});
