// TASKS.csv #6028 — a surface sample's type and parent columns were read for the QC rows only: a row that stayed a sample ('Resplit' of S1, a Parent_ID with no type
// column, the first of two duplicates) came in without them, and a medium the app does not read ('Trench panel') was replaced by the fallback. Made-up samples.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleOwnColumns, surfaceAttrsDated } from "../src/lib/geochemColumns.js";
import { mergeSurfaceSamples } from "../src/lib/geochem.js";

const rows = [{ SampleID: "S1", QC_Type: "REG", Parent_ID: "", Medium: "rock" }, { SampleID: "S3", QC_Type: "Resplit", Parent_ID: " S1 ", Medium: "Trench panel" }];
const kept = (r, mapping, parent, unread) => surfaceAttrsDated(r, sampleOwnColumns(mapping, parent, unread), new Map()).attrs;

test("a sample keeps its type and its parent as the file has them", () => {
  const m = { x: "X", y: "Y", sample_id: "SampleID", qcType: "QC_Type", medium: "Medium" };
  assert.deepEqual(kept(rows[1], m, "Parent_ID", false), { QC_Type: "Resplit", Parent_ID: "S1" });
  assert.deepEqual(kept(rows[0], m, "Parent_ID", false), { QC_Type: "REG" }, "a blank cell adds nothing");
  assert.equal(kept(rows[0], { sample_id: "SampleID" }, null, false), undefined);
});
test("a medium the app does not read is kept beside the fallback; one it reads is not repeated", () => {
  assert.deepEqual(kept(rows[1], { medium: "Medium" }, null, true), { Medium: "Trench panel" });
  assert.equal(kept(rows[0], { medium: "Medium" }, null, false), undefined);
  assert.deepEqual(sampleOwnColumns({ medium: "Type", qcType: "Type" }, null, true), ["Type"], "one column in two roles, once");
});
test("a column already used for the sample id or a coordinate is not kept twice", () => assert.deepEqual(sampleOwnColumns({ sample_id: "Parent_ID", x: "X" }, "Parent_ID", false), []));
test("a second import of the same samples keeps them", () => {
  const s = { sample_id: "S3", medium: "soil", x: 1, y: 2, values: { Au: 1 }, attrs: { QC_Type: "Resplit", Parent_ID: "S1" } };
  assert.deepEqual(mergeSurfaceSamples([s], [{ sample_id: "S3", medium: "soil", x: 1, y: 2, values: { Cu: 5 } }]).samples[0].attrs, s.attrs);
});
test("the import gives them to the sample, never to the QC record, which has its own type and parent", () => {
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g, /surfaceAttrsDated\(r, \[\.\.\.attrCols, \.\.\.sampleOwnColumns\(mapping, parentCol, unreadMedium\)\], sampleDates\.readers\)/);
  assert.match(g, /parent_id: parentCol \? [^\n]*surfaceAttrs\(r, attrCols\)/);
});
