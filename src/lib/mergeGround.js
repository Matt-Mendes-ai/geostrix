// TASKS.csv #5358 — an excavation surface merged with the ground into ONE new ground surface: the terrain, except where the excavation
// (in plan) lies below it, where the excavation's own faces take its place ("fill too": wherever the excavation is). The rim is the real
// line where the two meet, found on the triangles' edges (lib/clipMesh.js), not the terrain's grid. Nothing is invented: where the
// excavation's edge stops short of the ground there is a gap, and it is measured; where it runs past the terrain, that share is said.
// Coordinates are world E, N, Z. Pure.
import { clipMesh } from "./clipMesh.js";
import { terrainPatchMesh, meshBounds } from "./solidBoolean.js";
import { refineNear, distanceTo, segmentsOf } from "./trimByDistance.js";

export const GROUND_TRIANGLE_CAP = 400000;
const GAP_M = 0.1; // the excavation's edge this far under the ground is a gap, not rounding

// -> zAt(x, y): the lowest elevation of the mesh at a point in plan, NaN outside its footprint. Triangles binned by `size`;
// vertical faces have no footprint.
export function lowestAt(positions, indices, size) {
  const bins = new Map(), key = (i, j) => i * 134217728 + j;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], bx = positions[b], by = positions[b + 1], cx = positions[c], cy = positions[c + 1];
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) continue;
    const tri = [ax, ay, positions[a + 2], bx, by, positions[b + 2], cx, cy, positions[c + 2], det];
    for (let i = Math.floor(Math.min(ax, bx, cx) / size); i <= Math.floor(Math.max(ax, bx, cx) / size); i++) {
      for (let j = Math.floor(Math.min(ay, by, cy) / size); j <= Math.floor(Math.max(ay, by, cy) / size); j++) {
        const bin = bins.get(key(i, j));
        if (bin) bin.push(tri); else bins.set(key(i, j), [tri]);
      }
    }
  }
  return (x, y) => {
    let best = NaN;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz, det] of bins.get(key(Math.floor(x / size), Math.floor(y / size))) || []) {
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, w = 1 - u - v;
      if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
      const z = u * az + v * bz + w * cz;
      if (!(z >= best)) best = z;
    }
    return best;
  };
}

// the excavation's triangles wound one way across each shared edge, then each connected part turned so that it faces up (into the air): the
// walls' winding follows the floor's, and a side test against the new ground (cutUnits) reads right whatever the file had
export function faceUp(positions, indices) {
  const ids = new Map(), P = [], I = [];
  for (const i of indices) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2], k = `${x}|${y}|${z}`;
    let id = ids.get(k);
    if (id === undefined) { id = ids.size; ids.set(k, id); P.push(x, y, z); }
    I.push(id);
  }
  const edges = new Map(), n = ids.size, key = (a, b) => (a < b ? a * n + b : b * n + a);
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = I[t + e], b = I[t + ((e + 1) % 3)], k = key(a, b);
    const list = edges.get(k);
    if (list) list.push({ t, a }); else edges.set(k, [{ t, a }]);
  }
  const flipped = new Int8Array(I.length / 3).fill(-1);
  for (let seed = 0; seed < I.length; seed += 3) {
    if (flipped[seed / 3] >= 0) continue;
    const part = [seed], stack = [seed];
    flipped[seed / 3] = 0;
    let up = 0;
    while (stack.length) {
      const t = stack.pop(), f = flipped[t / 3], a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      up += (f ? -1 : 1) * ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]));
      for (let e = 0; e < 3; e++) {
        const p = I[t + e], q = I[t + ((e + 1) % 3)];
        for (const o of edges.get(key(p, q))) {
          if (flipped[o.t / 3] >= 0) continue;
          flipped[o.t / 3] = (o.a === p) !== !!f ? 1 : 0; // the same direction along the edge means one of the two is turned
          part.push(o.t); stack.push(o.t);
        }
      }
    }
    if (up < 0) for (const t of part) flipped[t / 3] ^= 1;
  }
  for (let t = 0; t < I.length; t += 3) if (flipped[t / 3]) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}

