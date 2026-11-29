// TASKS.csv #4108 (Results are right; side 1: Targeting + Maps) — reference tests: each number a tool gives is checked against a KNOWN ANSWER (a hand calculation or a synthetic truth), synthetic data
// only. Planned-hole geometry, the rig export (lat / lon, grid convergence, true / magnetic azimuth), the evidence overlay (membership, fuzzy operators, weights of evidence), gridding positions, the
// potential-field filters on analytic anomalies, terrain slope / aspect / elevation, the georeferencing affine, the node-grid area and the hole pattern. A check that finds a real defect is written
// `todo` with the finding's number (it runs and says so, without failing CI) and becomes a plain test when the defect is fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { solveOrientationToTarget, solveWithDeviation, solveCollarForTarget, missDistanceToTarget } from "../src/lib/holePlanning.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";
import { rigRows } from "../src/lib/rigExport.js";
import { membership, fuzzyCombine, weights, posterior, distanceEvidence } from "../src/lib/evidence.js";
import { gridSamples } from "../src/lib/sampleGrid.js";
import { applyGridFilter } from "../src/lib/gridFilters.js";
import { terrainDerivativeValues } from "../src/lib/hillshade.js";
import { terrainGroundAt } from "../src/lib/viewer/geomath.js";
import { fitAffine, forwardMap, residuals } from "../src/lib/georef.js";
import { nodeGridAreaBbox } from "../src/lib/rasterRows.js";
import { holePattern } from "../src/lib/plannedPattern.js";
import { naturalNeighbourGrid } from "../src/lib/naturalNeighbour.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} got ${a}, expected ${b} (+-${tol})`);
const deg = (r) => (r * 180) / Math.PI;

// ============================ planned-hole geometry ============================
test("planned hole: azimuth / dip / length to a target are the hand-calculated ones, in every compass quadrant", () => {
  const c = { x: 0, y: 0, z: 0 };
  const s = solveOrientationToTarget(c, { x: 100, y: 100, z: -100 });
  near(s.azimuth, 45, 1e-9); near(s.dip, -deg(Math.atan(100 / Math.hypot(100, 100))), 1e-9); near(s.length, 100 * Math.sqrt(3), 1e-9); near(s.horizontal, 100 * Math.SQRT2, 1e-9); near(s.vertical, 100, 1e-9);
  for (const [t, az] of [[{ x: 0, y: 100, z: 0 }, 0], [{ x: 100, y: 0, z: 0 }, 90], [{ x: 0, y: -100, z: -100 }, 180], [{ x: -100, y: 0, z: 0 }, 270], [{ x: -100, y: -100, z: -50 }, 225], [{ x: -100, y: 100, z: -50 }, 315]])
    near(solveOrientationToTarget(c, t).azimuth, az, 1e-9, `to ${JSON.stringify(t)}`);
  assert.equal(solveOrientationToTarget(c, { x: 0, y: 0, z: -50 }).dip, -90); assert.equal(solveOrientationToTarget(c, { x: 0, y: 0, z: 50 }).dip, 90);
  assert.equal(solveOrientationToTarget(c, c), null);
});

test("planned hole: the straight trace ends where azimuth, dip and length put it; lift flattens and drift turns clockwise by the integral", () => {
  const h = { x: 1000, y: 2000, z: 300, azimuth: 90, dip: -60, length: 100 };
  let toe = plannedTrace(h).at(-1);
  near(toe.x, 1000 + 100 * Math.cos(Math.PI / 3), 1e-6); near(toe.y, 2000, 1e-6); near(toe.z, 300 - 100 * Math.sin(Math.PI / 3), 1e-6);
  // lift 2 deg / 100 m: dip(md) = -(60 - 0.02 md) deg; the toe is the integral of the direction cosines (a fine midpoint sum is the truth)
  let E = 0, Z = 0; const n = 200000;
  for (let i = 0; i < n; i++) { const th = ((60 - 0.02 * ((i + 0.5) * 100) / n * n / n * (n / n)) * Math.PI) / 180; void th; }
  for (let i = 0; i < n; i++) { const m = ((i + 0.5) * 100) / n, th = ((60 - 0.02 * m) * Math.PI) / 180; E += (Math.cos(th) * 100) / n; Z += (Math.sin(th) * 100) / n; }
  toe = plannedTrace({ ...h, lift: 2 }).at(-1);
  near(toe.x, 1000 + E, 0.01, "lift toe E"); near(toe.z, 300 - Z, 0.01, "lift toe Z"); assert.ok(toe.z > plannedTrace(h).at(-1).z, "a flattening hole ends higher");
  // drift 3 deg / 100 m on a north-going -45 deg hole turns the azimuth clockwise: the toe moves east
  const d = plannedTrace({ x: 0, y: 0, z: 0, azimuth: 0, dip: -45, length: 100, drift: 3 }).at(-1);
  assert.ok(d.x > 0 && d.y < 100 * Math.cos(Math.PI / 4), "clockwise drift moves the toe east of the straight line");
  let Ed = 0, Nd = 0; for (let i = 0; i < n; i++) { const m = ((i + 0.5) * 100) / n, az = (0.03 * m * Math.PI) / 180; Ed += ((Math.cos(Math.PI / 4) * Math.sin(az)) * 100) / n; Nd += ((Math.cos(Math.PI / 4) * Math.cos(az)) * 100) / n; }
  near(d.x, Ed, 0.01, "drift toe E"); near(d.y, Nd, 0.01, "drift toe N");
});

