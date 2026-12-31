// TASKS.csv #6126 (Codex, solids 4) — the points of one straight cut lie a ten-millionth of a metre off its line, so a cut solid keeps slivers that thin. Written to
// 4 decimals or drawn in 32 bits, those triangles have no area left. Here they are taken out while the mesh stays a closed solid: an edge shorter than `tol` is drawn
// together, and a triangle narrower than `tol` is cut anew with the neighbour on its long side. Pure.
import { meshVolume } from "./unitVolumes.js";

export const NARROW = 0.0001; // m: what a DXF, OBJ or TS file keeps. Not the millimetre strips: drawn together (5 mm), the corners of a flat cut moved off it, and a second
// cut along that face told its pieces apart wrongly (test/solidCoincide5889.test.mjs)

// mesh: { positions, indices }, closed. -> the same object when no triangle is that narrow, or when mending would not leave a closed solid of the same volume (to
// tol over its whole surface); else { positions, indices, mended: triangles taken out or cut anew }
export function mendFlat(mesh, tol = NARROW) {
  const P = mesh.positions, nT = (mesh.indices.length / 3) | 0, at = (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const shape = (f) => { // its normal (twice the area long), its sides (side k from corner k to the next) and its width across the longest
    const p = f.map(at), side = [0, 1, 2].map((k) => Math.hypot(...sub(p[(k + 1) % 3], p[k]))), n = cross(sub(p[1], p[0]), sub(p[2], p[0])), long = side.indexOf(Math.max(side[0], side[1], side[2]));
    return { n, side, long, width: side[long] > 0 ? Math.hypot(...n) / side[long] : 0 };
  };
  const F = [], narrow = [];
  let area2 = 0;
  for (let t = 0; t < nT; t++) { const f = [mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]], s = shape(f); F.push(f); area2 += Math.hypot(...s.n); if (s.width < tol) narrow.push(t); }
  if (!narrow.length) return mesh;
  const round = new Map(); // vertex -> its triangles
  const add = (t) => { for (const v of F[t]) { const l = round.get(v); if (l) l.add(t); else round.set(v, new Set([t])); } }, drop = (t) => { for (const v of F[t]) round.get(v).delete(t); };
  F.forEach((_, t) => add(t));
  const across = (a, b, not) => { let hit = -1; for (const t of round.get(a)) if (t !== not && F[t].includes(b)) { if (hit >= 0) return -1; hit = t; } return hit; };
  const ring = (v) => { const s = new Set(); for (const t of round.get(v)) for (const w of F[t]) if (w !== v) s.add(w); return s; };
  // a triangle that stays must keep facing its way, unless it was a sliver itself
  const faces = (before, after) => before.width < tol || (after.width > 0 && dot(before.n, after.n) > 0.5 * Math.hypot(...before.n) * Math.hypot(...after.n));
  let mended = 0;
  const pull = (keep, gone) => { // the edge keep-gone drawn together
    const a = ring(keep), shared = [...ring(gone)].filter((v) => a.has(v)), out = [...round.get(gone)];
    if (shared.length !== 2 || a.size + round.get(gone).size < 7) return false; // more in common than the edge's two triangles: the solid would close on itself there
    const moved = out.filter((t) => !F[t].includes(keep)), next = moved.map((t) => F[t].map((v) => (v === gone ? keep : v)));
    if (!moved.every((t, i) => faces(shape(F[t]), shape(next[i])))) return false;
    for (const t of out) drop(t);
    for (const t of out) if (F[t].includes(keep)) F[t] = null;
    moved.forEach((t, i) => { F[t] = next[i]; add(t); narrow.push(t); });
    return true;
  };
  const recut = (t, long) => { // its long side a-b, with the corner c beside it, given to the neighbour: b-a-d and a-b-c become a-d-c and d-b-c
    const [a, b, c] = [0, 1, 2].map((k) => F[t][(long + k) % 3]), u = across(a, b, t);
    if (u < 0) return false;
    const d = F[u].find((v) => v !== a && v !== b);
    if (d === c || ring(c).has(d)) return false;
    const one = [a, d, c], two = [d, b, c], was = shape(F[u]), s1 = shape(one), s2 = shape(two);
    if (!faces(was, s1) || !faces(was, s2) || Math.min(s1.width, s2.width) <= shape(F[t]).width) return false; // no gain: it would go round in circles
    drop(t); drop(u); F[t] = one; F[u] = two; add(t); add(u); narrow.push(t, u);
    return true;
  };
  for (let i = 0, most = 40 * narrow.length + 1000; i < narrow.length && i < most; i++) {
    const t = narrow[i], f = F[t];
    if (!f) continue;
    const s = shape(f);
    if (!(s.width < tol)) continue;
    const short = [0, 1, 2].filter((k) => s.side[k] < tol).sort((p, q) => s.side[p] - s.side[q]);
    if (short.some((k) => { const [v, w] = [f[k], f[(k + 1) % 3]].sort((p, q) => p - q); return pull(v, w) || pull(w, v); }) || recut(t, s.long)) mended++;
  }
  if (!mended) return mesh;
  const left = F.filter(Boolean), id = new Map(), positions = [], indices = new Uint32Array(3 * left.length), edges = new Map();
  left.forEach((f, t) => f.forEach((v, k) => { let n = id.get(v); if (n === undefined) { id.set(v, (n = positions.length / 3)); positions.push(...at(v)); } indices[3 * t + k] = n; const w = f[(k + 1) % 3], e = v < w ? `${v}|${w}` : `${w}|${v}`; edges.set(e, (edges.get(e) || 0) + 1); }));
  const out = { ...mesh, positions: Float64Array.from(positions), indices, mended };
  for (const n of edges.values()) if (n % 2) return mesh;
  return Math.abs(meshVolume(out.positions, indices) - meshVolume(P, mesh.indices)) <= (tol * area2) / 2 ? out : mesh;
}
