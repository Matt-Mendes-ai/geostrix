// TASKS.csv #4195 (Kendal review, remainder of #4182) — a QC sheet with an empty Hole_ID column says so; its duplicates pair with the sample before them when the file names no
// parent; a certificate's '<' flags are offered to the matched surface samples; the certificate ids that matched nothing are named. Synthetic rows and ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyColumn } from "../src/lib/assayExtraFields.js";
import { duplicateParents } from "../src/lib/duplicateParents.js";
import { duplicatePairs } from "../src/lib/qaqc.js";
import { qcFromCertificates } from "../src/lib/surfaceQaqc.js";
import { flagsToOffer, applyFlags, offerCount, idsText } from "../src/lib/certificateFlags.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("a mapped Hole ID column with nothing in any row is named; one with a single hole is not", () => {
  const rows = [{ Hole_ID: "", Sample: "A1" }, { Hole_ID: " ", Sample: "A2" }, { Hole_ID: "NULL", Sample: "A3" }];
  assert.ok(emptyColumn(rows, "Hole_ID"));
  assert.ok(!emptyColumn([...rows, { Hole_ID: "DH1" }], "Hole_ID"));
  assert.ok(!emptyColumn([], "Hole_ID") && !emptyColumn(rows, ""), "no rows, no column: nothing to say");
});

const cols = { sample_id: "Sample", sample_type: "Type" };
const sheet = [
  { Sample: "E01", Type: "Sample" }, { Sample: "E02", Type: "Duplicate" }, // E02 duplicates E01
  { Sample: "E03", Type: "Sample" }, { Sample: "E04", Type: "Blank" }, { Sample: "E05", Type: "Duplicate" }, // the row before a duplicate is a blank: no parent
  { Sample: "E06", Type: "Standard" }, { Sample: "E07", Type: "Sample" }, { Sample: "E08", Type: "Duplicate" },
];

test("a duplicate with no parent column takes the sample just before it, unless that is itself a QC insert", () => {
  const m = duplicateParents(sheet, cols);
  assert.deepEqual([...m].map(([r, id]) => [r.Sample, id]), [["E02", "E01"], ["E08", "E07"]]);
  assert.equal(duplicateParents(sheet, { ...cols, parent_id: "Parent" }).size, 0, "a file that names its parents is left as it is");
  assert.equal(duplicateParents(sheet, { sample_type: "Type" }).size, 0, "no sample id column");
});

test("the pairing reaches the original in the drill assays by sample id, though the QC sheet's own original row has no hole", () => {
  const m = duplicateParents(sheet, cols);
  const assays = [
    { hole_id: "DH1", from: 0, to: 1, sample_id: "E01", sample_type: "", values: { Cu: 100 } },
    { hole_id: "QC", from: null, to: null, sample_id: "E02", sample_type: "duplicate", parent_id: m.get(sheet[1]), values: { Cu: 110 } },
  ];
  const pairs = duplicatePairs(assays, "Cu", { Cu: "ppm" });
  assert.equal(pairs.length, 1); assert.equal(pairs[0].how, "parent id");
  assert.equal(pairs[0].original_hole, "DH1");
  assert.equal(duplicatePairs([assays[0], { ...assays[1], parent_id: undefined }], "Cu", { Cu: "ppm" }).length, 0, "today's answer without the parent: no duplicate pairs");
});

const cert = (rows) => ({ meta: { certificate: "ZZ0002", file: "ZZ0002.csv" }, columns: [{ header: "Cu-ICP", symbol: "Cu", unit: "ppm", method: "ICP" }, { header: "Au", symbol: "Au", unit: "ppm", method: "FA" }], rows });
const samples = [
  { sample_id: "R1", values: { Cu: 0.5, Au: 12 } },        // the table holds 0.5 for the certificate's '<1'
  { sample_id: "R2", values: { Cu: 0.3 } },                // under the limit too: offered
  { sample_id: "R3", values: { Cu: 4 } },                  // above the limit: the table contradicts the certificate, left alone
  { sample_id: "R4", values: { Cu: 0.5 }, bdl: ["Cu"] },   // already flagged
];

test("a certificate's '<' results are offered to the matched samples that hold the limit or less, and applied as half the limit with the flag", () => {
  const r = qcFromCertificates([cert([{ sample_id: "R1", "Cu-ICP": "<1", Au: "12" }, { sample_id: "R2", "Cu-ICP": "<1" }, { sample_id: "R3", "Cu-ICP": "<1" }, { sample_id: "R4", "Cu-ICP": "<1" }, { sample_id: "X9", "Cu-ICP": "<1" }])], samples, { Cu: "ppm", Au: "ppm" });
  assert.deepEqual(r.flagged, { R1: { Cu: 0.5 }, R2: { Cu: 0.5 }, R3: { Cu: 0.5 }, R4: { Cu: 0.5 } });
  const offer = flagsToOffer(samples, r.flagged);
  assert.deepEqual(offer.map((o) => o.sample_id), ["R1", "R2"]);
  assert.equal(offerCount(offer), 2);
  const done = applyFlags(samples, offer);
  assert.deepEqual(done[0].bdl, ["Cu"]); assert.equal(done[0].values.Cu, 0.5); assert.equal(done[0].values.Au, 12);
  assert.equal(done[1].values.Cu, 0.5); assert.deepEqual(done[1].bdl, ["Cu"]);
  assert.equal(done[2], samples[2]); assert.equal(done[3], samples[3]);
  assert.equal(applyFlags(samples, []), samples);
  assert.deepEqual(r.unclassified, ["X9"], "the id that matched nothing is the one named");
});

test("the ids are named, a few and then an ellipsis", () => {
  assert.equal(idsText(["a", "b", "a"]), "a, b");
  assert.equal(idsText(["1", "2", "3", "4", "5", "6", "7"]), "1, 2, 3, 4, 5, 6, …");
  assert.equal(idsText([]), "");
});

test("wiring: the dialog's warning, the import's pairing and notice, the panel's offer and the two unmatched notices", () => {
  assert.match(rd("../src/components/AssayImportModal.jsx"), /\{holeEmpty && <div role="status" data-hole-empty/);
  const g = rd("../src/modules/GeochemModule.jsx");
  assert.match(g, /const dupParent = duplicateParents\(allRows, qcCols, modal\.typeAs\)/);
  assert.match(g, /dupParent\.has\(r\) && !out\.parent_id/);
  assert.match(g, /unmatched: join\.unmatched\.map\(\(u\) => u\.sample_id\)/); // #5217: the ids are behind the notice's More (lib/geochemErrors.js)
  const p = rd("../src/components/SurfaceQaqcPanel.jsx");
  assert.match(p, /flagsToOffer\(surfaceSamples, r\.flagged\)/);
  assert.match(p, /idsText\(r\.unclassified\)/);
});
