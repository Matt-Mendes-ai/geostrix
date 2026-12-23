// Volume / tonnage reporting from a generated implicit surface's triangle mesh (TASKS.csv #140).
//
// Volume is computed via the divergence theorem's standard signed-tetrahedron-sum formula for a
// closed triangle mesh: V = |sum over triangles of v0 . (v1 x v2)| / 6 — the textbook exact-volume
// algorithm for any closed, consistently-wound 2-manifold, valid regardless of the mesh's position,
// orientation, or convexity (not something approximated or guessed at). It's invariant under pure
// translation and under a single-axis reflection — both true of this app's scene-space vertices vs.
// real-world coordinates (see ViewerModule.jsx's world<->scene transform: a translation by the scene
// origin, plus one axis negated) — and this app's scene units are real-world meters throughout, so the
// result comes out directly in real cubic meters with no coordinate conversion needed first.
//
// Not every generated surface is a closed solid. A single draped contact sheet, a fault plane, or a
// GemPy surface clipped against a modelling domain (ViewerModule's runSurfaceStack drops any triangle
// with a vertex outside the domain, which can punch holes in an otherwise-closed surface) is an open
// 2D surface — "volume" isn't a physically meaningful number for one. computeMeshVolume also detects
// this: a proper closed 2-manifold has every edge shared by EXACTLY two triangles (once by each of the
// two triangles on either side); an edge belonging to only one triangle is a boundary/open edge. The
// returned openEdgeCount lets the UI say why there is no volume: an open mesh returns volumeM3 0 and watertight false (TASKS.csv #5318),
// never a number for a surface that was never closed to begin with.
// TASKS.csv #4697 — the volume no longer depends on how the triangles are wound. The signed sum over the WHOLE mesh, then Math.abs, let
// two separate cubes wound opposite ways cancel to 0 m3 (a comparison said -100 % for an unchanged body), and a cube with one flipped
// triangle still said watertight with a wrong volume. Now:
// (1) every closed edge's two directions are counted: windingConflicts = edges both triangles cross the same way;
// (2) with conflicts, or edges of four uses, the parts are the patches joined across two-use edges, each re-oriented from its own edges
//     (a triangle takes the winding its neighbours imply; for the sum only, the mesh is not changed); a patch that cannot be oriented,
//     or is not closed by itself, withholds the volume: watertight false;
// (3) each part's signed sum is taken alone and counted by CONTAINMENT, not by its winding: a part inside an odd number of others is a
//     cavity and subtracts, any other adds. A correctly wound mesh gives the same volume as before.
import { runSteps } from "./compactTable.js"; // TASKS.csv #5450

