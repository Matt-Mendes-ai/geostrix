// TASKS.csv #5585 (Fable results review 2) — how much of a vein solid the holes hold up. The solid runs one search radius past the last intercepts at full
// thickness, and through holes that logged no vein: a flat vein drilled 3 x 3 has 5 times the volume that lies between its holes, and nothing said so. These
// measure the model as built; they change no geometry. Pure: no React, no three.js. Positions are world ENU, as vein.js.
import { Delaunay } from "d3-delaunay";
import { arrMin, arrMax } from "./arrayStats.js"; // #371

const dist = (P, a, b) => Math.hypot(P[a].u - P[b].u, P[a].v - P[b].v);
const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.u * b.v - b.u * a.v; } return s / 2; };

// how far a triangle's farthest point is from its nearest corner: the circumradius, or on the longest side when one angle is over 90 degrees
function coverOf(p, q, r) {
  const [a, b, c] = [[p, q], [q, r], [r, p]].map(([x, y]) => Math.hypot(x.u - y.u, x.v - y.v)).sort((x, y) => x - y), cosC = (a * a + b * b - c * c) / (2 * a * b);
  if (cosC >= 0) return (a * b * c) / (4 * Math.abs(areaOf([p, q, r])));
  return Math.max((a * a * c) / (a * a + c * c - b * b), (b * b * c) / (b * b + c * c - a * a)); // where the bisectors of the two short sides meet the long one
}
// the intercepts joined to their neighbours up to 2 x reach apart -> { P (without repeats), find(i): its group, step: each group's longest step, n: groups,
// joinReach: the shortest reach that makes them one group AND covers ground from group to group }: at half the gap two reaches only touch, in a point, so each gap
// takes the reach that covers one whole triangle across it
function join(points, reach) {
  const P = [...new Map(points.map((p) => [`${p.u.toFixed(3)}|${p.v.toFixed(3)}`, p])).values()], step = new Map();
  const root = P.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, links = [];
  const D = P.length > 1 ? Delaunay.from(P, (p) => p.u, (p) => p.v) : null;
  if (D) { for (let i = 0; i < P.length; i++) for (const j of D.neighbors(i)) if (j > i) links.push([dist(P, i, j), i, j]); }
  links.sort((a, b) => a[0] - b[0]);
  let k = 0;
  const merge = (d, i, j) => { const a = find(i), b = find(j); if (a === b) return 0; root[a] = b; step.set(b, d); return 1; };
  for (; k < links.length && links[k][0] <= 2 * reach; k++) merge(...links[k]);
  const at = P.map((_, i) => find(i)), n = new Set(at).size, steps = new Map(step);
  let joinReach = reach;
  for (; k < links.length; k++) if (merge(...links[k])) {
    const [d, i, j] = links[k], far = new Set(D.neighbors(j)), over = [...D.neighbors(i)].filter((c) => far.has(c) && Math.abs(areaOf([P[i], P[j], P[c]])) > 1e-4 * d * d);
    joinReach = Math.max(joinReach, over.length ? arrMin(over.map((c) => coverOf(P[i], P[j], P[c]))) : 0.55 * d); // no triangle: holes on one line
  }
  return { P, find: (i) => at[i], step: steps, n, joinReach };
}
// Holes drilled in fans from pads, or two drilled areas: the usual spacing is taken inside a fan, so the solid does not join the fans and nearly nothing lies
// 'between' (about 1 % of a vein whose fans are 80 m apart, #5585 step 2). model: buildVeinModel's -> { n, joinReach (m) }
export const holeGroups = (model) => { const { n, joinReach } = join(model.field.points, model.grid.searchRadius); return { n, joinReach }; };

