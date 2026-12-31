// TASKS.csv #5359 — a surface or closed solid trimmed at a distance IN PLAN from holes or from a line (a road, a tunnel).
// An open surface is cut on the distance itself (clipMesh, the triangles refined near the cut so it follows the outline, not the
// old triangles); a closed solid is intersected with (or cut by) a vertical prism on that outline, so it stays closed with a volume.
// Coordinates are world E, N, Z; the distance is in map units. Pure.
import { ShapeUtils, Vector2 } from "three";
import { clipMesh } from "./clipMesh.js";
import { solidBoolean, meshBounds } from "./solidBoolean.js";
import { isMeshClosed } from "./meshQuery.js";
import { meshVolume } from "./unitVolumes.js";
import { orientShells } from "./shellWinding.js";

const MAX_TRIANGLES = 600000;

// lines: [[[x, y], …]] (a hole's trace, or one polyline); a single point stays a point. Cut into pieces no longer than `step`, only those
// that can reach `box` ({x0, y0, x1, y1}); each line is first thinned to within step / 50 (a vertical hole is one point, a straight trace one segment).
export function segmentsOf(lines, step, box = null) {
  const out = [], tiny = step / 50;
  const thinned = (p) => {
    if (p.length < 3) return p;
    const keep = new Uint8Array(p.length), todo = [[0, p.length - 1]];
    keep[0] = keep[p.length - 1] = 1;
    while (todo.length) {
      const [a, b] = todo.pop(), s = [p[a][0], p[a][1], p[b][0], p[b][1]];
      let worst = -1, far = tiny;
      for (let i = a + 1; i < b; i++) { const v = toSegment(p[i][0], p[i][1], s); if (v > far) { far = v; worst = i; } }
      if (worst >= 0) { keep[worst] = 1; todo.push([a, worst], [worst, b]); }
    }
    return p.filter((_, i) => keep[i]);
  };
  const push = (ax, ay, bx, by) => {
    if (box && (Math.max(ax, bx) < box.x0 || Math.min(ax, bx) > box.x1 || Math.max(ay, by) < box.y0 || Math.min(ay, by) > box.y1)) return;
    out.push([ax, ay, bx, by]);
  };
  for (const line of lines || []) {
    const p = thinned((line || []).filter((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1])));
    if (!p.length) continue;
    let [ax, ay] = p[0], any = false;
    for (let i = 1; i < p.length; i++) {
      const [bx, by] = p[i], len = Math.hypot(bx - ax, by - ay);
      if (len < tiny) continue;
      const n = Math.max(1, Math.ceil(len / step));
      for (let k = 0; k < n; k++) push(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n);
      ax = bx; ay = by; any = true;
    }
    if (!any) push(ax, ay, ax, ay);
  }
  return out;
}

// a number per grid cell (map coordinates over a cell of a metre or more stay far inside 2^26 cells)
const cellKey = (i, j) => i * 134217728 + j;
const toSegment = (x, y, s) => {
  const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l2)) : 0;
  return Math.hypot(x - s[0] - t * dx, y - s[1] - t * dy);
};

// -> near(x, y, r, enough): the plan distance to the nearest segment when it is r or less, else Infinity; any distance below `enough` ends the
// search (the caller only asks whether it is that close). Segments are binned by `size`, searched ring by ring outwards.
export function distanceTo(segments, size) {
  const bins = new Map();
  for (const s of segments) {
    for (let i = Math.floor(Math.min(s[0], s[2]) / size); i <= Math.floor(Math.max(s[0], s[2]) / size); i++) {
      for (let j = Math.floor(Math.min(s[1], s[3]) / size); j <= Math.floor(Math.max(s[1], s[3]) / size); j++) {
        const k = cellKey(i, j), bin = bins.get(k);
        if (bin) bin.list.push(s); else bins.set(k, { i, j, list: [s] });
      }
    }
  }
  return (x, y, r, enough = -1) => {
    let best = Infinity;
    const look = (bin) => { if (bin) for (const s of bin.list) { const d = toSegment(x, y, s); if (d < best) { best = d; if (best < enough) return; } } };
    const ci = Math.floor(x / size), cj = Math.floor(y / size);
    for (let k = 0; (k - 1) * size <= Math.min(best, r) && !(best < enough); k++) {
      if (8 * k > bins.size) { // far from everything: the occupied bins are fewer than the ring's
        for (const bin of bins.values()) if (Math.max(Math.abs(bin.i - ci), Math.abs(bin.j - cj)) >= k && (Math.max(Math.abs(bin.i - ci), Math.abs(bin.j - cj)) - 1) * size <= Math.min(best, r)) look(bin);
        break;
      }
      if (!k) look(bins.get(cellKey(ci, cj)));
      else for (let t = -k; t < k; t++) { look(bins.get(cellKey(ci + t, cj - k))); look(bins.get(cellKey(ci + k, cj + t))); look(bins.get(cellKey(ci - t, cj + k))); look(bins.get(cellKey(ci - k, cj - t))); }
    }
    return best <= r ? best : Infinity;
  };
}

