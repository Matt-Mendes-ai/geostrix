// TASKS.csv #5330 — two triangle meshes cut along their exact intersection, sharing the seam's vertices. The clipper in crosscut.js cuts each
// mesh on its own, so the two sides of a seam trace one curve at different points (T-junctions, and corners missed inside a triangle) and a
// clipped or combined solid counted as open: no volume, no tonnage. Here every crossing of one mesh's edge with the other's triangle is one
// point both meshes use, every pair of crossing triangles one segment both are cut along, so the pieces join by construction. Anything this
// cannot do cleanly (a surface that ends inside a solid, a degenerate touch) returns null and solidBoolean.js takes the clipper as before. Pure.

// -> { positions, a: { tris, regions }, b: { tris, regions } } | null. tris: [i, j, k] into positions, winding kept; regions: the triangles of
// one mesh that the seam does not separate (one inside / outside test each)
const WELD = 1e-6, ONLINE = 1e-9; // metres: points this close are one; a point this close to a line is on it (rounding, not geometry)
export function crossCut(a, b) {
  const P = [], origin = [a.positions[0], a.positions[1], a.positions[2]];
  // one point per place: two crossings (or a crossing and a corner) within a micrometre are the same point, or the face between them
  // has a side too short to triangulate
  const near = new Map(), CELL = 1e-3, hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0; // numbers, not strings: a large cut adds a million points
  const add = (x, y, z) => {
    for (let i = Math.floor((x - WELD) / CELL); i <= Math.floor((x + WELD) / CELL); i++) for (let j = Math.floor((y - WELD) / CELL); j <= Math.floor((y + WELD) / CELL); j++) for (let k = Math.floor((z - WELD) / CELL); k <= Math.floor((z + WELD) / CELL); k++) {
      const l = near.get(hash(i, j, k));
      if (l) for (const id of l) if (Math.abs(P[3 * id] - x) <= WELD && Math.abs(P[3 * id + 1] - y) <= WELD && Math.abs(P[3 * id + 2] - z) <= WELD) return id;
    }
    P.push(x, y, z);
    const id = P.length / 3 - 1, h = hash(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL)), l = near.get(h);
    if (l) l.push(id); else near.set(h, [id]);
    return id;
  };
  const load = (m) => { // the mesh's own vertices welded by position (a triangle soup cuts as an indexed mesh does)
    const map = new Int32Array(m.positions.length / 3), tris = [];
    for (let v = 0; v < map.length; v++) map[v] = add(m.positions[3 * v] - origin[0], m.positions[3 * v + 1] - origin[1], m.positions[3 * v + 2] - origin[2]);
    for (let t = 0; t < m.indices.length; t += 3) { const i = map[m.indices[t]], j = map[m.indices[t + 1]], k = map[m.indices[t + 2]]; if (i !== j && j !== k && k !== i) tris.push([i, j, k]); }
    return tris;
  };
  const A = load(a), B = load(b);
  const sub = (i, j) => [P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const normals = (tris) => tris.map(([i, j, k]) => cross(sub(j, i), sub(k, i)));
  const NA = normals(A), NB = normals(B);
  // which side of the line i -> j the edge u -> v passes: one evaluation per pair of edges, so two triangles sharing an edge agree
  const orient = (i, j, u, v) => (u < v ? Math.sign(dot(cross(sub(u, i), sub(v, i)), sub(j, i))) || 1 : -orient(i, j, v, u));
  const points = new Map(), edgePoints = new Map(); // "X|i|j|T" -> point id; "X|i|j" -> [[along, id]]
  // where edge (i, j) of mesh X passes through triangle T of the other mesh -> point id | -1
  const pierce = (X, i0, j0, tri, n, T) => {
    const i = Math.min(i0, j0), j = Math.max(i0, j0), di = dot(n, sub(i, tri[0])), dj = dot(n, sub(j, tri[0]));
    if ((di > 0) === (dj > 0)) return -1;
    const s = orient(i, j, tri[0], tri[1]);
    if (orient(i, j, tri[1], tri[2]) !== s || orient(i, j, tri[2], tri[0]) !== s) return -1;
    const key = `${X}|${i}|${j}|${T}`;
    let id = points.get(key);
    if (id === undefined) {
      const t = di / (di - dj);
      points.set(key, (id = add(P[3 * i] + t * (P[3 * j] - P[3 * i]), P[3 * i + 1] + t * (P[3 * j + 1] - P[3 * i + 1]), P[3 * i + 2] + t * (P[3 * j + 2] - P[3 * i + 2]))));
      const e = `${X}|${i}|${j}`;
      (edgePoints.get(e) || edgePoints.set(e, []).get(e)).push([t, id]);
    }
    return id;
  };

  // the pairs whose boxes meet, from a grid over the second mesh
  const box = (tri) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const v of tri) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); } return [lo, hi]; };
  const BB = B.map(box);
  let cell = 0; for (const [lo, hi] of BB) cell += Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); cell = (2 * cell) / Math.max(1, B.length) || 1;
  const grid = new Map(), cells = ([lo, hi], f) => { for (let x = Math.floor(lo[0] / cell); x <= Math.floor(hi[0] / cell); x++) for (let y = Math.floor(lo[1] / cell); y <= Math.floor(hi[1] / cell); y++) for (let z = Math.floor(lo[2] / cell); z <= Math.floor(hi[2] / cell); z++) f(`${x},${y},${z}`); };
  const big = []; // a triangle over very many cells (a huge face beside small ones) is tried against everything
  BB.forEach((bb, t) => { const [lo, hi] = bb; if (((hi[0] - lo[0]) / cell + 1) * ((hi[1] - lo[1]) / cell + 1) * ((hi[2] - lo[2]) / cell + 1) > 4096) big.push(t); else cells(bb, (k) => (grid.get(k) || grid.set(k, []).get(k)).push(t)); });
  const segA = new Map(), segB = new Map(), seam = new Set(), edge = (i, j) => (i < j ? i * 2 ** 26 + j : j * 2 ** 26 + i);
  for (let s = 0; s < A.length; s++) {
    const bb = box(A[s]), near = new Set(big);
    const span = ((bb[1][0] - bb[0][0]) / cell + 1) * ((bb[1][1] - bb[0][1]) / cell + 1) * ((bb[1][2] - bb[0][2]) / cell + 1);
    if (span > 4096) for (let t = 0; t < B.length; t++) near.add(t); else cells(bb, (k) => grid.get(k)?.forEach((t) => near.add(t)));
    for (const t of near) {
      const [lo, hi] = BB[t];
      if (lo[0] > bb[1][0] || hi[0] < bb[0][0] || lo[1] > bb[1][1] || hi[1] < bb[0][1] || lo[2] > bb[1][2] || hi[2] < bb[0][2]) continue;
      const got = [];
      for (let e = 0; e < 3; e++) { const p = pierce("A", A[s][e], A[s][(e + 1) % 3], B[t], NB[t], t); if (p >= 0) got.push(p); }
      for (let e = 0; e < 3; e++) { const p = pierce("B", B[t][e], B[t][(e + 1) % 3], A[s], NA[s], s); if (p >= 0) got.push(p); }
      if (!got.length) continue;
      if (got.length !== 2) return null;
      if (got[0] === got[1]) continue; // the two triangles touch at one point
      (segA.get(s) || segA.set(s, []).get(s)).push(got);
      (segB.get(t) || segB.set(t, []).get(t)).push(got);
      seam.add(edge(got[0], got[1]));
    }
  }

  const cut = (X, tris, N, segs) => {
    const out = [];
    for (let s = 0; s < tris.length; s++) {
      const tri = tris[s], mine = segs.get(s) || [];
      const sides = [0, 1, 2].map((e) => { const i = tri[e], j = tri[(e + 1) % 3], on = edgePoints.get(`${X}|${Math.min(i, j)}|${Math.max(i, j)}`); if (!on) return []; const l = [...new Set(on.slice().sort((p, q) => p[0] - q[0]).map((p) => p[1]))].filter((v) => v !== i && v !== j); return i < j ? l : l.reverse(); });
      if (!mine.length && !sides.some((l) => l.length)) { out.push(tri); continue; }
      const pieces = subdivide(P, tri, N[s], sides, mine);
      if (!pieces) return null;
      for (const p of pieces) out.push(p);
    }
    // the triangles the seam does not separate
    const up = out.map((_, k) => k), find = (k) => { while (up[k] !== k) { up[k] = up[up[k]]; k = up[k]; } return k; }, join = (x, y) => { up[find(y)] = find(x); };
    const at = new Map();
    out.forEach((t, k) => { for (let e = 0; e < 3; e++) { const i = t[e], j = t[(e + 1) % 3], key = edge(i, j); if (seam.has(key)) continue; const first = at.get(key); if (first === undefined) at.set(key, k); else join(first, k); } });
    const regions = new Map();
    out.forEach((_, k) => { const r = find(k); (regions.get(r) || regions.set(r, []).get(r)).push(k); });
    return { tris: out, regions: [...regions.values()] };
  };
  const ca = cut("A", A, NA, segA), cb = ca && cut("B", B, NB, segB);
  if (!ca || !cb) return null;
  const positions = Float64Array.from(P, (v, k) => v + origin[k % 3]);
  return { positions, a: ca, b: cb };
}

