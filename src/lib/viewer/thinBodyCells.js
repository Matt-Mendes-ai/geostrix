// TASKS.csv #5521 (results review of v0.2.37) — the grade shell's starting cells came from the drill spacing alone (25 m guided, 50 m in the pane),
// whatever the body: a lens 3 to 15 m thick came out as eight lumps with 8 % of its volume, a flat 7 m sheet as a 30 m slab. The cells now also
// follow the thickness of the runs at or above the cut-off, across the plane those composites lie in (lib/viewer/shellPlane.js):
//  - per hole, the runs at the cut-off, joined where at least half of the joined length is at the cut-off (a high-grade interval with some lower
//    samples in it is one run, so a thick body with scattered low samples stays thick);
//  - each run's thickness across the plane (its own length where no plane fits), and the thickness that half of the metres at the cut-off
//    lie in: single stray samples do not decide it;
//  - cells no thicker than half of that across the plane: the cell height for a flat body, E x N for a steep one, both for a dip between, and
//    never larger than the cells there would have been, nor E x N over half the spacing between the holes' samples;
//  - over maxBlocks both grow together until they fit.
// A body thicker than twice its cells keeps them: null.
import { shellPlaneSearch } from "./shellPlane.js";
import { trendBasis, trendScales } from "../trend.js"; // TASKS.csv #5544

export const THIN_MAX_BLOCKS = 200000;
const GAP_M = 0.05, rad = Math.PI / 180;

// points: [{ x, y, z, value, hole_id, from, to }]; -> [{ thickM, metres }] (one per joined run at the cut-off)
export function runThickness(points, cutoff, normal = null) {
  const by = new Map(), out = [];
  for (const p of points || []) { if (p?.hole_id == null || !Number.isFinite(p.from) || !(p.to > p.from)) continue; (by.get(p.hole_id) || by.set(p.hole_id, []).get(p.hole_id)).push(p); }
  for (const P of by.values()) {
    P.sort((a, b) => a.from - b.from);
    const runs = [];
    P.forEach((p, i) => {
      if (!(p.value >= cutoff)) return;
      const last = runs[runs.length - 1];
      if (last && p.from - last.to <= GAP_M) { last.to = Math.max(last.to, p.to); last.b = i; last.at += p.to - p.from; } else runs.push({ from: p.from, to: p.to, a: i, b: i, at: p.to - p.from });
    });
    for (let k = 1; k < runs.length;) {
      const r = runs[k - 1], q = runs[k];
      if (r.at + q.at >= 0.5 * (q.to - r.from)) { r.to = q.to; r.b = q.b; r.at += q.at; runs.splice(k, 1); k = Math.max(1, k - 1); } else k++;
    }
    for (const r of runs) {
      const L = r.to - r.from;
      // the hole's direction over the run: its first and last composite, or the neighbours of a run of one
      const a = P[r.a === r.b ? Math.max(0, r.a - 1) : r.a], b = P[r.a === r.b ? Math.min(P.length - 1, r.b + 1) : r.b];
      const v = [b.x - a.x, b.y - a.y, b.z - a.z], n = Math.hypot(...v);
      out.push({ thickM: normal && n > 0 ? (L * Math.abs(v[0] * normal.x + v[1] * normal.y + v[2] * normal.z)) / n : L, metres: r.at });
    }
  }
  return out;
}

// opts: cellM (the E x N cell there would be), spacingM (between the holes' samples), searchM, blocksOf(cell, height) -> the grid's blocks, maxBlocks,
// groups: the points of each drilled area (default: one), each with a plane of its own; runPoints: every sample, when points were thinned (a run of every other sample is no run)
// -> null (keep the cells) or { cell, cellHeight, thickM, fitted (grown to the budget) }
export function thinBodyCells(points, cutoff, { cellM, spacingM = null, searchM = 200, blocksOf = null, maxBlocks = THIN_MAX_BLOCKS, runPoints = points, groups = null, flat = false } = {}) {
  if (!(cellM > 0) || !points?.length) return null;
  // each drilled area by its own plane, as the shell is searched
  const areas = (groups?.length ? groups : [points]).map((pts) => ({ pts, plane: flat ? { trend: { dip: 0 }, basis: { minor: { x: 0, y: 0, z: 1 } } } /* #5544: a flat search lies flat */ : shellPlaneSearch(pts.filter((p) => p.value >= cutoff), searchM, { allPts: pts }) })), areaOf = new Map();
  areas.forEach((a, i) => { for (const p of a.pts) if (!areaOf.has(p.hole_id)) areaOf.set(p.hole_id, i); });
  const over = (s, half) => (s > 1e-3 ? half / s : Infinity), runs = [];
  areas.forEach(({ plane }, i) => {
    const t = plane?.trend || null, sin = t ? Math.sin(t.dip * rad) : 1, cos = t ? Math.cos(t.dip * rad) : 1;
    for (const r of runThickness(areas.length > 1 ? runPoints.filter((p) => areaOf.get(p.hole_id) === i) : runPoints, cutoff, plane?.basis?.minor || null)) if (r.thickM > 0) runs.push({ ...r, w: over(sin, r.thickM / 2), h: over(cos, r.thickM / 2) });
  });
  const total = runs.reduce((s, r) => s + r.metres, 0);
  const middle = (k) => { let sum = 0; for (const r of [...runs].sort((a, b) => a[k] - b[k])) { sum += r.metres; if (sum >= total / 2) return r[k]; } return null; }; // by metres
  const thickM = middle("thickM"), acrossW = middle("w"), acrossH = middle("h");
  if (!(thickM > 0) || (acrossW >= cellM && acrossH >= cellM)) return null; // thick enough for its cells
  const plan = Math.min(cellM, spacingM > 0 ? Math.max(thickM / 2, spacingM / 2) : Infinity);
  const step = (v) => (v >= 5 ? Math.floor(v) : Math.max(0.5, Math.floor(v * 2) / 2));
  const w0 = Math.min(plan, acrossW), h0 = Math.min(cellM, acrossH);
  let cell = step(w0), cellHeight = step(h0), fitted = false;
  for (let f = 1.05; blocksOf && blocksOf(cell, cellHeight) > maxBlocks && f < 100; f *= 1.05) { cell = Math.min(cellM, Math.ceil(2 * w0 * f) / 2); cellHeight = Math.min(cellM, Math.ceil(2 * h0 * f) / 2); fitted = true; if (cell >= cellM && cellHeight >= cellM) return null; }
  return { cell, cellHeight, thickM: +thickM.toPrecision(2), fitted };
}

