// Lab duplicate, triplicate, check and umpire labels are QC, not ordinary samples; a label the rules don't know is named, and the import asks what it is.
// Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { sampleTypeClass } from "../src/lib/qaqcCore.js";
import { duplicateKind, DUP_RPD_LIMITS, DUP_KIND_LABELS } from "../src/lib/qaqc.js";
import { qcFields, unknownSampleTypes } from "../src/lib/assayQcColumns.js";
import { qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";

test("lab duplicate, triplicate, check and umpire labels are duplicates", () => {
  for (const t of ["LDup", "L_Dup", "L Dup", "LDUP", "LREP", "Triplicate", "Check", "Check assay", "Umpire"]) assert.equal(sampleTypeClass(t), "duplicate", t);
  for (const t of ["Split", "QC", "Checkerboard", "Check blank"]) assert.notEqual(sampleTypeClass(t), "duplicate", t);
});

test("a lab duplicate is judged as a pulp; a check or umpire assay is its own kind", () => {
  for (const t of ["LDup", "L_Dup", "LREP"]) assert.equal(duplicateKind({ sample_type: t }), "pulp", t);
  for (const t of ["Check", "Umpire"]) assert.equal(duplicateKind({ sample_type: t }), "check", t);
  assert.equal(duplicateKind({ sample_type: "Field duplicate" }), "field");
  assert.ok(DUP_RPD_LIMITS.check > 0 && DUP_KIND_LABELS.check);
  const rec = (type) => qcRecordFromFileRow({ sample_id: "D", type, values: { Au: 1 }, parent_id: "S" }).dupType;
  assert.deepEqual([rec("LDup"), rec("Umpire"), rec("Field dup")], ["lab", "check", "field"]);
});

test("the labels not known are listed with their counts; ordinary sample words are not", () => {
  const values = ["Split", "Core", "Half core", "Split", "QC", "Soil", "Grab", "RC chips", "LDup", "", null];
  assert.deepEqual(unknownSampleTypes(values), [["Split", 2], ["QC", 1]]);
});

test("what the user says a label is decides it", () => {
  const cols = { sample_type: "type" };
  assert.equal(qcFields({ type: "Split" }, cols).sample_type, "Split");
  const as = qcFields({ type: "Split" }, cols, { Split: "duplicate" });
  assert.deepEqual([as.sample_type, as.sample_type_src], ["duplicate", "Split"]);
  const rec = qcRecordFromFileRow({ sample_id: "D", type: "QC", as: "blank", values: { Au: 1 } });
  assert.deepEqual([rec.kind, rec.type], ["blank", "QC"]);
});