// one triangle cut along its segments: the faces of the planar drawing made of its sides (with the points on them) and the segments, each
// ear-clipped, wound as the triangle. -> [[i, j, k]] | null (a segment that stops inside the triangle: no face to close)
function subdivide(P, tri, n, sides, segs) {
  const ids = [], local = new Map(), xy = [], adj = [];
  const o = tri[0], rel = (v, k) => P[3 * v + k] - P[3 * o + k];
  const L = Math.hypot(n[0], n[1], n[2]);
  if (!(L > 0)) return null;
  const u = [rel(tri[1], 0), rel(tri[1], 1), rel(tri[1], 2)], lu = Math.hypot(u[0], u[1], u[2]);
  const ex = [u[0] / lu, u[1] / lu, u[2] / lu], nz = [n[0] / L, n[1] / L, n[2] / L], ey = [nz[1] * ex[2] - nz[2] * ex[1], nz[2] * ex[0] - nz[0] * ex[2], nz[0] * ex[1] - nz[1] * ex[0]];
  const vert = (v) => { let k = local.get(v); if (k === undefined) { k = ids.length; local.set(v, k); ids.push(v); xy.push([rel(v, 0) * ex[0] + rel(v, 1) * ex[1] + rel(v, 2) * ex[2], rel(v, 0) * ey[0] + rel(v, 1) * ey[1] + rel(v, 2) * ey[2]]); adj.push(new Set()); } return k; };
  const link = (i, j) => { if (i !== j) { adj[i].add(j); adj[j].add(i); } };
  const border = [];
  for (let e = 0; e < 3; e++) { border.push(vert(tri[e])); for (const p of sides[e]) border.push(vert(p)); }
  border.forEach((v, k) => link(v, border[(k + 1) % border.length]));
  for (const [p, q] of segs) link(vert(p), vert(q));
  if (adj.some((s) => s.size < 2)) return null;

  const turn = (a, b, c) => (xy[b][0] - xy[a][0]) * (xy[c][1] - xy[a][1]) - (xy[b][1] - xy[a][1]) * (xy[c][0] - xy[a][0]);
  const crosses = (a, b, c, d) => a !== c && a !== d && b !== c && b !== d && turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
  // a loop that touches no side (the other solid pokes through the middle of the triangle) is joined to the outside by two bridges
  for (let guard = 0; guard < 64; guard++) {
    const seen = new Set([border[0]]), queue = [border[0]];
    while (queue.length) for (const w of adj[queue.pop()]) if (!seen.has(w)) { seen.add(w); queue.push(w); }
    if (seen.size === ids.length) break;
    const start = ids.findIndex((_, k) => !seen.has(k)), loop = new Set([start]), q2 = [start];
    while (q2.length) for (const w of adj[q2.pop()]) if (!loop.has(w)) { loop.add(w); q2.push(w); }
    const pairs = [];
    for (const i of loop) for (const j of seen) pairs.push([Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1]), i, j]);
    pairs.sort((p, q) => p[0] - q[0]);
    const free = (i, j) => { for (let c = 0; c < ids.length; c++) for (const d of adj[c]) if (c < d && crosses(i, j, c, d)) return false; return true; };
    const used = [];
    for (const [, i, j] of pairs) {
      if (used.some(([x, y]) => x === i || y === j) || !free(i, j)) continue;
      link(i, j); used.push([i, j]);
      if (used.length === 2) break;
    }
    if (used.length < 2) return null;
  }
  const around = adj.map((s, v) => [...s].sort((a, b) => Math.atan2(xy[a][1] - xy[v][1], xy[a][0] - xy[v][0]) - Math.atan2(xy[b][1] - xy[v][1], xy[b][0] - xy[v][0])));
  const done = new Set(), out = [];
  for (let v = 0; v < ids.length; v++) for (const w of around[v]) {
    if (done.has(`${v}_${w}`)) continue;
    const face = [];
    let a = v, b = w;
    while (!done.has(`${a}_${b}`)) { done.add(`${a}_${b}`); face.push(a); const l = around[b], c = l[(l.indexOf(a) + l.length - 1) % l.length]; a = b; b = c; }
    let area = 0;
    for (let k = 1; k + 1 < face.length; k++) area += turn(face[0], face[k], face[k + 1]);
    if (!(area > 0)) continue; // the outside of the triangle, or a face of no area
    const ears = earClip(face, turn, (a, b) => ONLINE * Math.hypot(xy[b][0] - xy[a][0], xy[b][1] - xy[a][1]));
    if (!ears) return null;
    for (const e of ears) out.push([ids[e[0]], ids[e[1]], ids[e[2]]]);
  }
  return out.length ? out : null;
}

