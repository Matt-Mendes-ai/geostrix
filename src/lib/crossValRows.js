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

export const sigText = (v) => (v == null || !Number.isFinite(v) ? "—" : (Math.abs(v) < 5e-4 ? 0 : Number(v.toPrecision(3))).toLocaleString()); // < 5e-4: shown as 0 (a tiny negative mean error read "-0")

// TASKS.csv #6128 (Codex, spatial review of 0.2.49) — where the kriging system has no unique solution the estimator falls back to inverse distance and says so; the check kept the value
// only, so the score was called kriging's. r.how (crossValidate): each pair's way, an index into HOW; only there when some fell back. -> null | { kriged, exact, idw: they add up to
// the scored, rmse: of the kriged alone, in the units r is in (null: none) }
export const HOW = ["kriging", "composite at the same place", "inverse distance (no unique kriging solution)"];
export function krigedAlone(r) {
  if (!r?.how) return null;
  const c = [0, 0, 0]; let se = 0;
  for (let k = 0; k < r.n; k++) { c[r.how[k]]++; if (r.how[k] === 0) se += (r.estimate[k] - r.actual[k]) ** 2; }
  return { kriged: c[0], exact: c[1], idw: c[2], rmse: c[0] ? Math.sqrt(se / c[0]) : null };
}
export const krigedLine = (q, f) => `estimated by kriging ${q.kriged}, from a composite at the same place ${q.exact}, by inverse distance ${q.idw} (no unique kriging solution)${q.rmse == null ? "" : ` | RMSE of the kriged alone ${f(q.rmse)}`}`;

// TASKS.csv #5987 — what stays with the block model made from the run (params.holeOutCheck): the figures, never the pairs, with their own element and unit (a
// model can be told another later). run: { opts } as the check took them; r: its result with the statistics, in data units; null when nothing was scored.
export const FIT_ALL = "fitted once on every hole", FIT_EACH = "fitted again without each left-out hole", FIT_TYPED = "entered";
export function holeOutRecord(run, r, { element = null, unit = null } = {}) {
  if (!(r?.n > 0)) return null;
  const o = run?.opts || {}, v = o.method === "ok" ? o.variogram : null, each = !!(v?.fitted && o.refitVariogram);
  return { element, unit, method: o.method, holesScored: r.holesScored, holes: r.totalHoles, compositesScored: r.n, composites: r.totalPoints, rmse: r.rmse, averageRmse: r.averageRmse, correlation: r.correlation, ...(r.how ? { by: krigedAlone(r) } : {}) /* #6128 */,
    ...(v ? { variogram: each ? FIT_EACH : v.fitted ? FIT_ALL : FIT_TYPED } : {}), ...(each ? { holesKeptFullFit: r.keptFit || 0 } : {}), ...(r.surfaceMade ? { surface: sawAll(r) ? SURFACE_ALL : SURFACE_EACH } : {}) /* #5990 */ };
}
// TASKS.csv #5990 — a surface GeoStrix drew through the ore: made again without each left-out hole, or not (then the error reads low). sawAll: also when some holes kept the full one
export const SURFACE_ALL = "drawn through every hole's ore, the left-out one's too: the error reads low", SURFACE_EACH = "drawn again without each left-out hole";
export const sawAll = (r) => r.surfaceMade === "all" || r.keptSurface > 0;
// the window's mark: the estimate does no better than the plain average of the other holes
export const noBetter = (r) => r.rmse >= r.averageRmse;
export function holeOutLine(k) { // the exports' line, to four figures (the screen's 0.0004 is a 0)
  const f = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "not known");
  return `Hole-out check (${[k.element, k.method].filter(Boolean).join(", ")}): ${k.holesScored} of ${k.holes} holes and ${k.compositesScored} of ${k.composites} composites scored, each hole from the others | RMSE ${f(k.rmse)}${k.unit ? ` ${k.unit}` : ""} (the plain average of the other holes: ${f(k.averageRmse)}${noBetter(k) ? "; the estimate is no better than it" : ""}) | correlation ${f(k.correlation)}`
    + (k.by ? ` | ${krigedLine(k.by, f)}` : "") /* #6128 */
    + (k.variogram ? ` | variogram ${k.variogram}${k.holesKeptFullFit > 0 ? `; ${k.holesKeptFullFit} hole(s) kept the full fit` : ""}` : "") + (k.surface ? ` | surface ${k.surface}` : "");
}

// TASKS.csv #5988 — the errors by hole, worst first by share: the hole's part (0-1) of the total squared error of the composites scored. -> [{ hole, n, rmse,
// averageRmse (the plain average's, on the same composites), share }]. A composite with no hole is one of its own, as crossValidate takes it.
export function errorsByHole(r) {
  const by = new Map(); let total = 0;
  for (let k = 0; k < (r?.n || 0); k++) {
    const hole = r.holeIds[k] ?? null, key = hole ?? k, e = (r.estimate[k] - r.actual[k]) ** 2, a = (r.average[k] - r.actual[k]) ** 2;
    let h = by.get(key); if (!h) by.set(key, (h = { hole, n: 0, e: 0, a: 0 }));
    h.n++; h.e += e; h.a += a; total += e;
  }
  return [...by.values()].sort((x, y) => y.e - x.e || String(x.hole).localeCompare(String(y.hole), "en", { numeric: true }))
    .map(({ hole, n, e, a }) => ({ hole, n, rmse: Math.sqrt(e / n), averageRmse: Math.sqrt(a / n), share: total > 0 ? e / total : 0 }));
}

