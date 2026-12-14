// TASKS.csv #4731 (Codex audit 13, GS-103) — balanced tangential is two straight half-intervals, but the sampled trace only had points every
// 3 m (ceil(dMD / 3) equal steps): with an odd count the half-depth vertex was skipped, so a 9 m horizontal interval turning north -> east read
// (0.75, 3.75) at 4.5 m instead of (0, 4.5), 1.06 m off. The half-depth vertex is now always a sample point.
import test from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, desurveyStations, pointOnTrace } from "../src/lib/desurvey.js";

const collar = { hole_id: "DH-23-001", x: 0, y: 0, z: 0 };
const run = (len, az2 = 90, method = "balancedTangential") => {
  const survey = [{ hole_id: "DH-23-001", depth: 0, azimuth: 0, dip: 0 }, { hole_id: "DH-23-001", depth: len, azimuth: az2, dip: 0 }];
  return { pts: desurveyHole({ ...collar, length: len }, survey, method), st: desurveyStations({ ...collar, length: len }, survey, method) };
};
const near = (p, q, tol = 1e-9) => Math.abs(p.x - q[0]) < tol && Math.abs(p.y - q[1]) < tol && Math.abs(p.z - q[2]) < tol;

test("#4731 the half-depth vertex is on the trace for odd, even and single-step intervals (the audit's 9 m case)", () => {
  for (const len of [9, 12, 2, 3, 15, 4.5, 0.6]) {
    const { pts } = run(len), h = len / 2;
    assert.ok(pts.some((p) => Math.abs(p.md - h) < 1e-12), `${len} m: a sample at ${h} m`);
    const mid = pointOnTrace(pts, h);
    assert.ok(near(mid, [0, h, 0]), `${len} m: midpoint ${JSON.stringify(mid)}`);
  }
});

test("#4731 stations stay exact and depths strictly increase", () => {
  for (const len of [9, 12, 2, 15]) {
    const { pts, st } = run(len);
    const end = pts[pts.length - 1], ref = st[st.length - 1];
    assert.ok(near(end, [ref.x, ref.y, ref.z], 1e-12) && end.md === len, `${len}: end`);
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i].md > pts[i - 1].md, `${len}: md ${pts[i - 1].md} then ${pts[i].md}`);
  }
});

test("#4731 a reversed interval (drawn as balanced tangential, #4730) turns back at its middle", () => {
  const { pts } = run(9, 180, "minimumCurvature");
  const far = pts.reduce((m, p) => Math.max(m, p.y), -Infinity);
  assert.ok(Math.abs(far - 4.5) < 1e-9, `the hole reaches 4.5 m out, got ${far}`);
});

test("#4731 other methods keep their sample spacing", () => {
  for (const m of ["minimumCurvature", "tangential", "radiusOfCurvature"]) assert.equal(run(9, 90, m).pts.length, 4, m);
});
