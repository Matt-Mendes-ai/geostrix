// TASKS.csv #4108 (Matt's review "results are right"), side 3: StrixViewer + the imports. Each block is a reference check against a known answer, SYNTHETIC data only, one table row each:
//   check                                              expected                                              source of the truth
//   desurvey, every method, hand cases                 vertical, 45 deg, quarter circle (R = L / (pi / 2))   geometry
//   desurvey, minimum curvature on random stations     the integral of the great-circle (slerp) tangent       independent numerical integration
//   CRS: WGS84 -> UTM, 14 points over 6 zones          Snyder's series (USGS PP 1395), within 5 mm           independent series; plus 3 textbook anchors
//   CRS: the KML import path                           metres, not degrees                                   (see traceFit4103.test.mjs for the fit)
//   interval overlaps, gaps, nested, past the end      the metres named in the message                       hand
//   best intercepts: cut-off, dilution, weighting      hand arithmetic (12 cases)                            hand
import test from "node:test";
import assert from "node:assert/strict";
import { desurveyStations, desurveyHole } from "../src/lib/desurvey.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";

const rad = (d) => (d * Math.PI) / 180;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} (tol ${tol})`);

// ---------------------------------------------------------------- desurvey
// a survey row's dip is degrees BELOW horizontal (90 = straight down); the frame is x east, y north, z up
const stations = (collar, rows, method) => desurveyStations(collar, rows.map(([depth, azimuth, dip]) => ({ depth, azimuth, dip })), method);

test("#4108 desurvey, hand cases: a vertical hole, a straight 45 degree hole due east, and the azimuth the right way round", () => {
  const c = { x: 1000, y: 2000, z: 500, azimuth: 0, dip: 90 };
  for (const m of ["minimumCurvature", "tangential", "balancedTangential", "radiusOfCurvature"]) {
    const v = stations(c, [[0, 0, 90], [100, 0, 90]], m);
    near(v[1].x, 1000, 1e-9, `${m} vertical x`); near(v[1].y, 2000, 1e-9, `${m} vertical y`); near(v[1].z, 400, 1e-9, `${m} vertical z`);
    const e = stations(c, [[0, 90, 45], [100, 90, 45]], m); // due east, 45 down: 70.7107 across and down
    near(e[1].x, 1000 + 100 * Math.SQRT1_2, 1e-9, `${m} east x`); near(e[1].y, 2000, 1e-9, `${m} east y`); near(e[1].z, 500 - 100 * Math.SQRT1_2, 1e-9, `${m} east z`);
    const n = stations(c, [[0, 0, 60], [100, 0, 60]], m); // due north, 60 down: 50 north, 86.6 down
    near(n[1].y, 2000 + 50, 1e-9, `${m} north y`); near(n[1].z, 500 - 100 * Math.sin(rad(60)), 1e-9, `${m} north z`);
    const s = stations(c, [[0, 180, 30], [100, 180, 30]], m); // due south
    near(s[1].y, 2000 - 100 * Math.cos(rad(30)), 1e-9, `${m} south y`);
  }
});

test("#4108 desurvey, a quarter circle (build from vertical to horizontal over L = pi R / 2): each method's own answer", () => {
  const R = 100, L = (Math.PI * R) / 2, c = { x: 0, y: 0, z: 0, azimuth: 90, dip: 90 };
  const q = (m) => stations(c, [[0, 90, 90], [L, 90, 0]], m)[1];
  const mc = q("minimumCurvature"); near(mc.x, R, 1e-9, "MC east"); near(mc.z, -R, 1e-9, "MC down"); // the exact arc
  const roc = q("radiusOfCurvature"); near(roc.x, R, 1e-9, "ROC east"); near(roc.z, -R, 1e-9, "ROC down"); // angle linear in depth: the same arc here
  const tg = q("tangential"); near(tg.x, L, 1e-9, "tangential east"); near(tg.z, 0, 1e-9, "tangential down"); // all of it along the lower direction
  const bt = q("balancedTangential"); near(bt.x, L / 2, 1e-9, "balanced east"); near(bt.z, -L / 2, 1e-9, "balanced down"); // half along each
});

// the great-circle (slerp) path between two unit tangents, integrated numerically: what minimum curvature is, derived independently
const tangent = (dip, az) => { const I = rad(90 - dip), a = rad(az); return [Math.sin(I) * Math.cos(a), Math.sin(I) * Math.sin(a), Math.cos(I)]; }; // N, E, down
function slerpStep(L, t1, t2, steps = 4000) {
  const dot = Math.min(1, Math.max(-1, t1[0] * t2[0] + t1[1] * t2[1] + t1[2] * t2[2])), th = Math.acos(dot);
  const at = (u) => (th < 1e-9 ? t1 : [0, 1, 2].map((k) => (Math.sin((1 - u) * th) * t1[k] + Math.sin(u * th) * t2[k]) / Math.sin(th)));
  const out = [0, 0, 0]; // Simpson over the arc length
  for (let i = 0; i <= steps; i++) { const w = i === 0 || i === steps ? 1 : i % 2 ? 4 : 2, v = at(i / steps); for (let k = 0; k < 3; k++) out[k] += (w * v[k] * L) / (3 * steps); }
  return out; // dN, dE, dDown
}

test("#4108 desurvey, minimum curvature on awkward stations (azimuth through north, steep, a dogleg) equals the integral of the great-circle tangent", () => {
  const rows = [[0, 350, 70], [30, 358, 66], [55, 7, 61], [90, 5, 80], [120, 190, 75], [150, 200, 40], [200, 20, 35]]; // 358 -> 7 wraps north; 5 -> 190 is a 175 degree turn the short way
  const c = { x: 10, y: 20, z: 300, azimuth: 350, dip: 70 };
  const st = stations(c, rows, "minimumCurvature");
  let N = 0, E = 0, D = 0;
  for (let i = 1; i < rows.length; i++) {
    const [dN, dE, dD] = slerpStep(rows[i][0] - rows[i - 1][0], tangent(rows[i - 1][2], rows[i - 1][1]), tangent(rows[i][2], rows[i][1]));
    N += dN; E += dE; D += dD;
    near(st[i].y, 20 + N, 2e-4, `station ${i} north`); near(st[i].x, 10 + E, 2e-4, `station ${i} east`); near(st[i].z, 300 - D, 2e-4, `station ${i} down`);
  }
  // the dense trace the app draws passes through the same stations
  const dense = desurveyHole(c, rows.map(([depth, azimuth, dip]) => ({ depth, azimuth, dip })), "minimumCurvature");
  const last = dense[dense.length - 1];
  near(last.x, st[st.length - 1].x, 1e-6, "dense end east"); near(last.z, st[st.length - 1].z, 1e-6, "dense end down");
});

// ---------------------------------------------------------------- CRS
// WGS84 -> UTM by Snyder's series (USGS Professional Paper 1395, eqs 8-9..8-13), valid to about a millimetre within 3 degrees of the central meridian
function snyderUtm(lonDeg, latDeg, zone, south = false) {
  const a = 6378137, f = 1 / 298.257223563, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), k0 = 0.9996;
  const phi = rad(latDeg), lam0 = rad(-183 + 6 * zone), A = (rad(lonDeg) - lam0) * Math.cos(phi);
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const x = k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120);
  const y = k0 * (M + N * Math.tan(phi) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
  return { x: 500000 + x, y: south ? 10000000 + y : y };
}

test("#4108 CRS, three textbook anchors: the central meridian is E 500 000, the equator is N 0, 45 degrees north on the central meridian is N 4 982 950.40", () => {
  const a = reprojectXY(15, 0, 4326, 32633); near(a.x, 500000, 0.005, "E on the CM"); near(a.y, 0, 0.005, "N at the equator");
  const b = reprojectXY(15, 45, 4326, 32633); near(b.x, 500000, 0.005, "E at 45N on the CM"); near(b.y, 4982950.40, 0.01, "N at 45N");
  const c = reprojectXY(-123, 49, 4326, 32610); near(c.x, 500000, 0.005, "E, zone 10 CM"); // Vancouver's zone: the point is on its CM
});

test("#4108 CRS, 14 points over six zones (north and south, near and 3 degrees off the central meridian) agree with an independent series within 5 mm, and round-trip within 1 mm", () => {
  const pts = [[15.5, 45.1, 33], [17.9, 10, 33], [13, 60, 33], [-122.7, 49.2, 10], [-120.2, 33, 10], [-125.6, 52, 10], [-129.4, 56.1, 9], [-3.4, 40.4, 30], [-1.2, 51, 30], [30.1, -26.2, 36, true], [150.9, -33.9, 56, true], [149.2, -35.3, 55, true], [-70.6, -33.4, 19, true], [139.7, 35.7, 54]];
  for (const [lon, lat, zone, south] of pts) {
    const epsg = (south ? 32700 : 32600) + zone, want = snyderUtm(lon, lat, zone, south), got = reprojectXY(lon, lat, 4326, epsg);
    near(got.x, want.x, 0.005, `E ${lon},${lat} zone ${zone}`); near(got.y, want.y, 0.005, `N ${lon},${lat} zone ${zone}`);
    const back = reprojectXY(got.x, got.y, epsg, 4326);
    near(back.x, lon, 1e-8, "lon back"); near(back.y, lat, 1e-8, "lat back"); // 1e-8 degrees is about a millimetre
  }
});

test("#4108 CRS, between two projected systems: UTM zone 9 and zone 10 of the same ground point, and the scale factor on the central meridian", () => {
  const p = reprojectXY(-126.5, 50, 4326, 32609), q = reprojectXY(p.x, p.y, 32609, 32610), back = reprojectXY(q.x, q.y, 32610, 32609);
  near(back.x, p.x, 0.001, "zone 9 -> 10 -> 9, E"); near(back.y, p.y, 0.001, "N");
  assert.ok(p.x > 500000 + 100000 && q.x < 500000 - 100000, "2.5 degrees east of zone 9's central meridian, 3.5 west of zone 10's");
  // 1 degree of latitude along the CM is 111 km (about 110 574 m at the equator) scaled by 0.9996
  const a = reprojectXY(15, 0, 4326, 32633), b = reprojectXY(15, 1, 4326, 32633);
  near(b.y - a.y, 110574.4 * 0.9996, 5, "N per degree at the equator");
});

// ---------------------------------------------------------------- interval overlaps and gaps (Data QC)
const survey = [{ hole_id: "H1", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "H1", depth: 100, azimuth: 0, dip: 90 }];
const collars = [{ hole_id: "H1", x: 0, y: 0, z: 100, length: 100, azimuth: 0, dip: 90 }];
const qc = (litho, assays = []) => runDataQC({ project: { epsg: 32633 }, collars, survey, layers: { litho }, boundaries: [], assays }).issues;
const L = (from, to, value) => ({ hole_id: "H1", from, to, value });
const msgs = (issues, severity) => issues.filter((i) => i.severity === severity).map((i) => i.message);

test("#4108 intervals: an overlap is named with both intervals, a nested one too, adjacent intervals are clean", () => {
  assert.ok(msgs(qc([L(0, 10, "A"), L(10, 30, "B"), L(25, 40, "C")]), "warning").some((m) => /Overlapping intervals: 10–30m \(B\) and 25–40m \(C\)/.test(m)));
  assert.ok(msgs(qc([L(0, 50, "A"), L(10, 20, "B")]), "warning").some((m) => /Overlapping intervals: 0–50m \(A\) and 10–20m \(B\)/.test(m)), "an interval nested in a longer one");
  const clean = qc([L(0, 10, "A"), L(10, 20, "B"), L(20, 100, "C")]);
  assert.equal(msgs(clean, "warning").filter((m) => /Overlapping|Duplicate|extends past/.test(m)).length, 0);
  assert.equal(clean.filter((i) => /Gap of/.test(i.message)).length, 0, "contiguous intervals leave no gap");
});

test("#4108 intervals: a gap is named with its length and its two ends, a gap of 1 m or less is not reported", () => {
  const g = qc([L(0, 10, "A"), L(20, 30, "B"), L(30.8, 40, "C"), L(41.5, 50, "D")]).filter((i) => /Gap of/.test(i.message)).map((i) => i.message);
  assert.ok(g.some((m) => /Gap of 10\.0m between 10m and 20m/.test(m)), g.join(" | "));
  assert.ok(g.some((m) => /Gap of 1\.5m between 40m and 41\.5m/.test(m)));
  assert.equal(g.length, 2, "the 0.8 m gap is not reported");
});

test("#4108 intervals: reversed, duplicated, negative and past the end of the hole are each said, once, with their depths", () => {
  const all = qc([L(0, 10, "A"), L(10, 20, "B"), L(10, 20, "B"), L(60, 55, "C"), L(-5, -2, "D"), L(90, 120, "E")]);
  const e = msgs(all, "error").join(" | "), w = msgs(all, "warning").join(" | ");
  assert.match(e, /from \(60\) is greater than to \(55\)/);
  assert.match(e + w, /Negative depth \(-5–-2m\)/);
  assert.match(w, /Duplicate interval 10–20m \(B\)/);
  assert.match(w, /Interval to=120m extends past this hole's own recorded length\/survey extent \(≈ 100m\)/);
  assert.equal(all.filter((i) => /Duplicate interval 10–20m/.test(i.message)).length, 1, "said once");
});

test("#4108 assay intervals: overlapping rows are said with their depths", () => {
  const A = [{ hole_id: "H1", from: 0, to: 4, values: { Au: 2 } }, { hole_id: "H1", from: 3, to: 6, values: { Au: 1 } }];
  assert.ok(msgs(qc([L(0, 100, "A")], A), "warning").some((m) => /Overlapping assay intervals: 0–4m and 3–6m/.test(m)));
});

// ---------------------------------------------------------------- best intercepts
const eu = { Au: "ppm" }, a = (f, t, v, extra = {}) => ({ hole_id: "H", from: f, to: t, values: { Au: v }, ...extra });
const bi = (rows, opts) => computeBestIntercepts(rows, "Au", "ppm", eu, opts);
const unit = [0.2, 2, 4, 0.3, 3, 0.1].map((v, i) => a(i, i + 1, v));

test("#4108 best intercepts, cut-off and dilution: two intercepts at no dilution, one bridged at 1 m, with the hand grades", () => {
  const none = bi(unit, { cutoff: 1, maxInternalDilution: 0 }).sort((x, y) => x.from - y.from);
  assert.deepEqual(none.map((r) => [r.from, r.to, r.length, r.avgGrade]), [[1, 3, 2, 3], [4, 5, 1, 3]]);
  const dil = bi(unit, { cutoff: 1, maxInternalDilution: 1 });
  assert.equal(dil.length, 1);
  assert.deepEqual([dil[0].from, dil[0].to, dil[0].length], [1, 5, 4]);
  near(dil[0].avgGrade, (2 + 4 + 0.3 + 3) / 4, 1e-12, "diluted grade = the metres' mean, the 0.3 g/t bridge included"); // 2.325
});

test("#4108 best intercepts, the length-weighted grade: unequal sample widths, equal to sum(grade x metres) / sum(metres)", () => {
  const r = bi([a(0, 0.5, 10), a(0.5, 2, 2)], { cutoff: 1, maxInternalDilution: 0 });
  near(r[0].avgGrade, (10 * 0.5 + 2 * 1.5) / 2, 1e-12, "weighted grade"); // 4, not the plain mean 6
  assert.equal(r[0].length, 2);
});

test("#4108 best intercepts, the cut-off is inclusive (>=) and a '<' value never starts an intercept", () => {
  const r = bi([a(0, 1, 1), a(1, 2, 0.99), a(2, 3, 1)], { cutoff: 1, maxInternalDilution: 0 });
  assert.equal(r.length, 2, "1.00 passes, 0.99 does not");
  assert.equal(bi([a(0, 1, 0.5, { qualifiers: { Au: "<" } })], { cutoff: 0.4, maxInternalDilution: 0 }).length, 0, "below detection at half the limit is not above a 0.4 cut-off");
});

test("#4108 best intercepts, a gap over the allowed dilution splits; a bridge that would drag the average under the cut-off is refused", () => {
  assert.equal(bi([a(0, 1, 5), a(1, 4, 0.1), a(4, 5, 5)], { cutoff: 1, maxInternalDilution: 2 }).length, 2, "3 m of waste with 2 m allowed");
  assert.equal(bi([a(0, 1, 1.1), a(1, 3, 0.1), a(3, 4, 1.1)], { cutoff: 1, maxInternalDilution: 2 }).length, 2, "(1.1 + 0.2 + 1.1) / 4 = 0.6 < 1: not bridged");
  assert.equal(bi([a(0, 1, 5), a(1, 3, 0.1), a(3, 4, 5)], { cutoff: 1, maxInternalDilution: 2 }).length, 1, "(5 + 0.2 + 5) / 4 = 2.55 >= 1: bridged");
});

test("#4108 best intercepts, the minimum length drops short ones; unsampled metres are out of the grade and reported", () => {
  const r = bi([a(0, 1, 5), a(5, 8, 5)], { cutoff: 1, maxInternalDilution: 0, minLength: 2 });
  assert.deepEqual(r.map((x) => [x.from, x.to]), [[5, 8]]);
  const u = bi([a(0, 1, 2), a(2, 3, 2)], { cutoff: 1, maxInternalDilution: 1 }); // 2 / blank / 2: the blank metre is not counted at zero
  assert.equal(u.length, 1); near(u[0].avgGrade, 2, 1e-12, "grade over the assayed metres"); near(u[0].unsampledM, 1, 1e-12, "unsampled metres");
});

test("#4108 best intercepts, a re-assay overlapping its parent is averaged once and the metres said; an exactly duplicated row is counted once", () => {
  const o = bi([a(0, 4, 2), a(1, 2, 5)], { cutoff: 0, maxInternalDilution: 0 });
  near(o[0].avgGrade, (2 * 1 + 3.5 * 1 + 2 * 2) / 4, 1e-12, "0-1 @2, 1-2 @ mean(2,5), 2-4 @2"); near(o[0].overlapM, 1, 1e-12, "overlap metres"); // 2.375
  const d = bi([a(0, 1, 10), a(0, 1, 10), a(1, 2, 1)], { cutoff: 0, maxInternalDilution: 0 });
  near(d[0].avgGrade, 5.5, 1e-12, "the doubled 10 g/t row once, not 7");
});

test("#4108 best intercepts, density weighting is sum(grade x metres x density) / sum(metres x density), and the top cut caps each sample", () => {
  const w = bi([a(0, 1, 10), a(1, 2, 20)], { cutoff: 1, maxInternalDilution: 0, densityAt: (h, f) => (f < 1 ? 2 : 4) });
  near(w[0].avgGrade, (10 * 2 + 20 * 4) / (2 + 4), 1e-12, "density weighted"); near(w[0].avgGradeByLength, 15, 1e-12, "by length"); assert.equal(w[0].weighting, "density");
  const c = bi([a(0, 1, 10), a(1, 2, 30)], { cutoff: 1, maxInternalDilution: 0, topCut: 20 });
  near(c[0].avgGrade, 20, 1e-12, "uncut"); near(c[0].cutGrade, 15, 1e-12, "(10 + min(30, 20)) / 2"); assert.equal(c[0].cutN, 1);
});

test("#4108 best intercepts, the best first: ordered by grade x sampled metres", () => {
  const r = bi([a(0, 1, 9), a(10, 14, 3)], { cutoff: 1, maxInternalDilution: 0 });
  assert.deepEqual(r.map((x) => x.from), [10, 0], "4 m @ 3 (12) outranks 1 m @ 9 (9)");
});
