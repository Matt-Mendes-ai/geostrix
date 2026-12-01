// TASKS.csv #4299 (Kendal review, #4292 item 1; design note docs/ideas/layout-sheet-fitting.md 1.5) — the collar table says 'Azimuth (grid)' only when a north was recorded, and the plan's trace line does not
// count a one-station hole as drawn along its survey. Synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { collarAzimuthLabels } from "../src/lib/azimuthNorthText.js";
import { sameAttitude, stationsBend } from "../src/lib/desurvey.js";
import { planTraces, drillPlanGeometry, traceCaption } from "../src/lib/drillPlan.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the heading claims a grid only when a north was recorded; a true or magnetic north adds its line", () => {
  assert.deepEqual(collarAzimuthLabels(undefined), { grid: false, note: "North not recorded: read as grid." });
  assert.deepEqual(collarAzimuthLabels({}), collarAzimuthLabels(undefined));
  assert.deepEqual(collarAzimuthLabels({ survey: { ref: "grid" } }), { grid: true, note: "" });
  assert.equal(collarAzimuthLabels({ survey: { ref: "true" } }).note, "Azimuths were read from true north and converted to grid north.");
  assert.equal(collarAzimuthLabels({ survey: { ref: "magnetic", date: "2023-08-01" } }).note, "Azimuths were read from magnetic north (2023-08-01) and converted to grid north.");
  // the collars' own record wins over the survey's
  const both = collarAzimuthLabels({ collars: { ref: "grid" }, survey: { ref: "true" } });
  assert.deepEqual(both, { grid: true, note: "" });
});

test("a survey bends only with two stations of different attitude", () => {
  const st = (depth, azimuth, dip) => ({ depth, azimuth, dip });
  assert.equal(stationsBend([]), false);
  assert.equal(stationsBend([st(495, 267, -60)]), false);
  assert.equal(stationsBend([st(0, 267, -60), st(100, 267, -60)]), false);
  assert.equal(stationsBend([st(0, 267, -60), st(100, 270, -60)]), true);
  assert.equal(stationsBend([st(0, 10, -90), st(100, 200, -90)]), false); // a vertical station's azimuth does not count
  assert.equal(sameAttitude(st(0, 1, -60), st(5, 1, -61)), false);
});

const collars = [
  { hole_id: "A", x: 0, y: 0, z: 100, azimuth: 90, dip: -60, length: 400 },
  { hole_id: "B", x: 100, y: 0, z: 100, azimuth: 90, dip: -60, length: 500 },
  { hole_id: "C", x: 200, y: 0, z: 100, azimuth: 90, dip: -60, length: 300 },
];
const survey = [
  { hole_id: "A", depth: 0, azimuth: 90, dip: -60 }, { hole_id: "A", depth: 200, azimuth: 95, dip: -58 }, { hole_id: "A", depth: 400, azimuth: 100, dip: -56 },
  { hole_id: "B", depth: 495, azimuth: 90, dip: -60 }, // one station
];

test("planTraces marks which traces bend; the geometry carries it", () => {
  const t = planTraces(collars, survey, "minimumCurvature");
  assert.equal(t.get("A").bent, true);
  assert.equal(t.get("B").bent, false);
  assert.equal(t.has("C"), false);
  const g = drillPlanGeometry({ w: 600, h: 400, scale: 5000, centre: { x: 100, y: 0 } }, collars, t);
  const by = Object.fromEntries(g.holes.map((h) => [h.id, h]));
  assert.deepEqual([by.A.surveyed, by.A.bent, by.B.surveyed, by.B.bent, by.C.surveyed, by.C.bent], [true, true, true, false, false, false]);
});

test("the trace line counts a one-station hole apart", () => {
  assert.equal(traceCaption({ surveyed: 3, method: "minimumCurvature" }), "Traces along the downhole surveys (minimum curvature)"); // as before
  assert.equal(traceCaption({ surveyed: 1, one: 1 }), "Traces along the downhole surveys (minimum curvature); 1 hole(s) with one survey station straight from it");
  assert.equal(traceCaption({ one: 1 }), "1 hole(s) with one survey station straight from it");
  assert.equal(traceCaption({ one: 2, straight: 1 }), "2 hole(s) with one survey station straight from it; 1 hole(s) with no survey straight from the collar azimuth and dip");
  assert.equal(traceCaption({ surveyed: 2, one: 1, straight: 4 }), "Traces along the downhole surveys (minimum curvature); 1 hole(s) with one survey station straight from it; 4 hole(s) with no survey straight from the collar azimuth and dip");
  assert.equal(traceCaption({ straight: 4 }), "Traces straight from each collar's azimuth and dip (no downhole surveys)");
});

test("the sheet reads the record: the table heading, its footnote, the plan's counts", () => {
  const l = read("src/modules/LayoutModule.jsx");
  assert.equal((l.match(/azimuthNorth: project\?\.azimuthNorth \/\* #4299 \*\//g) || []).length, 2); // the editing and the print context
  assert.match(l, /const azLabels = collarAzimuthLabels\(ctx\?\.azimuthNorth\);/);
  assert.match(l, /azimuthHeading\(azLabels\.grid\)/);
  assert.match(l, /const azimuthHeading = \(grid\) => \(grid \? tr\("Azimuth \(grid\)"\) : tr\("Azimuth"\)\);/);
  assert.match(l, /if \(azLabels\.note\) surveyNote = /);
  assert.match(l, /azimuthHeading\(collarAzimuthLabels\(project\?\.azimuthNorth\)\.grid\)/); // the pane's fit test measures the same heading
  const d = read("src/components/DrillPlanElement.jsx");
  assert.equal((d.match(/surveyed: g\.holes\.filter\(\(hh\) => hh\.bent\)\.length, one: g\.holes\.filter\(\(hh\) => hh\.surveyed && !hh\.bent\)\.length/g) || []).length, 2);
});
