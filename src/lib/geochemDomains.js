// TASKS.csv #852 — geochemical domains of surface samples (Matt: "let's do A to D", B): centred log-ratio transform,
// principal components with the loadings shown, and k-means, written back to the samples as a column so the
// Thresholds populations (#841) and the pathfinder index (#843) can be judged within them.
//
// Why this way (Templ, Filzmoser & Reimann 2008, Applied Geochemistry 23, 2198-2213, "Cluster analysis applied to
// regional geochemical data: problems and possibilities"): concentrations are parts of a closed whole, so distances
// between raw ppm are artefacts of closure - the clr transform (Aitchison 1986) opens them; logs tame the skew that
// would otherwise let a few outliers own the clusters; the number of clusters is the user's choice (the within-cluster
// sum of squares for k = 2..8 is shown as a guide, there is no right answer); and the clusters mostly reproduce
// lithology or regolith, which is the useful result here - populations to threshold within - not a mineral map.
import { valueIn } from "./geochem.js";
import { median, arrMin, arrMax /* #4624 */ } from "./arrayStats.js"; // TASKS.csv #1114 — the true median (mean of the middle two)
import { floorElements, FLOOR_MAX_SHARE } from "./floorShare.js"; // TASKS.csv #4193

// elements with a positive value in at least `minCoverage` of the samples, in the project's order
// TASKS.csv #1522 (review #1497, Lawyers) — the coverage is taken over the MULTI-ELEMENT samples (a value for more than half of the
// elements): Lawyers' soils hold 422 of 3,243 with no ICP at all, which put every element at 87 % and the panel opened with 0 of 49
// ticked and Run disabled. -> { symbols, base (the samples the rule was applied to), setAside (the others) }
export function elementCoverage(samples, elements, units, minCoverage = 0.9) {
  const has = elements.map((e) => samples.map((s) => valueIn(s, e.symbol, units[e.symbol] || "ppm", units) > 0));
  // TASKS.csv #4927 — "more than half" of the MEASURED elements: two empty calculated columns beside Cu and Zn asked for three of four,
  // and no sample qualified (all of them, when the project has only calculated columns)
  const anyMeasured = elements.some((e) => !e.calculated), judged = elements.map((e) => !anyMeasured || !e.calculated);
  const nJudged = judged.reduce((c, j) => c + (j ? 1 : 0), 0);
  const multi = samples.map((_, i) => has.reduce((c, col, j) => c + (judged[j] && col[i] ? 1 : 0), 0) > nJudged / 2);
  const base = multi.reduce((c, m) => c + (m ? 1 : 0), 0);
  const symbols = base ? elements.filter((e, j) => has[j].reduce((c, v, i) => c + (v && multi[i] ? 1 : 0), 0) / base >= minCoverage).map((e) => e.symbol) : [];
  return { symbols, base, setAside: samples.length - base };
}
// TASKS.csv #4193 — the elements the Domains panel ticks first: the coverage rule above, and ASSAYED ones only (a calculated column such as K2O + Na2O repeats its parents in a log-ratio
// analysis) that are not mostly on the file's detection floor (rhenium at 67 % one value was ticked beside 48 others): the rule the Anomaly score starts from. -> [symbol]
export function defaultDomainElements(samples, elements, units, coverageSymbols = null) {
  const cov = coverageSymbols || elementCoverage(samples, elements, units).symbols;
  const floors = new Map(floorElements(samples, elements.filter((e) => !e.calculated).map((e) => e.symbol), units, 0.05).map((f) => [f.symbol, f.share]));
  return cov.filter((sym) => !elements.find((e) => e.symbol === sym)?.calculated && (floors.get(sym) || 0) <= FLOOR_MAX_SHARE);
}
export function usableElements(samples, elements, units, minCoverage = 0.9) {
  return elementCoverage(samples, elements, units, minCoverage).symbols;
}

