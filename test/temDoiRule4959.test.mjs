// TASKS.csv #4959 — the CSV's above_doi and the 3D points use one rule: the layer's middle is above the depth of investigation. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { modelsCsv } from "../src/lib/temInvert.js";
import { modelPoints } from "../src/lib/fdem.js";

const data = { x: [0], y: [0], line: [1] };
for (const doi of [3, 5, 8, 10, 12, 20, 22.4, 22.6, 100, null]) {
  test(`#4959 depth of investigation ${doi}`, () => {
    const result = { thick: [10, 10], condMs: [[10, 20, 30]], doi: [doi], chi: [1] };
    const csv = modelsCsv(data, result, [0]).text.trim().split("\n");
    const at = csv[0].split(",").indexOf("above_doi");
    const inCsv = csv.slice(1).map((l) => l.split(",")[at]).filter((v) => v !== "no").length;
    assert.equal(inCsv, modelPoints({ x: [0], y: [0], z: [0] }, result).rows.length);
  });
}
