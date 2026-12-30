// TASKS.csv #5990 — how far a grade shell that follows a surface may run from its composites at the cut-off, and the cut itself, both measured along the surface (lib/surfaceFrame.js).
// Each hole has its own reach: ALONG_REACH of the mean distance to the three nearest other holes in ore, held under ALONG_MOST times the usual one, so a gap in the drilling is not
// filled as if it had been drilled. Chosen on 120 made-up lodes with a known shape and checked on 128 others: with one reach for every hole, unevenly drilled lodes lost up to 5 points
// of overlap; with this one no straight or uneven lode lost more than 2.5 against today's plane. Holes farther apart than two thirds of the search
// (the suggested search is 1.5 times their distance) no longer share samples over all the ground between them: from there on it falls to their usual run at the cut-off, as in shellReach.js. Pure; no three.js.
import { surfaceFrame } from "../surfaceFrame.js";
import { sampleSpacing } from "../sampleSpacing.js";
import { REACH_MIN_CELLS, RUN_REACH_MAX_M, usualRunM } from "./shellReach.js";
export const ALONG_REACH = 0.7, ALONG_MOST = 1.5, ALONG_SEARCH = 1.5; // ALONG_SEARCH: the search suggested, times the usual distance between holes in ore
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// per hole, the mean distance in the frame to its three nearest other holes (fewer where fewer are within maxM; Infinity with none). F: the frame's four numbers of each point
export function nextHolesM(F, holeOf, holes, maxM = RUN_REACH_MAX_M, cellM = 50) {
  const c = Math.max(5, cellM), key = (i, j, k) => (i * 8192 + j) * 8192 + k, at = new Map(), G = F.map((f) => [0, 1, 2].map((q) => Math.floor(f[q] / c))), own = Array.from({ length: holes }, () => []);
  F.forEach((f, i) => { const k = key(...G[i]); (at.get(k) || at.set(k, []).get(k)).push(i); own[holeOf[i]].push(i); });
  return own.map((mine, h) => {
    const best = new Map(), three = () => [...best.values()].sort((a, b) => a - b).slice(0, 3);
    for (let r = 0; (r - 1) * c <= maxM; r++) {
      const t = three(); if (t.length === 3 && t[2] <= (r - 1) * c) break; // nothing in this ring is nearer
      for (const i of mine) {
        const f = F[i], g = G[i];
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d += Math.abs(a) === r || Math.abs(b) === r || !r ? 1 : 2 * r) {
          for (const j of at.get(key(g[0] + a, g[1] + b, g[2] + d)) || []) {
            const o = holeOf[j]; if (o === h) continue;
            const e = F[j], D = Math.hypot(f[0] - e[0], f[1] - e[1], f[2] - e[2], f[3] - e[3]);
            if (D <= maxM && !(best.get(o) <= D)) best.set(o, D);
          }
        }
      }
    }
    const t = three(); return t.length ? t.reduce((s, x) => s + x, 0) / t.length : Infinity;
  });
}

// points: the placed composites, real metres ({ x, y, z, value, hole_id, from, to }); surface: { vertices, indices, across } in the same frame; searchM: the search along it;
// cellM: a cell's longest side. -> what reachCutField (shellPlane.js) takes: { surface, points, limits: metres per point, usualM: the usual limit, mostM, spacingM, share } | null
export function alongReach(points, cutoff, surface, { searchM = 0, cellM = 0 } = {}) {
  const at = points.filter((p) => p.value >= cutoff), frame = surfaceFrame(surface, surface); if (!at.length || !frame) return null;
  const ids = [...new Set(at.map((p) => p.hole_id))], ix = new Map(ids.map((h, i) => [h, i])), holeOf = at.map((p) => ix.get(p.hole_id)), F = at.map((p) => frame(p.x, p.y, p.z));
  const own = nextHolesM(F, holeOf, ids.length, RUN_REACH_MAX_M, sampleSpacing(at)?.medianM || 50), seen = own.filter(Number.isFinite), usual = mid(seen);
  const whole = Math.min(searchM > 0 ? searchM : Infinity, RUN_REACH_MAX_M), share = usual > 0 ? Math.max(0, Math.min(1, 3 * (usual / whole) - 2)) : 1, runM = usualRunM(points, cutoff);
  const limitOf = (n) => { const a = ALONG_REACH * Math.min(n, ALONG_MOST * usual), most = usual > 0 ? a : runM, end = Math.min(most, runM); return Math.min(whole, Math.max(most + (end - most) * share, REACH_MIN_CELLS * cellM)); };
  const per = own.map(limitOf);
  return { surface, points: at.map((p) => ({ x: p.x, y: p.y, z: p.z })), limits: Float64Array.from(at, (p, i) => per[holeOf[i]]), usualM: mid(per), mostM: per.reduce((m, x) => Math.max(m, x), 0), spacingM: usual, share };
}