// The ground between the intercepts, in the vein's plane: triangles whose corners are intercepts. Its outer edge is their outline, drawn in where drilling
// leaves a hollow (an L of holes): an outer edge longer than twice the longest step from hole to hole is taken away (Duckham's characteristic shape).
// Intercepts more than 2 x reach apart are separate groups: the solid does not join them. One or two intercepts, or a single line, have no ground between.
// points: [{ u, v }] -> [[p, p, p]], anticlockwise
export function betweenTriangles(points, reach) {
  const { P, find, step } = join(points, reach);
  if (P.length < 3) return [];
  const groups = new Map();
  P.forEach((p, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(p); });
  const out = [];
  for (const [r, G] of groups) {
    if (G.length < 3) continue;
    const maxEdge = 2 * step.get(r) * (1 + 1e-9), T = Delaunay.from(G, (p) => p.u, (p) => p.v).triangles, tris = [], byEdge = new Map(), key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    for (let k = 0; k < T.length; k += 3) {
      const t = [T[k], T[k + 1], T[k + 2]], A = Math.abs(areaOf(t.map((i) => G[i]))), long = Math.max(dist(G, t[0], t[1]), dist(G, t[1], t[2]), dist(G, t[2], t[0]));
      if (A > 1e-4 * long * long) tris.push(t); // a sliver along a line of holes is not ground between them
    }
    tris.forEach((t, k) => t.forEach((a, i) => { const e = key(a, t[(i + 1) % 3]); (byEdge.get(e) || byEdge.set(e, new Set()).get(e)).add(k); }));
    const onEdge = new Set(), queue = [];
    const outer = (e) => { const [a, b] = e.split("_").map(Number); onEdge.add(a).add(b); queue.push([dist(G, a, b), e]); };
    for (const [e, s] of byEdge) if (s.size === 1) outer(e);
    while (queue.length) {
      queue.sort((a, b) => a[0] - b[0]);
      const [d, e] = queue.pop();
      if (d <= maxEdge) break;
      const s = byEdge.get(e);
      if (s?.size !== 1) continue;
      const k = [...s][0], t = tris[k], [a, b] = e.split("_").map(Number), c = t.find((i) => i !== a && i !== b);
      if (onEdge.has(c)) continue; // taking it away would cut the outline in two
      for (const [x, y] of [[a, b], [b, c], [c, a]]) byEdge.get(key(x, y)).delete(k);
      tris[k] = null;
      outer(key(b, c)); outer(key(c, a));
    }
    for (const t of tris) if (t) { const p = t.map((i) => G[i]); out.push(areaOf(p) < 0 ? p.reverse() : p); }
  }
  return out;
}

// the part of a triangle carrying a linear thickness ({ u, v, t }) that lies in an anticlockwise triangle
function clipTo(poly, tri) {
  let p = poly;
  for (let k = 0; k < 3 && p.length; k++) {
    const a = tri[k], b = tri[(k + 1) % 3], side = (q) => (b.u - a.u) * (q.v - a.v) - (b.v - a.v) * (q.u - a.u), next = [];
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length], sq = side(q), sr = side(r);
      if (sq >= 0) next.push(q);
      if ((sq >= 0) !== (sr >= 0)) { const f = sq / (sq - sr); next.push({ u: q.u + f * (r.u - q.u), v: q.v + f * (r.v - q.v), t: q.t + f * (r.t - q.t) }); }
    }
    p = next;
  }
  return p;
}
const volumeOf = (p) => { let s = 0; for (let i = 1; i + 1 < p.length; i++) s += (Math.abs(areaOf([p[0], p[i], p[i + 1]])) * (p[0].t + p[i].t + p[i + 1].t)) / 3; return s; };

