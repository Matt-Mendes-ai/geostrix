// TASKS.csv #860 — is a closed mesh a valid SOLID? isMeshClosed (meshQuery.js) answers "every edge in two triangles",
// which a self-intersecting shell also passes - and inside-tests by ray parity are wrong inside a self-intersection, so
// such a shell gives wrong volumes, wrong "Restrict to a modelled volume" membership and wrong Solid blocks. The #855
// review linked a figure-8 outline into a "closed" 0 m3 solid with 111 self-intersecting triangle pairs.
//
// validateSolid(positions, indices, { maxTriangles }) -> { triangles, openEdges, nonManifoldEdges, windingConflicts, flatParts (#4699),
//   selfIntersectingPairs, checked, firstIntersection }
//   openEdges: edges used once; nonManifoldEdges: used more than twice; windingConflicts: edges traversed twice in the
//   same direction (neighbouring triangles facing opposite ways); selfIntersectingPairs: triangle pairs sharing no
//   vertex whose interiors cross (an edge of one passing through the other), found with a uniform grid over the
//   triangles' boxes; #4699: also faces of two parts in one plane facing the same way, and parts passing through each other. Above maxTriangles the intersection test is skipped (checked: false) - it is said, not guessed.
// TASKS.csv #2633 (Matt 2026-11-11, from the OpenGeode-Inspector review) — four more checks, linear in the triangles, each with a count
// and a first example: degenerateTriangles (two indices equal, or no area: they pass every edge count), isolatedVertices (positions no
// triangle uses: they stretch a box and an export), nonManifoldVertices (a 'bow-tie': two fans of triangles meeting at one vertex - every
// edge is in two triangles, so the edge counts say 'closed', while inside tests are ambiguous there) and coincidentVertices (a vertex at
// the same place as an earlier one, to 1 mm as orientMesh welds: an unwelded mesh reads as open edges, and this says why). They are
// reported, not folded into isValidSolid (its callers' wording would not say them).
// Pure: no three.js.
import { RAYS, rayTriangle, HIT, ON, EDGE } from "./rayHit.js";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// does segment p->q pass through the interior of triangle (a, b, c)? (Moller-Trumbore, ends and edges excluded)
function segHitsTri(p, q, a, b, c, eps) {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  // TASKS.csv #1693 — parallel / coplanar: not counted. The test was |det| < 1e-12 in absolute terms; det scales with |d| |e1| |e2| (metres
  // cubed), so two coplanar cap triangles tens of metres across, at world coordinates, left a rounding det far above it and 'crossed' on
  // noise: Link into a solid refused flat-capped outlines ('1 self-crossing triangle pairs'). Relative to the three lengths now.
  if (Math.abs(det) <= 1e-9 * Math.sqrt(dot(d, d) * dot(e1, e1) * dot(e2, e2))) return false;
  const f = 1 / det, s = sub(p, a), u = f * dot(s, h);
  if (u <= eps || u >= 1 - eps) return false;
  const qv = cross(s, e1), v = f * dot(d, qv);
  if (v <= eps || u + v >= 1 - eps) return false;
  const t = f * dot(e2, qv);
  return t > eps && t < 1 - eps;
}

// TASKS.csv #5556 — where p->q meets the triangle's edge or corner, or ends on it: segHitsTri leaves those undecided, and two 10 m cubes 5 m apart on each
// axis met only so in 64 of their 4,096 triangulations. -> the place along p->q (0-1), or -1. A segment within about 0.006 degrees of the plane is not looked at.
const BAND = 1e-6;
function segTouchesTri(p, q, a, b, c) {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h), n = cross(e1, e2);
  if (Math.abs(det) <= 1e-4 * Math.sqrt(dot(d, d) * dot(n, n))) return -1;
  const f = 1 / det, s = sub(p, a), u = f * dot(s, h);
  if (u < -BAND || u > 1 + BAND) return -1;
  const qv = cross(s, e1), v = f * dot(d, qv);
  if (v < -BAND || u + v > 1 + BAND) return -1;
  const t = f * dot(e2, qv);
  return t >= -BAND && t <= 1 + BAND ? t : -1;
}

