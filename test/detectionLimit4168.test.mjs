// TASKS.csv #4168 — the Data table (and its Export CSV) printed '<' + the stored HALF limit: the lab's As '<2' read '<1'. Synthetic assays only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildTable, cellText } from "../src/lib/dataTable.js";
import { reportedLimit } from "../src/lib/detectionLimit.js";
import { assayValueText } from "../src/lib/viewer/identify.js";

const store = {
  assayElements: [{ symbol: "As", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }, { symbol: "Au", unit: "g/t" }],
  assays: [
    { hole_id: "ZZ-01", from: 0, to: 2, values: { As: 1, Cu: 434, Au: 0.0005 }, qualifiers: { As: "<", Au: "<" } },   // '<2' ppm, 434, '<0.001' g/t
    { hole_id: "ZZ-01", from: 2, to: 4, values: { As: 2, Cu: 98, Au: 0.002 } },                                      // a measured 2 at the limit: no flag
    { hole_id: "ZZ-01", from: 4, to: 6, values: { As: 5, Cu: 10, Au: 0.0025 }, qualifiers: { As: "<" } },            // '<10'
  ],
};

test("#4168 a flagged cell reads as the limit the lab reported (twice the stored value), as Identify prints it", () => {
  const t = buildTable("assays", store);
  const col = (sym) => t.columns.findIndex((c) => c.element === sym);
  const text = (row, sym) => cellText(t, row, col(sym), t.rows[row][col(sym)]);
  assert.equal(text(0, "As"), "<2");
  assert.equal(text(0, "Au"), "<0.001");
  assert.equal(text(2, "As"), "<10");
  assert.equal(text(0, "Cu"), "434", "an unflagged value is as it is");
  assert.equal(text(1, "As"), "2", "a measured value AT a limit carries no '<'");
  assert.equal(t.rows[0][col("As")], 1, "the number stays the stored one: sorting and filtering are unchanged");
  // the same words as the Identify card, for the same cells
  assert.equal(assayValueText(store.assays[0], "As"), "<2");
  assert.equal(assayValueText(store.assays[2], "As"), "<10");
  assert.equal(reportedLimit(0.00111), 0.00222);
  assert.equal(reportedLimit(0.25), 0.5);
});

test("#4168 the Export CSV and the grid use the same text", () => {
  const m = fs.readFileSync(new URL("../src/components/DrillTableModal.jsx", import.meta.url), "utf8");
  assert.match(m, /table\.lt\?\.get\(i\)\?\.has\(ci\) \? cellText\(table, i, ci, v\) : v/, "the CSV");
  assert.match(m, /const txt = flagged \? cellText\(table, ri, ci, v\) : fmt\(v\);/, "the grid");
  assert.doesNotMatch(m, /`<\$\{v\}`/, "no '<' in front of a stored value any more");
  assert.match(fs.readFileSync(new URL("../src/lib/viewer/identify.js", import.meta.url), "utf8"), /`<\$\{num\(reportedLimit\(v\), 6\)\}`/, "Identify reads the limit from the one helper");
});
