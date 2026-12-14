// TASKS.csv #4720 — the QA/QC-free list is worked out again when the collars change which names are holes (the cache followed only the name rule's
// switch), and the store hands out a new list then, so memos keyed on it follow too. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { excludeQAQC, setKnownHoleIds } from "../src/lib/qaqc.js";
import { freshOnQcChange } from "../src/lib/qaqcCore.js";

const assays = [{ hole_id: "BLK-17", from: 0, to: 1, values: { Au: 1 } }];

test("a collar added or removed changes the answer for the same array; an unchanged set keeps the cached one", () => {
  setKnownHoleIds(new Set(["DD-1"]));
  const before = excludeQAQC(assays);
  assert.equal(before.length, 0);
  setKnownHoleIds(new Set(["DD-1"]));
  assert.equal(excludeQAQC(assays), before, "same holes: cache hit");
  setKnownHoleIds(new Set(["DD-1", "BLK-17"]));
  assert.equal(excludeQAQC(assays).length, 1);
  setKnownHoleIds(new Set(["DD-1", "DD-2"])); // same size, BLK-17 gone
  assert.equal(excludeQAQC(assays).length, 0);
  setKnownHoleIds(null);
});

test("the store's list: the same rows come as a new array once the holes change, and only then", () => {
  const cache = {};
  setKnownHoleIds(new Set(["DD-1"]));
  const a = freshOnQcChange(assays, cache);
  assert.equal(a, assays, "new rows pass through");
  assert.equal(freshOnQcChange(assays, cache), a);
  setKnownHoleIds(new Set(["BLK-17"]));
  const b = freshOnQcChange(assays, cache);
  assert.notEqual(b, assays);
  assert.deepEqual(b, assays);
  assert.equal(freshOnQcChange(assays, cache), b, "stable until the next change");
  const other = [...assays];
  assert.equal(freshOnQcChange(other, cache), other);
  setKnownHoleIds(null);
});

test("the store registers the holes while rendering, before the panels read", () => {
  const s = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(s, /useMemo\(\(\) => setKnownHoleIds\(/);
  assert.match(s, /get assays\(\) \{ return freshOnQcChange\(rowsOf\(assays\), assaysView\.current\); \}/);
});
