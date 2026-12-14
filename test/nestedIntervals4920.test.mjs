// TASKS.csv #4920 — a log interval is found wherever it covers the sample, however many shorter intervals start after it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { depthLookup, intervalLookup } from "../src/lib/geochemXY.js";

const iv = (from, to, v) => ({ hole_id: "A", from, to, values: { m: v } });
const nested = [iv(0, 100, 9), ...Array.from({ length: 8 }, (_, i) => iv(i + 1, i + 2, i + 1))];

test("a long interval behind eight short ones covers 50 to 51 m", () => {
  assert.equal(depthLookup(nested, "m")({ hole_id: "A", from: 50, to: 51 }), 9);
  assert.equal(intervalLookup(nested, "m")({ hole_id: "A", from: 50, to: 51 }), 9);
});

// every row scanned: the latest-starting interval covering the depth; the length-weighted mean over every overlapping row
const scanAt = (rows, d) => { let hit = null; for (const r of rows) if (r.from <= d && d <= r.to && (!hit || r.from >= hit.from)) hit = r; return hit ? hit.values.m : null; };
const scanMean = (rows, a, b) => {
  let w = 0, s = 0;
  for (const r of rows) { const ov = Math.min(r.to, b) - Math.max(r.from, a); if (ov > 0) { w += ov; s += ov * r.values.m; } }
  return w > 0 ? s / w : scanAt(rows, (a + b) / 2);
};

test("nested, disjoint and boundary cases match a full scan", () => {
  const sets = [
    nested,
    [iv(0, 2, 1), iv(2, 4, 2), iv(6, 8, 3)],
    [iv(0, 30, 4), iv(1, 2, 5), iv(3, 20, 6), iv(4, 5, 7), iv(6, 7, 8), iv(8, 9, 1), iv(10, 11, 2), iv(12, 13, 3), iv(25, 26, 4)],
  ];
  for (const rows of sets) {
    const at = depthLookup(rows, "m"), mean = intervalLookup(rows, "m");
    for (let a = 0; a <= 32; a += 0.5) {
      assert.equal(at({ hole_id: "A", from: a }), scanAt(rows, a), `depth ${a}`);
      for (const len of [1, 3, 12]) {
        const got = mean({ hole_id: "A", from: a, to: a + len }), want = scanMean(rows, a, a + len);
        assert.ok(got === want || Math.abs(got - want) < 1e-12, `${a} to ${a + len}: ${got} / ${want}`);
      }
    }
  }
});
