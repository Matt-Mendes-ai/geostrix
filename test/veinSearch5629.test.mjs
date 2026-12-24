// TASKS.csv #5629 — a typed vein Search shorter than a grid cell dropped intercepts from the solid, or stopped the build. Made-up holes on a 2 m vein.
import test from "node:test";
import assert from "node:assert/strict";
import { buildVeinModel } from "../src/lib/vein.js";

const cut = (k, x, y, z = 0) => ({ holeId: `DH-${k}`, from: 99, to: 101, hw: { x, y, z: z + 1 }, fw: { x, y, z: z - 1 } });
const build = (list, o = {}) => buildVeinModel(list, { dip: 0, dipDir: 90, ...o });
const long = Array.from({ length: 303 }, (_, k) => cut(k, Math.floor(k / 3) * 50 + (k % 7), (k % 3) * 50 + (k % 5), 3 * Math.sin(k))); // 5,000 m by 100 m
// the intercepts with no cell of the solid around them
const lost = ({ field: f }) => f.points.filter((p) => { const i = Math.min(f.nu - 2, Math.floor((p.u - f.uMin) / f.du)), j = Math.min(f.nv - 2, Math.floor((p.v - f.vMin) / f.dv)), a = j * f.nu + i; return !(f.ok[a] && f.ok[a + 1] && f.ok[a + f.nu] && f.ok[a + f.nu + 1]); }).length;

test("a typed Search under one cell keeps every intercept", () => {
  for (const searchRadius of [15, 25, 40, 60, 84, 100]) { const m = build(long, { searchRadius }); assert.equal(m.grid.searchRadius, searchRadius); assert.equal(lost(m), 0, `Search ${searchRadius}`); }
});

test("also with a typed cell longer than the Search", () => {
  const m = build(long, { searchRadius: 40, cellSize: 50 });
  assert.equal(lost(m), 0); assert.ok(m.grid.cellSize < 40);
});

test("a typed Search the cells already suit keeps them", () => {
  const span = Math.max(...long.map((i) => i.hw.x)) - Math.min(...long.map((i) => i.hw.x));
  for (const searchRadius of [130, 250, 400]) assert.ok(Math.abs(build(long, { searchRadius }).grid.cellSize - span / 60) < 1e-9, `Search ${searchRadius}`);
  assert.equal(build(long, { searchRadius: 200, cellSize: 30 }).grid.cellSize, 30);
});

test("the automatic Search: 1/60 of the length for a cell, 1/20 for the Search, as before", () => {
  const m = build(long), { searchRadius, cellSize } = m.grid;
  assert.ok(Math.abs(searchRadius - 3 * cellSize) < 1e-9 && searchRadius > 249);
  assert.deepEqual(build(long, { searchRadius, cellSize }).solid, m.solid);
});
