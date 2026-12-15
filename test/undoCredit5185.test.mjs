// TASKS.csv #5185 (Codex audit 42, GS-520) — a deferred Layout credit (creditLater) is not an undo step: the watcher writes it into the history and moved its baseline to the whole
// current snapshot, so an unrelated edit that landed in the same React commit (an assay edit batched with the credit) was never compared and Undo could not take it back.
// creditBaseline gives the watcher the baseline to compare with: the credit delta (the pages) ignored, every other field still compared. Synthetic snapshots.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { creditBaseline } from "../src/lib/layoutPageUndo.js";

const snap = (over = {}) => ({ layoutPages: [{ id: "a" }], assays: [{ v: 1 }], collars: [{ hole_id: "H" }], ...over });
test("#5185 a credit-only change: no step, the baseline moves over it", () => {
  const prev = snap(), cur = { ...prev, layoutPages: [{ id: "a", credit: "x" }] };
  const r = creditBaseline(prev, cur);
  assert.equal(r.creditOnly, true);
  assert.equal(r.baseline, cur);
});
test("#5185 a credit and an assay edit in the same commit: the edit is still compared", () => {
  const prev = snap(), cur = { ...prev, layoutPages: [{ id: "a", credit: "x" }], assays: [{ v: 2 }] };
  const r = creditBaseline(prev, cur);
  assert.equal(r.creditOnly, false);
  assert.equal(r.baseline.layoutPages, cur.layoutPages, "the credit is not part of the edit");
  assert.equal(r.baseline.assays, prev.assays, "the assays are compared against what they were");
  assert.deepEqual(Object.keys(cur).filter((k) => cur[k] !== r.baseline[k]), ["assays"]);
});
test("#5185 wired in the watcher", () => {
  const st = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(st, /creditBaseline\(undoPrevSnapshot\.current, undoSnapshot\(\)\)/);
  assert.doesNotMatch(st, /if \(!undoApplying\.current\) \{ undoPrevSnapshot\.current = undoSnapshot\(\); return; \}/);
});
