// TASKS.csv #5030 (Codex audit 34, GS-376) — the top cut is applied to each result before overlapping results are averaged
import test from "node:test";
import assert from "node:assert/strict";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { row, units, near } from "./helpers/interceptRef.mjs";

const run = (rows) => computeBestIntercepts(rows, "Au", "ppm", units, { cutoff: 1, topCut: 10 })[0];

test("#5030 results of 20 and 2 over one metre: 11 uncut, 6 at a cut of 10, one sample cut", () => {
  const c = run([row("H1", 0, 1, 20), row("H1", 0, 1, 2)]);
  assert.ok(near(c.avgGrade, 11) && near(c.cutGrade, 6), `${c.avgGrade} ${c.cutGrade}`);
  assert.equal(c.cutN, 1);
});

test("#5030 a partial overlap: only the result over the cut is cut", () => {
  const c = run([row("H2", 0, 2, 4), row("H2", 1, 2, 30)]); // pieces: 4, then (4 + 30) / 2 -> (4 + 10) / 2 cut
  assert.ok(near(c.avgGrade, (4 + 17) / 2) && near(c.cutGrade, (4 + 7) / 2), `${c.avgGrade} ${c.cutGrade}`);
  assert.equal(c.cutN, 1);
  assert.deepEqual([c.from, c.to], [0, 2]);
});
