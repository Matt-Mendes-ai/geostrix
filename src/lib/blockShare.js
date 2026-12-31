// TASKS.csv #6120 (Codex, metal 2) — the volume of a closed solid inside a block, exactly. Eight points per block were tested before: a 1 m slab at 4.5 to 5.5 m of a
// 10 m block lay between them and counted nothing, one at 2 to 3 m took four of them and counted half the block.
//
// Over a block's plan area, the length of a vertical line that is inside the solid and below a level h is the sum over the faces it meets of min(z, h), plus for a
// face that looks up and minus for one that looks down. So the solid's volume below h in that column, G(h), is the sum over the triangles, cut to the column, of the
// integral of min(z, h), and the volume in a block or a layer of it is G(top) - G(bottom). No sampling and no new mesh. Pure.
import { isMeshClosed, withoutCopies } from "./meshQuery.js";
import { orientedShells } from "./shellWinding.js";

// corners at the same place (to 0.1 mm) made one: a CAD soup repeats them per face
function welded(P, I) {
  const ids = new Map(), at = new Int32Array(P.length / 3);
  for (let v = 0; v < at.length; v++) { const k = `${Math.round((P[3 * v] - P[0]) * 1e4)},${Math.round((P[3 * v + 1] - P[1]) * 1e4)},${Math.round((P[3 * v + 2] - P[2]) * 1e4)}`; let id = ids.get(k); if (id === undefined) ids.set(k, (id = v)); at[v] = id; }
  const out = [];
  for (let t = 0; t + 2 < I.length; t += 3) { const [a, b, c] = [at[I[t]], at[I[t + 1]], at[I[t + 2]]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return Uint32Array.from(out);
}

// the part of a polygon [[x, y, z]] where axis c is at least (s = 1) or at most (s = -1) d
function cut(poly, c, d, s) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = s * (a[c] - d), db = s * (b[c] - d);
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); out.push([0, 1, 2].map((k) => (k === c ? d : a[k] + f * (b[k] - a[k])))); }
  }
  return out;
}
// its plan area and the integral of z over it -> [area, integral]
function planOf(poly) {
  let A = 0, Z = 0;
  for (let i = 1; i + 1 < poly.length; i++) {
    const [p, q, r] = [poly[0], poly[i], poly[i + 1]], a = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    A += a; Z += (a * (p[2] + q[2] + r[2])) / 3;
  }
  return [A, Z];
}

// -> (cell, layers) => the solid's volume in each of `layers` equal layers of the block, bottom to top; or null when the mesh does not enclose a volume
// (open, or faces that cannot agree on a side). cell0: a block, for the size of the search squares.
export function solidInBlocks(positions, indices, cell0) {
  let I = withoutCopies(positions, indices); // #4634
  if (!isMeshClosed(positions, I).closed) { I = welded(positions, I); if (!I.length || !isMeshClosed(positions, I).closed) return null; }
  const o = orientedShells({ positions, indices: I });
  if (!o) return null;
  I = o.indices;
  const O = [positions[0], positions[1], positions[2]], tris = [], lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; // from the first corner: UTM coordinates would eat the precision
  for (let t = 0; t + 2 < I.length; t += 3) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((c) => positions[3 * I[t + k] + c] - O[c])), up = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
    if (!up) continue; // an upright face adds nothing
    const b = [0, 1].map((c) => [Math.min(p[0][c], p[1][c], p[2][c]), Math.max(p[0][c], p[1][c], p[2][c])]);
    for (const c of [0, 1]) { lo[c] = Math.min(lo[c], b[c][0]); hi[c] = Math.max(hi[c], b[c][1]); }
    tris.push({ p, b, s: up > 0 ? 1 : -1 });
  }
  let sx = cell0?.dx || hi[0] - lo[0], sy = cell0?.dy || hi[1] - lo[1];
  while (((hi[0] - lo[0]) / sx) * ((hi[1] - lo[1]) / sy) > 1e6) { sx *= 2; sy *= 2; }
  const nx = Math.floor((hi[0] - lo[0]) / sx) + 1, col = (x) => Math.floor((x - lo[0]) / sx), row = (y) => Math.floor((y - lo[1]) / sy), bins = new Map();
  tris.forEach((t, k) => { for (let i = col(t.b[0][0]); i <= col(t.b[0][1]); i++) for (let j = row(t.b[1][0]); j <= row(t.b[1][1]); j++) { const b = bins.get(j * nx + i); if (b) b.push(k); else bins.set(j * nx + i, [k]); } });
  const columns = new Map(), seen = new Int32Array(tris.length).fill(-1);
  const columnOf = (x0, x1, y0, y1) => {
    const key = `${x0}|${x1}|${y0}|${y1}`; let c = columns.get(key);
    if (c) return c;
    c = { faces: [], at: new Map() };
    const stamp = columns.size;
    for (let i = Math.max(0, col(x0)); i <= Math.min(nx - 1, col(x1)); i++) for (let j = row(y0); j <= row(y1); j++) for (const k of bins.get(j * nx + i) || []) {
      if (seen[k] === stamp) continue; seen[k] = stamp;
      const { p, b, s } = tris[k];
      if (b[0][0] >= x1 || b[0][1] <= x0 || b[1][0] >= y1 || b[1][1] <= y0) continue;
      let poly = p;
      if (b[0][0] < x0) poly = cut(poly, 0, x0, 1); if (b[0][1] > x1) poly = cut(poly, 0, x1, -1);
      if (b[1][0] < y0) poly = cut(poly, 1, y0, 1); if (b[1][1] > y1) poly = cut(poly, 1, y1, -1);
      if (poly.length < 3) continue;
      const [A, Z] = planOf(poly); if (!(A > 0)) continue;
      let z0 = Infinity, z1 = -Infinity; for (const v of poly) { if (v[2] < z0) z0 = v[2]; if (v[2] > z1) z1 = v[2]; }
      c.faces.push({ poly, s, A, Z, z0, z1 });
    }
    columns.set(key, c);
    return c;
  };
  const below = (c, h) => { // G(h)
    let g = c.at.get(h);
    if (g !== undefined) return g;
    g = 0;
    for (const f of c.faces) {
      if (f.z1 <= h) g += f.s * f.Z; else if (f.z0 >= h) g += f.s * f.A * h;
      else { const [A, Z] = planOf(cut(f.poly, 2, h, 1)); g += f.s * (f.Z - (Z - A * h)); }
    }
    c.at.set(h, g);
    return g;
  };
  return (cell, layers = 1) => {
    const x = cell.x - O[0], y = cell.y - O[1], z0 = cell.z - O[2] - cell.dz / 2, c = columnOf(x - cell.dx / 2, x + cell.dx / 2, y - cell.dy / 2, y + cell.dy / 2);
    if (!c.faces.length) return new Array(layers).fill(0);
    const g = Array.from({ length: layers + 1 }, (_, l) => below(c, z0 + (l * cell.dz) / layers));
    return Array.from({ length: layers }, (_, l) => g[l + 1] - g[l]);
  };
}
