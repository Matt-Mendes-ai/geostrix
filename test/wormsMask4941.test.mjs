// TASKS.csv #4941 (Codex audit 29, GS-293) — worms reported a crest on a missing cell: with index 17 of grid G set to NaN, a crest height of 20 m
// came back there. The gradient's central difference used the two valid neighbours across the missing centre, and the crest test never
// looked at the centre. A missing cell now has no gradient, so no crest: every worm is on a valid input cell, at every height. Grid G from the
// audit (16 x 16, 10 m); synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { worms, applyGridFilter } from "../src/lib/gridFilters.js";

const gridG = (holes = []) => {
  const values = Float64Array.from({ length: 256 }, (_, i) => Math.sin(i * 0.4) + Math.cos(i * 0.32));
  for (const k of holes) values[k] = NaN;
  return { nx: 16, ny: 16, dx: 10, dy: 10, values };
};
const onValid = (g, out) => out.every((v, k) => !Number.isFinite(v) || Number.isFinite(g.values[k]));

test("an isolated hole has no crest", () => {
  const g = gridG([17]), r = worms(g);
  assert.ok(!Number.isFinite(r.values[17]), `crest ${r.values[17]} m on the missing cell`);
  assert.ok(onValid(g, r.values));
});

test("a wider gap, at each height on its own: crests only on valid cells", () => {
  const holes = [];
  for (let j = 6; j < 9; j++) for (let i = 5; i < 10; i++) holes.push(j * 16 + i);
  const g = gridG(holes);
  for (const h of [10, 20, 40]) assert.ok(onValid(g, worms(g, { heights: [h] }).values), `h ${h}`);
});

test("a whole grid finds crests as before, and the tilt of a gappy grid stays off the gap (the controls)", () => {
  assert.ok(worms(gridG()).count > 0);
  const g = gridG([17]);
  assert.ok(!Number.isFinite(applyGridFilter(g, "tilt").values[17]));
});