const RAY = [0.5773, 0.3141, 0.7536]; // an oblique ray for the inside test (no grid-aligned edge or face lies along it)
export const computeMeshVolume = (geometry) => runSteps(meshVolumeSteps(geometry));
// TASKS.csv #5450 — in steps: 4 s at a million triangles, before every export of the surface (exportSurface.js runs it with pauses)
export function* meshVolumeSteps(geometry) {
  const pos = geometry?.attributes?.position;
  if (!pos) return { volumeM3: 0, openEdgeCount: 0, watertight: false, triangleCount: 0 };
  const index = geometry.index;
  const triCount = Math.floor((index ? index.count : pos.count) / 3);
  const idxAt = (i) => (index ? index.getX(i) : i);
  const nv = pos.count;
  const tri = new Int32Array(triCount * 3);
  for (let i = 0; i < triCount * 3; i++) tri[i] = idxAt(i);

  // per undirected edge: its uses, and the balance of its two directions (+1 low -> high, -1 high -> low)
  // one table of its full size from the start (open addressing; two growing Maps held the window 0.3 s at a time, TASKS.csv #5450)
  const mask = 2 ** Math.ceil(Math.log2(Math.max(16, triCount * 4))) - 1;
  const edge = new Float64Array(mask + 1).fill(-1), uses = new Int32Array(mask + 1), dirs = new Int32Array(mask + 1);
  const slot = (a, b) => { // the edge's place, found or taken
    const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * nv + hi;
    let h = Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b);
    h = (h ^ (h >>> 15)) & mask;
    while (edge[h] !== k && edge[h] !== -1) h = (h + 1) & mask;
    edge[h] = k;
    return h;
  };
  for (let t = 0; t < triCount; t++) for (let e = 0; e < 3; e++) {
    const a = tri[3 * t + e], b = tri[3 * t + (e + 1) % 3], h = slot(a, b);
    uses[h]++;
    dirs[h] += a < b ? 1 : -1;
    if (e === 2 && (t & 4095) === 4095) yield;
  }
  // TASKS.csv #2907 — an edge used an even number of times (4: two closed blocks touching along it) is closed; only an odd use is open.
  let openEdgeCount = 0, nonManifoldEdgeCount = 0, windingConflicts = 0;
  for (let h = 0; h <= mask; h++) { const c = uses[h]; if (c % 2) openEdgeCount++; else if (c) { if (c > 2) nonManifoldEdgeCount++; if (dirs[h] !== 0) windingConflicts++; } if ((h & 65535) === 65535) yield; }

  // (2) a closed mesh with conflicts, or with edges of four uses (#2907: closed blocks meeting along an edge): its parts are the PATCHES
  // joined across two-use edges, each oriented from its own edges; each patch must be closed by itself, else the volume is withheld
  let flip = null, patch = null, ambiguous = false;
  if ((windingConflicts || nonManifoldEdgeCount) && !openEdgeCount && index) {
    flip = new Int8Array(triCount).fill(-1); patch = new Int32Array(triCount);
    const nbr = new Int32Array(triCount * 3).fill(-1), firstAt = new Map();
    for (let t = 0; t < triCount; t++) for (let e = 0; e < 3; e++) {
      const a = tri[3 * t + e], b = tri[3 * t + (e + 1) % 3], k = a < b ? a * nv + b : b * nv + a;
      if (e === 2 && (t & 4095) === 4095) yield;
      if (uses[slot(a, b)] !== 2) continue;
      const o = firstAt.get(k);
      if (o === undefined) firstAt.set(k, 3 * t + e); else { nbr[3 * t + e] = o; nbr[o] = 3 * t + e; }
    }
    const stack = [];
    let seen = 0;
    for (let s = 0; s < triCount && !ambiguous; s++) {
      if (flip[s] >= 0) continue;
      flip[s] = 0; patch[s] = s; stack.push(s);
      while (stack.length && !ambiguous) {
        const t = stack.pop();
        if ((++seen & 4095) === 0) yield;
        for (let e = 0; e < 3; e++) {
          const n = nbr[3 * t + e];
          if (n < 0) continue;
          const u = (n / 3) | 0, f = n % 3;
          let va = tri[3 * t + e], vb = tri[3 * t + (e + 1) % 3];
          if (flip[t]) [va, vb] = [vb, va];
          const want = tri[3 * u + f] === va ? 1 : 0; // u crossing the edge the same way as t must be flipped
          if (flip[u] < 0) { flip[u] = want; patch[u] = patch[t]; stack.push(u); } else if (flip[u] !== want) ambiguous = true; // a part that cannot be oriented
        }
      }
    }
    if (!ambiguous) { // every patch closed by itself: each edge's uses within a patch balance (rare path: string keys)
      const bal = new Map();
      for (let t = 0; t < triCount; t++) for (let e = 0; e < 3; e++) {
        let a = tri[3 * t + e], b = tri[3 * t + (e + 1) % 3];
        if (flip[t]) [a, b] = [b, a];
        const k = `${patch[t]}:${a < b ? a * nv + b : b * nv + a}`;
        bal.set(k, (bal.get(k) || 0) + (a < b ? 1 : -1));
        if (e === 2 && (t & 4095) === 4095) yield;
      }
      bal.forEach((s) => { if (s !== 0) ambiguous = true; });
    }
  }

  // (3) the parts: the patches above, else the connected bodies (an unindexed mesh shares no vertex, and stays one sum as before)
  const parent = index ? new Int32Array(nv).map((_, i) => i) : null;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  if (parent) for (let t = 0; t < triCount; t++) { const a = find(tri[3 * t]), b = find(tri[3 * t + 1]), c = find(tri[3 * t + 2]); parent[a] = c; parent[b] = c; if ((t & 16383) === 16383) yield; }
  const roots = new Set();
  if (parent) for (let t = 0; t < triCount; t++) { roots.add(find(tri[3 * t])); if ((t & 16383) === 16383) yield; }
  const bodies = parent ? roots.size : null; // #263 — separate bodies, for the notice
  const partOf = new Int32Array(triCount), partIndex = new Map(), refs = [];
  for (let t = 0; t < triCount; t++) {
    const r = patch ? patch[t] : parent ? find(tri[3 * t]) : 0;
    let p = partIndex.get(r);
    // TASKS.csv #4698 — each part summed relative to one of its own vertices: products of absolute coordinates lost the volume far from
    // the origin (a 1 m cube at 500000 / 6100000 came out 0.894 m3)
    if (p === undefined) { p = refs.length; partIndex.set(r, p); const v = tri[3 * t]; refs.push([pos.getX(v), pos.getY(v), pos.getZ(v)]); }
    partOf[t] = p;
    if ((t & 16383) === 16383) yield;
  }
  const nParts = refs.length, vol6 = new Float64Array(nParts);
  for (let t = 0; t < triCount; t++) {
    const p = partOf[t], [rx, ry, rz] = refs[p];
    let i1 = tri[3 * t + 1], i2 = tri[3 * t + 2];
    if (flip && flip[t] === 1) [i1, i2] = [i2, i1];
    const i0 = tri[3 * t];
    const v0x = pos.getX(i0) - rx, v0y = pos.getY(i0) - ry, v0z = pos.getZ(i0) - rz;
    const v1x = pos.getX(i1) - rx, v1y = pos.getY(i1) - ry, v1z = pos.getZ(i1) - rz;
    const v2x = pos.getX(i2) - rx, v2y = pos.getY(i2) - ry, v2z = pos.getZ(i2) - rz;
    vol6[p] += v0x * (v1y * v2z - v1z * v2y) + v0y * (v1z * v2x - v1x * v2z) + v0z * (v1x * v2y - v1y * v2x); // v0 . (v1 x v2)
    if ((t & 16383) === 16383) yield;
  }
  let total6 = 0;
  if (nParts === 1 || !parent) total6 = Math.abs(vol6.reduce((a, b) => a + b, 0));
  else if (!openEdgeCount) total6 = partsByContainment(pos, tri, partOf, nParts, vol6);

  const watertight = openEdgeCount === 0 && triCount > 0 && !ambiguous;
  return {
    // #4697 — withheld (0, not watertight) when the winding cannot be settled; TASKS.csv #5318 — and on an open mesh: a sum taken part by part
    // about each part's own vertex is no volume (16 to 67 % low on clipped and combined solids, whose seam edges do not match up)
    volumeM3: watertight ? total6 / 6 : 0,
    openEdgeCount,
    nonManifoldEdgeCount, // #2907
    windingConflicts, // #4697 — closed edges both of whose triangles cross it the same way (resolved above, or the volume withheld)
    watertight,
    triangleCount: triCount,
    // TASKS.csv #263 — manifold-ness (every edge shared by exactly two triangles) is NOT connectivity:
    // two disjoint balloons 200 m apart are each perfectly closed, so the mesh reports watertight with
    // a single summed volume and nothing on screen says it's two separate bodies. Verified: two holes
    // 200 m apart with a 50 m search radius produced exactly that, 1,051,167 m3 reported as one shape.
    componentCount: triCount > 0 ? bodies : null,
  };
}

