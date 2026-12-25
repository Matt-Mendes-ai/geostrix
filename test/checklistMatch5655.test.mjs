// TASKS.csv #5655 (usability review of v0.2.40) — New Project ticked surveys, rock types and assays as done when none of their holes
// were among the collars. A hole with no surveys is fine; rows for a hole with no collar are not.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startChecklist } from "../src/lib/startChecklist.js";

const collars = [{ hole_id: "A" }, { hole_id: "B" }];
const by = (s) => Object.fromEntries(startChecklist(s).map((r) => [r.key, r]));

test("rows for holes with no collar are said, without a tick", () => {
  const rows = by({ collars, survey: [{ hole_id: "Z" }, { hole_id: "Z" }], layers: { litho: [{ hole_id: "A", value: "x" }, { hole_id: "Y", value: "x" }], structure: [{ hole_id: "Q" }], structzone: [{ hole_id: "R" }] },
    assays: [{ hole_id: "A" }, { hole_id: "B" }], assayElements: [{ symbol: "Au" }] });
  assert.deepEqual([rows.survey.done, rows.survey.bad, rows.survey.detail], [false, true, "Loaded, 0 of 1 hole matches"]);
  assert.deepEqual([rows.litho.done, rows.litho.detail], [false, "Loaded, 1 of 2 holes match"]);
  assert.deepEqual([rows.structure.done, rows.structure.detail], [false, "Loaded, 0 of 2 holes match"]);
  assert.deepEqual([rows.assays.done, rows.assays.bad, rows.assays.detail], [true, false, "Au"]);
});

test("a hole without surveys, a QC sample and a table with no hole ids are not errors", () => {
  const rows = by({ collars, survey: [{ hole_id: "A" }], assays: [{ hole_id: "A" }, { hole_id: "STD-1", sample_type: "Standard" }], assayElements: [{ symbol: "Au" }], layers: { litho: [{ value: "x" }] } });
  assert.deepEqual([rows.survey.done, rows.assays.done, rows.litho.done], [true, true, true]);
  assert.equal(by({ collars: [], survey: [{ hole_id: "Z" }] }).survey.done, true, "no collars yet: nothing to match against");
});

test("kept until the table or the collars change; the window says it in the warning colour with a way to Data QC", () => {
  let reads = 0;
  const survey = [new Proxy({ hole_id: "Z" }, { get: (o, k) => (k === "hole_id" && reads++, o[k]) })];
  by({ collars, survey }); const once = reads; by({ collars, survey });
  assert.equal(reads, once);
  assert.equal(by({ collars: [{ hole_id: "Z" }], survey }).survey.done, true);
  const d = fs.readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8");
  assert.match(d, /r\.bad \? TriangleAlert[\s\S]{0,120}r\.bad \? "var\(--color-warn-text\)"/); // #5706: the row is a button with a warning symbol
  assert.match(d, /rows\.some\(\(r\) => r\.bad\) && [\s\S]{0,300}requestModuleAction\("open-data-qc"\)/);
});
