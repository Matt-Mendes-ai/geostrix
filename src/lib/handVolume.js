// TASKS.csv #5724 — the hand check beside a closed body's volume (#2530, #2919): its logged metres times the area each hole stands for. The area was
// the hull of the logged holes over their number, which leaves out the half spacing round the outer ones: four holes on a 50 m grid gave 625 m2
// each, not 2,500. Here the holes are joined in triangles where they cut the unit's level: on any regular pattern (a grid, offset rows, lines, fences)
// two triangles are one hole's cell, for the outer holes too, so the area is twice the middle triangle beside a hole that logs the unit.
// Metres are vertical: over a plan area that gives the volume whatever the holes' dip.
// No figure where none is honest: fewer than four holes or two that log it, a single row (nothing says how far it reaches to the sides), holes side by
// side at the unit, or triangles too uneven. That line was set on 182 made-up bodies on the bundled samples' real layouts (scripts/studies/
// closed-body-reach.mjs's bodies): with the middle half of the triangles within a factor of 2, 30 of 30 checks were within a factor of 2 of the truth;
// past a factor of 6, 43 of 72. On 178 new bodies it gave a figure for 41: 38 within a factor of 2, eight in ten between 0.63 and 1.13 of the truth.
import { Delaunay } from "d3-delaunay";

export const EVEN = 2; // the largest ratio of the upper to the lower quartile of the triangles
const SLIVER = 0.05, ROW = 0.6; // a triangle's height over its longest side; a pattern's width over its hole spacing

const at = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (i - f) * ((s[f + 1] ?? s[f]) - s[f]); };

// logged: [{ x, y }], one per hole that logs the unit, where it cuts it; others: [{ x, y }] the holes that do not -> m2 | null
export function areaPerHole(logged, others = []) {
  const at1 = new Map(), good = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y), o = (logged || []).find(good);
  if (!o) return null;
  const add = (p, own) => { const k = `${Math.round(p.x)},${Math.round(p.y)}`; const s = at1.get(k) || { x: p.x - o.x, y: p.y - o.y, own: false, near: Infinity }; s.own = s.own || own; at1.set(k, s); }; // from the first hole: UTM coordinates keep their decimals
  const mine = logged.filter(good);
  for (const p of mine) add(p, true);
  const sites = at1.size;
  for (const p of (others || []).filter(good)) add(p, false);
  const P = [...at1.values()];
  if (sites < 2 || P.length < 4 || mine.length > 1.2 * sites) return null;
  const T = Delaunay.from(P, (p) => p.x, (p) => p.y).triangles, cells = [], used = new Set();
  for (let i = 0; i + 2 < T.length; i += 3) {
    const t = [P[T[i]], P[T[i + 1]], P[T[i + 2]]], [a, b, c] = t;
    let long = 0;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const d = Math.hypot(p.x - q.x, p.y - q.y); p.near = Math.min(p.near, d); q.near = Math.min(q.near, d); long = Math.max(long, d); }
    const cell = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)); // twice the triangle
    if (!t.some((p) => p.own) || cell < SLIVER * long ** 2) continue;
    cells.push(cell); t.forEach((p) => used.add(p));
  }
  if (cells.length < 2) return null;
  // one row: the holes used lie along one line, within a part of their spacing
  const U = [...used], n = U.length, mx = U.reduce((s, p) => s + p.x, 0) / n, my = U.reduce((s, p) => s + p.y, 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const p of U) { xx += (p.x - mx) ** 2; yy += (p.y - my) ** 2; xy += (p.x - mx) * (p.y - my); }
  const dir = 0.5 * Math.atan2(2 * xy, xx - yy);
  let lo = Infinity, hi = -Infinity;
  for (const p of U) { const d = (p.y - my) * Math.cos(dir) - (p.x - mx) * Math.sin(dir); if (d < lo) lo = d; if (d > hi) hi = d; }
  if (hi - lo < ROW * at(U.map((p) => p.near), 0.5)) return null;
  return at(cells, 0.75) <= EVEN * at(cells, 0.25) ? at(cells, 0.5) : null;
}

const posAt = (pts, md) => {
  for (let i = 0; i + 1 < pts.length; i++) if (md >= pts[i].md && md <= pts[i + 1].md) {
    const a = pts[i], b = pts[i + 1], f = b.md > a.md ? (md - a.md) / (b.md - a.md) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
  }
  return md > pts[pts.length - 1]?.md ? pts[pts.length - 1] : null;
};
const crossing = (pts, z) => {
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if (a.z !== b.z && (a.z - z) * (b.z - z) <= 0) { const f = (z - a.z) / (b.z - a.z); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; } }
  return null;
};

// runs: [{ hole_id, from, to }], the unit's merged runs; traces: [{ hole_id, pts: [{ x, y, z, md }] }] of every hole that carries the log
// -> { metres (vertical), holes, areaM2, m3 } | null
export function handVolume(runs, traces) {
  const by = new Map();
  for (const r of runs || []) if (Number(r.to) > Number(r.from)) (by.get(r.hole_id) || by.set(r.hole_id, []).get(r.hole_id)).push(r);
  const logged = [], rest = [];
  let metres = 0;
  for (const t of traces || []) {
    if (!(t?.pts?.length > 1)) continue;
    const mine = by.get(t.hole_id);
    if (!mine) { rest.push(t.pts); continue; }
    let long = 0, mid = null;
    for (const r of mine) {
      const a = posAt(t.pts, Number(r.from)), b = posAt(t.pts, Number(r.to));
      if (!a || !b) continue;
      metres += Math.abs(a.z - b.z);
      if (r.to - r.from > long) { long = r.to - r.from; mid = posAt(t.pts, (Number(r.from) + Number(r.to)) / 2); }
    }
    if (mid) logged.push(mid);
  }
  if (!logged.length || !(metres > 0)) return null;
  const z = logged.reduce((s, p) => s + p.z, 0) / logged.length, areaM2 = areaPerHole(logged, rest.map((pts) => crossing(pts, z)).filter(Boolean)); // where each hole cuts the unit's level
  return areaM2 > 0 ? { metres, holes: logged.length, areaM2, m3: metres * areaM2 } : null;
}
