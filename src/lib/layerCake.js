// TASKS.csv #2905 (WA iron review; Matt's decision 2026-11-12) — the LAYER-CAKE stack: a flat-lying, conformable pile modelled as
// elevation grids, not as one GemPy field. On six 5-6.5 m iron-formation strands under 18 m cells, GemPy took 9.5 minutes and put the tops
// out of order and folded (17 % of the logged metres where they were logged); a pile like that is the easiest model there is.
//   * a package's anchor: an elevation grid through its picks (each hole's highest top of the unit). Its best-sampled top since #5201
//     (cakeAnchor; the first top when all have the same picks, as every top had before);
//   * each lower top: the one above minus an interpolated thickness (the drop from the top above to this one in each hole, 0 where the
//     unit is absent, never negative), so tops never cross or fold back; each top above the anchor: the one below plus its thickness;
//   * an unconformity (a new package, #1309) starts a new layer-cake: the top under it IS the unconformity (its own grid), the units
//     under it are a cake of their own from the next top down, truncated by the unconformity; every top is then held at or under the
//     one above it;
//   * each top and thickness is an exact field through its observations (#2905 follow-up, side 5): the Explicit surface's thin-plate spline
//     up to 600 of them, an exact local inverse-distance field over the 12 nearest beyond; each lower top's thickness is measured from the
//     MODELLED top above at its pick, so every top passes through its own picks. The tensioned minimum-curvature grid used before smoothed
//     them away: on the WA iron field (6,281 holes, six strands, the same picks and pinch-outs) it put 39.5 % of the logged metres in their
//     unit (a 185 m grid on 24 km), these fields 78.7 %, in 6 s either way; on the 268-hole block 60 % against 72 %;
//   * the grid (cakeGrid) carries the meshes and the block; the evaluated points (the model check) are read from the fields themselves.
// Out: what the sidecar's GemPy stack returns, so the rest of the run (clipping, contact fit, the model check, unit volumes, sections,
// "Add as block model") is the same code: surfaces [{ name, vertices: [[x, y, z]], faces: [[a, b, c]] }]; block { extent, resolution,
// ids (z fastest, then y, then x; id 1 = above the first top, id k + 1 = the unit under top k), labels [null, unit 1, ...] }; and
// `evaluated` (the id at each of evalPts, exactly, from the grids). API frame: x east, y north, z up, origin-relative. Pure.
import { thinPlate } from "./explicitSurface.js"; // the Explicit surface's spline, exact through its inputs
import { median } from "./arrayStats.js"; // #1114 — the one median
import { Delaunay } from "d3-delaunay";
import { capPastPicks } from "./thicknessCap.js"; // #5282 — past the picks a thick unit eases back to its median

// the grid over the box's plan: at most maxNodes a side (128: 0.7 s a grid; 200: 3.3 s, on a loaded machine), square cells, and no finer
// than `minCell` (half the hole spacing, finer only where the holes need it: #5233)
// TASKS.csv #4841 — square cells sized for the longer side and at least two rows put a 1,000 x 1 m strip's two rows of nodes at y = -2.9 and
// -10.7 m, outside it. Each axis now fits its own span: nx / ny the whole target cells in it, then cellX / cellY = span / count, so the nodes (cell
// centres) are inside the box on both axes. cell: the target size (the larger of the two, as reported).
export function cakeGrid(extent, maxNodes = 128, minCell = 0) {
  const [xmin, xmax, ymin, ymax] = extent;
  const target = Math.max((xmax - xmin) / maxNodes, (ymax - ymin) / maxNodes, minCell || 0, 1e-6);
  const nx = Math.max(2, Math.floor((xmax - xmin) / target + 1e-9)), ny = Math.max(2, Math.floor((ymax - ymin) / target + 1e-9)); // never finer than the target (but two a side)
  const cellX = (xmax - xmin) / nx || target, cellY = (ymax - ymin) / ny || target;
  return { xmin, ymax, cell: Math.max(cellX, cellY), cellX, cellY, nx, ny };
}

// bilinear between node centres (row 0 north), held at the edge
export function gridAt(values, g, x, y) {
  const fx = (x - g.xmin) / (g.cellX || g.cell) - 0.5, fy = (g.ymax - y) / (g.cellY || g.cell) - 0.5; // #4841
  const i0 = Math.max(0, Math.min(g.nx - 2, Math.floor(fx))), j0 = Math.max(0, Math.min(g.ny - 2, Math.floor(fy)));
  const tx = Math.max(0, Math.min(1, fx - i0)), ty = Math.max(0, Math.min(1, fy - j0));
  const k = j0 * g.nx + i0;
  const a = values[k], b = values[k + 1], c = values[k + g.nx], d = values[k + g.nx + 1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

// TASKS.csv #5231 — a unit volume's slab on finer nodes than the cake's own (half the hole spacing: 100 m on a 250 m coal pattern): the tops
// as the model reads them (gridAt, bilinear) and the ground at each fine node. On the cake's nodes the ground cut a seam at 100 m steps and
// its volume came out 11 % short of a cell-sum; at the block size it is within 0.2 %. f per side; groundAt(x, y) in the API frame, NaN off it.
export function refineSlabs(sl, f, groundAt = null) {
  const n = Math.max(1, Math.round(f)), nx = sl.nx * n, ny = sl.ny * n, cellX = sl.cellX / n, cellY = sl.cellY / n;
  const tops = sl.tops.map(() => new Float32Array(nx * ny)), ground = groundAt ? new Float32Array(nx * ny) : null;
  // #5237 — per unit absent at some picks: q = 2 w - 1 (presenceOf), 0 on its half-distance line, at each node (exact: not read between the
  // cake's nodes, which put the line up to 7 m off where q bends between its triangles, on a 250 m coal pattern)
  const pw = sl.presence ? sl.presence.map((o) => (o ? presenceOf(o) : null)) : null, pinch = pw ? pw.map((w) => (w ? new Float32Array(nx * ny) : null)) : null;
  const spline = sl.spline ? sl.spline.map((a) => (a ? new Float32Array(nx * ny) : null)) : null; // and the thickness spline, as the tops
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = sl.xmin + (i + 0.5) * cellX, y = sl.ymax - (j + 0.5) * cellY, q = j * nx + i;
    for (let k = 0; k < tops.length; k++) tops[k][q] = n === 1 ? sl.tops[k][q] : gridAt(sl.tops[k], sl, x, y);
    if (pinch) for (let k = 0; k < pinch.length; k++) if (pinch[k]) pinch[k][q] = 2 * pw[k](x, y) - 1;
    if (spline) for (let k = 0; k < spline.length; k++) if (spline[k]) spline[k][q] = n === 1 ? sl.spline[k][q] : gridAt(sl.spline[k], sl, x, y);
    if (ground) { const v = groundAt(x, y); ground[q] = Number.isFinite(v) ? v : NaN; }
  }
  return { ...sl, nx, ny, cellX, cellY, tops, ...(pinch ? { pinch } : {}), ...(spline ? { spline } : {}), ...(ground ? { ground } : {}) };
}
// the factor that brings the slab's nodes to the block size (extent / resolution: the block's), at most maxNodes nodes in all
export function slabFactor(sl, extent, resolution, maxNodes = 100_000) {
  const bx = (extent[1] - extent[0]) / resolution[0], by = (extent[3] - extent[2]) / resolution[1];
  const want = Math.ceil(Math.max(sl.cellX / bx, sl.cellY / by) - 1e-9), cap = Math.floor(Math.sqrt(maxNodes / (sl.nx * sl.ny)));
  return Math.max(1, Math.min(want, cap));
}

// the median distance from a hole's top to the nearest other hole's (in plan), from a bucket grid; 0 with fewer than 3
export function nearestSpacing(pts) {
  const P = [], seen = new Set();
  for (const p of pts) { const k = `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`; if (!seen.has(k)) { seen.add(k); P.push(p); } }
  if (P.length < 3) return 0;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const b = Math.max((x1 - x0) / Math.sqrt(P.length), (y1 - y0) / Math.sqrt(P.length), 1e-6), buckets = new Map(), key = (i, j) => i * 1000003 + j;
  for (const p of P) { const k = key(Math.floor((p.x - x0) / b), Math.floor((p.y - y0) / b)); const a = buckets.get(k); if (a) a.push(p); else buckets.set(k, [p]); }
  const d = [];
  for (const p of P) {
    const i0 = Math.floor((p.x - x0) / b), j0 = Math.floor((p.y - y0) / b);
    let best = Infinity;
    for (let r = 0; r < 64 && !(best <= (r - 1) * b); r++) for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
      if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
      for (const q of buckets.get(key(i, j)) || []) if (q !== p) best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
    }
    if (Number.isFinite(best)) d.push(best);
  }
  return median(d) || 0;
}

// one value per hole (its highest top of the unit: the first logged top down the hole); points without a hole stay as they are
export function topsByHole(points) {
  const by = new Map(), free = [];
  for (const p of points || []) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    if (p.hole_id == null) { free.push(p); continue; }
    const cur = by.get(p.hole_id);
    if (!cur || p.z > cur.z) by.set(p.hole_id, p);
  }
  return { by, all: [...by.values(), ...free] };
}

