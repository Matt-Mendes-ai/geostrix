// TASKS.csv #5990 — distances measured along a surface. Every point becomes four numbers: its nearest point on the surface (three) and its own distance from it, `across` times
// over. The straight distance between two such points is the search distance: along the surface in metres, across it `across` times as far. As it is a straight distance in four
// numbers, a covariance that is valid in every number of dimensions (exponential) stays valid; a spherical one is only proven up to three.
// The numbers are turned to the surface's average plane and ordered [along, along, across, height of the surface over that plane], so what reads three of them
// (the ring walk, the sides of the data support, the local trend) reads the surface's own axes. Past the surface's edge it goes on flat, as its edge lies. Pure.
import { buildMeshQuery } from "./meshQuery.js";
import { planeOf } from "./oreSurface.js";
import { arrMax } from "./arrayStats.js";
import { gridShape, REACH_MAX_GRID } from "./blockReach.js";
export const ACROSS = 6;

// the triangles all facing one side, neighbours by neighbours -> { idx, edge: Uint8Array (bit q: the side after corner q has no neighbour), rim: per vertex, id: welded }
function oneSided(V, I) {
  const n = I.length / 3, id = new Int32Array(V.length / 3), at = new Map(), nb = new Int32Array(3 * n).fill(-1), E = new Map(), idx = Uint32Array.from(I), edge = new Uint8Array(n);
  for (let k = 0; k < id.length; k++) { const s = `${Math.round(V[3 * k] * 1000)},${Math.round(V[3 * k + 1] * 1000)},${Math.round(V[3 * k + 2] * 1000)}`; const o = at.get(s); if (o === undefined) at.set(s, k); id[k] = o === undefined ? k : o; }
  for (let t = 0; t < n; t++) for (let q = 0; q < 3; q++) { const a = id[I[3 * t + q]], b = id[I[3 * t + ((q + 1) % 3)]], k = a < b ? a * id.length + b : b * id.length + a, o = E.get(k); if (o === undefined) E.set(k, 3 * t + q); else { nb[3 * t + q] = o; if (nb[o] < 0) nb[o] = 3 * t + q; } }
  const seen = new Uint8Array(n), flip = new Uint8Array(n), stack = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue; seen[s] = 1; stack.push(s); const part = [];
    while (stack.length) {
      const t = stack.pop(); part.push(t);
      for (let q = 0; q < 3; q++) { const o = nb[3 * t + q]; if (o < 0) continue; const r = (o / 3) | 0; if (seen[r]) continue; const same = id[I[3 * t + q]] === id[I[o]]; seen[r] = 1; flip[r] = same ? 1 - flip[t] : flip[t]; stack.push(r); } // the shared side runs the same way in both: one of them faces the other side
    }
    let up = 0; for (const t of part) { const [a, b, c] = [0, 1, 2].map((q) => 3 * I[3 * t + q]), z = (V[b] - V[a]) * (V[c + 1] - V[a + 1]) - (V[b + 1] - V[a + 1]) * (V[c] - V[a]); up += flip[t] ? -z : z; }
    if (up < 0) for (const t of part) flip[t] = 1 - flip[t]; // parts apart from each other: all up
  }
  const rim = new Uint8Array(id.length);
  for (let t = 0; t < n; t++) { for (let q = 0; q < 3; q++) if (nb[3 * t + q] < 0) { rim[id[I[3 * t + q]]] = rim[id[I[3 * t + ((q + 1) % 3)]]] = 1; } }
  for (let t = 0; t < n; t++) { if (flip[t]) { const x = idx[3 * t + 1]; idx[3 * t + 1] = idx[3 * t + 2]; idx[3 * t + 2] = x; } for (let q = 0; q < 3; q++) { const o = flip[t] ? 3 * t + [2, 1, 0][q] : 3 * t + q; if (nb[o] < 0) edge[t] |= 1 << q; } }
  return { idx, edge, rim, id };
}