// clr per sample over `symbols` (all must be > 0): rows of log(x_i) - mean_i(log x). Samples missing one are skipped.
export function clrMatrix(samples, symbols, units) {
  const rows = [], index = [];
  samples.forEach((s, i) => {
    const logs = symbols.map((sym) => { const v = valueIn(s, sym, units[sym] || "ppm", units); return v > 0 ? Math.log(v) : NaN; });
    if (logs.some((v) => !Number.isFinite(v))) return;
    const m = logs.reduce((a, v) => a + v, 0) / logs.length;
    rows.push(logs.map((v) => v - m)); index.push(i);
  });
  return { rows, index };
}

// Eigen-decomposition of a symmetric matrix by cyclic Jacobi rotations -> { values (desc), vectors (columns, same order) }
export function symmetricEigen(A) {
  const n = A.length, a = A.map((r) => r.slice()), v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  // TASKS.csv #4925 — converged when the off-diagonal part is small RELATIVE to the matrix (an absolute 1e-22 left a covariance of tiny
  // log-ratios unrotated: one line in clr space read 50 % / 50 %); a zero matrix is already diagonal
  let norm = 0;
  for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) norm += a[p][q] * a[p][q];
  for (let sweep = 0; sweep < 100 && norm > 0; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off <= 1e-30 * norm) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (a[p][q] * a[p][q] <= 1e-36 * norm) continue; // #4925 — negligible beside the matrix, not beside 1
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return { values: order.map((i) => a[i][i]), vectors: order.map((i) => v.map((row) => row[i])) };
}

// PCA of the clr rows -> { mean, loadings [pc][variable], explained [% per pc], scores [row][pc] }
export function pca(rows) {
  const n = rows.length, d = rows[0]?.length || 0;
  if (n < 3 || d < 2) return null;
  const mean = Array(d).fill(0);
  rows.forEach((r) => r.forEach((x, j) => { mean[j] += x / n; }));
  const C = Array.from({ length: d }, () => Array(d).fill(0));
  rows.forEach((r) => { for (let i = 0; i < d; i++) for (let j = i; j < d; j++) C[i][j] += (r[i] - mean[i]) * (r[j] - mean[j]) / (n - 1); });
  for (let i = 0; i < d; i++) for (let j = 0; j < i; j++) C[i][j] = C[j][i];
  const { values, vectors } = symmetricEigen(C);
  const sum = values.reduce((a, v) => a + Math.max(0, v), 0);
  const total = sum > 1e-18 ? sum : Infinity; // TASKS.csv #4627 — identical compositions leave rounding noise: none of it is "explained"
  // sign convention: the largest-magnitude loading of each component positive
  const loadings = vectors.map((vec) => { const big = vec.reduce((bi, x, i) => (Math.abs(x) > Math.abs(vec[bi]) ? i : bi), 0); return vec[big] < 0 ? vec.map((x) => -x) : vec; });
  const scores = rows.map((r) => loadings.map((vec) => vec.reduce((a, w, j) => a + w * (r[j] - mean[j]), 0)));
  return { mean, loadings, explained: values.map((v) => (100 * Math.max(0, v)) / total), scores };
}

// TASKS.csv #4627 — how many different rows there are, counted no further than `upTo`. To nine decimals of a log ratio, so that
// the same proportions reached from other numbers (rounding noise) are one composition
function distinctRows(rows, upTo) {
  const seen = new Set();
  for (let i = 0; i < rows.length && seen.size < upTo; i++) seen.add(rows[i].map((v) => Math.round(v * 1e9)).join());
  return seen.size;
}

