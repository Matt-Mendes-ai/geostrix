// TASKS.csv #5053 (audit 36, GS-399) — the add-on traces every hole by minimum curvature (its own DrillholeData; the request carries no method),
// while the panel placed its clip support and its intercept check points with the project's desurvey method: in a northward hole turning from
// 90 to 30 degrees of dip over 100 m, the 50 m point sits at north 12.79 / elevation -47.75 by minimum curvature and 43.30 / -25.00 by
// tangential. The panel now places everything a geoML run uses with minimum curvature, as the add-on does, whatever the project's method.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";

const collar = { hole_id: "DH-1", x: 0, y: 0, z: 0, azimuth: 0, dip: 90, length: 100 };
const survey = [{ hole_id: "DH-1", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "DH-1", depth: 100, azimuth: 0, dip: 30 }];

test("the curved control: the methods disagree, so the choice matters", () => {
  const mc = pointOnTrace(desurveyHole(collar, survey, "minimumCurvature"), 50), tg = pointOnTrace(desurveyHole(collar, survey, "tangential"), 50);
  assert.ok(Math.abs(mc.y - 12.79) < 0.05 && Math.abs(mc.z + 47.75) < 0.05, JSON.stringify(mc));
  assert.ok(Math.abs(tg.y - 43.30) < 0.05 && Math.abs(tg.z + 25.0) < 0.05, JSON.stringify(tg));
});

test("every geoML placement in the panel uses minimum curvature, not the project's method", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /const GEOML_DESURVEY = "minimumCurvature";/);
  assert.doesNotMatch(s, /interceptCheckPoints\([^\n]*desurveyMethod\)/);
  assert.doesNotMatch(s, /samplePointsFromIntervals\([^\n]*desurveyMethod\)/);
  assert.equal((s.match(/GEOML_DESURVEY\)/g) || []).length, 3);
});
