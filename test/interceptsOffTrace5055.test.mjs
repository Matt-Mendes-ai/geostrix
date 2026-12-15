// TASKS.csv #5055 (audit 36, GS-401) — the intercept check placed its points with pointOnTrace, which holds a depth past the toe at the toe: a
// 105-110 m interval on a 100 m hole got two check points at the same toe coordinate, and a probability of 0.8 there scored the whole interval
// as reached. Both limits are now checked against the trace: an interval wholly off it is not tested and is counted apart (untestable), one
// partly off it is tested on the part along the trace only, and one ending exactly at the toe is unchanged. Made-up hole.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { interceptCheckPoints, scoreIntercepts } from "../src/lib/geomlIntercepts.js";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";

const collars = [{ hole_id: "DH-1", x: 0, y: 0, z: 100, azimuth: 0, dip: 90, length: 100 }];
const check = (ivs) => interceptCheckPoints(ivs, collars, [], desurveyHole, pointOnTrace, "minimumCurvature");
const key = (p) => p.join(",");

test("an interval wholly past the toe is not tested and not credited", () => {
  const c = check([{ hole_id: "DH-1", from: 105, to: 110 }]);
  assert.equal(c.points.length, 0);
  assert.equal(c.spans.length, 0);
  assert.deepEqual(c.untestable, [{ hole_id: "DH-1", from: 105, to: 110 }]);
  const s = scoreIntercepts(c.spans, [], c.untestable);
  assert.ok(s === null || s.reached === 0);
});

test("an interval partly past the toe is tested along the trace only, never at a repeated toe point", () => {
  const c = check([{ hole_id: "DH-1", from: 95, to: 110 }]);
  assert.equal(c.untestable.length, 0);
  assert.equal(c.spans.length, 1);
  assert.equal(new Set(c.points.map(key)).size, c.points.length, "no repeated coordinate");
  assert.ok(c.points.every((p) => p[2] > 0 && p[2] <= 5), JSON.stringify(c.points)); // between 95 and 100 m: elevation 5 to 0, never the toe twice
});

test("an interval ending exactly at the toe is unchanged", () => {
  const c = check([{ hole_id: "DH-1", from: 90, to: 100 }]);
  assert.equal(c.untestable.length, 0);
  assert.equal(c.points.length, 4);
  assert.deepEqual(c.points.map((p) => p[2]), [8.75, 6.25, 3.75, 1.25]);
});

test("the score carries the untestable count", () => {
  const c = check([{ hole_id: "DH-1", from: 10, to: 12 }, { hole_id: "DH-1", from: 120, to: 125 }]);
  const s = scoreIntercepts(c.spans, c.points.map(() => 0.9), c.untestable);
  assert.equal(s.logged, 1);
  assert.equal(s.reached, 1);
  assert.equal(s.untestable, 1);
});

test("the panel says how many could not be tested", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /scoreIntercepts\(check\.spans, res\.check_probability, check\.untestable\)/);
  assert.match(s, /intercepts\.untestable/);
});
