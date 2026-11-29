// TASKS.csv #4108 (Matt: 'results are right') — Geophysics' numbers against known answers, synthetic only:
// - the grid filters on a buried sphere, whose fields are known in closed form: upward continuation (the field at the greater height),
//   the first vertical derivative, the tilt derivative, the analytic signal, and RTP (an inclined field's dipole made the pole's);
// - the DC / IP geometric factors of the standard arrays and the apparent resistivity K x V / I;
// - the TEM late-time decay constant of an exponential decay;
// - the units each product is labelled with.
// The grid filters work on north-first grids: row 0 is the northern edge. Errors are measured over the middle of the grid (the FFT's
// padding and taper act at the edges, as they do on real data).
import test from "node:test";
import assert from "node:assert/strict";
import { applyGridFilter, filterOutputUnits } from "../src/lib/gridFilters.js";
import { apparentResistivity } from "../src/lib/dcip.js";
import { geometricFactor } from "../src/lib/res2dinv.js";
import { decayTau } from "../src/lib/temLines.js";
import { SURVEY_METHODS } from "../src/lib/geophysSurveys.js";

const N = 128, D = 20; // 128 x 128 nodes at 20 m: 2.54 km square
const X0 = (N - 1) * D / 2, Y0 = X0; // the sphere under the centre
const ZC = 150; // its centre 150 m below the observation plane
const G = 6.674e-11, MASS = 1e9; // kg
// the vertical attraction (positive down, the Bouguer convention) at height h above the plane, mGal
const gz = (x, y, h = 0) => { const dz = ZC + h, r2 = (x - X0) ** 2 + (y - Y0) ** 2 + dz * dz; return (G * MASS * dz) / r2 ** 1.5 * 1e5; };
// a grid of f(x, y), north-first
const grid = (f) => { const v = new Float64Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v[j * N + i] = f(i * D, (N - 1 - j) * D); return { nx: N, ny: N, dx: D, dy: D, values: v }; };
// the largest error over the middle half, as a share of the truth's largest magnitude there
function relErr(got, truth) {
  let e = 0, m = 0;
  for (let j = N / 4; j < (3 * N) / 4; j++) for (let i = N / 4; i < (3 * N) / 4; i++) { const k = j * N + i; e = Math.max(e, Math.abs(got[k] - truth[k])); m = Math.max(m, Math.abs(truth[k])); }
  return e / m;
}
const at = (g, x, y) => g[(N - 1 - Math.round(y / D)) * N + Math.round(x / D)];

test("#4108 upward continuation by 100 m gives the sphere's field 100 m higher", () => {
  const out = applyGridFilter(grid((x, y) => gz(x, y)), "upward", { height: 100 }).values;
  const err = relErr(out, grid((x, y) => gz(x, y, 100)).values);
  assert.ok(err < 0.02, `max error ${(100 * err).toFixed(2)} % of the peak`);
});

test("#4108 the first vertical derivative is the analytic -d(gz)/dh (positive over the dense sphere), per metre", () => {
  const vd = (x, y) => { const r2 = (x - X0) ** 2 + (y - Y0) ** 2 + ZC * ZC; return G * MASS * (3 * ZC * ZC / r2 ** 2.5 - 1 / r2 ** 1.5) * 1e5; }; // mGal/m
  const out = applyGridFilter(grid((x, y) => gz(x, y)), "vd1").values;
  const err = relErr(out, grid(vd).values);
  assert.ok(err < 0.03, `max error ${(100 * err).toFixed(2)} % of the peak`);
  assert.ok(at(out, X0, Y0) > 0, "positive over the body");
  assert.ok(Math.abs(at(out, X0, Y0) - (2 * G * MASS) / ZC ** 3 * 1e5) / ((2 * G * MASS) / ZC ** 3 * 1e5) < 0.03, "2GM / z^3 over the centre");
});

