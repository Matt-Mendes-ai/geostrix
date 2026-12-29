// TASKS.csv #5481 (Codex geostatistics review GS-02 / GS-03) — the hole-out check says how many holes it SCORED (it counted a hole none of whose composites got
// an estimate), its CSV lets both RMSEs be worked out again from its rows, and carries the run's settings and what the variogram was fitted on. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crossValidate } from "../src/lib/estimation.js";
import { crossValRows, crossValSettings, crossValStats } from "../src/lib/crossValRows.js";

const at = (hole, x, z, value, more = {}) => ({ hole_id: `DH-23-00${hole}`, x, y: 0, z, value, length: 2, ...more });
const opts = { method: "idw2", searchRadius: 100, minSamples: 1, maxSamples: 16, minHoles: 1, cellSize: { dx: 10, dy: 10, dz: 5 } };
const pts = [at(1, 0, 0, 1), at(1, 0, -2, 3), at(2, 50, 0, 5), at(3, 90, 0, 9), at(4, 9000, 0, 40), at(4, 9000, -2, 44)]; // hole 4 is out of the search's reach
const rmse = (rows, col) => Math.sqrt(rows.reduce((t, r) => t + (r[col] - r.Au_actual) ** 2, 0) / rows.length);

test("#5481 a hole with no estimate at any composite is not counted as scored", () => {
  const r = crossValidate(pts, opts);
  assert.deepEqual([r.holes, r.holesScored, r.holesNoEstimate, r.n, r.skipped], [4, 3, 1, 4, 2]);
  const none = crossValidate(pts, { ...opts, searchRadius: 1 });
  assert.deepEqual([none.holesScored, none.holesNoEstimate, none.n], [0, 4, 0]);
  const loose = crossValidate(pts.map(({ hole_id: _h, ...p }) => p), { ...opts, searchRadius: 60 }); // points with no hole: each its own
  assert.equal(loose.holesScored, loose.n);
});

test("#5481 both RMSEs come back from the CSV's rows, a log10 run's in data units", () => {
  const r = crossValidate(pts, opts), rows = crossValRows(r, { symbol: "Au" });
  assert.deepEqual(Object.keys(rows[0]), ["hole_id", "x", "y", "z", "Au_actual", "Au_estimate", "error", "Au_other_holes_average", "hole_composites", "hole_rmse", "hole_average_rmse", "hole_squared_error_pct"]);
  assert.ok(Math.abs(rmse(rows, "Au_estimate") - r.rmse) < 1e-12);
  assert.ok(Math.abs(rmse(rows, "Au_other_holes_average") - crossValStats(r.actual, r.average).rmse) < 1e-12);
  assert.equal(rows.find((q) => q.hole_id === "DH-23-002").Au_other_holes_average, (1 + 3 + 9 + 40 + 44) / 5);
  const lg = crossValidate([at(1, 0, 0, 0), at(2, 50, 0, 1), at(3, 90, 0, 2)], { ...opts, log10: true });
  for (const a of [lg.actual, lg.estimate]) for (let i = 0; i < a.length; i++) a[i] = 10 ** a[i]; // as the dialog does before it writes
  assert.deepEqual(crossValRows(lg, { symbol: "Au" }).map((q) => [+q.Au_actual.toFixed(9), +q.Au_other_holes_average.toFixed(9)]).sort((x, y) => x[0] - y[0]), [[1, 55], [10, 50.5], [100, 5.5]]);
});

test("#5481 the domain logged and the domain the estimate used, only when the composites have one", () => {
  const d = [at(1, 0, 0, 2, { domain: "vein" }), at(2, 50, 0, 4, { domain: "vein" }), at(5, 1050, 0, 300, { domain: "host" }), at(6, 1055, 0, 7, { domain: "vein" }), at(7, 1100, 0, 200)];
  const pick = (o) => Object.fromEntries(crossValRows(crossValidate(d, { ...opts, searchRadius: 5000, ...o }), { symbol: "Au" }).map((q) => [q.hole_id.slice(-1), [q.domain_logged, q.domain_used]]));
  const on = pick({ restrictToDomain: true });
  assert.deepEqual(on[6], ["vein", "host"]); // logged vein, but its nearest composite in another hole is host
  assert.deepEqual(on[1], ["vein", "vein"]);
  assert.deepEqual(pick({})[1], ["vein", ""], "the search mixes domains: none is 'used'");
});

test("#5481 the run's settings: search, weighting, transform, and what the variogram was fitted on", () => {
  const base = { ...opts, searchRadius: 150, minSamples: 4, maxSamples: 16, minHoles: 2 }, text = (o, p) => crossValSettings({ opts: { ...base, ...o } }, p).join("\n");
  const idw = text({}, { compositeLengthM: 2, capValue: 30, unit: "ppm" });
  assert.match(idw, /Search: radius 150 m, 4 to 16 composites, at least 2 hole\(s\), at most 8 per hole/); // 16 / 2 holes
  assert.match(idw, /Composites: 2 m, capped at 30 ppm/);
  assert.match(idw, /Weighting: inverse distance squared, each composite by its length and coverage/);
  assert.match(idw, /Transform: none/); assert.doesNotMatch(idw, /Variogram/);
  assert.match(text({ log10: true }), /Transform: log10, back in data units/);
  assert.match(text({ restrictToDomain: true, noCodeAsDomain: true }), /only composites of the nearest composite's domain \(no code: a domain of its own\)/);
  assert.match(text({ highGrade: { min: 20, radiusM: 75 } }, { unit: "ppm" }), /composites at or above 20 ppm within 75 m/);
  assert.match(text({}, { searchTrend: { name: "Reef", dip: 60, dipAzimuth: 90, pitch: 0, ratios: { max: 4, int: 4, min: 1 }, ellipsoidM: [150, 150, 38] } }), /ellipsoid 150 x 150 x 38 m, dip 60 towards 90, pitch 0/);
  const vg = { model: "spherical", nugget: 0.5, sill: 4, range: 120 };
  const fit = text({ method: "ok", variogram: { ...vg, fitted: true }, drift: "z" });
  assert.match(fit, /Variogram: spherical, nugget 0\.5, sill 4, range 120 m\. It was fitted once on every hole, the left-out one's composites too, so the error can read slightly low\./);
  assert.match(fit, /Weighting: ordinary kriging/); assert.match(fit, /Drift: z, refitted without the left-out hole/);
  assert.match(text({ method: "ok", variogram: { ...vg, fitted: false } }), /range 120 m\. It was entered, not fitted by the check\./);
});

test("#5481 wired: the screen counts the scored holes and the CSV carries the settings", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), c = read("components/GradeEstimationCrossVal.jsx");
  assert.match(c, /h: r\.holesScored/); assert.match(c, /r\.holesNoEstimate > 0/); assert.match(c, /crossValSettings\(state\.refitted \? .*, params, r\.keptFit, r\)/);
  assert.match(read("components/GradeEstimationModal.jsx"), /<GradeEstimationCrossVal [^\n]*run=\{result\.cvRun\} params=\{result\.params\}/);
  assert.match(read("help/pages/modelling.js"), /variogram is the run's, fitted with the left-out hole in it/);
});
