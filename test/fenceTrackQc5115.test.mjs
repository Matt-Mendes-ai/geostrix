// TASKS.csv #5115 — the fence diagram's numeric track drew every assay row of a hole, QA/QC inserts and rows excluded in QAQC > Totals
// included, though every other grade tool leaves them out (the shared eligible population)
import test from "node:test";
import assert from "node:assert/strict";
import { numericTrackSources, numericTrackRows } from "../src/lib/fenceTrack.js";

const assays = [
  { hole_id: "A", from: 0, to: 2, values: { Au: 1 } },
  { hole_id: "A", from: 2, to: 4, values: { Au: 500 }, sample_type: "Standard" },
  { hole_id: "A", from: 4, to: 6, values: { Au: 400 }, sample_type: "Blank" },
  { hole_id: "A", from: 6, to: 8, values: { Au: 300 }, excluded: "total" },
  { hole_id: "A", from: 8, to: 10, values: { Au: 2 } },
  { hole_id: "A", from: 0, to: 2, source: "pXRF", values: { Au: 7 } },
  { hole_id: "A", from: 2, to: 4, source: "pXRF", values: { Au: 900 }, sample_type: "Standard" },
];
const els = [{ symbol: "Au", unit: "ppm" }];

test("only the eligible rows are drawn, laboratory and pXRF alike", () => {
  const [lab, px] = numericTrackSources({ assays, assayElements: els });
  const a = numericTrackRows(lab, ["A"], assays), b = numericTrackRows(px, ["A"], assays);
  assert.deepEqual(a.byHole.A.map((r) => r.v), [1, 2]); assert.ok(a.hi < 5, String(a.hi));
  assert.deepEqual(b.byHole.A.map((r) => r.v), [7]);
});

test("an element read only in QC rows draws nothing, and gives no pXRF track", () => {
  const onlyQc = [{ hole_id: "A", from: 0, to: 2, values: { Au: 500, Cu: 1 }, sample_type: "Standard" }, { hole_id: "A", from: 2, to: 4, values: { Cu: 2 } }];
  const s = numericTrackSources({ assays: [...onlyQc, { hole_id: "A", from: 4, to: 5, source: "pXRF", values: { Au: 9 }, sample_type: "Blank" }], assayElements: [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }] });
  assert.deepEqual(s.map((x) => x.key), ["assay:Au", "assay:Cu"]);
  assert.equal(numericTrackRows(s[0], ["A"], onlyQc).n, 0);
});
