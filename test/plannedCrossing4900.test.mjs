// TASKS.csv #4900 (Codex audit 27, GS-252) — two traces that cross passed the minimum spacing: only their ~3 m sample points were compared
import test from "node:test";
import assert from "node:assert/strict";
import { planChecks, nearestPlannedOf, drilledTraceIndex, padClearance } from "../src/lib/plannedHoleChecks.js";

const hole = (id, x, y, z, azimuth, dip, length = 120) => ({ id, name: id, x, y, z, azimuth, dip, length });
const down = hole("V", 0, 0, 0, 0, -90), east = hole("H", -61.5, 0, -61.5, 90, 0);
// straight traces at any sampling step
const stepped = (step) => (h) => {
  const az = (h.azimuth * Math.PI) / 180, dip = (h.dip * Math.PI) / 180, n = Math.ceil(h.length / step);
  return Array.from({ length: n + 1 }, (_, i) => { const md = Math.min(h.length, i * step); return { md, x: h.x + md * Math.cos(dip) * Math.sin(az), y: h.y + md * Math.cos(dip) * Math.cos(az), z: h.z + md * Math.sin(dip) }; });
};
const collar = { hole_id: "D1", x: 0, y: 0, z: 0, azimuth: 0, dip: 90, length: 120 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("two planned holes that cross are 0 m apart, at any sampling step", () => {
  for (const step of [3, 5, 7, 120]) {
    const r = nearestPlannedOf([down, east], [down, east].map(stepped(step)));
    near(r[0].distance, 0); near(r[0].md, 61.5);
    near(r[1].distance, 0); near(r[1].md, 61.5);
  }
});

test("a planned hole across a drilled one is 0 m from it, at 61.5 m down", () => {
  const drilled = drilledTraceIndex([collar], [], "minimumCurvature");
  for (const step of [3, 7, 120]) {
    const [r] = planChecks([east], drilled, [], stepped(step));
    assert.equal(r.nearestReal.hole_id, "D1");
    near(r.nearestReal.distance, 0); near(r.nearestReal.md, 61.5);
  }
});

test("a hole from the same pad that crosses between two samples is inside the minimum there", () => {
  const drilled = drilledTraceIndex([collar], [], "minimumCurvature");
  const length = Math.hypot(9, 61.5), fan = hole("F", 9, 0, 0, 270, -(Math.atan2(61.5, 9) * 180) / Math.PI, 120);
  const [r] = planChecks([fan], drilled, [], stepped(3));
  assert.deepEqual(r.samePad, ["D1"]);
  const c = padClearance(r.padProfile[0], 0.1);
  assert.ok(c.below > length, `${c.below} should be past the crossing at ${length}`);
});