test("#4108 the tilt derivative is atan(VD / HGM): steep over the body, 0 where the VD changes sign (r = z sqrt 2), within 2 deg out to 3 depths", () => {
  const vd = (x, y) => { const r2 = (x - X0) ** 2 + (y - Y0) ** 2 + ZC * ZC; return G * MASS * (3 * ZC * ZC / r2 ** 2.5 - 1 / r2 ** 1.5); };
  const hg = (x, y) => { const rho = Math.hypot(x - X0, y - Y0), r2 = rho * rho + ZC * ZC; return (3 * G * MASS * ZC * rho) / r2 ** 2.5; };
  const truth = grid((x, y) => (Math.atan2(vd(x, y), hg(x, y)) * 180) / Math.PI).values;
  const out = applyGridFilter(grid((x, y) => gz(x, y)), "tilt").values;
  // degrees, out to 3 depths: beyond that the anomaly is under 2 % of its peak, and the tilt (a ratio) magnifies the FFT's edge effects
  // there (measured: 3 deg at 4 depths, 7 deg at 6): what the tilt is read for (the body's edge, at its zero) is well inside
  let worst = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (Math.hypot(i * D - X0, (N - 1 - j) * D - Y0) > 3 * ZC) continue; worst = Math.max(worst, Math.abs(out[k] - truth[k])); }
  assert.ok(worst < 2, `worst ${worst.toFixed(2)} deg`);
  // the zero crossing (the edge the tilt marks) where VD = 0: r = z sqrt 2
  const z0 = ZC * Math.SQRT2, nodeAt = (r) => at(out, X0 + Math.round(r / D - 0.5) * D + D / 2, Y0 + D / 2);
  assert.ok(nodeAt(z0 - 2 * D) > 0 && nodeAt(z0 + 2 * D) < 0, `the tilt changes sign within 2 cells of ${z0.toFixed(0)} m`);
  assert.ok(at(out, X0 + 2.5 * ZC, Y0) < 0 && at(out, X0 + 0.3 * ZC, Y0) > 60, "negative outside the body's edge, steep over it");
});

test("#4108 the analytic signal is sqrt(VD^2 + HGM^2), peaked over the body", () => {
  const as = (x, y) => { const rho = Math.hypot(x - X0, y - Y0), r2 = rho * rho + ZC * ZC; const vd = G * MASS * (3 * ZC * ZC / r2 ** 2.5 - 1 / r2 ** 1.5), hg = (3 * G * MASS * ZC * rho) / r2 ** 2.5; return Math.hypot(vd, hg) * 1e5; };
  const out = applyGridFilter(grid((x, y) => gz(x, y)), "as").values;
  assert.ok(relErr(out, grid(as).values) < 0.03);
});

// the total-field anomaly of an induced dipole (a small magnetic sphere) at depth ZC, field inclination I and declination D (degrees)
function tmi(Ideg, Ddeg) {
  const I = (Ideg * Math.PI) / 180, Dd = (Ddeg * Math.PI) / 180;
  const b0 = [Math.cos(I) * Math.sin(Dd), Math.cos(I) * Math.cos(Dd), -Math.sin(I)]; // east, north, up
  return (x, y) => {
    const d = [x - X0, y - Y0, ZC], r = Math.hypot(...d), rh = d.map((c) => c / r), mr = b0[0] * rh[0] + b0[1] * rh[1] + b0[2] * rh[2];
    const B = [0, 1, 2].map((c) => (3 * mr * rh[c] - b0[c]) / r ** 3);
    return 1e9 * (B[0] * b0[0] + B[1] * b0[1] + B[2] * b0[2]);
  };
}

test("#4108 RTP turns an inclined field's dipole into the pole's: peak back over the body, the shape of the vertical-field anomaly", () => {
  for (const [I, Dd] of [[60, 0], [55, 30], [-50, -20]]) { // north, a declination east, the southern hemisphere with a declination west
    const out = applyGridFilter(grid(tmi(I, Dd)), "rtp", { inclination: I, declination: Dd }).values;
    const pole = grid(tmi(I < 0 ? -90 : 90, 0)).values; // a vertical field (down in the north, up in the south: the same anomaly)
    const err = relErr(out, pole);
    assert.ok(err < 0.05, `I ${I}, D ${Dd}: max error ${(100 * err).toFixed(2)} % of the pole anomaly's peak`);
    let k = 0; for (let q = 1; q < out.length; q++) if (out[q] > out[k]) k = q;
    const px = (k % N) * D, py = (N - 1 - Math.floor(k / N)) * D;
    assert.ok(Math.hypot(px - X0, py - Y0) <= D, `I ${I}, D ${Dd}: RTP peak at (${px}, ${py}), the body at (${X0}, ${Y0})`);
  }
});

