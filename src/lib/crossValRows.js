// TASKS.csv #4963 — the hole-out check's numbers and its CSV rows (pure). crossValStats: from paired arrays of actual and estimated values,
// the mean error (estimate - actual: above 0, the estimate runs high), the RMSE, the mean absolute error and the Pearson correlation (null under
// three pairs or with no spread). crossValRows: one row per composite checked, for the CSV.
export function crossValStats(actual, estimate) {
  const n = Math.min(actual?.length || 0, estimate?.length || 0);
  let se = 0, sa = 0, me = 0, ma = 0, mb = 0;
  for (let k = 0; k < n; k++) { const e = estimate[k] - actual[k]; se += e * e; sa += Math.abs(e); me += e; ma += actual[k]; mb += estimate[k]; }
  if (!n) return { n: 0, meanError: null, rmse: null, mae: null, correlation: null };
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let k = 0; k < n; k++) { const a = actual[k] - ma, b = estimate[k] - mb; sab += a * b; saa += a * a; sbb += b * b; }
  return { n, meanError: me / n, rmse: Math.sqrt(se / n), mae: sa / n, correlation: n >= 3 && saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null };
}

export function crossValRows(r, { symbol = "value" } = {}) {
  const rows = [];
  for (let k = 0; k < (r?.n || 0); k++) {
    rows.push({ hole_id: r.holeIds[k] ?? "", x: r.xyz[3 * k], y: r.xyz[3 * k + 1], z: r.xyz[3 * k + 2], [`${symbol}_actual`]: r.actual[k], [`${symbol}_estimate`]: r.estimate[k], error: r.estimate[k] - r.actual[k] });
  }
  return rows;
}
