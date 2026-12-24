// TASKS.csv #5519 — a mine with no hole type column: collars on the level of many upholes are not ground.
import { test } from "node:test";
import assert from "node:assert/strict";
const { undergroundCollars, surfaceCollars, collarsLookUnderground } = await import("../src/lib/collarGround.js");

const hole = (i, x, y, z, dip) => ({ hole_id: "H" + i, x, y, z, dip });

test("collars beside many upholes, on their level, are left out with them", () => {
  const mine = Array.from({ length: 20 }, (_, i) => hole(i, i * 8, 0, -780 - (i % 3), i < 8 ? -30 : 50));
  assert.equal(undergroundCollars(mine, []).ids.size, 20);
  assert.equal(surfaceCollars(mine, []).length, 0);
  assert.equal(collarsLookUnderground(mine, []).underground, true);
});

test("surface collars far above or away from the upholes stay", () => {
  const ug = Array.from({ length: 10 }, (_, i) => hole(i, i * 8, 0, 100, -30));
  const above = Array.from({ length: 10 }, (_, i) => hole(20 + i, i * 8, 5, 400, 60));
  const away = Array.from({ length: 10 }, (_, i) => hole(40 + i, 2000 + i * 50, 0, 100, 60));
  const left = surfaceCollars([...ug, ...above, ...away], []);
  assert.deepEqual(left.map((c) => c.hole_id), [...above, ...away].map((c) => c.hole_id));
});

test("a few upward dips do not take their neighbours", () => {
  const surface = Array.from({ length: 100 }, (_, i) => hole(i, i * 8, 0, 100, i < 4 ? -30 : 60));
  assert.equal(undergroundCollars(surface, []).ids.size, 4);
});
