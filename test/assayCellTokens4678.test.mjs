// TASKS.csv #4678 (Codex audit 07, GS-51) — '1.00-1.25' and '1.2e' read as grades, '<=0.05' and '>=5' were blank with no word. The whole cell has
// to be a number; what is not keeps its text on the row, in the Data table and the export.
import test from "node:test";
import assert from "node:assert/strict";
import { parseAssayValue, assayQualifier, readAssayCell, readLoiCell, mergeAssayRows, mergeSurfaceSamples, assayExportRows, blankDetectionLimit, columnDetectionLimit } from "../src/lib/geochem.js";
import { buildTable } from "../src/lib/dataTable.js";

test("#4678 whole numbers, exponents and limit signs are read", () => {
  const ok = [["1.00", 1, null], [" 12 ", 12, null], [".5", 0.5, null], ["5.", 5, null], ["+3", 3, null], ["1.2e-3", 0.0012, null], ["1E3", 1000, null], ["2.5e+2", 250, null],
    ["<0.05", 0.025, "<"], ["< 0.05", 0.025, "<"], ["<=0.05", 0.025, "<"], ["≤0.05", 0.025, "<"], [">5", 5, ">"], [">=5", 5, ">"], ["≥ 5", 5, ">"], ["12.3*", 12.3, null], ["0.5%", 0.5, null], [">100%", 100, ">"]];
  for (const [raw, v, q] of ok) { assert.equal(parseAssayValue(raw), v, raw); assert.equal(assayQualifier(raw), q, raw); }
  assert.equal(parseAssayValue(7.5), 7.5);
});

test("#4678 a range, an unfinished exponent or trailing text is no number", () => {
  for (const raw of ["1.00-1.25", "1.2e", "1.2e+", "1,234", "10 000", "5 ppb", "12.5 g/t", "100+", "Infinity", "0x1A", "3..5", "<>5", "approx 3", "IS?"]) {
    assert.equal(parseAssayValue(raw), null, raw);
    assert.equal(assayQualifier(raw), null, raw);
    assert.deepEqual(readAssayCell(raw), { value: null, qualifier: null, kind: "bad_text" }, raw);
    assert.equal(readLoiCell(raw).kind, "bad_text", raw);
  }
});

test("#4678 blanks and the lab's notations are not 'unreadable'", () => {
  for (const raw of [null, undefined, "", "   "]) assert.equal(readAssayCell(raw).kind, null, String(raw));
  assert.equal(readAssayCell("NS").kind, "na_text");
  assert.equal(readAssayCell("BDL", "bdl", 0, 0.01).kind, "txt_bdl");
});

test("#4678 the column's detection limit counts '<=' as a limit and nothing from an unreadable cell", () => {
  assert.equal(columnDetectionLimit(["<=0.05", "<0.05", "3"]), 0.05);
  assert.deepEqual(blankDetectionLimit(["≤0.01", "0.002-0.004", "5"]), { limit: 0.01, basis: "lt" });
  assert.deepEqual(blankDetectionLimit(["0.002-0.004", "5"]), { limit: 5, basis: "min" });
});

const EL = [{ symbol: "Au", unit: "ppm" }];
const bad = { hole_id: "H1", from: 0, to: 1, values: {}, notRead: { Au: "1.00-1.25" } };

test("#4678 re-importing over a wrongly read value removes it and keeps the text", () => {
  const before = [{ hole_id: "H1", from: 0, to: 1, values: { Au: 1, Cu: 5 }, qualifiers: { Au: "<" } }];
  const [row] = mergeAssayRows(before, [bad]).rows;
  assert.deepEqual(row, { hole_id: "H1", from: 0, to: 1, values: { Cu: 5 }, notRead: { Au: "1.00-1.25" } });
  // and a later file with a real value removes the text
  const [fixed] = mergeAssayRows([row], [{ hole_id: "H1", from: 0, to: 1, values: { Au: 1.12 } }]).rows;
  assert.deepEqual(fixed, { hole_id: "H1", from: 0, to: 1, values: { Cu: 5, Au: 1.12 } });
});

test("#4678 surface samples are merged the same way", () => {
  const before = [{ sample_id: "S1", medium: "soil", x: 1, y: 2, z: 3, values: { Au: 1 }, bdl: ["Au"] }];
  const { samples: [s] } = mergeSurfaceSamples(before, [{ sample_id: "S1", medium: "soil", x: 1, y: 2, z: 3, values: {}, notRead: { Au: "1.2e" } }]);
  assert.deepEqual(s, { sample_id: "S1", medium: "soil", x: 1, y: 2, z: 3, values: {}, notRead: { Au: "1.2e" } });
});

test("#4678 the export and the Data table show the text as written", () => {
  assert.equal(assayExportRows([bad], EL)[0].Au_ppm, "1.00-1.25");
  const t = buildTable("assays", { assays: [bad], assayElements: EL });
  assert.equal(t.rows[0][t.columns.findIndex((c) => c.element === "Au")], "1.00-1.25");
});
