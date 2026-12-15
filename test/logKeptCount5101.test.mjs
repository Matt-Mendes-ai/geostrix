// TASKS.csv #5101 (audit GS-447) — the reading count is of the samples kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeLogToAssays } from "../src/lib/logComposite.js";

test("#5101 a discarded sample's reading is not counted", () => {
  const assays = [{ hole_id: "A", from: 0, to: 1, values: {} }, { hole_id: "A", from: 1, to: 2, values: {} }];
  const r = compositeLogToAssays({ symbol: "SG", assays: [{ hole_id: "A", from: 0, to: 1, values: { SG: 2 } }, { hole_id: "A", from: 1, to: 1.1, values: { SG: 2 } }] }, assays);
  assert.equal(r.samples, 1);
  assert.equal(r.thin, 1);
  assert.equal(r.readings, r.rows.reduce((s, x) => s + x.n, 0));
});
