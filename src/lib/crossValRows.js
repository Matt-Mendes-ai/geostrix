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
    rows.push({ hole_id: r.holeIds[k] ?? "", x: r.xyz[3 * k], y: r.xyz[3 * k + 1], z: r.xyz[3 * k + 2], [`${symbol}_actual`]: r.actual[k], [`${symbol}_estimate`]: r.estimate[k], error: r.estimate[k] - r.actual[k],
      [`${symbol}_other_holes_average`]: r.average[k], ...(r.domains ? { domain_logged: r.domains.logged[k] ?? "", domain_used: r.domains.used[k] ?? "" } : {}) }); // #5481
  }
  return rows;
}

// TASKS.csv #5481 — the run's settings as the CSV's header lines, so a check can be told from another and done again. run: { opts } as the check took them;
// params: the estimate's record (composites, cap, unit, search ellipsoid).
const WEIGHTING = { nn: "nearest composite", idw1: "inverse distance", idw2: "inverse distance squared", idw3: "inverse distance cubed", mls1: "moving least squares", ok: "ordinary kriging" };
export function crossValSettings(run, params = {}, keptFit = 0) {
  const o = run?.opts || {}, p = params || {}, t = p.searchTrend, hg = o.highGrade, v = o.method === "ok" ? o.variogram : null;
  const per = [o.minHoles > 1 ? Math.max(1, Math.ceil(o.maxSamples / o.minHoles)) : null, o.maxPerHole > 0 ? Math.floor(o.maxPerHole) : null].filter((x) => x != null); // perHoleCap's rule (estimation.js imports this file)
  return [
    `Search: radius ${p.searchRadiusWasUnlimited ? "not limited" : `${o.searchRadius} m`}, ${o.minSamples} to ${o.maxSamples} composites, at least ${o.minHoles || 1} hole(s)${per.length ? `, at most ${per.reduce((a, b) => Math.min(a, b))} per hole` : ""}`
      + (t ? `; ellipsoid ${t.ellipsoidM.join(" x ")} m, dip ${t.dip} towards ${t.dipAzimuth}, pitch ${t.pitch}` : "") + (hg ? `; composites at or above ${hg.min}${p.unit ? ` ${p.unit}` : ""} within ${Math.round(hg.radiusM)} m` : "")
      + (o.restrictToDomain ? `; only composites of the nearest composite's domain${o.noCodeAsDomain ? " (no code: a domain of its own)" : ""}` : "")
      + (p.heightsFrom ? `; heights from "${p.heightsFrom.name}" (built from every hole, the left-out one too, so the error can read low)` : "") /* #5543 */,
    `Composites: ${p.compositeLengthM ? `${p.compositeLengthM} m` : "the samples as they are"}${p.capValue != null ? `, capped at ${p.capValue}${p.unit ? ` ${p.unit}` : ""}` : ", not capped"}`,
    `Weighting: ${WEIGHTING[o.method] || o.method}${/^idw/.test(o.method) && o.lengthWeight !== false ? ", each composite by its length and coverage" : ""} | Transform: ${o.log10 ? "log10, back in data units" : "none"}`,
    v && Number.isFinite(v.range) ? `Variogram: ${v.model}, nugget ${v.nugget}, sill ${v.sill}, range ${v.range} m. ${o.refitVariogram && v.fitted ? `These are the run's values; for the check it was fitted again without each left-out hole${keptFit > 0 ? ` (${keptFit} hole(s) kept the full fit)` : ""}.` : v.fitted ? "It was fitted once on every hole, the left-out one's composites too, so the error can read slightly low." : "It was entered, not fitted by the check."}` : null,
    v && o.drift && o.drift !== "none" ? `Drift: ${o.drift}, refitted without the left-out hole` : null,
  ].filter(Boolean);
}
