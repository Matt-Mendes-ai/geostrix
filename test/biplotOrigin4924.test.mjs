// TASKS.csv #4924 (audit 28, GS-276) — the biplot's crosshair and loading arrows start at score zero (the PCA origin), not at the middle
// of the score range: for the scores (-1, 0), (-1, 1), (-1, -1), (3, 0) zero is at x = 120 px of a 420 px plot, and the arrows began at
// 210 px. The limits hold every arrow drawn from zero; a constant or empty set still has none. Synthetic scores.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { biplotExtent } from "../src/lib/geochemDomains.js";

const screenX = (e) => (v) => 30 + ((v - e.x0) / (e.x1 - e.x0)) * 360;

test("asymmetric scores: zero stays where the scores put it, and arrows from it fit inside the plot", () => {
  const e = biplotExtent([[-1, 0], [-1, 1], [-1, -1], [3, 0]]);
  assert.ok(Math.abs(screenX(e)(0) - 120) < 1e-6, `zero at ${screenX(e)(0)} px`);
  assert.ok(e.reach > 0);
  for (const [lo, hi] of [[e.x0, e.x1], [e.y0, e.y1]]) assert.ok(lo <= -e.reach && hi >= e.reach, `${lo}..${hi} holds ${e.reach}`);
});

test("a cloud far to one side of zero widens the limits so an arrow from zero has room", () => {
  const e = biplotExtent([[-0.05, -2], [8, 2], [0, 0], [-0.05, 1]]);
  assert.ok(e.x0 <= -e.reach && e.reach > 0.05, "the arrows reach past the lowest score, and the limit follows them");
  assert.equal(e.x1, 8 + 1e-9);
});

test("a degenerate axis gives no arrows, and the limits stay centred on the scores", () => {
  for (const scores of [Array(6).fill([0, 0]), [[-1, 0], [1, 0], [0, 0]]]) {
    const e = biplotExtent(scores);
    assert.ok(e.reach < 1e-6);
    assert.ok(e.x0 < 0 && e.x1 > 0 && e.y0 < 0 && e.y1 > 0);
  }
});

test("the panel draws the crosshair and every arrow from score zero", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.match(p, /const cx = X\(0\), cy = Y\(0\)/);
  assert.match(p, /ex = X\(L\[0\]\[j\] \* scale\), ey = Y\(\(L\[1\]\?\.\[j\] \|\| 0\) \* scale\)/);
  assert.doesNotMatch(p, /\(x0 \+ x1\) \/ 2/);
});