// TASKS.csv #4699 — do coplanar triangles A and B (3 points each, relative coordinates), both facing along n, overlap over an area? Two
// bodies whose faces lie in one plane facing the same way have material on the same side there: they overlap (the tetrahedron and its
// copy shifted along x met only in shared planes, with no crossing for segHitsTri). Separating axes in the plane, with a margin relative
// to the triangles' size, so faces only touching along an edge, or rounding at world coordinates, are not an overlap.
function coplanarOverlap(A, B, n, size) {
  const k = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
  const i = (k + 1) % 3, j = (k + 2) % 3, P = A.map((p) => [p[i], p[j]]), Q = B.map((p) => [p[i], p[j]]), margin = 1e-7 * size;
  for (const T of [P, Q]) for (let e = 0; e < 3; e++) {
    const a = T[e], b = T[(e + 1) % 3], ax = b[1] - a[1], ay = a[0] - b[0], len = Math.hypot(ax, ay);
    if (!len) return false;
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const [x, y] of P) { const w = (x * ax + y * ay) / len; if (w < p0) p0 = w; if (w > p1) p1 = w; }
    for (const [x, y] of Q) { const w = (x * ax + y * ay) / len; if (w < q0) q0 = w; if (w > q1) q1 = w; }
    if (Math.min(p1, q1) - Math.max(p0, q0) <= margin) return false;
  }
  return true;
}

// #4699 — triangles s and t parallel and facing the same way, each part's faces taken as wound outward
function coplanarSameWay({ normal: N, sign, part }, s, t) {
  const ax = N[3 * s], ay = N[3 * s + 1], az = N[3 * s + 2], bx = N[3 * t], by = N[3 * t + 1], bz = N[3 * t + 2];
  const l2 = (ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz), cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  return l2 > 0 && cx * cx + cy * cy + cz * cz <= 1e-18 * l2 && (ax * bx + ay * by + az * bz) * sign[part[s]] * sign[part[t]] > 0;
}

// TASKS.csv #4699 — the connected parts (by shared vertices): each part's orientation (+1 wound outward, -1 inside-out, by its signed
// volume relative to one of its own vertices) and how many enclose no volume (a flat two-sided sheet, or an empty part)
function partsOf(positions, indices, nT) {
  const nV = (positions.length / 3) | 0, parent = new Int32Array(nV);
  for (let v = 0; v < nV; v++) parent[v] = v;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let t = 0; t < 3 * nT; t += 3) { const a = find(indices[t]), b = find(indices[t + 1]), c = find(indices[t + 2]); parent[a] = c; parent[b] = c; }
  const part = new Int32Array(nT), normal = new Float64Array(3 * nT), ids = new Map(), refs = [], vol6 = [], box = [], X = positions;
  for (let t = 0; t < nT; t++) {
    const r = find(indices[3 * t]);
    let p = ids.get(r);
    if (p === undefined) { p = refs.length; ids.set(r, p); refs.push(3 * indices[3 * t]); vol6.push(0); box.push([Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]); }
    part[t] = p;
    const o = refs[p], bx = box[p], a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1], c = 3 * indices[3 * t + 2];
    for (const q of [a, b, c]) for (let d = 0; d < 3; d++) { if (X[q + d] < bx[2 * d]) bx[2 * d] = X[q + d]; if (X[q + d] > bx[2 * d + 1]) bx[2 * d + 1] = X[q + d]; }
    const ax = X[a] - X[o], ay = X[a + 1] - X[o + 1], az = X[a + 2] - X[o + 2], bx_ = X[b] - X[o], by = X[b + 1] - X[o + 1], bz = X[b + 2] - X[o + 2];
    const cx = X[c] - X[o], cy = X[c + 1] - X[o + 1], cz = X[c + 2] - X[o + 2];
    vol6[p] += ax * (by * cz - bz * cy) + ay * (bz * cx - bx_ * cz) + az * (bx_ * cy - by * cx);
    const e1x = bx_ - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    normal[3 * t] = e1y * e2z - e1z * e2y; normal[3 * t + 1] = e1z * e2x - e1x * e2z; normal[3 * t + 2] = e1x * e2y - e1y * e2x;
  }
  let flatParts = 0;
  const sign = vol6.map((v, p) => {
    const b = box[p], span = Math.max(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
    if (!(Math.abs(v) > 6e-9 * span ** 3)) flatParts++;
    return v < 0 ? -1 : 1;
  });
  return { part, sign, flatParts, box, normal };
}

