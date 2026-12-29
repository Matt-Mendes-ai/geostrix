// TASKS.csv #6033 — with a second line of headings under the first, the log window warned "1 hole id(s) have no collar: Hole_ID" though that row is left out. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holeRows, noCollarText, surveyIdsWithoutCollar } from "../src/lib/surveyCollarCheck.js";

const collars = [{ hole_id: "T1" }, { hole_id: "T2" }], mapping = { hole_id: "HOLE", from: "FROM", to: "TO", value: "LITH" };
const row = (HOLE, FROM, TO, LITH) => ({ HOLE, FROM, TO, LITH });
const HEADS = [row("Hole_ID", "Depth_From", "Depth_To", "Rock"), row("Collar", "", "", "Geology")], LOG = [row("T1", "0", "5", "SST"), row("T2", "0", "12,5", "BIF")];
const unmatched = (rows, m = mapping) => surveyIdsWithoutCollar(holeRows(rows, "HOLE", m), collars, "HOLE");

test("rows of headings are not holes with no collar", () => assert.equal(unmatched([...HEADS, ...LOG]), null));
test("a hole that has rows and no collar is still named, and counted alone", () => {
  const nc = unmatched([...HEADS, ...LOG, row("T9", "0", "3", "SST"), row("T9", "3", "8", "BIF"), row("T10", 4, 6, "BIF")]);
  assert.deepEqual(nc, { ids: ["T9", "T10"], stations: 3 });
  assert.equal(noCollarText(nc), "2 hole id(s) have no collar: T9, T10.");
});
test("a table by depth is the same; one with no depths, and Data QC's stored rows, are counted whole", () => {
  assert.equal(unmatched([{ HOLE: "Hole_ID", D: "Depth" }, { HOLE: "T1", D: 4 }], { hole_id: "HOLE", depth: "D" }), null);
  assert.deepEqual(unmatched([{ HOLE: "T9" }], { hole_id: "HOLE" })?.ids, ["T9"]);
  assert.deepEqual(surveyIdsWithoutCollar(holeRows([{ hole_id: "T9", from: 0 }], "hole_id"), collars)?.ids, ["T9"]);
});
test("the window and the import pass the columns chosen, for a survey too", () => {
  const w = readFileSync(new URL("../src/components/ImportMappingModal.jsx", import.meta.url), "utf8"), p = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.equal((w.match(/holeRows\(modal\.allRows \|\| modal\.sampleRows \|\| \[\], modal\.mapping\.hole_id, modal\.mapping\)/g) || []).length, 1);
  assert.match(w, /surveyIdsWithoutCollar\(placedRows\(modal\.allRows \|\| modal\.sampleRows \|\| \[\], modal\.mapping\)[^\n]*?, svCollars/);
  assert.equal((p.match(/holeRows\(allRows, mapping\.hole_id, mapping\)/g) || []).length, 2);
});