// ears of a simple polygon given counter-clockwise; points in a straight line along a side stay as corners (dropping one would open the seam)
// tol(a, b): a turn this small on side a-b means the third point is on that line
function earClip(face, turn, tol) {
  const left = face.slice(), out = [];
  let total = 0; // twice the area still to cover
  for (let k = 1; k + 1 < face.length; k++) total += turn(face[0], face[k], face[k + 1]);
  while (left.length > 3) {
    let found = -1, best = 0;
    for (let i = 0; i < left.length; i++) {
      const a = left[(i + left.length - 1) % left.length], b = left[i], c = left[(i + 1) % left.length], t = turn(a, b, c);
      if (!(t > best) || !(t > tol(a, c)) || !(total - t > ONLINE * ONLINE)) continue; // an ear that leaves only points in a line would strand them
      if (left.some((q) => q !== a && q !== b && q !== c && turn(a, b, q) >= -tol(a, b) && turn(b, c, q) >= -tol(b, c) && turn(c, a, q) >= -tol(c, a))) continue;
      found = i; best = t;
    }
    if (found < 0) return null;
    total -= best;
    out.push([left[(found + left.length - 1) % left.length], left[found], left[(found + 1) % left.length]]);
    left.splice(found, 1);
  }
  out.push(left);
  return out;
}
