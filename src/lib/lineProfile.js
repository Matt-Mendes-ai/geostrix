// TASKS.csv #4252 — the lines of a point survey and one line's profile (value against distance along it), for the survey card's 'Profile…'. Pure.
// surveyLines(points) -> [{ key, n, tie, pts }] in the order a person reads them (numbers by value, others as text); a point belongs to a line by its `line`, the readings of a line
// kept in their fiducial order when they have one, else in the file's order.
// lineProfile(lines, key, { neighbours, maxPoints }) -> { series: [[d, v]...], neighbours: [{ key, series }], length, d0, d1, v0, v1 }: d is the distance along the chosen line's direction
// (its first reading to its last), measured from its first reading, for the chosen line AND its neighbours (the lines next to it in the list), so a line flown the other way, or a little
// off, still sits where it lies beside the chosen one.

const TIE = /^\s*(tie|t)[\s_-]*\d/i;
export function surveyLines(points) {
  const by = new Map();
  for (const p of points || []) {
    if (p.line == null || p.line === "") continue;
    const k = String(p.line);
    let a = by.get(k); if (!a) by.set(k, (a = []));
    a.push(p);
  }
  const out = [...by].map(([key, pts]) => {
    const withFid = pts.every((p) => Number.isFinite(p.fid));
    const ordered = withFid ? [...pts].sort((a, b) => a.fid - b.fid) : pts;
    return { key, n: ordered.length, tie: TIE.test(key), pts: ordered };
  });
  const numeric = (k) => { const m = /(-?\d+(?:\.\d+)?)\s*$/.exec(k); return m ? Number(m[1]) : null; };
  return out.sort((a, b) => (a.tie - b.tie) || ((numeric(a.key) ?? Infinity) - (numeric(b.key) ?? Infinity)) || a.key.localeCompare(b.key, undefined, { numeric: true }));
}

function thin(series, max) {
  if (series.length <= max) return series;
  const out = [], step = series.length / max;
  for (let i = 0; i < max; i++) out.push(series[Math.floor(i * step)]);
  out.push(series[series.length - 1]);
  return out;
}
export function lineProfile(lines, key, { neighbours = 2, maxPoints = 700 } = {}) {
  const i = lines.findIndex((l) => l.key === key);
  if (i < 0) return null;
  const L = lines[i], a = L.pts[0], b = L.pts[L.pts.length - 1];
  let ux = b.x - a.x, uy = b.y - a.y; const len = Math.hypot(ux, uy);
  if (len > 0) { ux /= len; uy /= len; } else { ux = 1; uy = 0; }
  const along = (p) => (p.x - a.x) * ux + (p.y - a.y) * uy + 0; // + 0: no negative zero
  const seriesOf = (l) => thin(l.pts.map((p) => [along(p), p.value]), maxPoints).sort((p, q) => p[0] - q[0]);
  const series = seriesOf(L);
  const nb = [];
  // the neighbours: the lines next to this one in the list (traverse lines among traverse lines, tie lines among tie lines)
  for (const d of [-1, 1]) for (let s = 1; s <= Math.ceil(neighbours / 2) && nb.length < neighbours; s++) { const o = lines[i + d * s]; if (o && o.tie === L.tie) nb.push({ key: o.key, series: seriesOf(o) }); }
  let d0 = Infinity, d1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const s of [series, ...nb.map((x) => x.series)]) for (const [d, v] of s) { if (d < d0) d0 = d; if (d > d1) d1 = d; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  // the chosen line's own extent frames the plot (a neighbour's far ends are not drawn past it)
  const own = series[0] && series[series.length - 1] ? [Math.min(series[0][0], series[series.length - 1][0]), Math.max(series[0][0], series[series.length - 1][0])] : [d0, d1];
  const clipped = nb.map((x) => ({ key: x.key, series: x.series.filter(([d]) => d >= own[0] - 1e-6 && d <= own[1] + 1e-6) }));
  let w0 = Infinity, w1 = -Infinity; for (const s of [series, ...clipped.map((x) => x.series)]) for (const [, v] of s) { if (v < w0) w0 = v; if (v > w1) w1 = v; }
  return { series, neighbours: clipped, length: len || own[1] - own[0], d0: own[0], d1: own[1], v0: w0, v1: w1 };
}
