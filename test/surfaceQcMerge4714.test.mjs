// TASKS.csv #4714 (Codex audit 12, GS-86) — a control id repeated in another batch replaced the earlier one, so a failed blank could disappear.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeQcRecords, qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";

const blk = (au, batch = null, file = "a.csv", attrs) => ({ ...qcRecordFromFileRow({ sample_id: "BLK", type: "BLK", values: { Au: au }, ...(attrs ? { attrs } : {}) }), batch, ...(file ? { file } : {}) });
const au = (m) => m.records.map((r) => r.values.Au).sort();

test("#4714 the same id in two batches or two files keeps both, in either order", () => {
  for (const [x, y] of [[blk(1, "B1"), blk(0.001, "B2")], [blk(1, null, "a.csv"), blk(0.001, null, "b.csv")]]) {
    for (const [p, q] of [[x, y], [y, x]]) assert.deepEqual(au(mergeQcRecords(mergeQcRecords([], [p]).records, [q])), [0.001, 1]);
  }
});

test("#4714 two inserts in one file are two results; the same file again adds nothing", () => {
  const file = () => [blk(1, "B1"), blk(0.001, "B1"), blk(0.001, "B1")];
  const first = mergeQcRecords([], file());
  assert.equal(first.records.length, 3);
  const again = mergeQcRecords(first.records, file());
  assert.equal(again.records.length, 3);
  assert.equal(again.added, 0);
});

test("#4714 a corrected file replaces its own readings; a renamed copy adds nothing", () => {
  const held = mergeQcRecords([], [blk(1, "B1"), blk(2, "B2")]).records;
  const fixed = mergeQcRecords(held, [blk(1.5, "B1"), blk(2, "B2")]);
  assert.deepEqual(au(fixed), [1.5, 2]);
  assert.equal(fixed.records[0].id, held[0].id);
  assert.equal(mergeQcRecords(held, [blk(1, "B1", "copy.csv"), blk(2, "B2", "copy.csv")]).records.length, 2);
});

test("#4714 records saved without a file name, and certificate records, are not replaced by a different reading", () => {
  const old = [blk(1, null, null)];
  assert.equal(mergeQcRecords(old, [blk(1, null, "a.csv")]).records.length, 1);
  assert.deepEqual(au(mergeQcRecords(old, [blk(0.001, null, "b.csv")])), [0.001, 1]);
  const fromCert = [{ id: "B1|BLK|0", sample_id: "BLK", kind: "blank", source: "inserted", batch: "B1", values: { Au: 1, Cu: 5 } }];
  assert.equal(mergeQcRecords(fromCert, [blk(1, "B1")]).records.length, 1); // the same reading
  assert.deepEqual(au(mergeQcRecords(fromCert, [blk(0.001, "B1")])), [0.001, 1]);
});
