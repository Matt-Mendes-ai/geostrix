// TASKS.csv #5095 (audit GS-441) — a row without the chosen element does not hide another row of the same interval that has it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { logVsAssay } from "../src/lib/downholeLogs.js";

const at = (i, values) => ({ hole_id: "A", from: i, to: i + 1, values });
const log = { symbol: "SG", assays: [0, 1, 2, 3].map((i) => ({ hole_id: "A", from: i + 0.25, to: i + 0.75, values: { SG: 2 + i } })) };
const u = [0, 1, 2, 3].map((i) => at(i, { U: 10 + i })), au = [0, 1, 2, 3].map((i) => at(i, { Au: 1 }));

test("#5095 four pairs whichever suite comes first", () => {
  for (const assays of [[...au, ...u], [...u, ...au]]) for (const perSample of [false, true]) {
    const vs = logVsAssay(log.assays, "SG", assays, "U", { U: "ppm", Au: "ppm" }, { perSample });
    assert.deepEqual(vs.pairs, [[2, 10], [3, 11], [4, 12], [5, 13]]);
  }
});
