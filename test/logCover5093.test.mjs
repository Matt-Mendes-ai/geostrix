// TASKS.csv #5093 (audit GS-439) — the coverage of a sample is the core its readings cover, not the sum of their lengths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeLogToAssays } from "../src/lib/logComposite.js";

const assays = [{ hole_id: "A", from: 0, to: 1, values: {} }];
const log = (...spans) => ({ symbol: "SG", assays: spans.map(([from, to, v = 2]) => ({ hole_id: "A", from, to, values: { SG: v } })) });

test("#5093 two readings of the same 30 cm do not cover half a sample", () => {
  const r = compositeLogToAssays(log([0, 0.3], [0, 0.3]), assays);
  assert.equal(r.rows.length, 0);
  assert.equal(r.thin, 1);
});

test("#5093 partial overlaps count once; exactly half is enough", () => {
  assert.equal(compositeLogToAssays(log([0, 0.3], [0.2, 0.45]), assays).rows.length, 0);
  assert.equal(compositeLogToAssays(log([0, 0.3], [0.2, 0.5]), assays).rows.length, 1);
  assert.equal(compositeLogToAssays(log([0.3, 0.5], [0, 0.3]), assays).rows.length, 1);
});