// The nearest triangle, asked once a block. meshQuery's tree laid out flat, so a walk makes no objects, and begun from the triangle of the block before, which is nearly always close:
// several times faster than closestPointOnMesh, for the same answer. -> near(x, y, z) => the triangle; near.at: the point on it; near.part: 0 inside, 1 | 2 | 4 its sides, 3 | 6 | 5 its corners b, c, a; near.d2
function nearestTriangle(V, idx) {
  const q = buildMeshQuery(V, idx); if (!q) return null;
  const nodes = []; (function put(n) { const k = nodes.length; nodes.push(n); if (n.left) { n.l = put(n.left); n.r = put(n.right); } return k; })(q.root);
  const B = new Float64Array(6 * nodes.length), L = new Int32Array(nodes.length), R = new Int32Array(nodes.length), leaf = new Uint8Array(nodes.length), of = q.triIndices, T = new Float64Array(9 * of.length), slot = new Int32Array(q.triCount);
  nodes.forEach((n, k) => { B.set([n.minx, n.miny, n.minz, n.maxx, n.maxy, n.maxz], 6 * k); if (n.left) { L[k] = n.l; R[k] = n.r; } else { leaf[k] = 1; L[k] = n.from; R[k] = n.to; } });
  for (let k = 0; k < of.length; k++) { slot[of[k]] = k; for (let c = 0; c < 3; c++) for (let x = 0; x < 3; x++) T[9 * k + 3 * c + x] = V[3 * idx[3 * of[k] + c] + x]; }
  let px = 0, py = 0, pz = 0, best = Infinity, tri = -1, bx = 0, by = 0, bz = 0, part = 0, last = 0;
  const box = (k) => { const o = 6 * k, x = px < B[o] ? B[o] - px : px > B[o + 3] ? px - B[o + 3] : 0, y = py < B[o + 1] ? B[o + 1] - py : py > B[o + 4] ? py - B[o + 4] : 0, z = pz < B[o + 2] ? B[o + 2] - pz : pz > B[o + 5] ? pz - B[o + 5] : 0; return x * x + y * y + z * z; };
  const one = (k) => { // Ericson, Real-Time Collision Detection 5.1.5
    const o = 9 * k, ax = T[o], ay = T[o + 1], az = T[o + 2], ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az, wx = px - ax, wy = py - ay, wz = pz - az;
    const d1 = ux * wx + uy * wy + uz * wz, d2 = vx * wx + vy * wy + vz * wz, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv;
    let s = 0, t = 0, p = 0;
    if (d1 <= 0 && d2 <= 0) p = 5;
    else if (d3 >= 0 && d4 <= d3) { s = 1; p = 3; }
    else if (d6 >= 0 && d5 <= d6) { t = 1; p = 6; }
    else {
      const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3 || 1); p = 1; }
      else if (vb <= 0 && d2 >= 0 && d6 <= 0) { t = d2 / (d2 - d6 || 1); p = 4; }
      else if (va <= 0 && d4 >= d3 && d5 >= d6) { t = (d4 - d3) / (d4 - d3 + d5 - d6 || 1); s = 1 - t; p = 2; }
      else { const den = 1 / (va + vb + vc); s = vb * den; t = vc * den; }
    }
    const x = ax + s * ux + t * vx, y = ay + s * uy + t * vy, z = az + s * uz + t * vz, e = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
    if (e < best) { best = e; tri = k; bx = x; by = y; bz = z; part = p; }
  };
  const stack = new Int32Array(128), far = new Float64Array(128);
  const near = (x, y, z) => {
    px = x; py = y; pz = z; best = Infinity; one(last); let n = 0; stack[0] = 0; far[0] = box(0); n = 1;
    while (n) {
      n--; if (far[n] >= best) continue; const k = stack[n];
      if (leaf[k]) { for (let t = L[k]; t < R[k]; t++) one(t); continue; }
      const a = L[k], b = R[k], da = box(a), db = box(b); // the nearer half last in, so first out
      if (da < db) { if (db < best) { stack[n] = b; far[n++] = db; } stack[n] = a; far[n++] = da; } else { if (da < best) { stack[n] = a; far[n++] = da; } stack[n] = b; far[n++] = db; }
    }
    last = tri; near.at[0] = bx; near.at[1] = by; near.at[2] = bz; near.part = part; near.d2 = best; return of[tri];
  };
  near.at = new Float64Array(3); near.part = 0; near.d2 = 0; near.start = () => { last = slot[0]; };
  return near;
}