// the model's grid cells that carry a solid (all four corners informed), as vein.js meshes them. each(i, j, [a, b, c, d]): the corners { u, v, w, t }
const cellAt = (f, i, j) => {
  if (i < 0 || j < 0 || i >= f.nu - 1 || j >= f.nv - 1) return null;
  const node = (x, y) => { const k = y * f.nu + x; return f.ok[k] ? { u: f.uMin + x * f.du, v: f.vMin + y * f.dv, w: f.w[k], t: f.t[k], s: f.side ? f.side[k] : 0 } : null; };
  const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1);
  return a && b && c && d ? [a, b, c, d] : null;
};
// TASKS.csv #5586 — the cell's two triangles, as veinFaults.js ends them on a fault (field.side); a whole vein's are untouched
const trisOf = (q) => [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].map((tri) => {
  if (tri.every((p) => p.s >= 0)) return tri;
  const out = [];
  tri.forEach((a, k) => {
    const b = tri[(k + 1) % 3];
    if (a.s >= 0) out.push(a);
    if (a.s >= 0 !== b.s >= 0) { const g = a.s / (a.s - b.s), mix = (key) => a[key] + g * (b[key] - a[key]); out.push({ u: mix("u"), v: mix("v"), w: mix("w"), t: mix("t"), s: 0 }); }
  });
  return out;
}).filter((p) => p.length > 2);

// model: buildVeinModel's -> { between, past, total } m3; between + past = total, the solid's own volume
export function veinVolumeParts(model) {
  const f = model.field;
  let total = 0, between = 0;
  for (let j = 0; j < f.nv - 1; j++) for (let i = 0; i < f.nu - 1; i++) { const q = cellAt(f, i, j); if (q) for (const p of trisOf(q)) total += volumeOf(p); }
  for (const tri of betweenTriangles(f.points, model.grid.searchRadius)) {
    const us = tri.map((p) => p.u), vs = tri.map((p) => p.v), lo = (x, m, d) => Math.max(0, Math.floor((x - m) / d)), hi = (x, m, d, n) => Math.min(n - 2, Math.floor((x - m) / d));
    for (let j = lo(arrMin(vs), f.vMin, f.dv); j <= hi(arrMax(vs), f.vMin, f.dv, f.nv); j++) for (let i = lo(arrMin(us), f.uMin, f.du); i <= hi(arrMax(us), f.uMin, f.du, f.nu); i++) {
      const q = cellAt(f, i, j);
      if (q) for (const p of trisOf(q)) between += volumeOf(clipTo(p, tri));
    }
  }
  between = Math.min(between, total);
  return { between, past: total - between, total };
}

// TASKS.csv #5591 — how much of the solid stands above the ground: it is not cut there, and a steep vein runs its Search distance up past the top intercepts.
// ground: modelGround's { at(x, y) } in the world (the terrain, or the surface through the collars), or null. The thickness is taken in three sheets, so a
// flat, thick vein is measured too. -> { m3, percent, upToM: the highest point's height } | null (no ground, or under 1 % of the solid)
export function veinAboveGround(model, ground) {
  const f = model.field;
  if (!ground?.at) return null;
  const memo = new Map();
  const up = (q, off) => { // height above the ground of a corner, `off` thicknesses off the midplane
    const k = `${q.u}|${q.v}|${off}`; let h = memo.get(k);
    if (h === undefined) { const p = f.toWorld(q.u, q.v, q.w + off * q.t), g = ground.at(p.x, p.y); memo.set(k, (h = Number.isFinite(g) ? p.z - g : NaN)); }
    return h;
  };
  let total = 0, m3 = 0, upToM = 0;
  for (let j = 0; j < f.nv - 1; j++) for (let i = 0; i < f.nu - 1; i++) {
    const q = cellAt(f, i, j); if (!q) continue;
    const parts = trisOf(q);
    for (const off of [-0.5, 0.5]) for (const p of parts) for (const c of p) { const h = up(c, off); if (h > upToM) upToM = h; }
    for (const T of parts.flatMap((p) => p.slice(2).map((c, k) => [p[0], p[k + 1], c]))) {
      const V = volumeOf(T); total += V;
      for (const off of [-1 / 3, 0, 1 / 3]) {
        const H = T.map((c) => up(c, off));
        if (H.some(Number.isNaN) || !H.some((h) => h > 0)) continue;
        if (H.every((h) => h >= 0)) { m3 += V / 3; continue; }
        const above = [];
        T.forEach((a, k) => { const b = T[(k + 1) % 3], x = H[k], y = H[(k + 1) % 3]; if (x > 0) above.push(a); if (x > 0 !== y > 0 && x !== y) { const s = x / (x - y); above.push({ u: a.u + s * (b.u - a.u), v: a.v + s * (b.v - a.v), t: a.t + s * (b.t - a.t) }); } });
        m3 += volumeOf(above) / 3;
      }
    }
  }
  const percent = total > 0 ? (100 * m3) / total : 0;
  return percent >= 1 ? { m3, percent, upToM } : null;
}

