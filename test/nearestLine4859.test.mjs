// TASKS.csv #4859 (Codex audit 23, GS-212) — nearestAmong (the lag suggestions' grid search) sized its plan cells from the points' plan area,
// which is nil on a straight traverse: two points 800 m apart on one line made cells of 2.8 m and a walk of 321,491 empty-bucket lookups for one
// query (5,331 at 100 m, growing with the square of the gap). The cell now also follows the longest side of the extent, and a ring walk that
// would visit more buckets than the grid holds reads the occupied ones instead. Synthetic points.
import test from "node:test";
import assert from "node:assert/strict";
import { nearestAmong } from "../src/lib/variogram.js";

function countGets(fn) {
  const get = Map.prototype.get;
  let n = 0;
  Map.prototype.get = function (k) { n++; return get.call(this, k); };
  try { return { out: fn(), gets: n }; } finally { Map.prototype.get = get; }
}
const brute = (queries, pts, accept) => queries.map((a) => { let best = Infinity; for (const b of pts) { const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2; if (d2 < best && accept(a, b, d2)) best = d2; } return best; }).filter((d) => d < Infinity).map(Math.sqrt);
const other = (a, b, d2) => d2 > 0;

test("two points on a line: the work does not grow with the gap", () => {
  const counts = [100, 200, 400, 800].map((gap) => {
    const pts = [{ x: 0, y: 0, z: 0 }, { x: gap, y: 0, z: 0 }];
    const { out, gets } = countGets(() => nearestAmong([pts[0]], pts, other));
    assert.deepEqual(out, [gap]);
    return gets;
  });
  assert.ok(Math.max(...counts) <= 50, JSON.stringify(counts));
});

test("sparse straight and nearly straight traverses: the same distances as a full scan, in bounded work", () => {
  for (const slope of [0, 0.002]) {
    const pts = Array.from({ length: 40 }, (_, i) => ({ x: i * 50 + (i % 3) * 7, y: slope * i * 50, z: -(i % 5) }));
    pts.push({ x: 5000, y: 5000 * slope, z: 0 }); // one far station
    const { out, gets } = countGets(() => nearestAmong(pts, pts, other));
    assert.deepEqual(out.map((d) => +d.toFixed(9)).sort((a, b) => a - b), brute(pts, pts, other).map((d) => +d.toFixed(9)).sort((a, b) => a - b));
    assert.ok(gets < 40 * pts.length, `slope ${slope}: ${gets} lookups`);
  }
});

test("a filled plan grid keeps its distances (the control)", () => {
  const pts = [];
  for (let i = 0; i < 30; i++) for (let j = 0; j < 30; j++) pts.push({ x: i * 10 + ((i * 7 + j) % 3), y: j * 10, z: 0, hole_id: `H${i}-${j}` });
  const acc = (a, b) => b.hole_id !== a.hole_id;
  const q = pts.filter((_, i) => i % 17 === 0);
  assert.deepEqual(nearestAmong(q, pts, acc).map((d) => +d.toFixed(9)), brute(q, pts, acc).map((d) => +d.toFixed(9)));
});