// the sample lattice of a triangle: how many steps its longest side in plan takes at `step`
const stepsFor = (A, B, C, step) => Math.max(1, Math.min(256, Math.ceil(Math.max(Math.hypot(B.x - A.x, B.y - A.y), Math.hypot(C.x - B.x, C.y - B.y), Math.hypot(A.x - C.x, A.y - C.y)) / step)));
const between = (A, B, C, u, v) => ({ x: A.x + (B.x - A.x) * u + (C.x - A.x) * v, y: A.y + (B.y - A.y) * u + (C.y - A.y) * v, z: A.z + (B.z - A.z) * u + (C.z - A.z) * v });

// Split only the triangles the line to be cut curves across, down to `step`; a flat face over flat ground is cut straight as it is, and the
// rest of the excavation stays as in the file. height(p): how far p is over the line's surface (cut where its sign changes), NaN where
// there is none. A split edge is split for both its triangles, so no crack opens. -> { verts, faces }
export function refineAtCut(positions, indices, height, step, tol = Math.min(0.25, step / 40)) {
  const verts = [];
  for (let i = 0; i < positions.length; i += 3) verts.push({ x: positions[i], y: positions[i + 1], z: positions[i + 2] });
  let faces = [];
  for (let t = 0; t < indices.length; t += 3) faces.push([indices[t], indices[t + 1], indices[t + 2]]);
  const settled = new WeakSet(); // triangles that can be cut as they are
  const side = (h) => (Number.isFinite(h) ? (h < 0 ? 1 : 2) : 0);
  const crosses = (f) => {
    const [A, B, C] = [verts[f[0]], verts[f[1]], verts[f[2]]], k = stepsFor(A, B, C, step);
    if (k === 1) return false; // short enough
    const a = height(A), b = height(B), c = height(C), first = side(a);
    let mixed = false, curved = false;
    for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) {
      const h = height(between(A, B, C, i / k, j / k));
      if (side(h) !== first) mixed = true;
      if (!(Math.abs(h - (a + ((b - a) * i) / k + ((c - a) * j) / k)) <= tol)) curved = true;
      if (mixed && curved) return true;
    }
    return false;
  };
  const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (let round = 0; round < 40; round++) {
    const mids = new Map();
    for (const f of faces) {
      if (settled.has(f)) continue;
      if (!crosses(f)) { settled.add(f); continue; }
      // the longest side only: a long thin wall triangle is halved along its length, not shredded across it
      let a = f[0], b = f[1], longest = 0;
      for (let e = 0; e < 3; e++) {
        const P = verts[f[e]], Q = verts[f[(e + 1) % 3]], len = Math.hypot(Q.x - P.x, Q.y - P.y);
        if (len > longest) { longest = len; a = f[e]; b = f[(e + 1) % 3]; }
      }
      const k = key(a, b), A = verts[a], B = verts[b];
      if (longest > step && !mids.has(k)) { mids.set(k, verts.length); verts.push({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2 }); }
    }
    if (!mids.size) break;
    const next = [];
    for (const f of faces) {
      const [a, b, c] = f, m = [a, b, c].map((v, e) => mids.get(key(v, f[(e + 1) % 3])) ?? -1), n = (m[0] >= 0) + (m[1] >= 0) + (m[2] >= 0);
      if (!n) { next.push(f); continue; }
      if (n === 3) { next.push([a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], [m[0], m[1], m[2]]); continue; }
      // turned so the split edge (n 1) or the whole edge (n 2) is c -> a
      const r = n === 1 ? (m.findIndex((v) => v >= 0) + 1) % 3 : (m.findIndex((v) => v < 0) + 1) % 3;
      const [p, q, t] = [f[r], f[(r + 1) % 3], f[(r + 2) % 3]], pq = m[r], qt = m[(r + 1) % 3], tp = m[(r + 2) % 3];
      if (n === 1) next.push([p, q, tp], [tp, q, t]);
      else next.push([pq, q, qt], [p, pq, qt], [p, qt, t]);
    }
    faces = next;
  }
  return { verts, faces };
}

