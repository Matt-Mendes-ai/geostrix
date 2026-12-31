// TASKS.csv #6135 — do the samples lie round a block, or all to one side of it? Exact: the samples' outline (their convex hull) and the block touch, or there is a plane
// with the whole block on one side and every sample on the other. The sides along three axes and the look along the holes (#5522) both miss a tilted plane: between two
// parallel inclined holes, 2 to 36 % of the 'interpolated' blocks of seven sample projects had every sample to one side. A set of tilted directions found 22 to 59 % of them.
// The distance between two convex shapes by Gilbert, Johnson and Keerthi (GJK): a few passes over the samples, no hull is built. Pure.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const at = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];

// the point of a segment, a triangle or a tetrahedron nearest the origin, and the corners it rests on
function onSegment(a, b) {
  const ab = sub(b, a), L = dot(ab, ab), t = L > 0 ? -dot(a, ab) / L : 0;
  return t <= 0 ? [a, [a]] : t >= 1 ? [b, [b]] : [at(a, b, t), [a, b]];
}
function onTriangle(a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), d1 = -dot(ab, a), d2 = -dot(ac, a);
  if (d1 <= 0 && d2 <= 0) return [a, [a]];
  const d3 = -dot(ab, b), d4 = -dot(ac, b);
  if (d3 >= 0 && d4 <= d3) return [b, [b]];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [at(a, b, d1 / (d1 - d3)), [a, b]];
  const d5 = -dot(ab, c), d6 = -dot(ac, c);
  if (d6 >= 0 && d5 <= d6) return [c, [c]];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [at(a, c, d2 / (d2 - d6)), [a, c]];
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return [at(b, c, (d4 - d3) / (d4 - d3 + (d5 - d6))), [b, c]];
  const s = 1 / (va + vb + vc), v = vb * s, w = vc * s;
  return [[a[0] + v * ab[0] + w * ac[0], a[1] + v * ab[1] + w * ac[1], a[2] + v * ab[2] + w * ac[2]], [a, b, c]];
}
function onTetrahedron(q) {
  const [a, b, c, d] = q;
  let best = null, least = Infinity;
  for (const [x, y, z, o] of [[a, b, c, d], [a, c, d, b], [a, d, b, c], [b, d, c, a]]) {
    const N = cross(sub(y, x), sub(z, x)), so = -dot(N, x), sd = dot(N, sub(o, x));
    if (so * sd >= 0 && Math.abs(sd) >= 1e-12 * Math.sqrt(dot(N, N))) continue; // the origin is on the inner side of this face
    const r = onTriangle(x, y, z), l = dot(r[0], r[0]);
    if (l < least) { least = l; best = r; }
  }
  return best || [[0, 0, 0], q];
}
const nearest = (q) => (q.length === 1 ? [q[0], q] : q.length === 2 ? onSegment(q[0], q[1]) : q.length === 3 ? onTriangle(q[0], q[1], q[2]) : onTetrahedron(q));

// P: x, y, z of `n` samples from the block's centre; edges: the block's three half edges in the same frame ([[hx, 0, 0], [0, hy, 0], [0, 0, hz]] when it is not turned)
// -> true when the outline and the block touch: no plane has them on two sides
export function samplesTouchBlock(P, n, edges) {
  if (!(n > 0)) return false;
  let v = [P[0], P[1], P[2]], q = [];
  for (let pass = 0; pass < 60; pass++) {
    const L = Math.hypot(v[0], v[1], v[2]);
    if (L < 1e-7) return true;
    let least = Infinity, k = 0;
    for (let i = 0, j = 0; i < n; i++, j += 3) { const d = P[j] * v[0] + P[j + 1] * v[1] + P[j + 2] * v[2]; if (d < least) { least = d; k = j; } }
    const w = [P[k], P[k + 1], P[k + 2]];
    for (const e of edges) { const s = dot(e, v) > 0 ? 1 : -1; w[0] -= s * e[0]; w[1] -= s * e[1]; w[2] -= s * e[2]; }
    const gap = dot(v, w) / L; // every sample is at least this far past the block along v
    if (gap > 1e-6) return false;
    if (q.some((p) => p[0] === w[0] && p[1] === w[1] && p[2] === w[2])) return true; // no nearer corner is left
    const r = nearest([...q, w]);
    v = r[0]; q = r[1];
    if (q.length === 4) return true; // the origin is inside
  }
  return true;
}

// the block's half edges in the frame of the search. q: the frame (estimation.js withTrend; null: none), at: a real point, across: set along a surface, whose frame turns
// with it: the block is taken as lying along it, `across` times as thick, as its distances are
export function blockHalfEdges({ dx, dy, dz }, q = null, p = null, across = 0) {
  if (q && across > 0) { const h = Math.max(dx, dy, dz) / 2; return [[h, 0, 0], [0, h, 0], [0, 0, across * h]]; }
  const real = [[dx / 2, 0, 0], [0, dy / 2, 0], [0, 0, dz / 2]];
  if (!q || !p) return real;
  const o = q(p[0], p[1], p[2], 0); // 0: the level of heights measured from a surface (#5543); a trend's frame has no fourth number
  return real.map((e) => { const c = q(p[0] + e[0], p[1] + e[1], p[2] + e[2], 0); return [c[0] - o[0], c[1] - o[1], c[2] - o[2]]; });
}

// the rule on the estimate's record and in its exports, so a share from an earlier version can be told from this one's
export const INTERPOLATED_RULE = "a block with every sample in the search on one side of some plane, at any tilt, is marked one-sided and not counted as interpolated";
