// TASKS.csv #5070 (Codex audit 37, GS-416) — intervals past the end of a hole (or reversed) are left out by the run (estimation.js
// samplePointsFromIntervals drops a midpoint off the trace; rawSampleIntervals drops a reversed row), but the guide placed them anyway (clamped on
// the trace, or below the collar), and they moved its cut-off and search. Synthetic 200 m holes.
import test from "node:test";
import assert from "node:assert/strict";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { HOLES, collarsOf, baseAssays, ctxOf } from "./helpers/guidedGrade.mjs";

const settings = (r) => (r.ok ? [r.values.list[1], r.values.list[2], r.values.list[4]] : r.verdict);

test("beyond-toe and reversed rows leave the clean proposal unchanged", () => {
  const collars = collarsOf(), base = baseAssays(), clean = GRADE.auto(ctxOf(collars, base), "Au");
  assert.equal(clean.ok, true, JSON.stringify(clean.verdict));
  const beyond = HOLES.flatMap((hole_id) => Array.from({ length: 10 }, (_, k) => ({ hole_id, from: 230 + k, to: 231 + k, values: { Au: 40 + k } })));
  assert.deepEqual(settings(GRADE.auto(ctxOf(collars, [...base, ...beyond]), "Au")), settings(clean));
  const reversed = HOLES.flatMap((hole_id) => Array.from({ length: 10 }, (_, k) => ({ hole_id, from: 101 + k, to: 100 + k, values: { Au: 40 + k } })));
  assert.deepEqual(settings(GRADE.auto(ctxOf(collars, [...base, ...reversed]), "Au")), settings(clean));
});
