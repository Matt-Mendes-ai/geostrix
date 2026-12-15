// TASKS.csv #5098 (audit GS-444) — a model cell with no value is not a measured 0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { logVsModel } from "../src/lib/downholeLogs.js";

const log = [1, 2, 3, 4].map((i) => ({ hole_id: "A", from: i, to: i + 1, values: { SG: i } }));
const model = (value) => [{ hole_id: "A", from: 0, to: 10, value }];

test("#5098 blank is missing, 0 and numeric text are values", () => {
  for (const v of [null, "", "  ", undefined]) assert.equal(logVsModel(log, "SG", model(v)).n, 0, JSON.stringify(v));
  assert.equal(logVsModel(log, "SG", model(0)).medianModel, 0);
  assert.equal(logVsModel(log, "SG", model("2.5")).medianModel, 2.5);
});
