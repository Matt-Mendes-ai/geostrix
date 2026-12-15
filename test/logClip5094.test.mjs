// TASKS.csv #5094 (audit GS-440) — a reading crossing a sample boundary counts in each sample by the length it has inside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeLogToAssays } from "../src/lib/logComposite.js";
import { logVsAssay } from "../src/lib/downholeLogs.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const sample = (from, to, U) => ({ hole_id: "A", from, to, values: { U } });
const log = (...spans) => ({ symbol: "SG", assays: spans.map(([from, to, v]) => ({ hole_id: "A", from, to, values: { SG: v } })) });

test("#5094 composite: only the part inside the sample weighs", () => {
  const r = compositeLogToAssays(log([0, 1, 10], [1, 3, 40]), [sample(0, 2.1, 1)]);
  near(r.rows[0].value, (10 * 1 + 40 * 1.1) / 2.1);
});

test("#5094 composite: a straddling reading goes into both samples", () => {
  const r = compositeLogToAssays(log([0, 1, 10], [1, 3, 40], [3, 4, 10]), [sample(0, 2, 1), sample(2, 4, 1)]);
  assert.deepEqual(r.rows.map((x) => [x.value, x.n]), [[25, 2], [25, 2]]);
  assert.equal(r.readings, 3);
});

test("#5094 per-sample scatter weighs the same way", () => {
  const d = log([0, 1, 10], [1, 3, 40], [3, 4, 10]);
  const vs = logVsAssay(d.assays, "SG", [sample(0, 2, 1), sample(2, 4, 3)], "U", { U: "ppm" }, { perSample: true });
  assert.deepEqual(vs.pairs, [[25, 1], [25, 3]]);
});