// surface: { vertices, indices }, metres in the samples' frame -> frame(x, y, z) => [along, along, across, height], with frame.offset(x, y, z): metres from the surface, signed
export function surfaceFrame({ vertices, indices }, { across = ACROSS } = {}) {
  const nV = vertices.length / 3, cx = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < nV; i++) s += vertices[3 * i + k]; return s / nV; }), V = new Float64Array(vertices.length); for (let i = 0; i < V.length; i++) V[i] = vertices[i] - cx[i % 3];
  if (!(indices?.length >= 3)) return null;
  const { idx, edge, rim, id } = oneSided(V, indices), near = nearestTriangle(V, idx);
  const n = idx.length / 3, FN = new Float64Array(3 * n), VN = new Float64Array(V.length), step = Math.max(1, Math.floor(nV / 3000)), S = []; for (let i = 0; i < nV; i += step) S.push([V[3 * i], V[3 * i + 1], V[3 * i + 2]]);
  const { c: m, u, v, w } = planeOf(S);
  for (let t = 0; t < n; t++) {
    const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2], ax = V[b] - V[a], ay = V[b + 1] - V[a + 1], az = V[b + 2] - V[a + 2], bx = V[c] - V[a], by = V[c + 1] - V[a + 1], bz = V[c + 2] - V[a + 2], X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx, l = Math.hypot(X, Y, Z) || 1;
    FN[3 * t] = X / l; FN[3 * t + 1] = Y / l; FN[3 * t + 2] = Z / l; for (const p of [a, b, c]) { const g = 3 * id[p / 3]; VN[g] += X; VN[g + 1] += Y; VN[g + 2] += Z; }
  }
  for (let g = 0; g < VN.length; g += 3) { const l = Math.hypot(VN[g], VN[g + 1], VN[g + 2]) || 1; VN[g] /= l; VN[g + 1] /= l; VN[g + 2] /= l; }
  const T = [0, 0, 0, 0];
  const foot = (x, y, z) => { // T: the foot (centred) and the signed distance
    x -= cx[0]; y -= cx[1]; z -= cx[2];
    const t = near(x, y, z), on = near.part, [fx, fy, fz] = near.at, X = x - fx, Y = y - fy, Z = z - fz; let nx = FN[3 * t], ny = FN[3 * t + 1], nz = FN[3 * t + 2], out = false;
    if (on === 1 || on === 2 || on === 4) {
      if (on & edge[t]) { // past the surface's edge: its slope there, blended along the side from corner to corner, so that no step runs outwards from a corner
        const k = on === 1 ? 0 : on === 2 ? 1 : 2, a = 3 * idx[3 * t + k], b = 3 * idx[3 * t + ((k + 1) % 3)], ga = 3 * id[a / 3], gb = 3 * id[b / 3], ex = V[b] - V[a], ey = V[b + 1] - V[a + 1], ez = V[b + 2] - V[a + 2], f = ((fx - V[a]) * ex + (fy - V[a + 1]) * ey + (fz - V[a + 2]) * ez) / (ex * ex + ey * ey + ez * ez || 1);
        out = true; nx = VN[ga] + f * (VN[gb] - VN[ga]); ny = VN[ga + 1] + f * (VN[gb + 1] - VN[ga + 1]); nz = VN[ga + 2] + f * (VN[gb + 2] - VN[ga + 2]); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      }
    } else if (on) { const g = 3 * id[idx[3 * t + (on === 3 ? 1 : on === 6 ? 2 : 0)]]; out = rim[g / 3] === 1; if (out || VN[g] * nx + VN[g + 1] * ny + VN[g + 2] * nz > 0) { nx = VN[g]; ny = VN[g + 1]; nz = VN[g + 2]; } }
    const d = X * nx + Y * ny + Z * nz;
    if (out) { T[0] = fx + X - d * nx; T[1] = fy + Y - d * ny; T[2] = fz + Z - d * nz; T[3] = d; } else { T[0] = fx; T[1] = fy; T[2] = fz; T[3] = d < 0 ? -Math.sqrt(near.d2) : Math.sqrt(near.d2); }
    return T;
  };
  const frame = (x, y, z) => { foot(x, y, z); const a = T[0] - m[0], b = T[1] - m[1], c = T[2] - m[2]; return [a * u[0] + b * u[1] + c * u[2], a * v[0] + b * v[1] + c * v[2], across * T[3], a * w[0] + b * w[1] + c * w[2]]; };
  frame.offset = (x, y, z) => foot(x, y, z)[3]; frame.across = across; frame.middle = [0, 1, 2].map((k) => V[3 * idx[0] + k] + cx[k]); // a point of the surface
  frame.foot = (x, y, z) => { foot(x, y, z); return [T[0] + cx[0], T[1] + cx[1], T[2] + cx[2]]; };
  return frame;
}

