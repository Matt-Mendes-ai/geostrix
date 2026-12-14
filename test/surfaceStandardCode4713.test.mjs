// TASKS.csv #4713 (Codex audit 12, GS-85) — standards from a sample file were grouped by sample id, not by their CRM column, so none could fail.
// The reference values here are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { qcRecordFromFileRow, standardsByCode } from "../src/lib/surfaceQaqc.js";

const std = (sample_id, au, attrs) => ({ ...qcRecordFromFileRow({ sample_id, type: "STD", values: { Au: au }, attrs }), id: sample_id });
const groups = (records, certified) => standardsByCode(records, "Au", { Au: "ppm" }, certified).map((g) => [g.code, g.n, g.fails]).sort();

test("#4713 the CRM column names the material, whatever the sample ids", () => {
  for (const col of ["CRM", "Standard", "Standard ID", "crm_name"]) {
    assert.deepEqual(groups([std("X0", 1, { [col]: "OREAS 62" }), std("X1", 1.5, { [col]: "OREAS 62" })], { "OREAS 62": { Au: { mean: 1, sd: 0.05 } } }), [["OREAS 62", 2, 1]], col);
  }
});

test("#4713 with no CRM named, the id still does (#919)", () => {
  assert.deepEqual(groups([std("STD-01", 1), std("STD-02", 1), std("OREAS 501", 2), std("OREAS 502", 3)]), [["OREAS 501", 1, 0], ["OREAS 502", 1, 0], ["STD", 2, 0]]);
  assert.deepEqual(groups([std("OREAS 501", 2, { Standard: "Y" }), std("OREAS 502", 3, { Standard: "STD" })]), [["OREAS 501", 1, 0], ["OREAS 502", 1, 0]]);
  const old = { id: "o", sample_id: "OREAS 501", kind: "standard", source: "inserted", code: "OREAS", values: { Au: 2 } }; // a pooled code saved before #919
  assert.deepEqual(groups([old]), [["OREAS 501", 1, 0]]);
});