// the median distance from a point to its nearest neighbour (up to 500 of them asked), rounded to two figures: the distance the box opens with
export function typicalSpacing(points) {
  const p = (points || []).filter((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1]));
  const nearest = [], every = Math.max(1, Math.ceil(p.length / 500));
  for (let a = 0; a < p.length; a += every) {
    let best = Infinity;
    for (let b = 0; b < p.length; b++) {
      const d = (p[a][0] - p[b][0]) ** 2 + (p[a][1] - p[b][1]) ** 2;
      if (d > 0.25 && d < best) best = d; // holes collared together (a fan) are one place
    }
    if (best < Infinity) nearest.push(Math.sqrt(best));
  }
  if (!nearest.length) return null;
  nearest.sort((a, b) => a - b);
  return Number(nearest[Math.floor(nearest.length / 2)].toPrecision(2));
}

// Split the edges near the outline until they are `maxEdge` long in plan. Whether an edge is split depends on the edge alone, so both its
// triangles agree and no crack opens. -> { verts, faces, capped }
// box {x0, y0, x1, y1}: the segments' extent, so an edge nowhere near is passed over without a search
export function refineNear(positions, indices, near, d, maxEdge, box = null) {
  const verts = [];
  for (let i = 0; i < positions.length; i += 3) verts.push({ x: positions[i], y: positions[i + 1], z: positions[i + 2] });
  let faces = [];
  for (let t = 0; t < indices.length; t += 3) faces.push([indices[t], indices[t + 1], indices[t + 2]]);
  for (let round = 0; round < 24; round++) {
    const mids = new Map();
    const mid = (a, b) => {
      const k = a < b ? cellKey(a, b) : cellKey(b, a);
      let m = mids.get(k);
      if (m !== undefined) return m;
      const A = verts[a], B = verts[b], len = Math.hypot(B.x - A.x, B.y - A.y);
      m = -1;
      const far = box && (Math.max(A.x, B.x) < box.x0 - d - len || Math.min(A.x, B.x) > box.x1 + d + len || Math.max(A.y, B.y) < box.y0 - d - len || Math.min(A.y, B.y) > box.y1 + d + len);
      if (len > maxEdge && !far) {
        const at = near((A.x + B.x) / 2, (A.y + B.y) / 2, d + len, d - len / 2); // below that the whole edge is inside
        // a distance changes no faster than the point moves: else there is no crossing on this edge
        if (at + len / 2 >= d && at - len / 2 <= d) { m = verts.length; verts.push({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2 }); }
      }
      mids.set(k, m);
      return m;
    };
    const next = [];
    let split = false;
    for (const f of faces) {
      const [a, b, c] = f, m = [mid(a, b), mid(b, c), mid(c, a)], n = (m[0] >= 0) + (m[1] >= 0) + (m[2] >= 0);
      if (!n) { next.push(f); continue; }
      split = true;
      if (n === 3) { next.push([a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], [m[0], m[1], m[2]]); continue; }
      // turned so the split edge (n 1) or the whole edge (n 2) is c -> a
      const r = n === 1 ? (m.findIndex((v) => v >= 0) + 1) % 3 : (m.findIndex((v) => v < 0) + 1) % 3;
      const [p, q, s] = [f[r], f[(r + 1) % 3], f[(r + 2) % 3]], pq = m[r], qs = m[(r + 1) % 3], sp = m[(r + 2) % 3]; // the mid points of p-q, q-s, s-p
      if (n === 1) next.push([p, q, sp], [sp, q, s]);
      else next.push([pq, q, qs], [p, pq, qs], [p, qs, s]);
    }
    faces = next;
    if (!split) return { verts, faces, capped: false };
    if (faces.length > MAX_TRIANGLES) return { verts, faces, capped: true };
  }
  return { verts, faces, capped: false };
}

