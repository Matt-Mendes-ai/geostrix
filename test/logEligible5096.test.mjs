// TASKS.csv #5096 (audit GS-442) — import, comparison and compositing take the same samples: no pXRF, excluded totals or QC inserts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { logVsAssay } from "../src/lib/downholeLogs.js";
import { assayIntervals } from "../src/lib/downholeLogChannels.js";
import { compositeLogToAssays } from "../src/lib/logComposite.js";

const at = (i, more = {}) => ({ hole_id: "A", from: i, to: i + 1, values: { U: 5 }, ...more });
const log = { symbol: "SG", assays: [0, 1, 2, 3].map((i) => ({ hole_id: "A", from: i, to: i + 1, values: { SG: 2 } })) };
const assays = [at(0, { source: "pXRF" }), at(1, { excluded: "total" }), at(2, { sample_type: "Standard" }), at(3)];

test("#5096 one population", () => {
  assert.equal(logVsAssay(log.assays, "SG", assays, "U", { U: "ppm" }).n, 1);
  assert.equal(logVsAssay(log.assays, "SG", assays, "U", { U: "ppm" }, { perSample: true }).n, 1);
  assert.deepEqual(compositeLogToAssays(log, assays).rows.map((r) => r.from), [3]);
  assert.deepEqual([...assayIntervals(assays).get("A").from], [3]);
  assert.equal(assayIntervals([assays[0], assays[1]])?.size || 0, 0);
});
