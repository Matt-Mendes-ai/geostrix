// TASKS.csv #4847 — the top cap of an intrusion body (lib/intrusionBody.js) as a constrained Delaunay mesh in plan. Ear clipping the outline
// alone made long slivers along each straight run of it (47 m along, 3 m in) and wedges reaching hundreds of metres in; over uneven ground
// their flat faces sagged below the ground at the outline, steeper than a wall leaning in under them, so the roof crossed the wall (191 crossing
// pairs on a 400 m square, 45° inward walls). Here the ear-clipped outline gets a grid of interior points about `spacing` apart and every inner
// edge is made Delaunay (Lawson flips, the outline edges kept as they have one triangle only): triangles about the spacing across, the roof
// following the ground between them.
//
// delaunayCap(P, T, spacing, { maxPoints }) -> T (CCW triangles [a, b, c] over P; interior points are appended to P)
//   P: [[x, y], ...] the outline first (CCW, simple), T: its triangulation (CCW), spacing: the grid's spacing in metres.
// Pure: no three.js.

const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function inCircle(a, b, c, d) { // d strictly inside the circumcircle of CCW a, b, c (relative to the triangle's size)
  const ax = a[0] - d[0], ay = a[1] - d[1], bx = b[0] - d[0], by = b[1] - d[1], cx = c[0] - d[0], cy = c[1] - d[1];
  const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
  const sc = ax * ax + ay * ay + bx * bx + by * by + cx * cx + cy * cy;
  return det > 1e-10 * sc * sc;
}

// tris [[a, b, c]] and nbr [[n0, n1, n2]]: n_k is the triangle across the edge t[k] -> t[k+1], or -1 on the outline
function adjacency(tris) {
  const nbr = tris.map(() => [-1, -1, -1]), open = new Map();
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], back = open.get(`${b},${a}`);
      if (back) { nbr[i][k] = back[0]; nbr[back[0]][back[1]] = i; open.delete(`${b},${a}`); } else open.set(`${a},${b}`, [i, k]);
    }
  });
  return nbr;
}

// the Lawson flips from a stack of [triangle, edge] entries; each flip pushes the four edges around the new pair
function legalize(P, tris, nbr, stack) {
  let guard = 0;
  const cap = 50 * tris.length + 1000;
  while (stack.length && guard++ < cap) {
    const [t, k] = stack.pop(), n = nbr[t][k];
    if (n < 0) continue;
    const T = tris[t], a = T[k], b = T[(k + 1) % 3], p = T[(k + 2) % 3], N = tris[n];
    const j = N.findIndex((v, q) => v === b && N[(q + 1) % 3] === a);
    if (j < 0) continue; // stale entry
    const d = N[(j + 2) % 3];
    if (!inCircle(P[a], P[b], P[p], P[d])) continue;
    if (!(orient(P[a], P[d], P[p]) > 0 && orient(P[d], P[b], P[p]) > 0)) continue; // not convex (rounding): keep
    const nbp = nbr[t][(k + 1) % 3], npa = nbr[t][(k + 2) % 3], nad = nbr[n][(j + 1) % 3], ndb = nbr[n][(j + 2) % 3];
    tris[t] = [a, d, p]; nbr[t] = [nad, n, npa];
    tris[n] = [d, b, p]; nbr[n] = [ndb, nbp, t];
    if (nad >= 0) nbr[nad][nbr[nad].indexOf(n)] = t;
    if (nbp >= 0) nbr[nbp][nbr[nbp].indexOf(t)] = n;
    stack.push([t, 0], [t, 2], [n, 0], [n, 1]);
  }
}

// the triangle holding q, walking from `from` (-1: outside, or on an edge)
function locate(P, tris, nbr, q, from) {
  let t = from >= 0 && from < tris.length ? from : 0;
  for (let steps = 0; steps <= tris.length; steps++) {
    const T = tris[t];
    let moved = false;
    for (let k = 0; k < 3; k++) {
      if (orient(P[T[k]], P[T[(k + 1) % 3]], q) < 0) { const n = nbr[t][k]; if (n < 0) return -1; t = n; moved = true; break; }
    }
    if (!moved) return t;
  }
  return -1;
}

const segDist = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };

export function delaunayCap(P, T, spacing, { maxPoints = 20000 } = {}) {
  const n = P.length;
  const tris = T.map((t) => t.slice()), nbr = adjacency(tris);
  const all = [];
  tris.forEach((_, i) => { for (let k = 0; k < 3; k++) if (nbr[i][k] >= 0) all.push([i, k]); });
  legalize(P, tris, nbr, all);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i][0]); y0 = Math.min(y0, P[i][1]); x1 = Math.max(x1, P[i][0]); y1 = Math.max(y1, P[i][1]); }
  let h = spacing;
  while (((x1 - x0) / h + 1) * ((y1 - y0) / h + 1) > 4 * maxPoints) h *= 1.5; // never more than ~maxPoints inside
  // the outline's edges in cells of h, for the distance test
  const key = (i, j) => i * 1048576 + j, cellOf = (v) => Math.floor(v / h), edgeCells = new Map();
  for (let e = 0; e < n; e++) {
    const a = P[e], b = P[(e + 1) % n];
    for (let i = cellOf(Math.min(a[0], b[0]) - x0) - 1; i <= cellOf(Math.max(a[0], b[0]) - x0) + 1; i++) for (let j = cellOf(Math.min(a[1], b[1]) - y0) - 1; j <= cellOf(Math.max(a[1], b[1]) - y0) + 1; j++) {
      const k = key(i, j); let arr = edgeCells.get(k); if (!arr) edgeCells.set(k, (arr = [])); arr.push(e);
    }
  }
  let last = 0, added = 0;
  for (let gy = y0 + 0.5 * h, row = 0; gy < y1 && added < maxPoints; gy += h, row++) {
    for (let gx = x0 + (row % 2 ? 0.75 : 0.25) * h; gx < x1 && added < maxPoints; gx += h) { // staggered rows: no four points on one circle
      const q = [gx, gy];
      let near = false;
      for (const e of edgeCells.get(key(cellOf(gx - x0), cellOf(gy - y0))) || []) if (segDist(q, P[e], P[(e + 1) % n]) < 0.6 * h) { near = true; break; }
      if (near) continue;
      const t = locate(P, tris, nbr, q, last);
      if (t < 0) continue; // outside the outline
      const [a, b, c] = tris[t];
      if (Math.min(orient(P[a], P[b], q), orient(P[b], P[c], q), orient(P[c], P[a], q)) <= 1e-9 * h * h) continue; // on an edge
      const id = P.length;
      P.push(q);
      const [nab, nbc, nca] = nbr[t], t1 = tris.length, t2 = t1 + 1;
      tris[t] = [a, b, id]; nbr[t] = [nab, t1, t2];
      tris.push([b, c, id], [c, a, id]); nbr.push([nbc, t2, t], [nca, t, t1]);
      if (nbc >= 0) nbr[nbc][nbr[nbc].indexOf(t)] = t1;
      if (nca >= 0) nbr[nca][nbr[nca].indexOf(t)] = t2;
      legalize(P, tris, nbr, [[t, 0], [t1, 0], [t2, 0]]);
      last = t; added++;
    }
  }
  return tris;
}