test("#4108 DC / IP: the standard arrays' geometric factors and apparent resistivity K x V / I", () => {
  const a = 25, close = (x, y) => Math.abs(x - y) / Math.abs(y) < 1e-9;
  // Wenner: A M N B at 0, a, 2a, 3a -> K = 2 pi a
  assert.ok(close(geometricFactor([0, 3 * a, a, 2 * a]), 2 * Math.PI * a));
  // dipole-dipole: B A (dipole a) ... M N (dipole a), n a apart -> K = pi n (n+1) (n+2) a
  for (const n of [1, 2, 4]) assert.ok(close(Math.abs(geometricFactor([a, 0, (n + 1) * a, (n + 2) * a])), Math.PI * n * (n + 1) * (n + 2) * a), `dipole-dipole n=${n}`);
  // pole-dipole: A at 0, B at infinity, M N at n a and (n+1) a -> K = 2 pi n (n+1) a
  for (const n of [1, 3]) assert.ok(close(Math.abs(geometricFactor([0, null, n * a, (n + 1) * a])), 2 * Math.PI * n * (n + 1) * a), `pole-dipole n=${n}`);
  // Schlumberger: A B at -L, +L, M N at -l, +l -> K = pi (L^2 - l^2) / (2 l)
  const L = 100, l = 5;
  assert.ok(close(Math.abs(geometricFactor([-L, L, -l, l])), (Math.PI * (L * L - l * l)) / (2 * l)));
  // the apparent resistivity of a uniform half-space is its resistivity, from the potentials of the same geometry
  const rho = 350, I = 2; // ohm.m, A
  const V = (A, B, M, Nn) => ((rho * I) / (2 * Math.PI)) * (1 / Math.abs(A - M) - (B == null ? 0 : 1 / Math.abs(B - M)) - 1 / Math.abs(A - Nn) + (B == null ? 0 : 1 / Math.abs(B - Nn)));
  for (const g of [[0, 3 * a, a, 2 * a], [a, 0, 3 * a, 4 * a], [0, null, 2 * a, 3 * a], [-L, L, -l, l]]) {
    const v = V(...g); // volts
    assert.ok(close(apparentResistivity(g[0], g[1], g[2], g[3], v * 1000, I), rho), `rho_a for ${JSON.stringify(g)}`);
  }
});

test("#4108 TEM: the late-time decay constant of V = A exp(-t / tau) is tau, in the gates' unit (ms)", () => {
  const times = Array.from({ length: 20 }, (_, k) => 0.1 * 1.3 ** k); // 0.1 to ~14 ms
  for (const tau of [0.5, 2, 8]) {
    const r = decayTau(times, times.map((t) => 5e3 * Math.exp(-t / tau)));
    assert.ok(Math.abs(r.tau - tau) / tau < 1e-9 && r.r2 > 0.999999, `tau ${tau}: got ${r?.tau}`);
  }
  // an early-time power-law segment before the exponential tail does not bias it: the fit uses the later half
  const tau = 3, v = times.map((t) => (t < 1 ? 50 * t ** -1.5 : 0) + 5e3 * Math.exp(-t / tau));
  assert.ok(Math.abs(decayTau(times, v).tau - tau) / tau < 0.05);
  assert.equal(decayTau(times, times.map(() => -1)), null, "no positive readings: no decay constant");
});

test("#4108 units: each filter product and survey kind says its unit", () => {
  assert.deepEqual(filterOutputUnits("vd1", "nT"), { units: "nT/m", scale: 1 });
  assert.deepEqual(filterOutputUnits("vd1", "mGal"), { units: "mGal/km", scale: 1000 }, "a gravity derivative is published per km");
  assert.deepEqual(filterOutputUnits("vd1", "mGal", "E"), { units: "E", scale: 10000 }, "1 mGal/m = 10,000 Eötvös");
  assert.deepEqual(filterOutputUnits("tilt", "nT"), { units: "degrees", scale: 1 });
  assert.deepEqual(filterOutputUnits("upward", "nT"), { units: "nT", scale: 1 });
  assert.deepEqual(filterOutputUnits("rtp", "nT"), { units: "nT", scale: 1 });
  assert.deepEqual(filterOutputUnits("tiltdepth", "nT"), { units: "m", scale: 1 });
  const u = Object.fromEntries(Object.entries(SURVEY_METHODS).map(([k, v]) => [k, v.units]));
  assert.equal(u.mag, "nT"); assert.equal(u.mag_1vd, "nT/m"); assert.equal(u.grav, "mGal"); assert.equal(u.em_tau, "ms");
  assert.equal(u.ip, "mV/V"); assert.equal(u.res, "Ω·m"); assert.equal(u.mt_phase, "°"); assert.equal(u.rad_k, "%");
});