// an exact field through observations { x, y, v }: (x, y) -> v. A thin-plate spline up to MAX_SPLINE (a dense O(n^3) solve), an exact local
// inverse-distance field over the K_NEAR nearest beyond (a bucket grid finds them; a pick returns its own value), the mean when the
// observations cannot carry a surface (fewer than 3, in a line).
const MAX_SPLINE = 600, K_NEAR = 12;
// TASKS.csv #4832 — the search stopped one ring after the list first filled; with one cell count on both axes an elongated survey had cells
// 5,600 m wide and 100 m tall, and nearer points were never reached (twelve 100s 20 m away lost to twelve 0s 150 m away). The cells are now
// near-square (their own counts across and down), and the search stops only when no unvisited cell can hold a point nearer than the 12th.
function nearField(obs) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const o of obs) { if (o.x < x0) x0 = o.x; if (o.x > x1) x1 = o.x; if (o.y < y0) y0 = o.y; if (o.y > y1) y1 = o.y; }
  const w = Math.max(x1 - x0, 1e-9), h = Math.max(y1 - y0, 1e-9), side = Math.sqrt((w * h) / Math.max(1, obs.length / 4));
  const gx = Math.max(1, Math.min(4096, Math.round(w / side))), gy = Math.max(1, Math.min(4096, Math.round(h / side)));
  const sx = (x1 - x0) / gx || 1, sy = (y1 - y0) / gy || 1;
  const ci = (v, lo, st, n) => Math.min(n - 1, Math.max(0, Math.floor((v - lo) / st)));
  const lists = new Map();
  for (const o of obs) { const k = ci(o.x, x0, sx, gx) * gy + ci(o.y, y0, sy, gy); const l = lists.get(k); if (l) l.push(o); else lists.set(k, [o]); }
  const cells = new Map([...lists].map(([k, l]) => [k, { x: Float64Array.from(l, (o) => o.x), y: Float64Array.from(l, (o) => o.y), v: Float64Array.from(l, (o) => o.v) }]));
  const kd = new Float64Array(K_NEAR), kv = new Float64Array(K_NEAR);
  const visit = (i, j, x, y) => {
    const c = cells.get(i * gy + j);
    if (!c) return;
    for (let m0 = 0; m0 < c.x.length; m0++) {
      const d2 = (c.x[m0] - x) ** 2 + (c.y[m0] - y) ** 2;
      if (d2 >= kd[K_NEAR - 1]) continue;
      let m = K_NEAR - 1;
      while (m > 0 && kd[m - 1] > d2) { kd[m] = kd[m - 1]; kv[m] = kv[m - 1]; m--; }
      kd[m] = d2; kv[m] = c.v[m0];
    }
  };
  return (x, y) => {
    kd.fill(Infinity);
    const cx = ci(x, x0, sx, gx), cy = ci(y, y0, sy, gy);
    for (let r = 0; ; r++) {
      const i0 = cx - r, i1 = cx + r, j0 = cy - r, j1 = cy + r;
      for (let i = Math.max(0, i0); i <= Math.min(gx - 1, i1); i++) {
        if (i === i0 || i === i1) { for (let j = Math.max(0, j0); j <= Math.min(gy - 1, j1); j++) visit(i, j, x, y); continue; }
        if (j0 >= 0) visit(i, j0, x, y);
        if (j1 < gy && j1 !== j0) visit(i, j1, x, y);
      }
      // the nearest any unvisited cell can be: the distance to the visited square's sides that still have cells beyond them
      let bound = Infinity;
      if (i0 > 0) bound = Math.min(bound, x - (x0 + i0 * sx));
      if (i1 < gx - 1) bound = Math.min(bound, x0 + (i1 + 1) * sx - x);
      if (j0 > 0) bound = Math.min(bound, y - (y0 + j0 * sy));
      if (j1 < gy - 1) bound = Math.min(bound, y0 + (j1 + 1) * sy - y);
      if (bound === Infinity || (bound > 0 && kd[K_NEAR - 1] <= bound * bound)) break;
    }
    let sw = 0, sv = 0;
    for (let m = 0; m < K_NEAR && kd[m] < Infinity; m++) { if (kd[m] < 1e-12) return kv[m]; sw += 1 / kd[m]; sv += kv[m] / kd[m]; }
    return sw ? sv / sw : 0;
  };
}
// TASKS.csv #5234 — picks in one line (a single fence of holes; any two picks) carry no spline, and their mean missed each of them (a seam
// logged 1.5, 1.9 and 2.6 m was 2.0 m everywhere). Along the line: linear between the picks (picks at one place: their mean), the end picks'
// values beyond them; across it, the same. null when the picks are not in a line.
function lineField(obs) {
  let cx = 0, cy = 0;
  for (const o of obs) { cx += o.x; cy += o.y; }
  cx /= obs.length; cy /= obs.length;
  let sxx = 0, sxy = 0, syy = 0;
  for (const o of obs) { const dx = o.x - cx, dy = o.y - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  if (sxx + syy < 1e-12) return null;
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
  let span = 0, off = 0;
  for (const o of obs) { const dx = o.x - cx, dy = o.y - cy; span = Math.max(span, Math.abs(dx * ux + dy * uy)); off = Math.max(off, Math.abs(dy * ux - dx * uy)); }
  if (off > 1e-6 * span) return null;
  const at = obs.map((o) => ({ t: (o.x - cx) * ux + (o.y - cy) * uy, v: o.v })).sort((p, q) => p.t - q.t), T = [], V = [], tol = 1e-9 * span;
  for (let i = 0; i < at.length;) { let j = i, s = 0; while (j < at.length && at[j].t - at[i].t <= tol) s += at[j++].v; T.push(at[i].t); V.push(s / (j - i)); i = j; }
  const n = T.length;
  return (x, y) => {
    const t = (x - cx) * ux + (y - cy) * uy;
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    return V[lo] + ((t - T[lo]) / (T[hi] - T[lo])) * (V[hi] - V[lo]);
  };
}
export function fieldThrough(obs) {
  const mean = obs.length ? obs.reduce((t, o) => t + o.v, 0) / obs.length : 0;
  if (obs.length > MAX_SPLINE) return nearField(obs);
  if (obs.length >= 3) { const f = thinPlate(obs.map((o) => o.x), obs.map((o) => o.y), obs.map((o) => o.v)); if (f) return f; }
  if (obs.length >= 2) { const f = lineField(obs); if (f) return f; } // #5234
  return () => mean;
}

// TASKS.csv #5233 — where a unit is, by its thickness picks: 1 at a pick where it is logged (v >= eps), 0 where it is absent (#1030's
// pinch-out picks), linear on the picks' Delaunay triangles; beyond them, the value at the nearest point of their outline. null when the unit
// is at every pick. A thickness spline through 1 m in two holes and 0 in ten swung 0.1-0.5 m above 0 between the ten, and the seam spread
// over half the box; times this it is 0 from the absent holes on.
export function presenceOf(obs, eps = 1e-6) {
  const sites = new Map();
  for (const o of obs) { const k = `${o.x},${o.y}`, w = o.v >= eps ? 1 : 0, e = sites.get(k); if (e) e.w = Math.max(e.w, w); else sites.set(k, { x: o.x, y: o.y, w }); }
  const S = [...sites.values()];
  if (S.every((s) => s.w === 1)) return null;
  if (S.every((s) => s.w === 0)) return () => 0;
  const d = Delaunay.from(S, (s) => s.x, (s) => s.y), T = d.triangles, H = d.halfedges, nt = T.length / 3;
  if (!nt || d.collinear) return (x, y) => S[d.find(x, y)].w; // in a line: the nearest pick's
  const X = Float64Array.from(S, (s) => s.x), Y = Float64Array.from(S, (s) => s.y), Wv = Float64Array.from(S, (s) => s.w), hull = d.hull;
  const cross = (a, b, px, py) => (X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a]);
  const outside = (x, y) => { // the nearest point of the outline, linear along its edges
    let best = Infinity, val = 0;
    for (let q = 0; q < hull.length; q++) {
      const a = hull[q], b = hull[(q + 1) % hull.length], ex = X[b] - X[a], ey = Y[b] - Y[a], L = ex * ex + ey * ey;
      const t = L ? Math.max(0, Math.min(1, ((x - X[a]) * ex + (y - Y[a]) * ey) / L)) : 0, dd = (x - X[a] - t * ex) ** 2 + (y - Y[a] - t * ey) ** 2;
      if (dd < best) { best = dd; val = Wv[a] + t * (Wv[b] - Wv[a]); }
    }
    return val;
  };
  let last = 0; // a walk from the last triangle: the grid asks row by row
  return (x, y) => {
    let t = last;
    for (let step = 0; step < nt + 3; step++) {
      const i0 = T[3 * t], i1 = T[3 * t + 1], i2 = T[3 * t + 2], sg = Math.sign(cross(i0, i1, X[i2], Y[i2])) || 1;
      let next = -1;
      for (let e = 0; e < 3 && next < 0; e++) if (sg * cross(T[3 * t + e], T[3 * t + ((e + 1) % 3)], x, y) < -1e-9) next = H[3 * t + e] < 0 ? -2 : Math.floor(H[3 * t + e] / 3);
      if (next === -2) { last = t; return outside(x, y); }
      if (next < 0) {
        last = t;
        const A = cross(i1, i2, X[i0], Y[i0]), l0 = cross(i1, i2, x, y) / A, l1 = cross(i2, i0, x, y) / A;
        return Math.max(0, Math.min(1, l0 * Wv[i0] + l1 * Wv[i1] + (1 - l0 - l1) * Wv[i2]));
      }
      t = next;
    }
    return outside(x, y);
  };
}
// a unit's thickness: the exact field, times its presence eased (1 at a logged pick with a flat slope there, so nodes beside it read its
// thickness; 0 at an absent pick)
// TASKS.csv #5235 — Matt's decision: a unit logged in one hole and absent in the next ends halfway between them (the half-distance
// convention of coal modelling), not at the absent hole. q = 2 w - 1 is 0 where the presence is a half: the midpoint of each edge from a
// logged pick to an absent one, and inside a triangle the line through those midpoints. Over half the distance #5233's ease q (2 - q) bent
// four times as sharply at the logged pick and the grid went from 74 to 99 nodes a side on the #2905 pile; 1 - (1 - q)^3 is flat and
// unbent there (74 again) and tapers to the midpoint as a wedge.
const eased = (q, fv) => { if (q <= 0) return 0; const r = 1 - q; return Math.max(0, fv) * (1 - r * r * r); };
function thicknessField(obs) {
  const f = capPastPicks(obs, fieldThrough(obs)), w = presenceOf(obs); // #5282
  if (!w) return f;
  const t = (x, y) => { const q = 2 * w(x, y) - 1; return q <= 0 ? 0 : eased(q, f(x, y)); };
  t.spline = f; t.w = w; // #5237 — the slab's grid asks for the spline itself, signed, at every node (layerCake's topsAt)
  return t;
}

