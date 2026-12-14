// TASKS.csv #821 — an INTRUSION from the geological map as a closed 3D body. The stratigraphic model (#817) leaves
// intrusive units out of the stack: a stock or plug is not a layer with a top and a base. Here each mapped polygon of
// the unit becomes a watertight solid: its top is the ground inside the polygon, its walls go down from the mapped
// outline to a flat base `depthM` below the lowest point of the outcrop, vertical or dipping so the body widens
// (outward) or narrows (inward) with depth. It is a construction from the map plus two numbers the geologist chooses,
// not a model fitted to data, and is reported as such; a closed body can be measured, exported, cut on sections and
// used to restrict an estimate like any other closed surface.
//
// intrusionBody(ring, groundAt, { depthM, wallDip, flare, stepM }) -> { positions (world E, N, Z), indices, topZ: [min,
//   max], baseZ, wallOffsetM: [min, max], planAreaM2, pinchedAtM (narrowing walls that close first: the depth reached) }
//   ring: the polygon's outer ring [[E, N], ...] (closed or not; holes are not modelled - the caller says so);
//   groundAt(E, N) -> elevation (NaN outside the terrain: refused, the top would be unknown);
//   wallDip: degrees from horizontal (90 = vertical walls); flare: "out" (widens with depth) | "in" (narrows);
//   stepM: the spacing of the outline and of the top's points (the top follows the ground at about this spacing).
// Throws (with a message for the user) when the outline is off the terrain or an inward taper would cross itself.
// Pure: no three.js (its earcut would add ~7 kB to the startup bundle: three is one startup chunk), no React.
import { t as tr } from "./i18n.js";
import { arrMin, arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array

const area2 = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// the ring without its closing repeat, repeated or collinear points, counter-clockwise in plan: { corners, pts } where
// pts is a point every <= step along it, each with the corner edge it lies on and its place t along that edge
function cleanRing(ring, step) {
  let r = ring.filter((p, i) => i === 0 || Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]) > 1e-6);
  if (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-6) r = r.slice(0, -1);
  r = r.filter((p, i) => { // drop points on a straight run: the walls are offset at true corners only
    const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-9 * (Math.hypot(b[0] - a[0], b[1] - a[1]) ** 2 + 1);
  });
  if (r.length < 3) return null;
  if (area2(r) < 0) r = r.slice().reverse();
  const pts = [];
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.ceil(L / step));
    for (let j = 0; j < k; j++) pts.push({ p: [p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k], e: i, t: j / k });
  });
  return { corners: r, pts };
}

