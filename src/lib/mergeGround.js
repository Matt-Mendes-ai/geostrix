// TASKS.csv #5358 — an excavation surface merged with the ground into ONE new ground surface: the terrain, except where the excavation
// (in plan) lies below it, where the excavation's own faces take its place ("fill too": wherever the excavation is). The rim is the real
// line where the two meet, found on the triangles' edges (lib/clipMesh.js), not the terrain's grid. Nothing is invented: where the
// excavation's edge stops short of the ground there is a gap, and it is measured; where it runs past the terrain, that share is said.
// Coordinates are world E, N, Z. Pure.
import { clipMesh } from "./clipMesh.js";
import { refineMesh, terrainPatchMesh, meshBounds } from "./solidBoolean.js";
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

  // the excavation's faces, fine enough to follow the ground
  const fine = refineMesh(excavation, grid.spacing, null, cap);
  const verts = [], faces = [];
  for (let i = 0; i < fine.positions.length; i += 3) verts.push({ x: fine.positions[i], y: fine.positions[i + 1], z: fine.positions[i + 2] });
  for (let t = 0; t < fine.indices.length; t += 3) faces.push([fine.indices[t], fine.indices[t + 1], fine.indices[t + 2]]);
  const dug = clipMesh(verts, faces, (p) => { const g = groundAt(p.x, p.y); return !Number.isFinite(g) || (!fill && !(p.z < g)); });

  // volumes between the ground and the excavation's lowest faces, from the triangles kept (three edge midpoints each)
  let cutM3 = 0, fillM3 = 0;
  for (const [i, j, k] of dug.faces) {
    const A = dug.verts[i], B = dug.verts[j], C = dug.verts[k];
    const area = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    if (!area) continue;
    const low = under((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3);
    if (Number.isFinite(low) && (A.z + B.z + C.z) / 3 > low + 1e-3) continue; // a face above another counts once
    for (const [P, Q] of [[A, B], [B, C], [C, A]]) {
      const x = (P.x + Q.x) / 2, y = (P.y + Q.y) / 2, d = groundAt(x, y) - (P.z + Q.z) / 2;
      if (d > 0) cutM3 += (area * d) / 3; else if (d < 0) fillM3 -= (area * d) / 3;
    }
  }
  if (!dug.faces.length || (!cutM3 && !fillM3)) return { ok: true, unchanged: true };

  // the rim: how long, and how much of it stops under the ground (or over it, where filled)
  const edges = rimEdges(excavation.positions, excavation.indices);
  let rimM = 0, gapM = 0;
  for (const [a, b] of edges) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / grid.spacing));
    for (let s = 0; s < n; s++) {
      const t = (s + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, g = groundAt(x, y);
      rimM += len / n;
      if (Number.isFinite(g) && (fill ? Math.abs(g - z) > GAP_M : g - z > GAP_M)) gapM += len / n;
    }
  }
  // the share of the excavation's plan area with no ground under it
  let allArea = 0, offArea = 0;
  for (const f of faces) {
    const [A, B, C] = f.map((i) => verts[i]);
    const area = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    allArea += area;
    if (!Number.isFinite(groundAt((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3))) offArea += area;
  }

  const rim = distanceTo(segmentsOf(edges.map(([a, b]) => [a, b]), grid.spacing), grid.spacing);
  const ground = refineNear(patch.positions, patch.indices, rim, 0, grid.spacing / 4, foot);
  const kept = clipMesh(ground.verts, ground.faces, (p) => taken(p.x, p.y));
  const P = [], I = [];
  meshOfClip(kept, P, I);
  meshOfClip(dug, P, I);
  return { ok: true, positions: Float64Array.from(P), indices: Uint32Array.from(I), cutM3, fillM3, rimM, gapM, offShare: allArea ? offArea / allArea : 0, whole: grid.whole, spacing: grid.spacing };
}
