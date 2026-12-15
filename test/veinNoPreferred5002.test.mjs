// TASKS.csv #5002 (Codex audit 33, GS-349) — the vein run offered the logged mean as the fallback attitude whenever any reading was found: one
// intercept and three orthogonal readings (0/0, 90/0, 90/90) gave noPreferred and alpha95 180, and the vein was built dipping 90 on it. A mean
// with no preferred orientation, or no defined cone, is no attitude: the run asks for the dip as it does with no readings, and says why. Both
// fallback paths (midpoints on a line; too little plan spread). A coherent set and a typed attitude still work. Synthetic hole DH-23-001.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loggedVeinAttitude, loggedMeanUsable } from "../src/lib/veinOrientations.js";

const I = [{ holeId: "DH-23-001", from: 100, to: 102 }];
const at = (dip, azimuth) => ({ hole_id: "DH-23-001", depth: 101, value: "Vein", dip, azimuth });

test("three orthogonal readings are no usable mean; a coherent set and a single reading are", () => {
  const ortho = loggedVeinAttitude(I, [at(0, 0), at(90, 0), at(90, 90)]);
  assert.equal(ortho.n, 3);
  assert.equal(loggedMeanUsable(ortho), false);
  assert.equal(loggedMeanUsable(loggedVeinAttitude(I, [at(60, 90), at(62, 92), at(58, 88)])), true);
  assert.equal(loggedMeanUsable(loggedVeinAttitude(I, [at(60, 90)])), true);
  assert.equal(loggedMeanUsable({ n: 0 }), false);
  assert.equal(loggedMeanUsable({ n: 2, meanDip: 40, meanDipDir: 10, alpha95: NaN, noPreferred: false }), false);
});

test("wired: the vein run offers the logs as the fallback only when their mean is usable, and says so when not", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /loggedUsable = loggedMeanUsable\(logged\);[^\n]*\n\s*const fromLogs = loggedUsable \?/);
  assert.match(src, /e\?\.attitude && logged\?\.n && !loggedUsable \?/);
  assert.match(src, /let logged = null, loggedUsable = false;/); // declared outside the try: the catch reads it
});
