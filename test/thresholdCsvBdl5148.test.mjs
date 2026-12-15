// TASKS.csv #5148 (Codex audit 40, GS-485) — the threshold CSVs read only a surface sample's bdl list: two drill rows marked '<' in their
// qualifiers exported with below_detection blank, as did a surface sample with a '<' qualifier. Both exports now read isBelowDetection (the
// rule the pane counts by), and a value on the file's censoring floor (half a limit substituted, #1520: a guess) says 'inferred', apart from
// an explicit flag's 'yes'. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { thresholdRows, drillThresholdRows } from "../src/lib/analysisExports.js";
import { populations, candidateThresholds } from "../src/lib/thresholds.js";

const units = { Au: "ppm" };
const opts = (data, floor) => {
  const pops = populations(data, { valueOf: (s) => s.values.Au, keyOf: () => "All" }).map((p) => ({ ...p, cand: candidateThresholds(p.summary) }));
  return { symbol: "Au", unit: "ppm", units, pops, keyOf: () => "All", method: "p90", methodLabel: "90th percentile", floor };
};

test("drill rows: a '<' qualifier, a measured value, a value on the floor", () => {
  const rows = [
    { hole_id: "DH-23-001", from: 0, to: 1, values: { Au: 0.01 }, qualifiers: { Au: "<" } },
    { hole_id: "DH-23-001", from: 1, to: 2, values: { Au: 0.01 }, qualifiers: { Au: "<" } },
    { hole_id: "DH-23-001", from: 2, to: 3, values: { Au: 1.2 } },
    { hole_id: "DH-23-001", from: 3, to: 4, values: { Au: 0.0025 } },
  ];
  assert.deepEqual(drillThresholdRows(rows, opts(rows, 0.0025)).map((r) => r.below_detection), ["yes", "yes", "", "inferred"]);
  assert.deepEqual(drillThresholdRows(rows, opts(rows, null)).map((r) => r.below_detection), ["yes", "yes", "", ""]);
});

test("surface samples: a bdl list, a '<' qualifier, a measured value", () => {
  const s = [
    { sample_id: "S-1", x: 0, y: 0, medium: "soil", values: { Au: 0.01 }, bdl: ["Au"] },
    { sample_id: "S-2", x: 1, y: 0, medium: "soil", values: { Au: 0.01 }, qualifiers: { Au: "<" } },
    { sample_id: "S-3", x: 2, y: 0, medium: "soil", values: { Au: 0.4 } },
  ];
  assert.deepEqual(thresholdRows(s, opts(s, null)).map((r) => r.below_detection), ["yes", "yes", ""]);
});

test("the pane passes its censoring floor to the export", () => {
  assert.match(readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8"), /\(popData, \{ symbol, unit, units, pops, keyOf, method, floor: floor\?\.floor \?\? null, /);
});