// TASKS.csv #4699 — parts whose surfaces pass through each other without a crossing segHitsTri can see (grid-aligned boxes overlapping
// symmetrically meet only through each other's face diagonals, where the edge test is undecided). A part with sample points strictly
// inside another AND strictly outside it overlaps it; wholly inside is a cavity or an island (legal), points on the other's surface (bodies
// face to face) decide nothing. Up to 64 triangle centres per part, against the other part's triangles, only for parts whose boxes overlap.
const RAY = RAYS[0];
function overlappingParts(positions, indices, nT, parts) {
  const nP = parts.box.length;
  if (nP < 2) return null;
  const B = parts.box, meet = (a, b) => B[a][0] <= B[b][1] && B[b][0] <= B[a][1] && B[a][2] <= B[b][3] && B[b][2] <= B[a][3] && B[a][4] <= B[b][5] && B[b][4] <= B[a][5];
  let tris = null;
  for (let a = 0; a < nP; a++) for (let b = a + 1; b < nP; b++) {
    if (!meet(a, b)) continue;
    if (!tris) tris = trianglesOf(parts, nT);
    const hit = sidesOf(positions, indices, tris[a], tris[b], B[b]) || sidesOf(positions, indices, tris[b], tris[a], B[a]);
    if (hit) return hit;
  }
  return null;
}
const trianglesOf = (parts, nT) => { const tris = parts.box.map(() => []); for (let t = 0; t < nT; t++) tris[parts.part[t]].push(t); return tris; };
// TASKS.csv #5556 — the undecided contacts of one part's edges with another part (touches: "part of the edge, other part" -> Map of edge -> places along it):
// the points of the edge just before and after each contact. One strictly inside the other body and one strictly outside: the surface goes through it.
// Bodies that only touch have none inside. -> the contact, or null
function throughContact(X, ix, nT, parts, touches) {
  const nV = X.length / 3, nP = parts.box.length, tris = touches.size ? trianglesOf(parts, nT) : null, grids = new Map();
  for (const [pair, edges] of touches) {
    const other = pair % nP, o = parts.box[other], size = Math.max(o[1] - o[0], o[3] - o[2], o[5] - o[4]) || 1;
    let inside = null, outside = false;
    for (const [edge, at] of edges) for (const t of at) for (const w of [t - 1e-3, t + 1e-3]) {
      if (w <= 0 || w >= 1) continue;
      const a = 3 * Math.floor(edge / nV), b = 3 * (edge % nV), c = [0, 1, 2].map((d) => X[a + d] + w * (X[b + d] - X[a + d]));
      if (c[0] < o[0] || c[0] > o[1] || c[1] < o[2] || c[1] > o[3] || c[2] < o[4] || c[2] > o[5]) { outside = true; if (inside) return inside; continue; }
      let grid = grids.get(other);
      if (!grid) grids.set(other, (grid = rayGrid(X, ix, tris[other])));
      const r = rayParity(X, ix, grid.cell(c), c, size, tris[other]);
      if (r === 1) inside ||= c; else if (r === 0) outside = true;
      if (inside && outside) return inside;
    }
  }
  return null;
}
// samples of part `mine` both strictly inside and strictly outside the closed part `other`? -> a point inside, or null
function sidesOf(X, ix, mine, other, obox) {
  const size = Math.max(obox[1] - obox[0], obox[3] - obox[2], obox[5] - obox[4]) || 1, step = Math.max(1, Math.floor(mine.length / 64));
  let inside = null, outside = false, grid = null;
  for (let k = 0; k < mine.length && !(inside && outside); k += step) {
    const t = mine[k], c = [0, 1, 2].map((d) => (X[3 * ix[3 * t] + d] + X[3 * ix[3 * t + 1] + d] + X[3 * ix[3 * t + 2] + d]) / 3);
    if (c[0] < obox[0] || c[0] > obox[1] || c[1] < obox[2] || c[1] > obox[3] || c[2] < obox[4] || c[2] > obox[5]) { outside = true; continue; }
    if (!grid) grid = rayGrid(X, ix, other);
    const r = rayParity(X, ix, grid.cell(c), c, size, other);
    if (r === 1) inside = inside || c; else if (r === 0) outside = true;
  }
  return inside && outside ? inside : null;
}
// a part's triangles bucketed across the ray (a grid in the plane square to RAY), so a sample tests only the triangles its ray can meet
const U = [RAY[1], -RAY[0], 0], W = cross(RAY, U); // both exactly square to RAY (to rounding): a ray stays in its cell however far it goes
function rayGrid(X, ix, tris) {
  const n = tris.length, bb = new Float64Array(4 * n);
  let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
  for (let k = 0; k < n; k++) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let j = 0; j < 3; j++) {
      const q = 3 * ix[3 * tris[k] + j], u = X[q] * U[0] + X[q + 1] * U[1] + X[q + 2] * U[2], w = X[q] * W[0] + X[q + 1] * W[1] + X[q + 2] * W[2];
      if (u < a0) a0 = u; if (u > a1) a1 = u; if (w < b0) b0 = w; if (w > b1) b1 = w;
    }
    bb[4 * k] = a0; bb[4 * k + 1] = a1; bb[4 * k + 2] = b0; bb[4 * k + 3] = b1;
    if (a0 < u0) u0 = a0; if (a1 > u1) u1 = a1; if (b0 < w0) w0 = b0; if (b1 > w1) w1 = b1;
  }
  const G = Math.max(1, Math.min(256, Math.round(Math.sqrt(n / 2)))), su = (u1 - u0) / G || 1, sw = (w1 - w0) / G || 1;
  const at = (x, lo, st) => Math.min(G - 1, Math.max(0, Math.floor((x - lo) / st)));
  // each triangle in the cells its box covers, widened by a hair so a ray on a cell border still meets every triangle it can touch;
  // one flat table (counts, then fill), not an array per cell
  const span = (k) => [at(bb[4 * k] - 1e-9 * su, u0, su), at(bb[4 * k + 1] + 1e-9 * su, u0, su), at(bb[4 * k + 2] - 1e-9 * sw, w0, sw), at(bb[4 * k + 3] + 1e-9 * sw, w0, sw)];
  const start = new Int32Array(G * G + 1);
  for (let k = 0; k < n; k++) { const [i0, i1, j0, j1] = span(k); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) start[i * G + j + 1]++; }
  for (let c = 0; c < G * G; c++) start[c + 1] += start[c];
  const fill = start.slice(0, G * G), list = new Int32Array(start[G * G]);
  for (let k = 0; k < n; k++) { const [i0, i1, j0, j1] = span(k); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) list[fill[i * G + j]++] = tris[k]; }
  return { cell: (p) => { const c = at(p[0] * U[0] + p[1] * U[1] + p[2] * U[2], u0, su) * G + at(p[0] * W[0] + p[1] * W[1] + p[2] * W[2], w0, sw); return list.subarray(start[c], start[c + 1]); } };
}
// 1 inside, 0 outside, -1 on the surface (a hit at the start of the ray). tris: the triangles the first ray can meet; all: the whole part, for
// another ray when the first meets an edge or a corner (rayHit.js, #5505)
function rayParity(X, ix, tris, o, size, all) {
  const tol = 1e-9 * size;
  let hits = 0;
  for (let k = 0; k < RAYS.length; k++) {
    const list = k ? all : tris;
    let edge = false;
    hits = 0;
    for (let n = 0; n < list.length; n++) {
      const t = 3 * list[n], a = 3 * ix[t], b = 3 * ix[t + 1], c = 3 * ix[t + 2];
      const r = rayTriangle(o[0], o[1], o[2], RAYS[k], X[a], X[a + 1], X[a + 2], X[b], X[b + 1], X[b + 2], X[c], X[c + 1], X[c + 2], tol);
      if (r === ON) return -1;
      if (r === HIT) hits++; else if (r === EDGE) { edge = true; break; }
    }
    if (!edge) break;
  }
  return hits % 2;
}

