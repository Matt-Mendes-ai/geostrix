// TASKS.csv #5315 (numbers review, finding 3) — MLS (linear) promises to return a grade that is linear in x, y, z exactly. Its singularity test
// was made on weights of length / distance², tiny at distance, so a good system read as singular and the block quietly became inverse distance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { trendBasis, trendSearchScales } from "../src/lib/trend.js";

// six vertical holes on a grid S apart, five 2 m samples each; the grade is exactly linear
function field(S) {
  const pts = [];
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [2, 1]]) for (let k = 0; k < 5; k++) pts.push({ hole_id: `${i}_${j}`, x: i * S + 13, y: j * S * 1.1, z: -k * S * 0.05, length: 2 });
  const f = (q) => 5 + (3 * q.x) / S + (2 * q.y) / S - (4 * q.z) / S;
  pts.forEach((p) => (p.value = f(p)));
  return { pts, f };
}
function check(S, trend) {
  const { pts, f } = field(S);
  const t = trend && { dip: 80, dipAzimuth: 90, pitch: 10, ratios: trend };
  const r = estimateBlockModel(pts, {
    method: "mls1", maxSamples: 30, ...(t ? { trend: { basis: trendBasis(t), scales: trendSearchScales(t) } } : {}),
    bounds: { xmin: 0.2 * S, xmax: 1.8 * S, ymin: 0.1 * S, ymax: S, zmin: -0.2 * S, zmax: 0 }, cellSize: { dx: S * 0.1, dy: S * 0.1, dz: S * 0.1 },
  });
  assert.ok(r.cells.length > 100, "the blocks were estimated");
  const worst = r.cells.reduce((w, c) => Math.max(w, Math.abs(c.value - f(c))), 0);
  assert.ok(worst < 1e-6, `${S} m${trend ? " with a trend" : ""}: worst block off by ${worst} g/t, fits ${JSON.stringify(r.mlsCounts)}`);
  assert.equal(r.mlsCounts.idw, 0, `${S} m: no block falls back to inverse distance`);
  assert.equal(r.mlsCounts.reduced, 0, `${S} m: every block is a full 3D fit`);
}

test("a linear field comes back exactly at 2,000 m hole spacing", () => check(2000));
test("a linear field comes back exactly at 300 m with a 5:2:1 trend", () => check(300, { max: 5, int: 2, min: 1 }));
test("and at 50 m, 400 m and 1,000 m, with and without the trend", () => {
  for (const S of [50, 400, 1000]) { check(S); check(S, { max: 5, int: 2, min: 1 }); }
});