// TASKS.csv #3086 — a fault of the stack as a plane: through its points' centroid, with the normal of its orientations' mean pole (a fault
// picked along its trace has its points in a line) or, with no orientation, of the plane through its points. API frame (x east, y north,
// z up). -> { c: [x, y, z], n: [nx, ny, nz] (unit), conflicting? } or null (no usable orientation and the points in a line, or none)
// TASKS.csv #4835 — the orientations' poles were summed, so two readings of one steep fault with opposite dip directions (89° toward 90 and
// toward 270, 2° apart as planes) cancelled to a vertical pole: a horizontal fault. The normal is the principal axis of the poles'
// orientation tensor (a pole and its opposite are the same; summed in a fixed order, so the order of the readings does not matter). Readings
// with no clear axis (S1 < 0.7 or S2 > 0.2, the stereonet sheet suggestion's rule) are not used: the plane comes from the points when they
// span one (conflicting: true), else null; info.conflicting says which (the run names the fault).
const tensorAxis = (vs) => {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const v of vs) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += (v[i] * v[j]) / vs.length;
  for (let s = 0; s < 60; s++) { // Jacobi rotations
    let p = 0, q = 1;
    if (Math.abs(A[0][2]) > Math.abs(A[p][q])) { p = 0; q = 2; }
    if (Math.abs(A[1][2]) > Math.abs(A[p][q])) { p = 1; q = 2; }
    if (Math.abs(A[p][q]) < 1e-15) break;
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), cs = Math.cos(th), sn = Math.sin(th);
    for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = cs * x - sn * y; A[k][q] = sn * x + cs * y; }
    for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = cs * x - sn * y; A[q][k] = sn * x + cs * y; }
    for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = cs * x - sn * y; V[k][q] = sn * x + cs * y; }
  }
  const e = [0, 1, 2].map((i) => ({ s: A[i][i], v: [V[0][i], V[1][i], V[2][i]] })).sort((a, b) => b.s - a.s);
  const L = Math.hypot(...e[0].v) || 1, sg = e[0].v[2] < 0 ? -1 : 1;
  return { axis: e[0].v.map((x) => (sg * x) / L), s1: e[0].s, s2: e[1].s };
};
export function faultPlane(fault, info = null) {
  const P = (fault?.points || []).filter((p) => [p.x, p.y, p.z].every(Number.isFinite));
  if (!P.length) return null;
  const c = [0, 1, 2].map((a) => P.reduce((t, p) => t + [p.x, p.y, p.z][a], 0) / P.length);
  const O = (fault.orientations || []).filter((o) => Number.isFinite(o.dip) && Number.isFinite(o.azimuth));
  let conflicting = false;
  if (O.length) {
    const poles = O.map((o) => { const d = (o.dip * Math.PI) / 180, a = (o.azimuth * Math.PI) / 180; return [Math.sin(d) * Math.sin(a), Math.sin(d) * Math.cos(a), Math.cos(d)]; })
      .map((v) => (v[2] < 0 || (v[2] === 0 && (v[0] < 0 || (v[0] === 0 && v[1] < 0))) ? v.map((x) => -x) : v)).sort((u, v) => u[0] - v[0] || u[1] - v[1] || u[2] - v[2]);
    const t = tensorAxis(poles);
    if (t.s1 >= 0.7 && t.s2 <= 0.2) return { c, n: t.axis };
    conflicting = true;
    if (info) info.conflicting = true;
  }
  if (P.length < 3) return null;
  // the plane through the points: the covariance's least-variance direction (inverse iteration), if the points span a plane
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of P) { const d = [p.x - c[0], p.y - c[1], p.z - c[2]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
  const tr3 = C[0][0] + C[1][1] + C[2][2];
  if (!(tr3 > 0)) return null;
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const A = C.map((r, i) => r.map((v, j) => v / tr3 + (i === j ? 1e-9 : 0)));
  const D = det(A);
  if (!(Math.abs(D) > 0)) return null;
  const solve = (b) => [0, 1, 2].map((k) => det(A.map((r, i) => r.map((v, j) => (j === k ? b[i] : v)))) / D);
  let v = [0.3, 0.5, 0.8];
  for (let it = 0; it < 40; it++) { const w = solve(v), L = Math.hypot(...w); if (!(L > 0)) return null; v = w.map((q) => q / L); }
  // the two larger spreads: the points must span a plane, not a line
  const Cv = C.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), least = v[0] * Cv[0] + v[1] * Cv[1] + v[2] * Cv[2];
  const minor = (tr3 - least) / 2; // at most the middle spread
  const mid = tr3 - least - Math.max(C[0][0], C[1][1], C[2][2]);
  if (!(minor > 0) || !(least < 0.1 * minor) || !(mid > 1e-6 * tr3)) return null;
  return conflicting ? { c, n: v, conflicting } : { c, n: v };
}
// which side of every fault plane a point is on: one character per fault -> the fault block's key ("" with no faults)
// TASKS.csv #5264 — a fault cut by another is two planes (halves, one each side of fault `by`, which comes before it): the half on the
// point's side of `by`
const NEAR_CUT_M = 10; // #5267 — evidence this close to the fault that cuts a fault belongs to neither half
const halfOf = (f, key) => (f.halves ? f.halves[key[f.by] === "+" ? 1 : 0] : f);
const blockKey = (planes, x, y, z) => { let k = ""; for (const f of planes) { const h = halfOf(f, k); k += (x - h.c[0]) * h.n[0] + (y - h.c[1]) * h.n[1] + (z - h.c[2]) * h.n[2] >= 0 ? "+" : "-"; } return k; };
// TASKS.csv #5264 (study #5256) — a fault built with a finite extent (the Faults pane's "finite": the ellipse around its evidence plus a
// margin, faultEvidence.faultEllipse, the same ellipse here) has its tips at the ends of the ellipse's long axis (along strike): its throw
// is whole at the centre and falls linearly to 0 at each tip (a fault's own profile; a plateau over the inner half put the #5256 study's
// F3 at 34 m where it had 24 m and 7 m, P90 5-9 m beside it against 2-3 m); past the tips there is no fault. -> the ellipse, or null. points: its evidence (not points on its sheet)
function tipEllipse(points, n, marginM) {
  const P = points.filter((p) => !p.sheet && [p.x, p.y, p.z].every(Number.isFinite));
  if (!P.length || !(marginM >= 0)) return null;
  const c = [0, 1, 2].map((a) => P.reduce((t, p) => t + [p.x, p.y, p.z][a], 0) / P.length);
  let u = [-n[1], n[0], 0]; const ul = Math.hypot(u[0], u[1]);
  u = ul > 1e-9 ? [u[0] / ul, u[1] / ul, 0] : [1, 0, 0];
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  let a = 0, b = 0;
  for (const p of P) { const d = [p.x - c[0], p.y - c[1], p.z - c[2]]; a = Math.max(a, Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2])); b = Math.max(b, Math.abs(d[0] * v[0] + d[1] * v[1] + d[2] * v[2])); }
  const A = a + marginM;
  return A > 0 ? { c, u, v, a: A, b: Math.max(b + marginM, A / 2) } : null;
}
// the throw's share at a place: 1 with no tip, 0 past the tip. Along strike only (the ellipse's long axis): every top at one place moves by
// the same share, so the units keep their thickness (a share that also fell down dip stretched the unit between two tops near the tip)
const taperAt = (f, x, y) => {
  const e = f.tip;
  if (!e) return 1;
  const s = ((x - e.c[0]) * e.u[0] + (y - e.c[1]) * e.u[1]) / e.a;
  return Math.max(0, Math.min(1, 1 - Math.abs(s)));
};
// a fault plane as a mesh, cut to the box: a grid over the plane along strike and down dip (a box 24 km wide and 300 m tall gets fine steps
// down dip: one step size from the box's diagonal left no row of cells inside it).
// TASKS.csv #4840 — the triangles whose centre was in the box were kept and their corners clamped to the box one coordinate at a time, which
// moved corners off the plane (1.0 m on a fault dipping 60 toward 45 through a 100 m cube). The plane's own section of the box (a convex
// polygon of 3-6 corners, from the box's 12 edges) is cut out of the grid instead: a triangle inside it is kept as it is, one across its edge
// is clipped to it (Sutherland-Hodgman) and fanned. Every vertex is on the plane and in the box; the triangles cover exactly that polygon.
function faultMesh(plane, extent, name, steps = 48) {
  const [xmin, xmax, ymin, ymax, zmin, zmax] = extent, n = plane.n;
  let e1 = [-n[1], n[0], 0];
  if (Math.hypot(...e1) < 1e-6) e1 = [1, 0, 0];
  const l1 = Math.hypot(...e1);
  e1 = e1.map((v) => v / l1);
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2, cz = (zmin + zmax) / 2;
  const t = (cx - plane.c[0]) * n[0] + (cy - plane.c[1]) * n[1] + (cz - plane.c[2]) * n[2];
  const o = [cx - t * n[0], cy - t * n[1], cz - t * n[2]]; // the box centre, on the plane
  const to2 = (p) => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return [d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2]]; };
  const to3 = ([a, b]) => [o[0] + a * e1[0] + b * e2[0], o[1] + a * e1[1] + b * e2[1], o[2] + a * e1[2] + b * e2[2]];
  // the plane's section of the box: where it crosses the 12 edges (and any corner on it), in plane coordinates, around their centre
  const corners = [];
  for (const x of [xmin, xmax]) for (const y of [ymin, ymax]) for (const z of [zmin, zmax]) corners.push([x, y, z]);
  const side = (p) => (p[0] - plane.c[0]) * n[0] + (p[1] - plane.c[1]) * n[1] + (p[2] - plane.c[2]) * n[2];
  const span = Math.max(xmax - xmin, ymax - ymin, zmax - zmin, 1e-9), eps = 1e-12 * span;
  const hits = [];
  const add = (p) => { const q = to2(p); if (!hits.some((h) => Math.abs(h[0] - q[0]) <= 1e-9 * span && Math.abs(h[1] - q[1]) <= 1e-9 * span)) hits.push(q); };
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const p = corners[i], q = corners[j];
    if ((p[0] !== q[0]) + (p[1] !== q[1]) + (p[2] !== q[2]) !== 1) continue; // a box edge
    const s0 = side(p), s1 = side(q);
    if (Math.abs(s0) <= eps) add(p);
    if (Math.abs(s1) <= eps) add(q);
    if ((s0 < -eps && s1 > eps) || (s0 > eps && s1 < -eps)) { const u = s0 / (s0 - s1); add([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1]), p[2] + u * (q[2] - p[2])]); }
  }
  if (hits.length < 3) return { name, vertices: [], faces: [] };
  const ma = hits.reduce((s, h) => s + h[0], 0) / hits.length, mb = hits.reduce((s, h) => s + h[1], 0) / hits.length;
  const poly = hits.sort((p, q) => Math.atan2(p[1] - mb, p[0] - ma) - Math.atan2(q[1] - mb, q[0] - ma)); // counter-clockwise
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const tol = 1e-9 * span * span;
  const inPoly = (r) => poly.every((p, i) => cross(p, poly[(i + 1) % poly.length], r) >= -tol);
  const clip = (tri) => { // the triangle cut to the polygon (both convex)
    let out = tri;
    for (let i = 0; i < poly.length && out.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], inp = out, res = [];
      for (let k = 0; k < inp.length; k++) {
        const s = inp[k], e = inp[(k + 1) % inp.length], cs = cross(p, q, s), ce = cross(p, q, e);
        if (cs >= -tol) res.push(s);
        if ((cs >= -tol) !== (ce >= -tol)) { const u = cs / (cs - ce); res.push([s[0] + u * (e[0] - s[0]), s[1] + u * (e[1] - s[1])]); }
      }
      out = res;
    }
    return out;
  };
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const [a, b] of poly) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const grid = [];
  for (let j = 0; j <= steps; j++) for (let i = 0; i <= steps; i++) grid.push([a0 + ((a1 - a0) * i) / steps, b0 + ((b1 - b0) * j) / steps]);
  const inside = grid.map(inPoly), vertices = grid.map(to3), faces = [];
  const area2 = (p, q, r) => Math.abs(cross(p, q, r));
  const keep = (ids) => {
    if (ids.every((k) => inside[k])) { faces.push(ids); return; }
    const piece = clip(ids.map((k) => grid[k]));
    if (piece.length < 3) return;
    const base = vertices.length;
    piece.forEach((p) => vertices.push(to3(p)));
    for (let k = 1; k < piece.length - 1; k++) if (area2(piece[0], piece[k], piece[k + 1]) > tol) faces.push([base, base + k, base + k + 1]);
  };
  for (let j = 0; j < steps; j++) for (let i = 0; i < steps; i++) {
    const a = j * (steps + 1) + i, b = a + 1, c = a + steps + 1, d = c + 1;
    keep([a, c, b]);
    keep([b, c, d]);
  }
  return { name, vertices, faces };
}

