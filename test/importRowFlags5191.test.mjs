// TASKS.csv #5191 (Codex audit 43, GS-526) — the import's preset row filter used only the first reject / supersede / current flag column it found:
// with Current and Rejected both present, the column order decided whether the rejected or the non-current row survived. Every recognized flag
// now applies (chained as `also`, as the QC preset already chained one), in any column order, with or without a QC column. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultRowFilter, applyRowFilter, filterChain } from "../src/lib/importRowFilter.js";

const base = [
  { id: "S1", Current: "Y", Rejected: "N", SampleType: "Original" },
  { id: "S2", Current: "N", Rejected: "N", SampleType: "Original" },
  { id: "S3", Current: "Y", Rejected: "Y", SampleType: "Original" },
  { id: "S4", Current: "Y", Rejected: "N", SampleType: "Standard" },
  { id: "S5", Current: "Y", Rejected: "N", SampleType: "Original" },
];
const orders = [["id", "Current", "Rejected"], ["id", "Rejected", "Current"], ["Rejected", "id", "Current"]];

test("#5191 Current and Rejected both apply, whichever column comes first", () => {
  for (const h of orders) {
    const f = defaultRowFilter(h, base, { qc: false });
    assert.deepEqual(applyRowFilter(base, f).rows.map((r) => r.id), ["S1", "S4", "S5"], h.join(","));
    assert.deepEqual(filterChain(f).map((x) => x.col).sort(), ["Current", "Rejected"]);
  }
});

test("#5191 with a QC column too: the QC preset and both flags apply", () => {
  for (const h of orders) {
    const hs = [...h, "SampleType"], f = defaultRowFilter(hs, base);
    assert.deepEqual(applyRowFilter(base, f).rows.map((r) => r.id), ["S1", "S5"], hs.join(","));
    assert.deepEqual(filterChain(f).map((x) => x.flag), ["qc", ...filterChain(f).slice(1).map((x) => x.flag)]);
    assert.equal(filterChain(f).length, 3);
  }
});

test("#5191 one flag alone is as before", () => {
  const rows = base.map(({ id, Rejected }) => ({ id, Rejected }));
  const f = defaultRowFilter(["id", "Rejected"], rows);
  assert.equal(f.col, "Rejected"); assert.equal(f.also, undefined);
  assert.deepEqual(applyRowFilter(rows, f).rows.map((r) => r.id), ["S1", "S2", "S4", "S5"]);
});

test("#5191 the dialog, the drillhole import and the assay import say every flag that left rows out", () => {
  const box = readFileSync(new URL("../src/components/RowFilterBox.jsx", import.meta.url), "utf8");
  assert.match(box, /filterChain\(preset\)\.slice\(1\)\.map/);
  const pipe = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(pipe, /appendNotice\(notice\("\{fileName\}: \{n\} row\(s\) left out by the row filter[^\n]*\n\s*rowFilterAlsoText\(rowFilter\)\)/);
  const geo = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(geo, /appendNotice\(notice\("\{fileName\}: \{n\} row\(s\) left out by the row filter[^\n]*\n\s*rowFilterAlsoText\(rowFilter\)\)/);
  const helpers = readFileSync(new URL("../src/lib/viewer/importHelpers.js", import.meta.url), "utf8");
  assert.match(helpers, /export const rowFilterAlsoText = \(rowFilter\) => filterChain\(rowFilter\)\.slice\(1\)\.map/);
});
