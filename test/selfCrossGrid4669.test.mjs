// TASKS.csv #4669 — linking two 100,000-point plan outlines ran for minutes: loopSelfIntersects (wireframe.js, #860) tested every pair of
// segments, O(n²) (4.5 s for one 16,000-point outline, about 165 s at 100,000). Large outlines now go through a uniform grid of segment
// boxes, testing only pairs that share a cell, with the same crossing test: the answer must be the pair-by-pair one for every outline.
import test from "node:test";
import assert from "node:assert/strict";
import { loopSelfIntersects, linkPlanOutlines } from "../src/lib/wireframe.js";
import { loadGuard } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — fixed millisecond budgets scale with the machine's load

// the check as it was (#860), pair by pair
function bruteForce(q) {
  const m = q.length, o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
    if (j === i + 1 || (i === 0 && j === m - 1)) continue;
    const a = q[i], b = q[(i + 1) % m], c = q[j], d = q[(j + 1) % m];
    const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  }
  return false;
}
let seed = 4669;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const ring = (n, r, wobble = 0, cx = 1000, cy = 5000) => Array.from({ length: n }, (_, i) => { const t = (2 * Math.PI * i) / n, rr = r * (1 + wobble * (rnd() - 0.5)); return [cx + rr * Math.cos(t), cy + rr * Math.sin(t)]; });

test("a 100,000-point outline is checked in seconds, not minutes", () => {
  const q = ring(100000, 50);
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  const t = performance.now();
  assert.equal(loopSelfIntersects(q), false);
  const crossed = q.slice(); [crossed[500], crossed[60000]] = [crossed[60000], crossed[500]]; // two far vertices swapped: it crosses itself
  assert.equal(loopSelfIntersects(crossed), true);
  const ms = performance.now() - t;
  assert.ok(ms < lg.limit(15000), `${Math.round(ms)} ms`); // pair by pair it took minutes
});

test("the same answer as the pair-by-pair check, outline by outline", () => {
  const cases = [];
  for (let k = 0; k < 300; k++) {
    const n = 4 + Math.floor(rnd() * 400);
    const kind = k % 6;
    if (kind === 0) cases.push(ring(n, 50, 0.3)); // a wobbly ring: crosses itself or not
    else if (kind === 1) cases.push(Array.from({ length: n }, () => [rnd() * 100, rnd() * 100])); // random points: crosses itself
    else if (kind === 2) { const q = ring(n, 50); const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n); [q[i], q[j]] = [q[j], q[i]]; cases.push(q); }
    else if (kind === 3) cases.push(Array.from({ length: n }, (_, i) => [i % 2 ? 0 : 10, i])); // a zigzag on two lines
    else if (kind === 4) cases.push(Array.from({ length: n }, (_, i) => [Math.round(rnd() * 6), Math.round(rnd() * 6)])); // on a small lattice: touches, collinear runs
    else cases.push(ring(n, 50).map(([x, y], i) => (i % 7 ? [x, y] : [x + 1e-9, y]))); // near-touching
  }
  cases.push([[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 1], [1, 0], [0, 1]]); // #860's two
  cases.push(Array.from({ length: 300 }, () => [5, 5])); // every point in one place
  cases.push(Array.from({ length: 300 }, (_, i) => [i, 0])); // all on one line
  cases.push(Array.from({ length: 300 }, (_, i) => [0, i % 2 ? 300 - i : i])); // folded back on one line
  cases.push(ring(300, 50).map((p, i) => (i === 10 ? [NaN, p[1]] : p)), ring(300, 50).map((p, i) => (i === 20 ? [Infinity, p[1]] : p)));
  let crossing = 0;
  for (const q of cases) {
    const want = bruteForce(q);
    if (want) crossing++;
    assert.equal(loopSelfIntersects(q), want, `n ${q.length}: ${JSON.stringify(q.slice(0, 4))}`);
  }
  assert.ok(crossing > 50 && crossing < cases.length - 50, `${crossing} of ${cases.length} cross`); // both answers well covered
});

test("linking two 20,000-point plans takes seconds, and answers as before", () => {
  const circle = (n, r, rl) => ({ name: `P${rl}`, rl, points: ring(n, r).map(([x, y]) => ({ x, y })) });
  const t = performance.now();
  const w = linkPlanOutlines([circle(20000, 50, 100), circle(20000, 60, 120)]);
  assert.ok(performance.now() - t < 15000);
  assert.ok(w.indices.length > 0 && w.positions.length > 0);
  // a crossed outline is still refused with the #860 message
  const bad = circle(20000, 50, 100); [bad.points[10], bad.points[15000]] = [bad.points[15000], bad.points[10]];
  assert.throws(() => linkPlanOutlines([bad, circle(20000, 60, 120)]), /crosses itself/);
});