// specs: the stack's units youngest first [{ meshName, points: [{ x, y, z, hole_id? }], package? }]; extent [xmin, xmax, ymin, ymax, zmin,
// zmax]; resolution [nx, ny, nz] (the block's). -> { surfaces, block, evaluated, grid, report: { units: [{ unit, thickness: { holes,
// median, zeroHoles } | null, packageTop }], clamped: [{ unit, nodes }], blocks?, faultsLeftOut? } } | { error }
// onProgress(done, total) (#3085): after each top's field, and once more after the block (total = units + 1)
// TASKS.csv #3086 — faults [{ meshName, points, orientations }]: each a plane (faultPlane), and the pile is a cake of its own in every fault
// block (one side of each plane): a package's first top through that block's own picks, each lower top's thickness measured in each pick's
// own block, so the tops step at the faults. A block with fewer than MIN_BLOCK_PICKS picks of a top takes that top from all of them (said in
// report.blocks.fromAll). Each block's surface is drawn where it lies in that block, its triangles split on the fault planes (#4833); a block
// cell and an evaluated point are in the block of their own place. The faults come back
// as their planes, cut to the box. With no fault: one block, as before.
export const MIN_BLOCK_PICKS = 3;
// #5233 — the grid's thickness at a pick within 5 cm of the fields', where maxNodes allows. At 2 cm the #2905 pile (a unit stepping from 0 to
// 5 m between holes 85 m apart) took 128 nodes a side and 8x the time of its 24; at 5 cm 74 and 3.5x. The coal seam: 22 x 15, misses 1.5 cm.
export const CAKE_MISS_M = 0.05;
// TASKS.csv #5201 — the top a cake hangs from, among tops s .. e (pointsByTop: each top's picks): of the tops whose picks (one per hole) can carry
// a surface (three or more, not in a line), the one with the most picks, then the widest spread (the picks' plan covariance), then the
// youngest; none can: the youngest (s), as before. A pile whose every top has the same picks (pinch-outs included, #1030) keeps its first top.
export function cakeAnchor(pointsByTop, s, e) {
  let best = s, bestN = -1, bestSpread = -1;
  for (let k = s; k <= e; k++) {
    const P = topsByHole(pointsByTop[k]).all;
    if (P.length < 3) continue;
    let mx = 0, my = 0;
    for (const p of P) { mx += p.x; my += p.y; }
    mx /= P.length; my /= P.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const p of P) { sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; sxy += (p.x - mx) * (p.y - my); }
    const det = (sxx * syy - sxy * sxy) / (P.length * P.length);
    if (!(det > 1e-9 * ((sxx + syy) / P.length) ** 2)) continue; // in a line
    const spread = Math.sqrt(det);
    if (P.length > bestN || (P.length === bestN && spread > bestSpread * (1 + 1e-9))) { best = k; bestN = P.length; bestSpread = spread; }
  }
  return best;
}
export function layerCake(specs, extent, resolution, { maxNodes = 128, evalPts = null, onProgress = null, faults = [], fieldsOnly = false } = {}) {
  const n = specs.length;
  if (!n) return { error: "no units" };
  const tops = specs.map((s) => topsByHole(s.points));
  const spacing = nearestSpacing(tops.flatMap((t) => [...t.by.values()]));
  let g = cakeGrid(extent, maxNodes, spacing / 2); // #5233: finer below, where the holes need it
  for (let k = 0; k < n; k++) if (!tops[k].all.length) return { error: `${specs[k].meshName}: no top picks` };
  const report = { units: [], clamped: [] };
  const pkgOf = specs.map((s) => s.package ?? 0);
  // #3086 — the fault planes and every pick's block
  const planes = [], faultNames = [];
  // TASKS.csv #4830 — a fault's offsets (the units it offsets, from a chosen one down; absent: every unit) were dropped and every unit was split
  // at every fault, so a cover laid down after the fault stepped at it too. A unit a fault does not offset is now fitted across it. A fault
  // offsetting another fault cannot be modelled with fixed planes: that link is ignored and said (report.faultLinksIgnored).
  // TASKS.csv #5264 — it is now: the fault it offsets is two planes, each through that fault's own evidence on one side of it, with its
  // orientation (report.faultsSplit); ignored only where that fault has no evidence on one side, or is cut by more than one, or cuts one itself
  // TASKS.csv #5275 (found in #5267) — with no evidence on one side, that side's plane is the other's moved by the cutting fault's step
  // (report.faultsSplit[].movedM): the tops' rise across it, each pick within 2 spacings of it less the other side's top there (fitted
  // through that side's picks in the same block of the other faults), the median. Vertical, as the tops step; the sign from the down side.
  // No step to measure (no tops on one side): ignored as before.
  const unitNames = new Set(specs.map((s) => s.meshName)), allFaults = new Set((faults || []).map((f) => f.meshName));
  const solved = [];
  for (const f of faults || []) {
    const info = {}, pl = faultPlane(f, info);
    if (info.conflicting) (report.faultsConflicting ||= []).push(f.meshName); // #4835 — its readings disagree: not used
    if (!pl) { (report.faultsLeftOut ||= []).push(f.meshName); continue; }
    const tip = f.extent?.kind === "finite" ? tipEllipse(f.points || [], pl.n, Number(f.extent.marginM) || 0) : null; // #5264
    solved.push({ f, pl: { ...pl, targets: Array.isArray(f.offsets) ? new Set(f.offsets) : null, ...(tip ? { tip } : {}) } });
  }
  const builtOf = new Map(solved.map((x) => [x.f.meshName, x]));
  // #5275 — fault A's step, the tops' rise from its - side to its + side (offA: a point's signed distance from A); null with none measured
  const stepAcross = (A, offA) => {
    const near = Math.max(2 * spacing, 200), others = solved.filter((x) => x !== A).map((x) => x.pl), steps = [];
    const blockOf = (p) => others.map((pl) => ((p.x - pl.c[0]) * pl.n[0] + (p.y - pl.c[1]) * pl.n[1] + (p.z - pl.c[2]) * pl.n[2] >= 0 ? "+" : "-")).join("");
    specs.forEach((sp, k) => {
      if (A.pl.targets && !A.pl.targets.has(sp.meshName)) return;
      const by = new Map(); // block of the other faults -> [the picks on A's - side, on its + side]
      for (const p of tops[k].all) {
        if (![p.x, p.y, p.z].every(Number.isFinite)) continue;
        const b = blockOf(p);
        if (!by.has(b)) by.set(b, [[], []]);
        by.get(b)[offA(p) >= 0 ? 1 : 0].push(p);
      }
      for (const sides of by.values()) for (const [from, to, sign] of [[0, 1, 1], [1, 0, -1]]) {
        if (sides[from].length < MIN_BLOCK_PICKS) continue;
        const mine = sides[to].filter((p) => Math.abs(offA(p)) <= near);
        if (!mine.length) continue;
        const fz = fieldThrough(sides[from].map((p) => ({ x: p.x, y: p.y, v: p.z })));
        for (const p of mine) steps.push(sign * (p.z - fz(p.x, p.y)));
      }
    });
    return steps.length ? median(steps) : null;
  };
  const cutBy = new Map(); // fault -> [the faults that offset it]
  for (const { f } of solved) for (const u of Array.isArray(f.offsets) ? f.offsets : []) if (allFaults.has(u) && !unitNames.has(u)) cutBy.set(u, [...(cutBy.get(u) || []), f.meshName]);
  for (const f of faults || []) {
    const links = Array.isArray(f.offsets) ? f.offsets.filter((u) => allFaults.has(u) && !unitNames.has(u)) : [];
    const ignored = links.filter((u) => {
      const B = builtOf.get(u), A = builtOf.get(f.meshName);
      if (!A || !B || cutBy.get(u).length !== 1 || cutBy.has(f.meshName) || A.pl.halves) return true;
      // #5267 (study #5265): evidence within NEAR_CUT_M of the cutting fault (a trace drawn up to it, a pick at the junction) counts for
      // neither side: on one side it pulled that half towards the other half's place
      const nA = Math.hypot(...A.pl.n) || 1, offA = (p) => ((p.x - A.pl.c[0]) * A.pl.n[0] + (p.y - A.pl.c[1]) * A.pl.n[1] + (p.z - A.pl.c[2]) * A.pl.n[2]) / nA;
      const ev = (B.f.points || []).filter((p) => !p.sheet && [p.x, p.y, p.z].every(Number.isFinite) && Math.abs(offA(p)) > NEAR_CUT_M);
      const neg = ev.filter((p) => offA(p) < 0), pos = ev.filter((p) => offA(p) >= 0);
      if (!neg.length && !pos.length) return true;
      const half = (P) => ({ c: [0, 1, 2].map((a) => P.reduce((t, p) => t + [p.x, p.y, p.z][a], 0) / P.length), n: B.pl.n });
      let halves = null, movedM = null;
      if (neg.length && pos.length) halves = [half(neg), half(pos)];
      else { // #5275
        const s = stepAcross(A, offA);
        if (s == null) return true;
        const h = half(neg.length ? neg : pos), dz = neg.length ? s : -s, m = { c: [h.c[0], h.c[1], h.c[2] + dz], n: h.n };
        halves = neg.length ? [h, m] : [m, h];
        movedM = Math.round(dz * 10) / 10;
      }
      B.pl = { ...B.pl, halves, byName: f.meshName };
      (report.faultsSplit ||= []).push({ fault: u, by: f.meshName, ...(movedM != null ? { movedM } : {}) });
      return false;
    });
    if (ignored.length) (report.faultLinksIgnored ||= []).push({ fault: f.meshName, faults: ignored });
  }
  // a fault cut by another comes after it (its key reads the other's side first)
  for (const x of [...solved.filter((q) => !q.pl.halves), ...solved.filter((q) => q.pl.halves)]) { planes.push(x.pl); faultNames.push(x.f.meshName); }
  planes.forEach((pl) => { if (pl.halves) pl.by = faultNames.indexOf(pl.byName); });
  if (planes.some((pl) => pl.tip)) report.faultTips = planes.flatMap((pl, i) => (pl.tip ? [faultNames[i]] : []));
  const offsetBy = specs.map((s) => planes.map((pl) => !pl.targets || pl.targets.has(s.meshName))); // per unit, per plane: does it step there
  const keyOf = (x, y, z) => (planes.length ? blockKey(planes, x, y, z) : "");
  const pickKey = tops.map((t) => t.all.map((p) => keyOf(p.x, p.y, p.z)));
  const blockKeys = [...new Set(pickKey.flat())].sort();
  if (!blockKeys.length) blockKeys.push("");
  const multi = blockKeys.length > 1;
  // the fields, top down, per block: a cake's first top through its picks; each lower top as a thickness under the one above
  const fields = new Map(blockKeys.map((b) => [b, new Array(n)]));
  // a place in a block with no picks at all: the cake of the block with picks that differs from it at the fewest faults, a tipped fault's
  // side first (past its tip it offsets nothing), else the first such block. TASKS.csv #5276 (study #5256) — it took the first block's cake:
  // a sliver cut out by a tipped fault's plane extended past its tip read one throw of another fault off (45-52 m at a junction of three)
  const emptyTo = new Map();
  const blockOr0 = (b) => {
    if (fields.has(b)) return b;
    let to = emptyTo.get(b);
    if (to === undefined) {
      let best = Infinity;
      to = blockKeys[0];
      for (const k of blockKeys) {
        if (!fields.has(k)) continue;
        let d = 0;
        for (let f = 0; f < k.length; f++) if (k[f] !== b[f]) d += planes[f]?.tip ? 1 : 1.001;
        if (d < best) { best = d; to = k; }
      }
      emptyTo.set(b, to);
    }
    return to;
  };
  const fromAll = []; // #3086 — [{ unit, block, picks }] where a block had too few picks of a top
  // TASKS.csv #5201 (user-sourced, from #5157) — the cakes: package 0's tops; under an unconformity (#1309) the unconformity alone, then the
  // package's other tops. Each cake hangs from its anchor (cakeAnchor: the best-sampled top), gridded through its picks: the tops above it are
  // it plus thicknesses (`up`), those below it minus thicknesses (`thick`). Hung from the first top, a coal pile whose young seams the ground
  // erodes was hung from three picks on a line, and the lower tops missed their own picks (#5157: Top of SB by 11.3 m).
  const cakes = [];
  for (let k = 0; k < n; k++) {
    if (k > 0 && pkgOf[k] === pkgOf[k - 1]) continue;
    let e = k;
    while (e + 1 < n && pkgOf[e + 1] === pkgOf[k]) e++;
    if (k === 0) cakes.push({ s: 0, e });
    else { cakes.push({ s: k, e: k }); if (e > k) cakes.push({ s: k + 1, e }); }
  }
  for (const c of cakes) c.a = cakeAnchor(tops.map((t) => t.all), c.s, c.e);
  // every top at places (xs, ys) in block b, in order, each held at or under the one above (an unconformity truncates the cake under it;
  // nothing crosses). upTo: the tops 0 .. upTo only (with their cake's anchor and the tops above it); clamped (optional): per top, a mask of
  // the places held under the one above (#4839). Only the tops built so far. out.raw: the tops before that hold (#5201: a top above the anchor
  // is the one under it plus its thickness). sig (optional, #5237): per unit, its thickness spline at each place, signed (null for a unit with
  // no thickness field: a cake's last).
  const topsAt = (xs, ys, upTo = n - 1, clamped = null, b = blockKeys[0], sig = null) => {
    const out = new Array(n), raw = new Array(n), F = fields.get(blockOr0(b)), m = xs.length;
    const th = (f, i, sk) => { // unit thickness at place i; with sk, the spline's own value kept there
      if (!sk) return f(xs[i], ys[i]);
      const s = f.spline ? f.spline(xs[i], ys[i]) : f(xs[i], ys[i]);
      sk[i] = s;
      return f.spline ? eased(2 * f.w(xs[i], ys[i]) - 1, s) : s;
    };
    let prev = null; // the top placed last, above
    const place = (k) => {
      const z = new Float64Array(m), r = raw[k];
      for (let i = 0; i < m; i++) {
        let v = r[i];
        if (prev && v > prev[i]) { if (v > prev[i] + 1e-9 && clamped) clamped[k][i] = 1; v = prev[i]; }
        z[i] = v;
      }
      out[k] = z; prev = z;
    };
    for (const c of cakes) {
      if (c.s > upTo || !F[c.a]) break;
      const fa = F[c.a].top, za = new Float64Array(m);
      for (let i = 0; i < m; i++) za[i] = fa(xs[i], ys[i]);
      raw[c.a] = za;
      for (let k = c.a - 1; k >= c.s && F[k]; k--) {
        const f = F[k].up, z = new Float64Array(m), below = raw[k + 1], sk = sig ? (sig[k] = new Float64Array(m)) : null;
        for (let i = 0; i < m; i++) z[i] = below[i] + Math.max(0, th(f, i, sk));
        raw[k] = z;
      }
      for (let k = c.s; k <= c.a; k++) if (raw[k]) place(k);
      for (let k = c.a + 1; k <= c.e && k <= upTo && F[k]; k++) {
        const f = F[k].thick, z = new Float64Array(m), above = out[k - 1], sk = sig ? (sig[k - 1] = new Float64Array(m)) : null;
        for (let i = 0; i < m; i++) z[i] = above[i] - Math.max(0, th(f, i, sk));
        raw[k] = z;
        place(k);
      }
    }
    out.raw = raw;
    return out;
  };
  // the observations of top k in block b (on b's side of each fault that offsets unit k, #4830), or all of them when the block has too few
  const inBlock = (k, b, list) => {
    if (!multi) return list;
    const on = offsetBy[k], same = (key) => { for (let f = 0; f < on.length; f++) if (on[f] && key[f] !== b[f]) return false; return true; };
    const own = list.filter((_, i) => same(pickKey[k][i]));
    if (own.length === list.length) return list; // no fault offsets this unit here
    if (own.length >= MIN_BLOCK_PICKS) return own;
    fromAll.push({ unit: specs[k].meshName, block: b, picks: own.length });
    return list;
  };
  // TASKS.csv #5265 (found in #5264) — a cake's anchor in a block with too few picks of it came from all the blocks' picks, one throw off (45 m
  // on study #5256's north-east block). It comes instead from the neighbouring block across one fault (the one with the most picks of it),
  // those picks moved by the step measured at the sparse block's own picks of the cake's tops near that fault: each pick minus the
  // neighbour's top there (fitted through the neighbour's picks of it), the median. With no such pick, all the picks as before. The anchor
  // only: the tops above and below it are thicknesses, the same across a fault.
  const sideOf = (k, b) => { const on = offsetBy[k]; return (key) => { for (let f = 0; f < on.length; f++) if (on[f] && key[f] !== b[f]) return false; return true; }; };
  const anchorIn = (c, b, obs) => {
    const a = c.a;
    if (!multi) return obs;
    const own = obs.filter((_, i) => sideOf(a, b)(pickKey[a][i]));
    if (own.length === obs.length || own.length >= MIN_BLOCK_PICKS) return inBlock(a, b, obs);
    const near = Math.max(2 * spacing, 200);
    let best = null;
    for (let f = 0; f < planes.length; f++) {
      if (!offsetBy[a][f]) continue;
      const nb = b.slice(0, f) + (b[f] === "+" ? "-" : "+") + b.slice(f + 1), inNbA = sideOf(a, nb);
      const nbOwn = obs.filter((_, i) => inNbA(pickKey[a][i]));
      if (nbOwn.length < MIN_BLOCK_PICKS || (best && nbOwn.length <= best.nbOwn.length)) continue;
      const h = halfOf(planes[f], b), steps = [], dists = [];
      for (let k = c.s; k <= c.e; k++) {
        if (!offsetBy[k][f]) continue;
        const P = tops[k].all, inB = sideOf(k, b), inNb = sideOf(k, nb);
        const mine = P.filter((p, i) => inB(pickKey[k][i]) && Math.abs((p.x - h.c[0]) * h.n[0] + (p.y - h.c[1]) * h.n[1] + (p.z - h.c[2]) * h.n[2]) <= near);
        const theirs = mine.length ? P.filter((_, i) => inNb(pickKey[k][i])) : [];
        if (theirs.length < MIN_BLOCK_PICKS) continue;
        const fk = fieldThrough(theirs.map((p) => ({ x: p.x, y: p.y, v: p.z })));
        for (const p of mine) {
          steps.push(p.z - fk(p.x, p.y));
          let d = Infinity;
          for (const q of theirs) d = Math.min(d, Math.hypot(q.x - p.x, q.y - p.y));
          dists.push(d);
        }
      }
      if (steps.length) best = { nb, nbOwn, step: median(steps), dist: median(dists) };
    }
    if (!best) return inBlock(a, b, obs);
    // TASKS.csv #5283 (found in #5282) — distM: how far (in plan, the median) the sparse block's picks are from the neighbour's nearest pick
    // of the same top. The neighbour's top is read there, and 300 m past its picks on a folded pile its relief read as throw (-139 m for a
    // true -80 m); no geometry rule did better, so the notice says the distance and the user judges the step.
    fromAll.push({ unit: specs[a].meshName, block: b, picks: own.length, from: best.nb, stepM: Math.round(best.step * 10) / 10, distM: Math.round(best.dist) });
    return [...own, ...best.nbOwn.map((o) => ({ ...o, v: o.v + best.step }))];
  };
  // top j modelled at top k's picks P, each in its own fault block; raw: before the hold under the top above (#5201)
  const modelledAt = (P, k, j, raw = false) => {
    const pick = (T) => (raw ? T.raw : T)[j];
    if (!multi) return pick(topsAt(P.map((p) => p.x), P.map((p) => p.y), j));
    const v = new Float64Array(P.length);
    for (const b of blockKeys) {
      const idx = [];
      P.forEach((_, i) => { if (pickKey[k][i] === b) idx.push(i); });
      if (!idx.length) continue;
      const a = pick(topsAt(idx.map((i) => P[i].x), idx.map((i) => P[i].y), j, null, b));
      idx.forEach((i, m) => { v[i] = a[m]; });
    }
    return v;
  };
  // TASKS.csv #5264 — a fault with a tip (study #5256): its throw is a share w of the whole at each place, 0 past its tip line. Each block's
  // tops are fitted through its own picks as before (where w = 1 they are the tops); the restored cake (built below) is one cake across the
  // tipped faults, through the picks with each hanging wall moved back by w times the fault's throw: at a place it is moved forward again by
  // its own w. Where w < 1 the top is W times the block's own and (1 - W) times the restored one (W: the product of the tipped faults' w),
  // so it passes through the picks (both do), keeps the block's own steps where the throw is whole, and is one surface past the tip.
  const tipFaults = planes.flatMap((pl, f) => (pl.tip ? [f] : [])), tipped = multi && tipFaults.length > 0;
  const hwChar = (f) => (planes[f].n[2] >= 0 ? "+" : "-"); // the hanging wall: the side above the plane
  // throwOf[f][k]: Map(context -> the hanging wall's top minus the footwall's at the centre: the median of each step over its share w, at the
  // picks near the fault where w >= 0.5). A context:
  // the block key without that fault's own side (across another fault the throw is its own, and none is known with no picks near it there)
  let restored = null, throwOf = null;
  const ctxOf = (key, f) => key.slice(0, f) + key.slice(f + 1);
  const throwAt = (f, k, key) => throwOf[f][k]?.get(ctxOf(key, f));
  const blendTops = (b, xs, ys, Tops) => {
    const own = Tops(b), m = xs.length, out = own.map((z) => Float64Array.from(z));
    if (!restored) return out;
    const R = restored.topsAt(xs, ys, n - 1, null, restored.keyFrom(b));
    for (let k = 0; k < n; k++) {
      const fs = tipFaults.filter((f) => offsetBy[k][f] && Number.isFinite(throwAt(f, k, b)));
      if (!fs.length) continue;
      for (let i = 0; i < m; i++) {
        let Wt = 1, add = 0;
        for (const f of fs) { const w = taperAt(planes[f], xs[i], ys[i]); Wt *= w; if (b[f] === hwChar(f)) add += w * throwAt(f, k, b); }
        if (Wt < 1) out[k][i] = Wt * own[k][i] + (1 - Wt) * (R[k][i] + add);
      }
    }
    for (let k = 1; k < n; k++) for (let i = 0; i < m; i++) if (out[k][i] > out[k - 1][i]) out[k][i] = out[k - 1][i]; // held under the one above
    return out;
  };
  const rows = []; // [sort key, report row]: report.units in stack order
  const thickAt = []; // #5233 — each unit's thickness picks: { k: the top they are picks of, hi / lo: the unit's top and the next, obs }
  // TASKS.csv #5237 — a unit's slab ended where its gridded thickness reached 0, and the tops' bilinear tails ran it a cake cell past its
  // pinch-out, so its edge followed the cells. The slab is now cut (unitVolumes.slabShell) where the unit ends: its half-distance line (q = 0;
  // presence: the unit's thickness picks when it is absent at some, refineSlabs makes q = 2 w - 1 at each slab node) and where its thickness
  // spline is 0 (spline: the spline at the cake's nodes, read between them). One block only (no slabs with faults).
  const presence = new Array(n).fill(null), absentAt = (k, obs) => { if (!multi && obs.some((o) => o.v < 1e-6) && obs.some((o) => o.v >= 1e-6)) presence[k] = obs.map((o) => ({ x: o.x, y: o.y, v: o.v })); };
  let built = 0;
  const thicknessRow = (obs) => ({ holes: obs.length, median: median(obs.filter((o) => o.v >= 1e-6).map((o) => o.v)) || 0, zeroHoles: obs.filter((o) => o.v < 1e-6).length }); // the median where present
  for (const c of cakes) {
    // the anchor: a field through its picks (a cake under an unconformity: the unconformity itself, then the package's best-sampled top)
    const a = c.a, obsA = tops[a].all.map((p) => ({ x: p.x, y: p.y, v: p.z }));
    for (const b of blockKeys) fields.get(b)[a] = { top: fieldThrough(anchorIn(c, b, obsA)) }; // #5265
    rows.push([a - 0.5, { unit: specs[a].meshName, thickness: null, packageTop: true }]);
    onProgress?.(++built, n + 1);
    // #5201 — each top above the anchor: the unit under it as a thickness over the MODELLED top below, at the top's own picks
    for (let k = a - 1; k >= c.s; k--) {
      const P = tops[k].all, below = modelledAt(P, k, k + 1, true);
      const obs = P.map((p, i) => ({ x: p.x, y: p.y, v: Math.max(0, p.z - below[i]) }));
      for (const b of blockKeys) fields.get(b)[k] = { up: thicknessField(inBlock(k, b, obs)) };
      thickAt.push({ k, hi: k, lo: k + 1, obs });
      absentAt(k, obs);
      rows.push([k, { unit: specs[k].meshName, below: specs[k + 1].meshName, thickness: thicknessRow(obs) }]);
      onProgress?.(++built, n + 1);
    }
    // each top below it: the thickness of the unit between top k - 1 and top k at each pick of top k: the drop from the MODELLED top above
    // there (in the pick's own fault block), so top k passes through its picks; 0 where the two coincide (a unit absent, #1030's pinch-out
    // points); never negative
    for (let k = a + 1; k <= c.e; k++) {
      const P = tops[k].all, above = modelledAt(P, k, k - 1);
      const obs = P.map((p, i) => ({ x: p.x, y: p.y, v: Math.max(0, above[i] - p.z) }));
      for (const b of blockKeys) fields.get(b)[k] = { thick: thicknessField(inBlock(k, b, obs)) };
      thickAt.push({ k, hi: k - 1, lo: k, obs });
      absentAt(k - 1, obs);
      rows.push([k - 1, { unit: specs[k - 1].meshName, below: specs[k].meshName, thickness: thicknessRow(obs) }]);
      onProgress?.(++built, n + 1); // #3085
    }
  }
  report.units = rows.sort((p, q) => p[0] - q[0]).map((r) => r[1]);
  if (fieldsOnly) return { topsAt, faultNames, multi, blockKeys };
  if (tipped) { // #5264 — each tipped fault's throw per top, then the restored cake
    const near = Math.max(2 * spacing, 200);
    throwOf = planes.map(() => new Array(n).fill(null));
    for (const f of tipFaults) for (let k = 0; k < n; k++) {
      if (!offsetBy[k][f]) continue;
      const pl = planes[f], d = new Map();
      tops[k].all.forEach((p, i) => {
        const key = pickKey[k][i], other = key.slice(0, f) + (key[f] === "+" ? "-" : "+") + key.slice(f + 1), h = halfOf(pl, key);
        const w = taperAt(pl, p.x, p.y);
        if (!fields.has(other) || w < 0.5 || Math.abs((p.x - h.c[0]) * h.n[0] + (p.y - h.c[1]) * h.n[1] + (p.z - h.c[2]) * h.n[2]) > near) return;
        const zo = topsAt([p.x], [p.y], k, null, other)[k][0];
        const c = ctxOf(key, f);
        if (!d.has(c)) d.set(c, []);
        d.get(c).push((key[f] === hwChar(f) ? p.z - zo : zo - p.z) / w);
      });
      throwOf[f][k] = new Map([...d].map(([c, v]) => [c, median(v)]));
    }
    const moved = specs.map((sp, k) => ({ ...sp, points: (sp.points || []).map((p) => {
      if (![p.x, p.y, p.z].every(Number.isFinite)) return p;
      const key = keyOf(p.x, p.y, p.z);
      let dz = 0;
      for (const f of tipFaults) if (offsetBy[k][f] && key[f] === hwChar(f) && Number.isFinite(throwAt(f, k, key))) dz += taperAt(planes[f], p.x, p.y) * throwAt(f, k, key);
      return dz ? { ...p, z: p.z - dz } : p;
    }) }));
    const inner = layerCake(moved, extent, resolution, { maxNodes, faults: (faults || []).filter((f) => !tipFaults.some((t) => faultNames[t] === f.meshName)), fieldsOnly: true });
    if (!inner.error) restored = { topsAt: inner.topsAt, keyFrom: (b) => inner.faultNames.map((nm) => b[faultNames.indexOf(nm)] ?? "+").join("") };
    // the throw per top where the fault is best sampled (its context with the most picks near it)
    report.faultThrows = tipFaults.map((f) => ({ fault: faultNames[f], throwM: throwOf[f].map((m) => { const v = m ? [...m.values()] : []; return v.length ? Math.round(v[0] * 10) / 10 : null; }) }));
  }
  // TASKS.csv #5233 — the grid: the meshes, slabs and block read the tops bilinearly between its nodes, at half the hole spacing a seam's
  // logged 1 m read 0.95 m and its 0 in an absent hole 0.1 m (nodes 100 m apart on a 250 m pattern). The thickness the nodes around each pick
  // give there, against the fields' own at the pick: while it misses by more than CAKE_MISS_M, a finer grid (a quarter, a sixth ... a sixteenth
  // of the spacing, up to maxNodes a side). Against the fields, not the picks: a miss of the fields themselves (three picks on a line give a
  // unit its mean thickness) is the model check's to report, and no grid mends it. Only the picks and the nodes around them are evaluated.
  const corner = (gd, x, y) => {
    const fx = (x - gd.xmin) / gd.cellX - 0.5, fy = (gd.ymax - y) / gd.cellY - 0.5, i0 = Math.max(0, Math.min(gd.nx - 2, Math.floor(fx))), j0 = Math.max(0, Math.min(gd.ny - 2, Math.floor(fy)));
    return { q: j0 * gd.nx + i0, tx: Math.max(0, Math.min(1, fx - i0)), ty: Math.max(0, Math.min(1, fy - j0)) };
  };
  const pickBlock = (t, i) => (multi ? blockOr0(pickKey[t.k][i]) : blockKeys[0]);
  const worstMiss = (gd) => {
    const per = new Map();
    const slot = (b, key, x, y) => {
      let e = per.get(b);
      if (!e) per.set(b, (e = { at: new Map(), xs: [], ys: [] }));
      let s = e.at.get(key);
      if (s === undefined) { s = e.xs.length; e.at.set(key, s); e.xs.push(x); e.ys.push(y); }
      return s;
    };
    const node = (b, q) => { const i = q % gd.nx; return slot(b, q, gd.xmin + (i + 0.5) * gd.cellX, gd.ymax - ((q - i) / gd.nx + 0.5) * gd.cellY); };
    const plan = thickAt.map((t) => t.obs.map((o, i) => {
      const b = pickBlock(t, i), c = corner(gd, o.x, o.y);
      return { b, c, s: [c.q, c.q + 1, c.q + gd.nx, c.q + gd.nx + 1].map((q) => node(b, q)), p: slot(b, `${o.x},${o.y}`, o.x, o.y) };
    }));
    const Z = new Map([...per].map(([b, e]) => [b, topsAt(e.xs, e.ys, n - 1, null, b)]));
    let worst = 0;
    thickAt.forEach((t, u) => t.obs.forEach((_, i) => {
      const { b, c, s, p } = plan[u][i], z = Z.get(b), th = (m) => z[t.hi][m] - z[t.lo][m];
      worst = Math.max(worst, Math.abs((th(s[0]) * (1 - c.tx) + th(s[1]) * c.tx) * (1 - c.ty) + (th(s[2]) * (1 - c.tx) + th(s[3]) * c.tx) * c.ty - th(p)));
    }));
    return worst;
  };
  for (const d of [4, 6, 8, 12, 16]) {
    if (!thickAt.length) break;
    const gd = cakeGrid(extent, maxNodes, spacing / d);
    if (gd.nx === g.nx && gd.ny === g.ny) break; // at maxNodes already
    if (worstMiss(g) <= CAKE_MISS_M) break;
    g = gd;
  }
  const N = g.nx * g.ny;
  // the grid: the meshes and the block (the clamp counted per top, as nodes held under the one above)
  const gx = new Float64Array(N), gy = new Float64Array(N);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { gx[j * g.nx + i] = g.xmin + (i + 0.5) * g.cellX; gy[j * g.nx + i] = g.ymax - (j + 0.5) * g.cellY; } // #4841
  // every block's tops on the whole grid (one block: as before), with a mask per top of the nodes held under the one above in that block.
  // TASKS.csv #4839 — only the first block was counted, and the count was reset when a fault split the model: a top held at every node
  // with no fault was reported as never held with one. A node now counts once per top, in the block its surface shows.
  const ZB = new Map(), heldIn = new Map();
  const sig = multi ? null : new Array(n).fill(null); // #5237
  for (const b of blockKeys) { const m = specs.map(() => new Uint8Array(N)); heldIn.set(b, m); ZB.set(b, topsAt(gx, gy, n - 1, m, b, b === blockKeys[0] ? sig : null).map((z) => Float32Array.from(z))); }
  if (tipped) { const raw = new Map(ZB); for (const b of blockKeys) ZB.set(b, blendTops(b, gx, gy, (bb) => raw.get(bb)).map((z) => Float32Array.from(z))); }
  const held = new Array(n).fill(0);
  if (!multi) for (let k = 1; k < n; k++) held[k] = heldIn.get(blockKeys[0])[k].reduce((s, v) => s + v, 0);
  // TASKS.csv #4833 — a node took the block of its place at the top's median elevation, while the block model and the evaluated points use
  // each point's own elevation: across a fault dipping 45 the drawn 25 m top near the fault lay in the other block, where the volume's top is
  // 75 m. Each block's surface is now kept where it lies in that block at its own elevation (the volume's own test), and a triangle that
  // crosses a fault plane is split on it, so the surface meets the fault and every piece is on the side its block's volume is.
  const sd = (f, p) => (p[0] - f.c[0]) * f.n[0] + (p[1] - f.c[1]) * f.n[1] + (p[2] - f.c[2]) * f.n[2];
  const halves = (poly, f) => { // a convex polygon cut by a fault plane: [the "-" side, the "+" side] (>= 0 is "+", as blockKey)
    const neg = [], pos = [];
    for (let q = 0; q < poly.length; q++) {
      const s = poly[q], e = poly[(q + 1) % poly.length], ds = sd(f, s.p), de = sd(f, e.p);
      (ds >= 0 ? pos : neg).push(s);
      if ((ds >= 0) !== (de >= 0)) { const u = ds / (ds - de), m = { p: [0, 1, 2].map((a) => s.p[a] + u * (e.p[a] - s.p[a])), i: -1 }; pos.push(m); neg.push(m); }
    }
    return [neg, pos];
  };
  const blockSurface = (name, k) => {
    const vertices = [], faces = [], counted = new Uint8Array(N);
    for (const b of blockKeys) {
      const Zk = ZB.get(b)[k], H = heldIn.get(b)[k], vid = new Int32Array(N).fill(-1);
      const key = Array.from({ length: N }, (_, i) => keyOf(gx[i], gy[i], Zk[i]));
      for (let i = 0; i < N; i++) if (k > 0 && H[i] && !counted[i] && blockOr0(key[i]) === b) { counted[i] = 1; held[k]++; }
      const at = (c) => { if (c.i < 0) { vertices.push(c.p); return vertices.length - 1; } if (vid[c.i] < 0) { vid[c.i] = vertices.length; vertices.push(c.p); } return vid[c.i]; };
      const emit = (poly) => {
        const ids = poly.map(at);
        for (let q = 1; q < ids.length - 1; q++) {
          const A = vertices[ids[0]], B = vertices[ids[q]], C = vertices[ids[q + 1]], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
          if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-9 * g.cell * g.cell) faces.push([ids[0], ids[q], ids[q + 1]]);
        }
      };
      const pieces = (poly, f, kk) => {
        if (poly.length < 3) return;
        if (f === planes.length) { if (blockOr0(kk) === b) emit(poly); return; }
        const [ng, ps] = halves(poly, halfOf(planes[f], kk)); // #5264: a cut fault's half on this side
        pieces(ng, f + 1, kk + "-"); pieces(ps, f + 1, kk + "+");
      };
      const tri = (a, c, d) => {
        if (key[a] === key[c] && key[a] === key[d]) { if (blockOr0(key[a]) === b) emit([a, c, d].map((i) => ({ p: [gx[i], gy[i], Zk[i]], i }))); return; } // inside one block (convex)
        pieces([a, c, d].map((i) => ({ p: [gx[i], gy[i], Zk[i]], i })), 0, "");
      };
      for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const a = j * g.nx + i; tri(a, a + g.nx, a + 1); tri(a + 1, a + g.nx, a + g.nx + 1); }
    }
    return { name, vertices, faces };
  };
  // TASKS.csv #5238 — where a unit ends (#5237: its half-distance line, q = 0, and where its thickness spline is 0), the block and the
  // surfaces end it too: the bilinear tops carried a few cm of it a cell past there, so blocks were coded as it and its top and base stayed
  // apart. Past either line the unit is 0 thick, and the tops built from it move with it by what was left: under its cake's anchor the tops
  // below (top u + 1 .. the cake's last) move up, over it the tops above (the cake's first .. top u) move down. One block only.
  const gates = [];
  if (!multi) for (const c of cakes) for (let u = c.s; u < c.e; u++) {
    const w = presence[u] ? presenceOf(presence[u]) : null, s = sig[u] && sig[u].some((v) => v < 0) ? sig[u] : null;
    if (!w && !s) continue;
    // the lower of the two, exact (presence) and bilinear (the spline) as the slabs read them: past either line is past the end, and one
    // line a unit means the spline's 0 wandering where the unit is gone already splits nothing
    const F = (x, y) => Math.min(w ? 2 * w(x, y) - 1 : Infinity, s ? gridAt(s, g, x, y) : Infinity), f = new Float64Array(N);
    for (let i = 0; i < N; i++) f[i] = Math.min(w ? 2 * w(gx[i], gy[i]) - 1 : Infinity, s ? s[i] : Infinity);
    gates.push(u < c.a ? { u, lo: c.s, hi: u, sgn: -1, F, f } : { u, lo: u + 1, hi: c.e, sgn: 1, F, f });
  }
  const gateColumn = (Z, x, y) => { // the tops Z at (x, y), read between the nodes: each unit past where it ends made 0 thick
    for (const t of gates) {
      if (!(t.F(x, y) < 0)) continue;
      const d = Z[t.u] - Z[t.u + 1];
      if (d > 0) for (let k = t.lo; k <= t.hi; k++) Z[k] += t.sgn * d;
    }
  };
  // a top that moves with some unit's end: the grid's triangles those lines cross are split on them, and a point on or past a line takes
  // the top moved there (the nodes past it have the unit 0 thick already). A line's point on an edge is bisected on the exact function, as
  // the blocks read it (between the nodes a line through a 50 m cell could be metres off), and one on a grid edge is keyed by the edge, so
  // the triangles either side share it; a piece of four or more points is fanned from its centre (points along one edge give flat triangles).
  const gatedSurface = (name, k, Gk) => {
    const Zs = ZB.get(blockKeys[0]), vertices = new Array(N), faces = [], keyed = new Map();
    for (let i = 0; i < N; i++) vertices[i] = [gx[i], gy[i], Zs[k][i]];
    const fns = Gk.map((t) => ({ v: t.f, F: t.F }));
    const need = [...new Set([k, ...Gk.flatMap((t) => [t.u, t.u + 1])])], at = (j) => need.indexOf(j);
    const zk = at(k), zu = Gk.map((t) => [at(t.u), at(t.u + 1)]);
    const nodeV = (i) => ({ i, e: null, key: `n${i}`, x: gx[i], y: gy[i], z: need.map((j) => Zs[j][i]), f: fns.map((fn) => fn.v[i]) });
    const zAt = (V) => { // top k at V, moved by each unit V is on or past the end of
      let z = V.z[zk];
      Gk.forEach((t, m) => { if (V.f[m] <= 0) z += t.sgn * (V.z[zu[m][0]] - V.z[zu[m][1]]); });
      return z;
    };
    const id = (V) => {
      if (V.i >= 0) return V.i;
      let r = keyed.get(V.key);
      if (r === undefined) { r = vertices.length; vertices.push([V.x, V.y, zAt(V)]); keyed.set(V.key, r); }
      return r;
    };
    const edgeOf = (A, B) => {
      const ends = (V) => (V.i >= 0 ? [V.i] : V.e || []);
      if (A.i >= 0 && B.i >= 0) return [Math.min(A.i, B.i), Math.max(A.i, B.i)];
      const E = A.i < 0 && A.e ? A.e : B.i < 0 && B.e ? B.e : null;
      return E && ends(A).every((p) => E.includes(p)) && ends(B).every((p) => E.includes(p)) ? E : null;
    };
    const cut = (A, B, m, tri) => { // where function m is 0 between A and B
      const E = edgeOf(A, B), [P, Q] = A.key < B.key ? [A, B] : [B, A], Fm = fns[m].F, up = P.f[m] > 0;
      let lo = 0, hi = 1;
      for (let it = 0; it < 26; it++) { const r = (lo + hi) / 2; if (Fm(P.x + r * (Q.x - P.x), P.y + r * (Q.y - P.y)) > 0 === up) lo = r; else hi = r; }
      const r = (lo + hi) / 2, x = P.x + r * (Q.x - P.x), y = P.y + r * (Q.y - P.y);
      const f = fns.map((fn, j) => (j === m ? 0 : fn.F(x, y)));
      return { i: -1, e: E, key: `${E ? `e${E[0]}:${E[1]}` : `t${tri}`}:${m}:${P.key}|${Q.key}`, x, y, z: P.z.map((v, j) => v + r * (Q.z[j] - v)), f };
    };
    const split = (P, m, tri) => { // the convex polygon P on each side of function m's 0
      const neg = [], pos = [];
      for (let a = 0; a < P.length; a++) {
        const A = P[a], B = P[(a + 1) % P.length], fa = A.f[m], fb = B.f[m];
        if (fa >= 0) pos.push(A);
        if (fa <= 0) neg.push(A);
        if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) { const C = cut(A, B, m, tri); pos.push(C); neg.push(C); }
      }
      return [neg, pos];
    };
    const emit = (P) => {
      if (P.length < 3) return;
      const I = P.map(id);
      if (I.length === 3) { faces.push(I); return; }
      const c = vertices.length, x = P.reduce((t, V) => t + V.x, 0) / P.length, y = P.reduce((t, V) => t + V.y, 0) / P.length;
      vertices.push([x, y, I.reduce((t, i) => t + vertices[i][2], 0) / I.length]);
      for (let a = 0; a < I.length; a++) faces.push([c, I[a], I[(a + 1) % I.length]]);
    };
    const tri = (a, b, c, t) => {
      let crossed = false;
      for (const fn of fns) { const p = fn.v[a], q = fn.v[b], r = fn.v[c]; if ((p > 0 || q > 0 || r > 0) && (p < 0 || q < 0 || r < 0)) { crossed = true; break; } }
      if (!crossed) { faces.push([a, b, c]); return; }
      let pieces = [[a, b, c].map(nodeV)];
      for (let m = 0; m < fns.length; m++) pieces = pieces.flatMap((P) => (P.length < 3 ? [] : split(P, m, t)));
      pieces.forEach(emit);
    };
    let t = 0;
    for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const a = j * g.nx + i; tri(a, a + g.nx, a + 1, t++); tri(a + 1, a + g.nx, a + g.nx + 1, t++); }
    return { name, vertices, faces };
  };
  // meshes: the grid's nodes, two triangles a cell (one block); each block's piece of the surface (#4833)
  const surfaces = specs.map((s, k) => {
    if (multi) return blockSurface(s.meshName, k);
    const Gk = gates.filter((t) => t.lo <= k && k <= t.hi);
    if (Gk.length) return gatedSurface(s.meshName, k, Gk); // #5238
    const Z = ZB.get(blockKeys[0])[k], vertices = new Array(N), faces = [];
    for (let i = 0; i < N; i++) vertices[i] = [gx[i], gy[i], Z[i]];
    for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const a = j * g.nx + i; faces.push([a, a + g.nx, a + 1], [a + 1, a + g.nx, a + g.nx + 1]); }
    return { name: s.meshName, vertices, faces };
  });
  for (let k = 1; k < n; k++) if (held[k]) report.clamped.push({ unit: specs[k].meshName, nodes: held[k], of: N });
  // #5233 — the model check: each unit's thickness at its picks as the grid gives it, against the picks' (m)
  report.thicknessMiss = [...thickAt].sort((p, q) => p.hi - q.hi).map((t) => {
    let worst = 0;
    t.obs.forEach((o, i) => { const Z = ZB.get(pickBlock(t, i)); worst = Math.max(worst, Math.abs(gridAt(Z[t.hi], g, o.x, o.y) - gridAt(Z[t.lo], g, o.x, o.y) - o.v)); });
    return { unit: specs[t.hi].meshName, holes: t.obs.length, worst };
  });
  planes.forEach((pl, f) => { // #5264 — a tipped fault ends at its tip line; a cut fault is its two halves, each on its own side of the cut
    const parts = pl.halves ? pl.halves.map((h, side) => ({ h, side })) : [{ h: pl, side: null }], vertices = [], faces = [];
    for (const { h, side } of parts) {
      const m = faultMesh({ c: h.c, n: pl.n }, extent, faultNames[f]), base = vertices.length, by = pl.halves ? planes[pl.by] : null;
      vertices.push(...m.vertices);
      for (const t of m.faces) {
        const q = [0, 1, 2].map((a) => (m.vertices[t[0]][a] + m.vertices[t[1]][a] + m.vertices[t[2]][a]) / 3);
        if (pl.tip && taperAt(pl, q[0], q[1]) <= 0) continue;
        if (by && ((q[0] - by.c[0]) * by.n[0] + (q[1] - by.c[1]) * by.n[1] + (q[2] - by.c[2]) * by.n[2] >= 0 ? 1 : 0) !== side) continue;
        faces.push(t.map((v) => v + base));
      }
    }
    const used = new Map(), kept = []; // only the vertices its faces use
    const out = faces.map((t) => t.map((v) => { if (!used.has(v)) { used.set(v, kept.length); kept.push(vertices[v]); } return used.get(v); }));
    surfaces.push({ name: faultNames[f], vertices: kept, faces: out });
  });
  const [xmin, xmax, ymin, ymax, zmin, zmax] = extent, [bx, by, bz] = resolution;
  const ids = new Int32Array(bx * by * bz), dx = (xmax - xmin) / bx, dy = (ymax - ymin) / by, dz = (zmax - zmin) / bz, col = new Float64Array(n);
  for (let ix = 0; ix < bx; ix++) for (let iy = 0; iy < by; iy++) {
    const x = xmin + (ix + 0.5) * dx, y = ymin + (iy + 0.5) * dy;
    let colKey = null;
    for (let iz = 0; iz < bz; iz++) {
      const z = zmin + (iz + 0.5) * dz;
      const b = multi ? blockOr0(keyOf(x, y, z)) : blockKeys[0];
      if (b !== colKey) { const Zb = ZB.get(b); for (let k = 0; k < n; k++) col[k] = gridAt(Zb[k], g, x, y); colKey = b; if (gates.length) gateColumn(col, x, y); }
      let id = 1;
      for (let k = 0; k < n && col[k] > z; k++) id++;
      ids[ix * by * bz + iy * bz + iz] = id;
    }
  }
  const block = { extent: [...extent], resolution: [bx, by, bz], ids, labels: [null, ...specs.map((s) => s.meshName)] };
  // the id at each evaluated point from the fields themselves (1 + the tops above it); the midpoints of a hole share a place: each place once
  // (#3086: per fault block, each point in the block of its own place)
  let evaluated = null;
  if (evalPts) {
    evaluated = new Array(evalPts.length);
    const byBlock = new Map();
    evalPts.forEach((p, q) => { const b = multi ? blockOr0(keyOf(p[0], p[1], p[2])) : blockKeys[0]; if (!byBlock.has(b)) byBlock.set(b, []); byBlock.get(b).push(q); });
    for (const [b, qs] of byBlock) {
      const place = new Map(), ux = [], uy = [];
      const at = qs.map((q) => { const [x, y] = evalPts[q]; const key = `${x}|${y}`; let i = place.get(key); if (i === undefined) { i = ux.length; place.set(key, i); ux.push(x); uy.push(y); } return i; });
      const memo = new Map(), Tb = (bb) => { if (!memo.has(bb)) memo.set(bb, topsAt(ux, uy, n - 1, null, bb)); return memo.get(bb); };
      const T = tipped ? blendTops(b, ux, uy, Tb) : Tb(b); // #5264
      qs.forEach((q, m) => { const z = evalPts[q][2], i = at[m]; let id = 1; for (let k = 0; k < n && T[k][i] > z; k++) id++; evaluated[q] = id; });
    }
  }
  if (planes.length) report.blocks = { faults: faultNames, blocks: blockKeys.length, picks: blockKeys.map((b) => pickKey.reduce((t, ks) => t + ks.filter((v) => v === b).length, 0)), fromAll };
  onProgress?.(n + 1, n + 1); // #3085
  // TASKS.csv #5231 — the tops on the grid, for each unit's closed volume as the slab between its top and the next (unitVolumes.slabShell): the
  // block grid made a thin seam strips and steps. One fault block only: across faults the units keep their block shells.
  const slabs = multi ? null : { nx: g.nx, ny: g.ny, xmin: g.xmin, ymax: g.ymax, cellX: g.cellX, cellY: g.cellY, tops: ZB.get(blockKeys[0]), presence, spline: sig.map((a) => (a && a.some((v) => v < 0) ? Float32Array.from(a) : null)) /* #5237 */, zmin: extent[4], zmax: extent[5] };
  return { surfaces, block, evaluated, grid: g, report, ...(slabs ? { slabs } : {}) };
}

