// TASKS.csv #5561 (Codex drillholes review DH02) — two stations at one depth with different directions: the path followed the order of the
// rows. One is now chosen by a fixed rule (closest to the next station; else the one before, the collar; then the steeper), and Data QC names both.
import { test } from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, surveyAzimuthDipAt } from "../src/lib/desurvey.js";
import { runDataQC } from "../src/lib/dataQC.js";

const collar = { hole_id: "H", x: 0, y: 0, z: 100, length: 100, azimuth: 0, dip: 90 };
const st = (depth, dip = 90, azimuth = 0) => ({ hole_id: "H", depth, dip, azimuth });
const METHODS = ["minimumCurvature", "balancedTangential", "tangential", "radiusOfCurvature"];
// every order of the rows gives the trace of `used`
const sameAs = (rows, used, c = collar) => {
  const orders = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => orders(a.filter((_, j) => j !== i)).map((r) => [x, ...r])));
  for (const m of METHODS) for (const o of orders(rows)) assert.deepEqual(desurveyHole(c, o, m), desurveyHole(c, used, m), `${m} ${JSON.stringify(o.map((s) => [s.depth, s.dip, s.azimuth]))}`);
};

test("#5561 the station closest to the next one is used, whatever the order of the rows", () => {
  sameAs([st(0, 90), st(0, 0, 90), st(100, 5, 90)], [st(0, 0, 90), st(100, 5, 90)]);
  sameAs([st(0, 60, 10), st(40, 0, 90), st(40, 60, 20), st(80, 60, 30)], [st(0, 60, 10), st(40, 60, 20), st(80, 60, 30)]);
});

test("#5561 at the deepest depth the station before decides; with one depth only, the collar", () => {
  sameAs([st(0, 60, 0), st(50, 0, 180), st(50, 55, 5)], [st(0, 60, 0), st(50, 55, 5)]);
  sameAs([st(0, 0, 90), st(0, 80, 0)], [st(0, 80, 0)]);
  // no other depth and no collar direction: the steeper, then the smaller azimuth
  const bare = { ...collar, azimuth: null, dip: null };
  sameAs([st(0, 40, 10), st(0, 70, 200)], [st(0, 70, 200)], bare);
  sameAs([st(0, 40, 200), st(0, 40, 10)], [st(0, 40, 10)], bare);
});

test("#5561 equal attitudes are one station, and a vertical one with no azimuth is the same as one with", () => {
  sameAs([st(0, 60, 45), st(0, 60, 45), st(100, 60, 45)], [st(0, 60, 45), st(100, 60, 45)]);
  sameAs([st(0, 90, 30), { hole_id: "H", depth: 0, dip: 90 }, st(100, 60, 30)], [st(0, 90, 30), st(100, 60, 30)]);
  assert.deepEqual(surveyAzimuthDipAt(collar, [st(0, 0, 90), st(0, 60, 20), st(100, 60, 20)], 0), { azimuth: 20, dip: 60 });
});

test("#5561 Data QC names the station used and the other, and reads no bend from the other", () => {
  const qc = (survey) => runDataQC({ project: { epsg: 32755 }, collars: [collar], survey, layers: {}, assays: [] }).issues.filter((i) => i.category === "Survey" && !/north/.test(i.message)).map((i) => i.message);
  const rows = [st(0, 90), st(50, 0, 90), st(50, 85, 0), st(100, 85, 0)];
  const want = ["Two survey stations at 50m: 0°/85° used, not 90°/0°."];
  assert.deepEqual(qc(rows), want);
  assert.deepEqual(qc([...rows].reverse()), want);
  assert.deepEqual(qc([st(0), st(50, 85), st(50, 85), st(100, 85)]), ["Two survey stations at the same depth (50m) — only one will be used."]);
});