test("planned hole: the aim-off solver hits the target through lift and drift; the collar solver walks the line up to the ground; the miss distance is the perpendicular one", () => {
  const target = { x: 100, y: 200, z: -150 }, sd = solveWithDeviation({ x: 0, y: 0, z: 0 }, target, { lift: 2, drift: 1.5 });
  assert.ok(sd.miss < 0.05, `miss ${sd.miss}`);
  const trace = plannedTrace({ x: 0, y: 0, z: 0, azimuth: sd.azimuth, dip: sd.dip, length: sd.length * 1.1, lift: 2, drift: 1.5 });
  near(missDistanceToTarget(trace, target).distance, 0, 0.05);
  const L = 200 / Math.sin(Math.PI / 3), c = solveCollarForTarget({ x: 1000, y: 2000, z: 100 }, 90, -60, { surfaceZ: 300 });
  near(c.length, L, 1e-6); near(c.x, 1000 - L * Math.cos(Math.PI / 3), 1e-6); near(c.y, 2000, 1e-9); near(c.z, 300, 1e-9);
  const line = [{ md: 0, x: 0, y: 0, z: 0 }, { md: 100, x: 100, y: 0, z: 0 }], m = missDistanceToTarget(line, { x: 40, y: 30, z: 40 });
  near(m.distance, 50, 1e-9); near(m.md, 40, 1e-9);
  // on a slope the collar sits on the terrain: ground z = 300 + 0.1 (x - 884.53...) is found by iteration
  const g = (x) => 250 + 0.05 * (x - 800), t2 = solveCollarForTarget({ x: 1000, y: 2000, z: 100 }, 90, -60, { groundAt: (x) => g(x) });
  near(t2.z, g(t2.x), 0.05, "the collar is on the ground");
});

test("planned hole: a pattern of holes steps along the bearing and to the right of it by the spacings", () => {
  const p = holePattern({ x: 1000, y: 2000, bearingDeg: 90, spacing: 25, count: 3, lineSpacing: 100, lineCount: 2 }).holes;
  assert.deepEqual(p.map((h) => [h.x, h.y]), [[1000, 2000], [1025, 2000], [1050, 2000], [1000, 1900], [1025, 1900], [1050, 1900]], "a line going east, the next line 100 m to its right (south)");
  const q = holePattern({ x: 0, y: 0, bearingDeg: 45, spacing: 100, count: 2 }).holes;
  near(q[1].x, 70.71, 0.01); near(q[1].y, 70.71, 0.01);
});

