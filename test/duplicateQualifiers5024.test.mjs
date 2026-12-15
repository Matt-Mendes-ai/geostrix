// TASKS.csv #5024 (Codex audit 34, GS-370) — two rows with the same number but a different < / > are not a double import
import test from "node:test";
import assert from "node:assert/strict";
import { computeBestIntercepts, countDuplicateAssayIntervals } from "../src/lib/geochem.js";
import { row, units } from "./helpers/interceptRef.mjs";

const run = (rows) => { const r = computeBestIntercepts(rows, "Au", "ppm", units, { cutoff: 1 }); return { hits: r.map((c) => [c.from, c.to, c.avgGrade, c.overRange]), dups: r.stats.duplicatesSkipped }; };
const measured = row("H1", 0, 1, 2), below = row("H1", 0, 1, 2, { qualifiers: { Au: "<" } }), over = row("H1", 0, 1, 2, { qualifiers: { Au: ">" } });

test("#5024 a measured 2 and a '<2' give the same answer in either order", () => {
  const a = run([below, measured]), b = run([measured, below]);
  assert.deepEqual(a, b);
  assert.equal(a.hits.length, 1);
  assert.equal(a.dups, 0);
});

test("#5024 a measured 2 and a '>2' are both kept: the intercept is a minimum in either order", () => {
  const a = run([over, measured]), b = run([measured, over]);
  assert.deepEqual(a, b);
  assert.deepEqual(a.hits, [[0, 1, 2, true]]);
});

test("#5024 an identical row is still dropped, with or without an empty qualifier list", () => {
  assert.equal(run([measured, { ...measured, qualifiers: {} }]).dups, 1);
  assert.equal(run([below, { ...below }]).dups, 1);
  assert.equal(run([below, { ...below }]).hits.length, 0);
});

test("#5024 compositing's count of repeated intervals reads them as conflicting too", () => {
  assert.deepEqual(countDuplicateAssayIntervals([measured, below]), { exactDuplicates: 0, conflictingIntervals: 1 });
});