// TASKS.csv #3791 — a solid's check kept for the session (a solid's arrays are not edited: a change makes new ones), so the second estimate restricted to
// the same shell, and the Solids panel's check of it, do not run the self-intersection test again (190 ms on a 15,000-face shell, more on a big one).
const VALID_SEEN = new WeakMap();
// peekValidation: the kept answer or null; rememberValidation: keep one (the worker's: solidValidateClient.js)
export function peekValidation(positions, indices, opts = {}) {
  if (!positions || typeof positions !== "object") return null;
  const hit = VALID_SEEN.get(positions);
  return hit && hit.indices === indices && hit.max === (opts.maxTriangles ?? 200000) ? hit.result : null;
}
export function rememberValidation(positions, indices, result, opts = {}) {
  if (positions && typeof positions === "object") VALID_SEEN.set(positions, { indices, max: opts.maxTriangles ?? 200000, result });
  return result;
}
export function validateSolidCached(positions, indices, opts = {}) {
  return peekValidation(positions, indices, opts) || rememberValidation(positions, indices, validateSolid(positions, indices, opts), opts);
}
export function validateSolid(positions, indices, { maxTriangles = 200000 } = {}) {
  const nT = (indices.length / 3) | 0;
  // edges: key "lo,hi" -> [count, directed count lo->hi]
  // TASKS.csv #3791 — one number per edge (the count in the low 16 bits, the directed count above), not an array: 105 ms of a 15,000-triangle check was this loop
  // and the per-triangle arrays below
  const edges = new Map();
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
    const a = indices[3 * t + k], b = indices[3 * t + ((k + 1) % 3)];
    const lo = a < b ? a : b, hi = a < b ? b : a, key = lo * 4294967296 + hi;
    edges.set(key, (edges.get(key) || 0) + 1 + (a === lo ? 65536 : 0));
  }
  let openEdges = 0, nonManifoldEdges = 0, windingConflicts = 0;
  for (const v of edges.values()) {
    const n = v & 65535, fwd = v >>> 16;
    if (n === 1) openEdges++;
    else if (n > 2) nonManifoldEdges++;
    else if (fwd !== 1) windingConflicts++;
  }
  const parts = partsOf(positions, indices, nT);
  // flatParts: #4699 — parts of a closed mesh enclosing no volume (an open surface has none to say; an empty mesh has no triangles: isValidSolid refuses both)
  const out = { triangles: nT, openEdges, nonManifoldEdges, windingConflicts, flatParts: openEdges ? 0 : parts.flatParts, selfIntersectingPairs: 0, checked: nT <= maxTriangles, firstIntersection: null, ...meshDefects(positions, indices) };
  if (!out.checked || nT < 2) return out;
  // a uniform grid over the bounding box, cell ~ mean triangle size; each triangle registered in the cells its box covers
  const P = (i) => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
  const boxes = new Float64Array(nT * 6);
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], sumSize = 0;
  for (let t = 0; t < nT; t++) {
    const i0 = 3 * indices[3 * t], i1 = 3 * indices[3 * t + 1], i2 = 3 * indices[3 * t + 2];
    for (let d = 0; d < 3; d++) {
      const x0 = positions[i0 + d], x1 = positions[i1 + d], x2 = positions[i2 + d];
      const lo = x0 < x1 ? (x0 < x2 ? x0 : x2) : (x1 < x2 ? x1 : x2), hi = x0 > x1 ? (x0 > x2 ? x0 : x2) : (x1 > x2 ? x1 : x2);
      boxes[6 * t + d] = lo; boxes[6 * t + 3 + d] = hi;
      if (lo < mn[d]) mn[d] = lo; if (hi > mx[d]) mx[d] = hi;
      sumSize += hi - lo;
    }
  }
  const span = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
  const cell = Math.max(span / 1000, (1.5 * sumSize) / (3 * nT) || span / 64); // ~1.5 x the mean triangle size
  const eps = 1e-9;
  const ci = (x, d) => Math.floor((x - mn[d]) / cell);
  // TASKS.csv #3791 — the cells as one sorted typed array of (cell key, triangle) numbers, not a Map of arrays: key x 2^18 + triangle (the key under 2^30, the
  // triangle under 2^18 = 262,144 > maxTriangles), then runs of one key; the same candidate pairs in the same order of cells (the sort is by key, then triangle)
  const TRI = 262144;
  let nEnt = 0;
  for (let t = 0; t < nT; t++) nEnt += (ci(boxes[6 * t + 3], 0) - ci(boxes[6 * t], 0) + 1) * (ci(boxes[6 * t + 4], 1) - ci(boxes[6 * t + 1], 1) + 1) * (ci(boxes[6 * t + 5], 2) - ci(boxes[6 * t + 2], 2) + 1);
  const ent = new Float64Array(nEnt);
  for (let t = 0, e = 0; t < nT; t++) {
    for (let i = ci(boxes[6 * t], 0); i <= ci(boxes[6 * t + 3], 0); i++)
      for (let j = ci(boxes[6 * t + 1], 1); j <= ci(boxes[6 * t + 4], 1); j++)
        for (let k = ci(boxes[6 * t + 2], 2); k <= ci(boxes[6 * t + 5], 2); k++) ent[e++] = ((i * 1024 + j) * 1024 + k) * TRI + t;
  }
  ent.sort();
  const many = !openEdges && parts.box.length > 1, touches = new Map(), nP = parts.box.length, nV = positions.length / 3; // #5556
  const touch = (e, p, q, i, j, f, T) => { // the edge i-j (points p, q) of triangle e's part against triangle f (points T)
    const w = segTouchesTri(p, q, T[0], T[1], T[2]);
    if (w < 0) return;
    const pair = parts.part[e] * nP + parts.part[f], edge = i < j ? i * nV + j : j * nV + i, at = i < j ? w : 1 - w;
    let edgesOf = touches.get(pair);
    if (!edgesOf) touches.set(pair, (edgesOf = new Map()));
    const seen = edgesOf.get(edge);
    if (!seen) edgesOf.set(edge, [at]); else if (!seen.some((z) => Math.abs(z - at) < 1e-5)) seen.push(at);
  };
  // the edges of triangle e that can meet triangle f's plane and are not in it, as bits: by the corners' distances from that plane, no arrays (most pairs of two
  // bodies sharing a meshed face end here)
  const N = parts.normal, off = (v, f, o) => N[3 * f] * (positions[3 * v] - positions[o]) + N[3 * f + 1] * (positions[3 * v + 1] - positions[o + 1]) + N[3 * f + 2] * (positions[3 * v + 2] - positions[o + 2]);
  const reach = (e, f) => {
    const o = 3 * indices[3 * f], l2 = N[3 * f] ** 2 + N[3 * f + 1] ** 2 + N[3 * f + 2] ** 2, near = 1e-5 * l2 ** 0.75; // 1e-5 of the triangle's size
    const d0 = off(indices[3 * e], f, o), d1 = off(indices[3 * e + 1], f, o), d2 = off(indices[3 * e + 2], f, o);
    const s0 = d0 > near ? 1 : d0 < -near ? -1 : 0, s1 = d1 > near ? 1 : d1 < -near ? -1 : 0, s2 = d2 > near ? 1 : d2 < -near ? -1 : 0;
    return (s0 * s1 < 1 && (s0 || s1) ? 1 : 0) | (s1 * s2 < 1 && (s1 || s2) ? 2 : 0) | (s2 * s0 < 1 && (s2 || s0) ? 4 : 0);
  };
  // each candidate pair is tested once: in the cell holding the low corner of the overlap of the two boxes (no Set of
  // pairs - at 150k triangles that Set alone cost more than the tests)
  for (let r0 = 0, r1 = 0; r0 < nEnt; r0 = r1) {
    const key = Math.floor(ent[r0] / TRI);
    r1 = r0 + 1; while (r1 < nEnt && Math.floor(ent[r1] / TRI) === key) r1++;
    const k0 = key % 1024, j0 = Math.floor(key / 1024) % 1024, i0 = Math.floor(key / 1048576);
    for (let x = r0; x < r1; x++) {
      const s = ent[x] % TRI, bs = 6 * s;
      for (let y = x + 1; y < r1; y++) {
        const t = ent[y] % TRI, bt = 6 * t;
        if (boxes[bs + 3] < boxes[bt] || boxes[bt + 3] < boxes[bs] || boxes[bs + 4] < boxes[bt + 1] || boxes[bt + 4] < boxes[bs + 1] || boxes[bs + 5] < boxes[bt + 2] || boxes[bt + 5] < boxes[bs + 2]) continue;
        if (ci(Math.max(boxes[bs], boxes[bt]), 0) !== i0 || ci(Math.max(boxes[bs + 1], boxes[bt + 1]), 1) !== j0 || ci(Math.max(boxes[bs + 2], boxes[bt + 2]), 2) !== k0) continue;
        const a0 = indices[3 * s], a1 = indices[3 * s + 1], a2 = indices[3 * s + 2], b0 = indices[3 * t], b1 = indices[3 * t + 1], b2 = indices[3 * t + 2];
        if (a0 === b0 || a0 === b1 || a0 === b2 || a1 === b0 || a1 === b1 || a1 === b2 || a2 === b0 || a2 === b1 || a2 === b2) continue; // neighbours
        const A = [P(a0), P(a1), P(a2)], B = [P(b0), P(b1), P(b2)];
        let hit = false;
        for (let k = 0; k < 3 && !hit; k++) hit = segHitsTri(A[k], A[(k + 1) % 3], B[0], B[1], B[2], eps) || segHitsTri(B[k], B[(k + 1) % 3], A[0], A[1], A[2], eps);
        if (!hit && coplanarSameWay(parts, s, t)) { // #4699 — faces in one plane facing the same way: relative to A's first corner, for precision
          const nA = [parts.normal[3 * s], parts.normal[3 * s + 1], parts.normal[3 * s + 2]], lA = Math.sqrt(dot(nA, nA)), size = Math.sqrt(lA);
          const RA = A.map((p) => sub(p, A[0])), RB = B.map((p) => sub(p, A[0]));
          if (RB.every((p) => Math.abs(dot(nA, p)) <= 1e-9 * lA * size)) hit = coplanarOverlap(RA, RB, nA, size);
        }
        if (!hit && many && !out.selfIntersectingPairs && parts.part[s] !== parts.part[t]) { // #5556 — looked at after the loop, when no pair crosses outright
          const ra = reach(s, t), rb = reach(t, s);
          for (let k = 0; k < 3 && (ra || rb); k++) {
            const m = (k + 1) % 3;
            if (ra & (1 << k)) touch(s, A[k], A[m], indices[3 * s + k], indices[3 * s + m], t, B);
            if (rb & (1 << k)) touch(t, B[k], B[m], indices[3 * t + k], indices[3 * t + m], s, A);
          }
        }
        if (hit) { out.selfIntersectingPairs++; if (!out.firstIntersection) out.firstIntersection = A[0]; }
      }
    }
  }
  if (!out.selfIntersectingPairs) { // #4699 — overlapping parts no triangle pair shows
    const p = throughContact(positions, indices, nT, parts, touches) || overlappingParts(positions, indices, nT, parts); // through: #5556
    if (p) { out.selfIntersectingPairs = 1; out.firstIntersection = p; }
  }
  return out;
}