export function crossValRows(r, { symbol = "value" } = {}) {
  const rows = [], byHole = errorsByHole(r), of = new Map(byHole.map((h) => [h.hole, h])), total = byHole.reduce((t, h) => t + h.n * h.rmse ** 2, 0); // #5988
  const own = (k) => { // the row's hole; with no hole, the composite itself
    const h = r.holeIds[k] != null ? of.get(r.holeIds[k]) : null, e = Math.abs(r.estimate[k] - r.actual[k]);
    return h || { n: 1, rmse: e, averageRmse: Math.abs(r.average[k] - r.actual[k]), share: total > 0 ? e * e / total : 0 };
  };
  for (let k = 0; k < (r?.n || 0); k++) {
    const h = own(k);
    rows.push({ hole_id: r.holeIds[k] ?? "", x: r.xyz[3 * k], y: r.xyz[3 * k + 1], z: r.xyz[3 * k + 2], [`${symbol}_actual`]: r.actual[k], [`${symbol}_estimate`]: r.estimate[k], ...(r.how ? { estimated_by: HOW[r.how[k]] } : {}) /* #6128 */, error: r.estimate[k] - r.actual[k],
      [`${symbol}_other_holes_average`]: r.average[k], hole_composites: h.n, hole_rmse: h.rmse, hole_average_rmse: h.averageRmse, hole_squared_error_pct: 100 * h.share, ...(r.domains ? { domain_logged: r.domains.logged[k] ?? "", domain_used: r.domains.used[k] ?? "" } : {}) }); // #5481
  }
  return rows;
}

// TASKS.csv #5481 — the run's settings as the CSV's header lines, so a check can be told from another and done again. run: { opts } as the check took them;
// params: the estimate's record (composites, cap, unit, search ellipsoid).
const WEIGHTING = { nn: "nearest composite", idw1: "inverse distance", idw2: "inverse distance squared", idw3: "inverse distance cubed", mls1: "moving least squares", ok: "ordinary kriging" };
export function crossValSettings(run, params = {}, keptFit = 0, result = null) {
  const o = run?.opts || {}, p = params || {}, t = p.searchTrend, hg = o.highGrade, v = o.method === "ok" ? o.variogram : null;
  const per = [o.minHoles > 1 ? Math.max(1, Math.ceil(o.maxSamples / o.minHoles)) : null, o.maxPerHole > 0 ? Math.floor(o.maxPerHole) : null].filter((x) => x != null); // perHoleCap's rule (estimation.js imports this file)
  return [
    `Search: radius ${p.searchRadiusWasUnlimited ? "not limited" : `${o.searchRadius} m`}, ${o.minSamples} to ${o.maxSamples} composites, at least ${o.minHoles || 1} hole(s)${per.length ? `, at most ${per.reduce((a, b) => Math.min(a, b))} per hole` : ""}`
      + (t ? `; ellipsoid ${t.ellipsoidM.join(" x ")} m, dip ${t.dip} towards ${t.dipAzimuth}, pitch ${t.pitch}` : "") + (hg ? `; composites at or above ${hg.min}${p.unit ? ` ${p.unit}` : ""} within ${Math.round(hg.radiusM)} m` : "")
      + (o.restrictToDomain ? `; only composites of the nearest composite's domain${o.noCodeAsDomain ? " (no code: a domain of its own)" : ""}` : "")
      + (p.searchAlong ? `; along the surface "${p.searchAlong.name}", ${p.searchAlong.alongM} m along it and ${p.searchAlong.acrossM} m across${result?.surfaceMade ? ` (${sawAll(result) ? SURFACE_ALL : SURFACE_EACH}${result.surfaceMade === "each" && result.keptSurface ? `; ${result.keptSurface} hole(s) kept the full surface` : ""})` : ""}` : "") /* #5990 */
      + (p.heightsFrom ? `; heights from "${p.heightsFrom.name}" (built from every hole, the left-out one too, so the error can read low)` : "") /* #5543 */,
    `Composites: ${p.compositeLengthM ? `${p.compositeLengthM} m` : "the samples as they are"}${p.capValue != null ? `, capped at ${p.capValue}${p.unit ? ` ${p.unit}` : ""}` : ", not capped"}`,
    `Weighting: ${WEIGHTING[o.method] || o.method}${/^idw/.test(o.method) && o.lengthWeight !== false ? ", each composite by its length and coverage" : ""} | Transform: ${o.log10 ? "log10, back in data units" : "none"}`,
    v && Number.isFinite(v.range) ? `Variogram: ${v.model}, nugget ${v.nugget}, sill ${v.sill}, range ${v.range} m. ${o.refitVariogram && v.fitted ? `These are the run's values; for the check it was fitted again without each left-out hole${keptFit > 0 ? ` (${keptFit} hole(s) kept the full fit)` : ""}.` : v.fitted ? "It was fitted once on every hole, the left-out one's composites too, so the error can read slightly low." : "It was entered, not fitted by the check."}` : null,
    v && o.drift && o.drift !== "none" ? `Drift: ${o.drift}, refitted without the left-out hole` : null,
  ].filter(Boolean);
}
