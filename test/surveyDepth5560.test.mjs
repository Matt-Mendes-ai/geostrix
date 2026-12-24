// TASKS.csv #5560 (Codex drillholes review DH01) — a survey station at a negative depth moved the whole hole: the trace started at it, so
// depth 0 sat 20 m under the collar. Such a station is now left out everywhere a station is read, and Data QC says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, holeAttitudeAssumed, stationLeftOut, surveyAzimuthDipAt } from "../src/lib/desurvey.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { collarsWithFirstStation } from "../src/lib/collarAttrExport.js";
import { depthSites } from "../src/lib/auto/autoCommon.js";
import { holeAzimuthOf } from "../src/lib/viewer/holeAzimuth.js";

const collar = { hole_id: "H", x: 0, y: 0, z: 100, length: 100, azimuth: 0, dip: 90 };
const st = (depth, dip = 90, azimuth = 0) => ({ hole_id: "H", depth, dip, azimuth });
const METHODS = ["minimumCurvature", "balancedTangential", "tangential", "radiusOfCurvature"];

test("#5560 a station above the collar does not move the trace", () => {
  const good = [st(0, 90), st(100, 60, 90)];
  for (const m of METHODS) {
    const want = desurveyHole(collar, good, m);
    assert.deepEqual(desurveyHole(collar, [st(-20, 45, 180), ...good], m), want, m);
    assert.deepEqual(desurveyHole(collar, [...good, st(-0.5, 0)], m), want, m);
    assert.deepEqual(surveyAzimuthDipAt(collar, [st(-20, 0, 180), ...good], 0, m), surveyAzimuthDipAt(collar, good, 0, m), m);
  }
  assert.equal(stationLeftOut(st(-20)), true);
  assert.equal(stationLeftOut(st(0)), false);
});

test("#5560 only stations above the collar: the hole is not surveyed", () => {
  const bare = { ...collar, azimuth: null, dip: null };
  assert.equal(holeAttitudeAssumed(bare, [st(-20, 45)]), true);
  assert.deepEqual(desurveyHole(collar, [st(-20, 45, 90)]), desurveyHole(collar, []));
});

test("#5560 Data QC says the station was left out and reads nothing else from it", () => {
  const issues = runDataQC({ project: { epsg: 32755 }, collars: [collar], survey: [st(-20, 0, 180), st(0), st(100)], layers: {}, assays: [] }).issues;
  const survey = issues.filter((i) => i.category === "Survey" && !/north/.test(i.message)).map((i) => i.message);
  assert.deepEqual(survey, ["Survey station depth -20 invalid: left out."]); // no dogleg and no gap from the left-out station
});

test("#5560 the other readers of stations leave it out too", () => {
  const bare = { ...collar, azimuth: null, dip: null };
  const [filled] = collarsWithFirstStation([bare], [st(-20, 10, 200), st(0, 70, 30)]);
  assert.deepEqual([filled.azimuth, filled.dip], [30, 70]);
  const survey = [st(0, 60, 90), st(50, 60, 90)];
  assert.deepEqual(depthSites([collar], [st(-20, 30, 270), ...survey]), depthSites([collar], survey));
  assert.equal(holeAzimuthOf(collar, [st(-200, 0, 10), ...survey]), holeAzimuthOf(collar, survey));
});
