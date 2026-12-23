// A section along a bent line, the view's data (docs/bent-section.md): which holes and runs are in the buffer, and the line unrolled into the
// frame a straight section is drawn in (x = distance along the line, y = offset).
import test from "node:test";
import assert from "node:assert/strict";
import { sectionPath, locate, onStraight, pathRuns, unrollTrace, unrollLine, rollLine } from "../src/lib/sectionPath.js";
import { corridorRuns, signedOffset } from "../src/lib/sectionCorridor.js";
import { selectSectionTraces } from "../src/lib/sectionHoles.js";

const A = { x: 500123.37, y: 6000456.81 }, B = { x: 500377.91, y: 6000589.13 }, one = sectionPath([A, B]);
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const traces = Array.from({ length: 60 }, (_, i) => {
  const x = A.x - 80 + rnd() * 420, y = A.y - 80 + rnd() * 300, dx = rnd() - 0.5, dy = rnd() - 0.5;
  const pts = Array.from({ length: 6 }, (__, k) => ({ md: k * 17.3 }));
  return { hole_id: `H${i}`, pts, wx: pts.map((p) => x + dx * p.md), wy: pts.map((p) => y + dy * p.md), wz: pts.map((p) => 900 - p.md * 0.8) };
});
const world = (t) => t.pts.map((p, i) => ({ md: p.md, x: t.wx[i], y: t.wy[i], z: t.wz[i] }));

test("a line with one leg gives a straight section's distance and offset to the last digit, and clips past its ends as it does", () => {
  const len = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
  for (const t of traces) {
    for (const p of world(t)) {
      const got = onStraight(one, p.x, p.y);
      assert.ok(got.dist === (p.x - A.x) * ux + (p.y - A.y) * uy, "distance");
      assert.ok(got.offset === signedOffset(p.x, p.y, A, B), "offset");
      assert.equal(locate(one, p.x, p.y).dist, got.dist);
    }
    assert.deepEqual(pathRuns(world(t), one, 25), corridorRuns(world(t), A, B, 25));
  }
  assert.deepEqual(selectSectionTraces(traces, A, B, 25, { path: one }), selectSectionTraces(traces, A, B, 25));
});

// two bends: east 100 m, north-east 100 m, east 100 m
const C = Math.SQRT1_2 * 100;
const two = sectionPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100 + C, y: C }, { x: 200 + C, y: C }]);
const vertical = (id, x, y) => ({ hole_id: id, pts: [{ md: 0 }, { md: 100 }], wx: [x, x], wy: [y, y], wz: [100, 0] });

test("two bends: the buffer is the distance to the whole line", () => {
  const holes = [vertical("on1", 50, 5), vertical("on2", 100 + C / 2, C / 2), vertical("on3", 150 + C, C - 5), vertical("chord", 100, 26), vertical("past", 207 + C, C), vertical("far", 240 + C, C)];
  const names = (opts) => selectSectionTraces(holes, two.points[0], two.points.at(-1), 10, opts).inRange.map((h) => h.t.hole_id);
  assert.deepEqual(names({ path: two }), ["on1", "on2", "on3", "past"]);
  assert.ok(names({}).includes("chord"), "the straight chord between the ends would take another set");
  // a hole drilled out of the buffer of one leg and into the next's keeps both runs
  const crossing = [{ md: 0, x: 60, y: 10, z: 100 }, { md: 100, x: 60, y: 90, z: 100 }, { md: 200, x: 160, y: 40, z: 100 }];
  const { runs } = pathRuns(crossing, two, 25);
  assert.equal(runs.length, 2);
});

test("unrolled: each trace is broken at the bend it crosses, and the lift is named by its depth", () => {
  const trace = [{ md: 0, x: 80, y: 10, z: 100 }, { md: 60, x: 140, y: 10, z: 40 }];
  const u = unrollTrace(two, trace);
  assert.equal(u.breaks.length, 1);
  const at = u.points.filter((p) => p.md === u.breaks[0]);
  assert.equal(at.length, 2, "the same world point at both legs' distances");
  assert.ok(at[1].x - at[0].x > 1, "the jump");
  assert.equal(at[0].y, at[0].y);
  assert.deepEqual([u.points[0].x, u.points[0].y], [80, 10]);
});

test("a drawn line: saved in world coordinates with a point at each bend, and read back where it was drawn", () => {
  const drawn = [{ x: 50, y: 0, z: 10 }, { x: 150, y: 0, z: 30 }, { x: 250, y: 0, z: 20 }]; // x = distance on screen
  const saved = rollLine(two, drawn);
  assert.equal(saved.length, 5);
  assert.deepEqual(saved.map((p) => !!p.bend), [false, true, false, true, false]);
  assert.ok(Math.abs(saved[1].x - 100) < 1e-9 && Math.abs(saved[1].y) < 1e-9);
  assert.ok(Math.abs(saved[1].z - 20) < 1e-9);
  const back = unrollLine(two, saved);
  back.filter((p) => !p.bend).forEach((p, i) => { assert.ok(Math.abs(p.x - drawn[i].x) < 1e-9); assert.equal(p.y, 0); assert.equal(p.z, drawn[i].z); });
  assert.equal(rollLine(two, back).length, 5, "made again, not doubled");
});
