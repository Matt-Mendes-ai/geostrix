// TASKS.csv #52 (a) — "spread across N realisations": how far a GemPy surface moves when its inputs are
// perturbed by the uncertainty the GEOLOGIST states. Pure, no React / three.js, checked in Node.
//
// WHAT THIS IS, AND WHAT IT DELIBERATELY IS NOT. #52's own note recommended against a Bayesian
// "confidence overlay" and set gates for anything built in its place. This module is built to those
// gates, and its vocabulary follows them:
//   * It is a MONTE-CARLO SENSITIVITY ensemble — perturb the interface points and orientations, re-run
//     the same deterministic model, measure how far the result moves. It is not Bayesian inference: no
//     likelihood, no posterior, no pymc. So the output is called a SPREAD, never a confidence or a
//     probability.
//   * The perturbation sizes come from the user (a global sigma they must type in, and optionally a
//     per-pick `uncertainty_m` column on their interval data). Nothing here invents a default sigma: an
//     output driven by a made-up number would be the "confident-looking volume driven by a number
//     GeoStrix made up" the recommendation warned about.
//   * Realisation count is small and time-budgeted by the caller, with the per-run cost measured on the
//     actual first run rather than assumed.
//
// Coordinates here are whatever space the caller hands in; ViewerModule perturbs in API (east, north,
// up) metres, BEFORE its anisotropy warp, so sigma always means real metres / real degrees.

