// TASKS.csv #6013 — the core overrules the plane through the holes (#1575) only with measurements in at least two of them; the same measurement twice is one.
// The run's own notice is tested in modellingRuns4107.test.mjs. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { loggedVeinAttitude, coreAttitudeWins, coreInOneHole, loggedMeanUsable } from "../src/lib/veinOrientations.js";

const at = (hole_id, depth, dip = 65, azimuth = 90, value = "Vein") => ({ hole_id, depth, dip, azimuth, value }), flat = { dip: 10, dipDir: 90 };
const I = ["A", "B", "C", "D"].map((holeId) => ({ holeId, from: 10, to: 13 })), mean = (rows) => loggedVeinAttitude(I, rows);

test("three measurements in one hole do not overrule four holes; two holes do", () => {
  const one = mean([at("A", 10), at("A", 11, 66), at("A", 12, 65)]); assert.deepEqual([one.n, one.holes], [3, 1]);
  assert.equal(coreAttitudeWins(flat, one), null); const c = coreInOneHole(flat, one); assert.equal(c.hole, "A"); assert.ok(Math.abs(c.angle - 55.3) < 0.1);
  const two = mean([at("A", 10), at("A", 11, 66), at("B", 12, 65)]); assert.equal(coreAttitudeWins(flat, two).n, 3); assert.equal(coreInOneHole(flat, two), null);
});

test("the same hole, depth, dip and direction counts once, however it is written or coded; another depth or dip does not", () => {
  const same = mean([at("A", 10), at("A", 10), at("A", "10.0", "65"), at("A", 10, 65, 90, "Veinlet"), at("B", 11), at("B", 11)]); assert.deepEqual([same.n, same.holes], [2, 2]); assert.equal(coreAttitudeWins(flat, same), null, "two measurements, not six");
  assert.equal(mean([at("A", 10), at("A", 10.1), at("A", 10, 66), at("B", 10)]).n, 4); assert.equal(mean([at("A", 10, 65, 360), at("A", 10, 65, 0)]).n, 1);
});

test("the core in one hole still gives the dip where the holes cannot, and a mean that agrees or is loose is no disagreement", () => {
  const one = mean([at("A", 10), at("A", 11, 66), at("A", 12)]); assert.equal(loggedMeanUsable(one), true); assert.equal(loggedMeanUsable(mean([at("A", 10)])), true);
  assert.equal(coreInOneHole({ dip: 60, dipDir: 90 }, one), null); assert.equal(coreInOneHole(flat, mean([at("A", 10)])), null, "one measurement is no mean"); assert.equal(coreInOneHole(flat, { n: 0, holes: 0 }), null);
  assert.equal(coreInOneHole(flat, mean([at("A", 10, 65, 0), at("A", 11, 65, 120), at("A", 12, 65, 240)])), null);
});

test("a set logged in many holes still overrules, as in #1575: 109 measurements, 81° / 228° against a flat plane", () => {
  let s = 5; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647 - 0.5, holes = Array.from({ length: 40 }, (_, k) => `V${k}`);
  const rows = Array.from({ length: 109 }, (_, k) => at(holes[k % 40], 10 + (k % 3), 81 + 12 * rnd(), 228 + 40 * rnd())), l = loggedVeinAttitude(holes.map((holeId) => ({ holeId, from: 10, to: 13 })), rows);
  const w = coreAttitudeWins({ dip: 1.7, dipDir: 255.5 }, l); assert.equal(w.n, 109); assert.ok(w.angle > 70 && Math.abs(w.dip - 81) < 4 && Math.abs(w.dipDir - 228) < 6);
});
