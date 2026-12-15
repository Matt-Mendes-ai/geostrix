// TASKS.csv #5045 (Codex audit 35, GS-391) — pXRF readings are a track of their own, named: they were mixed with the laboratory's on one
// track and scale, with nothing to tell them apart
import test from "node:test";
import assert from "node:assert/strict";
import { numericTrackSources, numericTrackRows, trackValueText } from "../src/lib/fenceTrack.js";

const assays = [
  { hole_id: "A", from: 0, to: 2, values: { Au: 1 } },
  { hole_id: "A", from: 0, to: 2, source: "pXRF", values: { Au: 99, Cu: 5 } },
  { hole_id: "A", from: 2, to: 4, values: { Au: 0.5 }, qualifiers: { Au: "<" } },
];
const els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }];

test("a lab track and a pXRF track for an element read both ways; one for an element read one way", () => {
  const s = numericTrackSources({ assays, assayElements: els });
  assert.deepEqual(s.map((x) => x.key), ["assay:Au", "assay:Au:pxrf", "assay:Cu:pxrf"]);
  assert.match(s[1].label, /pXRF/); assert.doesNotMatch(s[0].label, /pXRF/);
});

test("each track and its scale holds its own readings", () => {
  const [lab, px] = numericTrackSources({ assays, assayElements: els });
  const a = numericTrackRows(lab, ["A"], assays), b = numericTrackRows(px, ["A"], assays);
  assert.deepEqual(a.byHole.A.map((r) => r.v), [1, 0.5]); assert.ok(a.hi < 2, String(a.hi));
  assert.deepEqual(b.byHole.A.map((r) => r.v), [99]);
  assert.deepEqual(a.byHole.A.map(trackValueText), ["1", "<1"]);
});