// Where a hole goes through the solid: it crosses the midplane inside the informed grid. trace: [{ md, x, y, z }]. -> [{ from, to }] (downhole metres in the solid)
export function crossingsOf(model, trace) {
  const f = model.field, step = Math.min(f.du, f.dv) / 2, out = [];
  const at = (p) => { // height above the midplane and the thickness there, or null outside the solid's extent
    if (f.keep && f.keep(p) < 0) return null; // #5586: past the fault the vein was ended on
    const { u, v, w } = f.toLocal(p), i = Math.floor((u - f.uMin) / f.du), j = Math.floor((v - f.vMin) / f.dv), q = cellAt(f, i, j);
    if (!q) return null;
    const x = (u - q[0].u) / f.du, y = (v - q[0].v) / f.dv, [a, b, c, d] = q, mix = (k) => (y <= x ? a[k] + x * (b[k] - a[k]) + y * (c[k] - b[k]) : a[k] + y * (d[k] - a[k]) + x * (c[k] - d[k]));
    return { h: w - mix("w"), t: mix("t") };
  };
  let last = null;
  for (let k = 0; k + 1 < trace.length; k++) {
    const p = trace[k], q = trace[k + 1], len = q.md - p.md;
    if (!(len > 0)) continue;
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = k ? 1 : 0; s <= n; s++) {
      const g = s / n, md = p.md + g * len, now = at({ x: p.x + g * (q.x - p.x), y: p.y + g * (q.y - p.y), z: p.z + g * (q.z - p.z) });
      if (now && last?.on && (now.h > 0) !== (last.on.h > 0) && now.h !== last.on.h) {
        const r = last.on.h / (last.on.h - now.h), mid = last.md + r * (md - last.md), t = last.on.t + r * (now.t - last.on.t), half = t / 2 / (Math.abs(now.h - last.on.h) / (md - last.md));
        if (t > 0.001) out.push({ from: Math.max(trace[0].md, mid - half), to: Math.min(trace[trace.length - 1].md, mid + half) });
      }
      last = { md, on: now };
    }
  }
  return out;
}

// The holes that go through the solid and logged no vein there. traces: [{ hole_id, pts: [{ md, x, y, z }] }]; veinRows: every row of the vein's code (the
// left-out ones too); loggedRows: the rows that show the hole was logged (not 'not logged' codes); used: the holes whose intercepts built this model.
// A hole counts when at least half of its stretch in the solid is logged and none of it is vein. -> { barren: [hole ids], unlogged: [hole ids] }
export function barrenHoles(model, traces, { veinRows, loggedRows, used }) {
  const byHole = (rows) => { const m = new Map(); for (const r of rows || []) { const a = Number(r.from), b = Number(r.to); if (b > a) (m.get(String(r.hole_id)) || m.set(String(r.hole_id), []).get(String(r.hole_id))).push([a, b]); } return m; };
  const vein = byHole(veinRows), logged = byHole(loggedRows), own = new Set([...used].map(String)), barren = [], unlogged = [];
  const covered = (list, c) => { let end = c.from, sum = 0; for (const [a, b] of (list || []).slice().sort((x, y) => x[0] - y[0])) { const s = Math.max(a, end), e = Math.min(b, c.to); if (e > s) { sum += e - s; end = e; } } return sum; };
  for (const t of traces) {
    const id = String(t.hole_id);
    if (own.has(id)) continue;
    const cuts = crossingsOf(model, t.pts).filter((c) => !covered(vein.get(id), c));
    if (!cuts.length) continue;
    (cuts.some((c) => covered(logged.get(id), c) >= (c.to - c.from) / 2) ? barren : unlogged).push(id);
  }
  return { barren, unlogged };
}