// #2633 — -> { degenerateTriangles, firstDegenerate, isolatedVertices, nonManifoldVertices, firstNonManifoldVertex, coincidentVertices }
export function meshDefects(positions, indices) {
  const nV = (positions.length / 3) | 0, nT = (indices.length / 3) | 0, X = positions;
  // degenerate triangles, relative to the mean squared edge (no arrays per triangle: #2547's lesson)
  let sumL2 = 0;
  for (let t = 0; t < nT; t++) { const a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1]; const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2]; sumL2 += dx * dx + dy * dy + dz * dz; }
  const tiny2 = (1e-12 * (nT ? sumL2 / nT : 1)) ** 2;
  let degenerateTriangles = 0, firstDegenerate = null;
  const deg = new Int32Array(nV + 1), used = new Uint8Array(nV);
  for (let t = 0; t < nT; t++) {
    const i0 = indices[3 * t], i1 = indices[3 * t + 1], i2 = indices[3 * t + 2];
    used[i0] = used[i1] = used[i2] = 1; deg[i0]++; deg[i1]++; deg[i2]++;
    const a = 3 * i0, b = 3 * i1, c = 3 * i2;
    const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (i0 === i1 || i1 === i2 || i0 === i2 || nx * nx + ny * ny + nz * nz <= tiny2) { degenerateTriangles++; if (!firstDegenerate) firstDegenerate = [X[a], X[a + 1], X[a + 2]]; }
  }
  let isolatedVertices = 0;
  for (let v = 0; v < nV; v++) if (!used[v]) isolatedVertices++;
  // vertex -> its triangles, as one flat table (CSR)
  const start = new Int32Array(nV + 1);
  for (let v = 0; v < nV; v++) start[v + 1] = start[v] + deg[v];
  const fill = start.slice(0, nV), tri = new Int32Array(start[nV]);
  for (let t = 0; t < nT; t++) for (let j = 0; j < 3; j++) { const v = indices[3 * t + j]; tri[fill[v]++] = t; }
  // a vertex's triangles joined through the edges at it (two triangles sharing the vertex and one more): more than one group = a bow-tie
  let nonManifoldVertices = 0, firstNonManifoldVertex = null;
  let parent = new Int32Array(16), otherV = new Int32Array(32), otherK = new Int32Array(32);
  const find = (k) => { while (parent[k] !== k) { parent[k] = parent[parent[k]]; k = parent[k]; } return k; };
  for (let v = 0; v < nV; v++) {
    const s0 = start[v], d = start[v + 1] - s0;
    if (d < 2) continue;
    if (parent.length < d) { parent = new Int32Array(2 * d); otherV = new Int32Array(4 * d); otherK = new Int32Array(4 * d); }
    for (let k = 0; k < d; k++) parent[k] = k;
    let m = 0;
    for (let k = 0; k < d; k++) {
      const t = tri[s0 + k];
      for (let j = 0; j < 3; j++) {
        const w = indices[3 * t + j];
        if (w === v) continue;
        let hit = -1;
        for (let q = 0; q < m; q++) if (otherV[q] === w) { hit = q; break; } // d is small (a fan of ~6)
        if (hit < 0) { otherV[m] = w; otherK[m] = k; m++; } else { const a = find(k), b = find(otherK[hit]); if (a !== b) parent[a] = b; }
      }
    }
    let groups = 0;
    for (let k = 0; k < d; k++) if (find(k) === k) groups++;
    if (groups > 1) { nonManifoldVertices++; if (!firstNonManifoldVertex) firstNonManifoldVertex = [X[3 * v], X[3 * v + 1], X[3 * v + 2]]; }
  }
  // coincident vertices: the same place to 1 mm (orientMesh's weld), by sorting the used vertices on their millimetre coordinates
  const Q = new Float64Array(3 * nV);
  let nu = 0;
  for (let v = 0; v < nV; v++) { Q[3 * v] = Math.round(X[3 * v] * 1000); Q[3 * v + 1] = Math.round(X[3 * v + 1] * 1000); Q[3 * v + 2] = Math.round(X[3 * v + 2] * 1000); if (used[v]) nu++; }
  const ids = new Int32Array(nu);
  for (let v = 0, k = 0; v < nV; v++) if (used[v]) ids[k++] = v;
  ids.sort((a, b) => Q[3 * a] - Q[3 * b] || Q[3 * a + 1] - Q[3 * b + 1] || Q[3 * a + 2] - Q[3 * b + 2]);
  let coincidentVertices = 0;
  for (let k = 1; k < nu; k++) { const a = 3 * ids[k - 1], b = 3 * ids[k]; if (Q[a] === Q[b] && Q[a + 1] === Q[b + 1] && Q[a + 2] === Q[b + 2]) coincidentVertices++; }
  return { degenerateTriangles, firstDegenerate, isolatedVertices, nonManifoldVertices, firstNonManifoldVertex, coincidentVertices };
}

