// TASKS.csv #5413 — on a re-import, a row with no sample ID took the first sample of its interval before a later row that named it, so a
// value landed on the wrong sample, twice over in one file order. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeAssayRows } from "../src/lib/geochem.js";

const row = (id, values) => ({ hole_id: "SYN-1", from: 0, to: 1, ...(id ? { sample_id: id } : {}), values, source: "assay" });
const got = (out) => out.rows.map((r) => `${r.sample_id || "-"} ${Object.entries(r.values).map(([k, v]) => `${k}=${v}`).sort().join(" ")}`).sort();
const two = [row("S1", { Au: 1 }), row("S2", { Au: 2 })];

test("#5413 a named row takes its sample whatever the file's order; an unnamed one with several candidates is not guessed", () => {
  const unnamed = row("", { Cu: 222 }), named = row("S1", { Cu: 111 });
  for (const file of [[unnamed, named], [named, unnamed]]) {
    const out = mergeAssayRows(two, file);
    assert.deepEqual(got(out), ["- Cu=222", "S1 Au=1 Cu=111", "S2 Au=2"]);
    assert.equal(out.unplaced, 1);
  }
});

test("#5413 the unnamed row goes to the earlier row that has no ID, and to the only sample there is", () => {
  const unnamed = row("", { Cu: 222 }), named = row("S1", { Cu: 111 });
  for (const file of [[unnamed, named], [named, unnamed]]) {
    const out = mergeAssayRows([row("", { Au: 9 }), row("S1", { Au: 1 })], file);
    assert.deepEqual(got(out), ["- Au=9 Cu=222", "S1 Au=1 Cu=111"]);
    assert.equal(out.unplaced, 0);
  }
  assert.deepEqual(got(mergeAssayRows([row("S1", { Au: 1 })], [row("", { Cu: 5 })])), ["S1 Au=1 Cu=5"], "a file with no IDs, as before");
  const inOrder = mergeAssayRows(two, [row("", { Cu: 5 }), row("", { Cu: 6 })]);
  assert.deepEqual(got(inOrder), ["S1 Au=1 Cu=5", "S2 Au=2 Cu=6"], "all unnamed: in order, as before");
  assert.equal(inOrder.unplaced, 0);
});
