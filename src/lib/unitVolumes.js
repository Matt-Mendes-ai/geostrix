// TASKS.csv #517 — closed UNIT VOLUMES ("output volumes") from the implicit model's lithology block. The stack
// returned open contact sheets plus the block (a regular grid of unit ids, modelCheck.js); nothing turned a unit
// into a closed body, so a unit could not be exported as a solid, measured (volumetrics needs a watertight mesh) or
// used to restrict an estimate.
//
// The shell is the BOUNDARY OF THE UNIT'S CELLS: every face between a unit cell and a non-unit cell (or the model
// box) becomes two triangles, wound outward. It encloses exactly cells x cell volume — the model at its own cell
// size, blocky but true. A smooth marching-cubes shell was tried first and measured on the Harry VCL / DACT stack:
// within 0.2 % for the thick DACT, but 77 % too small for VCL, whose modelled cells form one-cell-thick patches that
// marching cubes on cell centres shrinks to small blobs — not acceptable for a number called "volume".
//
// Two cells that touch only along an edge or at a corner would share that edge / vertex between four faces (a
// non-manifold surface that volumetrics and isMeshClosed rightly call "not closed"). Vertices are therefore keyed by
// grid node AND by the face-connected group of unit cells around that node, so such cells get their own copies and
// every edge is shared by exactly two triangles.

// block: { extent: [xmin, xmax, ymin, ymax, zmin, zmax] (API frame), resolution: [nx, ny, nz], ids (x-major,
// z fastest), labels }. origin: API -> world. Returns { positions (world E, N, Z), indices, cells, cellVolume,
// blockVolume } or null when the unit has no cell.
export function unitShell(block, unitName, origin = { x: 0, y: 0, z: 0 }) {
  const [xmin, xmax, ymin, ymax, zmin, zmax] = block.extent;
  const [nx, ny, nz] = block.resolution;
  const dx = (xmax - xmin) / nx, dy = (ymax - ymin) / ny, dz = (zmax - zmin) / nz;
  const id = block.labels.indexOf(unitName) + 1;
  if (id < 1) return null;
  const isU = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && block.ids[i * ny * nz + j * nz + k] === id;

  // vertex at grid node (a, b, c) for the cell (i, j, k) touching it: one vertex per face-connected group of unit
  // cells around the node
  const groupCache = new Map();
  const groupOf = (a, b, c, i, j, k) => {
    const nodeKey = (a * (ny + 1) + b) * (nz + 1) + c;
    let g = groupCache.get(nodeKey);
    if (!g) {
      g = new Map(); // "di,dj,dk" -> group id
      const around = [];
      for (let di = 0; di < 2; di++) for (let dj = 0; dj < 2; dj++) for (let dk = 0; dk < 2; dk++) if (isU(a - 1 + di, b - 1 + dj, c - 1 + dk)) around.push([di, dj, dk]);
      let next = 0;
      for (const cell of around) {
        const ck = cell.join(",");
        if (g.has(ck)) continue;
        const q = [cell]; g.set(ck, next);
        while (q.length) {
          const [x, y, z] = q.pop();
          for (const o of around) {
            const ok = o.join(",");
            if (g.has(ok)) continue;
            if (Math.abs(o[0] - x) + Math.abs(o[1] - y) + Math.abs(o[2] - z) === 1) { g.set(ok, next); q.push(o); }
          }
        }
        next++;
      }
      groupCache.set(nodeKey, g);
    }
    return `${nodeKey}:${g.get(`${i - a + 1},${j - b + 1},${k - c + 1}`)}`;
  };

  const vIndex = new Map(), pos = [], idx = [];
  const vert = (a, b, c, i, j, k) => {
    const key = groupOf(a, b, c, i, j, k);
    let v = vIndex.get(key);
    if (v === undefined) {
      v = pos.length / 3; vIndex.set(key, v);
      pos.push(origin.x + xmin + a * dx, origin.y + ymin + b * dy, origin.z + zmin + c * dz);
    }
    return v;
  };
  const quad = (corners, i, j, k) => {
    const [p0, p1, p2, p3] = corners.map(([a, b, c]) => vert(a, b, c, i, j, k));
    idx.push(p0, p1, p2, p0, p2, p3);
  };
  let cells = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (!isU(i, j, k)) continue;
    cells++;
    // outward winding: +x face (y then z), +y face (z then x), +z face (x then y); minus faces reversed
    if (!isU(i + 1, j, k)) quad([[i + 1, j, k], [i + 1, j + 1, k], [i + 1, j + 1, k + 1], [i + 1, j, k + 1]], i, j, k);
    if (!isU(i - 1, j, k)) quad([[i, j, k], [i, j, k + 1], [i, j + 1, k + 1], [i, j + 1, k]], i, j, k);
    if (!isU(i, j + 1, k)) quad([[i, j + 1, k], [i, j + 1, k + 1], [i + 1, j + 1, k + 1], [i + 1, j + 1, k]], i, j, k);
    if (!isU(i, j - 1, k)) quad([[i, j, k], [i + 1, j, k], [i + 1, j, k + 1], [i, j, k + 1]], i, j, k);
    if (!isU(i, j, k + 1)) quad([[i, j, k + 1], [i + 1, j, k + 1], [i + 1, j + 1, k + 1], [i, j + 1, k + 1]], i, j, k);
    if (!isU(i, j, k - 1)) quad([[i, j, k], [i, j + 1, k], [i + 1, j + 1, k], [i + 1, j, k]], i, j, k);
  }
  if (!cells) return null;
  const cellVolume = dx * dy * dz;
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), cells, cellVolume, blockVolume: cells * cellVolume };
}

