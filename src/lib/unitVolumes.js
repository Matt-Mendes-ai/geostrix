// TASKS.csv #517 — closed UNIT VOLUMES ("output volumes") from the implicit model's lithology block. The stack
// returned open contact sheets plus the block (a regular grid of unit ids, modelCheck.js); nothing turned a unit
// into a closed body, so a unit could not be exported as a solid, measured (volumetrics needs a watertight mesh) or
// used to restrict an estimate.
//
// The shell is the BOUNDARY OF THE UNIT'S CELLS: every face between a unit cell and a non-unit cell (or the model
// box) becomes two triangles, wound outward. It encloses exactly cells x cell volume — the model at its own cell
// size, blocky but true. A smooth marching-cubes shell was tried first and measured on the Harry VCL / DACT stack:
// within 0.2 % for the thick DACT, but 77 % too small for VCL, whose modelled cells form one-cell-thick patches that
// marching cubes on cell centres shrinks to small blobs — not acceptable for a number called "volume".
//
// Two cells that touch only along an edge or at a corner would share that edge / vertex between four faces (a
// non-manifold surface that volumetrics and isMeshClosed rightly call "not closed"). Vertices are therefore keyed by
// grid node AND by the face-connected group of unit cells around that node, so such cells get their own copies and
// every edge is shared by exactly two triangles.
// TASKS.csv #6124 — not where cells round both ends of the edge join the two (ten cells about two empty ones): splitPinches gives each side its own.
import { splitPinches } from "./pinches.js";

// block: { extent: [xmin, xmax, ymin, ymax, zmin, zmax] (API frame), resolution: [nx, ny, nz], ids (x-major,
// z fastest), labels }. origin: API -> world. Returns { positions (world E, N, Z), indices, cells, cellVolume,
// blockVolume } or null when the unit has no cell.
export function unitShell(block, unitName, origin = { x: 0, y: 0, z: 0 }) {
  const [xmin, xmax, ymin, ymax, zmin, zmax] = block.extent;
  const [nx, ny, nz] = block.resolution;
  const dx = (xmax - xmin) / nx, dy = (ymax - ymin) / ny, dz = (zmax - zmin) / nz;
  const id = block.labels.indexOf(unitName) + 1;
  if (id < 1) return null;
  const isU = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && block.ids[i * ny * nz + j * nz + k] === id;

  // vertex at grid node (a, b, c) for the cell (i, j, k) touching it: one vertex per face-connected group of unit
  // cells around the node
  const groupCache = new Map();
  const groupOf = (a, b, c, i, j, k) => {
    const nodeKey = (a * (ny + 1) + b) * (nz + 1) + c;
    let g = groupCache.get(nodeKey);
    if (!g) {
      g = new Map(); // "di,dj,dk" -> group id
      const around = [];
      for (let di = 0; di < 2; di++) for (let dj = 0; dj < 2; dj++) for (let dk = 0; dk < 2; dk++) if (isU(a - 1 + di, b - 1 + dj, c - 1 + dk)) around.push([di, dj, dk]);
      let next = 0;
      for (const cell of around) {
        const ck = cell.join(",");
        if (g.has(ck)) continue;
        const q = [cell]; g.set(ck, next);
        while (q.length) {
          const [x, y, z] = q.pop();
          for (const o of around) {
            const ok = o.join(",");
            if (g.has(ok)) continue;
            if (Math.abs(o[0] - x) + Math.abs(o[1] - y) + Math.abs(o[2] - z) === 1) { g.set(ok, next); q.push(o); }
          }
        }
        next++;
      }
      groupCache.set(nodeKey, g);
    }
    return `${nodeKey}:${g.get(`${i - a + 1},${j - b + 1},${k - c + 1}`)}`;
  };

  const vIndex = new Map(), pos = [], idx = [];
  const vert = (a, b, c, i, j, k) => {
    const key = groupOf(a, b, c, i, j, k);
    let v = vIndex.get(key);
    if (v === undefined) {
      v = pos.length / 3; vIndex.set(key, v);
      pos.push(origin.x + xmin + a * dx, origin.y + ymin + b * dy, origin.z + zmin + c * dz);
    }
    return v;
  };
  const quad = (corners, i, j, k) => {
    const [p0, p1, p2, p3] = corners.map(([a, b, c]) => vert(a, b, c, i, j, k));
    idx.push(p0, p1, p2, p0, p2, p3);
  };
  let cells = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (!isU(i, j, k)) continue;
    cells++;
    // outward winding: +x face (y then z), +y face (z then x), +z face (x then y); minus faces reversed
    if (!isU(i + 1, j, k)) quad([[i + 1, j, k], [i + 1, j + 1, k], [i + 1, j + 1, k + 1], [i + 1, j, k + 1]], i, j, k);
    if (!isU(i - 1, j, k)) quad([[i, j, k], [i, j, k + 1], [i, j + 1, k + 1], [i, j + 1, k]], i, j, k);
    if (!isU(i, j + 1, k)) quad([[i, j + 1, k], [i, j + 1, k + 1], [i + 1, j + 1, k + 1], [i + 1, j + 1, k]], i, j, k);
    if (!isU(i, j - 1, k)) quad([[i, j, k], [i + 1, j, k], [i + 1, j, k + 1], [i, j, k + 1]], i, j, k);
    if (!isU(i, j, k + 1)) quad([[i, j, k + 1], [i + 1, j, k + 1], [i + 1, j + 1, k + 1], [i, j + 1, k + 1]], i, j, k);
    if (!isU(i, j, k - 1)) quad([[i, j, k], [i, j + 1, k], [i + 1, j + 1, k], [i + 1, j, k]], i, j, k);
  }
  if (!cells) return null;
  const cellVolume = dx * dy * dz;
  return splitPinches({ positions: Float64Array.from(pos), indices: Uint32Array.from(idx), cells, cellVolume, blockVolume: cells * cellVolume });
}

