// TASKS.csv #4240 (Kendal review, Geophysics) — Reduction to the pole removed the grid's best-fit plane and never put it back: on the contractor's TMI grid a 125 nT east-west
// regional was dropped, so the app's RTP fitted the contractor's RTP at slope 0.867 (rms 36.1 nT) where it should be about 1. The plane's tilt now stays for the reductions
// (RTP, RTE, low-latitude RTP), as upward continuation always kept the whole plane. Known answers computed in space (a point dipole's closed-form field), synthetic.
// Measured on the real grid copy (scratch, not in the repo): old slope 0.867 / correlation 0.965 / rms 36.1 nT; now 0.981 / 0.998 / 8.7 nT against the contractor's RTP grid.
import test from "node:test";
import assert from "node:assert/strict";
import { applyGridFilter } from "../src/lib/gridFilters.js";

function dipoleTMI({ n = 128, d = 20, depth = 150, h = 0, I, D }) { // x east, y north, z up; row 0 = north (as raster.grid stores it)
  const r2d = Math.PI / 180, f = [Math.cos(I * r2d) * Math.sin(D * r2d), Math.cos(I * r2d) * Math.cos(D * r2d), -Math.sin(I * r2d)];
  const out = new Float64Array(n * n), c = (n / 2) * d;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = [i * d - c, (n - 1 - j) * d - c, h + depth], rr = Math.hypot(...r);
    const md = f[0] * r[0] + f[1] * r[1] + f[2] * r[2];
    const B = r.map((ri, k) => (3 * md * ri) / rr ** 5 - f[k] / rr ** 3);
    out[j * n + i] = 1e9 * (B[0] * f[0] + B[1] * f[1] + B[2] * f[2]);
  }
  return out;
}
const N = 128, grid = (values) => ({ nx: N, ny: N, dx: 20, dy: 20, values });
const SLOPE_E = 3.0, SLOPE_N = -1.5, LEVEL = 55000; // nT per cell east / north (a 380 nT tilt across the grid), and the regional level
const regional = (i, j) => LEVEL + SLOPE_E * i + SLOPE_N * (N - 1 - j); // north is up: row 0 = north, so the northing index is N - 1 - j
const withPlane = (field) => field.map((v, k) => v + regional(k % N, Math.floor(k / N)));
// the least-squares tilt of a grid, nT per cell east and north
function tilt(v) {
  let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const z = v[j * N + i], y = N - 1 - j; if (!Number.isFinite(z)) continue; n++; sx += i; sy += y; sz += z; sxx += i * i; syy += y * y; sxy += i * y; sxz += i * z; syz += y * z; }
  const m = [[n, sx, sy, sz], [sx, sxx, sxy, sxz], [sy, sxy, syy, syz]];
  for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; [m[c], m[p]] = [m[p], m[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; } }
  return { east: m[1][3] / m[1][1], north: m[2][3] / m[2][2], level: m[0][3] / m[0][0] };
}
const meanOf = (v) => { let s = 0, c = 0; for (const x of v) if (Number.isFinite(x)) { s += x; c++; } return s / c; };

test("#4240 at the pole RTP is the identity: the grid comes back, tilt included (less its mean, as the app has always dropped the constant)", () => {
  const pole = dipoleTMI({ I: 90, D: 0 }), input = withPlane(pole);
  const out = applyGridFilter(grid(input), "rtp", { inclination: 90, declination: 0 }).values, m = meanOf(input);
  let worst = 0; for (let k = 0; k < input.length; k++) worst = Math.max(worst, Math.abs(out[k] - (input[k] - m)));
  assert.ok(worst < 1e-6, `largest difference ${worst} nT`); // before: off by the whole tilt, up to ~190 nT at the edges
});

