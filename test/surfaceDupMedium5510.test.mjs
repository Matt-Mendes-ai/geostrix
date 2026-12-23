// A surface duplicate whose sample id is used in two media pairs with its own medium's original; with no way to tell, it is not paired, and is counted.
// Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { duplicatePairsSurface, qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";

const units = { Au: "ppm" };
const rock = { sample_id: "S", medium: "rock chip", values: { Au: 1 } }, soil = { sample_id: "S", medium: "soil", values: { Au: 10 } };
const dup = (value, more) => qcRecordFromFileRow({ sample_id: "D", type: "Field duplicate", values: { Au: value }, parent_id: "S", ...more });

test("the duplicate's medium picks the original, whatever the order of the table", () => {
  for (const samples of [[rock, soil], [soil, rock]]) {
    const pairs = duplicatePairsSurface([dup(10, { medium: "soil" })], samples, "Au", units);
    assert.deepEqual([pairs.length, pairs[0].v1, pairs.ambiguous], [1, 10, 0]);
  }
});

test("with no medium and two originals the duplicate is not paired, and is counted", () => {
  for (const samples of [[rock, soil], [soil, rock]]) {
    const pairs = duplicatePairsSurface([dup(1, {})], samples, "Au", units);
    assert.deepEqual([pairs.length, pairs.ambiguous], [0, 1]);
  }
});

test("a single original pairs as before; a medium no original has does not", () => {
  assert.equal(duplicatePairsSurface([dup(1, {})], [rock], "Au", units)[0].v1, 1);
  const other = duplicatePairsSurface([dup(1, { medium: "stream sediment" })], [rock], "Au", units);
  assert.deepEqual([other.length, other.ambiguous], [0, 0]);
});

test("the certificate's own result still pairs the lab's duplicate", () => {
  const r = { kind: "duplicate", source: "lab", batch: "C1", origCert: "C1", sample_id: "S Dup", parent_id: "S", dupType: "lab", values: { Au: 1.1 }, orig: { Au: 1 } };
  const pairs = duplicatePairsSurface([r], [rock, soil], "Au", units);
  assert.deepEqual([pairs.length, pairs[0].v1, pairs.ambiguous], [1, 1, 0]);
});