// k-means++ with restarts on the rows (centred clr) -> { labels, centres, withinSS }. Never more centres than there are different
// rows (TASKS.csv #4627: the others stayed empty without a word). `start`: given starting centres (tests)
export function kmeans(rows, k, { restarts = 10, iterations = 100, seed = 1, start = null } = {}) {
  const n = rows.length, d = rows[0]?.length || 0;
  if (!n || k < 1) return { labels: [], centres: [], withinSS: 0 };
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const dist2 = (a, b) => { let t = 0; for (let j = 0; j < d; j++) { const e = a[j] - b[j]; t += e * e; } return t; };
  let best = null;
  const want = distinctRows(rows, k);
  for (let r = 0; r < restarts; r++) {
    const centres = start ? start.map((c) => c.slice()) : [rows[Math.floor(rnd() * n)].slice()];
    while (centres.length < want) { // k-means++ seeding
      const w = rows.map((row) => Math.min(...centres.map((c) => dist2(row, c))));
      const tot = w.reduce((a, v) => a + v, 0);
      let u = rnd() * tot, pick = n - 1;
      for (let i = 0; i < n; i++) { u -= w[i]; if (u <= 0) { pick = i; break; } }
      centres.push(rows[pick].slice());
    }
    const labels = new Int32Array(n);
    for (let it = 0; it < iterations; it++) {
      let moved = 0;
      for (let i = 0; i < n; i++) { let bi = 0, bd = Infinity; centres.forEach((c, ci) => { const dd = dist2(rows[i], c); if (dd < bd) { bd = dd; bi = ci; } }); if (labels[i] !== bi) { labels[i] = bi; moved++; } }
      const sums = centres.map(() => Array(d).fill(0)), cnt = centres.map(() => 0);
      for (let i = 0; i < n; i++) cnt[labels[i]]++;
      // TASKS.csv #4627 — a cluster left empty takes the row farthest from its own centre (a different row, never a copy of the
      // centre), out of a cluster with rows to spare
      for (let ci = 0; ci < centres.length; ci++) {
        if (cnt[ci]) continue;
        let far = -1, fd = 0;
        for (let i = 0; i < n; i++) { if (cnt[labels[i]] < 2) continue; const dd = dist2(rows[i], centres[labels[i]]); if (dd > fd) { fd = dd; far = i; } }
        if (far >= 0) { cnt[labels[far]]--; labels[far] = ci; cnt[ci] = 1; moved++; }
      }
      for (let i = 0; i < n; i++) rows[i].forEach((x, j) => { sums[labels[i]][j] += x; });
      centres.forEach((c, ci) => { if (cnt[ci]) for (let j = 0; j < d; j++) c[j] = sums[ci][j] / cnt[ci]; });
      if (!moved && it > 0) break;
    }
    const withinSS = rows.reduce((a, row, i) => a + dist2(row, centres[labels[i]]), 0);
    if (!best || withinSS < best.withinSS) best = { labels: Array.from(labels), centres, withinSS };
  }
  // relabel by size, largest first
  const order = [...best.centres.keys()].sort((a, b) => best.labels.filter((l) => l === b).length - best.labels.filter((l) => l === a).length);
  const map = new Map(order.map((old, nw) => [old, nw]));
  return { labels: best.labels.map((l) => map.get(l)), centres: order.map((i) => best.centres[i]), withinSS: best.withinSS };
}

// The whole analysis -> { symbols, index (sample indices used), pca, k, labels, clusters: [{ id, n, enriched, depleted }],
// elbow: [{ k, withinSS }], skipped }
export function geochemDomains(samples, symbols, units, { k = 3, elbowMax = 8 } = {}) {
  const { rows, index } = clrMatrix(samples, symbols, units);
  if (rows.length < Math.max(6, 2 * k)) return { error: "too few samples", n: rows.length };
  const p = pca(rows);
  const km = kmeans(rows, k);
  const overall = symbols.map((_, j) => median(rows.map((r) => r[j])));
  const clusters = Array.from({ length: km.centres.length }, (_, c) => { // TASKS.csv #4627 — fewer than k when the compositions are
    const members = rows.filter((_, i) => km.labels[i] === c);
    const diff = symbols.map((sym, j) => ({ sym, d: members.length ? median(members.map((r) => r[j])) - overall[j] : 0 })).sort((a, b) => b.d - a.d);
    return { id: `D${c + 1}`, n: members.length, enriched: diff.slice(0, 3).filter((x) => x.d > 0), depleted: diff.slice(-3).reverse().filter((x) => x.d < 0) };
  });
  const elbow = [];
  for (let kk = 2; kk <= Math.min(elbowMax, Math.floor(rows.length / 2)); kk++) elbow.push({ k: kk, withinSS: kk === k ? km.withinSS : kmeans(rows, kk, { restarts: 4 }).withinSS });
  return { symbols, index, pca: p, k, labels: km.labels, clusters, elbow, skipped: samples.length - rows.length };
}