// reachCutField's cut (shellPlane.js: which nodes are lowered, and to what) with the distance along the surface and each point's own limit. -> { values, cut }
export function alongCutField(values, grid, iso, { surface, points, limits }) {
  const { nx, ny, nz, origin, cellSize } = grid, frame = surfaceFrame(surface, surface);
  if (!frame || !points.length) return { values, cut: 0 };
  const most = limits.reduce((m, x) => Math.max(m, x), 0), at = new Map(), key = (i, j, k) => (i * 8192 + j) * 8192 + k, B = (v) => Math.floor(v / most), F = points.map((p) => frame(p.x, p.y, p.z));
  F.forEach((f, i) => { const k = key(B(f[0]), B(f[1]), B(f[2])); (at.get(k) || at.set(k, []).get(k)).push(i); });
  let vmax = -Infinity; for (let i = 0; i < values.length; i++) if (values[i] > vmax) vmax = values[i];
  const cellMax = Math.max(cellSize.dx, cellSize.dy, cellSize.dz), s = Math.max(vmax - iso, Math.abs(iso) * 0.01, 1e-9) / cellMax;
  let out = null, cut = 0;
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
    if (!(values[i] >= iso)) continue;
    const f = frame(origin.x + x * cellSize.dx, origin.y + j * cellSize.dy, origin.z + k * cellSize.dz), a = B(f[0]), b = B(f[1]), c = B(f[2]);
    let past = Infinity; // metres past the nearest limit
    search: for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) for (const n of at.get(key(a + u, b + v, c + w)) || []) {
      const e = F[n], d = Math.hypot(f[0] - e[0], f[1] - e[1], f[2] - e[2], f[3] - e[3]) - limits[n];
      if (d < past) { past = d; if (d <= 0) break search; }
    }
    if (past <= 0) continue;
    out ||= Float64Array.from(values);
    out[i] = iso - s * Math.min(past, cellMax); cut++;
  }
  // The search suggested along a surface is short (ALONG_SEARCH hole spacings), so round the outer holes the estimate can end inside the reach (one hole in it, where two are asked for):
  // the shell ends there as at its reach, not in an open edge
  const now = out || values, edge = [];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
    if (Number.isFinite(now[i])) continue;
    near: for (let c = Math.max(0, k - 1); c <= Math.min(nz - 1, k + 1); c++) for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(nx - 1, x + 1); a++) if (now[a + nx * (b + ny * c)] >= iso) { edge.push(i); break near; }
  }
  if (edge.length) { out ||= Float64Array.from(values); for (const i of edge) out[i] = iso - s * cellMax; }
  return { values: out || values, cut: cut + edge.length };
}

// room round the samples for that reach (the pane's Pad is 25 m: a shell reaching past it ended open at the grid's edge); spacingM: nextHolesM's usual, cellM: the cell typed
export const alongPadM = (padM, spacingM, cellM = 0) => (spacingM > 0 ? Math.max(padM, Math.ceil(ALONG_REACH * ALONG_MOST * spacingM + Math.max(0.2 * spacingM, 2 * (Number(cellM) || 0)))) : padM);