const segX = (a, b, c, d) => { // proper intersection of segments ab and cd
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
// TASKS.csv #4834 — does a sloping wall pass above the roof? A wall leaning in over the outcrop (narrowing walls, a sheet's up-dip wall) is
// crossed by a valley inside the outline when a roof vertex lies under it. Each wall triangle against the roof vertices under it in plan (a
// grid of the roof vertices, cells about the cap's spacing); the triangle's own vertices are skipped. -> true when one is found
export function roofUnderWall(positions, nRoof, wallTris, cell) {
  const X = positions, key = (i, j) => i * 1048576 + j, g = new Map();
  let mx = Infinity, my = Infinity;
  for (let v = 0; v < nRoof; v++) { mx = Math.min(mx, X[3 * v]); my = Math.min(my, X[3 * v + 1]); }
  const ci = (x, m) => Math.floor((x - m) / cell);
  for (let v = 0; v < nRoof; v++) { const k = key(ci(X[3 * v], mx), ci(X[3 * v + 1], my)); let a = g.get(k); if (!a) g.set(k, (a = [])); a.push(v); }
  for (let t = 0; t < wallTris.length; t += 3) {
    const a = wallTris[t], b = wallTris[t + 1], c = wallTris[t + 2];
    const ax = X[3 * a], ay = X[3 * a + 1], bx = X[3 * b], by = X[3 * b + 1], cx = X[3 * c], cy = X[3 * c + 1];
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-9) continue; // a vertical triangle covers no plan area
    for (let i = ci(Math.min(ax, bx, cx), mx); i <= ci(Math.max(ax, bx, cx), mx); i++) for (let j = ci(Math.min(ay, by, cy), my); j <= ci(Math.max(ay, by, cy), my); j++) {
      for (const v of g.get(key(i, j)) || []) {
        if (v === a || v === b || v === c) continue;
        const px = X[3 * v], py = X[3 * v + 1];
        const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / det, w = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / det, z = 1 - u - w;
        if (u < -1e-9 || w < -1e-9 || z < -1e-9) continue; // on an edge counts: the roof vertices lie on the walls' strip edges
        if (u * X[3 * a + 2] + w * X[3 * b + 2] + z * X[3 * c + 2] > X[3 * v + 2] + 0.01) return true;
      }
    }
  }
  return false;
}
// TASKS.csv #939 — is (x, y) inside the ring (even-odd)
const inRing = (x, y, r) => { let inside = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
export function selfIntersects(r) {
  const n = r.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue; // neighbours through the closing edge
    if (segX(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return true;
  }
  return false;
}

// Ear clipping of a simple polygon (either winding): [[a, b, c] index triples], counter-clockwise. O(n^2) per ear
// search, fine for the <= ~400-point outlines used here (cleanRing has already removed repeated points).
// TASKS.csv #937 — the base ring is long straight runs (a few corners, dozens of points along each edge). With an exact
// test, rounding made some of those points tiny convex ears (sliver triangles along the outline) and let ears whose
// diagonal ran along an edge over its intermediate points; after the Float32 scene buffer those triangles crossed the
// walls by ~1e-5 m and "Restrict to a modelled volume" refused about half the dipping-wall bodies. So, with a tolerance
// scaled to the outline: a point is an ear tip only if truly convex (a straight-run point is clipped later, once a
// neighbouring ear has made it a corner), and any other point inside the ear or ON its edges blocks it. Every triangle
// then has real area and every outline point is a corner of the cap.
export function earClip(pts) {
  const n = pts.length;
  if (n < 3) return [];
  const ccwRing = area2(pts) >= 0;
  let V = pts.map((_, i) => i);
  if (!ccwRing) V.reverse();
  let span = 0;
  for (const p of pts) span = Math.max(span, Math.abs(p[0] - pts[0][0]), Math.abs(p[1] - pts[0][1]));
  const eps = 1e-9 * Math.max(1, span * span);
  const cr = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inside = (a, b, c, p) => cr(a, b, p) >= -eps && cr(b, c, p) >= -eps && cr(c, a, p) >= -eps; // on an edge counts
  const out = [];
  let guard = 0;
  while (V.length > 3 && guard++ < 4 * n * n) {
    let clipped = false;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i - 1 + V.length) % V.length], b = V[i], c = V[(i + 1) % V.length];
      if (cr(a, b, c) <= eps) continue; // reflex, or a straight-run point (within rounding): not an ear tip yet
      let blocked = false;
      for (const v of V) {
        if (v === a || v === b || v === c) continue;
        if (inside(a, b, c, v)) { blocked = true; break; }
      }
      if (blocked) continue;
      out.push([a, b, c]);
      V.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break; // not simple: leave the rest (the caller's closed check would fail rather than hang)
  }
  if (V.length === 3 && cr(V[0], V[1], V[2]) > eps) out.push([V[0], V[1], V[2]]);
  if (out.length !== n - 2) throw new Error(tr("This outline could not be triangulated (it may cross itself)."));
  return out;
}