// TASKS.csv #5231 — a layer-cake's unit is the slab between its gridded top and the next top down, so that is its closed volume: the block grid
// (10 m blocks by default) made a 1-2 m coal seam a run of strike-parallel strips with gaps, a staircase at VE 5-10x, and a seam thinning to
// nothing could not be seen. Roof on top k, floor on top k + 1 (the box floor under the last top), both cut at the ground and the model box.
// Each grid triangle with some thickness at a corner gives a roof and a floor triangle; a wall closes every edge with no such triangle beyond
// it. A node with no thickness is ONE vertex, roof and floor alike, so the slab thins to an edge where the unit pinches out (no wall there).
// Exact for the model: the volume is the space between the two piecewise-linear surfaces. Along a line where a unit thins to nothing inside
// it, each side has the edge for itself (splitPinches, #6124; it was used four times).
// s: { nx, ny, xmin, ymax, cellX, cellY, tops: [Float32Array nx * ny per top, node (i, j) at j * nx + i], ground?: Float32Array, pinch?,
// spline?: [per unit a Float32Array or null] (#5237), zmin, zmax }
// in the API frame; node (i, j) at x = xmin + (i + 0.5) cellX, y = ymax - (j + 0.5) cellY (layerCake.js). The cake holds each top at its edge
// nodes out to the box (gridAt), so the slab does too: a ring of nodes on the box edges with the edge nodes' values, and the slab fills the box
// as the blocks did (ending at the edge nodes lost half a cell a side: 28 % of a seam on an 8 x 6 grid). -> { positions (world), indices,
// nodes: the nodes with thickness } or null when the unit has none.
// TASKS.csv #5524 — k = -1: the youngest unit, from the ground (needed) down to the first top. Its roof is the ground itself, not the box ceiling (that is
// the highest contact plus a margin); it ends where the ground is not known. measure: only the volume of that same solid, no mesh (a number).
export function slabShell(s, k, origin = { x: 0, y: 0, z: 0 }, eps = 1e-3, measure = false) {
  const { cellX, cellY, tops, ground, zmin, zmax } = s, young = k < 0, T = young ? ground : tops[k], B = k + 1 < tops.length ? tops[k + 1] : null, S = s.pinch?.[k] || null, SP = s.spline?.[k] || null;
  if (!T) return null;
  const nx = s.nx + 2, ny = s.ny + 2, N = nx * ny; // with the ring on the box edges
  const src = new Int32Array(N); // the grid node each node takes its values from
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) src[j * nx + i] = Math.min(s.ny - 1, Math.max(0, j - 1)) * s.nx + Math.min(s.nx - 1, Math.max(0, i - 1));
  const at = (c, n, cell) => (c === 0 ? 0 : c === n - 1 ? (n - 2) * cell : (c - 0.5) * cell); // the ring at 0 and the box edge, nodes at cell centres
  // TASKS.csv #5236 — per node: Tz the top (under the box ceiling), Gz the ground (Infinity off the terrain), Lz the floor (on the box floor);
  // the slab is there where min(Tz, Gz) - Lz >= 0. top / base / thick: as the node itself reads them (a node past the ground line: one vertex
  // at the ground, as before), for the triangles the ground does not cross.
  // TASKS.csv #5237 — where the unit ends (layerCake.refineSlabs): Qz its half-distance function (s.pinch: 0 on the line, negative past it),
  // Fz its thickness spline (s.spline); 1 without them. The tops' bilinear tails ran the slab a cake cell past either, and its edge followed
  // the cells; the slab is now cut where each is 0.
  const Tz = new Float64Array(N), Gz = new Float64Array(N), Lz = new Float64Array(N), Qz = new Float64Array(N), Fz = new Float64Array(N), top = new Float64Array(N), base = new Float64Array(N), thick = new Uint8Array(N);
  let nodes = 0;
  for (let i = 0; i < N; i++) {
    const q = src[i];
    Tz[i] = young ? T[q] : Math.min(T[q], zmax); Gz[i] = ground && Number.isFinite(ground[q]) ? ground[q] : Infinity; Lz[i] = Math.max(B ? B[q] : zmin, zmin);
    Qz[i] = S ? S[q] : 1; Fz[i] = SP ? SP[q] : 1;
    let a = Math.min(Tz[i], Gz[i]), b = Lz[i];
    b = Math.max(Math.min(b, a), zmin);
    a = Math.max(a, b);
    top[i] = a; base[i] = b;
    if (Number.isFinite(a) && Number.isFinite(b) && a - b > eps) { thick[i] = 1; nodes++; }
  }
  if (!nodes) return measure ? 0 : null;
  const R = new Int32Array(N).fill(-1), F = new Int32Array(N).fill(-1), pos = [], idx = [];
  const X = (i) => origin.x + s.xmin + at(i % nx, nx, cellX), Y = (i) => origin.y + s.ymax - at(Math.floor(i / nx), ny, cellY);
  const roof = (i) => { if (R[i] < 0) { R[i] = pos.length / 3; pos.push(X(i), Y(i), origin.z + top[i]); if (!thick[i]) F[i] = R[i]; } return R[i]; };
  const floor = (i) => { if (!thick[i]) return roof(i); if (F[i] < 0) { F[i] = pos.length / 3; pos.push(X(i), Y(i), origin.z + base[i]); } return F[i]; };
  // the grid's triangles as the surfaces split it: (a, a + nx, a + 1) and (a + 1, a + nx, a + nx + 1), wound up (counter-clockwise from above)
  const C = (nx - 1) * (ny - 1), on = new Uint8Array(2 * C);
  const corners = (t) => { const c = t >> 1, a = Math.floor(c / (nx - 1)) * nx + (c % (nx - 1)); return t & 1 ? [a + 1, a + nx, a + nx + 1] : [a, a + nx, a + 1]; };
  // #5236 — a triangle the ground (or where the top meets it) crosses is cut, not drawn whole: a node past the line where the floor meets
  // the ground was held at the ground, and the slab ran on to it as a wedge, so its edge followed the grid (a staircase of node-sized steps)
  // per node, as bits: 1 the top above the ground, 2 under it, 4 past the floor's ground line (no slab), 8 thick, 16 off the terrain; 32 / 64
  // past the unit's half-distance line / its spline's 0 (#5237)
  const bits = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const g = Gz[i];
    if (young && g === Infinity) { bits[i] = 128; continue; } // #5524
    const past = (Math.min(Tz[i], g) - Lz[i] < 0 || Qz[i] < 0 || Fz[i] < 0 ? 4 : 0) | (Qz[i] < 0 ? 32 : 0) | (Fz[i] < 0 ? 64 : 0); // #5237 — also off the terrain
    if (g === Infinity) { bits[i] = 16 | past | (thick[i] ? 8 : 0); continue; }
    const sg = Tz[i] - g;
    bits[i] = (sg > 0 ? 1 : sg < 0 ? 2 : 0) | past | (thick[i] ? 8 : 0);
  }
  const cutT = new Uint8Array(2 * C);
  for (let c = 0; c < C; c++) {
    const a = Math.floor(c / (nx - 1)) * nx + (c % (nx - 1)), ba = bits[a], bb = bits[a + 1], bc = bits[a + nx], bd = bits[a + nx + 1];
    for (let up = 0; up < 2; up++) {
      const o = up ? bd : ba, m = bb | bc | o; // the lower triangle (a, a + nx, a + 1), the upper (a + 1, a + nx, a + nx + 1)
      if (m & 128) continue; // #5524
      if (bb & bc & o & 96) continue; // #5237 — wholly past the half-distance line or the spline's 0 (each linear in it): nothing
      // cut where the top crosses the ground, or the floor's ground line runs through it; wholly past that line (no corner thick): nothing
      if ((!(m & 16) && (m & 3) === 3) || ((m & 4) && (m & 8))) cutT[2 * c + up] = 1;
      else if (m & 8) on[2 * c + up] = 1;
    }
  }
  // the triangle across each edge: the diagonal inside the cell, the cell's sides shared with the neighbour cells
  const across = (t, e) => {
    const c = t >> 1, ci = c % (nx - 1), cj = Math.floor(c / (nx - 1)), up = t & 1;
    // lower triangle (a, a+nx, a+1): edges a->a+nx (west side), a+nx->a+1 (diagonal), a+1->a (north side)
    // upper triangle (a+1, a+nx, a+nx+1): edges a+1->a+nx (diagonal), a+nx->a+nx+1 (south side), a+nx+1->a+1 (east side)
    if (!up) { if (e === 1) return t + 1; if (e === 0) return ci > 0 ? 2 * (c - 1) + 1 : -1; return cj > 0 ? 2 * (c - (nx - 1)) + 1 : -1; }
    if (e === 0) return t - 1; if (e === 1) return cj < ny - 2 ? 2 * (c + (nx - 1)) : -1; return ci < nx - 2 ? 2 * (c + 1) : -1;
  };
  // the roof runs u -> w here; the wall runs back w -> u along the roof, and u -> w along the floor
  const wall = (ru, rw, fu, fw) => { if (fu !== ru) idx.push(rw, ru, fu); if (fw !== rw) idx.push(rw, fu, fw); };
  let vol = 0; // #5524, measure: each grid triangle's plan area times its mean thickness
  const xy = (i) => [at(i % nx, nx, cellX), -at(Math.floor(i / nx), ny, cellY)], area2 = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
  for (let t = 0; t < 2 * C; t++) {
    if (!on[t]) continue;
    const v = corners(t);
    if (measure) { let h = 0; for (const i of v) h += thick[i] ? top[i] - base[i] : 0; vol += (area2(xy(v[0]), xy(v[1]), xy(v[2])) * h) / 6; continue; }
    idx.push(roof(v[0]), roof(v[1]), roof(v[2]));
    idx.push(floor(v[0]), floor(v[2]), floor(v[1]));
    for (let e = 0; e < 3; e++) {
      const o = across(t, e);
      if (o >= 0 && (on[o] || cutT[o])) continue;
      const u = v[e], w = v[(e + 1) % 3];
      wall(roof(u), roof(w), floor(u), floor(w));
    }
  }
  // #5236 — the cut triangles: split where the top meets the ground (s = Tz - Gz changes sign: the roof is the top on one side, the ground on
  // the other), then each part cut where its thickness h = roof - floor is 0 (the floor meets the ground). Every attribute is linear in a
  // part, so the cuts are exact for the model. A point on a grid edge is keyed by the edge and its place along it, computed from the edge's
  // two nodes in one order, so the triangles either side share it (closed); a point inside a triangle lies where the slab is 0 thick.
  const keyed = new Map(); // key -> [roof index, floor index]
  const vert = (V) => {
    if (V.n >= 0 && h0(V) >= 0 && V.Q >= 0 && V.F >= 0) return [roof(V.n), floor(V.n)];
    let r = keyed.get(V.k);
    if (!r) {
      const zr = Math.min(V.T, V.G), zf = V.thin ? zr : Math.min(V.L, zr), ri = pos.length / 3; // on the pinch-out line: one vertex (#5237)
      pos.push(origin.x + V.x, origin.y + V.y, origin.z + zr);
      let fi = ri;
      if (zr - zf > eps) { fi = ri + 1; pos.push(origin.x + V.x, origin.y + V.y, origin.z + zf); }
      r = [ri, fi]; keyed.set(V.k, r);
    }
    return r;
  };
  const h0 = (V) => Math.min(V.T, V.G) - V.L, hq = (V) => V.Q, hf = (V) => V.F, th = (V) => (V.thin ? 0 : h0(V));
  // a polygon vertex: a node (n), a point on the grid edge p < q at u along it, or a point inside triangle t; k its key
  const nodeV = (i) => ({ n: i, p: -1, q: -1, u: 0, k: `n${i}`, x: s.xmin + at(i % nx, nx, cellX), y: s.ymax - at(Math.floor(i / nx), ny, cellY), T: Tz[i], G: Gz[i], L: Lz[i], Q: Qz[i], F: Fz[i] });
  const along = (V, p, q) => (V.n === p ? 0 : V.n === q ? 1 : V.n < 0 && V.p === p && V.q === q ? V.u : -1); // V's place on the grid edge p < q, or -1
  const edgeOf = (A, B) => { // the grid edge both lie on, or null
    if (A.n >= 0 && B.n >= 0) return [Math.min(A.n, B.n), Math.max(A.n, B.n)];
    const E = A.n < 0 ? A : B, o = A.n < 0 ? B : A;
    if (E.p < 0) return null;
    return (o.n >= 0 ? o.n === E.p || o.n === E.q : o.p === E.p && o.q === E.q) ? [E.p, E.q] : null;
  };
  const mg = (m, a, b) => (a === Infinity || b === Infinity ? Infinity : m(a, b)); // the ground; off the terrain at either end: none (#5237)
  const cross = (A, B, fa, fb, t, thin) => { // the point where f (linear; fa at A, fb at B, of opposite signs) is 0; thin: on the pinch-out line
    const e = edgeOf(A, B);
    if (e) { // on a grid edge: from its end nearer p, so the triangles either side get the same point
      const [p, q] = e, ua = along(A, p, q), ub = along(B, p, q), [lo, hi, flo, fhi] = ua < ub ? [ua, ub, fa, fb] : [ub, ua, fb, fa];
      const u = lo + ((hi - lo) * flo) / (flo - fhi), m = (a, b) => a + u * (b - a), P = nodeV(p), Q = nodeV(q);
      return { n: -1, p, q, u, k: `${p}:${q}:${u}`, x: m(P.x, Q.x), y: m(P.y, Q.y), T: m(P.T, Q.T), G: mg(m, P.G, Q.G), L: m(P.L, Q.L), Q: m(P.Q, Q.Q), F: m(P.F, Q.F), thin: thin || (A.thin && B.thin) };
    }
    // inside the triangle (where the two parts meet): from the end with the lower key, so both parts get the same point
    const [S, E2, fs, fe] = A.k < B.k ? [A, B, fa, fb] : [B, A, fb, fa], r = fs / (fs - fe), m = (a, b) => a + r * (b - a);
    return { n: -1, p: -1, q: -1, u: 0, k: `t${t}:${S.k}|${E2.k}`, x: m(S.x, E2.x), y: m(S.y, E2.y), T: m(S.T, E2.T), G: mg(m, S.G, E2.G), L: m(S.L, E2.L), Q: m(S.Q, E2.Q), F: m(S.F, E2.F), thin: thin || (A.thin && B.thin) };
  };
  const clip = (P, f, t, thin = false) => { // the part of the convex polygon P where f >= 0, in P's order
    const out = [], fv = P.map(f);
    for (let a = 0; a < P.length; a++) {
      const b = (a + 1) % P.length;
      if (fv[a] >= 0) out.push(P[a]);
      if ((fv[a] > 0 && fv[b] < 0) || (fv[a] < 0 && fv[b] > 0)) out.push(cross(P[a], P[b], fv[a], fv[b], t, thin));
    }
    return out;
  };
  for (let t = 0; t < 2 * C; t++) {
    if (!cutT[t]) continue;
    const v = corners(t), P = v.map(nodeV), sv = (V) => V.T - V.G;
    const parts = P.every((V) => V.G !== Infinity) && P.some((V) => sv(V) > 0) && P.some((V) => sv(V) < 0) ? [clip(P, (V) => -sv(V), t), clip(P, sv, t)] : [P];
    for (const part of parts) {
      let Q = part.length >= 3 ? clip(part, h0, t) : [];
      if (S && Q.length >= 3) Q = clip(Q, hq, t, true); // #5237 — and where the unit ends
      if (SP && Q.length >= 3) Q = clip(Q, hf, t, true);
      if (Q.length < 3 || Q.every((V) => th(V) <= eps)) continue;
      if (measure) { const p = Q.map((V) => [V.x, V.y]), h = Q.map((V) => Math.max(0, th(V))); for (let a = 1; a + 1 < Q.length; a++) vol += (area2(p[0], p[a], p[a + 1]) * (h[0] + h[a] + h[a + 1])) / 6; continue; }
      const I = Q.map(vert);
      for (let a = 1; a + 1 < I.length; a++) { idx.push(I[0][0], I[a][0], I[a + 1][0]); idx.push(I[0][1], I[a + 1][1], I[a][1]); }
      // walls where the part meets the box edge (or a triangle with no slab)
      for (let e = 0; e < 3; e++) {
        const o = across(t, e);
        if (o >= 0 && (on[o] || cutT[o])) continue;
        const p = Math.min(v[e], v[(e + 1) % 3]), q = Math.max(v[e], v[(e + 1) % 3]);
        for (let a = 0; a < Q.length; a++) {
          const b = (a + 1) % Q.length;
          if (along(Q[a], p, q) >= 0 && along(Q[b], p, q) >= 0) wall(I[a][0], I[b][0], I[a][1], I[b][1]);
        }
      }
    }
  }
  if (measure) return vol;
  if (!idx.length) return null;
  return splitPinches({ positions: Float64Array.from(pos), indices: Uint32Array.from(idx), nodes });
}

