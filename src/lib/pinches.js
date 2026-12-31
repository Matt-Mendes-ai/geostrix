// TASKS.csv #6124 / #6127 (Codex, solids 2 and 5) — a closed solid that touches itself along an edge or at a corner: there the edge had four faces, or one vertex two
// separate fans, and other programs refuse such a solid. Each side of the touch gets vertices of its own at the same place, so every edge has two faces and every
// vertex one fan. No corner moves: the shape and its volume are the same. Pure.

// Which faces belong together at an edge of four uses: the two with the solid between them. Seen along the edge, a face that runs it a -> b has the solid on its
// side of falling angle, so its partner is the next face below it that runs b -> a.
function pairsAt(P, I, uses) {
  const [first] = uses, end = (k) => I[k % 3 === 2 ? k - 2 : k + 1], a = Math.min(I[first], end(first)), b = Math.max(I[first], end(first)), at = (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  const A = at(a), u = at(b).map((x, c) => x - A[c]), L = Math.hypot(...u);
  if (!(L > 0)) return null;
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], U = u.map((x) => x / L);
  let e1 = null, e2 = null;
  const faces = uses.map((k) => {
    const w = at(I[3 * ((k / 3) | 0) + ((k % 3) + 2) % 3]).map((x, c) => x - A[c]), d = dot(w, U), p = w.map((x, c) => x - d * U[c]);
    if (!e1) { const l = Math.hypot(...p); e1 = p.map((x) => x / l); e2 = cross(U, e1); }
    return { k, up: I[k] === a, angle: Math.atan2(dot(p, e2), dot(p, e1)) };
  });
  if (!faces.every((f) => Number.isFinite(f.angle))) return null;
  faces.sort((p, q) => q.angle - p.angle); // falling
  const n = faces.length, turn = 2 * Math.PI;
  for (let i = 0; i < n; i++) { const d = (faces[i].angle - faces[(i + 1) % n].angle + turn) % turn; if (d < 1e-7 || d > turn - 1e-7 || faces[i].up === faces[(i + 1) % n].up) return null; } // two faces in one place, or not solid and air by turns
  const start = faces.findIndex((f) => f.up);
  return Array.from({ length: n / 2 }, (_, i) => [faces[(start + 2 * i) % n].k, faces[(start + 2 * i + 1) % n].k]);
}

// mesh: { positions, indices }, closed and wound one way -> the same object when nothing is pinched, or cannot be told apart; else { ...mesh, positions, indices, split:
// how many vertices were added }. The vertices there were keep their numbers.
export function splitPinches(mesh) {
  const P = mesh.positions, I = mesh.indices, nK = I.length - (I.length % 3), end = (k) => I[k % 3 === 2 ? k - 2 : k + 1];
  const edges = new Map();
  for (let k = 0; k < nK; k++) { const a = I[k], b = end(k), e = a < b ? a * 4294967296 + b : b * 4294967296 + a, l = edges.get(e); if (l) l.push(k); else edges.set(e, [k]); }
  // the corners (3 per triangle) that are one vertex: joined across every pair of faces that share an edge
  const up = Int32Array.from({ length: nK }, (_, i) => i), find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; }, join = (x, y) => { up[find(x)] = find(y); };
  const next = (k) => (k % 3 === 2 ? k - 2 : k + 1), touching = [];
  for (const uses of edges.values()) {
    if (uses.length === 2 && I[uses[0]] === end(uses[1])) { join(uses[0], next(uses[1])); join(next(uses[0]), uses[1]); continue; }
    const pairs = uses.length > 2 && uses.length % 2 === 0 ? pairsAt(P, I, uses) : null;
    if (!pairs) return mesh;
    for (const [p, q] of pairs) { join(p, next(q)); join(next(p), q); }
    touching.push(pairs);
  }
  const nV = P.length / 3, idOf = new Map(), first = new Uint8Array(nV), extra = [], out = new Uint32Array(nK);
  for (let k = 0; k < nK; k++) {
    const r = find(k), v = I[k]; let id = idOf.get(r);
    if (id === undefined) { if (first[v]) { id = nV + extra.length; extra.push([P[3 * v], P[3 * v + 1], P[3 * v + 2]]); } else { first[v] = 1; id = v; } idOf.set(r, id); }
    out[k] = id;
  }
  // an edge whose faces still end at the same two vertices (the solid closes round both ends of the touch): all pairs but the first go through a middle of their own
  const parts = new Map(), more = [];
  const through = (k, a, b, m) => {
    const t = (k / 3) | 0; let list = parts.get(t);
    if (!list) parts.set(t, (list = [[out[3 * t], out[3 * t + 1], out[3 * t + 2]]]));
    const i = list.findIndex((f) => [0, 1, 2].some((c) => f[c] === a && f[(c + 1) % 3] === b)), f = list[i], c = [0, 1, 2].find((x) => f[x] === a && f[(x + 1) % 3] === b), o = f[(c + 2) % 3];
    list.splice(i, 1, [a, m, o], [m, b, o]);
  };
  for (const pairs of touching) {
    const taken = new Set();
    for (const [p, q] of pairs) {
      const a = out[p], b = out[next(p)], key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!taken.has(key)) { taken.add(key); continue; }
      const m = nV + extra.length, va = I[p], vb = I[next(p)];
      extra.push([0, 1, 2].map((c) => (P[3 * va + c] + P[3 * vb + c]) / 2));
      through(p, a, b, m); through(q, b, a, m);
    }
  }
  if (!extra.length) return mesh;
  for (const [t, list] of parts) { list[0].forEach((v, c) => { out[3 * t + c] = v; }); more.push(...list.slice(1)); }
  const Kind = P.constructor, positions = new Kind(P.length + 3 * extra.length), indices = new Uint32Array(nK + 3 * more.length);
  positions.set(P); positions.set(extra.flat(), P.length); indices.set(out); indices.set(more.flat(), nK);
  return { ...mesh, positions, indices, split: extra.length };
}
