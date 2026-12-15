// TASKS.csv #5051 (audit 36, GS-397) — the engine drops the left-out codes (exclude_values) before training, but the panel built its distance
// clip from every interval it sent: with OB at 0-40 m and rock at 40-100 m in a vertical hole, a block at 10 m depth passed a 10 m search only
// through the left-out OB's midpoint. The clip's support now comes from the same eligible intervals as training (supportIntervals), so adding
// left-out casing or overburden cannot widen what is kept. Made-up hole.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { supportIntervals, makeNearData } from "../src/lib/geomlClip.js";
import { samplePointsFromIntervals } from "../src/lib/estimation.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const collar = { hole_id: "DH-1", x: 0, y: 0, z: 100, azimuth: 0, dip: 90, length: 100 };
const near = (intervals, range) => {
  const { points } = samplePointsFromIntervals(intervals.map((r) => ({ ...r, avgGrade: 1 })), [collar], [], desurveyHole, "minimum_curvature");
  return makeNearData(points.map((q) => [q.x, q.y, q.z]), range);
};
const rock = [{ hole_id: "DH-1", from: 40, to: 100, value: "AND" }];
const withOb = [{ hole_id: "DH-1", from: 0, to: 40, value: "OB" }, ...rock];

test("left-out codes give no support", () => {
  assert.deepEqual(supportIntervals(withOb, { exclude: ["OB"] }).map((r) => r.value), supportIntervals(rock, { exclude: ["OB"] }).map((r) => r.value));
  assert.ok(supportIntervals(withOb, { exclude: ["OB"] }).every((r) => r.value !== "OB"));
});

test("adding left-out overburden does not keep a block the rock alone would not", () => {
  const a = near(supportIntervals(withOb, { exclude: ["OB"] }), 10), b = near(supportIntervals(rock, { exclude: ["OB"] }), 10);
  for (const depth of [5, 10, 20, 25, 29, 31, 35]) assert.equal(a(0, 0, 100 - depth), b(0, 0, 100 - depth), `depth ${depth}`);
  assert.equal(a(0, 0, 90), false); // 10 m deep, 30 m above the first eligible rock
});

test("excluded values compare as text, as the engine does", () => {
  assert.equal(supportIntervals([{ hole_id: "DH-1", from: 0, to: 5, value: 9 }], { exclude: ["9"] }).length, 0);
});

test("the panel clips a domain run with the eligible support", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /await clipper\(supportIntervals\(sent, \{ exclude: params\.exclude_values/);
});
