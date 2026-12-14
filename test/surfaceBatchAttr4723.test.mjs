// TASKS.csv #4723 (Codex audit 12, GS-95) — batching by a sample column put each control under its certificate instead, showing false shortages.
import test from "node:test";
import assert from "node:assert/strict";
import { batchSummary } from "../src/lib/surfaceQaqc.js";

const samples = [{ sample_id: "S1", cert: "Lab1", attrs: { area: "East" }, values: {} }];
const blank = (attrs) => ({ kind: "blank", source: "inserted", batch: "Lab1", sample_id: "B", values: {}, ...(attrs ? { attrs } : {}) });
const rows = (batchBy, records, s = samples) => batchSummary(s, records, { batchBy, targets: { blank: 1 } }).map((b) => [b.batch, b.samples, b.blank, b.short.blank]);

test("#4723 a column groups controls the way it groups samples", () => {
  assert.deepEqual(rows("attr:area", [blank({ area: "East" })]), [["East", 1, 1, false]]);
  assert.deepEqual(rows("attr:area", [blank()]), [["(blank)", 0, 1, false], ["East", 1, 0, true]]);
  assert.deepEqual(rows("attr:area", [blank({ area: "" })], [{ sample_id: "S2", attrs: { area: "" }, values: {} }]), [["(blank)", 1, 1, false]]);
});

test("#4723 certificate batches are unchanged", () => {
  assert.deepEqual(rows("certificate", [blank({ area: "East" })]), [["Lab1", 1, 1, false]]);
});
