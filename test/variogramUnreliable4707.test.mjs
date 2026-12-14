// TASKS.csv #4707 — a direction with no reliable lag (every bin rests on under 5 hole pairs or 30 pairs) is not evidence: it cannot
// be the longest well-fitted range, feed a trend, or count as a reliable distance. Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { experimentalVariogram, fitVariogramModel, variogramStationarity, directionRow, longestDirection, wellFittedDirections } from "../src/lib/variogram.js";

// vertical holes, `per` samples each 10 m apart: a running mean of seeded noise (correlated over about 40 m), the same in every hole
const noise = (() => { let s = 7; return Array.from({ length: 60 }, () => (s = (s * 16807) % 2147483647) / 2147483647); })();
const holes = (xy, per = 45) => xy.flatMap(([x, y], h) => Array.from({ length: per }, (_, i) => ({ x, y, z: 10 * i, value: (noise[i] + noise[i + 1] + noise[i + 2] + noise[i + 3]) / 4 + (h % 2) * 0.01, hole_id: `H${h}` })));
const opts = { lagDistance: 10, nLags: 8, holeMode: "between" };
const vertical = { azimuth: 0, dip: 90 };

test("two holes: no bin is reliable, so the direction is not picked and no distance is called reliable", () => {
  const pts = holes([[0, 0], [2, 0]]);
  const vg = experimentalVariogram(pts, { ...opts, direction: { ...vertical, angleTol: 22.5, bandwidth: null } });
  assert.ok(vg.bins.every((b) => !b.reliable && b.holePairs <= 1) && vg.maxReliableLag === 0, "the fixture");
  assert.ok(vg.bins.some((b) => b.nPairs >= 30), "plenty of composite pairs all the same");
  const row = directionRow(pts, opts, vertical);
  assert.ok(row.range > 0 && row.rSquared >= 0.5, "the exploratory fit stays in the table");
  assert.equal(longestDirection([row]), null);
  assert.deepEqual(wellFittedDirections([row]), []);
  const st = variogramStationarity(vg, fitVariogramModel(vg.bins));
  assert.deepEqual([st.reliableLagM, st.noSill, st.rangeBeyond], [null, false, false]);
});

test("five holes, ten hole pairs a lag: the direction is read as before", () => {
  const pts = holes([[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]]);
  const vg = experimentalVariogram(pts, { ...opts, direction: { ...vertical, angleTol: 22.5, bandwidth: null } });
  assert.ok(vg.maxReliableLag === 80 && vg.bins.every((b) => b.reliable && b.holePairs === 10), "the fixture");
  const row = directionRow(pts, opts, vertical);
  assert.equal(longestDirection([row]), row);
  assert.ok(variogramStationarity(vg, fitVariogramModel(vg.bins)).reliableLagM > 70);
});

test("the diagnostics use the bins' own reliability, not the pair count alone", () => {
  const bin = (lag, reliable) => ({ lag, h: lag, gamma: 1, nPairs: 500, reliable });
  const st = variogramStationarity({ variance: 1, maxReliableLag: 40, bins: [bin(10, false), bin(20, true), bin(30, true), bin(40, true), bin(50, false)] }, { range: 45 });
  assert.equal(st.reliableLagM, 40);
  assert.equal(st.rangeBeyond, true);
});