// TASKS.csv #5231 — what a unit volume's record says about its shell: a block shell its block count (TASKS.csv #517), a slab that it is one (it
// has no blocks: the record read a block count and threw, and no volume was added). vol: the shell's meshVolume.
export function shellRecord(s, vol, from = null) {
  if (s.cells == null) return { slab: true, ...(from ? { slabFrom: from } : {}) /* #5524: between a GemPy model's own surfaces */, shellVolumeM3: Math.round(vol) };
  return { cells: s.cells, cellVolumeM3: +s.cellVolume.toFixed(3), cellsVolumeM3: Math.round(s.blockVolume), shellVolumeM3: Math.round(vol) };
}

// TASKS.csv #5524 — the units a model has volumes for, with the block label's place: the labels, and the youngest unit (above the first top; it has no
// surface of its own, so it was left out without a word) when the ground is known. lb: { block, youngest?: { unit, ground } } -> [{ label, at }]
export function volumeUnits(lb) {
  const L = lb.block.labels, y = lb.youngest;
  return [...(L[0] == null && y?.ground && !L.includes(y.unit) ? [{ label: y.unit, at: 0 }] : []), ...L.map((label, at) => ({ label, at })).filter((u) => u.label != null)];
}
// one unit's closed shell: its slab where the model has slabs, else its cells
export const unitSolid = (lb, u) => (lb.slabs ? slabShell(lb.slabs, u.at - 1, lb.origin) : unitShell({ ...lb.block, labels: lb.block.labels.map((l, i) => (i === u.at ? u.label : l)) }, u.label, lb.origin));
export const slabVolume = (lb, u) => slabShell(lb.slabs, u.at - 1, undefined, undefined, true);
// the units whose volume a count of cells cannot give: the +/- (half a cell at every contact) is over half of it
export const tooThin = (units) => units.filter((u) => u.bandM3 > 0.5 * u.volume).map((u) => u.label);

// signed volume of a closed triangle mesh (divergence theorem), in the positions' units — for the tests and the notice
export function meshVolume(positions, indices) {
  let v6 = 0;
  // relative to the first vertex: UTM-sized coordinates (6,000,000 m) would otherwise eat the precision
  const rx = positions[0] || 0, ry = positions[1] || 0, rz = positions[2] || 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ax = positions[a] - rx, ay = positions[a + 1] - ry, az = positions[a + 2] - rz;
    const bx = positions[b] - rx, by = positions[b + 1] - ry, bz = positions[b + 2] - rz;
    const cx = positions[c] - rx, cy = positions[c + 1] - ry, cz = positions[c + 2] - rz;
    v6 += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v6 / 6;
}

// TASKS.csv #4264 — blockUnitStats is in blockUnitStats.js (the 3D View reads it at once; the shells and the volume above load on use)
export { blockUnitStats } from "./blockUnitStats.js";
