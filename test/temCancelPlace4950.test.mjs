// TASKS.csv #4950 — a cancelled 1D inversion places the stations it finished; unfinished ones are skipped. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { mergePartials, partialResult, modelsCsv } from "../src/lib/temInvert.js";
import { modelPoints } from "../src/lib/fdem.js";

const one = (j, pass = 0) => ({ idx: [j], pass, condMs: [[10, 20, 30]], chi: [1], doi: [null], pred: [[1]] });
const stations = (z) => ({ x: [0, 10, 20, 30], y: [0, 0, 0, 0], z });

test("#4950 noncontiguous finished stations are placed where they are", () => {
  const r = partialResult(mergePartials(null, [one(1), one(3)]), 4, [5, 10]);
  const out = modelPoints(stations([100, 100, 100, 100]), r);
  assert.deepEqual([...new Set(out.rows.map((q) => q.x))], [10, 30]);
  assert.equal(out.rows.length, 6);
});
test("#4950 an unfinished station with no elevation is not counted as unplaced", () => {
  const r = partialResult(mergePartials(null, [one(1), one(3)]), 4, [5, 10]);
  const out = modelPoints(stations([NaN, 100, 100, NaN]), r);
  assert.equal(out.noZ, 1);
  assert.equal(out.rows.length, 3);
});
test("#4950 a partial second pass over picked stations, and the CSV", () => {
  const r = partialResult(mergePartials(null, [one(0), one(2), one(0, 1)]), 4, [5, 10]), pick = [1, 3, 0, 2];
  assert.equal(modelPoints(stations([100, 100, 100, 100]), r, { pick }).rows.length, 6);
  assert.equal(modelsCsv({ x: [0, 1, 2, 3], y: [0, 0, 0, 0], line: [1, 1, 1, 1] }, r, pick).rows, 6);
});
