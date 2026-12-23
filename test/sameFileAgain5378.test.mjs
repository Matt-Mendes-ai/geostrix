// TASKS.csv #5378 — the same assay file imported again leaves none of its earlier values behind on the samples it holds. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mergeAssayRows } from "../src/lib/geochem.js";
import { assayChanges } from "../src/lib/assayStamp.js";
import { rowsOf } from "../src/lib/rowTable.js";
import { tableFromRows } from "../src/lib/rowTableBuild.js";

const row = (sample_id, values, srcFile, more = {}) => ({ hole_id: "SYN-1", from: 0, to: 1, source: "assay", sample_id, values, ...(srcFile ? { srcFile } : {}), ...more });
const again = (prev, incoming) => mergeAssayRows(prev, incoming, { replaceOwn: true }).rows;
const bySample = (rows) => Object.fromEntries(rows.map((r) => [r.sample_id, r.values]));

test("#5378 a sample two had been merged into keeps only its own values", () => {
  const stored = [row("A", { Au: 2, Cu: 10, Ag: 5 }, "a.csv", { qualifiers: { Ag: "<" }, methodValues: { Ag: { ICP: 5 } }, notRead: { Ag: "1-2" } })];
  const frozen = JSON.stringify(stored);
  const out = again(stored, [row("A", { Au: 1, Cu: 10 }, "a.csv"), row("B", { Au: 2, Ag: 5 }, "a.csv")]);
  assert.deepEqual(bySample(out), { A: { Au: 1, Cu: 10 }, B: { Au: 2, Ag: 5 } });
  const a = out.find((r) => r.sample_id === "A");
  assert.deepEqual([a.qualifiers, a.methodValues, a.notRead], [undefined, undefined, undefined], "its flag, method result and unread text go with it");
  assert.equal(JSON.stringify(stored), frozen, "the earlier rows are not changed in place, so Undo has them");
  assert.deepEqual(assayChanges(stored, out).valuesChanged, 2, "Au replaced and Ag removed are both said");
});

test("#5378 another file's values are never removed, whichever came first", () => {
  const one = [row("A", { Au: 1 }, "a.csv")], two = [row("A", { Cu: 9 }, "b.csv")];
  for (const [first, second] of [[one, two], [two, one]]) {
    const both = mergeAssayRows(first, second, { replaceOwn: true }).rows;
    assert.deepEqual(both[0].values, { Au: 1, Cu: 9 });
    // a.csv again, now without Au on this sample but with Au elsewhere: the row is from two files, so nothing on it is removed
    const out = again(both, [row("A", { Cu: 8 }, "a.csv"), { ...row("Z", { Au: 3 }, "a.csv"), from: 5, to: 6 }]);
    assert.deepEqual(out[0].values, { Au: 1, Cu: 8 });
  }
  // a row from b.csv alone is not a.csv's to clear
  assert.deepEqual(again(two, [row("A", { Au: 4 }, "a.csv")])[0].values, { Cu: 9, Au: 4 });
});

test("#5378 an element this import does not bring is left alone, and so is a sample it does not hold", () => {
  const stored = [row("A", { Au: 1, Cu: 10 }, "a.csv"), { ...row("C", { Au: 7 }, "a.csv"), from: 2, to: 3 }];
  const out = again(stored, [row("A", { Au: 1.5 }, "a.csv")]); // Cu unticked
  assert.deepEqual(out.map((r) => r.values), [{ Au: 1.5, Cu: 10 }, { Au: 7 }]);
});

test("#5378 only the assay import asks for it, both times it merges", () => {
  const stored = [row("A", { Au: 1, Cu: 10 }, "a.csv")];
  assert.deepEqual(mergeAssayRows(stored, [row("A", { Au: 2 }, "a.csv"), row("B", { Cu: 3 }, "a.csv")]).rows[0].values, { Au: 2, Cu: 10 });
  const geochem = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.equal(geochem.match(/mergeAssayRows\([^;]*\{ replaceOwn: true \}\)/g)?.length, 2);
});

test("#5378 values that came with no file name are never taken for the file merged onto them", () => {
  const old = [row("A", { Au: 1, Cu: 10 }, null)]; // imported before rows recorded their file
  const merged = mergeAssayRows(old, [row("A", { Au: 2 }, "a.csv")], { replaceOwn: true }).rows;
  assert.deepEqual([merged[0].srcFile, merged[0].srcUnrecorded], ["a.csv", ["Cu"]]); // #5380: the elements it lists
  const saved = rowsOf(tableFromRows(JSON.parse(JSON.stringify(merged)))); // as a project keeps it
  assert.deepEqual(saved[0].srcUnrecorded, ["Cu"]);
  const out = again(saved, [row("A", { Au: 3 }, "a.csv"), { ...row("Z", { Cu: 4 }, "a.csv"), from: 5, to: 6 }]);
  assert.deepEqual([out[0].values, out[0].srcUnrecorded], [{ Au: 3, Cu: 10 }, ["Cu"]]);
  // a row the file made itself carries no such mark
  assert.equal(again([], [row("A", { Au: 2 }, "a.csv")])[0].srcUnrecorded, undefined);
});