// Deterministic PRNG (mulberry32) so a run can be reproduced from the seed recorded in its params.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Standard normal via Box-Muller.
export function gaussian(rng) {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Interface points: each coordinate moved by N(0, sigma) metres, sigma being the point's own `sigma`
// (from a per-pick uncertainty column) or the run's global value. Isotropic in 3D — a stated
// simplification: a drillhole contact is mostly uncertain ALONG the hole, but which direction that is
// varies per hole and per depth, and a per-axis model would need a per-axis uncertainty nobody records.
export function perturbPoints(points, sigmaDefault, rng) {
  return points.map((p) => {
    const s = Number.isFinite(p.sigma) && p.sigma >= 0 ? p.sigma : sigmaDefault;
    if (!(s > 0)) return { ...p };
    return { ...p, x: p.x + gaussian(rng) * s, y: p.y + gaussian(rng) * s, z: p.z + gaussian(rng) * s };
  });
}

// Orientations: the plane's pole tipped by a random angle whose per-axis standard deviation is
// sigmaDeg, in a random direction. For small angles the angular deviation is Rayleigh-distributed with
// scale sigmaDeg (its RMS is sigmaDeg * sqrt(2)); the Node check verifies that. Dip is returned in
// [0, 180] with the gradient sense preserved — see the comment at the bottom of this function.
export function perturbOrientation(o, sigmaDeg, rng) {
  if (!(sigmaDeg > 0)) return { ...o };
  const d = (o.dip * Math.PI) / 180, a = (o.azimuth * Math.PI) / 180;
  const n = [Math.sin(d) * Math.sin(a), Math.sin(d) * Math.cos(a), Math.cos(d)];
  // Two unit vectors perpendicular to n.
  const ref = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
  const ul = Math.hypot(...u); u = u.map((c) => c / ul);
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const s = (sigmaDeg * Math.PI) / 180;
  const du = gaussian(rng) * s, dw = gaussian(rng) * s;
  const theta = Math.hypot(du, dw);
  let m = n;
  if (theta > 0) {
    const cu = du / theta, cw = dw / theta;
    const axisDir = [u[0] * cu + w[0] * cw, u[1] * cu + w[1] * cw, u[2] * cu + w[2] * cw];
    m = [n[0] * Math.cos(theta) + axisDir[0] * Math.sin(theta), n[1] * Math.cos(theta) + axisDir[1] * Math.sin(theta), n[2] * Math.cos(theta) + axisDir[2] * Math.sin(theta)];
  }
  // The tipped pole is NOT folded back into the upper hemisphere. An orientation here is a GRADIENT
  // with a sense (GemPy reads it as "which side is younger"), not just a plane, and folding a pole that
  // tipped past horizontal reverses that sense. The first version folded, and at realistic sigmas that
  // matters: with sigma 5 deg a steep pick (dip ~85, common in the Harry structure layer) crosses
  // horizontal in a large share of draws, and every such draw silently fed GemPy a gradient pointing the
  // wrong way, mixing polarity flips into what is meant to measure attitude uncertainty.
  // Node check: 0 reversed gradients in 90,000 perturbations of vertical, near-vertical, moderate and
  // near-flat planes at sigma 1e-9 / 1 / 5 deg. Dip may therefore come back above 90 (a downward-pointing
  // gradient); the sidecar builds G = (sin dip sin az, sin dip cos az, cos dip), which represents that
  // correctly, and ViewerModule's anisoWarpDirection uses the same convention.
  const dip = (Math.acos(Math.min(1, Math.max(-1, m[2]))) * 180) / Math.PI;
  let az = (Math.atan2(m[0], m[1]) * 180) / Math.PI;
  if (az < 0) az += 360;
  return { ...o, dip, azimuth: az };
}


// ---------- point-to-mesh distance ----------

// Closest point on triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5). Returns squared
// distance. All arguments are [x, y, z].
export function distSqPointTriangle(p, a, b, c) { // exported for the brute-force reference in tests (#4626)
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  const sq = (q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  if (d1 <= 0 && d2 <= 0) return sq(a);
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return sq(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return sq([a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]); }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return sq(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return sq([a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return sq([b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]);
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  return sq([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

// Distance from every query point to the nearest point of a triangle mesh. verts: [[x,y,z]...],
// faces: [[i,j,k]...]. Exact, not approximate: every distance is distSqPointTriangle's, and a triangle is
// skipped only when its box is already further than the nearest one found.
// A point further than maxDist from every triangle gets Infinity — the caller treats that as "this
// realisation produced no surface near here", which is itself a finding, not a number to average.
// TASKS.csv #4626 (audit of 5dd0fc2) — this was a uniform grid searched in growing cube shells: each shell
// enumerated the whole (2r+1)^3 cube and skipped all but its surface, over empty space and cells already
// passed, so a contact 300-600 m above a 5 m mesh took 0.2 s and 200 of them 46 s, on the main thread after
// every surface. It is now a bounding-volume tree over the triangles (triangleTree), searched nearest box
// first; each query starts from the previous point's nearest triangle as its first bound. Same distances,
// same maxDist behaviour (test/pointsToMesh4626.test.mjs holds it to a brute-force reference).
export function pointsToMeshDistance(points, verts, faces, { maxDist = Infinity } = {}) {
  if (!faces.length) return points.map(() => Infinity);
  const tree = triangleTree(verts, faces);
  // a box further than maxDist cannot hold a counted triangle; a hair of slack so a rounding never drops one
  const lim = Number.isFinite(maxDist) ? maxDist * maxDist * (1 + 1e-9) : Infinity;
  let lastF = -1;
  return points.map((p) => {
    if (!(Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]))) return Infinity;
    let best = Infinity, bestF = -1;
    if (lastF >= 0) { const [a, b, c] = faces[lastF]; best = distSqPointTriangle(p, verts[a], verts[b], verts[c]); bestF = lastF; }
    const near = tree.nearest(p, best, bestF, lim);
    if (near.f >= 0) lastF = near.f;
    const dist = Math.sqrt(near.d2);
    return dist <= maxDist ? dist : Infinity;
  });
}

const LEAF_TRIANGLES = 4;

// TASKS.csv #4626 — a bounding-volume tree over a mesh's triangles: each node an axis-aligned box, split at the middle of its triangles'
// centres along their longest extent, down to LEAF_TRIANGLES a leaf. Built in O(n log n), typed arrays grown as needed (a 320,000-triangle
// mesh: about 230,000 nodes). nearest(p, best, bestF, lim) searches it nearest box first from a known bound (best = a triangle's squared
// distance, or Infinity), never opening a box at or past the best so far or past lim, and returns { d2, f }: the squared distance to the
// nearest triangle and its index (f -1 and d2 Infinity when nothing within lim).
export function triangleTree(verts, faces) {
  const n = faces.length, tmin = new Float64Array(3 * n), tmax = new Float64Array(3 * n), cen = new Float64Array(3 * n);
  for (let f = 0; f < n; f++) {
    const A = verts[faces[f][0]], B = verts[faces[f][1]], C = verts[faces[f][2]];
    for (let ax = 0; ax < 3; ax++) {
      const lo = Math.min(A[ax], B[ax], C[ax]), hi = Math.max(A[ax], B[ax], C[ax]);
      tmin[3 * f + ax] = lo; tmax[3 * f + ax] = hi; cen[3 * f + ax] = (lo + hi) / 2;
    }
  }
  const order = new Int32Array(n);
  for (let k = 0; k < n; k++) order[k] = k;
  let cap = Math.max(16, Math.ceil(n / 2)), box = new Float64Array(6 * cap), kid = new Int32Array(2 * cap), span = new Int32Array(2 * cap), count = 0;
  const grow = () => {
    cap *= 2;
    const b2 = new Float64Array(6 * cap), k2 = new Int32Array(2 * cap), s2 = new Int32Array(2 * cap);
    b2.set(box); k2.set(kid); s2.set(span); box = b2; kid = k2; span = s2;
  };
  const stack = [[0, n, -1, 0, 0]]; // [start, end, parent, which child, depth]
  let depth = 0;
  while (stack.length) {
    const [start, end, parent, side, dep] = stack.pop();
    if (dep > depth) depth = dep;
    if (count === cap) grow();
    const node = count++;
    if (parent >= 0) kid[2 * parent + side] = node;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity; // the centres' bounds
    for (let k = start; k < end; k++) {
      const f = 3 * order[k];
      if (tmin[f] < x0) x0 = tmin[f]; if (tmin[f + 1] < y0) y0 = tmin[f + 1]; if (tmin[f + 2] < z0) z0 = tmin[f + 2];
      if (tmax[f] > x1) x1 = tmax[f]; if (tmax[f + 1] > y1) y1 = tmax[f + 1]; if (tmax[f + 2] > z1) z1 = tmax[f + 2];
      const cx = cen[f], cy = cen[f + 1], cz = cen[f + 2];
      if (cx < cx0) cx0 = cx; if (cx > cx1) cx1 = cx; if (cy < cy0) cy0 = cy; if (cy > cy1) cy1 = cy; if (cz < cz0) cz0 = cz; if (cz > cz1) cz1 = cz;
    }
    box[6 * node] = x0; box[6 * node + 1] = y0; box[6 * node + 2] = z0; box[6 * node + 3] = x1; box[6 * node + 4] = y1; box[6 * node + 5] = z1;
    const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0, ax = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2, e = ax === 0 ? ex : ax === 1 ? ey : ez;
    if (end - start <= LEAF_TRIANGLES || !(e > 0)) { kid[2 * node] = -1; span[2 * node] = start; span[2 * node + 1] = end; continue; }
    const mid = ax === 0 ? (cx0 + cx1) / 2 : ax === 1 ? (cy0 + cy1) / 2 : (cz0 + cz1) / 2;
    let lo = start, hi = end - 1;
    while (lo <= hi) { // centres below the middle to the left: both sides non-empty, as the extent is > 0
      if (cen[3 * order[lo] + ax] < mid) lo++;
      else { const t = order[lo]; order[lo] = order[hi]; order[hi] = t; hi--; }
    }
    stack.push([lo, end, node, 1, dep + 1], [start, lo, node, 0, dep + 1]);
  }
  const boxD2 = (node, x, y, z) => {
    const o = 6 * node;
    let d = 0, v;
    v = box[o] - x; if (v > 0) d += v * v; else { v = x - box[o + 3]; if (v > 0) d += v * v; }
    v = box[o + 1] - y; if (v > 0) d += v * v; else { v = y - box[o + 4]; if (v > 0) d += v * v; }
    v = box[o + 2] - z; if (v > 0) d += v * v; else { v = z - box[o + 5]; if (v > 0) d += v * v; }
    return d;
  };
  const todo = new Int32Array(2 * depth + 8); // a search holds at most one waiting sibling a level
  return {
    nodes: count,
    nearest(p, best = Infinity, bestF = -1, lim = Infinity) {
      const x = p[0], y = p[1], z = p[2];
      let top = 0;
      if (boxD2(0, x, y, z) <= lim) todo[top++] = 0;
      while (top) {
        const node = todo[--top];
        const d = boxD2(node, x, y, z);
        if (d >= best || d > lim) continue;
        const l = kid[2 * node];
        if (l < 0) {
          for (let k = span[2 * node]; k < span[2 * node + 1]; k++) {
            const fi = order[k], [a, b, c] = faces[fi];
            const t = distSqPointTriangle(p, verts[a], verts[b], verts[c]);
            if (t < best) { best = t; bestF = fi; }
          }
          continue;
        }
        const r = kid[2 * node + 1], dl = boxD2(l, x, y, z), dr = boxD2(r, x, y, z);
        if (dl <= dr) { if (dr < best && dr <= lim) todo[top++] = r; if (dl < best && dl <= lim) todo[top++] = l; } // the nearer one on top
        else { if (dl < best && dl <= lim) todo[top++] = l; if (dr < best && dr <= lim) todo[top++] = r; }
      }
      return { d2: best, f: bestF };
    },
  };
}

// Per-vertex summary across realisations. distances: one array per realisation, aligned with the base
// mesh's vertices. Returns per-vertex RMS over the realisations that DID produce a surface nearby, plus
// how many did not (so "the surface isn't reproduced here at all" is reported, not averaged away).
export function spreadSummary(distances) {
  const n = distances[0]?.length || 0;
  const rms = new Float64Array(n);
  const missing = new Uint16Array(n);
  for (let v = 0; v < n; v++) {
    let s = 0, c = 0, miss = 0;
    for (const arr of distances) {
      const d = arr[v];
      if (Number.isFinite(d)) { s += d * d; c++; } else miss++;
    }
    rms[v] = c ? Math.sqrt(s / c) : Infinity;
    missing[v] = miss;
  }
  const finite = Array.from(rms).filter(Number.isFinite).sort((a, b) => a - b);
  const q = (f) => (finite.length ? finite[Math.min(finite.length - 1, Math.floor(f * finite.length))] : null);
  return { rms, missing, stats: { p10: q(0.1), median: q(0.5), p90: q(0.9), max: finite.length ? finite[finite.length - 1] : null, verticesNotReproduced: Array.from(missing).filter((m) => m > 0).length } };
}

export { spreadColor, SPREAD_NOT_REPRODUCED } from "./spreadColor.js"; // TASKS.csv #1290