// TASKS.csv #5544 — under a chosen trend the grid is one cube in the trend's volume-keeping frame (lib/trendCell.js), so there is no height to set: the cube whose
// short side, back in metres, is about half the runs' thickness across the trend's plane. -> null (keep the cell) or { cell, thickM, fitted }
export function thinTrendCell(points, cutoff, trend, { cellM, runPoints = points, blocksOf = null, maxBlocks = THIN_MAX_BLOCKS } = {}) {
  if (!trend || !(cellM > 0) || !points?.length) return null;
  const runs = runThickness(runPoints, cutoff, trendBasis(trend).minor).filter((r) => r.thickM > 0).sort((a, b) => a.thickM - b.thickM), total = runs.reduce((t, r) => t + r.metres, 0);
  let sum = 0, thickM = null;
  for (const r of runs) { sum += r.metres; if (sum >= total / 2) { thickM = r.thickM; break; } } // by metres
  const want = (thickM / 2) * trendScales(trend).minor;
  let cell = Math.max(0.5, Math.floor(want * 2) / 2), fitted = false;
  if (!(thickM > 0) || cell >= cellM) return null;
  for (let f = 1.05; blocksOf && blocksOf(cell) > maxBlocks; f *= 1.05) { cell = Math.ceil(2 * want * f) / 2; fitted = true; if (cell >= cellM) return null; }
  return { cell, thickM: +thickM.toPrecision(2), fitted };
}

// TASKS.csv #5571 — Grade estimation starts from 10 m cells, so its volume is right on a dipping thin body whatever the cells (a 3-15 m lens at 35 degrees:
// -1 % at 10 m and at the finer cells above, for three times the blocks). A body that lies level is another matter: whole layers of blocks fall in or
// out of it with the grid's position (8 m thick: from no body at all to +25 %). So only the height, and only for a plane within LEVEL_DIP_DEG of level: a
// third of the thickness, no finer than a third of the cell (three times the blocks) unless half the thickness is finer still.
// plane: the trend searched along; cutoff: a grade shell's (a high percentile reads a thick body with noisy grades as many thin ones). A body thicker than
// twice the cell keeps it: null.
export const LEVEL_DIP_DEG = 5;
export function levelCellHeight(points, cutoff, plane, { cellM = 10 } = {}) {
  if (!plane || !(Math.abs(plane.dip) <= LEVEL_DIP_DEG) || !Number.isFinite(cutoff) || !(cellM > 0) || !points?.length) return null;
  const runs = runThickness(points, cutoff, trendBasis(plane).minor).filter((r) => r.thickM > 0).sort((a, b) => a.thickM - b.thickM), total = runs.reduce((t, r) => t + r.metres, 0);
  let sum = 0, thickM = null;
  for (const r of runs) { sum += r.metres; if (sum >= total / 2) { thickM = r.thickM; break; } } // by metres
  if (!(thickM > 0) || thickM / 2 >= cellM) return null;
  const h = Math.min(thickM / 2, Math.max(thickM / 3, cellM / 3));
  return { cellHeight: Math.max(0.5, Math.round(h * 2) / 2), thickM: +thickM.toPrecision(2) };
}
// the dialog's own height follows the proposal; one the user typed or cleared, or any height once the cell was typed, stays. -> null (leave it) or { cellHeight, auto }
export function followLevelHeight(proposed, { cellHeight, auto = null, typed = false }) {
  if (typed || (cellHeight !== "" && cellHeight !== auto)) return null;
  const next = proposed ?? "";
  return next === cellHeight ? null : { cellHeight: next, auto: proposed ?? null };
}
