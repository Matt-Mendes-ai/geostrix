// TASKS.csv #5721 (Matt, 2026-12-25) — how much of a halo or closed body the reach limit (#5590) cut away between holes that all hit it. The limit
// is three quarters of the distance to the nearest hole, so on lines (100 m apart, a hole every 50 m) a strip half-way between two lines goes, though
// both lines logged the body. The limit stays; the run says so when it matters. The rule is the study's (docs/ideas/closed-body-reach.md, "The
// message"): the holes are joined in triangles where they cross each level of the grid, and a node counts when the search drew it, the limit took it
// and all three corners of its triangle are logged inside. Said from 5 % of what is left: on none of the study's 172 bodies on real layouts, on 61 of
// 174 on made-up lines, fences and clusters, and every one of those 61 came nearer the truth with the limit off.
import { Delaunay } from "d3-delaunay";

export const TOLD_FROM = 0.05;

// drawn, limited: the grid before and after the limit, i + nx * (j + ny * k); holes: [{ pts: [{ md, x, y, z }], runs: [{ from, to }] }] every hole that
// carries the log, in the grid's real frame, with its runs inside the unit; reach: the limit (m); toReal: grid -> real frame under a trend, whose
// levels are then `level` m high
// -> the share of the body cut away between such holes, 0..1 of what it was with them (0.05 of what is left and up) | null: less than that
export function cutBetweenHoles(drawn, limited, { nx, ny, nz, origin, spacing, iso, holes, reach, toReal = null, level = null }) {
  const dx = spacing.x ?? spacing.dx, dy = spacing.y ?? spacing.dy, h = (toReal && level) || (spacing.z ?? spacing.dz), z0 = origin.z, levels = new Map();
  let kept = 0, cut = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = i + nx * (j + ny * k);
    if (limited[n] >= iso) { kept++; continue; }
    if (!(drawn[n] >= iso)) continue;
    const g = { x: origin.x + i * dx, y: origin.y + j * dy, z: z0 + k * (spacing.z ?? spacing.dz) }, p = toReal ? toReal(g) : g, at = toReal ? Math.round((p.z - z0) / h) : k;
    (levels.get(at) || levels.set(at, []).get(at)).push({ x: p.x, y: p.y, done: false });
    cut++;
  }
  if (!(cut >= TOLD_FROM * Math.max(1, kept))) return null;
  const cell = Math.max(reach, dx, dy), key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  let between = 0;
  for (const [at, nodes] of levels) {
    const P = [], z = z0 + at * h;
    let own = 0;
    for (const t of holes) { const c = crossing(t, z); if (c) { P.push(c); if (c.in) own++; } }
    if (own < 3) continue;
    const buckets = new Map(), T = Delaunay.from(P, (p) => p.x, (p) => p.y).triangles;
    for (const q of nodes) { const k = key(q.x, q.y); (buckets.get(k) || buckets.set(k, []).get(k)).push(q); }
    for (let n = 0; n + 2 < T.length; n += 3) {
      const a = P[T[n]], b = P[T[n + 1]], c = P[T[n + 2]];
      if (!(a.in && b.in && c.in)) continue;
      const D = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(D) < 1e-6) continue;
      const i1 = Math.floor(Math.max(a.x, b.x, c.x) / cell), j1 = Math.floor(Math.max(a.y, b.y, c.y) / cell);
      for (let i = Math.floor(Math.min(a.x, b.x, c.x) / cell); i <= i1; i++) for (let j = Math.floor(Math.min(a.y, b.y, c.y) / cell); j <= j1; j++) {
        for (const q of buckets.get(`${i},${j}`) || []) {
          if (q.done) continue;
          const u = ((b.y - c.y) * (q.x - c.x) + (c.x - b.x) * (q.y - c.y)) / D, v = ((c.y - a.y) * (q.x - c.x) + (a.x - c.x) * (q.y - c.y)) / D;
          if (Math.min(u, v, 1 - u - v) >= -1e-9) { q.done = true; between++; }
        }
      }
    }
  }
  return between >= TOLD_FROM * Math.max(1, kept) ? between / (between + kept) : null;
}

// where a hole first crosses the level, and whether the unit is logged there
function crossing({ pts, runs }, z) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if ((a.z - z) * (b.z - z) > 0 || a.z === b.z) continue;
    const f = (z - a.z) / (b.z - a.z), md = a.md + (b.md - a.md) * f;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, in: runs.some((r) => md >= r.from && md <= r.to) };
  }
  return null;
}
