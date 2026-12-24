// TASKS.csv #759 — modelled lithology on cross-sections: the implicit model's unit on a vertical grid down the section
// line, drawn behind the logged holes (geologists judge a model on sections first). Pure (no DOM): the run evaluates
// saved sections' grids exactly in the same GemPy solve (#756); any other section reads the last model's block.

// A vertical grid on the section line a -> b over elevations [z0, z1], at >= minSpacing metres and at most ~maxPts
// nodes. Nodes above the ground (groundAt(x, y) -> elevation or NaN) are left out: the model above the terrain is air.
// Row 0 is the TOP (highest z), matching image row order; i runs from a to b.
export function sectionGrid(a, b, z0, z1, { maxPts = 4000, minSpacing = 2, groundAt = null, at = null /* #3678: a bent line: l -> { x, y } */ } = {}) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(len > 0) || !(z1 > z0)) return null;
  const step = Math.max(minSpacing, Math.sqrt((len * (z1 - z0)) / maxPts));
  const nx = Math.max(1, Math.round(len / step)), ny = Math.max(1, Math.round((z1 - z0) / step));
  const dl = len / nx, dz = (z1 - z0) / ny;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  const nodes = [];
  for (let i = 0; i < nx; i++) {
    const l = (i + 0.5) * dl, { x, y } = at ? at(l) : { x: a.x + ux * l, y: a.y + uy * l };
    const g = groundAt ? groundAt(x, y) : NaN;
    for (let j = 0; j < ny; j++) {
      const z = z1 - (j + 0.5) * dz;
      if (Number.isFinite(g) && z > g) continue;
      nodes.push({ i, j, x, y, z });
    }
  }
  return { len, z0, z1, nx, ny, dl, dz, nodes };
}

// Which saved sections get an exact evaluation in a model run, within a total point budget: each point costs solve
// time (~0.45 ms, measured live on Harry: 16,000 points added 7 s to a 36 s run, so the budget is 8,000). Single
// sections first (a fence series can hold thousands), most recently saved first; returns them with the points each
// may use.
export function pickSections(sections, { maxSections = 4, perSection = 8000, total = 8000 } = {}) {
  const list = (sections || []).filter((s) => [s.ax, s.ay, s.bx, s.by].every(Number.isFinite) && Math.hypot(s.bx - s.ax, s.by - s.ay) > 0);
  const picked = [...list.filter((s) => !s.groupId).reverse(), ...list.filter((s) => s.groupId).reverse()].slice(0, maxSections);
  return { sections: picked, perSection: picked.length ? Math.min(perSection, Math.floor(total / picked.length)) : 0 };
}

// Same geometry as when the model was evaluated (a section moved since then needs a new run for exact units)
export const sameLine = (s, e) => ["ax", "ay", "bx", "by"].every((k) => Math.abs(Number(s[k]) - Number(e[k])) < 1e-6);

// Compact per-node unit storage: an index into `labels` (-1 = no unit / outside the model)
export function packUnits(units) {
  const labels = [], idx = new Map();
  const codes = Int16Array.from(units, (u) => {
    if (u == null) return -1;
    if (!idx.has(u)) { idx.set(u, labels.length); labels.push(u); }
    return idx.get(u);
  });
  return { labels, codes };
}
export const unpackUnits = ({ labels, codes }) => Array.from(codes, (c) => (c < 0 ? null : labels[c]));

// TASKS.csv #5525 — a layer-cake's units at the section's own nodes, from its unit tops (lb.slabs: tops on a grid, node (i, j) at
// xmin + (i + 0.5) cellX, ymax - (j + 0.5) cellY, read bilinearly), not from the block's cells: thin units were patches or missing.
// -> a function (x, y, z), the block's frame -> labels[1 + the tops above the point], null above the first top, undefined outside the model
export function slabUnitAt(s, block) {
  const [x0, x1, y0, y1, z0, z1] = block.extent, { nx, ny, tops } = s;
  return (x, y, z) => {
    if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) return undefined;
    const fx = Math.min(nx - 1, Math.max(0, (x - s.xmin) / s.cellX - 0.5)), fy = Math.min(ny - 1, Math.max(0, (s.ymax - y) / s.cellY - 0.5));
    const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(ny - 2, Math.floor(fy)), u = fx - i, v = fy - j, q = Math.max(0, j) * nx + Math.max(0, i);
    const at = (T) => (nx < 2 || ny < 2 ? T[Math.round(fy) * nx + Math.round(fx)] : (T[q] * (1 - u) + T[q + 1] * u) * (1 - v) + (T[q + nx] * (1 - u) + T[q + nx + 1] * u) * v);
    let k = 0;
    while (k < tops.length && at(tops[k]) > z) k++;
    return block.labels[k] ?? null; // labels[0] is null, but for a base run it is the cover itself (#1684)
  };
}

// RGBA pixels (nx * ny, row 0 top) for the grid: each node in its unit's colour, transparent where there is no unit
export function sectionPixels(grid, units, colorOf) {
  const px = new Uint8ClampedArray(grid.nx * grid.ny * 4);
  grid.nodes.forEach((n, k) => {
    const u = units[k];
    if (u == null) return;
    const [r, g, b] = cssRgb(colorOf(u)) || [128, 128, 128];
    const o = (n.j * grid.nx + n.i) * 4;
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
  });
  return px;
}

// TASKS.csv #5526 — a unit's colour as [r, g, b]: "#rgb" / "#rrggbb", or the "hsl(h, s%, l%)" lib/layers.js gives past its palette
export const cssRgb = (c) => {
  const m = /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(String(c || "").trim());
  if (m) {
    const h = +m[1], l = +m[3] / 100, a = (+m[2] / 100) * Math.min(l, 1 - l);
    return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
  }
  const x = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || "").trim());
  if (!x) return null;
  const v = parseInt(x[1].length === 3 ? x[1].replace(/./g, "$&$&") : x[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

// The block's horizontal and vertical cell size: finer sampling of the block than this adds nothing
export function blockSpacing(block) {
  const [x0, x1, y0, y1, z0, z1] = block.extent, [nx, ny, nz] = block.resolution;
  return { horizontal: Math.min((x1 - x0) / nx, (y1 - y0) / ny), vertical: (z1 - z0) / nz };
}

// The elevations worth drawing on a section: those of the hole traces within `corridor` of the line (points with
// x, y, z), padded by a quarter of their span (at least 25 m) and kept inside [zMin, zMax] (the model's box). With no
// hole near the line, the whole box. Saves solve points on the model's padding far below the drilling.
export function sectionZRange(points, a, b, corridor, zMin, zMax) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(len > 0)) return [zMin, zMax];
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  let lo = Infinity, hi = -Infinity;
  for (const p of points) {
    const dx = p.x - a.x, dy = p.y - a.y, l = dx * ux + dy * uy;
    if (l < 0 || l > len || Math.abs(-dx * uy + dy * ux) > corridor || !Number.isFinite(p.z)) continue;
    if (p.z < lo) lo = p.z;
    if (p.z > hi) hi = p.z;
  }
  if (!(hi >= lo)) return [zMin, zMax];
  const padM = Math.max(25, (hi - lo) / 4);
  const r = [Math.max(zMin, lo - padM), Math.min(zMax, hi + padM)];
  return r[1] > r[0] ? r : [zMin, zMax];
}
