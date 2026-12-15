// TASKS.csv #4983 — a 40,000-reading line is placed and thinned without crashing or hanging
import test from "node:test";
import assert from "node:assert/strict";
import { lineIn3d, build3dRequest, suggest3d } from "../src/lib/dcip3d.js";
import { selectArrayReadings } from "../src/lib/dcipArray.js";

const N = 40000;
const readings = Array.from({ length: N }, (_, i) => [i, i + 1, i + 2, i + 3]);
const entry = { readings, rho: readings.map(() => 100), ip: null, line: { x0: "0", y0: "0", x1: "100", y1: "0", ground: "100" } };

test("#4983 place, suggest, and thin every 2nd current position", { timeout: 60000 }, () => {
  const t = Date.now();
  const l = lineIn3d(entry, null);
  assert.ok(l.ok);
  suggest3d([l]);
  assert.equal(build3dRequest([l], null, { core: 10, depth: 50, pct: 2, step: 2 }).rho.length, N / 2);
  assert.ok(Date.now() - t < 15000, `${Date.now() - t} ms`); // it took about a minute
});
test("#4983 the electrode-array selection too", () => {
  const rows = readings.map((r) => [r[0], 0, 0, r[1], 0, 0, r[2], 0, 0, r[3], 0, 0]);
  const t = Date.now();
  const s = selectArrayReadings({ readings: rows, rho: rows.map(() => 1) }, { step: 2 });
  assert.deepEqual([s.currentPairs, s.keptPairs, s.idx.length], [N, N / 2, N / 2]);
  assert.ok(Date.now() - t < 15000, `${Date.now() - t} ms`);
});
