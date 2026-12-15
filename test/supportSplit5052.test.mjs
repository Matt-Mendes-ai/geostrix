// TASKS.csv #5052 (audit 36, GS-398) — the domain clip took one midpoint per logged record, while the engine merges touching runs and samples
// them every train_spacing metres: a 0-100 m log of A left a block at 5 m outside a 10 m search, and the same log split at 10 m kept it. The
// support now covers each eligible interval in pieces no longer than the training spacing, so any split of the same log keeps the same blocks,
// and a real gap stays unsupported. Made-up hole.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { supportIntervals, makeNearData } from "../src/lib/geomlClip.js";
import { samplePointsFromIntervals } from "../src/lib/estimation.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const collar = { hole_id: "DH-1", x: 0, y: 0, z: 100, azimuth: 0, dip: 90, length: 100 };
const near = (intervals, range, spacing = 5) => {
  const { points } = samplePointsFromIntervals(supportIntervals(intervals, { spacing }).map((r) => ({ ...r, avgGrade: 1 })), [collar], [], desurveyHole, "minimum_curvature");
  return makeNearData(points.map((q) => [q.x, q.y, q.z]), range);
};
const iv = (from, to, value = "A") => ({ hole_id: "DH-1", from, to, value });

test("one record or the same log split anywhere: the same blocks kept", () => {
  const logs = [[iv(0, 100)], [iv(0, 10), iv(10, 100)], [iv(0, 3.3), iv(3.3, 61), iv(61, 100)]];
  const fns = logs.map((l) => near(l, 10));
  for (let d = 0; d <= 100; d += 2.5) for (const dx of [0, 6, 9.5, 11]) {
    const got = fns.map((f) => f(dx, 0, 100 - d));
    assert.ok(got.every((g) => g === got[0]), `depth ${d}, offset ${dx}: ${got}`);
  }
  assert.equal(fns[0](0, 0, 95), true); // a block at 5 m beside the log is kept
});

test("pieces are no longer than the spacing and cover the interval end to end", () => {
  const p = supportIntervals([iv(0, 100)], { spacing: 5 });
  assert.equal(p.length, 20);
  assert.equal(p[0].from, 0); assert.equal(p[p.length - 1].to, 100);
  assert.ok(p.every((r, i) => r.to - r.from <= 5 + 1e-9 && (i === 0 || r.from === p[i - 1].to)));
  assert.equal(supportIntervals([iv(10, 12)], { spacing: 5 }).length, 1);
});

test("a real gap stays unsupported", () => {
  const f = near([iv(0, 30), iv(70, 100)], 10);
  assert.equal(f(0, 0, 50), false);
  assert.equal(f(0, 0, 75), true);
});

test("the panel passes the training spacing", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /supportIntervals\(sent, \{ exclude: params\.exclude_values, spacing: params\.train_spacing \?\? 5 \}\)/);
});