// ============================ rig export: lat / lon, convergence, true and magnetic azimuth ============================
test("rig export (UTM 10N): longitude, convergence sign and size, true azimuth, vertical hole, toe", () => {
  const h = { name: "P1", x: 521000, y: 5538630.9, z: 300, azimuth: 90, dip: -60, length: 100 };
  const [r] = rigRows([h], 26910, "2026-06-01", (x) => plannedTrace(x));
  near(r.lon, -123 + 21000 / (111320 * Math.cos((50 * Math.PI) / 180)), 0.003, "21 km east of the central meridian"); near(r.lat, 50, 0.001);
  // the grid convergence of UTM: gamma = atan(tan(dLambda) sin(phi)), positive east of the central meridian (true = grid + convergence)
  const dl = ((r.lon + 123) * Math.PI) / 180, gamma = deg(Math.atan(Math.tan(dl) * Math.sin((r.lat * Math.PI) / 180)));
  near(r.convergence_deg, gamma, 0.01, "convergence"); near(r.azimuth_true, 90 + gamma, 0.01, "true azimuth = grid + convergence");
  assert.ok(r.convergence_deg > 0, "east of the central meridian, in the northern hemisphere, the usual sign is positive");
  near(r.azimuth_magnetic, r.azimuth_true - r.declination_deg, 0.011, "magnetic = true - declination"); assert.ok(r.declination_deg > 10 && r.declination_deg < 20, "BC coast declination is about 15 deg east");
  near(r.toe_x, 521050, 0.01); near(r.toe_y, 5538630.9, 0.01); near(r.toe_z, 300 - 100 * Math.sin(Math.PI / 3), 0.01);
  const [v] = rigRows([{ ...h, dip: -90 }], 26910, "2026-06-01", (x) => plannedTrace(x));
  assert.equal(v.azimuth_true, ""); assert.equal(v.azimuth_magnetic, "", "a vertical hole has no bearing");
});

// ============================ evidence overlay ============================
test("evidence: the linear membership, its reverse and floor, the fuzzy operators and gamma by hand", () => {
  assert.deepEqual(Array.from(membership([0, 5, 7.5, 10, 15], { shape: "increasing", low: 5, high: 10 })), [0, 0, 0.5, 1, 1]);
  assert.deepEqual(Array.from(membership([2, 5, 8], { shape: "decreasing", low: 2, high: 8 })), [1, 0.5, 0]);
  near(membership([0, 10], { low: 0, high: 10, floor: 0.01 })[0], 0.01, 1e-7); near(membership([0, 10], { low: 0, high: 10, floor: 0.01 })[1], 0.99, 1e-7);
  const m = [Float32Array.of(0.5, 0.2), Float32Array.of(0.5, 0.9)];
  near(fuzzyCombine(m, "and")[0], 0.5, 1e-7); near(fuzzyCombine(m, "or")[1], 0.9, 1e-7); near(fuzzyCombine(m, "product")[1], 0.18, 1e-7); near(fuzzyCombine(m, "sum")[0], 0.75, 1e-7);
  near(fuzzyCombine(m, "gamma", 0.9)[0], Math.pow(0.75, 0.9) * Math.pow(0.25, 0.1), 1e-6);
  assert.ok(Number.isNaN(fuzzyCombine([Float32Array.of(0.5), Float32Array.of(NaN)], "gamma")[0]), "a strict operator needs every evidence");
  near(fuzzyCombine([Float32Array.of(0.5), Float32Array.of(NaN)], "or")[0], 0.5, 1e-7);
});

test("evidence: weights of evidence on a hand-counted 2 x 2 table, and the one-layer posterior sums back to the number of occurrences", () => {
  // N = 100 cells, 10 occurrence cells, the pattern covers 20 cells and 8 of the occurrences: a = 8, b = 12, c = 2, d = 78
  const w = weights(20, 8, 100, 10);
  near(w.wPlus, Math.log((8 / 10) / (12 / 90)), 1e-12); near(w.wMinus, Math.log((2 / 10) / (78 / 90)), 1e-12); near(w.C, Math.log(6) - Math.log((2 / 10) / (78 / 90)), 1e-12); near(w.wPlus, Math.log(6), 1e-12);
  near(w.sPlus, Math.sqrt(1 / 8 + 1 / 12), 1e-12); near(w.sMinus, Math.sqrt(1 / 2 + 1 / 78), 1e-12);
  // a continuity correction when a count is 0 (all the occurrences inside the pattern): 0.5 is added to each count
  const z = weights(20, 10, 100, 10); assert.equal(z.corrected, true); near(z.wPlus, Math.log((10.5 / 11) / (10.5 / 91)), 1e-12);
  assert.equal(weights(0, 0, 100, 10), null); assert.equal(weights(100, 10, 100, 10), null);
  // the posterior of one layer: B cells have odds prior x e^{W+}, the others prior x e^{W-}; summed over the area it returns the occurrences
  const n = 100, values = new Float32Array(n).fill(0), D = new Uint8Array(n); for (let i = 0; i < 20; i++) values[i] = 1; for (let i = 0; i < 8; i++) D[i] = 1; for (let i = 20; i < 22; i++) D[i] = 1;
  const valid = new Uint8Array(n).fill(1), P = posterior([{ values, cutoff: 1, direction: "increasing", wPlus: w.wPlus, wMinus: w.wMinus, sPlus: w.sPlus, sMinus: w.sMinus }], valid, 100, 10);
  near(P.prob[0], (1 / 9 * 6) / (1 + 1 / 9 * 6), 1e-6, "inside the pattern: odds 6/9"); near(P.prob[50], (1 / 9 * Math.exp(w.wMinus)) / (1 + 1 / 9 * Math.exp(w.wMinus)), 1e-6);
  near(P.expected, 10, 1e-4, "the expected number of occurrences"); near(P.ratio, 1, 1e-4);
});

