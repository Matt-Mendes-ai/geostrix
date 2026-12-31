// TASKS.csv #6123 (Codex, solids 1) — a closed mesh with every shell facing the way its nesting asks: outward for a body, inward for a cavity in it, outward again
// for an island in the cavity. A 10 m cube with a 5 m cavity whose two shells both faced out cut to 1,125 m3 in Solid tools, where the viewer
// (volumetrics.js, which counts by nesting) says 875. Pure: the mesh given is not changed.
import { buildMeshQuery, isPointInsideMesh } from "./meshQuery.js";

const turned = (indices, flip) => { const out = Uint32Array.from(indices); for (let t = 0; t < flip.length; t++) if (flip[t]) { out[3 * t + 1] = indices[3 * t + 2]; out[3 * t + 2] = indices[3 * t + 1]; } return out; };

// the shells: triangles joined across edges of two uses, each turned to agree with its neighbours -> { shells: [[triangle]], flip } | null when they
// cannot agree, or a shell is not closed by itself
function shellsOf(I, nT) {
  const at = new Map(), nbr = new Int32Array(3 * nT).fill(-1), key = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  for (let k = 0; k < 3 * nT; k++) { const e = key(I[k], I[k % 3 === 2 ? k - 2 : k + 1]), o = at.get(e); if (o) o.push(k); else at.set(e, [k]); }
  const many = [];
  for (const u of at.values()) { if (u.length === 2) { nbr[u[0]] = u[1]; nbr[u[1]] = u[0]; } else many.push(u); }
  const flip = new Int8Array(nT).fill(-1), of = new Int32Array(nT), shells = [], end = (k) => I[k % 3 === 2 ? k - 2 : k + 1];
  for (let s = 0; s < nT; s++) {
    if (flip[s] >= 0) continue;
    const list = [s]; flip[s] = 0; of[s] = shells.length;
    for (let i = 0; i < list.length; i++) for (let e = 0; e < 3; e++) {
      const k = 3 * list[i] + e, n = nbr[k];
      if (n < 0) continue;
      const u = (n / 3) | 0, want = (I[k] === I[n] && end(k) === end(n)) !== !!flip[list[i]] ? 1 : 0; // run the same way: one of the two is turned
      if (flip[u] < 0) { flip[u] = want; of[u] = shells.length; list.push(u); } else if (flip[u] !== want) return null;
    }
    shells.push(list);
  }
  for (const u of many) { // an edge of four uses: each shell's own uses balance
    const bal = new Map();
    for (const k of u) { const t = (k / 3) | 0; bal.set(of[t], (bal.get(of[t]) || 0) + (I[k] < end(k) !== !!flip[t] ? 1 : -1)); }
    for (const b of bal.values()) if (b) return null;
  }
  return { shells, flip };
}

export const orientShells = (mesh) => orientedShells(mesh) || mesh;
// the same, or null when the mesh is open or its faces cannot agree on a side (then orientShells leaves it alone)
export function orientedShells(mesh) {
  const P = mesh.positions, I = mesh.indices, nT = (I.length / 3) | 0, s = shellsOf(I, nT);
  if (!s) return null;
  const boxes = s.shells.map((list) => {
    const b = { v6: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], in: 0 }, o = 3 * I[3 * list[0]];
    for (const t of list) {
      const [p, q, r] = [0, 1, 2].map((c) => 3 * I[3 * t + c]).map((v) => [0, 1, 2].map((c) => { const x = P[v + c]; if (x < b.lo[c]) b.lo[c] = x; if (x > b.hi[c]) b.hi[c] = x; return x - P[o + c]; }));
      b.v6 += (s.flip[t] ? -1 : 1) * (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]));
    }
    return b;
  });
  if (boxes.length > 1) {
    const byX = boxes.map((_, k) => k).sort((a, b) => boxes[a].lo[0] - boxes[b].lo[0] || boxes[b].hi[0] - boxes[a].hi[0]), query = new Map();
    let open = [];
    for (const a of byX) {
      const A = boxes[a], [i, j, k] = [0, 1, 2].map((c) => 3 * I[3 * s.shells[a][0] + c]), at = (c) => (P[i + c] + P[j + c] + P[k + c]) / 3, point = { x: at(0), y: at(1), z: at(2) };
      open = open.filter((b) => boxes[b].hi[0] >= A.lo[0]);
      for (const b of open) {
        const B = boxes[b], axes = [0, 1, 2]; // a box of the same size is a copy of the shell, not one inside it
        if (!axes.every((c) => A.lo[c] >= B.lo[c] && A.hi[c] <= B.hi[c]) || axes.every((c) => A.lo[c] === B.lo[c] && A.hi[c] === B.hi[c])) continue;
        if (!query.has(b)) query.set(b, buildMeshQuery(P, Uint32Array.from(s.shells[b].flatMap((t) => [I[3 * t], I[3 * t + 1], I[3 * t + 2]]))));
        if (isPointInsideMesh(query.get(b), point)) A.in++;
      }
      open.push(a);
    }
  }
  let any = false;
  s.shells.forEach((list, k) => { const turn = boxes[k].v6 < 0 !== (boxes[k].in % 2 === 1); for (const t of list) { if (turn) s.flip[t] ^= 1; if (s.flip[t]) any = true; } });
  return any ? { ...mesh, indices: turned(I, s.flip) } : mesh;
}
