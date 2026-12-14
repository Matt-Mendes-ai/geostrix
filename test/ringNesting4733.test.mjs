// TASKS.csv #4733 — a boundary part got its nesting depth (hole / island) from its first vertex alone: rectangles (0,0)-(10,10) and
// (8,2)-(14,6), the small one starting at (8,2), made the whole small ring a hole, so (9,3) and (12,3) were outside; started at (14,2) both
// were inside. A part is now nested only when the whole ring is inside the other: no vertex outside and no edge crossing (concave too).
// Synthetic coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { pointInBoundary } from "../src/lib/pointInPolygon.js";

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x, y }));
const rot = (r, k) => [...r.slice(k), ...r.slice(0, k)];
// every start vertex and both directions of a ring
const variants = (r) => [r, [...r].reverse()].flatMap((v) => v.map((_, k) => rot(v, k)));
const at = (parts, x, y) => pointInBoundary(x, y, parts.map((p) => p.slice())); // a fresh array: the ring cache is per shape

test("two overlapping parts: their union is inside, whichever vertex each starts at and either way round", () => {
  for (const big of variants(rect(0, 0, 10, 10))) for (const small of variants(rect(8, 2, 14, 6))) {
    assert.ok(at([big, small], 9, 3), "in both");
    assert.ok(at([big, small], 12, 3), "in the small part only");
    assert.ok(at([big, small], 5, 5), "in the big part only");
    assert.ok(!at([big, small], 12, 8), "in neither");
  }
});

test("a real hole and an island in it are kept, whatever their start vertex and direction", () => {
  for (const hole of variants(rect(2, 2, 8, 8))) for (const island of [rect(4, 4, 6, 6), [...rect(4, 4, 6, 6)].reverse()]) {
    const parts = [rect(0, 0, 10, 10), hole, island];
    assert.ok(at(parts, 1, 1), "the outer part");
    assert.ok(!at(parts, 3, 3), "the hole");
    assert.ok(at(parts, 5, 5), "the island");
  }
});

test("a part touching the outer edge from inside is still a hole", () => {
  for (const hole of variants(rect(0, 3, 5, 6))) {
    const parts = [rect(0, 0, 10, 10), hole];
    assert.ok(!at(parts, 2, 4));
    assert.ok(at(parts, 7, 4));
  }
});

test("concave: a ring with every vertex inside a U, spanning its notch, overlaps rather than nests", () => {
  const u = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]].map(([x, y]) => ({ x, y }));
  for (const bar of variants(rect(1, 6, 9, 8))) {
    const parts = [u, bar];
    assert.ok(at(parts, 5, 7), "the bar across the notch is inside (it is not a hole)");
    assert.ok(at(parts, 2, 7), "where the bar and an arm overlap");
    assert.ok(at(parts, 5, 1), "the U's base");
    assert.ok(!at(parts, 5, 9), "the notch above the bar");
  }
});

test("a claim's area: an overlapping part is added, a real hole taken away, whichever vertex each starts at", async () => {
  const { boundaryAreaHectares } = await import("../src/lib/geoprocessing.js");
  for (const small of variants(rect(8, 2, 14, 6))) assert.ok(Math.abs(boundaryAreaHectares([rect(0, 0, 10, 10), small]) - 0.0124) < 1e-12, "100 + 24 m2");
  for (const hole of variants(rect(2, 2, 8, 8))) assert.ok(Math.abs(boundaryAreaHectares([rect(0, 0, 10, 10), hole]) - 0.0064) < 1e-12, "100 - 36 m2");
});

test("rings that repeat their first vertex at the end (as files often do) nest the same", () => {
  const closed = (r) => [...r, r[0]];
  for (const hole of variants(rect(2, 2, 8, 8))) assert.ok(!at([closed(rect(0, 0, 10, 10)), closed(hole)], 3, 3));
  for (const small of variants(rect(8, 2, 14, 6))) assert.ok(at([closed(rect(0, 0, 10, 10)), closed(small)], 9, 3));
});
