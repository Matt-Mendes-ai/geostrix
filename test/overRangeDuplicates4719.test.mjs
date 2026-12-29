// TASKS.csv #4719 — a duplicate pair with an over-range side ('>1') that could agree says nothing of precision: kept in the table, out of the percentages,
// and called "can't be judged" (#6020, which also fails one that cannot agree); a re-assay by another method pairs as usual. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { duplicatePairs, duplicateSummary, pairVerdict } from "../src/lib/qaqc.js";
import { qaqcDuplicateRows } from "../src/lib/analysisExports.js";

const units = { Au: "ppm" };
const row = (sample_id, au, over, more = {}) => ({ hole_id: "H", from: 0, to: 1, sample_id, values: { Au: au }, ...(over ? { qualifiers: { Au: ">" } } : {}), ...more });
const dup = (au, over, more) => row("D", au, over, { sample_type: "dup", parent_id: "P", ...more });
const pairs = (rows, opts) => duplicatePairs(rows, "Au", units, undefined, opts);

test("1 against >1, either way round, is not scored", () => {
  for (const rows of [[row("P", 1), dup(1, true)], [row("P", 1, true), dup(1)]]) {
    const p = pairs(rows);
    assert.equal(p.length, 1);
    assert.equal(pairVerdict(p[0], 20), "unresolved");
    assert.equal(p[0].rpd, null);
    const s = duplicateSummary(p);
    assert.deepEqual([s.used, s.unresolved, s.below, s.within, s.pctWithin], [0, 1, 0, 0, null]);
  }
});

test("the repeated-interval path too", () => {
  const p = pairs([row("A", 1), row("B", 2, true)], { repeatedIntervals: true });
  assert.equal(p[0].over2, true); assert.equal(pairVerdict(p[0], 20), "fail", "1 and more than 2 cannot agree"); // #6020
});

test("a repeat of another method pairs with the original's result by that method", () => {
  const p = pairs([row("P", 10, true, { methodValues: { Au: { Au_100: 14 } } }), dup(14.2, false, { repeatColumn: "Au2_100" })]);
  assert.equal(p[0].over1, undefined);
  assert.ok(p[0].rpd < 2);
});

test("an ordinary pair is unchanged, and the export says why one is left out", () => {
  const p = pairs([row("P", 1), dup(1.1)]);
  assert.equal(duplicateSummary(p).unresolved, undefined);
  const [r] = qaqcDuplicateRows(pairs([row("P", 1), dup(1, true)]), { unknown: "type not stated", field: "field" }, () => 20);
  assert.deepEqual([r.original_value, r.duplicate_value, r.rpd_pct, r.counted, r.within_limit], [1, ">1", "", false, "can't be judged"]);
});
