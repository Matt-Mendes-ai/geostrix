// TASKS.csv #5380 — removing an assay file also removed the older values (no file name recorded) on the intervals it had been merged into.
// Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeAssayRows, removeAssayFile } from "../src/lib/geochem.js";

const row = (from, values, srcFile, more = {}) => ({ hole_id: "SYN-1", from, to: from + 1, values, source: "assay", ...(srcFile ? { srcFile } : {}), ...more });
const merge = (a, b) => mergeAssayRows(a, b, { replaceOwn: true }).rows;

test("#5380 removing a file keeps the values that were there with no file recorded", () => {
  const old = [row(0, { Au: 3, Ag: 1 }, null, { qualifiers: { Ag: "<" } })];
  const a = merge(old, [row(0, { Cu: 5, Ag: 2 }, "a.csv", { qualifiers: { Cu: ">" } }), row(1, { Cu: 7 }, "a.csv")]);
  const r = removeAssayFile(a, "a.csv");
  assert.deepEqual(r.assays, [row(0, { Au: 3 }, null)], "Au stays; Ag was overwritten by the file, so it goes with it, as does Cu");
  assert.deepEqual([r.removed, r.keptOlder], [1, 1]);
});

test("#5380 a later file's values are its own: only the unrecorded ones stay", () => {
  let a = merge([row(0, { Au: 3 })], [row(0, { Cu: 5 }, "a.csv")]);
  a = merge(a, [row(0, { Au: 4 }, "b.csv")]); // b.csv replaces the older Au
  const first = removeAssayFile(a, "a.csv");
  assert.equal(first.keptShared, 1);
  const then = removeAssayFile(first.assays, "b.csv");
  assert.deepEqual([then.assays, then.removed, then.keptOlder], [[], 1, 0]);
});

test("#5380 a row with nothing older on it is removed as before, and a same-file re-import takes its values out", () => {
  const a = merge([row(0, { Au: 3 })], [row(0, { Au: 4 }, "a.csv")]);
  assert.equal(a[0].srcUnrecorded, undefined);
  assert.deepEqual(removeAssayFile(a, "a.csv").assays, []);
});
