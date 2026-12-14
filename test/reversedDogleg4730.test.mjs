// TASKS.csv #4730 (Codex audit 13, GS-102) — minimum curvature between two OPPOSITE directions: the ratio factor (2 / dl) tan(dl / 2) and the
// slerp weights 1 / sin(dl) blow up at dl = 180°, so horizontal stations at 0 and 120 m bearing 0 and 180 drew one 3 m step 115 m long (45 / 225:
// 113.6 m). Such a survey has no unique turn plane. Every sampled step must stay within its measured-depth step, every coordinate finite, and the
// interval is drawn as balanced tangential (out and back) instead of a made-up arc; Data QC's dogleg check rates it an error.
import test from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, desurveyStations } from "../src/lib/desurvey.js";
import { runDataQC } from "../src/lib/dataQC.js";

const collar = { hole_id: "DH-23-001", x: 0, y: 0, z: 0, length: 120 };
const st = (depth, azimuth, dip) => ({ hole_id: "DH-23-001", depth, azimuth, dip });
const steps = (pts) => pts.slice(1).map((p, i) => ({ chord: Math.hypot(p.x - pts[i].x, p.y - pts[i].y, p.z - pts[i].z), dmd: p.md - pts[i].md }));
const sane = (pts, label) => {
  assert.ok(pts.every((p) => [p.x, p.y, p.z].every(Number.isFinite)), `${label}: finite`);
  for (const s of steps(pts)) assert.ok(s.chord <= s.dmd + 1e-6, `${label}: a ${s.dmd.toFixed(3)} m step spans ${s.chord.toFixed(3)} m`);
};

test("#4730 exact reversals: every step within its measured depth, all coordinates finite", () => {
  for (const [a, b, d1, d2] of [[0, 180, 0, 0], [45, 225, 0, 0], [90, 270, 30, -30], [10, 190, 60, -60]]) {
    const sv = [st(0, a, d1), st(120, b, d2)];
    sane(desurveyHole(collar, sv, "minimumCurvature"), `${a}/${d1} -> ${b}/${d2}`);
    sane(desurveyStations(collar, sv, "minimumCurvature"), `${a}/${d1} -> ${b}/${d2} stations`);
  }
});

test("#4730 near reversals still follow a real arc, within the step", () => {
  for (const off of [1e-3, 1e-6, 1e-9, 0.1, 1]) {
    const sv = [st(0, 0, 0), st(120, 180 - off, 0)];
    const pts = desurveyHole(collar, sv, "minimumCurvature");
    sane(pts, `off ${off}`);
    const end = pts[pts.length - 1], chord = Math.hypot(end.x, end.y, end.z);
    // a half circle of 120 m: the far end is 120 * 2 / pi from the collar
    assert.ok(Math.abs(chord - 240 / Math.PI) < 0.05 || off >= 0.1, `off ${off}: chord ${chord}`);
  }
});

test("#4730 Data QC already rates the reversal an error, naming the hole and both depths", () => {
  const r = runDataQC({ collars: [collar], survey: [st(0, 0, 0), st(120, 180, 0)], layers: {}, assays: [] });
  const msgs = (Array.isArray(r) ? r : r.issues).filter((i) => /^Dogleg 180\.0° over 120\.0 m between 0 m and 120 m/.test(i.message));
  assert.equal(msgs.length, 1, JSON.stringify((Array.isArray(r) ? r : r.issues).map((i) => i.message)));
  assert.equal(msgs[0].severity, "error");
});

test("#4730 other methods are finite and within the step too", () => {
  const sv = [st(0, 0, 0), st(120, 180, 0)];
  for (const m of ["balancedTangential", "tangential", "radiusOfCurvature"]) sane(desurveyHole(collar, sv, m), m);
});
