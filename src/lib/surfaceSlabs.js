// TASKS.csv #5524 — the units of a GemPy model as slabs between its own surfaces, for "Add unit volumes" and the Model check. The lithology block is
// coarse (12 to 50 cells a side): a 2-25 m cover came out as 46 m slabs over a quarter of its area, dipping beds as 20 m steps. The surfaces of the
// same run are exact there, so each unit's volume is the space between its top and the next (unitVolumes.slabShell, as a layer-cake's, #5231).
//
// Pure. block: { extent, resolution, ids (x-major, z fastest; id 1 above the first top, id k + 2 under top k), labels ([above, top 0's unit, ...]) }, as
// solved, before any ground cut. surfaces: [{ name, vertices [[x, y, z]], faces }] in the block's frame, whole (before the near-contacts trim).
// ground: (x, y) -> z in that frame, or null. names: the surfaces' names, top 0 first, where the labels are not theirs (a cover's base: its unit is above it).
//
// The block says which unit is where, the surfaces say exactly how high: a surface is read at a node only where the block's own boundary lies within a cell
// of it (the 3 x 3 columns around), so a top that a younger surface cuts off, or that laps on to an older one, ends where the model ends it. Where no
// surface is found (a gap in the mesh, or its last half cell at the box side) the height is carried on from its neighbours, inside the same bounds.
// A model that is not one height per place (an overturned fold, a reverse fault) cannot be slabs: -> { why }, and the caller keeps the cells.
const known = (v) => !!v && v.every((c) => typeof c === "number" && Number.isFinite(c)); // GemPy's NaN arrives as null (#314)
export const SLAB_NODES = 100; // nodes along the longer side, at least the block's own

