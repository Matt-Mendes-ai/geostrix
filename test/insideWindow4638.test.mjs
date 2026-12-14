// TASKS.csv #4638 (audit of 5dd0fc2, GS-18) — intervalsInsideMesh clamped its sample points to the trace but counted the whole requested
// depth window: a vertical trace from z 0.25 to 0.75 at x = y = 0.5 inside a unit cube (depths 0 and 0.5 m) asked for 1-2 m reported 1 m
// inside with no trace there. The window is now cut to the trace's depths. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { buildMeshQuery, intervalsInsideMesh } from "../src/lib/meshQuery.js";

const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const q = buildMeshQuery(v.flat(), f.flat());
const trace = [{ md: 0, x: 0.5, y: 0.5, z: 0.75 }, { md: 0.5, x: 0.5, y: 0.5, z: 0.25 }];
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("#4638 the default window is the whole trace, as before: 0.5 m inside", () => {
  const r = intervalsInsideMesh(q, trace);
  assert.ok(near(r.insideLength, 0.5) && near(r.totalLength, 0.5));
  assert.deepEqual(r.intervals.map((i) => [i.from, i.to, i.inside]), [[0, 0.5, true]]);
});

test("#4638 the audit's case: a window wholly past the trace counts nothing", () => {
  for (const [fromMd, toMd] of [[1, 2], [-2, -1], [0.5, 2]]) {
    const r = intervalsInsideMesh(q, trace, { fromMd, toMd });
    assert.deepEqual([r.insideLength, r.totalLength, r.intervals.length], [0, 0, 0], `${fromMd}-${toMd}`);
  }
});

test("#4638 a window partly over the trace counts the overlap only", () => {
  let r = intervalsInsideMesh(q, trace, { fromMd: 0.25, toMd: 1 });
  assert.ok(near(r.insideLength, 0.25) && near(r.totalLength, 0.25));
  assert.deepEqual(r.intervals.map((i) => [i.from, i.to]), [[0.25, 0.5]]);
  r = intervalsInsideMesh(q, trace, { fromMd: -1, toMd: 0.1 });
  assert.ok(near(r.insideLength, 0.1) && near(r.totalLength, 0.1));
  assert.equal(r.intervals[0].from, 0);
});

test("#4638 exact bounds and a window inside the trace are unchanged", () => {
  let r = intervalsInsideMesh(q, trace, { fromMd: 0, toMd: 0.5 });
  assert.ok(near(r.insideLength, 0.5) && near(r.totalLength, 0.5));
  r = intervalsInsideMesh(q, trace, { fromMd: 0.1, toMd: 0.3 });
  assert.ok(near(r.insideLength, 0.2) && near(r.totalLength, 0.2));
});
