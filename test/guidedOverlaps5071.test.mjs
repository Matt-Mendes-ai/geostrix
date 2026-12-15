// TASKS.csv #5071 (Codex audit 37, GS-417) — coincident assay rows (a low grade and a re-assay of 5,000 over the same metre) were two samples to the
// guide but one averaged segment to the run (geochem.js rawSampleIntervals), so every resolved grade sat above the proposed cut-off. The guide now
// resolves overlaps and applies the pane's high-grade cap before reading the split. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { collarsOf, baseAssays, ctxOf } from "./helpers/guidedGrade.mjs";

const cutoffOf = (r) => (r.ok ? r.values.list[1] : r.verdict);

test("coincident pairs give the proposal of the same metres pre-resolved to their mean; the cap gives that of pre-capped grades", () => {
  const collars = collarsOf(), base = baseAssays();
  const twins = base.map((a, i) => ({ ...a, values: { Au: 5000 + i } }));
  const resolved = base.map((a, i) => ({ ...a, values: { Au: (a.values.Au + 5000 + i) / 2 } }));
  const raw = GRADE.auto(ctxOf(collars, [...base, ...twins]), "Au"), pre = GRADE.auto(ctxOf(collars, resolved), "Au");
  assert.deepEqual(cutoffOf(raw), cutoffOf(pre));
  const cap = 2;
  const capped = base.map((a) => ({ ...a, values: { Au: Math.min(a.values.Au, cap) } }));
  assert.deepEqual(cutoffOf(GRADE.auto(ctxOf(collars, base, { capValue: cap }), "Au")), cutoffOf(GRADE.auto(ctxOf(collars, capped), "Au")));
});
