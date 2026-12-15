// TASKS.csv #4905 (Codex audit 27, GS-257) — the data cap dropped a composite's only neighbour, and the composite was still simulated, on nothing
import test from "node:test";
import assert from "node:assert/strict";
import { holePosterior } from "../src/lib/drillPlanner/holePrediction.js";

const vg = { model: "spherical", nugget: 0.1, sill: 1, range: 1.5 };
const trace = (L) => [{ md: 0, x: 0, y: 0, z: 0 }, { md: L, x: 0, y: 0, z: -L }];
const model = (pts) => ({ vg, centre: { x: 0, y: 0, z: 0 }, data: { x: Float64Array.from(pts, (p) => p[0]), y: new Float64Array(pts.length), z: Float64Array.from(pts, (p) => p[1]), ns: new Float64Array(pts.length).fill(2) } });
const run = (pts, L, maxData) => holePosterior(model(pts), trace(L), { step: 2, searchRadius: 1.5, maxData });
const midpoints = (n) => Array.from({ length: n }, (_, i) => [0, -(2 * i + 1)]);

test("more composites than the cap holds: what is left out is beyond support, not simulated from nothing", () => {
  for (const cap of [200, 400]) {
    const post = run(midpoints(cap + 1), 2 * (cap + 1), cap);
    assert.equal(post.m, cap);
    assert.equal(post.inReach.reduce((t, v) => t + v, 0), cap);
    assert.equal(post.beyondM, 2);
    assert.ok(post.mean.every((v) => v > 1), String(Math.min(...post.mean)));
  }
});

test("a crowd of data does not push out the only neighbour of another stretch", () => {
  const crowd = Array.from({ length: 6 }, (_, i) => [0.01 * i, -1]);
  const post = run([...crowd, [1, -3], [1.2, -5]], 6, 4);
  assert.equal(post.m, 3);
  assert.equal(post.beyondM, 0);
  assert.ok(post.mean.every((v) => v > 0.1), String([...post.mean]));
});