function trimSurface(mesh, near, d, within) {
  const fine = refineNear(mesh.positions, mesh.indices, near, d, d / 3);
  const r = clipMesh(fine.verts, fine.faces, (p) => (near(p.x, p.y, d) <= d) !== within);
  if (!r.faces.length) return { ok: true, empty: true };
  if (!r.split && !r.removed) return { ok: true, unchanged: true };
  const used = new Map(), P = [], I = [];
  for (const f of r.faces) for (const k of f) { let id = used.get(k); if (id === undefined) { id = used.size; used.set(k, id); const v = r.verts[k]; P.push(v.x, v.y, v.z); } I.push(id); }
  return { ok: true, positions: Float64Array.from(P), indices: Uint32Array.from(I), solid: false, approximate: fine.capped };
}

// the outline of "within d" as closed loops, the inside on the left (outer loops anticlockwise, holes clockwise): marching squares on a
// sparse grid holding only the nodes near a segment
export function outlineLoops(segments, d, cell) {
  const value = new Map(), reach = d + 2 * cell;
  for (const s of segments) {
    for (let i = Math.floor((Math.min(s[0], s[2]) - reach) / cell); i <= Math.ceil((Math.max(s[0], s[2]) + reach) / cell); i++) {
      for (let j = Math.floor((Math.min(s[1], s[3]) - reach) / cell); j <= Math.ceil((Math.max(s[1], s[3]) + reach) / cell); j++) {
        const k = cellKey(i, j), v = toSegment(i * cell, j * cell, s), old = value.get(k);
        if (old === undefined || v < old.v) value.set(k, { i, j, v });
      }
    }
  }
  const at = (i, j) => value.get(cellKey(i, j))?.v ?? reach;
  const cells = new Map();
  for (const n of value.values()) if (n.v <= d) for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) cells.set(cellKey(n.i + a, n.j + b), [n.i + a, n.j + b]);
  const points = new Map(), nextOf = new Map();
  for (const [i, j] of cells.values()) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => at(a, b)), inside = v.map((x) => x <= d);
    const exits = [], entries = [];
    for (let e = 0; e < 4; e++) {
      const f = (e + 1) % 4;
      if (inside[e] === inside[f]) continue;
      const id = e % 2 ? `v${Math.min(c[e][0], c[f][0])},${Math.min(c[e][1], c[f][1])}` : `h${Math.min(c[e][0], c[f][0])},${Math.min(c[e][1], c[f][1])}`;
      if (!points.has(id)) {
        const t = Math.max(1e-3, Math.min(1 - 1e-3, (d - v[e]) / (v[f] - v[e])));
        points.set(id, [(c[e][0] + (c[f][0] - c[e][0]) * t) * cell, (c[e][1] + (c[f][1] - c[e][1]) * t) * cell]);
      }
      (inside[e] ? exits : entries).push({ e, id });
    }
    const middleIn = (v[0] + v[1] + v[2] + v[3]) / 4 <= d;
    for (const x of exits) {
      let best = null, turn = 9;
      for (const y of entries) { const k = middleIn ? (y.e - x.e + 4) % 4 : (x.e - y.e + 4) % 4; if (k < turn) { turn = k; best = y; } }
      nextOf.set(x.id, best.id);
    }
  }
  const loops = [], seen = new Set();
  for (const start of nextOf.keys()) {
    const loop = [];
    for (let id = start; id !== undefined && !seen.has(id); id = nextOf.get(id)) { seen.add(id); loop.push(points.get(id)); }
    const thin = simplify(loop, cell / 8);
    if (thin.length >= 3 && Math.abs(area(thin)) > (cell * cell) / 4) loops.push(thin);
  }
  return loops;
}
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
// Douglas-Peucker on a closed loop, cut at its first point and the point farthest from it
function simplify(loop, tol) {
  if (loop.length < 5) return loop;
  let far = 0, best = -1;
  for (let i = 1; i < loop.length; i++) { const v = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2; if (v > best) { best = v; far = i; } }
  const keep = new Set([0, far]), todo = [[0, far], [far, loop.length]];
  while (todo.length) {
    const [a, b] = todo.pop(), s = [...loop[a], ...loop[b % loop.length]];
    let worst = -1, out = tol;
    for (let i = a + 1; i < b; i++) { const v = toSegment(loop[i][0], loop[i][1], s); if (v > out) { out = v; worst = i; } }
    if (worst >= 0) { keep.add(worst); todo.push([a, worst], [worst, b]); }
  }
  return loop.filter((_, i) => keep.has(i));
}
const inLoop = ([x, y], p) => { let inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < p[j][0] + ((y - p[j][1]) / (p[i][1] - p[j][1])) * (p[i][0] - p[j][0])) inside = !inside; return inside; };

