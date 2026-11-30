// TASKS.csv #4276 (Kendal review) — a line survey on the Maps plan was 5,000 dots at every zoom (1 reading in 38 of a 188,200-reading survey), one colour,
// no line and no value, and nothing said so. The plan thins what is in view (zoomed in, every reading), the box says '1 in n shown', each line is named
// at its first point in view and the status line gives the reading under the cursor. Synthetic lines and values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surveysOnPlan, surveyViewPoints, nearestSurveyReading, lineLabelPoints, SURVEY_VIEW_CAP } from "../src/lib/planSurveys.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// 50 north-south lines 100 m apart, a reading every 1 m for 2 km: 100,000 readings
const rows = [];
for (let L = 0; L < 50; L++) for (let k = 0; k < 2000; k++) rows.push({ x: 500000 + L * 100, y: 6000000 + k, value: 55000 + L + k / 1000, label: `Line ${100 + L}`, _src: "SYN_mag.xyz" });

test("#4276 thinned in the view: the whole survey 1 in 5, a 300 m window every reading", () => {
  const [s] = surveysOnPlan(rows);
  assert.equal(s.n, 100000);
  assert.equal(s.lines.length, 50);
  const all = surveyViewPoints(s, s.box);
  assert.equal(all.inView, 100000);
  assert.equal(all.step, Math.ceil(100000 / SURVEY_VIEW_CAP));
  assert.ok(all.idx.length <= SURVEY_VIEW_CAP);
  const zoom = surveyViewPoints(s, [500150, 6000500, 500450, 6000800]);
  assert.equal(zoom.step, 1);
  assert.equal(zoom.inView, 3 * 301, "three lines, every reading");
});

test("#4276 the reading under the cursor and the line names", () => {
  const [s] = surveysOnPlan(rows);
  const { idx } = surveyViewPoints(s, [500150, 6000500, 500450, 6000800]);
  const h = nearestSurveyReading([{ s, idx }], 500201, 6000600.2, 5);
  assert.equal(h.line, "Line 102");
  assert.ok(Math.abs(h.value - (55002 + 0.6)) < 0.01);
  assert.equal(nearestSurveyReading([{ s, idx }], 500250, 6000600, 5), null, "nothing within reach");
  assert.deepEqual(lineLabelPoints(s, idx).map((l) => l.line), ["Line 102", "Line 103", "Line 104"]);
});

test("#4276 the plan uses them", () => {
  const p = src("components/MapsPlanView.jsx");
  assert.ok(p.includes("const { idx, step } = surveyViewPoints(s, viewBox), xy = s.xy;"));
  assert.ok(p.includes('tr("{name} ({n}, 1 in {k} shown)"'));
  assert.ok(p.includes("nearestSurveyReading(surveysDrawn.current, wp.x, wp.y, 6 * v.mPerPx)"));
});
