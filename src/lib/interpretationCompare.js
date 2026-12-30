// TASKS.csv #5302a (docs/model-interpretations.md §5; Matt's answers 2026-12-21: compare two at a time, one "they differ" colour with the units
// on hover) — two interpretations' solved unit blocks (interpretations.js unitBlockOf) on one grid. Pure; loaded by Compare, never at startup.
//
// TASKS.csv #6104 — the common grid is the ground BOTH model boxes cover, at the finer of the two cell sizes: the same grid, and so the same share,
// with A and B swapped (it was A's box: B's smaller box counted as "no unit", 50 % one way and 0 % the other). What only one box covers is not a
// difference in the geology: it is given beside the share (onlyA, onlyB), never in it.
// A cell whose centre is above the terrain is left out (as the ensemble does, #1029). Units are matched by NAME, not by block code, so two strat
// orders over the same units compare correctly; a unit only one has is its own row / column. "No unit" inside both boxes (above every top) is a row /
// column of its own ("" in the lists).
// Which places differ is the one rule of unitStates.js, the Deciding hole's too (#6105): both models say something there and both can not be true. A place
// where they differ or name the same unit is in the share; one that only one model names (the other was cut there, or has no such unit and says only "not
// mine") is not: its volume joins what that model alone covers. The rest is in no sum.

import { namedUnits, ownUnits, stateOf, unitsDiffer } from "./unitStates.js";

export const NONE = "";
export const MAX_CELLS = 2_000_000; // 96³ is about 885,000: two at the slider's maximum still fit; a finer common grid is coarsened to this

const AXES = ["x", "y", "z"], top = (u, k) => u.origin[AXES[k]] + u.dims[k] * u.cell[k];

// a, b: unitBlockOf(...) -> { dims, origin, cell }; dims are 0 where the two boxes share no ground
export function commonGrid(a, b, maxCells = MAX_CELLS) {
  const low = AXES.map((x) => Math.max(a.origin[x], b.origin[x])), origin = { x: low[0], y: low[1], z: low[2] };
  const ext = low.map((v, k) => Math.min(top(a, k), top(b, k)) - v);
  let cell = [0, 1, 2].map((k) => Math.min(a.cell[k], b.cell[k]));
  if (ext.some((v, k) => v < 1e-6 * cell[k])) return { dims: [0, 0, 0], origin, cell }; // apart, or side by side
  let dims = [0, 1, 2].map((k) => Math.max(1, Math.round(ext[k] / cell[k])));
  const n = dims[0] * dims[1] * dims[2];
  if (n > maxCells) { const f = Math.cbrt(n / maxCells); dims = dims.map((d) => Math.max(1, Math.floor(d / f))); }
  cell = [0, 1, 2].map((k) => ext[k] / dims[k]);
  return { dims, origin, cell };
}

// the volume of u's units below the terrain that lies outside the other's box, m³: each of u's own cells less its part inside that box
function onlyVolume(u, other, groundAt) {
  const units = namedUnits(u), [nx, ny, nz] = u.dims, vol = u.cell[0] * u.cell[1] * u.cell[2];
  const inside = [0, 1, 2].map((k) => Array.from({ length: u.dims[k] }, (_, i) => { // the part of row i, 0 to 1, in the other's box
    const lo = u.origin[AXES[k]] + i * u.cell[k], f = (Math.min(lo + u.cell[k], top(other, k)) - Math.max(lo, other.origin[AXES[k]])) / u.cell[k];
    return f > 1 - 1e-6 ? 1 : f < 1e-6 ? 0 : f;
  }));
  if (inside.every((rows) => rows.every((f) => f === 1))) return 0;
  let cells = 0;
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) {
    const fxy = inside[0][ix] * inside[1][iy], g = groundAt ? groundAt(u.origin.x + (ix + 0.5) * u.cell[0], u.origin.y + (iy + 0.5) * u.cell[1]) : null;
    for (let iz = 0; iz < nz; iz++) {
      if (Number.isFinite(g) && u.origin.z + (iz + 0.5) * u.cell[2] > g) break;
      const c = u.codes[(ix * ny + iy) * nz + iz];
      if (c && (units[c - 1] ?? NONE) !== NONE) cells += 1 - fxy * inside[2][iz];
    }
  }
  return cells * vol;
}

// the unit label of block u at a world point, or NONE outside its box / where it has no unit
export function labelAt(u, x, y, z) {
  const c = codeAt(u, x, y, z);
  return c ? (namedUnits(u)[c - 1] ?? NONE) : NONE; // the names the table has: a section's colours read this
}
function codeAt(u, x, y, z) {
  const ix = Math.floor((x - u.origin.x) / u.cell[0]), iy = Math.floor((y - u.origin.y) / u.cell[1]), iz = Math.floor((z - u.origin.z) / u.cell[2]);
  if (ix < 0 || iy < 0 || iz < 0 || ix >= u.dims[0] || iy >= u.dims[1] || iz >= u.dims[2]) return 0;
  return u.codes[(ix * u.dims[1] + iy) * u.dims[2] + iz];
}

// a, b: unitBlockOf results; groundAt(x, y): the terrain's elevation there (NaN / null where there is none), optional.
// -> { grid, names: unit names in order (A's, then B's own; NONE last), a, b: Uint16Array per common cell (index into names + 1; 0 left out),
//      m3: square volume table (rows A, columns B, in names' order), perUnit: [{ unit, a, b, diff }], totalM3, differM3, share, differ: Uint8Array,
//      onlyA, onlyB: m³ of units only that one names, in its own box or in both }. share: null where there is no ground both speak of
export function compareBlocks(a, b, { groundAt = null, maxCells = MAX_CELLS } = {}) {
  const grid = commonGrid(a, b, maxCells), [nx, ny, nz] = grid.dims, [dx, dy, dz] = grid.cell, vol = dx * dy * dz;
  const la = namedUnits(a), lb = namedUnits(b), ownA = ownUnits(a), ownB = ownUnits(b), names = [...new Set([...ownA, ...ownB, NONE])];
  const idx = new Map(names.map((n, i) => [n, i])), k = names.length;
  let aloneA = 0, aloneB = 0; // cells in both boxes that one model alone names
  const n = nx * ny * nz, A = new Uint16Array(n), B = new Uint16Array(n), differ = new Uint8Array(n), counts = new Float64Array(k * k);
  for (let ix = 0; ix < nx; ix++) {
    const x = grid.origin.x + (ix + 0.5) * dx;
    for (let iy = 0; iy < ny; iy++) {
      const y = grid.origin.y + (iy + 0.5) * dy, g = groundAt ? groundAt(x, y) : null, ground = Number.isFinite(g) ? g : Infinity;
      for (let iz = 0; iz < nz; iz++) {
        const z = grid.origin.z + (iz + 0.5) * dz;
        if (z > ground) continue;
        const sa = stateOf(la, codeAt(a, x, y, z)), sb = stateOf(lb, codeAt(b, x, y, z)), other = unitsDiffer(sa, sb, ownA, ownB);
        if (!other && (sa !== sb || !sa)) { if (sa) aloneA++; else if (sb) aloneB++; continue; }
        const ia = idx.get(sa), ib = idx.get(sb);
        const c = (ix * ny + iy) * nz + iz;
        A[c] = ia + 1; B[c] = ib + 1; differ[c] = other ? 1 : 0;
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
  return { grid, names, a: A, b: B, m3, perUnit, totalM3, differM3, share: totalM3 ? differM3 / totalM3 : null, differ, onlyA: aloneA * vol + onlyVolume(a, b, groundAt), onlyB: aloneB * vol + onlyVolume(b, a, groundAt) };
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