// the edges used once: the excavation's own edge
function rimEdges(positions, indices) {
  const seen = new Map(), P = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  for (let t = 0; t < indices.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = indices[t + e], b = indices[t + ((e + 1) % 3)], k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(k)) seen.delete(k); else seen.set(k, [a, b]);
  }
  return [...seen.values()].map(([a, b]) => [P(a), P(b)]);
}

// the grid of the new ground: the whole terrain when it fits under the cap, else the excavation's surroundings. step: the terrain's spacing
export function groundGrid(terrainBbox, footprint, step, cap = GROUND_TRIANGLE_CAP) {
  const whole = { x0: terrainBbox[0], y0: terrainBbox[1], x1: terrainBbox[2], y1: terrainBbox[3] };
  const count = (b, s) => 2 * Math.ceil((b.x1 - b.x0) / s) * Math.ceil((b.y1 - b.y0) / s);
  const columns = (b, s) => Math.ceil(Math.max(b.x1 - b.x0, b.y1 - b.y0) / s) + 1;
  if (count(whole, step) <= cap) return { bounds: whole, n: columns(whole, step), spacing: step, whole: true };
  const pad = Math.max(footprint.x1 - footprint.x0, footprint.y1 - footprint.y0);
  const bounds = { x0: Math.max(whole.x0, footprint.x0 - pad), y0: Math.max(whole.y0, footprint.y0 - pad), x1: Math.min(whole.x1, footprint.x1 + pad), y1: Math.min(whole.y1, footprint.y1 + pad) };
  if (!(bounds.x1 > bounds.x0 && bounds.y1 > bounds.y0)) return null;
  const spacing = Math.max(step, Math.sqrt((2.1 * (bounds.x1 - bounds.x0) * (bounds.y1 - bounds.y0)) / cap));
  return { bounds, n: columns(bounds, spacing), spacing, whole: false };
}

const meshOfClip = (r, P, I) => {
  const used = new Map(), base = P.length / 3;
  for (const f of r.faces) for (const k of f) {
    let id = used.get(k);
    if (id === undefined) { id = used.size; used.set(k, id); const v = r.verts[k]; P.push(v.x, v.y, v.z); }
    I.push(base + id);
  }
};