export function slabsFromSurfaces({ block, surfaces, ground = null, names = null, nodes = SLAB_NODES }) {
  const [xmin, xmax, ymin, ymax, zmin, zmax] = block.extent, [bx, by, bz] = block.resolution, n = block.labels.length - 1;
  if (n < 1 || !(xmax > xmin) || !(ymax > ymin) || !(zmax > zmin)) return { why: "empty" };
  const dz = (zmax - zmin) / bz, side = Math.max(xmax - xmin, ymax - ymin) / nodes;
  const nx = Math.max(bx, Math.ceil((xmax - xmin) / side)), ny = Math.max(by, Math.ceil((ymax - ymin) / side)), N = nx * ny;
  const cellX = (xmax - xmin) / nx, cellY = (ymax - ymin) / ny;
  // the block's boundary of each top per column: the cells under it, from the bottom up. One height per place: the ids never rise going up
  const under = Array.from({ length: n }, () => new Int32Array(bx * by));
  let turned = 0;
  for (let i = 0; i < bx; i++) for (let j = 0; j < by; j++) {
    const at = i * by * bz + j * bz; let bad = false;
    for (let k = 1; k < bz; k++) if (block.ids[at + k] > block.ids[at + k - 1]) { bad = true; break; }
    if (bad) turned++;
    for (let t = 0; t < n; t++) { let c = 0; while (c < bz && block.ids[at + c] >= t + 2) c++; under[t][i * by + j] = c; }
  }
  if (turned > 0.01 * bx * by) return { why: "folded" };
  const byName = new Map((surfaces || []).map((s) => [s.name, s])), tops = [];
  let several = 0;
  for (let t = 0; t < n; t++) {
    const T = new Float32Array(N).fill(NaN), lo = new Float32Array(N), hi = new Float32Array(N), own = new Float32Array(N), best = new Float32Array(N).fill(Infinity);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i, ci = Math.min(bx - 1, Math.floor(((i + 0.5) * bx) / nx)), cj = Math.min(by - 1, by - 1 - Math.floor(((j + 0.5) * by) / ny)); // rows run down from ymax, the block's up from ymin
      let a = bz, b = 0;
      for (let u = Math.max(0, ci - 1); u <= Math.min(bx - 1, ci + 1); u++) for (let v = Math.max(0, cj - 1); v <= Math.min(by - 1, cj + 1); v++) { const c = under[t][u * by + v]; if (c < a) a = c; if (c > b) b = c; }
      lo[q] = zmin + (a - 1) * dz; hi[q] = zmin + (b + 1) * dz; own[q] = under[t][ci * by + cj];
    }
    const s = byName.get(names ? names[t] : block.labels[t + 1]);
    if (s) for (const f of s.faces) { // each triangle at the nodes under or over it
      const A = s.vertices[f[0]], B = s.vertices[f[1]], C = s.vertices[f[2]]; if (!known(A) || !known(B) || !known(C)) continue;
      const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (!(Math.abs(det) > 1e-12)) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) - xmin) / cellX - 0.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(A[0], B[0], C[0]) - xmin) / cellX - 0.5));
      const j0 = Math.max(0, Math.ceil((ymax - Math.max(A[1], B[1], C[1])) / cellY - 0.5)), j1 = Math.min(ny - 1, Math.floor((ymax - Math.min(A[1], B[1], C[1])) / cellY - 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = xmin + (i + 0.5) * cellX, y = ymax - (j + 0.5) * cellY;
        const v = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / det, w = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det;
        if (v < -1e-9 || w < -1e-9 || v + w > 1 + 1e-9) continue;
        const q = j * nx + i, z = A[2] + v * (B[2] - A[2]) + w * (C[2] - A[2]); if (!(z >= lo[q] && z <= hi[q])) continue;
        if (T[q] === T[q] && Math.abs(T[q] - z) > 0.05 * dz) several++;
        const d = Math.abs(z - (zmin + own[q] * dz)); if (d < best[q]) { best[q] = d; T[q] = z; }
      }
    }
    // no surface at the node: near the mesh (its last half cell at the box side) carried on from it; farther, the unit's boundary is a younger top's (cut
    // off) or out of the box, or the mesh has a gap here
    const near = [], gap = []; for (let q = 0; q < N; q++) if (T[q] !== T[q]) near.push(q);
    for (const q of carryOn(T, near, nx, ny, lo, hi, own, zmin, dz, Math.ceil(1.5 * Math.max(nx / bx, ny / by)))) {
      const c = own[q], ci = Math.min(bx - 1, Math.floor((((q % nx) + 0.5) * bx) / nx)), cj = Math.min(by - 1, by - 1 - Math.floor(((Math.floor(q / nx) + 0.5) * by) / ny));
      if (t && under[t - 1][ci * by + cj] === c) T[q] = tops[t - 1][q];
      else if (c === 0) T[q] = zmin; else if (c === bz) T[q] = zmax; else gap.push(q);
    }
    carryOn(T, gap, nx, ny, lo, hi, own, zmin, dz);
    if (t) for (let q = 0; q < N; q++) if (T[q] > tops[t - 1][q]) T[q] = tops[t - 1][q]; // youngest first: never above the top over it
    tops.push(T);
  }
  if (several > 0.01 * N * n) return { why: "folded" };
  let G = null;
  if (ground) { G = new Float32Array(N); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const g = ground(xmin + (i + 0.5) * cellX, ymax - (j + 0.5) * cellY); G[j * nx + i] = Number.isFinite(g) ? g : NaN; } }
  return { slabs: { nx, ny, xmin, ymax, cellX, cellY, tops, zmin, zmax, from: "surfaces", ...(G ? { ground: G } : {}) } };
}

// the nodes with no height, from the known ones: straight on from two in a row (each of the four ways, the nearer the more), ring by ring
// at most `rings` of them -> the nodes still without one
function carryOn(T, gap, nx, ny, lo, hi, own, zmin, dz, rings = Infinity) {
  let left = gap;
  for (let r = 0; left.length && r < rings; r++) {
    const got = [], still = [];
    for (const q of left) {
      const i = q % nx, j = (q - i) / nx; let s = 0, m = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const i1 = i + a, j1 = j + b, i2 = i + 2 * a, j2 = j + 2 * b; if (i1 < 0 || j1 < 0 || i1 >= nx || j1 >= ny) continue;
        const z1 = T[j1 * nx + i1]; if (z1 !== z1) continue;
        const z2 = i2 >= 0 && j2 >= 0 && i2 < nx && j2 < ny ? T[j2 * nx + i2] : NaN; s += z2 === z2 ? 2 * z1 - z2 : z1; m++;
      }
      if (m) got.push([q, Math.min(hi[q], Math.max(lo[q], s / m))]); else still.push(q);
    }
    if (!got.length) { if (rings < Infinity) return left; for (const q of left) T[q] = zmin + own[q] * dz; return []; } // no surface at all: the block's own boundary
    for (const [q, z] of got) T[q] = z;
    left = still;
  }
  return left;
}
