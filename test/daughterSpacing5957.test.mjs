// TASKS.csv #5957 — a daughter hole was always "Too close" to its own parent (0.0 m at the kick-off, on both rows), and As-drilled listed no hole when the collars carry no
// azimuth and dip, even with full surveys. The rule for a daughter: from the kick-off it is not compared with its parent until it has first moved the minimum spacing away; it
// warns when it comes back inside after that, or when it never gets away and still runs beside the parent past 50 m. SYNTHETIC holes.
import test from "node:test";
import assert from "node:assert/strict";
import { planChecks, drilledTraceIndex, COLLAR_ZONE_M } from "../src/lib/plannedHoleChecks.js";
import { branchOff } from "../src/lib/daughter.js";

const MIN = 12.5;
const parent = { id: "p", name: "PH-1", x: 1000, y: 2000, z: 500, azimuth: 90, dip: -60, length: 300 };
const daughter = (kick, length, sections, over = {}) => ({ ...branchOff(over.of || parent, kick, { length }), id: "d", name: "PH-1A", ...(sections ? { sections } : {}), ...over, of: undefined });
const check = (holes, drilled = null, min = MIN) => planChecks(holes, drilled, [], undefined, { padM: Math.max(10, min), minSpacing: min });
const close = (r) => !!r.nearestPlanned && r.nearestPlanned.distance < MIN;

test("a daughter that bends away is not too close to its parent, nor the parent to it; the depth where it is clear is kept", () => {
  const d = daughter(100, 200, [{ len: 200, dls: 3, tf: 90 }]), [p, q] = check([parent, d]);
  assert.equal(close(p), false, "the parent"); assert.equal(close(q), false, "the daughter");
  assert.ok(q.parting.below > 90 && q.parting.below < 140, String(q.parting.below)); // half of 200 m at 3 degrees per 30 m: s * s * k / 2 = 12.5 at 120 m
  assert.ok(q.parting.toe > 30, String(q.parting.toe)); assert.equal(q.parting.name, "PH-1");
  assert.equal(p.parting, undefined);
});

test("a gentle planned bend is judged by its own path: clear later, not too close", () => {
  const [, q] = check([parent, daughter(50, 260, [{ len: 260, dls: 1, tf: 90 }])]);
  assert.equal(close(q), false); assert.ok(q.parting.below > 180, String(q.parting.below));
});

test("a daughter that stays along its parent warns on both rows, at the first metre past 50 m", () => {
  const [p, q] = check([parent, daughter(100, 200)]);
  assert.ok(close(p) && close(q)); assert.ok(q.nearestPlanned.distance < 1e-6);
  assert.ok(q.nearestPlanned.md >= COLLAR_ZONE_M && q.nearestPlanned.md < COLLAR_ZONE_M + 4, String(q.nearestPlanned.md));
  assert.ok(Math.abs(p.nearestPlanned.md - 100 - q.nearestPlanned.md) < 0.5, "the depth down the parent, on its row");
  assert.equal(q.parting.below, null);
});

test("it still warns when the daughter runs on past the parent's toe after staying beside it", () => {
  const [p, q] = check([parent, daughter(100, 400)]);
  assert.ok(close(p) && close(q));
});

test("a daughter that leaves and comes back warns, where it comes back", () => {
  const [p, q] = check([parent, daughter(20, 280, [{ len: 60, dls: 6, tf: 90 }, { len: 120, dls: 6, tf: 270 }, { len: 40, dls: 6, tf: 90 }])]);
  assert.ok(close(q) && close(p), JSON.stringify([q.nearestPlanned, q.parting])); assert.ok(q.nearestPlanned.md > q.parting.below + 5, JSON.stringify([q.nearestPlanned, q.parting]));
});

test("a kick-off near the toe: a deepening, or a short wedge, is not too close", () => {
  assert.equal(check([parent, daughter(290, 200)]).some(close), false, "straight on from 10 m above the toe");
  assert.equal(check([parent, daughter(290, 200)], null, 60).some((r) => r.nearestPlanned?.distance < 60), false, "at a wide minimum too");
  assert.equal(check([parent, daughter(150, 40)]).some(close), false, "40 m is the parting itself");
});

test("a daughter of a daughter is judged the same against both; a hole that is no relation as before", () => {
  const d = daughter(100, 200, [{ len: 200, dls: 3, tf: 90 }]), g = { ...branchOff(d, 60, { length: 140 }), id: "g", name: "PH-1B", sections: [{ len: 140, dls: 8, tf: 0 }] };
  const r = check([parent, d, g]);
  assert.equal(r.some(close), false, JSON.stringify(r.map((x) => x.nearestPlanned)));
  const stranger = { ...d, id: "s", name: "S", parentId: undefined };
  assert.ok(close(check([parent, stranger])[1]), "0 m from it at the kick-off, and no daughter of it");
});

test("the parent drilled: the daughter leaves the drilled hole, which is not too close either; one that stays beside it is; other drilled holes as before", () => {
  const collars = [{ hole_id: "DH-1", x: 1000, y: 2000, z: 500, length: 300 }, { hole_id: "DH-9", x: 1060, y: 2030, z: 500, azimuth: 90, dip: 60, length: 200 }];
  const survey = [0, 100, 200, 300].map((depth) => ({ hole_id: "DH-1", depth, azimuth: 92, dip: 61 }));
  const drilled = drilledTraceIndex(collars, survey, "minimumCurvature"), ctx = { collars, survey, method: "minimumCurvature", length: 200 };
  const p = { ...parent, asDrilledHoleId: "DH-1" }, make = (sections) => ({ ...branchOff(p, 100, ctx), id: "d", name: "A", ...(sections ? { sections } : {}) });
  const good = check([p, make([{ len: 200, dls: 3, tf: 90 }])], drilled)[1], bad = check([p, make()], drilled)[1];
  assert.equal(good.nearestReal.hole_id, "DH-9"); assert.equal(good.parting.name, "DH-1"); assert.ok(good.parting.below > 80);
  assert.equal(bad.nearestReal.hole_id, "DH-1"); assert.ok(bad.nearestReal.distance < 1e-6 && bad.nearestReal.md >= COLLAR_ZONE_M);
  assert.equal(check([make()], drilled)[0].nearestReal.hole_id, "DH-1", "its parent gone: nothing says it is a daughter");
});

test("no minimum: nothing is flagged and the parent is no longer the nearest hole at 0 m", () => {
  const [, q] = check([parent, daughter(100, 200, [{ len: 200, dls: 3, tf: 90 }])], null, 0);
  assert.equal(q.nearestPlanned, undefined); assert.ok(q.parting.toe > 30);
});
