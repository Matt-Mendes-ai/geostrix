// TASKS.csv #5001 (Codex audit 33, GS-348) — the logged attitude of a vein took every "vein-like" reading near its intercepts, and the pattern held
// dyke / dike: three Dyke readings at 65/090 beside "Quartz vein A" became its attitude and could override the fitted plane. A reading counts
// now when it is the vein's own code, of the vein's own family (vein words for a vein, dyke words for a dyke), or a code the project maps to
// that class (codeClasses). Synthetic hole DH-23-001.
import test from "node:test";
import assert from "node:assert/strict";
import { loggedVeinAttitude } from "../src/lib/veinOrientations.js";

const I = [{ holeId: "DH-23-001", from: 100, to: 102 }];
const at = (value, dip = 65, azimuth = 90, depth = 101) => ({ hole_id: "DH-23-001", depth, value, dip, azimuth });
const dykes = [at("Dyke"), at("Dyke", 66, 91), at("Dyke", 64, 89)];

test("dyke readings are not a quartz vein's attitude", () => {
  assert.equal(loggedVeinAttitude(I, dykes, { veinValue: "Quartz vein A" }).n, 0);
  assert.equal(loggedVeinAttitude(I, dykes).n, 0); // no target: a vein, not a dyke
  const mixed = loggedVeinAttitude(I, [...dykes, at("Vein", 20, 180), at("Veinlet", 22, 182)], { veinValue: "Quartz vein A" });
  assert.deepEqual([mixed.n, mixed.types.sort().join()], [2, "Vein,Veinlet"]);
});

test("a dyke takes the dyke readings, not the veins'", () => {
  const r = loggedVeinAttitude(I, [...dykes, at("Vein", 20, 180)], { veinValue: "Dyke 2" });
  assert.deepEqual([r.n, r.types.join()], [3, "Dyke"]);
});

test("a code the project maps to the vein class counts; the vein's own code counts", () => {
  assert.equal(loggedVeinAttitude(I, [at("QZ"), at("QZ", 66, 91)], { veinValue: "Quartz vein A", codeClasses: { QZ: "vein" } }).n, 2);
  assert.equal(loggedVeinAttitude(I, [at("QZ")], { veinValue: "Quartz vein A" }).n, 0);
  assert.equal(loggedVeinAttitude(I, [at("CRST")], { veinValue: "crst" }).n, 1);
});
