// TASKS.csv #5062 (audit 36, GS-408) — the run planner built runs without looking at gaps: for unit A logged at 0-3 and 97-100 m with nothing
// between, holeRuns sized one 100 m run and unitRuns one 6 m run (so the 3 m runs did not count as thin), while unitIntercepts found two 3 m
// intercepts. One gap-aware builder (logRuns) now serves all three: a gap ends a run, touching rows of one class are one run, overlapping
// rows merge. Made-up hole.
import test from "node:test";
import assert from "node:assert/strict";
import { holeRuns, unitRuns, focusPlan, THIN_RUN_M } from "../src/lib/geomlPlan.js";
import { unitIntercepts, logRuns } from "../src/lib/geomlIntercepts.js";

const T = new Set(["A"]);
const iv = (from, to, value) => ({ hole_id: "DH-1", from, to, value });

test("separated: two 3 m runs everywhere, thin, no contact across the gap", () => {
  const log = [iv(0, 3, "A"), iv(97, 100, "A")];
  assert.deepEqual(unitRuns(log, T), [3, 3]);
  assert.deepEqual(holeRuns(log, T), { lengths: [3, 3], contacts: 0 });
  assert.deepEqual(unitIntercepts(log, T).map((r) => [r.from, r.to]), [[0, 3], [97, 100]]);
  const f = focusPlan(log, T, 10, 0, 0);
  assert.equal(f.medianRunM, 3);
  assert.ok(f.thin && 3 < THIN_RUN_M);
});

test("touching: other rock between, two contacts", () => {
  const log = [iv(0, 3, "A"), iv(3, 97, "B"), iv(97, 100, "A")];
  assert.deepEqual(unitRuns(log, T), [3, 3]);
  assert.deepEqual(holeRuns(log, T), { lengths: [3, 94, 3], contacts: 2 });
});

test("overlapping rows of one class merge, never count twice", () => {
  const log = [iv(0, 5, "A"), iv(4, 8, "A"), iv(8, 10, "B")];
  assert.deepEqual(unitRuns(log, T), [8]);
  assert.deepEqual(holeRuns(log, T), { lengths: [8, 2], contacts: 1 });
  assert.deepEqual(unitIntercepts(log, T).map((r) => [r.from, r.to]), [[0, 8]]);
});

test("one builder", () => {
  assert.deepEqual(logRuns([iv(0, 3, "A"), iv(3.005, 5, "A"), iv(9, 10, "B")], T).map((r) => [r.target, r.from, r.to]), [[true, 0, 5], [false, 9, 10]]);
});
