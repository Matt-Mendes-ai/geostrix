// TASKS.csv #5008 (Codex audit 33, GS-355) — when a well-defined oriented-core attitude wins over the plane fitted to the intercept midpoints
// (#1575), the walls were rebuilt with dip / dipDir and no attitudeSource, so vein.js stamped "user-supplied" into the result's metadata while
// the notice said the core won. The rebuild now passes a core-override source naming the count, the angle and the original fit, and the
// metadata keeps them as coreOverride. Synthetic intercepts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildVeinModel } from "../src/lib/vein.js";
import { coreOverrideSource } from "../src/lib/veinOrientations.js";

test("the override's source names the measurements, the angle and the fit it replaced, and vein.js keeps it", () => {
  const win = { dip: 81, dipDir: 228, n: 12, alpha95: 6.4, angle: 77.6 };
  const s = coreOverrideSource(win, { dip: 4.2, dipDir: 255.5 });
  assert.equal(s, "oriented-core override: mean of 12 measurement(s), 78° from the midpoint fit 4° / 256°");
  const hole = (id, x, z) => ({ holeId: id, hw: { x, y: 0, z: z + 1 }, fw: { x, y: 0, z: z - 1 }, downholeLength: 2 });
  const used = [hole("DH-23-001", 0, -50), hole("DH-23-002", 40, -52), hole("DH-23-003", 0, -48), hole("DH-23-004", 40, -50)].map((h, i) => ({ ...h, hw: { ...h.hw, y: i < 2 ? 0 : 40 }, fw: { ...h.fw, y: i < 2 ? 0 : 40 } }));
  const m = buildVeinModel(used, { dip: win.dip, dipDir: win.dipDir, attitudeSource: s });
  assert.equal(m.plane.attitudeSource, s);
  assert.notEqual(m.plane.attitudeSource, "user-supplied");
});

test("wired: the rebuild passes the override source and the metadata records it", () => {
  const m = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(m, /if \(coreWins\) model = buildVeinModel\(list, \{[^}]*dip: coreWins\.dip, dipDir: coreWins\.dipDir, attitudeSource: coreOverrideSource\(coreWins, fitted0, logged\.types\.join\(", "\)\) \}\);/);
  assert.match(m, /\.\.\.\(coreWins \? \{ coreOverride: \{ measurements: coreWins\.n, angleDeg: coreWins\.angle, alpha95: coreWins\.alpha95, fittedDip: fitted0\.dip, fittedDipDir: fitted0\.dipDir \} \} : \{\}\)/);
});
