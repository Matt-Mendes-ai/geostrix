// TASKS.csv #5990 (Matt, 2026-12-28: "Test then build the surface") — one surface through the ore: the middle of one run at or above a grade in each hole, and a smooth sheetimport { arrMax, arrMin } from "./arrayStats.js";

// through those middles. It gives the direction the search follows (lib/surfaceFrame.js); it is not a wireframe of the lode, and finds no walls.
// Which run of a hole: not the richest one alone. With a second lode beside the first the richest run jumps from one to the other between holes, and the sheet with it
// (made-up straight vein with a parallel one 40 m off: the shell's overlap with the truth fell from 61 to 37 %; with the runs that agree with their neighbours, 61 %).
// How smooth: as smooth as it can be while it still foretells a run left out about as well as the best (a straight vein stays straight). Pure: no three.js, no DOM.
export const ORE_MIN_HOLES = 5, ORE_MAX_RUNS = 1200;
const NEAR = 14, U = (r2) => (r2 < 1e-12 ? 0 : 0.5 * r2 * Math.log(r2)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const pct = (l, q) => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };

// points: placed composites { x, y, z, value, hole_id, from, to, length }; -> [{ hole_id, runs: [{ mid, len, gt, points }] }], the holes with none left out
export function oreRuns(points, grade) {
  const by = new Map();
  for (const p of points) { const l = by.get(p.hole_id); if (l) l.push(p); else by.set(p.hole_id, [p]); }
  const out = [];
  for (const [hole_id, l] of by) {
    if (l.every((p) => Number.isFinite(p.from))) l.sort((a, b) => a.from - b.from);
    const runs = []; let r = null, prev = null;
    for (const p of l) {
      const len = p.length > 0 ? p.length : p.to > p.from ? p.to - p.from : 1;
      if (r && prev && p.from - prev.to > Math.max(len, 0.5)) r = null; // a gap ends a run
      if (p.value >= grade) { if (!r) runs.push((r = { points: [], gt: 0, len: 0 })); r.points.push(p); r.gt += p.value * len; r.len += len; } else r = null;
      prev = p;
    }
    if (!runs.length) continue;
    for (const q of runs) { const a = q.points[0], b = q.points[q.points.length - 1]; q.hole_id = hole_id; q.mid = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]; }
    out.push({ hole_id, runs });
  }
  return out;
}

// the ground each point stands for: the square of its mean distance to the nearest three, so closely drilled ground does not decide alone (drilled closer on one limb of a
// fold, the plane leant along that limb and the other one hung over it)
export function groundOf(P) {
  const d = P.map((p, i) => { const b = [Infinity, Infinity, Infinity]; for (let j = 0; j < P.length; j++) { if (j === i) continue; const e = Math.hypot(P[j][0] - p[0], P[j][1] - p[1], P[j][2] - p[2]); if (e < 0.01 || e >= b[2]) continue; if (e < b[0]) { b[2] = b[1]; b[1] = b[0]; b[0] = e; } else if (e < b[1]) { b[2] = b[1]; b[1] = e; } else b[2] = e; } const f = b.filter(Number.isFinite); return f.length ? f.reduce((s, x) => s + x, 0) / f.length : 1; }), most = 3 * pct(d, 0.5);
  return d.map((x) => Math.min(x, most) ** 2);
}
// the average plane of points (weights: how much each counts): { c, u, v, w: the axes, w across it; sd: along each }
export function planeOf(P, weights = null) {
  const W = weights || P.map(() => 1), n = W.reduce((s, x) => s + x, 0), c = [0, 1, 2].map((k) => P.reduce((s, p, i) => s + W[i] * p[k], 0) / n), a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  P.forEach((p, k) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a[i][j] += (W[k] * (p[i] - c[i]) * (p[j] - c[j])) / n; });
  for (let s = 0; s < 40; s++) {
    if (Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]) < 1e-12) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), k = 1 / Math.sqrt(t * t + 1), z = t * k;
      for (let i = 0; i < 3; i++) { const x = a[i][p], y = a[i][q]; a[i][p] = k * x - z * y; a[i][q] = z * x + k * y; }
      for (let i = 0; i < 3; i++) { const x = a[p][i], y = a[q][i]; a[p][i] = k * x - z * y; a[q][i] = z * x + k * y; }
      for (let i = 0; i < 3; i++) { const x = E[i][p], y = E[i][q]; E[i][p] = k * x - z * y; E[i][q] = z * x + k * y; }
    }
  }
  const o = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]), ax = o.map((i) => [E[0][i], E[1][i], E[2][i]]), [u] = ax; let w = ax[2];
  if (w[2] < 0 || (w[2] === 0 && w[0] < 0)) w = w.map((x) => -x); // upwards, so the same samples in another order give the same signs
  return { c, u, w, v: [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], sd: o.map((i) => Math.sqrt(Math.max(0, a[i][i]))) };
}

