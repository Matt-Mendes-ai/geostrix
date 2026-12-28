// TASKS.csv #5395 — the 3D DC / IP inversion's octree as ONE regular block. Matt, 2026-12-22: "the inversions are really bad.
// A bunch of holes in the data." Only cells up to twice the smallest were drawn, and between and under the lines the mesh is
// coarser than that: a thin sheet with a wall under each line. Here the block covers the survey's area (the electrodes'
// outline plus one cell) from the ground to a flat bottom at the model depth, in one cell size: the mesh's finest (core x
// core x core / 2), or 2 x core and coarser where those would be more than the budget. Each value is interpolated from the
// mesh cells around it, so the 4 x and 8 x cells leave no steps. Pure.
import { MAX_CELLS } from "./voxel.js";

const electrodesOf = (request) => {
  const seen = new Map();
  for (const r of request.readings) for (const k of [0, 3, 6, 9]) if (r[k] != null) seen.set(`${r[k]}|${r[k + 1]}|${r[k + 2]}`, [r[k], r[k + 1], r[k + 2]]);
  return [...seen.values()];
};

// the convex outline of points in plan (Andrew's monotone chain); two points for a single straight line
export function outline(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
    return h.slice(0, -1);
  };
  return p.length < 3 ? p : [...half(p), ...half([...p].reverse())];
}

export function distanceToOutline(x, y, hull) {
  let inside = hull.length > 2, d = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], vx = b[0] - a[0], vy = b[1] - a[1];
    if (vx * (y - a[1]) - vy * (x - a[0]) < 0) inside = false; // counter-clockwise outline
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
    d = Math.min(d, Math.hypot(x - a[0] - t * vx, y - a[1] - t * vy));
  }
  return inside ? 0 : d;
}

// the ground at (x, y): the four nearest of the request's ground points (stations, terrain samples, electrodes), by 1 / d²
function groundAt(x, y, pts) {
  const near = []; // [d², z], nearest first
  for (const p of pts) {
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (near.length < 4 || d < near[3][0]) { near.push([d, p[2]]); near.sort((a, b) => a[0] - b[0]); if (near.length > 4) near.pop(); }
  }
  let w = 0, z = 0;
  for (const [d, v] of near) { const k = 1 / (d + 1e-6); w += k; z += k * v; }
  return z / w;
}

// The grid: cells of core (core / 2 high), else 2 core, coarser in half steps until the block fits the budget. Columns farther from every
// electrode than twice the model depth are left out (survey grids kilometres apart are not one block).
function grid(electrodes, ground, core, depth, maxCells) {
  const xs = electrodes.map((p) => p[0]), ys = electrodes.map((p) => p[1]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zLow = Infinity;
  for (let i = 0; i < xs.length; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); zLow = Math.min(zLow, electrodes[i][2]); }
  const hull = outline(electrodes), reach = Math.max(2 * depth, 10 * core);
  for (let k = 0.5; ; k += 0.5) {
    const dx = 2 * core * k, dz = core * k;
    const nx = Math.ceil((x1 - x0 + 2 * dx) / dx - 1e-9), ny = Math.ceil((y1 - y0 + 2 * dx) / dx - 1e-9);
    if (nx * ny > 4 * maxCells) continue;
    const gx0 = (x0 + x1 - nx * dx) / 2, gy0 = (y0 + y1 - ny * dx) / 2;
    const cols = [];
    let top = -Infinity;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = gx0 + (i + 0.5) * dx, y = gy0 + (j + 0.5) * dx;
      if (distanceToOutline(x, y, hull) > dx) continue;
      if (!electrodes.some((p) => Math.hypot(p[0] - x, p[1] - y) <= reach)) continue;
      const z = groundAt(x, y, ground);
      cols.push({ i, j, x, y, ground: z });
      top = Math.max(top, z);
    }
    if (!cols.length) return null;
    const nz = Math.max(1, Math.round((top - (zLow - depth)) / dz));
    let n = 0;
    for (const c of cols) { c.from = Math.max(0, Math.ceil((top - c.ground) / dz - 0.5 - 1e-6)); n += Math.max(0, nz - c.from); }
    if (n <= maxCells) return { dx, dz, nx, ny, nz, x0: gx0, y0: gy0, top, cols, count: n };
  }
}

