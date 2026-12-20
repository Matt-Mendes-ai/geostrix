// TASKS.csv #5282 — a layer-cake unit's thickness past its picks. The thickness is an exact field through the picks (a thin-plate spline),
// and past them it ran on along their trend: on a folded and faulted pile two units were 25-38 m thick at the holes and 77 m (median) to
// 446 m more than 400 m out, about twice their volume. Matt's decision: inside the picks' outline (their convex hull) and up to half the
// pick spacing past it, the field as it is; beyond that a thickness above the picks' median eases back to the median with a Gaussian over
// the pick spacing, (v - median) exp(-(d / spacing)^2), d the distance past that band, and is never above the thickest pick. Below the median
// the field as it is: a unit thinning out (#5235 / #5237) keeps its taper. The spacing is the median distance from each pick to its nearest
// other.
import { Delaunay } from "d3-delaunay";

// the convex hull of points [x, y] (distinct), counter-clockwise; two points for points in a line, one for one
export function hullOf(P) {
  const S = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (S.length < 3) return S;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of S) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = S.length - 1; i >= 0; i--) { const p = S[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// 0 inside the hull, else the distance to its outline
export function hullDistance(H, x, y) {
  if (!H.length) return Infinity;
  let inside = H.length >= 3, best = Infinity;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey;
    if (ex * (y - a[1]) - ey * (x - a[0]) < 0) inside = false;
    const t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L2)) : 0;
    best = Math.min(best, Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey));
  }
  return inside ? 0 : best;
}

// the median distance from each of the sites [x, y] (distinct) to its nearest other; 0 for fewer than two. A site's nearest other is one of
// its Delaunay neighbours.
export function pickSpacing(S) {
  if (S.length < 2) return 0;
  const d = Delaunay.from(S), nn = [];
  for (let i = 0; i < S.length; i++) {
    let m = Infinity;
    for (const j of d.neighbors(i)) m = Math.min(m, Math.hypot(S[j][0] - S[i][0], S[j][1] - S[i][1]));
    if (Number.isFinite(m)) nn.push(m);
  }
  nn.sort((p, q) => p - q);
  return nn.length ? nn[Math.floor(nn.length / 2)] : 0;
}

// the field f through observations { x, y, v }, capped past them as above; f itself when nothing can be capped
export function capPastPicks(obs, f) {
  if (obs.length < 3) return f;
  const vs = obs.map((o) => o.v).sort((p, q) => p - q), hi = vs[vs.length - 1], med = vs[Math.floor(vs.length / 2)];
  if (!(hi > med)) return f;
  const S = [...new Map(obs.map((o) => [`${o.x},${o.y}`, [o.x, o.y]])).values()], H = hullOf(S), L = pickSpacing(S);
  if (!(L > 0)) return f;
  const d0 = L / 2;
  return (x, y) => {
    const v = f(x, y);
    if (!(v > med)) return v;
    const d = hullDistance(H, x, y) - d0;
    return d <= 0 ? v : Math.min(hi, med + (v - med) * Math.exp(-((d / L) ** 2)));
  };
}
