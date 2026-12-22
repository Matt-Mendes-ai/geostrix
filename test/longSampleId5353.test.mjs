// TASKS.csv #5353 — a long assay file (one row per element) keeps each sample ID: two samples on one interval are two rows, on both
// import routes (pivoted to a wide table, or mapped by hand in the dialog), never one interval holding the other's results.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pivotLongAssays, sampleGroups } from "../src/lib/longAssays.js";
import { mergeAssayRows } from "../src/lib/geochem.js";

const rowsOf = (headers, rows) => rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
const pivot = (idCol, rows) => {
  const H = ["hole_id", "from", "to", idCol, "analyte", "value", "units"];
  return pivotLongAssays(rowsOf(H, rows), H);
};

// the names the import dialog's Sample ID picker takes (assayQcColumns.js); the pivot used to know only five of them
for (const idCol of ["sample_id", "Sample Number", "samp_id", "sample_num", "samp_num"]) {
  test(`#5353 two samples on one interval stay two rows, their ID in "${idCol}"`, () => {
    const p = pivot(idCol, [["SYN-1", "0", "1", "T100", "Au", "1", "ppm"], ["SYN-1", "0", "1", "T101", "Au", "9", "ppm"]]);
    assert.deepEqual(p.rows.map((r) => [r[idCol], r.Au_ppm]), [["T100", 1], ["T101", 9]]);
    assert.equal(p.report.conflicts, 0); // they are two samples, not two methods of one
  });
}

test("#5353 a row with no ID joins the interval's only sample, wherever it comes in the file", () => {
  const p = pivot("samp_id", [["SYN-1", "0", "1", "", "Cu", "5", "ppm"], ["SYN-1", "0", "1", "T100", "Au", "1", "ppm"]]);
  assert.equal(p.rows.length, 1);
  assert.deepEqual([p.rows[0].samp_id, p.rows[0].Au_ppm, p.rows[0].Cu_ppm], ["T100", 1, 5]);
});

test("#5353 sampleGroups: one key per interval and ID; with two IDs, a row with none stays on its own", () => {
  const rows = [{ i: "a", id: "T100" }, { i: "a", id: " T101 " }, { i: "a", id: "" }, { i: "b", id: "" }, { i: "b", id: "T200" }, { i: "c" }];
  const of = sampleGroups(rows, (r) => r.i, "id");
  const g = rows.map(of);
  assert.equal(new Set(g.map((x) => x.key)).size, 5);
  assert.deepEqual(g.map((x) => x.id), ["T100", "T101", "", "T200", "T200", ""]);
  const none = sampleGroups(rows, (r) => r.i, ""); // no ID column: by interval
  assert.equal(new Set(rows.map((r) => none(r).key)).size, 3);
});

test("#5353 the two rows survive the project merge, so the import counts the repeated interval", () => {
  const p = pivot("samp_id", [["SYN-1", "0", "1", "T100", "Au", "1", "ppm"], ["SYN-1", "0", "1", "T101", "Au", "9", "ppm"]]);
  const incoming = p.rows.map((r) => ({ hole_id: r.hole_id, from: 0, to: 1, sample_id: r.samp_id, source: "assay", values: { Au: r.Au_ppm } }));
  const m = mergeAssayRows([], incoming);
  assert.equal(m.rows.length, 2);
  assert.equal(m.repeatedInFile, 1); // "{n} interval(s) repeat in this file: all are kept…"
});

test("#5353 the hand-mapped long dialog groups by the Sample ID column picked in it", () => {
  const g = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g, /sampleGroups\(picked, [^\n]*qcCols\.sample_id\)/);
});

const at = (id, values) => ({ hole_id: "SYN-1", from: 0, to: 1, ...(id ? { sample_id: id } : {}), source: "assay", values });
const held = (rows) => rows.map((r) => [r.sample_id || "", r.values]);

test("#5353 a later file's results land on their own sample, whatever the order", () => {
  const two = mergeAssayRows([], [at("T100", { Au: 1 }), at("T101", { Au: 9 })]).rows;
  assert.deepEqual(held(mergeAssayRows(two, [at("T101", { Cu: 50 })]).rows), [["T100", { Au: 1 }], ["T101", { Au: 9, Cu: 50 }]]);
  assert.deepEqual(held(mergeAssayRows(two, [at("T101", { Au: 8 }), at("T100", { Au: 2 })]).rows), [["T100", { Au: 2 }], ["T101", { Au: 8 }]]);
  // a third sample on the interval is its own row; so is the second of a file that brings two onto one
  assert.deepEqual(held(mergeAssayRows(two, [at("T102", { Au: 3 })]).rows), [["T100", { Au: 1 }], ["T101", { Au: 9 }], ["T102", { Au: 3 }]]);
  const one = mergeAssayRows([], [at("T100", { Au: 1 })]).rows;
  assert.deepEqual(held(mergeAssayRows(one, [at("T101", { Au: 9 }), at("T100", { Cu: 50 })]).rows), [["T100", { Au: 1, Cu: 50 }], ["T101", { Au: 9 }]]);
});

test("#5353 one sample on an interval merges as before: a re-import, an ID added or left out, an ID renamed", () => {
  const bare = mergeAssayRows([], [at("", { Au: 1 })]).rows;
  assert.deepEqual(held(mergeAssayRows(bare, [at("T100", { Cu: 50 })]).rows), [["T100", { Au: 1, Cu: 50 }]]);
  const one = mergeAssayRows([], [at("T100", { Au: 1 })]).rows;
  assert.deepEqual(held(mergeAssayRows(one, [at("", { Cu: 50 })]).rows), [["T100", { Au: 1, Cu: 50 }]]);
  assert.deepEqual(held(mergeAssayRows(one, [at("T100R", { Au: 2 })]).rows), [["T100R", { Au: 2 }]]);
  const two = mergeAssayRows([], [at("T100", { Au: 1 }), at("T101", { Au: 9 })]).rows;
  assert.equal(mergeAssayRows(two, [at("T100", { Au: 1 }), at("T101", { Au: 9 })]).rows.length, 2);
  assert.equal(mergeAssayRows(two, [at("", { Cu: 1 }), at("", { Cu: 2 })]).rows.length, 2); // no IDs: by order
});
