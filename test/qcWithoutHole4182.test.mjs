// TASKS.csv #4182 — a QAQC sheet's inserts (standards, blanks, duplicates) carry no hole id: 'Loaded 0 assay intervals ... 143 row(s) skipped'. A marked QC insert needs
// neither depths (#1661) nor a hole. Synthetic rows only; the import is a component body, so the rule is read from its source.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { importCheckSummary } from "../src/lib/dataQC.js";
import { sampleTypeClass } from "../src/lib/qaqc.js";
import { assayIn } from "../src/lib/importRowsGeochem.js"; // #6033

const src = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");

test("#4182 a marked QC row with no hole id is kept under its certificate, else 'QC'; an unmarked row with no hole id is still skipped", () => {
  const m = /const validInterval = \(r\) => \{([^\n]*)\};/.exec(src);
  assert.ok(m, "validInterval");
  // the rule, run as written, on synthetic rows
  const qcNoDepth = { standard: 0, blank: 0, duplicate: 0 };
  const validInterval = new Function("sampleTypeClass", "qcNoDepth", "assayIn", `return (r) => {${m[1]}};`)(sampleTypeClass, qcNoDepth, assayIn);
  const std = { hole_id: "", sample_type: "standard", certificate: "ZZ0001", from: NaN, to: NaN };
  const blank = { hole_id: "", sample_type: "blank", from: NaN, to: NaN };
  const plain = { hole_id: "", sample_type: "", from: 0, to: 1 };
  const drill = { hole_id: "ZZ-01", sample_type: "", from: 0, to: 1 };
  const noDepth = { hole_id: "ZZ-01", sample_type: "", from: NaN, to: NaN };
  assert.equal(validInterval(std), true); assert.equal(std.hole_id, "ZZ0001"); assert.equal(std.from, null);
  assert.equal(validInterval(blank), true); assert.equal(blank.hole_id, "QC");
  assert.equal(validInterval(plain), false, "an unmarked row with no hole is not a QC record");
  assert.equal(validInterval(drill), true);
  assert.equal(validInterval(noDepth), false, "an unmarked row with no depths is still skipped (#508)");
  assert.deepEqual(qcNoDepth, { standard: 1, blank: 1, duplicate: 0 });
});

test("#4182 the import's own 'blank or non-numeric from/to' check does not count the QC inserts it just kept", () => {
  const rows = [
    { hole_id: "QC", sample_type: "standard", from: null, to: null },
    { hole_id: "QC", sample_type: "blank", from: null, to: null },
    { hole_id: "ZZ-01", sample_type: "", from: 0, to: 2 },
  ];
  const msg = importCheckSummary(rows, [{ hole_id: "ZZ-01" }], [], "assay rows");
  assert.ok(!msg || !/non-numeric from\/to/.test(msg), String(msg));
  const bad = importCheckSummary([{ hole_id: "ZZ-01", sample_type: "", from: null, to: null }], [{ hole_id: "ZZ-01" }], [], "assay rows");
  assert.match(String(bad), /non-numeric from\/to/, "an unmarked row without depths is still reported");
});
