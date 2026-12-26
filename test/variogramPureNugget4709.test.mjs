// TASKS.csv #4709 — pure-nugget data have no range: every range draws the same flat curve. The fit says so (range null) instead of
// reporting the first step of its search (0.3 m) as a distance. Made-up data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { experimentalVariogram, fitVariogramModel, variogramModelValue, directionRow, longestDirection, variogramStationarity } from "../src/lib/variogram.js";
import { planVariogram } from "../src/lib/planKriging.js";

// 160 pairs 1,000 m apart, grades 1 and 3, the two 10-40 m from each other
const isolated = (scale = 1) => Array.from({ length: 160 }, (_, i) => [{ x: i * 1000, y: 0, z: 0, value: 1, hole_id: `A${i}` }, { x: i * 1000 + scale * 10 * (1 + (i % 4)), y: 0, z: 0, value: 3, hole_id: `B${i}` }]).flat();
const bins = (gammas, lag = 10) => gammas.map((gamma, k) => ({ lag: lag * (k + 1), h: lag * (k + 1), gamma, nPairs: 40 }));

test("a flat variogram has no range, whichever model is asked for", () => {
  for (const scale of [1, 2]) {
    const vg = experimentalVariogram(isolated(scale), { lagDistance: 10 * scale, nLags: 4 });
    assert.ok(vg.bins.every((b) => b.gamma === 2 && b.nPairs === 40), "the fixture");
    for (const model of ["spherical", "exponential", "gaussian"]) {
      const fit = fitVariogramModel(vg.bins, { model });
      assert.equal(fit.range, null, `${model} ×${scale}: ${fit.range}`);
      assert.equal(fit.pureNugget, true);
      assert.deepEqual([fit.nugget, fit.sill, fit.nuggetRatio], [2, 2, 1]);
      assert.equal(variogramModelValue(25, fit), 2, "still drawn, flat at the sill");
      assert.equal(variogramStationarity(vg, fit).rangeBeyond, false);
    }
  }
  assert.equal(fitVariogramModel(bins([3, 2.5, 2, 1.5])).range, null, "a falling variogram gives the range nothing to hold on to");
});

test("nothing downstream is offered a distance", () => {
  const row = directionRow(isolated(), { lagDistance: 10, nLags: 4 }, { azimuth: 90, dip: 0 });
  assert.equal(row.range, null);
  assert.equal(longestDirection([row]), null);
});

test("a structured variogram fits as before", () => {
  const sph = (h) => 0.5 + 1.5 * (h >= 60 ? 1 : 1.5 * (h / 60) - 0.5 * (h / 60) ** 3);
  const fit = fitVariogramModel(bins([10, 20, 30, 40, 50, 60, 70, 80].map(sph)));
  assert.ok(Math.abs(fit.range - 60) < 1 && Math.abs(fit.nugget - 0.5) < 0.05 && Math.abs(fit.sill - 2) < 0.05, `${fit.range} ${fit.nugget} ${fit.sill}`);
  assert.equal(fit.pureNugget, undefined);
});

test("the callers say pure nugget, not too few pairs", () => {
  const points = isolated().map((p, i) => ({ x: p.x, y: p.y, hole_id: p.hole_id, gt: i % 2 ? 3 : 1 }));
  const plan = planVariogram(points, "gt", 20);
  assert.equal(plan.fit, null, "the long section and grade-thickness grids fall back to inverse distance");
  const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(src("lib/estimation.js"), /these composites give no range \(too few pairs, or pure nugget\)/);
  const m = src("components/VariogramModal.jsx");
  assert.match(m, /fit\.pureNugget \? tr\("pure nugget"\)/);
  assert.match(m, /result\.fit\.range > 0 && result\.fit\.range < plot\.xMax/);
  assert.match(m, /const sendable = !!result && !stale && result\.fit && result\.fit\.range > 0 && result\.transform === "none";/);
});