// TASKS.csv #2905 — near-flat contacts: the dip of the plane through each top's picks (least squares z = a + b x + c y), the steepest of
// them. -> degrees, or NaN with too few picks
export function contactDipDeg(points) {
  const P = (points || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  if (P.length < 3) return NaN;
  let mx = 0, my = 0, mz = 0;
  for (const p of P) { mx += p.x; my += p.y; mz += p.z; }
  mx /= P.length; my /= P.length; mz /= P.length;
  let sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0;
  for (const p of P) { const x = p.x - mx, y = p.y - my, z = p.z - mz; sxx += x * x; sxy += x * y; syy += y * y; sxz += x * z; syz += y * z; }
  const det = sxx * syy - sxy * sxy;
  if (!(Math.abs(det) > 1e-9 * (sxx * syy || 1))) return NaN; // the picks in a line
  const b = (sxz * syy - syz * sxy) / det, c = (syz * sxx - sxz * sxy) / det;
  return (Math.atan(Math.hypot(b, c)) * 180) / Math.PI;
}
// 10 degrees: a vertical thickness within 1.5 % of the true one (cos 10 = 0.985). The review's WA iron block fits at 4.5-5.8 degrees (its
// tops' planes through 103-170 picks each), just over the 2.5-5 it estimated by eye.
export const FLAT_DIP_DEG = 10;
export function stackIsFlat(specs, maxDeg = FLAT_DIP_DEG) {
  const dips = specs.map((s) => contactDipDeg(s.points)).filter(Number.isFinite);
  if (!dips.length) return null;
  const steepest = Math.max(...dips);
  return { flat: steepest <= maxDeg, steepest };
}