// TASKS.csv #5621 — a patchy unit: cut by some holes and not by others between them, so its one solid is not to be read as one continuous vein. The test of
// #5585's third round (docs/ideas/where-a-vein-solid-ends.md), over the holes that go through the vein's plane: of the four nearest to each hole that cut
// the unit, how many cut it too (the mean share). Patchy under half, with 8 cutting holes or more. It changes no solid. holes: [{ u, v, hit }]
export const PATCHY = { nearest: 4, share: 0.5, minHits: 8 };
export function neighbourShare(holes) {
  let hit = 0, n = 0;
  for (const a of holes) if (a.hit) for (const b of holes.filter((x) => x !== a).sort((p, q) => Math.hypot(a.u - p.u, a.v - p.v) - Math.hypot(a.u - q.u, a.v - q.v)).slice(0, PATCHY.nearest)) { n++; if (b.hit) hit++; }
  return n ? hit / n : 1;
}
export const patchyHoles = (holes) => holes.filter((h) => h.hit).length >= PATCHY.minHits && neighbourShare(holes) < PATCHY.share;

// The holes of one sheet in its plane: those it was built from, and those that go through its midplane (anywhere, not only inside the solid), are logged
// there and have no row of the vein within half its mean thickness. model: buildVeinModel's; used: its intercepts { holeId, hw, fw }; the rest as barrenHoles
export function veinPlaneHoles(model, traces, { used, veinRows, loggedRows }) {
  const local = model.field.toLocal, byHole = (rows) => Map.groupBy(rows || [], (r) => String(r.hole_id)), vein = byHole(veinRows), logged = byHole(loggedRows);
  const mids = used.map((i) => local({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 }));
  const own = Map.groupBy(used.map((_, k) => k), (k) => String(used[k].holeId));
  const holes = [...own.values()].map((ids) => ({ u: ids.reduce((s, k) => s + mids[k].u, 0) / ids.length, v: ids.reduce((s, k) => s + mids[k].v, 0) / ids.length, hit: true }));
  // the midplane's height at a place: 0 on a flat sheet, else from the intercepts' midpoints around it
  const midAt = (q) => { if (model.plane.planar) return 0; let sw = 0, sm = 0; for (const p of mids) { const w = 1 / Math.max((p.u - q.u) ** 2 + (p.v - q.v) ** 2, 1e-9); sw += w; sm += w * p.w; } return sm / sw; };
  const near = (rows, md, e) => (rows || []).some((r) => Number(r.from) <= md + e && Number(r.to) >= md - e);
  for (const t of traces) {
    const id = String(t.hole_id);
    if (own.has(id) || !logged.has(id)) continue;
    let a = null;
    for (const p of t.pts) {
      const q = local(p), b = { u: q.u, v: q.v, h: q.w - midAt(q), md: p.md, p };
      if (a && a.h > 0 !== b.h > 0 && a.h !== b.h) {
        const g = a.h / (a.h - b.h), md = a.md + g * (b.md - a.md), at = (k) => a.p[k] + g * (b.p[k] - a.p[k]);
        if (model.field.keep && model.field.keep({ x: at("x"), y: at("y"), z: at("z") }) < 0) { a = b; continue; } // #5586: this block's sheet ends at the fault
        if (near(logged.get(id), md, 0) && !near(vein.get(id), md, model.thickness.trueMean / 2)) holes.push({ u: a.u + g * (b.u - a.u), v: a.v + g * (b.v - a.v), hit: false });
        break;
      }
      a = b;
    }
  }
  return holes;
}