// Douglas-Peucker over a closed ring: the indices of the corners kept (in order), anchored at corner 0 and the corner
// farthest from it
export function simplifyRing(C, tol) {
  const n = C.length;
  let far = 0, fd = -1;
  C.forEach((p, i) => { const d = Math.hypot(p[0] - C[0][0], p[1] - C[0][1]); if (d > fd) { fd = d; far = i; } });
  const keep = new Set([0, far]);
  const dp = (a, b) => { // the path a -> b going forward (wrapping)
    const A = C[a], B = C[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    let best = -1, bi = -1;
    for (let i = (a + 1) % n; i !== b; i = (i + 1) % n) {
      const P = C[i], d = L < 1e-12 ? Math.hypot(P[0] - A[0], P[1] - A[1]) : Math.abs((B[0] - A[0]) * (A[1] - P[1]) - (A[0] - P[0]) * (B[1] - A[1])) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (bi >= 0 && best > tol) { keep.add(bi); dp(a, bi); dp(bi, b); }
  };
  if (far !== 0) { dp(0, far); dp(far, 0); }
  return [...keep].sort((x, y) => x - y);
}

// the convex hull of a CCW ring as indices into it, in ring order (monotone chain)
export function hullIndices(C) {
  const idx = C.map((_, i) => i).sort((a, b) => C[a][0] - C[b][0] || C[a][1] - C[b][1]);
  const cross = (o, a, b) => (C[a][0] - C[o][0]) * (C[b][1] - C[o][1]) - (C[a][1] - C[o][1]) * (C[b][0] - C[o][0]);
  const half = (list) => { const h = []; for (const i of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop(); h.push(i); } h.pop(); return h; };
  return [...half(idx), ...half(idx.slice().reverse())].sort((a, b) => a - b);
}

// TASKS.csv #2642 — the median width of a ring along the azimuth azDeg: chords of lines in that direction, at 41 places across the ring
export function chordWidth(ring, azDeg) {
  const az = (azDeg * Math.PI) / 180, u = [Math.sin(az), Math.cos(az)], v = [u[1], -u[0]]; // u along the chords, v across them
  const pts = ring.map((p) => [p[0] * u[0] + p[1] * u[1], p[0] * v[0] + p[1] * v[1]]); // (along, across)
  const across = pts.map((p) => p[1]), lo = arrMin(across), hi = arrMax(across), widths = [];
  for (let k = 1; k <= 41; k++) {
    const c = lo + ((hi - lo) * k) / 42, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] - c) * (b[1] - c) < 0) xs.push(a[0] + ((c - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    let w = 0; for (let i = 0; i + 1 < xs.length; i += 2) w += xs[i + 1] - xs[i];
    if (w > 0) widths.push(w);
  }
  if (!widths.length) return 0;
  widths.sort((p, q) => p - q);
  return widths[widths.length >> 1];
}

// TASKS.csv #2642 — sheet: { dip, dipDir } builds a SHEET (a dyke or sill): both walls dip the same way. Each outline point goes down the
// plane through it: at the base it has moved (its height above the base) / tan(dip) toward the dip direction, so the base is the outline
// sheared down-dip and the walls along the strike dip at the sheet's dip. wallDip / flare are not used then.
export function intrusionBody(ring, groundAt, { depthM = 500, wallDip = 90, flare = "out", stepM = 25, inTerrain = null, sheet = null } = {}) { // inTerrain(x, y): #2569
  // at most ~400 outline points: a long outline gets a wider spacing (the inward-taper check is O(n^2))
  let per = 0;
  for (let i = 0; i < ring.length - 1; i++) per += Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  const step = Math.max(stepM, per / 400);
  const cr = cleanRing(ring, step);
  if (!cr) throw new Error(tr("This polygon has fewer than three distinct points."));
  const r = cr.pts.map((q) => q.p);
  const topZ = r.map(([x, y]) => groundAt(x, y));
  // TASKS.csv #2569 (review #2486) — a terrain triangulated from the project's own collars leaves cells with no ground inside its box (two
  // thirds of it, on a 25 m drill grid): the hull of those collars was refused as 'beyond the terrain'. An outline point in such a gap takes
  // the ground of the nearest outline point that has some (counted, and said); only an outline with no ground anywhere is refused.
  let filledTop = 0;
  // beyond the terrain's own box: refused as before; inside it (a gap of a triangulated terrain): filled
  if (topZ.some((z, i) => !Number.isFinite(z) && !(inTerrain && inTerrain(r[i][0], r[i][1])))) throw new Error(tr("Part of this polygon is beyond the terrain, so the body's top is unknown there. Load a terrain that covers it."));
  if (topZ.some((z) => !Number.isFinite(z))) {
    const ok = topZ.map((z, i) => (Number.isFinite(z) ? i : -1)).filter((i) => i >= 0), n = topZ.length;
    if (!ok.length) throw new Error(tr("No part of this polygon has terrain under it. Load a terrain that covers it (Maps > Terrain)."));
    const src = topZ.slice();
    for (let i = 0; i < n; i++) { if (Number.isFinite(src[i])) continue; let best = ok[0], bd = Infinity; for (const j of ok) { const d = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (d < bd) { bd = d; best = j; } } topZ[i] = src[best]; } // counted on the cap (#4843)
  }
  // top cap: earcut of the outline, then uniform midpoint subdivision until edges are about `step` (capped), every
  // vertex on the ground; the outline's subdivided points become the walls' top edge
  const n = r.length, tris = earClip(r);
  const P = r.map((p) => [p[0], p[1]]);
  const ccw = (a, b, c, Q) => (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]) > 0;
  let T = tris.map((t) => (ccw(t[0], t[1], t[2], P) ? [t[0], t[1], t[2]] : [t[0], t[2], t[1]])); // CCW in plan (earcut does not promise a winding)
  let maxE = 0;
  for (const [a, b, c] of T) for (const [u, v] of [[a, b], [b, c], [c, a]]) maxE = Math.max(maxE, Math.hypot(P[u][0] - P[v][0], P[u][1] - P[v][1]));
  let levels = 0;
  while (levels < 4 && maxE / 2 ** levels > 4 * step && T.length * 4 ** (levels + 1) <= 60000) levels++;
  // boundary edges are split too: keep, for each outline edge, the chain of points along it
  const mid = new Map();
  const midOf = (u, v) => {
    const k = u < v ? `${u},${v}` : `${v},${u}`;
    if (!mid.has(k)) { P.push([(P[u][0] + P[v][0]) / 2, (P[u][1] + P[v][1]) / 2]); mid.set(k, P.length - 1); }
    return mid.get(k);
  };
  let chains = r.map((_, i) => [i, (i + 1) % n]); // outline edge i as a list of vertex ids, start to end
  for (let l = 0; l < levels; l++) {
    const next = [];
    for (const [a, b, c] of T) { const ab = midOf(a, b), bc = midOf(b, c), ca = midOf(c, a); next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); }
    T = next;
    chains = chains.map((ch) => ch.flatMap((v, j) => (j ? [midOf(ch[j - 1], v), v] : [v])));
  }
  const topRing = chains.flatMap((ch) => ch.slice(0, -1)); // the outline's vertex ids, CCW
  const m = topRing.length;
  // TASKS.csv #4834 (Codex audit 22, GS-192) — the base was set from the ground on the OUTLINE: a 50 m depression inside a 500 m rim left the base
  // at 400 m (depth 100) with 183 roof vertices below it, and the roof reported as 500-500 m. The whole roof is sampled first; the base is depthM
  // below its lowest point, and the reported range is the roof as built.
  const roofZ = P.map(([x, y]) => groundAt(x, y));
  // TASKS.csv #4843 (Codex audit 22, GS-201) — gaps INSIDE the outline took the lowest outline ground unsaid (only outline points were counted), and
  // an outline point in a gap was built at that lowest ground, not the nearest outline ground the notice names. Each cap point is counted where it
  // is: on the outline (its filled ground; between two outline points, the line between theirs) or inside (the lowest outline ground, as before).
  const onRing = new Set(topRing);
  let filledInside = 0;
  for (let i = 0; i < n; i++) if (!Number.isFinite(roofZ[i])) { roofZ[i] = topZ[i]; filledTop++; }
  chains.forEach((ch, e) => { for (let j = 1; j < ch.length - 1; j++) if (!Number.isFinite(roofZ[ch[j]])) { roofZ[ch[j]] = topZ[e] + ((topZ[(e + 1) % n] - topZ[e]) * j) / (ch.length - 1); filledTop++; } });
  for (let i = n; i < roofZ.length; i++) if (!onRing.has(i) && !Number.isFinite(roofZ[i])) { roofZ[i] = arrMin(topZ); filledInside++; }
  const roofMin = arrMin(roofZ);
  let baseZ = roofMin - Math.max(1, depthM), pinchedAtM = null;

  // The base outline. Vertical walls: the outline itself. Dipping walls: a mapped outline wiggles at the scale of its
  // vertices (metres) while the walls move it by tens to hundreds of metres, and offsetting every wiggle makes the
  // outline cross itself. So the base is the offset of a SIMPLIFIED outline (Douglas-Peucker over the true corners,
  // tolerance ~0.3 x the largest offset, doubled up to three times if it still crosses): the mitre vector at each kept
  // corner (outward bisector / cos of the half-angle, capped at ~1.4x), blended along each simplified edge. Each top point
  // is lofted to the place on that edge matching its share of the outline's length between the two kept corners, moved
  // by its own height / tan(dip). The top keeps the true outline; only the walls are simplified.
  const C = cr.corners, nc = C.length, sign = flare === "in" ? -1 : 1;
  const cot = wallDip >= 89.99 ? 0 : 1 / Math.tan((Math.max(1, wallDip) * Math.PI) / 180);
  const cornerAt = new Map(); // corner index -> outline point index
  cr.pts.forEach((q, i) => { if (q.t === 0) cornerAt.set(q.e, i); });
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(r[i % n][0] - r[i - 1][0], r[i % n][1] - r[i - 1][1]));
  const hMax = arrMax(topZ) - baseZ;
  let base = r.map((p) => [p[0], p[1]]), simplifiedTo = nc;
  if (sheet) { // #2642
    const sc = sheet.dip >= 89.99 ? 0 : 1 / Math.tan((Math.max(1, sheet.dip) * Math.PI) / 180), az = (sheet.dipDir * Math.PI) / 180, ux = Math.sin(az), uy = Math.cos(az);
    const b = r.map((p, i) => [p[0] + ux * (topZ[i] - baseZ) * sc, p[1] + uy * (topZ[i] - baseZ) * sc]);
    if (!(area2(b) > 0) || selfIntersects(b)) throw new Error(tr("Use a steeper dip or a shallower depth: at {dip}° toward {dir}° this outline crosses itself at depth (the ground along it is too uneven for that dip).", { dip: sheet.dip, dir: sheet.dipDir }));
    base = b;
  } else if (cot) {
    let ok = false;
    // tolerance: 0.3 x the largest offset, but at most 0.15 x the outline's size so a small outcrop keeps its shape;
    // walls that widen with depth fall back to the outline's CONVEX HULL (an outward offset of a convex outline never
    // crosses itself; at offsets larger than the outcrop the true buffer is nearly convex anyway)
    let dia = 0;
    for (const p of C) dia = Math.max(dia, Math.hypot(p[0] - C[0][0], p[1] - C[0][1]));
    const tries = [];
    for (let k = 0, tol = Math.max(1e-6, Math.min(0.3 * hMax * cot, 0.15 * dia)); k < 4; k++, tol *= 2) tries.push(() => simplifyRing(C, tol));
    if (sign > 0) tries.push(() => hullIndices(C));
    for (const next of tries) {
      if (ok) break;
      const K = next();
      if (K.length < 3) continue;
      const S = K.map((k) => C[k]), ns = S.length;
      const mitre = S.map((p, i) => {
        const a = S[(i - 1 + ns) % ns], b = S[(i + 1) % ns];
        const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]];
        const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
        const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2]; // outward normals (right of a CCW ring)
        let bx = n1[0] + n2[0], by = n1[1] + n2[1];
        const bl = Math.hypot(bx, by);
        if (bl < 1e-9) { bx = n2[0]; by = n2[1]; } else { bx /= bl; by /= bl; }
        const cosHalf = Math.max(0.7, bx * n2[0] + by * n2[1]); // at most ~1.4x: a sharp corner would otherwise throw a spike far out (a square keeps its exact 1.41x)
        return [bx / cosHalf, by / cosHalf];
      });
      const b = new Array(n), span = new Array(n);
      for (let j = 0; j < ns; j++) {
        const A = cornerAt.get(K[j]), B = cornerAt.get(K[(j + 1) % ns]);
        const cA = cum[A], len = ((cum[B] - cA) + cum[n]) % cum[n] || cum[n];
        for (let i = A, guard = 0; guard < n; i = (i + 1) % n, guard++) {
          if (guard && i === B) break;
          const f = (((cum[i] - cA) + cum[n]) % cum[n]) / len, h = (topZ[i] - baseZ) * cot * sign;
          const q0 = S[j], q1 = S[(j + 1) % ns], m0 = mitre[j], m1 = mitre[(j + 1) % ns];
          b[i] = [q0[0] + (q1[0] - q0[0]) * f + (m0[0] + (m1[0] - m0[0]) * f) * h, q0[1] + (q1[1] - q0[1]) * f + (m0[1] + (m1[1] - m0[1]) * f) * h];
          span[i] = [q1[0] - q0[0], q1[1] - q0[1]];
        }
      }
      // an edge that turned round against its simplified edge (a shrinking outline passed through itself) is a crossing
      const flipped = b.some((q, i) => { const k = (i + 1) % n; return (b[k][0] - q[0]) * span[i][0] + (b[k][1] - q[1]) * span[i][1] < 0; });
      // #939 — narrowing walls must stay under the outcrop: a coarse simplification (an L outline taken as a triangle) put
      // 321 of 512 base points outside it; such a try is skipped like a crossing one
      if (area2(b) > 0 && !flipped && !selfIntersects(b) && (sign > 0 || b.every((q) => inRing(q[0], q[1], r)))) { base = b; ok = true; simplifiedTo = ns; }
    }
    if (!ok && sign < 0) {
      // narrowing walls, when the offset outline crosses itself: each point shrinks toward the outline's centroid so its
      // inward move is about its height / tan(dip) on average (a shape's "radius" for this is 2 x area / perimeter). A
      // blob-shaped outcrop stays simple; the body pinches out where the move reaches that radius.
      const A = area2(r), R = (2 * A) / cum[n];
      let cx = 0, cy = 0;
      for (let i = 0; i < n; i++) { const p = r[i], q = r[(i + 1) % n], w = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w; }
      cx /= 6 * A; cy /= 6 * A;
      // a body that closes before the chosen depth ends where its base is a fifth of the outline (reported)
      if ((arrMax(topZ) - baseZ) * cot > 0.8 * R) {
        const z = arrMax(topZ) - (0.8 * R) / cot;
        if (z < roofMin - 1) { baseZ = z; pinchedAtM = roofMin - z; } // #4834 — below the whole roof
      }
      const k = r.map((_, i) => 1 - ((topZ[i] - baseZ) * cot) / R);
      // TASKS.csv #939 — for a crescent, L or horseshoe outcrop the centroid lies outside the outline, so shrinking toward
      // it slid the base into the empty embayment (352 of 352 base points outside a crescent's outline) with walls far
      // flatter than asked: refused, with the same message as any other inward offset that cannot be built
      if (arrMin(k) > 0.05 && inRing(cx, cy, r)) {
        const b = r.map((p, i) => [cx + (p[0] - cx) * k[i], cy + (p[1] - cy) * k[i]]);
        if (area2(b) > 0 && !selfIntersects(b) && b.every((q) => inRing(q[0], q[1], r))) { base = b; ok = true; simplifiedTo = 0; }
      }
    }
    if (!ok) {
      throw new Error(sign < 0
        ? tr("Walls dipping {dip}° inward cross over before reaching {depth} m: the body would pinch out first. Use steeper walls or a shallower depth.", { dip: wallDip, depth: depthM })
        : tr("Walls dipping {dip}° outward make this outline cross itself at depth (a narrow neck or inlet). Use steeper walls or a shallower depth.", { dip: wallDip, depth: depthM }));
    }
  }


  // base outline at the same points: interpolated between the base corners of each original outline edge
  const baseRing = [];
  chains.forEach((ch, i) => {
    const a = base[i], b = base[(i + 1) % n], k = ch.length - 1;
    for (let j = 0; j < k; j++) baseRing.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  });

  const nTop = P.length, positions = new Float64Array((nTop + m) * 3);
  P.forEach(([x, y], i) => { positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = roofZ[i]; });
  baseRing.forEach(([x, y], j) => { const i = nTop + j; positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = baseZ; });
  const idx = [];
  for (const [a, b, c] of T) idx.push(a, b, c); // top, CCW from above = outward (up)
  const wallFrom = idx.length;
  for (let j = 0; j < m; j++) { // walls: outward
    const t0 = topRing[j], t1 = topRing[(j + 1) % m], b0 = nTop + j, b1 = nTop + ((j + 1) % m);
    idx.push(t0, b0, b1, t0, b1, t1);
  }
  const btris = earClip(baseRing);
  for (const [a, b, c] of btris) { if (ccw(a, b, c, baseRing)) idx.push(nTop + a, nTop + c, nTop + b); else idx.push(nTop + a, nTop + b, nTop + c); } // base: clockwise from above = facing down
  // #4834 — walls that lean in over the roof (narrowing, or a sheet's up-dip wall) can pass under a valley inside the outline: refused
  if ((sheet || (cot && sign < 0)) && roofUnderWall(positions, nTop, idx.slice(wallFrom, wallFrom + 6 * m), step)) throw new Error(tr("The ground inside this outline dips under its walls: use steeper walls."));
  const indices = Uint32Array.from(idx);
  const offs = base.map((q, i) => Math.hypot(q[0] - r[i][0], q[1] - r[i][1]) * sign);
  // TASKS.csv #939 — the wall dip actually built at each outline point (atan(height / horizontal move)): the simplified
  // or centroid-shrunk base can make it differ from the dip asked for, and the caller says so
  let dMin = 90, dMax = 0;
  r.forEach((p, i) => { const mv = Math.hypot(base[i][0] - p[0], base[i][1] - p[1]), h = topZ[i] - baseZ; const d = mv > 1e-6 ? (Math.atan(h / mv) * 180) / Math.PI : 90; dMin = Math.min(dMin, d); dMax = Math.max(dMax, d); });
  // #2642 — a sheet's thickness: its map width across the dip (the median chord along the dip direction, so an outline oblique to the
  // readings' strike is not measured end to end) x sin(dip), on level ground
  let sheetThicknessM = null, sheetWidthM = null;
  if (sheet) { sheetWidthM = chordWidth(r, sheet.dipDir); sheetThicknessM = sheetWidthM * Math.sin((sheet.dip * Math.PI) / 180); }
  return { sheetThicknessM, sheetWidthM, filledTop, topPoints: m /* #2569; #4843 — every outline point of the cap */, filledInside, insidePoints: nTop - m /* #4843 */, positions, indices, topZ: [roofMin, arrMax(roofZ)] /* #4834 — the roof as built */, baseZ, wallOffsetM: [arrMin(offs), arrMax(offs)], planAreaM2: area2(r), baseCorners: simplifiedTo, corners: nc, pinchedAtM, wallDipDeg: [dMin, dMax] };
}