test("evidence: the distance to a point is the Euclidean one at every cell centre of the grid", () => {
  const g = { nx: 5, ny: 5, x0: 0, yTop: 40, dx: 10, dy: 10 }, d = distanceEvidence(g, [[[20, 20], [20, 20]]]);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) near(d[j * 5 + i], Math.hypot(i * 10 - 20, (4 - j) * 10 - 20), 1e-4, `cell ${i},${j}`);
});

// ============================ gridding: where the nodes are ============================
const plane = (x, y) => 2 * x + 3 * y + 10;
test("gridding: minimum curvature reproduces a plane at every interior node, so the node positions are exactly where the grid says they are", () => {
  const samples = []; for (let x = 0; x <= 1000; x += 50) for (let y = 0; y <= 800; y += 50) samples.push({ x, y, values: { v: plane(x, y) } });
  const r = gridSamples(samples, "v", { cellM: 25, method: "mincurv", tension: 0, blankM: 0 }), g = r.grid;
  assert.equal(g.dx, 25); near(g.x0 % 25, 0, 1e-9, "nodes on multiples of the cell"); near(g.yTop % 25, 0, 1e-9);
  let worst = 0, n = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const v = g.values[j * g.nx + i], x = g.x0 + i * g.dx, y = g.yTop - j * g.dy; if (!Number.isFinite(v) || x < 0 || x > 1000 || y < 0 || y > 800) continue; worst = Math.max(worst, Math.abs(v - plane(x, y))); n++; }
  assert.ok(n > 1000 && worst < 0.01, `${n} nodes, worst error ${worst}`);
});
test("gridding: IDW at a sample's own node returns the sample; a symmetric layout gives a symmetric grid (no half-cell shift)", () => {
  const samples = [{ x: 0, y: 0, v: 10 }, { x: 100, y: 0, v: 10 }, { x: 0, y: 100, v: 10 }, { x: 100, y: 100, v: 10 }].map((p) => ({ x: p.x, y: p.y, values: { v: p.v } }));
  const r = gridSamples([...samples, { x: 50, y: 50, values: { v: 90 } }], "v", { cellM: 10, method: "idw", power: 2, blankM: 0 }), g = r.grid;
  const at = (x, y) => g.values[Math.round((g.yTop - y) / g.dy) * g.nx + Math.round((x - g.x0) / g.dx)];
  near(at(50, 50), 90, 1e-6); near(at(20, 50), at(80, 50), 1e-6, "mirror about x = 50"); near(at(50, 20), at(50, 80), 1e-6, "mirror about y = 50"); near(at(20, 20), at(80, 80), 1e-6, "point reflection");
});
// Found by this review (#4108 F1) and fixed in #4118: the discrete natural-neighbour gridder gave an asymmetric result for a symmetric layout (ties went one way; the centre of four equal neighbours read 11 % low).
test("gridding: natural neighbour of four corners of a square is symmetric (the mean at the centre)", () => {
  const pts = [{ x: 0, y: 0, v: 0 }, { x: 100, y: 0, v: 200 }, { x: 0, y: 100, v: 200 }, { x: 100, y: 100, v: 400 }];
  const cell = 10, nx = 11, ny = 11, xmin = -5, ymax = 105, r = naturalNeighbourGrid(pts, { xmin, ymax, cell, nx, ny });
  const at = (x, y) => r.values[Math.round((x - xmin) / cell - 0.5) + nx * Math.round((ymax - y) / cell - 0.5)];
  near(at(50, 50), 200, 4, "centre"); for (let x = 0; x <= 100; x += 10) near(at(x, 50) + at(100 - x, 50), 400, 8, `antisymmetric about the centre at x = ${x}`);
});

