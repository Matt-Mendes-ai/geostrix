// TASKS.csv #2650 (follow-up of #2438, with #2419; review #2325 WA uranium) — a flat-lying body is taken in panels (an open-cut strip, an
// in-situ recovery pattern), each judged by its grade-thickness (GT). #2419 (lib/accumulation.js) already estimates GT and thickness on a
// plan grid from the drillholes' intercepts; this cuts such a grid into square panels of the side given and keeps the panels whose mean GT
// reaches the GT cut-off. A block model gives the same kind of grid from its columns (blockModelGrid), so both routes share the panels.
// Every number is the user's: the panel side, the GT cut-off and the density. Pure.

// grid: { nx, ny, x0, y0, cell, gt: Float64Array, thickness: Float64Array } (accumulation.js planGrid's shape; NaN = not estimated)
// -> { panels: [{ i, j, x, y, nodes, area, gt, thick, tonnes, gtArea, ore }], totals: { panels, orePanels, area, tonnes, gtArea, grade, thick } } | null
export function gridPanels(grid, { panelM, gtCut, density } = {}) {
  if (!grid || !(panelM > 0) || !(gtCut >= 0) || !(density > 0)) return null;
  const c = grid.cell, A = c * c, by = new Map(), E = 1e-6;
  // a side so small that the panels could not be listed: nothing
  if ((grid.nx * c / panelM + 1) * (grid.ny * c / panelM + 1) > Math.max(250000, 4 * grid.nx * grid.ny)) return null;
  for (let j = 0; j < grid.ny; j++) for (let i = 0; i < grid.nx; i++) {
    const k = i + grid.nx * j, g = grid.gt[k];
    if (!Number.isFinite(g)) continue;
    const cover = grid.cover ? grid.cover[k] : 1, lx = i * c, ly = j * c; // from the grid's south-west edge
    // TASKS.csv #5034 — each panel takes the share of the cell it covers, not the whole cell by its centre
    for (let pj = Math.floor((ly + c * E) / panelM); pj * panelM < ly + c - c * E; pj++) {
      const wy = (Math.min(ly + c, (pj + 1) * panelM) - Math.max(ly, pj * panelM)) / c;
      for (let pi = Math.floor((lx + c * E) / panelM); pi * panelM < lx + c - c * E; pi++) {
        const w = wy * (Math.min(lx + c, (pi + 1) * panelM) - Math.max(lx, pi * panelM)) / c, key = `${pi},${pj}`;
        let p = by.get(key);
        if (!p) { p = { i: pi, j: pj, x: grid.x0 - c / 2 + (pi + 0.5) * panelM, y: grid.y0 - c / 2 + (pj + 0.5) * panelM, nodes: 0, area: 0, vol: 0, mass: 0, metalU: 0, gtArea: 0 }; by.set(key, p); }
        p.nodes += w; p.area += cover * A * w; p.vol += (grid.thickness[k] || 0) * A * w; p.gtArea += g * A * w; if (grid.mass) { p.mass += grid.mass[k] * A * w; p.metalU += grid.metal[k] * A * w; }
      }
    }
  }
  if (!by.size) return null;
  const panels = [...by.values()].map((p) => ({ i: p.i, j: p.j, x: p.x, y: p.y, nodes: p.nodes, area: p.area, gt: p.gtArea / p.area, thick: p.vol / p.area, tonnes: grid.mass ? p.mass : p.vol * density, metalU: p.metalU, gtArea: p.gtArea, ore: p.gtArea / p.area >= gtCut && p.vol > 0 }))
    .sort((a, b) => a.j - b.j || a.i - b.i);
  const ore = panels.filter((p) => p.ore), sum = (k) => ore.reduce((s, p) => s + p[k], 0);
  const area = sum("area"), tonnes = sum("tonnes"), gtArea = sum("gtArea"), vol = grid.mass ? ore.reduce((s, p) => s + p.thick * p.area, 0) : tonnes / density;
  return { panels, totals: { panels: panels.length, orePanels: ore.length, area, tonnes, gtArea, grade: grid.mass ? (tonnes > 0 ? sum("metalU") / tonnes : null) : vol > 0 ? gtArea / vol : null, thick: area > 0 ? vol / area : 0 } };
}

