// TASKS.csv #4630 (audit GS-03) — the density lookup scanned back 8 rows from where the span starts, so a long interval behind 8 short ones
// was missed (no density, or the wrong mean). Overlapping Specific gravity rows do reach it: Data QC warns about them and keeps them.
// Every case is checked against a scan of all the rows.
import test from "node:test";
import assert from "node:assert/strict";
import { densityLookup } from "../src/lib/densityWeight.js";

const row = (from, to, value, hole_id = "A") => ({ hole_id, from, to, value });
// the plain rule: the length-weighted mean of every usable row of the hole that overlaps the span, never outside those rows' own values (#6137)
const full = (rows, hole, from, to, range = { min: 1, max: 6 }) => {
  let w = 0, s = 0; const used = [];
  const use = rows.filter((r) => r.hole_id === hole && r.value >= range.min && r.value <= range.max && r.to > r.from).sort((a, b) => a.from - b.from || a.to - b.to);
  for (const r of use) { const ov = Math.min(r.to, to) - Math.max(r.from, from); if (ov > 1e-6) { w += ov; s += ov * r.value; used.push(r.value); } }
  return w > 1e-6 ? Math.min(Math.max(s / w, Math.min(...used)), Math.max(...used)) : null;
};

test("the audit's rows: a long interval behind 7, 8 or 40 short ones", () => {
  for (const short of [7, 8, 40]) {
    const rows = [row(0, 100, 3), ...Array.from({ length: short }, (_, i) => row(i + 1, i + 2, 2))];
    assert.equal(densityLookup(rows)("A", 80, 81), 3, `${short} short rows`);
  }
});

test("adjacent, nested, other holes, gaps and out-of-range values: as a scan of every row", () => {
  const rows = [
    row(0, 60, 2.9), ...Array.from({ length: 12 }, (_, i) => row(2 * i + 1, 2 * i + 2, 2.6 + i / 100)), // one long row over many short ones
    row(30, 50, 4.2), row(31, 32, 99), row(32, 33, ""), // nested; an impossible value and a blank are not readings
    row(70, 75, 3.1), row(75, 80, 3.3), // adjacent, after a gap
    row(0, 500, 5, "B"), row(10, 11, 2, "B"), row(100, 101, 2, "C"),
  ];
  const d = densityLookup(rows);
  for (const hole of ["A", "B", "C", "D"]) {
    for (let from = 0; from <= 90; from += 0.5) {
      for (const len of [0.5, 1, 7, 40]) assert.equal(d(hole, from, from + len), full(rows, hole, from, from + len), `${hole} ${from}-${from + len}`);
    }
  }
  assert.equal(d("A", 60, 70), null, "a gap, and rows that only touch it");
  assert.equal(d("A", 75, 80), 3.3, "the adjacent row that ends at 75 is not overlapped");
});