// a valid solid: closed, manifold (each vertex one fan too, #6124), consistently wound, not self-intersecting (when checked); #4699: not empty, no part without volume
export const isValidSolid = (v) => v.triangles > 0 && !v.flatParts && v.openEdges === 0 && v.nonManifoldEdges === 0 && !v.nonManifoldVertices && v.windingConflicts === 0 && v.selfIntersectingPairs === 0;

// TASKS.csv #1058 (review #1016, explicit modeller) — turn an OPEN mesh's triangles to face one way. The fault-side tests
// (explicitTrim inputsBySide, crosscut splitAcrossSurface) read the side from the nearest triangle's own normal, so a
// fault with mixed winding (a 3DFACE soup from CAD keeps whatever order each face was drawn in) put picks on both sides
// at random: 30 picks west of a fault, 12 kept and 18 called "on the other side". A breadth-first walk over shared edges
// flips each neighbour that runs a shared edge the same way; vertices are matched by position (to 1 mm), since a 3DFACE
// soup repeats them per face. Each further connected piece is turned to agree with the first piece's mean normal; the
// first triangle keeps its winding, so an already consistent mesh comes back unchanged.
// -> { indices (new Uint32Array), flipped (triangles turned), conflicts (edges still run the same way: non-orientable) }
export function orientMesh(positions, indices) {
  const nT = (indices.length / 3) | 0, out = Uint32Array.from(indices);
  const ids = new Map(), weld = new Int32Array(positions.length / 3);
  for (let v = 0; v < weld.length; v++) {
    const key = `${Math.round(positions[3 * v] * 1000)},${Math.round(positions[3 * v + 1] * 1000)},${Math.round(positions[3 * v + 2] * 1000)}`;
    let id = ids.get(key); if (id === undefined) { id = ids.size; ids.set(key, id); } weld[v] = id;
  }
  const W = (t, k) => weld[out[3 * t + k]];
  const edges = new Map(); // undirected welded edge -> triangles using it
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
    const a = W(t, k), b = W(t, (k + 1) % 3); if (a === b) continue;
    const key = Math.min(a, b) * 4294967296 + Math.max(a, b);
    const l = edges.get(key); if (l) l.push(t); else edges.set(key, [t]);
  }
  const runs = (t, a, b) => { for (let k = 0; k < 3; k++) if (W(t, k) === a && W(t, (k + 1) % 3) === b) return true; return false; };
  const flip = (t) => { const x = out[3 * t + 1]; out[3 * t + 1] = out[3 * t + 2]; out[3 * t + 2] = x; };
  const comp = new Int32Array(nT).fill(-1), normals = [];
  let flipped = 0;
  for (let s = 0; s < nT; s++) {
    if (comp[s] >= 0) continue;
    const c = normals.length, queue = [s], members = [];
    comp[s] = c;
    while (queue.length) {
      const t = queue.pop(); members.push(t);
      for (let k = 0; k < 3; k++) {
        const a = W(t, k), b = W(t, (k + 1) % 3); if (a === b) continue;
        const list = edges.get(Math.min(a, b) * 4294967296 + Math.max(a, b));
        if (!list || list.length !== 2) continue; // open or non-manifold edge: no neighbour to agree with
        const u = list[0] === t ? list[1] : list[0];
        if (comp[u] >= 0) continue;
        if (runs(u, a, b)) { flip(u); flipped++; } // a neighbour runs the shared edge the opposite way when consistent
        comp[u] = c; queue.push(u);
      }
    }
    const n = [0, 0, 0];
    for (const t of members) {
      const p = (k) => { const i = 3 * out[3 * t + k]; return [positions[i], positions[i + 1], positions[i + 2]]; };
      const m = cross(sub(p(1), p(0)), sub(p(2), p(0))); n[0] += m[0]; n[1] += m[1]; n[2] += m[2];
    }
    if (c > 0 && dot(n, normals[0]) < 0) { for (const t of members) flip(t); flipped += members.length; n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    normals.push(n);
  }
  let conflicts = 0;
  for (const [key, list] of edges) {
    if (list.length !== 2) continue;
    const a = Math.floor(key / 4294967296), b = key % 4294967296;
    if (runs(list[0], a, b) === runs(list[1], a, b)) conflicts++;
  }
  return { indices: out, flipped, conflicts };
}
