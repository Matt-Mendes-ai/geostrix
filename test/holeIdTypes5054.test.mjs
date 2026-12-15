// TASKS.csv #5054 (audit 36, GS-400) — the panel sends hole ids as text ("7") while a collar read with a numeric id kept 7: the clip's lookup
// missed, no support point was placed, the interval was dropped, and with no points the distance test was skipped for every block (the whole
// box kept). Collar, survey and interval ids are now compared as text; a clip with intervals but no support point stops the run instead of
// keeping everything, and the dropped support is counted. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { samplePointsFromIntervals } from "../src/lib/estimation.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const collar = { hole_id: 7, x: 0, y: 0, z: 100, azimuth: 0, dip: 90, length: 100 };

test("a numeric collar id matches the text id of its intervals", () => {
  const r = samplePointsFromIntervals([{ hole_id: "7", from: 10, to: 20, avgGrade: 1 }], [collar], [], desurveyHole, "minimumCurvature");
  assert.equal(r.points.length, 1);
  assert.equal(r.dropped, 0);
  assert.equal(r.points[0].z, 85);
});

test("survey rows keyed by number or text reach the same hole", () => {
  const survey = [{ hole_id: 7, depth: 0, azimuth: 0, dip: 90 }, { hole_id: "7", depth: 100, azimuth: 0, dip: 30 }];
  const a = samplePointsFromIntervals([{ hole_id: "7", from: 50, to: 50, avgGrade: 1 }], [collar], survey, desurveyHole, "minimumCurvature");
  const b = samplePointsFromIntervals([{ hole_id: "7", from: 50, to: 50, avgGrade: 1 }], [{ ...collar, hole_id: "7" }], survey.map((s) => ({ ...s, hole_id: "7" })), desurveyHole, "minimumCurvature");
  assert.deepEqual([a.points[0].y, a.points[0].z], [b.points[0].y, b.points[0].z]);
  assert.ok(a.points[0].y > 1); // the 30 degree station was used
});

test("a missing collar is still dropped and counted", () => {
  const r = samplePointsFromIntervals([{ hole_id: "8", from: 10, to: 20, avgGrade: 1 }], [collar], [], desurveyHole, "minimumCurvature");
  assert.equal(r.points.length, 0);
  assert.equal(r.dropped, 1);
});

test("the panel's clip never keeps the whole box for want of support", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /if \(intervals\.length && !points\.length\) throw new Error\(/);
  assert.match(s, /clip\.dropped = dropped;/);
});
