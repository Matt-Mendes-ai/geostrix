// TASKS.csv #5083 (Codex audit 37, GS-429) — depthSites (lib/auto/autoCommon.js) set each hole at half its length on a straight line along the survey
// station NEAREST that depth: a 200 m hole with null collar angles and no stations of its own went 100 m north (Number(null) is 0: azimuth 0, dip 0),
// and two stations equally near the midpoint were picked by row order (+70.71 or -70.71 m east). The position is now read from the hole's own
// own stations sorted by depth (the balanced tangent; lib/desurvey.js's rule for a usable station), so the row order does not matter; missing angles leave the hole at its collar; a real
// 0 is an angle. Synthetic holes and surveys.
import test from "node:test";
import assert from "node:assert/strict";
import { depthSites } from "../src/lib/auto/autoCommon.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test("null collar angles and no stations: the collar, not 100 m north", () => {
  const holes = [{ hole_id: "DH-23-001", x: 1000, y: 2000, length: 200, azimuth: null, dip: null }, { hole_id: "DH-23-002", x: 1200, y: 2000, length: 200, azimuth: "", dip: "" }];
  const survey = [{ hole_id: "DH-23-009", depth: 0, azimuth: 0, dip: -60 }];
  const [a, b] = depthSites(holes, survey);
  assert.ok(near(a.x, 1000) && near(a.y, 2000), JSON.stringify(a));
  assert.ok(near(b.x, 1200) && near(b.y, 2000), JSON.stringify(b));
});

test("stations in any row order give the same position, the trace's own", () => {
  const hole = { hole_id: "DH-23-003", x: 0, y: 0, length: 200, azimuth: 90, dip: -45 };
  const st = [{ hole_id: "DH-23-003", depth: 90, azimuth: 90, dip: -45 }, { hole_id: "DH-23-003", depth: 110, azimuth: 270, dip: -45 }];
  const [p] = depthSites([hole], st), [q] = depthSites([hole], [...st].reverse());
  assert.ok(near(p.x, q.x) && near(p.y, q.y), `${p.x} vs ${q.x}`);
  // balanced tangent: 90 m east at 45 degrees (63.64 m), then half of the 90-110 m interval, whose east and west halves cancel
  assert.ok(near(p.x, 90 * Math.SQRT1_2) && near(p.y, 0), JSON.stringify(p));
  // a station with no dip is left out, as the desurvey leaves it out
  const [r] = depthSites([hole], [...st, { hole_id: "DH-23-003", depth: 95, azimuth: 0, dip: null }]);
  assert.ok(near(r.x, p.x) && near(r.y, p.y));
});

test("a real 0 is an angle: azimuth 0, dip 0 is a horizontal hole north", () => {
  const [p] = depthSites([{ hole_id: "DH-23-004", x: 0, y: 0, length: 200, azimuth: 0, dip: 0 }], []);
  assert.ok(near(p.x, 0) && near(p.y, 100), JSON.stringify(p));
});