// A x = b, in place, m x m row by row, partial pivoting -> b, or null
function solve(A, b, m) {
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r * m + c]) > Math.abs(A[p * m + c])) p = r;
    if (Math.abs(A[p * m + c]) < 1e-12) return null;
    if (p !== c) { for (let k = c; k < m; k++) { const t = A[c * m + k]; A[c * m + k] = A[p * m + k]; A[p * m + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
    for (let r = c + 1; r < m; r++) { const f = A[r * m + c] / A[c * m + c]; if (!f) continue; for (let k = c; k < m; k++) A[r * m + k] -= f * A[c * m + k]; b[r] -= f * b[c]; }
  }
  for (let r = m - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < m; k++) s -= A[r * m + k] * b[k]; b[r] = s / A[r * m + r]; }
  return b;
}
// how far run q (its u, v, w) is from the sheet its nearest runs make without it, square to that sheet; null: too few
function missOf(Q, i, q) {
  const [u, v, w] = q, d = [];
  for (let j = 0; j < Q.length; j++) {
    if (j === i || !Q[j]) continue;
    const e = (Q[j][0] - u) ** 2 + (Q[j][1] - v) ** 2;
    if (d.length === NEAR && e >= d[NEAR - 1][0]) continue;
    let k = d.length < NEAR ? d.length : NEAR - 1; while (k > 0 && d[k - 1][0] > e) { d[k] = d[k - 1]; k--; } d[k] = [e, j];
  }
  const n = d.length; if (n < 3) return null;
  const L = Math.sqrt(d[n - 1][0]) || 1, m = n + 3, A = new Float64Array(m * m), b = new Float64Array(m), X = d.map(([, j]) => [(Q[j][0] - u) / L, (Q[j][1] - v) / L]);
  for (let a = 0; a < n; a++) { for (let c = 0; c < n; c++) A[a * m + c] = U((X[a][0] - X[c][0]) ** 2 + (X[a][1] - X[c][1]) ** 2) + (a === c ? 0.03 : 0); A[a * m + n] = A[n * m + a] = 1; A[a * m + n + 1] = A[(n + 1) * m + a] = X[a][0]; A[a * m + n + 2] = A[(n + 2) * m + a] = X[a][1]; b[a] = Q[d[a][1]][2]; }
  const s = solve(A, b, m); if (!s) return null;
  const h = (x, y) => { let t = s[n] + s[n + 1] * x + s[n + 2] * y; for (let a = 0; a < n; a++) t += s[a] * U((X[a][0] - x) ** 2 + (X[a][1] - y) ** 2); return t; }, e = 0.02, z = h(0, 0);
  return Math.abs(w - z) / Math.hypot(1, (h(e, 0) - z) / e / L, (h(0, e) - z) / e / L);
}

// one run a hole, those that make one smooth sheet; a hole whose run lies far from what its neighbours say is on another lode: left out -> { runs, left }
export function chooseRuns(holes, plane) {
  const all = holes.flatMap((h) => h.runs), { c, u, v, w } = plane;
  for (const r of all) { const d = [r.mid[0] - c[0], r.mid[1] - c[1], r.mid[2] - c[2]]; r.q = [dot(d, u), dot(d, v), dot(d, w)]; }
  const top = arrMax(all.map((r) => r.gt)), C = holes.map((h) => { const m = arrMax(h.runs.map((r) => r.gt)); return h.runs.filter((r) => r.gt >= 0.25 * m).sort((a, b) => a.q[2] - b.q[2]); }); // a stray sample is no lode
  const missAll = (S) => { const Q = S.map((r) => r && r.q); return S.map((r, i) => (r ? missOf(Q, i, r.q) ?? 0 : null)); };
  const settle = (S0) => {
    const S = S0.slice(), Q = S.map((r) => r.q);
    for (let it = 0, moved = 1; it < 12 && moved; it++) {
      moved = 0;
      for (let i = 0; i < C.length; i++) {
        if (C[i].length < 2) continue;
        let b = S[i], bc = Infinity;
        for (const r of C[i]) { const m = missOf(Q, i, r.q); if (m == null) continue; const k = Math.max(0, m - r.len / 2) - 1e-6 * (r.gt / top); if (k < bc - 1e-9) { bc = k; b = r; } }
        if (b !== S[i]) { S[i] = b; Q[i] = b.q; moved++; }
      }
    }
    const miss = missAll(S);
    return { S, miss, half: pct(miss, 0.5), gt: S.reduce((s, r) => s + r.gt, 0) };
  };
  // from the richest runs, the lowest and the highest; the smoothest result by its median miss (a higher rank is moved by the few holes beside a stray one, and a sheet that
  // crossed from one lode to the other won by it), the richest among equals
  const starts = [(R) => R.reduce((a, b) => (b.gt > a.gt ? b : a)), (R) => R[0], (R) => R[R.length - 1]].map((f) => C.map(f)), T = (C.some((R) => R.length > 1) ? starts : starts.slice(0, 1)).map(settle);
  const low = arrMin(T.map((t) => t.half)), B = T.filter((t) => t.half <= low + 0.1).reduce((a, b) => (b.gt > a.gt ? b : a));
  // far against its own neighbours' misses, not the whole sheet's: where the holes are sparse on a bend they all miss by more
  const usual = (i) => { const q = B.S[i].q; return pct(B.S.map((r, j) => [j === i ? Infinity : (r.q[0] - q[0]) ** 2 + (r.q[1] - q[1]) ** 2, B.miss[j]]).sort((a, b) => a[0] - b[0]).slice(0, 8).map((x) => x[1]), 0.5); };
  const kept = B.S.map((r, i) => (B.miss[i] <= Math.max(3 * usual(i), 6) + r.len / 2 ? r : null)), enough = kept.filter(Boolean).length >= 0.6 * kept.length;
  return { runs: (enough ? kept : B.S).filter(Boolean), left: enough ? kept.filter((r) => !r).length : 0 };
}

