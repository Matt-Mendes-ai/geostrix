// TASKS.csv #5990 — what Grade estimation needs to show of a surface its search follows, before the run: the blocks in reach along it (in the reach worker) and a plan at one level, with the
// surface's line, the ore beside it and one block's search bent along it.
import { arrMin } from "./arrayStats.js";
import { gridShape, planFootprint, REACH_MAX_GRID, reachSummary, tracesToSegments } from "./blockReach.js";
import { reachArgsWithSolid } from "./reachSolid.js";
import { surfaceFrame, surfaceReachMask } from "./surfaceFrame.js";

const ROUGH_FROM = 500000;
const alongPoints = (segments, step) => { const out = []; for (const [ax, ay, az, bx, by, bz] of segments) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / step)); for (let i = 0; i <= n; i++) out.push({ x: ax + ((bx - ax) * i) / n, y: ay + ((by - ay) * i) / n, z: az + ((bz - az) * i) / n }); } return out; };

// the reach worker's answer: blockReach.js's own, or the same questions along args.surface ({ vertices, indices, across })
export function reachAnswer(args) {
  if (!args.surface) return reachSummary(reachArgsWithSolid(args));
  const { surface, ...rest } = args, a = reachArgsWithSolid(rest), { bounds, cell3, radius, fixedDz = null, budget, maxBudget = null, from, fitAllowed = true, fit10 = false, footprint = false } = a;
  const least = Math.min(cell3.dx, cell3.dy, cell3.dz), P = alongPoints(a.segments || tracesToSegments(a.traces, least / 4), Math.max(least, radius / 20)), frame = surfaceFrame(surface, { across: surface.across });
  const at = (cell) => { const q = surfaceReachMask(P, bounds, cell, radius, frame); return { ...q, volume: q.reach * q.dx * q.dy * q.dz }; };
  // a large grid is judged on blocks twice as wide, an eighth of the work
  const rough = (cell) => { const n = gridShape(bounds, cell).total; if (!(n > ROUGH_FROM && n <= REACH_MAX_GRID)) return null; const q = at({ dx: 2 * cell.dx, dy: 2 * cell.dy, dz: 2 * cell.dz }); return { ...q, reach: Number((q.volume / (cell.dx * cell.dy * cell.dz)).toPrecision(3)) }; };
  let r = rough(cell3); if (!r || r.reach <= 1.2 * budget) r = at(cell3); // near the budget: every block counted
  const over = !!r.tooBig || r.reach > budget;
  const fit = (most, start) => { // the smallest cell from `start` up that fits, tried first where the volume in reach says it would
    let volume = r.volume, c = Math.max(0.5, start);
    for (let i = 0; i < 60; i++) {
      if (volume > 0) c = Math.max(c, Math.floor(2 * 0.98 * (fixedDz > 0 ? Math.sqrt(volume / most / fixedDz) : Math.cbrt(volume / most))) / 2);
      const cell = { dx: c, dy: c, dz: fixedDz > 0 ? fixedDz : c }, some = rough(cell), q = some || at(cell); if (!q.tooBig && q.reach <= (some ? 0.97 : 1) * most) return c;
      volume = q.tooBig ? NaN : q.volume; c = q.tooBig ? 2 * c : c + 0.5;
    }
    return c;
  };
  return { reach: r.reach, tooBig: !!r.tooBig, footprint: footprint && r.mask ? planFootprint(r.mask, r, bounds) : null, fitCell: over && fitAllowed ? fit(budget, from) : null, fitCellMax: over && fitAllowed && maxBudget != null && budget < maxBudget ? fit(maxBudget, from) : null, fit10: fit10 ? fit(budget, 10) : null };
}

// where a level cuts the mesh: [{ x, y }, { x, y }] a triangle
export function levelLine({ vertices: V, indices: I }, z) {
  const out = [];
  for (let t = 0; t + 2 < I.length; t += 3) {
    const cut = []; for (let e = 0; e < 3; e++) { const a = 3 * I[t + e], b = 3 * I[t + ((e + 1) % 3)], za = V[a + 2] - z, zb = V[b + 2] - z; if ((za < 0) === (zb < 0)) continue; const k = za / (za - zb); cut.push({ x: V[a] + k * (V[b] - V[a]), y: V[a + 1] + k * (V[b + 1] - V[a + 1]) }); }
    if (cut.length === 2) out.push(cut);
  }
  return out;
}

// surface: { vertices, indices, across? }; points: the placed composites; searchM: 0 = no bent search drawn (a surface not used yet). The level: where the most holes have ore within bandM.
// -> { levelM, line, ore: [{ x, y }], raster: { x0, y0, dx, dy, nx, ny, values, mode: "soft" } | null } | null
export function alongPlan(surface, points, grade, searchM = 0) {
  const at = points.filter((p) => p.value >= grade).sort((a, b) => a.z - b.z); if (!at.length) return null;
  const bandM = Math.min(25, Math.max(5, (at[at.length - 1].z - at[0].z) / 30)), held = new Map(); let best = 0, levelM = at[at.length >> 1].z, j = 0;
  for (let i = 0; i < at.length; i++) { held.set(at[i].hole_id, (held.get(at[i].hole_id) || 0) + 1); while (at[i].z - at[j].z > 2 * bandM) { const h = at[j++].hole_id, n = held.get(h) - 1; if (n) held.set(h, n); else held.delete(h); } if (held.size > best) { best = held.size; levelM = (at[i].z + at[j].z) / 2; } }
  levelM = Math.round(levelM);
  const by = new Map(); for (const p of at) { const d = Math.abs(p.z - levelM), q = by.get(p.hole_id); if (d <= bandM + 0.5 && (!q || d < q.d)) by.set(p.hole_id, { x: p.x, y: p.y, d }); }
  const ore = [...by.values()], line = levelLine(surface, levelM); if (!(searchM > 0) || !ore.length) return { levelM, line, ore, raster: null };
  const m = ore.reduce((s, p) => ({ x: s.x + p.x / ore.length, y: s.y + p.y / ore.length }), { x: 0, y: 0 }), far = ore.map((p) => Math.hypot(p.x - m.x, p.y - m.y)), c = ore[far.indexOf(arrMin(far))], f = surfaceFrame(surface, { across: surface.across }), o = f(c.x, c.y, levelM), n = 91, d = (2 * searchM) / n, x0 = c.x - searchM, y0 = c.y - searchM, values = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = f(x0 + (x + 0.5) * d, y0 + (y + 0.5) * d, levelM); if (Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2], q[3] - o[3]) <= searchM) values[x + n * y] = 1; }
  return { levelM, line, ore, raster: { x0, y0, dx: d, dy: d, nx: n, ny: n, values, mode: "soft" } };
}