// ============================ potential-field filters on analytic anomalies ============================
test("filters: upward continuation attenuates a sinusoid by exp(-k h) and the first vertical derivative multiplies it by k; the grid keeps its size", () => {
  const nx = 128, ny = 128, dx = 10, k = (2 * Math.PI) / 160, vals = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = Math.cos(k * i * dx);
  const grid = { nx, ny, dx, dy: dx, values: vals }, centre = (out) => { let m = 0; for (let j = 40; j < 88; j++) for (let i = 40; i < 88; i++) m = Math.max(m, Math.abs(out.values[j * nx + i])); return m; };
  const up = applyGridFilter(grid, "upward", { height: 50 }), d1 = applyGridFilter(grid, "vd1", {});
  assert.equal(up.values.length, nx * ny); near(centre(up) / Math.exp(-k * 50), 1, 0.02, "upward continuation"); near(centre(d1) / k, 1, 0.02, "1VD");
  // a phase check: the derivative of cos(kx) filtered is in phase with it (|k| is real); the filter does not shift the anomaly sideways
  const i0 = 64; assert.ok(Math.sign(up.values[64 * nx + i0]) === Math.sign(vals[64 * nx + i0]) && Math.sign(d1.values[64 * nx + i0]) === Math.sign(vals[64 * nx + i0]), "same sign at the crest");
});

// ============================ terrain: slope, aspect, elevation ============================
test("terrain: the slope of a plane is atan(gradient), the aspect is the downhill compass bearing, a flat ground has none", () => {
  const w = 21, h = 21, cell = 10, mk = (f) => { const z = new Float32Array(w * h); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) z[r * w + c] = f(c * cell, (h - 1 - r) * cell); return z; }; // row 0 = north
  const eastDown = mk((x) => 100 - 0.5 * x), northDown = mk((x, y) => 100 - 0.5 * y), flat = mk(() => 50);
  const mid = (a) => a[10 * w + 10];
  near(mid(terrainDerivativeValues("slope", eastDown, w, h, cell, cell)), deg(Math.atan(0.5)), 1e-4, "slope"); near(mid(terrainDerivativeValues("aspect", eastDown, w, h, cell, cell)), 90, 1e-3, "descending to the east: aspect 90");
  near(mid(terrainDerivativeValues("aspect", northDown, w, h, cell, cell)), 0, 1e-3, "descending to the north: aspect 0 (360)");
  assert.ok(Number.isNaN(mid(terrainDerivativeValues("aspect", flat, w, h, cell, cell))), "flat: no aspect"); near(mid(terrainDerivativeValues("slope", flat, w, h, cell, cell)), 0, 1e-6);
  const south = mk((x, y) => 100 + 0.5 * y); near(mid(terrainDerivativeValues("aspect", south, w, h, cell, cell)), 180, 1e-3, "descending to the south: aspect 180");
});
test("terrain: the elevation sampler is bilinear on a node grid with row 0 at the north edge", () => {
  const w = 11, h = 11, z = new Float32Array(w * h); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) z[r * w + c] = 0.1 * (c * 10) + 0.2 * ((h - 1 - r) * 10);
  const t = { bbox: [0, 0, 100, 100], gridW: w, gridH: h, elevations: z };
  near(terrainGroundAt(t, 35, 62), 0.1 * 35 + 0.2 * 62, 1e-3); near(terrainGroundAt(t, 0, 0), 0, 1e-6); near(terrainGroundAt(t, 100, 100), 30, 1e-4); assert.ok(Number.isNaN(terrainGroundAt(t, 101, 50)));
});