// TASKS.csv #5231 — a layer-cake's unit is the slab between its gridded top and the next top down, so that is its closed volume: the block grid
// (10 m blocks by default) made a 1-2 m coal seam a run of strike-parallel strips with gaps, a staircase at VE 5-10x, and a seam thinning to
// nothing could not be seen. Roof on top k, floor on top k + 1 (the box floor under the last top), both cut at the ground and the model box.
// Each grid triangle with some thickness at a corner gives a roof and a floor triangle; a wall closes every edge with no such triangle beyond
// it. A node with no thickness is ONE vertex, roof and floor alike, so the slab thins to an edge where the unit pinches out (no wall there).
// Exact for the model: the volume is the space between the two piecewise-linear surfaces. Along a line where a unit thins to nothing inside
// it, that edge is used four times: closed (isMeshClosed, #2907).
// s: { nx, ny, xmin, ymax, cellX, cellY, tops: [Float32Array nx * ny per top, node (i, j) at j * nx + i], ground?: Float32Array, zmin, zmax }
// in the API frame; node (i, j) at x = xmin + (i + 0.5) cellX, y = ymax - (j + 0.5) cellY (layerCake.js). The cake holds each top at its edge
// nodes out to the box (gridAt), so the slab does too: a ring of nodes on the box edges with the edge nodes' values, and the slab fills the box
// as the blocks did (ending at the edge nodes lost half a cell a side: 28 % of a seam on an 8 x 6 grid). -> { positions (world), indices,
// nodes: the nodes with thickness } or null when the unit has none.
export function slabShell(s, k, origin = { x: 0, y: 0, z: 0 }, eps = 1e-3) {
  const { cellX, cellY, tops, ground, zmin, zmax } = s, T = tops[k], B = k + 1 < tops.length ? tops[k + 1] : null;
  if (!T) return null;
  const nx = s.nx + 2, ny = s.ny + 2, N = nx * ny; // with the ring on the box edges
  const src = new Int32Array(N); // the grid node each node takes its values from
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) src[j * nx + i] = Math.min(s.ny - 1, Math.max(0, j - 1)) * s.nx + Math.min(s.nx - 1, Math.max(0, i - 1));
  const at = (c, n, cell) => (c === 0 ? 0 : c === n - 1 ? (n - 2) * cell : (c - 0.5) * cell); // the ring at 0 and the box edge, nodes at cell centres
  const top = new Float64Array(N), base = new Float64Array(N), thick = new Uint8Array(N);
  let nodes = 0;
  for (let i = 0; i < N; i++) {
    const q = src[i];
    let a = Math.min(T[q], zmax), b = B ? B[q] : zmin;
    if (ground && Number.isFinite(ground[q])) a = Math.min(a, ground[q]);
    b = Math.max(Math.min(b, a), zmin);
    a = Math.max(a, b);
    top[i] = a; base[i] = b;
    if (Number.isFinite(a) && Number.isFinite(b) && a - b > eps) { thick[i] = 1; nodes++; }
  }
  if (!nodes) return null;
  const R = new Int32Array(N).fill(-1), F = new Int32Array(N).fill(-1), pos = [], idx = [];
  const X = (i) => origin.x + s.xmin + at(i % nx, nx, cellX), Y = (i) => origin.y + s.ymax - at(Math.floor(i / nx), ny, cellY);
  const roof = (i) => { if (R[i] < 0) { R[i] = pos.length / 3; pos.push(X(i), Y(i), origin.z + top[i]); if (!thick[i]) F[i] = R[i]; } return R[i]; };
  const floor = (i) => { if (!thick[i]) return roof(i); if (F[i] < 0) { F[i] = pos.length / 3; pos.push(X(i), Y(i), origin.z + base[i]); } return F[i]; };
  // the grid's triangles as the surfaces split it: (a, a + nx, a + 1) and (a + 1, a + nx, a + nx + 1), wound up (counter-clockwise from above)
  const C = (nx - 1) * (ny - 1), on = new Uint8Array(2 * C);
  const corners = (t) => { const c = t >> 1, a = Math.floor(c / (nx - 1)) * nx + (c % (nx - 1)); return t & 1 ? [a + 1, a + nx, a + nx + 1] : [a, a + nx, a + 1]; };
  for (let t = 0; t < 2 * C; t++) { const [p, q, r] = corners(t); if (thick[p] || thick[q] || thick[r]) on[t] = 1; }
  // the triangle across each edge: the diagonal inside the cell, the cell's sides shared with the neighbour cells
  const across = (t, e) => {
    const c = t >> 1, ci = c % (nx - 1), cj = Math.floor(c / (nx - 1)), up = t & 1;
    // lower triangle (a, a+nx, a+1): edges a->a+nx (west side), a+nx->a+1 (diagonal), a+1->a (north side)
    // upper triangle (a+1, a+nx, a+nx+1): edges a+1->a+nx (diagonal), a+nx->a+nx+1 (south side), a+nx+1->a+1 (east side)
    if (!up) { if (e === 1) return t + 1; if (e === 0) return ci > 0 ? 2 * (c - 1) + 1 : -1; return cj > 0 ? 2 * (c - (nx - 1)) + 1 : -1; }
    if (e === 0) return t - 1; if (e === 1) return cj < ny - 2 ? 2 * (c + (nx - 1)) : -1; return ci < nx - 2 ? 2 * (c + 1) : -1;
  };
  for (let t = 0; t < 2 * C; t++) {
    if (!on[t]) continue;
    const v = corners(t);
    idx.push(roof(v[0]), roof(v[1]), roof(v[2]));
    idx.push(floor(v[0]), floor(v[2]), floor(v[1]));
    for (let e = 0; e < 3; e++) {
      const o = across(t, e);
      if (o >= 0 && on[o]) continue;
      const u = v[e], w = v[(e + 1) % 3], ru = roof(u), rw = roof(w), fu = floor(u), fw = floor(w);
      // the roof runs u -> w here; the wall runs back w -> u along the roof, and u -> w along the floor
      if (fu !== ru) idx.push(rw, ru, fu);
      if (fw !== rw) idx.push(rw, fu, fw);
    }
  }
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), nodes };
}