// a block model's columns as such a grid: per column, the thickness of the blocks at or above the grade cut-off (by their coverage) and
// their GT (grade x height); a column of the model with none is 0 (estimated, below the cut-off); outside the model, NaN.
// TASKS.csv #5033 — a block counts over its whole plan footprint. The columns are the largest square every footprint is made of, to the
// millimetre (10 x 20 m blocks: 10 m; a sub-blocked model: its smallest sub-block); off any usable lattice, the smallest block side, each
// block shared over the columns it overlaps. cover: the share of a column the model fills. -> grid | null
// density: TASKS.csv #5762 — t/m³ of a block with none of its own (lib/blockDensity.js); with it the grid carries each column's mass and metal per m² (mass, metal), so a panel's tonnes
// are its blocks' and its grade the tonnes'
export function blockModelGrid(cells, cutoff, { maxNodes = 4_000_000, density = null } = {}) {
  const ok = (cells || []).filter((c) => [c.x, c.y, c.z, c.dx, c.dy, c.dz, c.value].every(Number.isFinite) && c.dx > 0 && c.dy > 0 && c.dz > 0);
  if (!ok.length || !Number.isFinite(cutoff)) return null;
  let small = Infinity, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // the model's edges
  for (const c of ok) { small = Math.min(small, c.dx, c.dy); x0 = Math.min(x0, c.x - c.dx / 2); y0 = Math.min(y0, c.y - c.dy / 2); x1 = Math.max(x1, c.x + c.dx / 2); y1 = Math.max(y1, c.y + c.dy / 2); }
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  let mm = 0;
  for (const c of ok) for (const v of [c.dx, c.dy, c.x - c.dx / 2 - x0, c.y - c.dy / 2 - y0]) mm = gcd(mm, Math.round(v * 1000));
  const S = 1e-4; // of a column: a sliver this thin is rounding
  const count = (s) => [Math.max(1, Math.ceil((x1 - x0) / s - S)), Math.max(1, Math.ceil((y1 - y0) / s - S))];
  const fits = (s) => s > 0 && count(s)[0] * count(s)[1] <= maxNodes;
  const cell = fits(mm / 1000) ? mm / 1000 : small;
  if (!fits(cell)) return null;
  const [nx, ny] = count(cell);
  const gt = new Float64Array(nx * ny).fill(NaN), th = new Float64Array(nx * ny).fill(NaN), cover = new Float64Array(nx * ny), part = new Map(), mass = density > 0 ? new Float64Array(nx * ny) : null, metal = mass && new Float64Array(nx * ny);
  for (const c of ok) {
    const lx = (c.x - c.dx / 2 - x0) / cell, ly = (c.y - c.dy / 2 - y0) / cell, hx = lx + c.dx / cell, hy = ly + c.dy / cell;
    for (let j = Math.max(0, Math.floor(ly + S)); j < Math.min(ny, hy - S); j++) for (let i = Math.max(0, Math.floor(lx + S)); i < Math.min(nx, hx - S); i++) {
      let f = (Math.min(hx, i + 1) - Math.max(lx, i)) * (Math.min(hy, j + 1) - Math.max(ly, j));
      if (f > 1 - S) f = 1;
      const k = i + nx * j;
      if (!Number.isFinite(gt[k])) { gt[k] = 0; th[k] = 0; }
      if (f === 1) cover[k] = 1;
      else { const at = `${k}:${c.z}`, sum = (part.get(at) || 0) + f; part.set(at, sum); cover[k] = Math.max(cover[k], Math.min(1, sum)); } // blocks side by side add, stacked ones do not
      if (c.value >= cutoff) { const h = c.dz * (Number.isFinite(c.coverage) ? c.coverage : 1) * f; th[k] += h; gt[k] += c.value * h; if (mass) { const m = h * (c.density > 0 ? c.density : density); mass[k] += m; metal[k] += m * c.value; } }
    }
  }
  return { nx, ny, x0: x0 + cell / 2, y0: y0 + cell / 2, cell, gt, thickness: th, cover, ...(mass ? { mass, metal } : {}) };
}
