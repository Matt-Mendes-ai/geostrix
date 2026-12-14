// TASKS.csv #4624 (audit of 5dd0fc2) — the Geochemical domains scatter took its axis limits with Math.min(...xs): with 200,000
// samples that is "Maximum call stack size exceeded". The limits are loops over every score now, and a very large set draws
// one dot per 3 px cell and cluster.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { biplotExtent, biplotDots } from "../src/lib/geochemDomains.js";

const cloud = (n) => Array.from({ length: n }, (_, i) => [Math.sin(i) * (i % 97), Math.cos(i * 1.3) * (i % 89)]);
const screen = (e) => [(v) => 30 + ((v - e.x0) / (e.x1 - e.x0)) * 360, (v) => 290 - ((v - e.y0) / (e.y1 - e.y0)) * 260];

test("#4624 the limits of 200,000 observations", () => {
  const scores = cloud(200000);
  scores[12345] = [5000, -4000];
  const e = biplotExtent(scores);
  assert.ok(Math.abs(e.x1 - 5000) < 1e-6 && e.y0 === -4000);
  assert.ok(e.x0 < -90 && e.y1 > 80);
});

test("#4624 empty and constant sets give finite limits, the constant one centred, its arrows still of no length", () => {
  for (const scores of [[], Array(10).fill([0, 0]), Array(10).fill([7, -3])]) {
    const e = biplotExtent(scores);
    assert.ok(Object.values(e).every(Number.isFinite) && e.x1 > e.x0 && e.y1 > e.y0);
    assert.ok(e.reach < 1e-8);
  }
  const [X, Y] = screen(biplotExtent(Array(10).fill([7, -3])));
  assert.deepEqual([X(7), Y(-3)], [210, 160]);
  assert.deepEqual(biplotDots([], [], X, Y), []);
});

test("#4624 limits and arrows of an ordinary set are as they were", () => {
  const e = biplotExtent([[-2, -1], [4, 3], [1, 0]]);
  // #4924 — the arrows start at score zero: y reaches down to -reach (1.8) for them, below the lowest score (-1); the rest is as it was
  assert.deepEqual([e.x0, e.x1, e.y1], [-2, 4 + 1e-9, 3 + 1e-9]);
  assert.equal(e.y0, -e.reach);
  assert.ok(Math.abs(e.reach - 0.45 * 4) < 1e-8);
});

test("#4624 200,000 observations draw a bounded number of dots, the lone outlier among them", () => {
  const scores = cloud(200000), labels = scores.map((_, i) => i % 3);
  scores[12345] = [500, -400];
  const [X, Y] = screen(biplotExtent(scores)), dots = biplotDots(scores, labels, X, Y);
  assert.ok(dots.length > 100 && dots.length < 40000, `${dots.length} dots`);
  assert.ok(dots.includes(12345));
});

test("#4624 up to 5,000 observations every one is drawn", () => {
  const scores = cloud(5000), [X, Y] = screen(biplotExtent(scores));
  assert.equal(biplotDots(scores, scores.map(() => 0), X, Y).length, 5000);
});

test("#4624 the panel draws through them", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.ok(p.includes("biplotExtent(sc)") && p.includes("biplotDots(sc, result.labels, X, Y)"));
  assert.ok(p.includes("reach > 1e-6 &&"), "no arrows, so no labels piled at the centre, when nothing varies");
  assert.doesNotMatch(p, /Math\.(min|max)\(\s*\.\.\./);
});
