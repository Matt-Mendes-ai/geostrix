// TASKS.csv #2438 (review #2325, WA uranium) — the ground Stope outlines checks its levels against: the terrain, else the surface between
// the collars (as the pit tools), never collars drilled from underground. Sampled on the block model's own column centres (padded so a
// stope leaning with a dip still finds the ground over it) and sent to the worker as a grid, read back with pitCeiling.js ceilingLookup.
// And the flat-body test: a level outline far wider in plan than the level is high is a slab of a flat body, not a stope. Pure.
import { collarGround, collarsLookUnderground } from "./pitShell.js";
import { terrainGroundAt } from "./viewer/geomath.js";
import { columnGrid } from "./stopeOutlines.js";

// -> { at(x, y) | null, source: "terrain" | "collars" | null, underground }
export function stopeGroundSource(terrain, collars, survey) { // survey: #4893 — holes that start upward with no collar dip
  if (terrain) return { at: (x, y) => terrainGroundAt(terrain, x, y), source: "terrain", underground: false };
  const ug = collarsLookUnderground(collars || [], survey);
  if (ug.underground) return { at: null, source: null, underground: true };
  const at = collarGround(collars || [], survey);
  return { at, source: at ? "collars" : null, underground: false };
}

// cells: the model's blocks; at(x, y) -> z. skin (m) and dipDeg: the run's, so the grid reaches as far as an outline can (#4891).
// -> { values: Float64Array, frame: { x0, y0, dx, dy, nx, ny } }, null, or { tooLarge: nodes } past the budget
export function groundGrid(cells, at, maxNodes = 4_000_000, { skin = 0, dipDeg = null } = {}) {
  if (!at || !cells?.length) return null;
  const fin = Number.isFinite, ok = cells.filter((c) => fin(c.x) && fin(c.y) && fin(c.z) && c.dx > 0 && c.dy > 0 && c.dz > 0);
  if (!ok.length) return null;
  const { dx, dy, x0, y0, nx: cx, ny: cy } = columnGrid(ok); // the outlines' own columns (#4888)
  let zLo = Infinity, zHi = -Infinity;
  for (const c of ok) { if (c.z - c.dz / 2 < zLo) zLo = c.z - c.dz / 2; if (c.z + c.dz / 2 > zHi) zHi = c.z + c.dz / 2; }
  // an outline reaches past the model by the skin (measured across a dipping body) and, leaning, by the dip over the model's height
  const dipping = dipDeg > 0 && dipDeg < 90, dip = ((dipping ? dipDeg : 90) * Math.PI) / 180;
  const reach = (dipping ? (zHi - zLo) / Math.tan(dip) : 0) + Math.max(0, skin) / Math.sin(dip);
  const pi = Math.ceil(reach / dx) + 1, pj = Math.ceil(reach / dy) + 1;
  const nx = cx + 2 * pi, ny = cy + 2 * pj, gx0 = x0 - pi * dx, gy0 = y0 - pj * dy;
  if (nx * ny > maxNodes) return { tooLarge: nx * ny }; // never cut to the footprint: what lies outside would pass unchecked
  const values = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const g = at(gx0 + i * dx, gy0 + j * dy); values[j * nx + i] = fin(g) ? g : NaN; }
  return { values, frame: { x0: gx0, y0: gy0, dx, dy, nx, ny } };
}

// the largest outline (by tonnes) and its plan size; flat when its shorter side passes `ratio` times the level height
// levels: stopeOutlines().levels. -> null or { a, b, h, tonnes, rl, flat }
export function flatBodyCheck(levels, levelH, ratio = 10) {
  let best = null;
  for (const l of levels || []) for (const s of l.stopes || []) if (!best || s.tonnes > best.s.tonnes) best = { s, l };
  if (!best || !best.s.outline?.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of best.s.outline) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const a = Math.max(x1 - x0, y1 - y0), b = Math.min(x1 - x0, y1 - y0), h = best.l.top - best.l.rl || levelH;
  // TASKS.csv #3317 (review Galore Creek) — a porphyry stock 700 m tall was called 'A flat-lying body' from one 25 m level's 500 x 500 m
  // outline, and offered seam panels. The body's height too: the levels that hold stopes, from the lowest floor to the highest top. Wide on a
  // level AND thin overall (its plan width more than 3 times that height) is flat; wide on a level over many levels is massive (a bulk-mining
  // question, pit or cave), and gets no seam panels.
  let lo = Infinity, hi = -Infinity, n = 0;
  for (const l of levels || []) if (l.stopes?.length) { n++; if (l.rl < lo) lo = l.rl; const t = Number.isFinite(l.top) ? l.top : l.rl + (levelH || 0); if (t > hi) hi = t; }
  const bodyH = Number.isFinite(hi - lo) ? hi - lo : h, wide = h > 0 && b > ratio * h;
  return { a, b, h, tonnes: best.s.tonnes, rl: best.l.rl, bodyH, levels: n, flat: wide && b > 3 * bodyH, massive: wide && !(b > 3 * bodyH) };
}

// TASKS.csv #2284 (review #2174, WA lode gold) — the mine's own levels, plain in the RLs of collars drilled from underground (84, 116, 145, 162 ...
// m): the collar RLs clustered within `tol` m, clusters of at least `min` holes. -> null or { levels: [rl], spacing (median gap), from (lowest) }
export function drillLevels(collars, { tol = 3, min = 3 } = {}) {
  const zs = (collars || []).map((c) => Number(c?.z)).filter(Number.isFinite).sort((a, b) => a - b);
  if (zs.length < min * 2) return null;
  const groups = [];
  let g = [zs[0]];
  for (let i = 1; i < zs.length; i++) { if (zs[i] - g[g.length - 1] <= tol) g.push(zs[i]); else { groups.push(g); g = [zs[i]]; } }
  groups.push(g);
  const levels = groups.filter((x) => x.length >= min).map((x) => x.reduce((a, b) => a + b, 0) / x.length);
  if (levels.length < 2) return null;
  const gaps = levels.slice(1).map((v, i) => v - levels[i]).sort((a, b) => a - b);
  return { levels, spacing: gaps[gaps.length >> 1], from: levels[0] };
}
