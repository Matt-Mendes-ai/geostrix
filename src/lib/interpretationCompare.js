// TASKS.csv #5302a (docs/model-interpretations.md §5; Matt's answers 2026-12-21: compare two at a time, one "they differ" colour with the units
// on hover) — two interpretations' solved unit blocks (interpretations.js unitBlockOf) on one grid. Pure; loaded by Compare, never at startup.
//
// The common grid is A's model box at the finer of the two cell sizes; a cell whose centre is above the terrain is left out (as the ensemble does,
// #1029). Units are matched by NAME, not by block code, so two strat orders over the same units compare correctly; a unit only one has is its own
// row / column. "No unit" (above every top, or outside B's box) is a row / column of its own ("" in the lists). A cell where both have no unit is
// left out of every sum.

export const NONE = "";
export const MAX_CELLS = 2_000_000; // 96³ is about 885,000: two at the slider's maximum still fit; a finer common grid is coarsened to this

// a, b: unitBlockOf(...) -> { dims, origin, cell }
export function commonGrid(a, b, maxCells = MAX_CELLS) {
  const ext = [0, 1, 2].map((k) => a.dims[k] * a.cell[k]);
  let cell = [0, 1, 2].map((k) => Math.min(a.cell[k], b.cell[k]));
  let dims = [0, 1, 2].map((k) => Math.max(1, Math.round(ext[k] / cell[k])));
  const n = dims[0] * dims[1] * dims[2];
  if (n > maxCells) { const f = Math.cbrt(n / maxCells); dims = dims.map((d) => Math.max(1, Math.floor(d / f))); }
  cell = [0, 1, 2].map((k) => ext[k] / dims[k]);
  return { dims, origin: { ...a.origin }, cell };
}

// the unit label of block u at a world point, or NONE outside its box / where it has no unit
export function labelAt(u, x, y, z) {
  const ix = Math.floor((x - u.origin.x) / u.cell[0]), iy = Math.floor((y - u.origin.y) / u.cell[1]), iz = Math.floor((z - u.origin.z) / u.cell[2]);
  if (ix < 0 || iy < 0 || iz < 0 || ix >= u.dims[0] || iy >= u.dims[1] || iz >= u.dims[2]) return NONE;
  const c = u.codes[(ix * u.dims[1] + iy) * u.dims[2] + iz];
  return c ? (u.units[c - 1] ?? NONE) : NONE;
}

// a, b: unitBlockOf results; groundAt(x, y): the terrain's elevation there (NaN / null where there is none), optional.
// -> { grid, names: unit names in order (A's, then B's own; NONE last), a, b: Uint16Array per common cell (index into names + 1; 0 left out),
//      m3: square volume table (rows A, columns B, in names' order), perUnit: [{ unit, a, b, diff }], totalM3, differM3, share, differ: Uint8Array }
export function compareBlocks(a, b, { groundAt = null, maxCells = MAX_CELLS } = {}) {
  const grid = commonGrid(a, b, maxCells), [nx, ny, nz] = grid.dims, [dx, dy, dz] = grid.cell, vol = dx * dy * dz;
  const names = [...a.units.filter((u) => u != null && u !== NONE)];
  for (const u of b.units) if (u != null && u !== NONE && !names.includes(u)) names.push(u);
  names.push(NONE);
  const idx = new Map(names.map((n, i) => [n, i])), none = idx.get(NONE), k = names.length;
  const n = nx * ny * nz, A = new Uint16Array(n), B = new Uint16Array(n), differ = new Uint8Array(n), counts = new Float64Array(k * k);
  for (let ix = 0; ix < nx; ix++) {
    const x = grid.origin.x + (ix + 0.5) * dx;
    for (let iy = 0; iy < ny; iy++) {
      const y = grid.origin.y + (iy + 0.5) * dy, g = groundAt ? groundAt(x, y) : null, top = Number.isFinite(g) ? g : Infinity;
      for (let iz = 0; iz < nz; iz++) {
        const z = grid.origin.z + (iz + 0.5) * dz;
        if (z > top) continue;
        const ia = idx.get(labelAt(a, x, y, z)), ib = idx.get(labelAt(b, x, y, z));
        if (ia === none && ib === none) continue;
        const c = (ix * ny + iy) * nz + iz;
        A[c] = ia + 1; B[c] = ib + 1; differ[c] = ia === ib ? 0 : 1;
        counts[ia * k + ib]++;
      }
    }
  }
  const m3 = names.map((_, i) => names.map((__, j) => counts[i * k + j] * vol));
  let totalM3 = 0, differM3 = 0;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { totalM3 += m3[i][j]; if (i !== j) differM3 += m3[i][j]; }
  const perUnit = names.filter((u) => u !== NONE).map((unit) => {
    const i = idx.get(unit), va = m3[i].reduce((t, v) => t + v, 0), vb = m3.reduce((t, row) => t + row[i], 0);
    return { unit, a: va, b: vb, diff: vb - va };
  });
  return { grid, names, a: A, b: B, m3, perUnit, totalM3, differM3, share: totalM3 ? differM3 / totalM3 : 0, differ };
}

// the table's largest off-diagonal entries, for the pane: [{ a, b, m3 }] (NONE for no unit), largest first
export function largestDifferences(r, count = 6) {
  const out = [];
  r.names.forEach((na, i) => r.names.forEach((nb, j) => { if (i !== j && r.m3[i][j] > 0) out.push({ a: na, b: nb, m3: r.m3[i][j] }); }));
  return out.sort((p, q) => q.m3 - p.m3).slice(0, count);
}

// the cells that differ as world boxes, for the Difference display: { centres: Float64Array (x, y, z world), size: [dx, dy, dz], a: [names],
// b: [names] } — names per cell, for the units on hover
export function differCells(r) {
  const [nx, ny, nz] = r.grid.dims, [dx, dy, dz] = r.grid.cell, o = r.grid.origin, xyz = [], na = [], nb = [];
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const c = (ix * ny + iy) * nz + iz;
    if (!r.differ[c]) continue;
    xyz.push(o.x + (ix + 0.5) * dx, o.y + (iy + 0.5) * dy, o.z + (iz + 0.5) * dz);
    na.push(r.names[r.a[c] - 1]); nb.push(r.names[r.b[c] - 1]);
  }
  return { centres: new Float64Array(xyz), size: [dx, dy, dz], a: na, b: nb };
}
