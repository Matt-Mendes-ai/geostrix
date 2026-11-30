// TASKS.csv #4163 (the remainder of #4149, the Kendal SWIR log): NULL / NA text in a numeric attribute column is a blank, the columns left out are named for a custom layer,
// a drop and + Add CSV layer open with the same extra fields, and Data QC says a custom depth log has hole ids with no collar. Synthetic tables only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isNullText } from "../src/lib/nullText.js";
import { autoExtraFields, dialogExtraFields } from "../src/lib/viewer/autoExtras.js";
import { applyCustomFields } from "../src/lib/viewer/importHelpers.js";
import { runDataQC } from "../src/lib/dataQC.js";

test("#4163 the words an export writes for 'no value'", () => {
  for (const v of ["NULL", "null", " NA ", "n/a", "NaN", "None", "n.d.", "-"]) assert.ok(isNullText(v), v);
  for (const v of ["0", "1.5", "Nickel", "", "NAT", undefined]) assert.ok(!isNullText(v), String(v));
});

test("#4163 a column of numbers with NULL cells is a number field and its NULLs are blanks", () => {
  const rows = [];
  for (let i = 0; i < 20; i++) rows.push({ HoleID: "A", Depth: i, Mica: i % 2 ? "NULL" : String(i % 3), Note: "NULL" });
  const f = autoExtraFields(["HoleID", "Depth", "Mica", "Note"], rows, { hole_id: "HoleID", depth: "Depth" });
  assert.deepEqual(f.map((x) => `${x.column}:${x.type}`), ["Mica:number"], "Mica is numbers (half its cells NULL); Note holds nothing");
  const out = applyCustomFields({}, rows[1], [{ column: "Mica", name: "Mica", type: "number" }]);
  assert.equal(out.Mica, null, "NULL is blank, not NaN");
  assert.equal(applyCustomFields({}, rows[2], [{ column: "Mica", name: "Mica", type: "number" }]).Mica, 2);
});

test("#4163 + Add CSV layer > Custom opens with the extra fields a drop keeps", () => {
  const headers = ["HoleID", "Depth", "Chlorite", "Comment"];
  const rows = [{ HoleID: "A", Depth: 1, Chlorite: "1", Comment: "x" }, { HoleID: "A", Depth: 2, Chlorite: "0", Comment: "y" }];
  const mapping = { hole_id: "HoleID", depth: "Depth", value: "Comment" };
  const dialog = dialogExtraFields("custom", headers, rows, mapping);
  assert.deepEqual(dialog.customFields, autoExtraFields(headers, rows, mapping), "the same fields as a drop");
  assert.deepEqual(dialog.customFields.map((f) => f.column), ["Chlorite"]);
  assert.deepEqual(dialogExtraFields("survey", headers, rows, mapping), {}, "surveys keep their own pre-set");
});

test("#4163 the custom layer's notice names the columns left out", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /customOverlapText\(rows\) \+ leftOutText\(data, allRows\)\)\]\);/);
});

test("#4163 Data QC: a custom depth log whose hole ids have no collar is said; NULL ids are not holes; an interval layer is not said twice", () => {
  const collars = ["ZZ-01", "ZZ-02"].map((hole_id) => ({ hole_id, x: 0, y: 0, z: 0, azimuth: 0, dip: -90, length: 100 }));
  const depthLog = { id: "c1", name: "Log", rows: [{ hole_id: "1", depth: 1, value: "a" }, { hole_id: "2", depth: 2, value: "a" }, { hole_id: "NULL", depth: 1, value: "b" }, { hole_id: "ZZ-01", depth: 3, value: "c" }] };
  const intervals = { id: "c2", name: "Iv", rows: [{ hole_id: "ZZ-01", from: 0, to: 1, value: "a" }, { hole_id: "ZZ-02", from: 0, to: 1, value: "a" }] };
  const r = runDataQC({ project: {}, collars, survey: [], layers: {}, boundaries: [], assays: [], customLayers: [depthLog, intervals] });
  const hits = r.issues.filter((i) => /have no collar/.test(i.message));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].category, "Custom layer: Log");
  assert.equal(hits[0].message, "2 hole id(s) have no collar: 1, 2.");
  assert.equal(hits[0].severity, "warning");
  const none = runDataQC({ project: {}, collars, survey: [], layers: {}, boundaries: [], assays: [], customLayers: [intervals] });
  assert.ok(!none.issues.some((i) => /have no collar/.test(i.message)));
});
