// TASKS.csv #5084 (Codex audit 37, GS-430) — four holes fanned from one pad at 45 degrees to the four cardinal bearings, contacts at 100 m: with no survey
// rows the collars were read as one site (too close to measure), and adding depth-0 stations that only repeat the collar angles made the same fan pass.
// autoSurface now reads the positions at depth from the collar directions whenever collars are given. Synthetic fan.
import test from "node:test";
import assert from "node:assert/strict";
import { autoSurface } from "../src/lib/auto/autoSurface.js";

const AZ = [0, 90, 180, 270], HOLES = AZ.map((_, i) => `DH-23-00${i + 1}`);
const collars = HOLES.map((hole_id, i) => ({ hole_id, x: 1000, y: 1000, z: 500, length: 200, azimuth: AZ[i], dip: -45 }));
const contacts = HOLES.flatMap((hole_id, i) => [80, 100, 120].map((md) => {
  const r = md * Math.SQRT1_2, a = (AZ[i] * Math.PI) / 180;
  return { hole_id, x: 1000 + r * Math.sin(a), y: 1000 + r * Math.cos(a), z: 500 - r };
}));
const redundant = collars.map((c) => ({ hole_id: c.hole_id, depth: 0, azimuth: c.azimuth, dip: c.dip }));

test("the same fan with and without stations that repeat the collar angles", () => {
  const bare = autoSurface({ collars, contacts, hasLogs: true, survey: [] });
  const surveyed = autoSurface({ collars, contacts, hasLogs: true, survey: redundant });
  assert.equal(surveyed.ok, true, JSON.stringify(surveyed.verdict));
  assert.equal(bare.ok, true, JSON.stringify(bare.verdict));
  assert.deepEqual(bare.values, surveyed.values);
  assert.deepEqual(autoSurface({ collars, contacts, hasLogs: true }).values, surveyed.values); // survey not passed at all
});
