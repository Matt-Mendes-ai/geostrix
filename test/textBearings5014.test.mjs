// TASKS.csv #5014 (Codex audit 33, GS-361) — a bearing held as text ("45") put the pole elsewhere: "45" + 180 is "45180", so projectPole("45", 60)
// landed near (0, -0.707) while 45 gave (-0.5, -0.5); the statistics converted the text, so poles and mean disagreed. And a blank "" dip passed
// the isNaN test as 0. The projection helpers take numbers, a blank is no reading, and the Stereonet normalizes each reading once. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectPole, greatCirclePoints, fisherStats, roseDiagramBins, withNumericAttitude, hasAttitude } from "../src/lib/stereonet.js";

const close = (a, b) => Math.abs(a.x - b.x) < 1e-12 && Math.abs(a.y - b.y) < 1e-12;

test("a text bearing projects where the number does", () => {
  assert.ok(close(projectPole("45", "60"), projectPole(45, 60)));
  const g1 = greatCirclePoints("45", "60", "equalArea", 12), g2 = greatCirclePoints(45, 60, "equalArea", 12);
  assert.ok(g1.every((p, i) => close(p, g2[i])));
});

test("a blank dip or direction is no reading: not plotted, not in the statistics or the rose", () => {
  assert.equal(hasAttitude({ dip: "", azimuth: "90" }), false);
  assert.equal(hasAttitude({ dip: " ", azimuth: 90 }), false);
  assert.equal(hasAttitude({ dip: "60", azimuth: "90" }), true);
  const picks = [{ dip: 60, azimuth: 90 }, { dip: 62, azimuth: 92 }, { dip: 58, azimuth: 88 }, { dip: "", azimuth: 270 }];
  assert.equal(fisherStats(picks).n, 3);
  assert.equal(roseDiagramBins(picks).n, 3);
  assert.deepEqual(withNumericAttitude({ dip: " 60 ", azimuth: "", value: "V" }), { dip: 60, azimuth: null, value: "V" });
});

test("the Stereonet normalizes each reading once", () => {
  const m = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(m, /\]\.map\(withNumericAttitude\)/);
});