// Which blocks any sample reaches, never one too few. A block is reached when four numbers lie within R of a sample's. Two passes: in the world, a block and a sample that close are at
// most R + twice the sample's own distance from the surface + R / across apart; what is left is asked in the frame, against a coarse map of the samples along the surface that keeps,
// a cell, how far across it they reach. -> as blockReach: { ...gridShape, reach, mask } | { mask: null, tooBig }
export function surfaceReachMask(points, bounds, cell, R, frame) {
  const g = gridShape(bounds, cell), { dx, dy, dz, nx, ny, nz } = g; if (!(R > 0) || !Number.isFinite(R)) return { ...g, reach: g.total, mask: null };
  if (g.total > REACH_MAX_GRID) return { ...g, reach: NaN, mask: null, tooBig: true };
  const P = []; for (const p of points) if (Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) P.push([p, frame(p.x, p.y, p.z)]);
  const k = frame.across, mask = new Uint8Array(g.total), x0 = bounds.xmin + dx / 2, y0 = bounds.ymin + dy / 2, z0 = bounds.zmin + dz / 2;
  // the map: cells of a 16th of the search (up to a quarter for very many samples) along the two axes, each with the lowest and highest offset reached in it
  const B = R / Math.min(16, Math.max(4, Math.floor(Math.sqrt(8e6 / Math.max(1, P.length))))), M = new Map(), key = (i, j) => i * 1e6 + j;
  for (const [, [a, b, c]] of P) {
    const i0 = Math.floor((a - R) / B), i1 = Math.floor((a + R) / B), j0 = Math.floor((b - R) / B), j1 = Math.floor((b + R) / B);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const e = Math.max(0, i * B - a, a - (i + 1) * B), f = Math.max(0, j * B - b, b - (j + 1) * B), h2 = R * R - e * e - f * f; if (h2 < 0) continue; const h = Math.sqrt(h2) + 1e-6, q = M.get(key(i, j)); if (!q) M.set(key(i, j), [c - h, c + h]); else { if (c - h < q[0]) q[0] = c - h; if (c + h > q[1]) q[1] = c + h; } }
  }
  // the world pass, on boxes of blocks: a box is asked block by block when it lies near enough to a sample
  const E = Math.max(1, Math.round(R / 3 / Math.max(dx, dy, dz))), mx = Math.ceil(nx / E), my = Math.ceil(ny / E), mz = Math.ceil(nz / E), near = new Uint8Array(mx * my * mz), wx = E * dx, wy = E * dy, wz = E * dz;
  for (const [p, q] of P) {
    const r = R + (R + 2 * Math.abs(q[2])) / k + 1e-6, i0 = Math.max(0, Math.floor((p.x - r - bounds.xmin) / wx)), i1 = Math.min(mx - 1, Math.floor((p.x + r - bounds.xmin) / wx)), j0 = Math.max(0, Math.floor((p.y - r - bounds.ymin) / wy)), j1 = Math.min(my - 1, Math.floor((p.y + r - bounds.ymin) / wy)), l0 = Math.max(0, Math.floor((p.z - r - bounds.zmin) / wz)), l1 = Math.min(mz - 1, Math.floor((p.z + r - bounds.zmin) / wz));
    for (let l = l0; l <= l1; l++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const at = i + mx * (j + my * l); if (near[at]) continue; const gx = Math.max(0, bounds.xmin + i * wx - p.x, p.x - bounds.xmin - (i + 1) * wx), gy = Math.max(0, bounds.ymin + j * wy - p.y, p.y - bounds.ymin - (j + 1) * wy), gz = Math.max(0, bounds.zmin + l * wz - p.z, p.z - bounds.zmin - (l + 1) * wz); if (gx * gx + gy * gy + gz * gz <= r * r) near[at] = 1; }
  }
  let reach = 0;
  for (let l = 0; l < mz; l++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    if (!near[i + mx * (j + my * l)]) continue;
    for (let iz = l * E; iz < Math.min(nz, (l + 1) * E); iz++) for (let iy = j * E; iy < Math.min(ny, (j + 1) * E); iy++) for (let ix = i * E; ix < Math.min(nx, (i + 1) * E); ix++) {
      const [a, b, c] = frame(x0 + ix * dx, y0 + iy * dy, z0 + iz * dz), q = M.get(key(Math.floor(a / B), Math.floor(b / B)));
      if (q && c >= q[0] && c <= q[1]) { mask[ix + nx * (iy + ny * iz)] = 1; reach++; }
    }
  }
  return { ...g, reach, mask };
}

// no search limit: a distance no sample and block of the grid can be over. A foot is at most its point's own distance to the surface away from it.
export function farthestAlong(pointSets, bounds, frame) {
  const C = []; for (const x of [bounds.xmin, bounds.xmax]) for (const y of [bounds.ymin, bounds.ymax]) for (const z of [bounds.zmin, bounds.zmax]) C.push([x, y, z]);
  const m = frame.middle, off = arrMax(C.map((c) => Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]))); let far = 0, o = off;
  for (const set of pointSets) for (const p of set) { o = Math.max(o, Math.hypot(p.x - m[0], p.y - m[1], p.z - m[2])); for (const c of C) far = Math.max(far, Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2])); }
  return Math.hypot(far + 2 * o, 2 * frame.across * o);
}
