// TASKS.csv #1130 — Matt: "structures on cross sections should be drawn as lines pointing towards the dip direction not
// circles, for measurements without a beta we should come up with a most likely trend and then have a 'penumbra-like'
// cone around the measurement indicating other possible orientations".
//
// An alpha-only pick (angle to the core axis, no beta) fixes the plane only up to a rotation about the hole: every
// beta gives a plane at that alpha. Swept over beta, those planes cut the section plane at a FAN of apparent dips.
// The most likely one is the beta whose pole is nearest the mean pole of the oriented picks of the same structure
// type (else of every oriented pick); with no oriented picks it is the middle of the fan. The fan is what the
// section draws faintly around it.
import { holeDirection, referenceLine, poleFromAlphaBeta, poleFromDipDD, dipDDFromPole } from "./coreOrientation.js";

const D2R = Math.PI / 180, R2D = 180 / Math.PI;

// apparent dip (deg, signed: + = down towards B) of a plane on a section of azimuth secAz
// TASKS.csv #4790 — the plane's trace is the line where it meets the section: pole x section normal. A vertical plane striking along the
// section has no such line (|pole x normal| ~ 0) and gives null; atan(tan(dip) cos(ddir - secAz)) turned the rounding of that case into
// 45° or -71.6° depending on how the dip direction was written.
export function apparentDipOn(dipDeg, dipDirDeg, secAz) {
  if (![dipDeg, dipDirDeg, secAz].every(Number.isFinite)) return null;
  const n = poleFromDipDD(dipDirDeg, dipDeg), s = secAz * D2R, u = [Math.sin(s), Math.cos(s), 0], w = [Math.cos(s), -Math.sin(s), 0];
  const d = [n[1] * w[2] - n[2] * w[1], n[2] * w[0] - n[0] * w[2], n[0] * w[1] - n[1] * w[0]];
  if (Math.hypot(d[0], d[1], d[2]) < 1e-6) return null;
  const along = d[0] * u[0] + d[1] * u[1], sign = along < 0 ? -1 : 1;
  if (Math.abs(along) < 1e-12) return 90; // a vertical trace
  return Math.atan2(-d[2] * sign, along * sign) * R2D;
}

// mean pole of oriented picks ([{ dip, azimuth }]); null when none or no clear fabric.
// TASKS.csv #4781 — it flipped each pole against the running sum of the ones before it, so the order of the rows decided the answer
// (75° toward 0 / 60 / 130 gave 83° toward 3, reversed 66° toward 62). It is now the principal axis of the poles' orientation tensor
// T = (1/n) sum(v v^T) (Woodcock 1977): a pole has no sign, and neither the order nor the sign of the rows changes T (the poles are also
// summed in a fixed order, so the result is the same to the bit). Eigenvalues S1 >= S2 >= S3 (sum 1): a clear fabric needs S1 >= 0.7
// (a cluster within about 30°) and S2 <= 0.2 (not a girdle or two sets); random readings pass 20 % of the time at n = 3, 6 % at n = 5
// and never at n = 10, a Fisher cluster of kappa 10 about 90 %.
export const FABRIC_S1 = 0.7, FABRIC_S2 = 0.2;
export function poleFabric(picks) {
  const ps = (picks || []).filter((p) => Number.isFinite(p.dip) && Number.isFinite(p.azimuth)).map((p) => poleFromDipDD(p.azimuth, p.dip))
    .map((v) => (v[2] < 0 || (v[2] === 0 && (v[1] < 0 || (v[1] === 0 && v[0] < 0))) ? v.map((c) => -c) : v))
    .sort((u, v) => u[0] - v[0] || u[1] - v[1] || u[2] - v[2]);
  if (!ps.length) return null;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const v of ps) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += (v[i] * v[j]) / ps.length;
  for (let sweep = 0; sweep < 60; sweep++) { // Jacobi rotations on the symmetric 3 x 3
    let p = 0, q = 1;
    if (Math.abs(A[0][2]) > Math.abs(A[p][q])) { p = 0; q = 2; }
    if (Math.abs(A[1][2]) > Math.abs(A[p][q])) { p = 1; q = 2; }
    if (Math.abs(A[p][q]) < 1e-15) break;
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
  }
  const e = [0, 1, 2].map((i) => ({ s: A[i][i], v: [V[0][i], V[1][i], V[2][i]] })).sort((x, y) => y.s - x.s);
  const len = Math.hypot(...e[0].v) || 1, axis = e[0].v.map((c) => (c / len) * (e[0].v[2] < 0 ? -1 : 1));
  return { axis, s1: e[0].s, s2: e[1].s, s3: e[2].s, n: ps.length };
}
export function meanPole(picks) {
  const f = poleFabric(picks);
  return f && f.s1 >= FABRIC_S1 && f.s2 <= FABRIC_S2 ? f.axis : null;
}

// TASKS.csv #5007 (audit 33) — the prior for an alpha-only pick on a section: the mean pole of the oriented readings of the SAME type that the
// section draws (eligible(row): its holes, visible). It took every row, hidden ones and holes off the section included, and every type when its own
// had none, so an unrelated reading could reverse the suggested dip. -> (type) => mean pole or null (null: the middle of the fan, as labelled)
export function sectionPriorFor(rows, eligible = () => true) {
  const oriented = (rows || []).filter((s) => Number.isFinite(s.dip) && Number.isFinite(s.azimuth) && eligible(s)), byType = new Map();
  return (v) => { if (!byType.has(v)) byType.set(v, meanPole(oriented.filter((s) => s.value === v))); return byType.get(v); };
}

// alphaDeg, hole direction at the pick (azimuth, dip below horizontal, deg), section azimuth, prior mean pole (or null)
// -> { fan: [apparent dips, one per 10° of beta that has a trace], likely, likelyFrom: "prior" | "fan" | "parallel" (likely null) } or null
export function alphaOnlyFan(alphaDeg, holeAzDeg, holeDipDeg, secAz, prior = null, stepDeg = 10) {
  if (![alphaDeg, holeAzDeg, holeDipDeg, secAz].every(Number.isFinite) || alphaDeg < 0 || alphaDeg > 90) return null;
  const hd = holeDirection(holeAzDeg, holeDipDeg);
  const ref = referenceLine(hd) || [1, 0, 0]; // any line across the core: beta is swept through 360° anyway
  const fan = [];
  let best = null, bestDot = -1;
  for (let b = 0; b < 360; b += stepDeg) {
    const pole = poleFromAlphaBeta(alphaDeg, b, hd, ref);
    const { dipDeg, dipDirDeg } = dipDDFromPole(pole);
    const ad = apparentDipOn(dipDeg, dipDirDeg, secAz);
    if (ad == null) continue; // #4790 — this beta's plane lies along the section: no trace
    fan.push(ad);
    if (prior) { const d = Math.abs(pole[0] * prior[0] + pole[1] * prior[1] + pole[2] * prior[2]) / (Math.hypot(...pole) || 1); if (d > bestDot) { bestDot = d; best = ad; } }
  }
  if (best != null) return { fan, likely: best, likelyFrom: "prior" };
  if (!fan.length) return { fan, likely: null, likelyFrom: "parallel" }; // #4790 — every possible plane lies along the section
  const sorted = fan.slice().sort((a, b) => a - b);
  return { fan, likely: sorted[sorted.length >> 1], likelyFrom: "fan" };
}
