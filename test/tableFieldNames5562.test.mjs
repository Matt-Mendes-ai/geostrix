// TASKS.csv #5562 (Codex drillholes review DH06) — a custom field named like a column of the exported table replaced the real value (a
// field 'lithology' wrote OLD where the log said GR). Such a field is now written as <name>_file, as the collars' fields are (#3613).
import { test } from "node:test";
import assert from "node:assert/strict";
import { surveyTableRows, layerTableRows, assayTableRows } from "../src/lib/drillholeTables.js";

const iv = { hole_id: "H", from: 0, to: 10 };

test("#5562 a log's own value is not replaced by a field of the same name", () => {
  const [r] = layerTableRows("litho", [{ ...iv, value: "GR", lithology: "OLD", colour: "red" }]);
  assert.equal(r.lithology, "GR");
  assert.equal(r.lithology_file, "OLD");
  assert.equal(r.colour, "red");
  // another case is the same column to an importer, and a field already called <name>_file is kept
  const [c] = layerTableRows("litho", [{ ...iv, value: "GR", Lithology: "OLD", Lithology_file: "older" }]);
  assert.deepEqual([c.lithology, c.Lithology_file, c.Lithology_file_file, c.Lithology], ["GR", "older", "OLD", undefined]);
});

test("#5562 structure, assay and survey tables keep their own columns", () => {
  const [s] = layerTableRows("structure", [{ hole_id: "H", depth: 5, value: "FLT", azimuth: 120, dip: 60, dip_direction: "east" }]);
  assert.deepEqual([s.dip_direction, s.dip_direction_file], [120, "east"]);
  const [a] = assayTableRows([{ ...iv, values: { Au: 2 }, Au_ppm: 99 }], [{ symbol: "Au", unit: "ppm" }]);
  assert.deepEqual([a.Au_ppm, a.Au_ppm_file], [2, 99]);
  const [v] = surveyTableRows([{ hole_id: "H", depth: 0, azimuth: 10, dip: 60, Dip: 1 }]);
  assert.deepEqual([v.dip, v.Dip_file, v.Dip], [-60, 1, undefined]);
});

test("#5562 fields with names of their own are written as before", () => {
  const [r] = layerTableRows("custom", [{ ...iv, value: "x", A: 1, a: 2, _private: 3 }]);
  assert.deepEqual(Object.keys(r), ["hole_id", "from", "to", "value", "A", "a"]);
});