// the loops stood up as one closed mesh between z0 and z1: walls, and both caps triangulated with their holes
export function prismOf(loops, z0, z1) {
  const P = [], I = [];
  const outers = loops.filter((l) => area(l) > 0).map((l) => ({ l, a: area(l), holes: [] })).sort((a, b) => a.a - b.a);
  for (const h of loops.filter((l) => area(l) < 0)) outers.find((o) => inLoop(h[0], o.l))?.holes.push(h);
  for (const { l, holes } of outers) {
    const rings = [l, ...holes], all = rings.flat(), n = all.length, base = P.length / 3;
    for (const z of [z0, z1]) for (const [x, y] of all) P.push(x, y, z);
    let start = 0;
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = base + start + i, b = base + start + ((i + 1) % ring.length);
        I.push(a, b, b + n, a, b + n, a + n);
      }
      start += ring.length;
    }
    const v = (ring) => ring.map(([x, y]) => new Vector2(x - l[0][0], y - l[0][1]));
    for (const t of ShapeUtils.triangulateShape(v(l), holes.map(v))) {
      const [a, b, c] = t, up = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[b][1] - all[a][1]) * (all[c][0] - all[a][0]) > 0;
      const [i, j, k] = up ? [a, b, c] : [a, c, b];
      I.push(base + i + n, base + j + n, base + k + n, base + i, base + k, base + j);
    }
  }
  return I.length ? { positions: Float64Array.from(P), indices: Uint32Array.from(I) } : null;
}

// mesh: { positions, indices } (world). lines: [[[x, y], …]]. keep: "within" | "beyond".
// -> { ok: true, positions, indices, solid, volumeM3?, closed?, approximate? } | { ok: true, empty } | { ok: true, unchanged } | { ok: false, reason }
export function trimByDistance(given, lines, d, { keep = "within" } = {}) {
  if (!(d > 0) || !given?.indices?.length) return { ok: false, reason: "no-input" };
  const mesh = orientShells(given); // TASKS.csv #6123 — as solidBoolean, so the volume before and after are measured alike
  const within = keep !== "beyond", box = meshBounds(mesh.positions, 0), pad = d * 1.2;
  const segments = segmentsOf(lines, d, { x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad });
  if (!segments.length) return within ? { ok: true, empty: true } : { ok: true, unchanged: true };
  if (!isMeshClosed(mesh.positions, mesh.indices).closed) return trimSurface(mesh, distanceTo(segments, d), d, within);
  const loops = outlineLoops(segments, d, d / 8);
  const lift = Math.max(1, (box.z1 - box.z0) * 0.05), prism = prismOf(loops, box.z0 - lift, box.z1 + lift);
  if (!prism) return within ? { ok: true, empty: true } : { ok: true, unchanged: true };
  const r = solidBoolean(mesh, prism, within ? "intersection" : "difference");
  if (!r.ok) return { ok: false, reason: r.reason };
  if (r.empty) return { ok: true, empty: true };
  const before = Math.abs(meshVolume(mesh.positions, mesh.indices));
  if (Math.abs(r.volumeM3 - before) <= before * 1e-4) return { ok: true, unchanged: true };
  return { ok: true, positions: r.positions, indices: r.indices, volumeM3: r.volumeM3, closed: r.closed, solid: true };
}