export const DOMAIN_ATTR = "Geochemical domain";
// one sample with its domain; without one it keeps no value. Its other columns stay
function withDomain(s, domain) {
  const attrs = { ...(s.attrs || {}) };
  if (domain) attrs[DOMAIN_ATTR] = domain; else delete attrs[DOMAIN_ATTR];
  if (Object.keys(attrs).length) return { ...s, attrs };
  const { attrs: _none, ...rest } = s;
  return rest;
}
// the samples with the domain written into attrs[DOMAIN_ATTR] (those left out keep no value)
export function writeDomains(samples, result) {
  const byIndex = new Map(result.index.map((i, r) => [i, `D${result.labels[r] + 1}`]));
  return samples.map((s, i) => withDomain(s, byIndex.get(i)));
}
// TASKS.csv #4621 — only the samples the run was about are written: every other one is returned as it is, so a soil run keeps the
// rock domains ("All media together" is the project-wide write). A sample of the run left out for a missing element keeps no value.
// TASKS.csv #4625 — result.index is into the samples the run was given (`analysed`, one medium or all). They are found in the
// project's list by identity in one pass (an indexOf per row took 2.6 s for 80,000 samples). Two records with one sample id are two
// samples; one record listed twice is one, and both entries get its label.
export function writeDomainsTo(samples, analysed, result) {
  const labelOf = new Map(result.index.map((i, r) => [analysed[i], `D${result.labels[r] + 1}`]));
  const mine = new Set(analysed);
  return samples.map((s) => (mine.has(s) ? withDomain(s, labelOf.get(s)) : s));
}
// TASKS.csv #4623 — is a run's answer still about what the project holds? `asked` keeps the two lists as they were when the run
// started (an import, an edit or a removal makes a new list) and `analysed`, the samples handed to the run
export const sameInputs = (asked, samples, elements) => asked.samples === samples && asked.elements === elements;

// TASKS.csv #4624 — the scatter of PC1 against PC2. Its limits are loops (Math.min(...xs) overflows the stack at 200,000 samples)
// over every score; `reach` is the length of the loading arrows. A constant axis is centred instead of squeezed against its edge
export function biplotExtent(scores) {
  const span = (k) => {
    const v = scores.map((s) => s[k] || 0);
    const lo = v.length ? arrMin(v) : 0, hi = v.length ? arrMax(v) : 0, wide = hi - lo >= 1e-9;
    return { from: wide ? lo : lo - 0.5, to: wide ? hi + 1e-9 : lo + 0.5, data: hi - lo + 1e-9 };
  };
  const x = span(0), y = span(1), reach = 0.45 * Math.min(x.data, y.data);
  // TASKS.csv #4924 — the arrows start at score zero (the PCA origin, not the middle of the range): the limits hold an arrow of full reach
  // either way from it. Without arrows (nothing varies) the limits stay on the scores
  if (reach > 1e-6) { x.from = Math.min(x.from, -reach); x.to = Math.max(x.to, reach); y.from = Math.min(y.from, -reach); y.to = Math.max(y.to, reach); }
  return { x0: x.from, x1: x.to, y0: y.from, y1: y.to, reach };
}
// the samples drawn: all up to 5,000; above that one per 3 px cell and cluster, so the cloud and every lone sample still show
export function biplotDots(scores, labels, X, Y) {
  const all = scores.map((_, i) => i);
  if (scores.length <= 5000) return all;
  const seen = new Set();
  return all.filter((i) => { const cell = `${Math.round(X(scores[i][0]) / 3)},${Math.round(Y(scores[i][1] || 0) / 3)},${labels[i]}`; return !seen.has(cell) && !!seen.add(cell); });
}
