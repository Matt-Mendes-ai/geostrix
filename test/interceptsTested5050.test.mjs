// TASKS.csv #5050 (audit 36, GS-396) — the closed-body check tested every step-th point once there were more than 3,000, and a span whose points
// were all skipped counted as outside: a closed body holding all 3,001 one-point intercepts reported 1,501 of 3,001 reached. Every intercept now
// has at least one tested point (its middle one), the rest of the budget is shared by length, and tested / inside are kept apart. Made-up mesh.
import test from "node:test";
import assert from "node:assert/strict";
import { interceptsInsideBodies } from "../src/lib/geomlBodies.js";

// a closed cube [0, 10]^3, wound outward
const V = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const positions = Float64Array.from(V.flat()), indices = Uint32Array.from(F.flat());
const inside = (i) => [1 + (i % 8), 1 + ((i * 3) % 8), 1 + ((i * 7) % 8)];

for (const n of [3000, 3001, 7777]) {
  test(`${n} one-point intercepts, all inside: all reached`, () => {
    const points = Array.from({ length: n }, (_, i) => inside(i)), spans = points.map((_, i) => ({ start: i, count: 1 }));
    const r = interceptsInsideBodies(positions, indices, points, spans);
    assert.equal(r.spans, n);
    assert.equal(r.reached, n);
    assert.equal(r.pointShare, 1);
  });
}

test("mixed lengths: every span tested at least once, the budget held otherwise", () => {
  const points = [], spans = [];
  for (let s = 0; s < 2000; s++) { const len = s % 3 === 0 ? 20 : 1, start = points.length; for (let k = 0; k < len; k++) points.push(s % 2 ? inside(s + k) : [20, 20, 20 + k]); spans.push({ start, count: len }); }
  const r = interceptsInsideBodies(positions, indices, points, spans);
  assert.equal(r.spans, 2000);
  assert.equal(r.reached, 1000); // the odd spans are inside, the even ones outside: none is lost to the stride
  assert.ok(r.points >= 2000 && r.points <= 3000 + 2000, String(r.points));
});

test("a span reached only near its end is found while the budget allows", () => {
  const points = [[20, 20, 20], [20, 20, 21], [20, 20, 22], [5, 5, 5]];
  const r = interceptsInsideBodies(positions, indices, points, [{ start: 0, count: 4 }]);
  assert.equal(r.reached, 1);
  assert.equal(r.points, 4);
});
