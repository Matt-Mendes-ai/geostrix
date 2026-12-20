// TASKS.csv #5232 phase 1 — tracking a drilled hole against a target: project it ahead from its last survey, the miss at the target, the bend (dogleg and
// toolface) that still hits it, and the latest depth to start. Synthetic holes with analytic answers: a straight hole, a constant-curvature arc, a bend that is
// exactly feasible and one that is not. Dip is positive down here (desurvey.js's own convention); azimuth clockwise from north.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { trackDrilled, trackPlannedHole, bendTo, ringPoints } from "../src/lib/dirTrack.js";

const RAD = Math.PI / 180;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (tol ${tol})`);
const collar = { hole_id: "T1", x: 0, y: 0, z: 1000, azimuth: 90, dip: 30, length: 90 };
const rows = (pairs) => pairs.map(([depth, azimuth, dip]) => ({ hole_id: "T1", depth, azimuth, dip }));
// a straight survey east at `dip`, a station every 30 m to `to` m
const straight = (dip, to = 90, az = 90) => rows(Array.from({ length: to / 30 + 1 }, (_, i) => [i * 30, az, dip]));
const dirOf = (az, dip) => ({ x: Math.sin(az * RAD) * Math.cos(dip * RAD), y: Math.cos(az * RAD) * Math.cos(dip * RAD), z: -Math.sin(dip * RAD) });
const along = (c, az, dip, s) => ({ x: c.x + s * dirOf(az, dip).x, y: c.y + s * dirOf(az, dip).y, z: c.z + s * dirOf(az, dip).z });
const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test("#5232 a straight hole aimed at the target: no miss, no bend", () => {
  const survey = straight(45);
  const target = along(collar, 90, 45, 300);
  const r = trackDrilled({ collar, survey, target, tol: 5, maxDls: 6 });
  assert.equal(r.state, "ok");
  near(r.miss, 0, 1e-6);
  near(r.now.dls, 0, 1e-6);
  assert.equal(r.lastDepth, 90);
});

test("#5232 the closed-form bend needs no iteration: a lateral offset has the textbook radius", () => {
  // east, level, 300 m to go and 20 m to the north (the left of the hole): chord L, half-angle theta, radius L / (2 sin theta), DLS = 30 / R
  const theta = Math.atan2(20, 300), L = Math.hypot(300, 20), R = L / (2 * Math.sin(theta));
  const b = bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 300, y: 20, z: 0 });
  near(b.dls, (30 / R) / RAD, 1e-9); // degrees per 30 m: 30 / R is radians per 30 m
  near(b.toolface, 270, 1e-9, "left of the hole");
  near(b.arcLen, R * 2 * theta, 1e-9);
  const up = bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 300, y: 0, z: 20 });
  near(up.toolface, 0, 1e-9, "high side"); // toolface 0 is the high side, 180 the low side, 90 to the right
  near(bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 300, y: 0, z: -20 }).toolface, 180, 1e-9);
  assert.equal(bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: -50, y: 5, z: 0 }).feasible, false, "a target behind the bit cannot be reached by one arc");
});

test("#5232 a constant-curvature arc: the trend projection continues it exactly, the hold projection does not", () => {
  // dip falls 3 deg per 30 m (0.1 deg/m) from 40: horizontal x(s) = (sin d0 - sin(d0 - r s)) / r, depth(s) = (cos(d0 - r s) - cos d0) / r
  const r = 0.1 * RAD, d0 = 40 * RAD;
  const at = (s) => ({ x: (Math.sin(d0) - Math.sin(d0 - r * s)) / r, depth: (Math.cos(d0 - r * s) - Math.cos(d0)) / r });
  const survey = rows(Array.from({ length: 10 }, (_, i) => [i * 10, 90, 40 - 0.1 * i * 10])); // 0..90 m
  const c = { ...collar, dip: 40, length: 90 };
  const target = { x: at(300).x, y: 0, z: 1000 - at(300).depth };
  const trend = trackDrilled({ collar: c, survey, target, tol: 1, maxDls: 6 });
  assert.equal(trend.mode, "trend");
  near(trend.miss, 0, 1e-3, "trend follows the arc");
  assert.equal(trend.state, "ok");
  const p = trend.proj.find((q) => Math.abs(q.md - 300) < 1e-6);
  near(p.x, at(300).x, 1e-3); near(p.z, 1000 - at(300).depth, 1e-3);
  const hold = trackDrilled({ collar: c, survey, target, tol: 1, maxDls: 6, hold: true });
  assert.equal(hold.mode, "hold");
  assert.ok(hold.miss > 20, `holding the last attitude misses an arc: ${hold.miss}`);
  assert.equal(hold.state, "amber");
});

test("#5232 a correction that is exactly feasible, and one that is not", () => {
  // 30 m surveyed east at 30 deg down, then the target sits on an arc that flattens (toward the high side) at 6 deg per 30 m for 120 m
  const survey = rows([[0, 90, 30], [30, 90, 30]]);
  const P = along(collar, 90, 30, 30);
  const r = (6 / 30) * RAD, d0 = 30 * RAD, s = 120;
  const target = { x: P.x + (Math.sin(d0) - Math.sin(d0 - r * s)) / r, y: P.y, z: P.z - (Math.cos(d0 - r * s) - Math.cos(d0)) / r };
  const ok = trackDrilled({ collar, survey, target, tol: 2, maxDls: 6.01, hold: true });
  assert.equal(ok.state, "amber");
  near(ok.now.dls, 6, 1e-6); assert.ok(angleDiff(ok.now.toolface, 0) < 1e-6, `toolface ${ok.now.toolface}`); near(ok.now.arcLen, 120, 1e-6);
  assert.equal(ok.correctBy, 30, "no room to hold: the bend starts at the last survey");
  const no = trackDrilled({ collar, survey, target, tol: 2, maxDls: 5.99, hold: true });
  assert.equal(no.state, "red");
  assert.equal(no.correctBy, null);
  near(no.now.dls, 6, 1e-6, "it says what it would take");
  // a horizontal hole turning right at 6 deg per 30 m: toolface 90
  const w = (6 / 30) * RAD, Rr = 1 / w;
  const hz = { hole_id: "H", x: 0, y: 0, z: 0, azimuth: 0, dip: 0, length: 30 };
  const turn = trackDrilled({ collar: hz, survey: [{ hole_id: "H", depth: 0, azimuth: 0, dip: 0 }, { hole_id: "H", depth: 30, azimuth: 0, dip: 0 }], target: { x: Rr * (1 - Math.cos(w * 120)), y: 30 + Rr * Math.sin(w * 120), z: 0 }, tol: 2, maxDls: 7, hold: true });
  near(turn.now.dls, 6, 1e-6); near(turn.now.toolface, 90, 1e-6);
});

test("#5232 the latest start: the bend grows as the correction waits, and stops at the limit", () => {
  // east, level, target 300 m ahead of the last station and 20 m to the left: the textbook DLS at each wait, 3 m apart
  const survey = rows([[0, 90, 0], [30, 90, 0]]);
  const c = { ...collar, dip: 0, length: 30 };
  const target = { x: 330, y: 20, z: 1000 };
  const dlsAfter = (wait) => { const D = 300 - wait, th = Math.atan2(20, D), R = Math.hypot(D, 20) / (2 * Math.sin(th)); return (30 / R) / RAD; };
  const r = trackDrilled({ collar: c, survey, target, tol: 2, maxDls: 1, hold: true });
  assert.equal(r.state, "amber");
  near(r.now.dls, dlsAfter(0), 1e-9);
  const wait = r.correctBy - 30;
  assert.ok(wait > 0 && wait % 3 === 0, `a multiple of the 3 m step: ${wait}`);
  assert.ok(dlsAfter(wait) <= 1 && dlsAfter(wait + 3) > 1, "the last start inside the limit");
  near(r.atLatest.dls, dlsAfter(wait), 1e-9);
});

test("#5232 a drifting hole: the trend projection sees the drift, and a wide enough radius is green", () => {
  const survey = rows(Array.from({ length: 10 }, (_, i) => [i * 10, 90 + i, 45])); // azimuth turns 1 deg per 10 m, to the right
  const c = { ...collar, dip: 45, length: 90 };
  const target = along(c, 90, 45, 300);
  const trend = trackDrilled({ collar: c, survey, target, tol: 5, maxDls: 6 });
  const hold = trackDrilled({ collar: c, survey, target, tol: 5, maxDls: 6, hold: true });
  assert.ok(trend.miss > hold.miss, "the drift is carried on");
  assert.equal(trackDrilled({ collar: c, survey, target, tol: 1000, maxDls: 6 }).state, "ok");
});

test("#5232 a hole past its target says so; no survey beyond the set-up row, nothing to track", () => {
  const survey = straight(0, 90);
  const behind = { x: 40, y: 10, z: 1000 }; // 40 m along, 10 m to the north: the hole went by
  assert.equal(trackDrilled({ collar, survey: rows([[0, 90, 0], [30, 90, 0], [60, 90, 0], [90, 90, 0]]), target: behind, tol: 5, maxDls: 6 }).state, "passed");
  assert.equal(trackDrilled({ collar, survey: rows([[0, 90, 0], [30, 90, 0], [60, 90, 0], [90, 90, 0]]), target: behind, tol: 15, maxDls: 6 }).state, "ok");
  assert.equal(trackDrilled({ collar, survey: rows([[0, 90, 30]]), target: along(collar, 90, 30, 100), tol: 5 }), null);
  assert.equal(trackDrilled({ collar, survey: [], target: along(collar, 90, 30, 100), tol: 5 }), null);
  assert.ok(survey.length);
});

test("#5232 no tolerance set: the numbers are there, no colour; the ring is a circle across the hole", () => {
  const survey = straight(45);
  const r = trackDrilled({ collar, survey, target: along(collar, 90, 45, 300), maxDls: 6 });
  assert.equal(r.state, "none");
  const target = { x: 100, y: 0, z: 0 };
  const ring = ringPoints(target, { x: 1, y: 0, z: 0 }, 5, 24);
  assert.equal(ring.length, 25, "closed");
  ring.forEach((p) => { near(p.x, 100, 1e-9, "in the plane across the hole"); near(Math.hypot(p.y, p.z), 5, 1e-9, "radius"); });
  near(ring[0].x, ring[24].x, 1e-9); near(ring[0].y, ring[24].y, 1e-9);
});

test("#5232 trackPlannedHole: a hole with none of the new fields, and no link, is left alone; fields and link give the result", () => {
  const planned = { id: "p", x: 0, y: 0, z: 1000, azimuth: 90, dip: -45, length: 300, target: along(collar, 90, 45, 300) };
  assert.equal(trackPlannedHole(planned, { collars: [collar], survey: straight(45) }), null);
  const ringOnly = trackPlannedHole({ ...planned, tol: 5 }, { collars: [], survey: [], plannedPts: [{ md: 0, x: 0, y: 0, z: 1000 }, { md: 300, ...planned.target }] });
  assert.equal(ringOnly.state, "plan");
  assert.ok(ringOnly.ring.length > 8);
  const linked = trackPlannedHole({ ...planned, tol: 5, maxDls: 6, asDrilledHoleId: "T1" }, { collars: [collar], survey: straight(45) });
  assert.equal(linked.state, "ok");
  assert.ok(linked.ring.length > 8 && linked.proj.length > 2);
});

test("#5232 it stays out of the startup bundle: dirTrack.js is only ever imported on demand", () => {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p); else if (/\.(js|jsx)$/.test(f)) files.push(p); } };
  walk(new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1").replace(/%20/g, " ").replace(/%C3%81/g, "Á"));
  const bad = files.filter((p) => /^\s*import\b[^("']*from\s*["'][^"']*dirTrack\.js["']/m.test(readFileSync(p, "utf8")) && !p.endsWith("dirTrack.js") && !p.endsWith("daughter.js") && !p.endsWith("sectionPlan.js") /* a lazy module that itself loads on demand */);
  assert.deepEqual(bad, []);
  assert.ok(files.some((p) => !p.endsWith("dirTrack.js") && /import\(["'][^"']*dirTrack\.js["']\)/.test(readFileSync(p, "utf8"))), "somebody loads it, lazily");
});