// ============================ georeferencing ============================
test("georeferencing: the affine fitted to control points is exact for a rotated, flipped scan and its residuals are zero; a mistyped point shows in the residuals", () => {
  // pixel (px, py) with y down -> world: 0.5 m per pixel, rotated 30 deg, origin at (1000, 2000), north up
  const a = (30 * Math.PI) / 180, s = 0.5, truth = (px, py) => ({ x: 1000 + s * (Math.cos(a) * px + Math.sin(a) * py), y: 2000 + s * (Math.sin(a) * px - Math.cos(a) * py) });
  const pts = [[0, 0], [400, 0], [0, 300], [400, 300]].map(([px, py]) => ({ px, py, ...truth(px, py) }));
  const t = fitAffine(pts.slice(0, 3));
  for (const [px, py] of [[10, 20], [250, 125], [399, 299]]) { const m = forwardMap(t, px, py), e = truth(px, py); near(m.x, e.x, 1e-6); near(m.y, e.y, 1e-6); }
  assert.ok(residuals(fitAffine(pts), pts).every((r) => r.error < 1e-6));
  const bad = pts.map((p, i) => (i === 3 ? { ...p, x: p.x + 40 } : p)), res = residuals(fitAffine(bad), bad);
  assert.ok(Math.max(...res.map((r) => r.error)) > 5, "a 40 m slip is visible in the fit's residuals");
  assert.throws(() => fitAffine(pts.slice(0, 2)), /at least 3/);
});
test("georeferencing: a node grid (GXF, .grd) spans half a cell beyond its end nodes", () => {
  assert.deepEqual(nodeGridAreaBbox(100, 200, 10, 10, 5, 4), [95, 195, 145, 235]);
  assert.deepEqual(nodeGridAreaBbox(-100, -200, 25, 50, 3, 2), [-112.5, -225, -37.5, -125], "negative coordinates and unequal cells");
});

// ============================ areas and lengths ============================
import { boundaryAreaHectares } from "../src/lib/geoprocessing.js";
import { groundArea, pointScaleFactor } from "../src/lib/groundArea.js";
import { ringArea } from "../src/lib/planSurveys.js";
import { areaSizeText } from "../src/lib/areaSize.js";
test("areas: a claim's hectares by hand (a square, an L, a hole, an unclosed ring, a ring written either way round)", () => {
  const sq = (x, y, s) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
  near(boundaryAreaHectares([sq(0, 0, 100)]), 1, 1e-9, "100 m x 100 m is 1 ha");
  near(boundaryAreaHectares([sq(0, 0, 100).reverse()]), 1, 1e-9, "the other way round");
  near(boundaryAreaHectares([[...sq(0, 0, 100), { x: 0, y: 0 }]]), 1, 1e-9, "a ring that repeats its first vertex");
  near(boundaryAreaHectares([[{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 200 }]]), 3, 1e-9, "an L of three 100 m squares");
  near(boundaryAreaHectares([sq(0, 0, 100), sq(25, 25, 50)]), 0.75, 1e-9, "an excluded inner block is taken away");
  near(boundaryAreaHectares([[{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 0, y: 400 }]]), 6, 1e-9, "a 3-4-5 right triangle: 300 x 400 / 2 = 60,000 m2");
  near(ringArea([...sq(10, 10, 30), { x: 10, y: 10 }]), 900, 1e-9, "a closed ring (first vertex repeated), as the survey outline passes it");
});
test("areas: the ground area differs from the grid area by the square of the point scale factor (UTM 0.9996 on the central meridian, about 1.00075 at 306 km)", () => {
  near(pointScaleFactor(500000, 5000000, 26910), 0.9996, 2e-5, "on the central meridian");
  near(pointScaleFactor(500000 + 306000, 5000000, 26910), 0.9996 * (1 + (306000 / 0.9996 / 6371000) ** 2 / 2), 6e-5, "306 km east");
  const poly = [[{ x: 806000, y: 5000000 }, { x: 806000 + 1000, y: 5000000 }, { x: 806000 + 1000, y: 5001000 }, { x: 806000, y: 5001000 }]], ga = groundArea(100, poly, 26910);
  near(ga.groundHa, 100 / (ga.k * ga.k), 1e-9); assert.ok(ga.groundHa < 100 && ga.groundHa > 99.7, `${ga.groundHa}`);
  near(groundArea(100, [[{ x: 500500, y: 5000000 }, { x: 500600, y: 5000000 }, { x: 500600, y: 5000100 }]], 26910).groundHa, 100 / 0.9996 ** 2, 0.03);
});
test("areas: the size text of a lon / lat box is about 111.32 km x cos(lat) by 110.57 km per degree", () => {
  const t = areaSizeText([0, 0, 1, 1]); assert.match(t, /111/); assert.match(t, /110|111/);
});