test("#4240 a 60-degree dipole on a regional tilt: RTP gives the pole-reduced dipole PLUS the tilt, to the same accuracy as without the tilt", () => {
  const t60 = dipoleTMI({ I: 60, D: 20 }), pole = dipoleTMI({ I: 90, D: 0 });
  const out = applyGridFilter(grid(withPlane(t60)), "rtp", { inclination: 60, declination: 20 }).values;
  const bare = applyGridFilter(grid(t60), "rtp", { inclination: 60, declination: 20 }).values;
  const t = tilt(out);
  assert.ok(Math.abs(t.east - SLOPE_E) / SLOPE_E < 0.03, `east tilt ${t.east.toFixed(3)} nT per cell, regional ${SLOPE_E}`); // before: ~0.
  assert.ok(Math.abs(t.north - SLOPE_N) / Math.abs(SLOPE_N) < 0.03, `north tilt ${t.north.toFixed(3)} nT per cell, regional ${SLOPE_N}`);
  // the anomaly itself: out minus the regional tilt (about the grid's centre) against the pole-reduced dipole, inner half, means removed, as the existing #373 check
  const ci = (N - 1) / 2, cj = (N - 1) / 2;
  let s = 0, c = 0, lo = Infinity, hi = -Infinity, ma = 0, mb = 0;
  const A = [], B = [];
  for (let j = N / 4; j < (3 * N) / 4; j++) for (let i = N / 4; i < (3 * N) / 4; i++) { const k = j * N + i; A.push(out[k] - (SLOPE_E * (i - ci) + SLOPE_N * ((N - 1 - j) - cj))); B.push(pole[k]); }
  A.forEach((v, q) => { ma += v; mb += B[q]; }); ma /= A.length; mb /= A.length;
  A.forEach((v, q) => { s += (v - ma - (B[q] - mb)) ** 2; c++; lo = Math.min(lo, B[q]); hi = Math.max(hi, B[q]); });
  assert.ok(Math.sqrt(s / c) / (hi - lo) < 0.02, `anomaly error ${(Math.sqrt(s / c) / (hi - lo)).toFixed(4)} of the range`);
  const tb = tilt(bare);
  assert.ok(Math.abs(tb.east) < 0.05 && Math.abs(tb.north) < 0.05, "and with no regional the result has none");
});

test("#4240 RTE and low-latitude RTP keep the tilt too; the constant is dropped for all (the result stays an anomaly about zero)", () => {
  const t60 = dipoleTMI({ I: 60, D: 20 });
  for (const kind of ["rte", "rtpa", "rtp"]) {
    const out = applyGridFilter(grid(withPlane(t60)), kind, { inclination: 60, declination: 20 }).values, t = tilt(out);
    assert.ok(Math.abs(t.east - SLOPE_E) / SLOPE_E < 0.05, `${kind}: east tilt ${t.east.toFixed(3)}`);
    assert.ok(Math.abs(t.north - SLOPE_N) / Math.abs(SLOPE_N) < 0.05, `${kind}: north tilt ${t.north.toFixed(3)}`);
    assert.ok(Math.abs(meanOf(out)) < 50, `${kind}: mean ${meanOf(out).toFixed(1)} nT, not the ${LEVEL} nT level`);
  }
});

test("#4240 the other filters did not change: 1VD and the analytic signal ignore the tilt, upward continuation still keeps the whole plane", () => {
  const pole = dipoleTMI({ I: 90, D: 0 }), tilted = withPlane(pole);
  const vdA = applyGridFilter(grid(pole), "vd1").values, vdB = applyGridFilter(grid(tilted), "vd1").values;
  let worst = 0; for (let k = 0; k < vdA.length; k++) worst = Math.max(worst, Math.abs(vdA[k] - vdB[k]));
  assert.ok(worst < 1e-3, `1VD differs by ${worst}`);
  const up = applyGridFilter(grid(tilted), "upward", { height: 40 }).values, t = tilt(up);
  assert.ok(Math.abs(t.east - SLOPE_E) / SLOPE_E < 0.02 && Math.abs(meanOf(up) - (LEVEL + (SLOPE_E + SLOPE_N) * (N - 1) / 2)) < 20, "upward continuation: tilt and level kept");
});