// TASKS.csv #5231 — what a unit volume's record says about its shell: a block shell its block count (TASKS.csv #517), a slab that it is one (it
// has no blocks: the record read a block count and threw, and no volume was added). vol: the shell's meshVolume.
export function shellRecord(s, vol) {
  if (s.cells == null) return { slab: true, shellVolumeM3: Math.round(vol) };
  return { cells: s.cells, cellVolumeM3: +s.cellVolume.toFixed(3), cellsVolumeM3: Math.round(s.blockVolume), shellVolumeM3: Math.round(vol) };
}

// signed volume of a closed triangle mesh (divergence theorem), in the positions' units — for the tests and the notice
export function meshVolume(positions, indices) {
  let v6 = 0;
  // relative to the first vertex: UTM-sized coordinates (6,000,000 m) would otherwise eat the precision
  const rx = positions[0] || 0, ry = positions[1] || 0, rz = positions[2] || 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ax = positions[a] - rx, ay = positions[a + 1] - ry, az = positions[a + 2] - rz;
    const bx = positions[b] - rx, by = positions[b + 1] - ry, bz = positions[b + 2] - rz;
    const cx = positions[c] - rx, cy = positions[c + 1] - ry, cz = positions[c + 2] - rz;
    v6 += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v6 / 6;
}

// TASKS.csv #4264 — blockUnitStats is in blockUnitStats.js (the 3D View reads it at once; the shells and the volume above load on use)
export { blockUnitStats } from "./blockUnitStats.js";
