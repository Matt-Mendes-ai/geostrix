// TASKS.csv #5479 — three places still lost the below-detection mark: the surface-sample CSV wrote half the limit as a result, the QA/QC
// duplicate CSV did the same for the original, and the Silvertip loader dropped the flag of its drill assays. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { surfaceSampleRows, surfaceSampleFeatures } from "../src/lib/overlayExport.js";
import { duplicatePairs } from "../src/lib/qaqc.js";
import { qaqcDuplicateRows } from "../src/lib/analysisExports.js";
import { silvertipAssays } from "../src/lib/sampleSilvertip.js";
import { readAssayCell } from "../src/lib/geochem.js";
import { isBelowDetection, qualifierOf } from "../src/lib/assayFlags.js";

const samples = [{ sample_id: "S1", x: 1, y: 2, z: 3, values: { Au: 0.0025, Cu: 120 }, bdl: ["Au"] }];
const elements = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }];

test("#5479 the surface CSV writes the limit after '<', which the import reads back as below detection", () => {
  const [r] = surfaceSampleRows(samples, elements);
  assert.equal(r.Au_ppm, "<0.005");
  assert.equal(r.Cu_ppm, 120);
  const back = readAssayCell(String(r.Au_ppm));
  assert.deepEqual([back.value, back.qualifier], [0.0025, "<"]);
});

test("#5479 the GeoPackage / KML attribute stays a number, with the below_detection list", () => {
  const [f] = surfaceSampleFeatures(samples, elements).features;
  assert.equal(f.attributes.Au_ppm, 0.0025);
  assert.equal(f.attributes.below_detection, "Au");
});

const row = (sample_id, au, more = {}) => ({ hole_id: "H", from: 0, to: 1, sample_id, values: { Au: au }, ...more });
const units = { Au: "ppm" };

test("#5479 a below-detection side of a duplicate pair is written '<limit'", () => {
  for (const [orig, dup, want] of [
    [row("P", 0.0025, { qualifiers: { Au: "<" } }), row("D", 0.01, { sample_type: "dup", parent_id: "P" }), ["<0.005", 0.01]],
    [row("P", 0.01), row("D", 0.0025, { bdl: ["Au"], sample_type: "dup", parent_id: "P" }), [0.01, "<0.005"]],
  ]) {
    const pairs = duplicatePairs([orig, dup], "Au", units);
    const [r] = qaqcDuplicateRows(pairs, { unknown: "type not stated", field: "field" }, () => 20);
    assert.deepEqual([r.original_value, r.duplicate_value], want);
    assert.deepEqual([r.rpd_pct, r.within_limit], ["≥ 66.67", false]); // #6020: under 0.005 against 0.01 is at least that
  }
});

test("#5479 the Silvertip drill assays keep '<' and '>'", () => {
  const { rows } = silvertipAssays("hole_id,from,to,Au_ppm,Cu_pct\nT1,0,1,-0.005,1.2\nT1,1,2,<0.01,>20\nT1,2,3,0.4,0.5\n");
  assert.ok(isBelowDetection(rows[0], "Au"));
  assert.ok(isBelowDetection(rows[1], "Au"));
  assert.equal(qualifierOf(rows[1], "Cu"), ">");
  assert.equal(rows[2].qualifiers, undefined);
});
