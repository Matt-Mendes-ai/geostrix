// TASKS.csv #4963 — Grade estimation's cross-validation: each hole's composites estimated from the OTHER holes with the run's own settings (search,
// method, variogram, trend, domains), so a user can compare two variograms, or kriging against IDW, with a number: mean error, RMSE and the
// correlation of estimate against actual. A hole is left out whole, so its own composites (a metre away) never predict it. Capped on big data
// (a stable sample of holes and composites, the same whatever the file order, said as "n of total"). Synthetic holes (DH-23-nnn).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crossValidate, CROSSVAL_MAX_POINTS, CROSSVAL_MAX_GROUPS } from "../src/lib/estimation.js";

// vertical holes on a 50 m grid, a composite every 2 m; value = f(x, y, z)
const holes = (nx, ny, f, { step = 50, depth = 20, jitter = 0 } = {}) => {
  const pts = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const id = `DH-23-${String(i * ny + j + 1).padStart(3, "0")}`;
    for (let z = 0; z > -depth; z -= 2) { const x = i * step + jitter * ((i * 7 + j * 13) % 11), y = j * step + jitter * ((i * 5 + j * 3) % 9); /* jitter: no equidistant ties (the search takes ties in file order) */ pts.push({ hole_id: id, x, y, z, value: f(x, y, z, i, j), length: 2, from: -z, to: -z + 2 }); }
  }
  return pts;
};
const base = { method: "idw2", searchRadius: 200, minSamples: 1, maxSamples: 16, cellSize: { dx: 10, dy: 10, dz: 5 } };

test("a smooth field: each hole estimated from the others, metrics from the pairs", () => {
  const pts = holes(5, 5, (x, y) => 1 + x / 100 + y / 200);
  const r = crossValidate(pts, base);
  assert.equal(r.holes, 25); assert.equal(r.totalHoles, 25); assert.equal(r.capped, false);
  assert.equal(r.n + r.skipped, pts.length); assert.equal(r.n, pts.length);
  let se = 0, me = 0;
  for (let k = 0; k < r.n; k++) { const e = r.estimate[k] - r.actual[k]; se += e * e; me += e; }
  assert.ok(Math.abs(r.rmse - Math.sqrt(se / r.n)) < 1e-12);
  assert.ok(Math.abs(r.meanError - me / r.n) < 1e-12);
  assert.ok(r.correlation > 0.9, `r ${r.correlation}`);
  assert.equal(r.holeIds.length, r.n); assert.equal(r.xyz.length, 3 * r.n);
});

test("a hole never predicts itself: unrelated hole values are not reproduced", () => {
  const pts = holes(4, 4, (x, y, z, i, j) => [7, 41, 13, 59, 3, 67, 29, 11, 53, 19, 71, 5, 37, 61, 23, 47][i * 4 + j]); // its own constant per hole, no spatial pattern
  const r = crossValidate(pts, base);
  for (let k = 0; k < r.n; k++) assert.notEqual(r.estimate[k], r.actual[k], `composite ${k} of ${r.holeIds[k]} reproduced its own value`);
  assert.ok(r.rmse > 5);
});

test("the cap: a stable sample of holes and composites, the same whatever the order", () => {
  const pts = holes(18, 18, (x, y) => Math.sin(x / 90) + Math.cos(y / 70), { jitter: 0.37 }); // 324 holes, 3,240 composites
  const r = crossValidate(pts, base);
  assert.equal(r.capped, true); assert.equal(r.totalHoles, 324); assert.equal(r.totalPoints, pts.length);
  assert.ok(r.holes <= CROSSVAL_MAX_GROUPS && r.n + r.skipped <= CROSSVAL_MAX_POINTS, `${r.holes} holes, ${r.n + r.skipped} composites`);
  const shuffled = [...pts].sort((a, b) => (a.hole_id < b.hole_id ? 1 : -1) || a.z - b.z);
  const s = crossValidate(shuffled, base);
  const key = (q) => [...q.holeIds.keys()].map((k) => `${q.holeIds[k]}|${q.xyz[3 * k + 2]}|${q.estimate[k].toFixed(9)}`).sort().join(";");
  assert.equal(key(s), key(r));
  assert.ok(Math.abs(s.rmse - r.rmse) < 1e-12);
});

