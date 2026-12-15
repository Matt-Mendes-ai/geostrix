// TASKS.csv #4964 (Matt, 2026-12-14, after the PyVista post on pyvista-krige: the idea of kriging with a drift, no code from it) — a linear drift
// (trend) for kriging: grade that rises or fades with elevation, or across the deposit. Ordinary kriging bends back to the local mean where the
// samples thin out; universal kriging carries the gradient. The drift is in REAL coordinates (wx / wy / wz under a structural trend's search
// frame), so "elevation" is elevation whatever the search ellipsoid. Pure.
//   DRIFT_TERMS: the drift choices and their linear terms ("none" = ordinary kriging).
//   fitDrift(points, terms): the least-squares plane (or line in z) through the values -> { at(x, y, z), coef, centre, scale } or null (too few
//     points, or no spread along a term).
//   detrendPoints(points, terms): the residuals (value minus the fitted drift) for the variogram, which must be fitted to them under a drift;
//     -> { points, drift } (points unchanged and drift null when it cannot be fitted).
export const DRIFT_TERMS = { none: [], z: ["z"], xyz: ["x", "y", "z"] };
export const driftTermsOf = (d) => DRIFT_TERMS[d] || [];
const coord = (p, t) => (t === "x" ? p.wx ?? p.x : t === "y" ? p.wy ?? p.y : p.wz ?? p.z);

// Gaussian elimination with partial pivoting on a small dense system (m <= 4 here); null when singular at `tol`
export function solveSmall(A, b, m, tol = 1e-12) {
  A = Float64Array.from(A); const r = Float64Array.from(b);
  for (let c = 0; c < m; c++) {
    let piv = c, best = Math.abs(A[c * m + c]);
    for (let i = c + 1; i < m; i++) { const v = Math.abs(A[i * m + c]); if (v > best) { best = v; piv = i; } }
    if (best < tol) return null;
    if (piv !== c) { for (let k = 0; k < m; k++) { const t = A[c * m + k]; A[c * m + k] = A[piv * m + k]; A[piv * m + k] = t; } const t = r[c]; r[c] = r[piv]; r[piv] = t; }
    for (let i = c + 1; i < m; i++) { const f = A[i * m + c] / A[c * m + c]; if (f === 0) continue; for (let k = c; k < m; k++) A[i * m + k] -= f * A[c * m + k]; r[i] -= f * r[c]; }
  }
  const x = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) { let s = r[i]; for (let k = i + 1; k < m; k++) s -= A[i * m + k] * x[k]; x[i] = s / A[i * m + i]; }
  return x.every(Number.isFinite) ? x : null;
}

export function fitDrift(points, terms) {
  const K = terms?.length || 0, pts = (points || []).filter((p) => Number.isFinite(p.value));
  if (!K || pts.length < K + 2) return null;
  const centre = {}, scale = {};
  for (const t of terms) {
    let s = 0; for (const p of pts) s += coord(p, t); centre[t] = s / pts.length;
    let v = 0; for (const p of pts) v += (coord(p, t) - centre[t]) ** 2; scale[t] = Math.sqrt(v / pts.length);
    if (!(scale[t] > 1e-6)) return null; // no spread along this term: it cannot be fitted
  }
  const m = K + 1, A = new Float64Array(m * m), b = new Float64Array(m), f = new Float64Array(m);
  for (const p of pts) {
    f[0] = 1; for (let k = 0; k < K; k++) f[k + 1] = (coord(p, terms[k]) - centre[terms[k]]) / scale[terms[k]];
    for (let i = 0; i < m; i++) { b[i] += f[i] * p.value; for (let j = 0; j < m; j++) A[i * m + j] += f[i] * f[j]; }
  }
  const coef = solveSmall(A, b, m, 1e-9 * pts.length);
  if (!coef) return null;
  const at = (x, y, z) => { const c = { x, y, z }; let v = coef[0]; for (let k = 0; k < K; k++) v += coef[k + 1] * (c[terms[k]] - centre[terms[k]]) / scale[terms[k]]; return v; };
  return { at, coef: Array.from(coef), centre, scale, terms: [...terms] };
}

export function detrendPoints(points, terms) {
  const drift = fitDrift(points, terms);
  if (!drift) return { points, drift: null };
  return { points: points.map((p) => (Number.isFinite(p.value) ? { ...p, value: p.value - drift.at(p.wx ?? p.x, p.wy ?? p.y, p.wz ?? p.z) } : p)), drift };
}
