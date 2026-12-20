// TASKS.csv #5269 (study #5266) — the fold trend's azimuths were rounded to 0.1° and then put back in 0-360 by adding and removing 360,
// which brings back float noise: the trend's name, the Model settings list and the runs' labels read "axis 5.5° → 14.800000000000011°".
// Now they are rounded last. Made-up attitudes only.
import test from "node:test";
import assert from "node:assert/strict";
import { foldAxis, foldTrend } from "../src/lib/foldTrend.js";

const short = (v) => Number.isFinite(v) && String(v).replace(/^-/, "").length <= 5; // at most "359.9"

test("the trend's azimuths have no float noise, in its name and its numbers", () => {
  for (const trend of [14.8, 0.3, 104.8, 359.94, 359.96, 200.1]) {
    for (const [axialDip, side] of [[90, 1], [48, -1], [60, 1]]) {
      const t = foldTrend({ trend, plunge: 5.5 }, { axialDip, side });
      for (const v of [t.dipAzimuth, t.fold.axisTrend]) assert.ok(short(v) && v >= 0 && v < 360, `${trend}, ${axialDip}: ${v}`);
      assert.doesNotMatch(t.name, /\d\.\d{2,}/, t.name);
    }
  }
  assert.match(foldTrend({ trend: 14.8, plunge: 5.5 }).name, /axis 5\.5° → 14\.8°/);
  assert.equal(foldTrend({ trend: 359.96, plunge: 2 }).fold.axisTrend, 0, "359.96 reads 0, never 360");
});

test("the axis from a girdle has no float noise either", () => {
  // poles of a cylindrical fold whose axis plunges 6 towards 015, turned so its trend lands just past a round tenth
  const a = [Math.sin(14.8 * Math.PI / 180) * Math.cos(6 * Math.PI / 180), Math.cos(14.8 * Math.PI / 180) * Math.cos(6 * Math.PI / 180), -Math.sin(6 * Math.PI / 180)];
  const h = [Math.cos(14.8 * Math.PI / 180), -Math.sin(14.8 * Math.PI / 180), 0];
  const w = [a[1] * h[2] - a[2] * h[1], a[2] * h[0] - a[0] * h[2], a[0] * h[1] - a[1] * h[0]];
  const planes = [];
  for (let t = -60; t <= 60; t += 5) {
    let n = [0, 1, 2].map((i) => Math.cos(t * Math.PI / 180) * w[i] + Math.sin(t * Math.PI / 180) * h[i]);
    if (n[2] < 0) n = n.map((v) => -v);
    planes.push({ dip: Math.acos(n[2]) * 180 / Math.PI, dipDir: ((Math.atan2(n[0], n[1]) * 180) / Math.PI + 360) % 360 });
  }
  const ax = foldAxis(planes);
  assert.ok(short(ax.trend) && short(ax.plunge), JSON.stringify(ax));
  assert.ok(Math.abs(ax.trend - 14.8) < 0.15 && Math.abs(ax.plunge - 6) < 0.15, JSON.stringify(ax));
});
