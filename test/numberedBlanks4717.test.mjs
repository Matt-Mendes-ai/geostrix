// TASKS.csv #4717 — numbered blanks (Blank 1, BLK-02, BLANK_3) are blanks on every import path, so they stay out of grade inputs. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { sampleTypeClass, classifyQAQCRow, excludeQAQC, blankRows } from "../src/lib/qaqc.js";
import { qcFields } from "../src/lib/assayQcColumns.js";
import { classifyLabQcName, qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";

const BLANKS = ["Blank 1", "BLK-02", "BLANK_3", "blk2", "Blanks", "BL-4", "Field Blank 1", "Pulp_Blank_2"];
const OTHERS = ["Blanket", "Blake", "Block A", "BLEG"];

test("a numbered blank is a blank by its sample type, and other words are not", () => {
  for (const t of BLANKS) assert.equal(sampleTypeClass(t), "blank", t);
  for (const t of OTHERS) assert.equal(sampleTypeClass(t), null, t);
});

test("the samples kept for grades, and the Blanks table", () => {
  const rows = ["core", "Blank 1", "BLK-02", "BLANK_3", "Blanket"].map((sample_type, i) => ({ hole_id: "H1", from: i, to: i + 1, sample_id: "S" + i, sample_type, values: { Au: 0.001 } }));
  assert.deepEqual(excludeQAQC(rows).map((r) => r.sample_id), ["S0", "S4"]);
  assert.deepEqual(blankRows(rows, "Au", { Au: "ppm" }, 0.02).map((r) => r.sample_id), ["S1", "S2", "S3"]);
  assert.equal(classifyQAQCRow({ hole_id: "BLANKET-01" }), "regular");
  assert.equal(classifyQAQCRow({ hole_id: "BLK_07" }), "blank");
});

test("a CRM name column, a lab certificate's QC row and a file row agree", () => {
  for (const name of ["BLK_02", "Blank 3", "Coarse_BLK-1"]) {
    assert.equal(qcFields({ t: "Control", c: name }, { sample_type: "t", qc_code: "c" }).sample_type, "blank", name);
    assert.equal(qcRecordFromFileRow({ type: "Control", values: {}, attrs: { CRM: name } }).kind, "blank", name);
  }
  for (const name of ["BLK_02", "Blank_3", "method_blank", "BL-1"]) assert.equal(classifyLabQcName(name).kind, "blank", name);
  assert.equal(qcFields({ t: "Control", c: "Blanket" }, { sample_type: "t", qc_code: "c" }).sample_type, "standard");
  assert.equal(classifyLabQcName("Blanket").kind, "standard");
});
