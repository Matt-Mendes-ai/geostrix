// TASKS.csv #5099 (audit GS-445) — a long sample is found under any number of shorter ones inside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assayIntervals, intervalOf } from "../src/lib/downholeLogChannels.js";

test("#5099 nested and disjoint", () => {
  const at = (from, to) => ({ hole_id: "A", from, to, values: {} });
  const nested = assayIntervals([at(0, 100), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => at(i, i + 1))]).get("A");
  assert.equal(intervalOf(nested, 50), 0);
  assert.equal(intervalOf(nested, 101), -1);
  assert.equal(intervalOf(assayIntervals([at(0, 1), at(2, 3)]).get("A"), 1.5), -1);
});
