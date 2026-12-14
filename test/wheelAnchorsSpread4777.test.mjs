// TASKS.csv #4777 — past the cap the wheel-zoom sample took one global stride but restarted it at every hole and added every hole's end:
// with 20,000 two-point traces the buffer filled at hole 10,001 and the rest of the project had no anchor
import test from "node:test";
import assert from "node:assert/strict";
import { wheelAnchors, sceneFloor, WHEEL_ANCHOR_CAP } from "../src/modules/viewer/wheelAnchors.js";

const two = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: `H${i}`, pts: [{ x: i, y: 0, z: 0 }, { x: i, y: -50, z: 0 }] }));
const xs = (a) => Array.from({ length: a.length / 3 }, (_, i) => a[i * 3]);
const span = (a, at) => { let lo = Infinity, hi = -Infinity; for (let i = at; i < a.length; i += 3) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } return [lo, hi]; };
// how many of `parts` equal slices of the x range hold an anchor
const covered = (a, n, parts = 100) => new Set(xs(a).map((x) => Math.floor((x / n) * parts))).size;

for (const n of [20000, 40000]) {
  test(`#4777 ${n} two-point traces: a bounded sample from all of them`, () => {
    const a = wheelAnchors(two(n), {});
    assert.ok(a.length / 3 <= WHEEL_ANCHOR_CAP);
    assert.ok(a.length / 3 > WHEEL_ANCHOR_CAP * 0.9);
    assert.equal(covered(a, n), 100);
    assert.deepEqual(span(a, 0), [0, n - 1]);
  });
}

test("#4777 the order of the holes changes neither the extent nor the orbit floor; hidden holes stay out", () => {
  const t = two(20000), moved = [t.at(-1), ...t.slice(0, -1)];
  assert.deepEqual(span(wheelAnchors(moved, {}), 0), span(wheelAnchors(t, {}), 0));
  assert.equal(sceneFloor(moved, {}, []), sceneFloor(t, {}, []));
  const vis = Object.fromEntries(t.slice(10000).map((h) => [h.hole_id, false]));
  assert.deepEqual(span(wheelAnchors(t, vis), 0), [0, 9999]);
});

test("#4777 uneven lengths: the extremes are the shown points' own, and every hole's end is kept while the holes are few", () => {
  const hole = (id, n, x) => ({ hole_id: id, pts: Array.from({ length: n }, (_, i) => ({ x, y: -i, z: 0 })) });
  const traces = [hole("long", 90000, 0), hole("a", 3, 700), hole("b", 3, 900)];
  traces[0].pts[41234] = { x: -55, y: 12, z: 99 }; // one point far out in the middle of a long hole
  const a = wheelAnchors(traces, {});
  assert.ok(a.length / 3 <= WHEEL_ANCHOR_CAP);
  for (const [axis, lo, hi] of [[0, -55, 900], [1, -89999, 12], [2, 0, 99]]) assert.deepEqual(span(a, axis), [lo, hi], `axis ${axis}`);
  for (const x of [700, 900]) assert.ok(xs(a).includes(x), `hole at ${x}`);
});
