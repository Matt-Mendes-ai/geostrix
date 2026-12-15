// TASKS.csv #5068 (Codex audit 37, GS-414) — the guided Grade model read every assay row for its cut-off, while the grade shell run leaves out pXRF
// readings, QA/QC inserts and rows excluded in QAQC > Totals (excludeQAQC, unless the pane's Include QA/QC is ticked). Forty high pXRF readings moved
// the proposal; pXRF alone gave one. The guide now prepares its samples as the run does (lib/auto/gradeRunSamples.js). Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { HOLES, collarsOf, baseAssays, ctxOf } from "./helpers/guidedGrade.mjs";

const cutoffOf = (r) => (r.ok ? r.values.list[1] : null);

test("pXRF readings and rows excluded as totals leave the proposal where the lab assays put it", () => {
  const collars = collarsOf(), base = baseAssays();
  const clean = GRADE.auto(ctxOf(collars, base), "Au");
  assert.equal(clean.ok, true, JSON.stringify(clean.verdict));
  const pxrf = HOLES.flatMap((hole_id) => Array.from({ length: 10 }, (_, k) => ({ hole_id, from: 40 + k, to: 41 + k, source: "pXRF", values: { Au: 5200 + k } })));
  assert.equal(cutoffOf(GRADE.auto(ctxOf(collars, [...base, ...pxrf]), "Au")), cutoffOf(clean));
  const totals = HOLES.flatMap((hole_id) => Array.from({ length: 10 }, (_, k) => ({ hole_id, from: 60 + k, to: 61 + k, excluded: "total", values: { Au: 900 + k } })));
  assert.equal(cutoffOf(GRADE.auto(ctxOf(collars, [...base, ...totals]), "Au")), cutoffOf(clean));
  assert.equal(GRADE.auto(ctxOf(collars, pxrf), "Au").ok, false); // every row excluded: no proposal
  // Include QA/QC ticked in the pane (the run then keeps the inserts, never pXRF): the totals count again
  assert.notEqual(cutoffOf(GRADE.auto(ctxOf(collars, [...base, ...totals], { includeQAQC: true }), "Au")), cutoffOf(clean));
});