// #4697 — the parts' volumes, each counted once with the sign its nesting gives: a part inside an odd number of others is a cavity. Only a
// part whose bounding box lies inside another's is ray-tested against that part's triangles, so separate bodies cost a box test each.
function partsByContainment(pos, tri, partOf, nParts, vol6) {
  const box = new Float64Array(nParts * 6);
  for (let p = 0; p < nParts; p++) { box[6 * p] = box[6 * p + 2] = box[6 * p + 4] = Infinity; box[6 * p + 1] = box[6 * p + 3] = box[6 * p + 5] = -Infinity; }
  const first = new Int32Array(nParts).fill(-1); // a triangle of each part: its centroid is the point tested (a vertex can lie on the other part)
  for (let t = 0; t < partOf.length; t++) {
    const p = partOf[t];
    if (first[p] < 0) first[p] = t;
    for (let e = 0; e < 3; e++) {
      const v = tri[3 * t + e], x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      if (x < box[6 * p]) box[6 * p] = x; if (x > box[6 * p + 1]) box[6 * p + 1] = x;
      if (y < box[6 * p + 2]) box[6 * p + 2] = y; if (y > box[6 * p + 3]) box[6 * p + 3] = y;
      if (z < box[6 * p + 4]) box[6 * p + 4] = z; if (z > box[6 * p + 5]) box[6 * p + 5] = z;
    }
  }
  const inBox = (a, b) => box[6 * a] >= box[6 * b] && box[6 * a + 1] <= box[6 * b + 1] && box[6 * a + 2] >= box[6 * b + 2] && box[6 * a + 3] <= box[6 * b + 3] && box[6 * a + 4] >= box[6 * b + 4] && box[6 * a + 5] <= box[6 * b + 5];
  let trisOf = null; // part -> its triangles, built only when some part's box lies inside another's
  const depth = new Int32Array(nParts);
  // a sweep along x: a part can only lie inside one whose x range is still open where it starts (thousands of separate blobs stay cheap)
  const order = Array.from({ length: nParts }, (_, p) => p).sort((a, b) => box[6 * a] - box[6 * b] || box[6 * b + 1] - box[6 * a + 1]);
  let active = [];
  for (const a of order) {
    active = active.filter((b) => box[6 * b + 1] >= box[6 * a]);
    for (const b of active) {
      if (!inBox(a, b)) continue;
      if (!trisOf) { trisOf = Array.from({ length: nParts }, () => []); for (let t = 0; t < partOf.length; t++) trisOf[partOf[t]].push(t); }
      if (insidePart(pos, tri, trisOf[b], first[a])) depth[a]++;
    }
    active.push(a);
  }
  let s = 0;
  for (let p = 0; p < nParts; p++) s += (depth[p] % 2 ? -1 : 1) * Math.abs(vol6[p]);
  return Math.abs(s);
}
// is triangle s's centroid inside the closed part made of these triangles? (ray parity along RAY, Möller-Trumbore)
function insidePart(pos, tri, tris, s) {
  const i = tri[3 * s], j = tri[3 * s + 1], k = tri[3 * s + 2], [dx, dy, dz] = RAY;
  const ox = (pos.getX(i) + pos.getX(j) + pos.getX(k)) / 3, oy = (pos.getY(i) + pos.getY(j) + pos.getY(k)) / 3, oz = (pos.getZ(i) + pos.getZ(j) + pos.getZ(k)) / 3;
  let hits = 0;
  for (const t of tris) {
    const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2];
    const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
    const e1x = pos.getX(b) - ax, e1y = pos.getY(b) - ay, e1z = pos.getZ(b) - az, e2x = pos.getX(c) - ax, e2y = pos.getY(c) - ay, e2z = pos.getZ(c) - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-15) continue;
    const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) / det;
    if (w < 0 || u + w > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 1e-12) hits++;
  }
  return hits % 2 === 1;
}

// Straight volume x density — density is the one input a user has to supply (bulk/specific gravity
// varies by deposit and mineralization style, this app has no way to know it), in tonnes/m3 (numerically
// identical to g/cm3, the unit geologists usually already think in for SG — 2.7 t/m3 or g/cm3 is the
// same number either way).
export function computeTonnage(volumeM3, densityTPerM3) {
  if (!Number.isFinite(volumeM3) || !Number.isFinite(densityTPerM3) || densityTPerM3 <= 0) return null;
  return volumeM3 * densityTPerM3;
}
