// TASKS.csv #5029 (Codex audit 34, GS-375) — the sample counts and the metal in the richest samples are of samples, not of the pieces other
// elements' rows cut them into
import test from "node:test";
import assert from "node:assert/strict";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { row, units, near } from "./helpers/interceptRef.mjs";

const gold = row("H1", 0, 4, 12);
const silver = [[1, 2], [2, 3]].map(([from, to]) => ({ hole_id: "H1", from, to, values: { Ag: 5 } }));
const run = (rows, o = {}) => computeBestIntercepts(rows, "Au", "ppm", units, { cutoff: 1, ...o })[0];

test("#5029 silver-only rows leave one gold sample: one interval, no four-sample diagnostic, one sample cut", () => {
  const alone = run([gold], { topCut: 8 }), mixed = run([gold, ...silver], { topCut: 8 });
  assert.deepEqual([mixed.intervals, mixed.cutN, mixed.concentration], [alone.intervals, alone.cutN, alone.concentration]);
  assert.deepEqual([mixed.intervals, mixed.cutN], [1, 1]);
});

test("#5029 a re-assay inside its parent is two samples, each with its share of the metal", () => {
  // parent 0-4 m at 2; re-assays 1-2 and 2-3 m at 6 (the middle metres read 4), then 4-5 m at 10
  const c = run([row("H2", 0, 4, 2), row("H2", 1, 2, 6), row("H2", 2, 3, 6), row("H2", 4, 5, 10)]);
  assert.equal(c.intervals, 4);
  assert.equal(c.concentration.samples, 4);
  // metal: parent 2x1 + 4/2 + 4/2 + 2x1 = 8; re-assays 2 and 2; the last 10; total 22
  assert.ok(near(c.concentration.top1, 10 / 22) && near(c.concentration.top2, 18 / 22), JSON.stringify(c.concentration));
});