// excavation: { positions, indices } (an open surface); groundAt(x, y) -> elevation, NaN off the terrain; terrainBbox [x0, y0, x1, y1];
// step: the terrain's node spacing. -> { ok: true, positions, indices, cutM3, fillM3, rimM, gapM, offShare, whole, spacing }
//   | { ok: true, unchanged } (nothing below the ground) | { ok: false, reason: "off-terrain" }
export function mergeWithGround(mesh, groundAt, terrainBbox, step, { fill = false, cap = GROUND_TRIANGLE_CAP } = {}) {
  const excavation = faceUp(mesh.positions, mesh.indices);
  const foot = meshBounds(excavation.positions, 0);
  if (!(step > 0) || !terrainBbox || foot.x1 < terrainBbox[0] || foot.x0 > terrainBbox[2] || foot.y1 < terrainBbox[1] || foot.y0 > terrainBbox[3]) return { ok: false, reason: "off-terrain" };
  const grid = groundGrid(terrainBbox, foot, step, cap);
  const patch = grid && terrainPatchMesh(groundAt, grid.bounds, grid.n);
  if (!patch) return { ok: false, reason: "off-terrain" };
  const size = Math.max(grid.spacing, (foot.x1 - foot.x0 + foot.y1 - foot.y0) / 200);
  const under = lowestAt(excavation.positions, excavation.indices, size);
  const taken = (x, y) => { const e = under(x, y); return Number.isFinite(e) && (fill || e < groundAt(x, y)); };

  // the excavation's faces, split only where the line they meet the ground on curves (or where they run off the terrain)
  const sideOf = (p) => { const g = groundAt(p.x, p.y); return !Number.isFinite(g) ? 0 : fill || p.z < g ? 1 : 2; };
  const { verts, faces } = refineAtCut(excavation.positions, excavation.indices, fill ? (p) => (Number.isFinite(groundAt(p.x, p.y)) ? -1 : NaN) : (p) => p.z - groundAt(p.x, p.y), grid.spacing);
  const dug = clipMesh(verts, faces, (p) => sideOf(p) !== 1);

  // volumes between the ground and the excavation's lowest faces, over the triangles kept: each sampled on a lattice of the ground's
  // spacing (a large face is flat, the ground over it is not), three edge midpoints a cell
  let cutM3 = 0, fillM3 = 0;
  for (const [i, j, k] of dug.faces) {
    const A = dug.verts[i], B = dug.verts[j], C = dug.verts[k];
    const plan = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    if (!plan) continue;
    const n = stepsFor(A, B, C, grid.spacing), area = plan / (n * n);
    const sample = (u, v) => {
      const P = between(A, B, C, u[0] / n, u[1] / n), Q = between(A, B, C, v[0] / n, v[1] / n), R = between(A, B, C, u[2] / n, u[3] / n);
      const low = under((P.x + Q.x + R.x) / 3, (P.y + Q.y + R.y) / 3);
      if (Number.isFinite(low) && (P.z + Q.z + R.z) / 3 > low + 1e-3) return; // a face above another counts once
      for (const [a, b] of [[P, Q], [Q, R], [R, P]]) {
        const d = groundAt((a.x + b.x) / 2, (a.y + b.y) / 2) - (a.z + b.z) / 2;
        if (d > 0) cutM3 += (area * d) / 3; else if (d < 0) fillM3 -= (area * d) / 3;
      }
    };
    for (let p = 0; p < n; p++) for (let q = 0; p + q < n; q++) {
      sample([p, q, p, q + 1], [p + 1, q]);
      if (p + q < n - 1) sample([p + 1, q, p, q + 1], [p + 1, q + 1]);
    }
  }
  if (!dug.faces.length || (!cutM3 && !fillM3)) return { ok: true, unchanged: true };

  // the rim: how long, and how much of it stops under the ground (or over it, where filled)
  const edges = rimEdges(excavation.positions, excavation.indices);
  let rimM = 0, gapM = 0;
  const sunk = []; // the parts of the excavation's edge at or under the ground: the new ground's outline there is that edge
  for (const [a, b] of edges) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / grid.spacing));
    for (let s = 0; s < n; s++) {
      const t = (s + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, g = groundAt(x, y);
      rimM += len / n;
      if (Number.isFinite(g) && (fill || g - z > -GAP_M)) {
        const p = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        sunk.push([p(s / n), p((s + 1) / n)]);
      }
      if (Number.isFinite(g) && (fill ? Math.abs(g - z) > GAP_M : g - z > GAP_M)) gapM += len / n;
    }
  }
  // the share of the excavation's plan area with no ground under it
  let allArea = 0, offArea = 0;
  for (const f of faces) {
    const [A, B, C] = f.map((i) => verts[i]);
    const plan = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    if (!plan) continue;
    const n = stepsFor(A, B, C, grid.spacing);
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
      const at = (u, v) => { const p = between(A, B, C, u / n, v / n); return Number.isFinite(groundAt(p.x, p.y)) ? 0 : 1; };
      off += at(i + 1 / 3, j + 1 / 3) + (i + j < n - 1 ? at(i + 2 / 3, j + 2 / 3) : 0);
    }
    allArea += plan;
    offArea += (plan * off) / (n * n);
  }

  const rim = distanceTo(segmentsOf(sunk, grid.spacing), grid.spacing);
  const ground = refineNear(patch.positions, patch.indices, rim, 0, grid.spacing / 4, foot);
  const kept = clipMesh(ground.verts, ground.faces, (p) => taken(p.x, p.y));
  const P = [], I = [];
  meshOfClip(kept, P, I);
  meshOfClip(dug, P, I);
  return { ok: true, positions: Float64Array.from(P), indices: Uint32Array.from(I), cutM3, fillM3, rimM, gapM, offShare: allArea ? offArea / allArea : 0, whole: grid.whole, spacing: grid.spacing };
}
