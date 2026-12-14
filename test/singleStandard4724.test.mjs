// TASKS.csv #4724 — a standard read once is checked against its certificate; only limits from the standard's own scatter need two readings.
// Synthetic (invented mean 1, SD 0.05).
import test from "node:test";
import assert from "node:assert/strict";
import { standardGroups, standardSeries } from "../src/lib/qaqc.js";

const units = { Au: "ppm" };
const std = (au) => ({ hole_id: "STD-1", qc_code: "CRM-A", sample_type: "standard", values: { Au: au } });
const cert = { mean: 1, sd: 0.05 };

test("one reading is a group, judged against supplied certificate values", () => {
  const [g] = standardGroups([std(1.5)]);
  assert.equal(g.rows.length, 1);
  const bad = standardSeries(g.rows, "Au", units, cert);
  assert.deepEqual([bad.points[0].outside2sd, bad.points[0].outside3sd, bad.biasPct], [true, true, 50]);
  const ok = standardSeries([std(1.02)], "Au", units, cert);
  assert.deepEqual([ok.points[0].outside2sd, ok.points[0].outside3sd], [false, false]);
});

test("one reading without a certificate is listed, not judged", () => {
  const s = standardSeries([std(1.5)], "Au", units);
  assert.equal(s.limits, null);
  assert.equal(s.points.length, 1);
  assert.equal(s.points[0].outside2sd, undefined);
});