test("two variograms give two scores (kriging), and points with no hole are each left out alone", () => {
  const pts = holes(5, 5, (x, y, z) => Math.sin(x / 60) * 3 + z / 20);
  const a = crossValidate(pts, { ...base, method: "ok", variogram: { model: "spherical", nugget: 0, sill: 4, range: 150 } });
  const b = crossValidate(pts, { ...base, method: "ok", variogram: { model: "spherical", nugget: 3.5, sill: 4, range: 20 } });
  assert.ok(a.n > 0 && b.n > 0);
  assert.notEqual(a.rmse.toFixed(6), b.rmse.toFixed(6));
  const loose = pts.filter((p) => p.z === 0).map(({ hole_id, ...p }) => p); // one point per site, no hole id
  const c = crossValidate(loose, base);
  assert.equal(c.totalHoles, loose.length); assert.equal(c.n, loose.length);
});

test("wired: the estimation worker and its client run it (kind \"crossval\")", () => {
  const w = readFileSync(new URL("../src/lib/estimation.worker.js", import.meta.url), "utf8");
  assert.match(w, /kind === "crossval"/); assert.match(w, /crossValidate\(points/);
  const c = readFileSync(new URL("../src/lib/estimationClient.js", import.meta.url), "utf8");
  assert.match(c, /kind === "crossval" \? m\.crossValidate/);
});

test("the CSV rows and the stats a log run is re-scored with, and the dialog shows the check on the run's own points and settings", async () => {
  const { crossValRows, crossValStats } = await import("../src/lib/crossValRows.js");
  const s = crossValStats([1, 2, 3, 4], [2, 2, 4, 4]);
  assert.equal(s.n, 4); assert.equal(s.meanError, 0.5); assert.equal(s.rmse, Math.sqrt(0.5)); assert.equal(s.mae, 0.5);
  assert.ok(Math.abs(s.correlation - 0.8944271909999159) < 1e-12);
  assert.equal(crossValStats([1, 1], [2, 2]).correlation, null);
  const r = crossValidate(holes(3, 3, (x) => x / 10), base);
  const rows = crossValRows(r, { symbol: "Au" });
  assert.equal(rows.length, r.n);
  assert.deepEqual(Object.keys(rows[0]), ["hole_id", "x", "y", "z", "Au_actual", "Au_estimate", "error", "Au_other_holes_average", "hole_composites", "hole_rmse", "hole_average_rmse", "hole_squared_error_pct"]);
  assert.equal(rows[0].error, rows[0].Au_estimate - rows[0].Au_actual);
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const cvRun = \{ points: estPts, opts: \{ \.\.\.baseOpts,/);
  assert.match(m, /<GradeEstimationCrossVal [^\n]*run=\{result\.cvRun\} params=/);
  const c = readFileSync(new URL("../src/components/GradeEstimationCrossVal.jsx", import.meta.url), "utf8");
  assert.match(c, /runEstimation\("crossval", run\.points, canRefit && refit \? \{ \.\.\.run\.opts, refitVariogram: true \} : run\.opts/);
});

test("the line never reads -0, and the CSV header's unit goes through gradeUnitLabel", async () => {
  const { sigText: sig } = await import("../src/lib/crossValRows.js");
  const c = readFileSync(new URL("../src/components/GradeEstimationCrossVal.jsx", import.meta.url), "utf8");
  assert.match(c, /sigText as sig \} from "\.\.\/lib\/crossValRows\.js"/); // #5987: shared with the line kept on the model
  assert.equal(sig(-1e-9), "0");
  assert.equal(sig(-0.0123), (-0.0123).toLocaleString());
  assert.match(c, /Element: \$\{symbol\} \(\$\{gradeUnitLabel\(symbol, unit\)\}\)/);
});

test("#5779: the hole-out errors and the plot's corners carry the unit; the swath legend names the method in words", () => {
  const cv = readFileSync(new URL("../src/components/GradeEstimationCrossVal.jsx", import.meta.url), "utf8"), chk = readFileSync(new URL("../src/components/EstimateCheck.jsx", import.meta.url), "utf8");
  assert.match(cv, /s2\(withU\(sig\(r\.rmse\)\)\)/);
  assert.match(cv, /s2\(withU\(sig\(r\.meanError\)\)\)/);
  assert.match(cv, /ends = \[sig\(lo\), withU\(sig\(hi\)\)\]/);
  assert.match(chk, /tr\("estimate: \{method\}", \{ method: tr\(ESTIMATION_METHODS\.find/); // not "estimate (ok)"
});
