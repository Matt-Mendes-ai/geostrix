// TASKS.csv #5072 (Codex audit 37, GS-418) — forty results of 1.00 to 1.39 all reported '<' (varying reporting limits) gave a proposed cut-off of 1.2:
// the guide dropped the qualifier, and a repeated-minimum check cannot see limits that vary. Policy: a '<' result is a low grade of unknown value. It
// counts in the sampled length, below any cut-off, but never places the split; with no measured result there is no automatic cut-off. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";
import { HOLES, collarsOf, baseAssays, ctxOf } from "./helpers/guidedGrade.mjs";

const lt = (hole_id, from, v) => ({ hole_id, from, to: from + 1, values: { Au: v }, qualifiers: { Au: "<" } });

test("all results '<': no automatic split", () => {
  const rows = HOLES.flatMap((h, i) => Array.from({ length: 10 }, (_, k) => lt(h, 20 + k, 1 + (i * 10 + k) / 100)));
  const r = GRADE.auto(ctxOf(collarsOf(), rows), "Au");
  assert.equal(r.ok, false);
  assert.match(r.verdict.join(" "), /Only 0 samples above the detection floor/);
});

test("'<' results mixed in at limits above some measured grades: the cut-off is the measured results' own, and none counts above it", () => {
  const collars = collarsOf(), base = baseAssays(), clean = GRADE.auto(ctxOf(collars, base), "Au");
  const mixed = [...base, ...HOLES.flatMap((h, i) => Array.from({ length: 10 }, (_, k) => lt(h, 60 + k, 2 + (i * 10 + k) / 10)))];
  const r = GRADE.auto(ctxOf(collars, mixed), "Au");
  assert.equal(r.ok, true, JSON.stringify(r.verdict));
  assert.equal(r.values.list[1], clean.values.list[1]);
  // the censored metres are in the length, below the cut-off: 16 of 80 m above, not 56
  const samples = mixed.map((a) => ({ hole_id: a.hole_id, from: a.from, to: a.to, value: a.values.Au, x: 0, y: 0, z: 0, ...(a.qualifiers ? { lt: true } : {}) }));
  const g = autoGradeShell({ collars, samples, unit: "ppm" });
  assert.equal(Math.round(100 * g.values.shareAbove), 20);
});
