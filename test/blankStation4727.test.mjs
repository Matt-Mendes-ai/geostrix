// TASKS.csv #4727 (Codex audit 13, GS-99) — desurvey mapped each station to I = 90 - dip, so a station with no dip (null; and "" through Number)
// was read as dip 0, horizontal: collar (0, 0, 100), 120 m, stations 0 m 0 / 60 and 120 m with a blank dip ended near (0, 99.24, 42.70) instead
// of (0, 60, -3.92), and Data QC said nothing. A station with no usable dip, or no azimuth on a hole that is not vertical there, is left out of
// the trace (the trace runs between its neighbours, or carries the last attitude to the end of hole) and Data QC names its hole and depth.
// A dip of 0 is a real dip.
import test from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, desurveyStations, surveyAzimuthDipAt } from "../src/lib/desurvey.js";
import { runDataQC } from "../src/lib/dataQC.js";

const collar = { hole_id: "DH-23-001", x: 0, y: 0, z: 100, length: 120 };
const st = (depth, azimuth, dip) => ({ hole_id: "DH-23-001", depth, azimuth, dip });
const end = (pts) => pts[pts.length - 1];
const close = (p, q, tol = 1e-6) => Math.abs(p.x - q[0]) < tol && Math.abs(p.y - q[1]) < tol && Math.abs(p.z - q[2]) < tol;

test("#4727 a station with no dip is left out: the hole carries on at 60 degrees (the audit's case)", () => {
  for (const blank of [null, undefined, "", "  ", NaN]) {
    const pts = desurveyHole(collar, [st(0, 0, 60), st(120, 0, blank)]);
    assert.ok(close(end(pts), [0, 60, 100 - 120 * Math.sin(Math.PI / 3)], 1e-6), `${JSON.stringify(blank)}: ${JSON.stringify(end(pts))}`);
    const s = desurveyStations(collar, [st(0, 0, 60), st(120, 0, blank)]);
    assert.ok(close(end(s), [0, 60, 100 - 120 * Math.sin(Math.PI / 3)], 1e-6));
    assert.ok(Math.abs(surveyAzimuthDipAt(collar, [st(0, 0, 60), st(120, 0, blank)], 100).dip - 60) < 1e-9);
  }
});

test("#4727 a middle station with no dip: the trace runs between its neighbours", () => {
  const withBlank = desurveyHole(collar, [st(0, 0, 60), st(60, 0, null), st(120, 0, 70)]);
  const without = desurveyHole(collar, [st(0, 0, 60), st(120, 0, 70)]);
  assert.ok(close(end(withBlank), [end(without).x, end(without).y, end(without).z]));
});

test("#4727 dip 0 is a real dip, and a vertical station needs no azimuth", () => {
  const flat = desurveyHole(collar, [st(0, 0, 60), st(120, 0, 0)]);
  assert.ok(end(flat).z > 0 && end(flat).y > 60, "turned to horizontal");
  const vert = desurveyHole(collar, [st(0, null, 90), st(120, "", 90)]);
  assert.ok(close(end(vert), [0, 0, -20]), JSON.stringify(end(vert)));
});

test("#4727 a station with no azimuth on an inclined hole is left out too", () => {
  const pts = desurveyHole(collar, [st(0, 45, 60), st(120, null, 60)]);
  const h = 120 * Math.cos(Math.PI / 3);
  assert.ok(close(end(pts), [h * Math.sin(Math.PI / 4), h * Math.cos(Math.PI / 4), 100 - 120 * Math.sin(Math.PI / 3)]), JSON.stringify(end(pts)));
});

test("#4727 Data QC names the hole and depth of each station left out", () => {
  const r = runDataQC({ collars: [collar], survey: [st(0, 0, 60), st(120, 0, null), st(130, null, 50)], layers: {}, assays: [] });
  const msgs = (Array.isArray(r) ? r : r.issues).filter((i) => /left out of the trace/.test(i.message));
  assert.equal(msgs.length, 2, JSON.stringify(msgs));
  assert.ok(msgs.every((i) => (i.holeId || i.hole_id) === "DH-23-001"));
  assert.ok(msgs.some((i) => /@ ?120 ?m/.test(i.message)) && msgs.some((i) => /@ ?130 ?m/.test(i.message)), JSON.stringify(msgs));
  const ok = runDataQC({ collars: [collar], survey: [st(0, 0, 60), st(120, 0, 0)], layers: {}, assays: [] });
  assert.ok(!(Array.isArray(ok) ? ok : ok.issues).some((i) => /left out of the trace/.test(i.message)), "dip 0 is not flagged");
});