// Each mesh cell spreads its value with weights falling linearly to zero one cell width from its centre: trilinear where the
// mesh is even, continuous where its size changes
function spread(cells, values, g) {
  const { nx, ny, nz, dx, dz, x0, y0, top } = g;
  const w = new Float64Array(nx * ny * nz), sums = values.map(() => new Float64Array(nx * ny * nz));
  const range = (lo, hi, n) => [Math.max(0, Math.floor(lo) + 1), Math.min(n - 1, Math.ceil(hi) - 1)];
  for (let c = 0; c < cells.x.length; c++) {
    const cx = (cells.x[c] - x0) / dx - 0.5, cy = (cells.y[c] - y0) / dx - 0.5, cz = (top - cells.z[c]) / dz - 0.5; // in cell indices
    const hx = cells.dx[c] / dx, hy = cells.dy[c] / dx, hz = cells.dz[c] / dz;
    const [i0, i1] = range(cx - hx, cx + hx, nx), [j0, j1] = range(cy - hy, cy + hy, ny), [k0, k1] = range(cz - hz, cz + hz, nz);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const f = (1 - Math.abs(i - cx) / hx) * (1 - Math.abs(j - cy) / hy) * (1 - Math.abs(k - cz) / hz);
      if (!(f > 0)) continue;
      const at = (i * ny + j) * nz + k;
      w[at] += f;
      for (let v = 0; v < values.length; v++) sums[v][at] += f * values[v][c];
    }
  }
  return { w, sums };
}

// -> { dx, dz, columns: [{ x, y, ground, cells: [{ z, support, values: { field: v } }] (top down) }] } | null
export function block3d(result, request, fields, { maxCells = MAX_CELLS } = {}) {
  const c = result.cells, names = fields.filter((f) => c[f]);
  const electrodes = electrodesOf(request);
  if (!names.length || !electrodes.length) return null;
  const core = Number(result.mesh?.core ?? request.mesh.core), depth = Number(result.mesh?.depth ?? request.mesh.depth);
  const g = grid(electrodes, [...electrodes, ...(request.topo || [])], core, depth, maxCells);
  if (!g) return null;
  const isLog = names.map((f) => f === "resistivity");
  const { w, sums } = spread(c, [...names.map((f, v) => (isLog[v] ? c[f].map(Math.log10) : c[f])), c.support, ...(c.supportIp ? [c.supportIp] : [])], g);
  const seen = (k, at) => +(sums[k][at] / w[at]).toFixed(4), n = names.length;
  const columns = [];
  for (const col of g.cols) {
    const cells = [];
    for (let k = col.from; k < g.nz; k++) {
      const at = (col.i * g.ny + col.j) * g.nz + k;
      if (!(w[at] > 0)) continue;
      const values = {};
      names.forEach((f, v) => { const m = sums[v][at] / w[at]; values[f] = +(isLog[v] ? 10 ** m : m).toPrecision(6); });
      cells.push({ z: +(g.top - (k + 0.5) * g.dz).toFixed(2), support: seen(n, at), ...(c.supportIp ? { supportIp: seen(n + 1, at) } : {}), values });
    }
    if (cells.length) columns.push({ i: col.i, j: col.j, x: +col.x.toFixed(2), y: +col.y.toFixed(2), ground: col.ground, cells });
  }
  return { dx: g.dx, dz: g.dz, columns };
}

// TASKS.csv #5863 — chargeability has a support of its own where some readings carry none (dcip3d.py)
const supportOf = (block, field) => (field === "chargeability" && block.columns[0]?.cells[0]?.supportIp != null ? (c) => c.supportIp : (c) => c.support);

// TASKS.csv #926 / #5395 — the depth of investigation, per column the bottom of the deepest cell whose support reaches the
// cut-off (so the support's wobble between electrodes punches no holes above it), then averaged twice with the neighbouring
// columns that have one, so its floor is smooth. Columns without one stay empty, a band under a line keeps its width, and only
// a hole enclosed on most sides is filled. -> the depth below ground to keep, per column.
export function investigationDepth(block, cutoff, field) {
  const own = supportOf(block, field), key = (i, j) => `${i}|${j}`;
  let depth = new Map();
  for (const col of block.columns) {
    let d = 0;
    for (const cell of col.cells) if (own(cell) >= cutoff) d = col.ground - (cell.z - block.dz / 2);
    depth.set(key(col.i, col.j), d);
  }
  for (let pass = 0; pass < 2; pass++) {
    const next = new Map();
    for (const col of block.columns) {
      let sum = 0, n = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const d = depth.get(key(col.i + a, col.j + b)); if (d > 0) { sum += d; n++; } }
      next.set(key(col.i, col.j), depth.get(key(col.i, col.j)) > 0 || n >= 6 ? sum / n : 0);
    }
    depth = next;
  }
  return block.columns.map((col) => depth.get(key(col.i, col.j)));
}

// The block's cells of one field as a block model holds them. depths (investigationDepth): the ones below are marked `unmeasured` (#5863)
export function blockCells(block, field, depths = null) {
  if (!block) return [];
  const own = supportOf(block, field), out = [];
  block.columns.forEach((col, n) => {
    for (const cell of col.cells) {
      if (!Number.isFinite(cell.values[field])) continue;
      out.push({ x: col.x, y: col.y, z: cell.z, dx: block.dx, dy: block.dx, dz: block.dz, value: cell.values[field], support: own(cell), ...(depths && col.ground - cell.z > depths[n] ? { unmeasured: true } : {}) });
    }
  });
  return out;
}