// a thin-plate sheet w(u, v) through Q, distances in units of `sc`, stiffness k; loo: also how far each run is from it when left out
const STIFF = [0.1, 1, 10, 100, 1000];
function sheet(Q, sc, k, loo) {
  const n = Q.length, m = n + 3, X = Q.map((q) => [q[0] / sc, q[1] / sc]), A = new Float64Array(m * m), b = new Float64Array(m);
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i * m + j] = U((X[i][0] - X[j][0]) ** 2 + (X[i][1] - X[j][1]) ** 2) + (i === j ? k : 0); A[i * m + n] = A[n * m + i] = 1; A[i * m + n + 1] = A[(n + 1) * m + i] = X[i][0]; A[i * m + n + 2] = A[(n + 2) * m + i] = X[i][1]; b[i] = Q[i][2]; }
  let miss = null;
  if (loo) { // the left-out misses come from the inverse: coefficient i over its diagonal
    const I = invert(A.slice(), m); if (!I) return null;
    miss = new Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += I[i * m + j] * b[j]; miss[i] = s / I[i * m + i]; }
    return { miss };
  }
  const s = solve(A, b, m); if (!s) return null;
  return { at: (u, v) => { const x = u / sc, y = v / sc; let t = s[n] + s[n + 1] * x + s[n + 2] * y; for (let i = 0; i < n; i++) t += s[i] * U((X[i][0] - x) ** 2 + (X[i][1] - y) ** 2); return t; } };
}
function invert(A, m) {
  const W = 2 * m, M = new Float64Array(m * W); for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) M[i * W + j] = A[i * m + j]; M[i * W + m + i] = 1; }
  for (let q = 0; q < m; q++) {
    let p = q; for (let r = q + 1; r < m; r++) if (Math.abs(M[r * W + q]) > Math.abs(M[p * W + q])) p = r;
    if (Math.abs(M[p * W + q]) < 1e-12) return null;
    if (p !== q) for (let k = q; k < W; k++) { const t = M[q * W + k]; M[q * W + k] = M[p * W + k]; M[p * W + k] = t; }
    const d = 1 / M[q * W + q]; for (let k = q; k < W; k++) M[q * W + k] *= d;
    for (let r = 0; r < m; r++) { if (r === q) continue; const f = M[r * W + q]; if (f) for (let k = q; k < W; k++) M[r * W + k] -= f * M[q * W + k]; }
  }
  const I = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) I[i * m + j] = M[i * W + m + j]; return I;
}
const spread = (l) => { const s = l.map(Math.abs).sort((a, b) => a - b), n = Math.max(1, Math.floor(0.95 * s.length)); let t = 0; for (let i = 0; i < n; i++) t += s[i]; return t / n; }; // the worst twentieth does not decide
export function stiffnessOf(Q, sc, most = 300, slack = 1.05) {
  const c = [0, 1].map((k) => Q.reduce((s, q) => s + q[k], 0) / Q.length), P = Q.length <= most ? Q : [...Q].sort((a, b) => (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 - (b[0] - c[0]) ** 2 - (b[1] - c[1]) ** 2).slice(0, most);
  const T = STIFF.map((k) => { const r = sheet(P, sc, k, true); return { k, miss: r ? spread(r.miss) : Infinity }; }), low = arrMin(T.map((t) => t.miss));
  return T.filter((t) => t.miss <= slack * low + 1e-9).pop().k; // the stiffest that is about as good
}
const nearestIn = (Q) => Q.map((q, i) => { let m = Infinity; for (let j = 0; j < Q.length; j++) if (j !== i) m = Math.min(m, Math.hypot(Q[j][0] - q[0], Q[j][1] - q[1], Q[j][2] - q[2])); return m; });
function hullOf(Q) { const P = Q.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const H = []; for (const p of L) { while (H.length > 1 && x(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return [...half(P), ...half(P.reverse())]; }

// -> { why: "few" | "line", holes } or { vertices: Float64Array, indices: Uint32Array, runs, holes, left, missM: [half, nine tenths of the runs], spacingM, stiffness }
export function surfaceThroughOre(points, grade, opts = {}) {
  const H = oreRuns(points, grade); if (H.length < ORE_MIN_HOLES) return { why: "few", holes: H.length };
  const M = H.flatMap((h) => h.runs.map((r) => r.mid)), P = planeOf(M, groundOf(M)), { c, u, v, w } = P, chosen = chooseRuns(H, P), runs = chosen.runs;
  let Q = runs.map((r) => r.q); const near = nearestIn(Q).filter((x) => x > 0.01), spacingM = pct(near, 0.5), pad = 0.8 * pct(near, 0.75);
  const wide = (k) => arrMax(Q.map((q) => q[k])) - arrMin(Q.map((q) => q[k]));
  if (runs.length < ORE_MIN_HOLES) return { why: "few", holes: runs.length };
  if (!(spacingM > 0) || Math.min(wide(0), wide(1)) < 0.5 * spacingM) return { why: "line", holes: H.length };
  while (Q.length > ORE_MAX_RUNS) { const s = Math.sqrt((wide(0) * wide(1)) / ORE_MAX_RUNS) * 1.1, B = new Map(); for (const q of Q) { const k = `${Math.floor(q[0] / s)},${Math.floor(q[1] / s)}`, b = B.get(k) || B.set(k, [0, 0, 0, 0]).get(k); for (let i = 0; i < 3; i++) b[i] += q[i]; b[3]++; } const T = [...B.values()].map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3]]); if (T.length >= Q.length) break; Q = T; }
  const stiffness = opts.stiffness || stiffnessOf(Q, spacingM), S = sheet(Q, spacingM, stiffness), hull = hullOf(Q);
  if (!S) return { why: "line", holes: H.length };
  const inside = (a, b) => { for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length]; if ((q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]) < 0) return false; } return true; };
  const cells = 26000, u0 = arrMin(Q.map((q) => q[0])) - pad, v0 = arrMin(Q.map((q) => q[1])) - pad, U1 = wide(0) + 2 * pad, V1 = wide(1) + 2 * pad, cell = Math.max(spacingM / 7, Math.sqrt((U1 * V1) / cells)), nu = Math.ceil(U1 / cell) + 1, nv = Math.ceil(V1 / cell) + 1;
  const id = new Int32Array(nu * nv).fill(-1), V = [], I = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = u0 + i * cell, b = v0 + j * cell; if (!inside(a, b) && !Q.some((q) => (q[0] - a) ** 2 + (q[1] - b) ** 2 <= pad * pad)) continue; const z = S.at(a, b); id[i + nu * j] = V.length / 3; for (let k = 0; k < 3; k++) V.push(c[k] + a * u[k] + b * v[k] + z * w[k]); }
  for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) { const a = id[i + nu * j], b = id[i + 1 + nu * j], d = id[i + nu * (j + 1)], e = id[i + 1 + nu * (j + 1)]; if (a >= 0 && b >= 0 && e >= 0) I.push(a, b, e); if (a >= 0 && e >= 0 && d >= 0) I.push(a, e, d); }
  const R = runs.map((r) => r.q), miss = runs.map((r, i) => missOf(R, i, r.q) ?? 0);
  return { vertices: Float64Array.from(V), indices: Uint32Array.from(I), runs: runs.map((r) => ({ hole_id: r.hole_id, mid: r.mid, len: r.len, a: r.points[0], b: r.points[r.points.length - 1] })), holes: H.length, left: chosen.left, missM: [pct(miss, 0.5), pct(miss, 0.9)], runM: pct(runs.map((r) => r.len), 0.5), spacingM, stiffness };
}
