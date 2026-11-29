// TASKS.csv #894 — terrain from survey points or contour lines, for a project with no DEM (a property surveyed by GPS
// or total station, contours digitised from an old map or exported from CAD). A Delaunay triangulation (TIN) of the
// points, sampled linearly onto the regular node grid every other terrain source produces (bbox, gridW x gridH, row 0 =
// north), so the 3D view, sections, collar draping and derivatives take it unchanged.
//   - contour strings are densified first (a vertex at least every half cell), so long straight runs still shape the TIN;
//   - triangles with an edge longer than maxEdge (default 10 x the median edge) are left out: across a concave outline
//     or between two separate survey areas they would invent ground nobody measured;
//   - nodes outside the kept triangles are no-data (masked out of the 3D surface, filled for sampling: demFill.js);
//   - a triangle whose three corners share one elevation is flat - from a TIN of contours that is a terrace between two
//     vertices of the same contour (hilltops, valley floors); their share is reported, not hidden.
// Pure: no React, no three.js. Points are { x, y, z } in the project CRS.
import { Delaunay } from "d3-delaunay";
import { fillNoData } from "./demFill.js";
import { idwGrid, suggestBlankingDistance } from "./idw.js"; // TASKS.csv #1589
import { collarSpacing } from "./planDots.js"; // TASKS.csv #3036 — the median nearest-neighbour spacing

// TASKS.csv #1589 (review #1497, Lawyers) — a ground surface from a survey's own station elevations (GPS heights minus the
// sensor height), for an inversion with no DEM at hand: a TIN of a walk-mag survey (lines 25-50 m apart, readings every
// metre along them) left 82-99.5 % of the grid empty under the long-edge rule, so the inversion kept 20 of 295 stations.
// Inverse-distance gridding (the Point survey's own gridder) with a blanking distance from the line spacing fills the
// ground between lines and leaves no-data beyond the survey. Row 0 = north, nodes at cell centres (the terrain convention).
// TASKS.csv #2556 (review #2486) — the inverse-distance surface did not pass through its own stations (a smooth synthetic survey: up to
// 0.45 m off; stepped elevations: 1.7 m), so a 0.5 m gravimeter's stations came out below 'their' ground and the inversion refused them.
// A few passes grid the remaining misfit at the stations and add it back (residual correction), so the surface honours its data.
const HONOUR_PASSES = 4;
const bilinearAt = (values, gridW, gridH, xmin, ymax, cell, x, y) => {
  const fx = Math.min(gridW - 1, Math.max(0, (x - xmin) / cell - 0.5)), fy = Math.min(gridH - 1, Math.max(0, (ymax - y) / cell - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(gridW - 1, x0 + 1), y1 = Math.min(gridH - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
  const at = (i, j) => values[j * gridW + i];
  return (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
};
// TASKS.csv #4139 — station elevations that disagree with their neighbours': each against the median of its K nearest stations (a grid of
// buckets, not a triangulation: Delaunay drops a point that shares another's position, and two readings at one spot 315 m apart are the
// case to catch), flagged past OUTLIER_SDS times the survey's own robust scatter of those differences (1.4826 x their median absolute
// deviation), never under OUTLIER_FLOOR_M. On Blake River (7,810 stations about 430 m apart; the scatter 6 m) it flags 25 beyond 60 m, among
// them an elevation of 0.3 m among 300 m and a spot read twice 315 m apart, that spread the inverse-distance ground from -104 to 556 m.
// P: [{ x, y, value }] -> { idx: Set of P's indices, thresholdM, maxM, scatterM } (empty for fewer than 2K + 1 stations)
export const OUTLIER_K = 8, OUTLIER_SDS = 10, OUTLIER_FLOOR_M = 30;
export function elevationOutliers(P) {
  const n = P.length, none = { idx: new Set(), thresholdM: null, maxM: 0, scatterM: null };
  if (n < 2 * OUTLIER_K + 1) return none;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  const cell = Math.max(1e-6, Math.sqrt(((x1 - x0) * (y1 - y0) || 1) / n) * 2), W = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), H = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const buckets = new Map();
  P.forEach((p, i) => { const k = Math.floor((p.y - y0) / cell) * W + Math.floor((p.x - x0) / cell); (buckets.get(k) || buckets.set(k, []).get(k)).push(i); });
  const res = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = P[i], ci = Math.floor((p.x - x0) / cell), cj = Math.floor((p.y - y0) / cell);
    let near = [];
    for (let r = 1; r <= Math.max(W, H); r++) { // rings of buckets until K are found and the ring is past the K-th distance
      near = [];
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++) for (let q = Math.max(0, ci - r); q <= Math.min(W - 1, ci + r); q++) for (const m of buckets.get(j * W + q) || []) if (m !== i) near.push([(P[m].x - p.x) ** 2 + (P[m].y - p.y) ** 2, P[m].value]);
      if (near.length >= OUTLIER_K) { near.sort((a, b) => a[0] - b[0]); if (Math.sqrt(near[OUTLIER_K - 1][0]) <= r * cell) break; }
    }
    const zs = near.slice(0, OUTLIER_K).map((a) => a[1]).sort((a, b) => a - b), h = zs.length >> 1;
    res[i] = p.value - (zs.length % 2 ? zs[h] : (zs[h - 1] + zs[h]) / 2);
  }
  const med = (a) => { const s = Float64Array.from(a).sort(); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const m0 = med(res), scatter = 1.4826 * med(Array.from(res, (v) => Math.abs(v - m0)));
  const thresholdM = Math.max(OUTLIER_FLOOR_M, OUTLIER_SDS * scatter);
  const idx = new Set();
  let maxM = 0;
  for (let i = 0; i < n; i++) if (Math.abs(res[i]) > thresholdM) { idx.add(i); maxM = Math.max(maxM, Math.abs(res[i])); }
  return { idx, thresholdM, maxM, scatterM: scatter };
}

export function terrainFromSurveyElevations(points, { sensorHeight = 0, cellSize = null, blankM = null, gridMax = 300 } = {}) {
  const sh = Number.isFinite(sensorHeight) ? sensorHeight : 0;
  const all = (points || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).map((p) => ({ x: p.x, y: p.y, value: p.z - sh, line: p.line }));
  // #4139 — stations whose elevation disagrees with their neighbours' are left out of the ground between stations (the inversion still
  // puts each on its own elevation: lib/inversion.js withStationGround), and counted
  const out = elevationOutliers(all);
  const P = out.idx.size ? all.filter((_, i) => !out.idx.has(i)) : all;
  if (P.length < 3) throw new Error("At least 3 stations with elevations are needed to build a ground surface.");
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  if (!(x1 > x0) || !(y1 > y0)) throw new Error("The stations lie on a line: a ground surface needs them spread over an area.");
  const sug = suggestBlankingDistance(P);
  const blank = blankM > 0 ? blankM : sug ? sug.distance : Infinity;
  const span = Math.max(x1 - x0, y1 - y0);
  const cell = cellSize > 0 ? cellSize : Math.max(span / gridMax, sug ? sug.spacing / 4 : 1, 0.5);
  const xmin = x0 - cell, ymin = y0 - cell, xmax = x1 + cell, ymax = y1 + cell;
  const { gridW, gridH, values } = idwGrid(P, { xmin, ymin, xmax, ymax, cellSize: cell, power: 2, maxDistance: blank, maxPoints: 12 });
  const misfit = () => P.map((p) => p.value - bilinearAt(values, gridW, gridH, xmin, ymax, cell, p.x, p.y));
  let res = misfit();
  const before = res.reduce((m, r) => (Number.isFinite(r) ? Math.max(m, Math.abs(r)) : m), 0);
  for (let pass = 0; pass < HONOUR_PASSES && before > 0.01; pass++) {
    const R = P.map((p, i) => ({ x: p.x, y: p.y, value: Number.isFinite(res[i]) ? res[i] : 0 }));
    const corr = idwGrid(R, { xmin, ymin, xmax, ymax, cellSize: cell, power: 2, maxDistance: blank, maxPoints: 12 }).values;
    for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i]) && Number.isFinite(corr[i])) values[i] += corr[i];
    res = misfit();
  }
  const after = res.reduce((m, r) => (Number.isFinite(r) ? Math.max(m, Math.abs(r)) : m), 0);
  let valid = 0, zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < values.length; i++) { const v = values[i]; if (Number.isFinite(v)) { valid++; if (v < zmin) zmin = v; if (v > zmax) zmax = v; } }
  if (!valid) throw new Error("No ground could be gridded from these stations.");
  const fill = fillNoData(Array.from(values));
  return {
    bbox: [xmin + cell / 2, ymax - (gridH - 0.5) * cell, xmin + (gridW - 0.5) * cell, ymax - cell / 2], gridW, gridH,
    elevations: fill.elevations, noDataMask: fill.noDataMask,
    stats: { stations: all.length, outliers: out.idx.size, outlierThresholdM: out.thresholdM, outlierMaxM: out.maxM /* outliers*: #4139 */, cellM: cell, blankM: blank, lineSpacingM: sug ? sug.spacing : null, coveredPct: (100 * valid) / values.length, sensorHeight: sh, zmin, zmax, stationMisfitM: after, misfitBeforeM: before },
  };
}

// polylines [[{x, y, z}]] -> points with a vertex at least every `step` along each segment (z interpolated)
export function densify(polylines, step) {
  const out = [];
  for (const pl of polylines || []) {
    for (let i = 0; i < pl.length; i++) {
      const a = pl[i];
      out.push({ x: a.x, y: a.y, z: a.z });
      const b = pl[i + 1];
      if (!b) break;
      const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / step);
      for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }); }
    }
  }
  return out;
}

// { points: [{x, y, z}], lines: [[{x, y, z}]] } -> the terrain fields (bbox, gridW, gridH, elevations, noDataMask)
// + stats. Throws when fewer than 3 usable points remain or they lie on a line.
// TASKS.csv #3036 (review #2876, WA iron: 6,388 collars over a field ~40 km long at the default 200 nodes, 200 m between nodes for holes 25-
// 100 m apart) — spacingFit: the grid is sized from the points' median nearest-neighbour spacing (one node per spacing), never coarser than
// gridMax (the Terrain detail chosen) and never finer than maxNodes along the long side; stats.spacingM / gridFromSpacing say so.
export const SPACING_FIT_MAX_NODES = 1025;
// TASKS.csv #3338 (Galore Creek review) — reach: on one drilled cluster with far-flung holes the long-edge limit (10 x the median edge) was 6.3 km,
// and the TIN drew 41.5 km² of ground, 61 % of it more than 500 m from any collar (2.4 km at most), while the message said no ground was
// invented. `reach` ("auto" | metres | null) blanks the nodes further than that from every point ("auto": 5 x the points' median nearest-
// neighbour spacing, never under two nodes or REACH_FLOOR_M: soil lines 200 m apart with samples every 25 m keep the ground between their
// lines, which a nearest-neighbour spacing alone does not see); the stats always say how far the ground reaches from its nearest point
// (reachMaxM, reachMedianM) and what was blanked.
export const REACH_SPACINGS = 5, REACH_FLOOR_M = 500;
export function terrainFromPoints({ points = [], lines = [] } = {}, { gridMax = 200, maxEdgeFactor = 10, spacingFit = false, maxNodes = SPACING_FIT_MAX_NODES, reach = null } = {}) {
  const ok = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
  const raw = [...points.filter(ok), ...lines.flatMap((l) => l.filter(ok))];
  if (raw.length < 3) throw new Error("At least 3 points with elevations are needed to build a terrain.");
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of raw) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  if (!(x1 > x0) || !(y1 > y0)) throw new Error("The points lie on a line: a terrain needs them spread over an area.");
  const w = x1 - x0, h = y1 - y0;
  const chosen = gridMax;
  const spacingM = spacingFit && !lines.length ? collarSpacing(points.filter(ok)) : null; // #3036 — contours have their own densifying
  if (spacingM > 0) gridMax = Math.max(gridMax, Math.min(maxNodes, Math.ceil(Math.max(w, h) / spacingM) + 1));
  const gridW = w >= h ? gridMax : Math.max(2, Math.round((gridMax * w) / h));
  const gridH = w >= h ? Math.max(2, Math.round((gridMax * h) / w)) : gridMax;
  const dx = w / (gridW - 1), dy = h / (gridH - 1);
  // points: duplicates in plan dropped (the first elevation kept), contours densified to half a cell
  const seen = new Set(), P = [];
  const take = (p) => { const k = `${Math.round(p.x * 100)},${Math.round(p.y * 100)}`; if (!seen.has(k)) { seen.add(k); P.push(p); } };
  points.filter(ok).forEach(take);
  // TASKS.csv #986 — the densified count grows with the grid (a vertex every half cell): 377,000 TIN points and 2 s at the
  // finest detail on 10 m contours over 10 km, and no ceiling at all for long strings far apart. Past about 4 vertices
  // per grid node the step widens to keep that many (the grid cannot show more), and the result says so.
  const clean = lines.map((l) => l.filter(ok));
  let lineLen = 0;
  for (const l of clean) for (let i = 1; i < l.length; i++) lineLen += Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y);
  const nVerts = clean.reduce((a, l) => a + l.length, 0), halfCell = Math.min(dx, dy) / 2, budget = Math.max(1000, 4 * gridW * gridH - P.length - nVerts); // the strings' own vertices count too
  const step = lineLen / halfCell > budget ? lineLen / budget : halfCell;
  densify(clean, step).forEach(take);
  const del = Delaunay.from(P, (p) => p.x, (p) => p.y);
  const T = del.triangles;
  if (!T.length) throw new Error("The points lie on a line: a terrain needs them spread over an area.");
  // the long-edge cut-off from the median edge length
  const edges = new Float64Array(T.length);
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = P[T[t + k]], b = P[T[t + (k + 1) % 3]]; edges[t + k] = Math.hypot(b.x - a.x, b.y - a.y); }
  const sorted = Float64Array.from(edges).sort();
  const maxEdge = maxEdgeFactor * sorted[sorted.length >> 1];
  const E = new Float64Array(gridW * gridH).fill(NaN);
  let kept = 0, dropped = 0, flat = 0;
  const gArea = new Float64Array(P.length), gX = new Float64Array(P.length), gY = new Float64Array(P.length); // #3034 — each point's slope
  for (let t = 0; t < T.length; t += 3) {
    if (Math.max(edges[t], edges[t + 1], edges[t + 2]) > maxEdge) { dropped++; continue; }
    kept++;
    const A = P[T[t]], B = P[T[t + 1]], C = P[T[t + 2]];
    if (A.z === B.z && B.z === C.z) flat++;
    const det = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
    if (Math.abs(det) < 1e-12) continue;
    { // #3034 — the triangle's slope, weighted by its area, to each of its corners
      const den = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
      const gx = ((B.z - A.z) * (C.y - A.y) - (C.z - A.z) * (B.y - A.y)) / den, gy = ((C.z - A.z) * (B.x - A.x) - (B.z - A.z) * (C.x - A.x)) / den, ar = Math.abs(den) / 2;
      for (let q = 0; q < 3; q++) { const v = T[t + q]; gArea[v] += ar; gX[v] += ar * gx; gY[v] += ar * gy; }
    }
    // node columns i (x0 + i dx) and rows j counted from the north (y1 - j dy) inside the triangle's box
    const i0 = Math.max(0, Math.ceil((Math.min(A.x, B.x, C.x) - x0) / dx - 1e-9)), i1 = Math.min(gridW - 1, Math.floor((Math.max(A.x, B.x, C.x) - x0) / dx + 1e-9));
    const j0 = Math.max(0, Math.ceil((y1 - Math.max(A.y, B.y, C.y)) / dy - 1e-9)), j1 = Math.min(gridH - 1, Math.floor((y1 - Math.min(A.y, B.y, C.y)) / dy + 1e-9));
    for (let j = j0; j <= j1; j++) {
      const py = y1 - j * dy;
      for (let i = i0; i <= i1; i++) {
        const k = j * gridW + i;
        if (E[k] === E[k]) continue; // already set by a neighbour sharing the edge
        const px = x0 + i * dx;
        const l1 = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / det, l2 = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / det, l3 = 1 - l1 - l2;
        if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
        E[k] = l1 * A.z + l2 * B.z + l3 * C.z;
      }
    }
  }
  // TASKS.csv #3034 (review #2876 via #2990: 2,618 / 1,437 / 1,071 collars with no ground at 200 / 513 / 1,025 nodes) — a point reads ground
  // only when the four nodes of its cell all hold a value (terrainGroundAt / terrainFillAt). A collar on the edge of its drilled patch, or on
  // a single drill line (thin triangles no node falls in, or long-edged ones dropped between patches), had a corner outside every kept
  // triangle. Those corners take the inverse-distance mean of the points in the cells around them: every point has ground, from points
  // within one node spacing, and no ground is invented further out. Each point carries its ground to the corner along its own slope (the
  // area-weighted slope of its kept triangles: a plane comes back exactly), flat when it has none (a lone hole) or only slivers (a drill
  // line); a corner beside several points takes their inverse-distance mean.
  let pointNodes = 0;
  {
    const acc = new Map(); // node -> [sum w, sum w z]
    const minArea = 0.05 * dx * dy;
    for (let pi = 0; pi < P.length; pi++) {
      const p = P[pi];
      const sloped = gArea[pi] >= minArea, sx = sloped ? gX[pi] / gArea[pi] : 0, sy = sloped ? gY[pi] / gArea[pi] : 0;
      const fi = (p.x - x0) / dx, fj = (y1 - p.y) / dy;
      const ia = Math.max(0, Math.min(gridW - 1, Math.floor(fi))), ja = Math.max(0, Math.min(gridH - 1, Math.floor(fj)));
      for (const j of [ja, Math.min(gridH - 1, ja + 1)]) for (const i of [ia, Math.min(gridW - 1, ia + 1)]) {
        const k = j * gridW + i;
        if (E[k] === E[k]) continue;
        const nx = x0 + i * dx, ny = y1 - j * dy, d2 = (nx - p.x) ** 2 + (ny - p.y) ** 2, wgt = 1 / Math.max(d2, 1e-6);
        const z = p.z + sx * (nx - p.x) + sy * (ny - p.y);
        const a = acc.get(k);
        if (a) { a[0] += wgt; a[1] += wgt * z; } else acc.set(k, [wgt, wgt * z]);
      }
    }
    for (const [k, [sw, swz]] of acc) { E[k] = swz / sw; pointNodes++; }
  }
  // TASKS.csv #3338 — each ground node's distance to its nearest point (Delaunay.find, walking from the last node's answer), the nodes beyond
  // `reach` blanked, and the reach of what is left
  const reachM = reach === "auto" ? Math.max(REACH_SPACINGS * (spacingM > 0 ? spacingM : collarSpacing(P) || sorted[sorted.length >> 1]), 2 * Math.max(dx, dy), REACH_FLOOR_M) : Number(reach) > 0 ? Number(reach) : null;
  let beyondReach = 0, reachMaxM = 0, reachMedianM = 0;
  {
    const dist = new Float32Array(gridW * gridH);
    let n = 0, hint = 0;
    for (let j = 0; j < gridH; j++) for (let i = 0; i < gridW; i++) {
      const k = j * gridW + i;
      if (E[k] !== E[k]) continue;
      const px = x0 + i * dx, py = y1 - j * dy;
      hint = del.find(px, py, hint);
      const d = Math.hypot(P[hint].x - px, P[hint].y - py);
      if (reachM && d > reachM) { E[k] = NaN; beyondReach++; continue; }
      dist[n++] = d;
      if (d > reachMaxM) reachMaxM = d;
    }
    if (n) { const s = dist.subarray(0, n).sort(); reachMedianM = s[n >> 1]; }
  }
  const fill = fillNoData(Array.from(E));
  return {
    // no noDataNote: demFill's sentence is about reprojection corners and failed tiles; the caller says "outside the points"
    bbox: [x0, y0, x1, y1], gridW, gridH, elevations: fill.elevations, noDataMask: fill.noDataMask,
    stats: { points: P.length, given: raw.length, densifyStepM: step, halfCellM: halfCell, densifyCapped: step > halfCell, triangles: kept, longDropped: dropped, maxEdgeM: maxEdge, flatPct: kept ? (100 * flat) / kept : 0, cellM: Math.max(dx, dy), filledPct: fill.filledPct || 0, filledCount: fill.filledCount || 0, fillValue: fill.fillValue, pointNodes, spacingM, gridFromSpacing: gridMax > chosen, nodes: gridMax, reachM, beyondReach, reachMaxM, reachMedianM }, // reach*: #3338; densify*: #986; pointNodes: #3034; spacingM / gridFromSpacing / nodes: #3036
  };
}

// a table of points -> { x, y, z } columns guessed from the headers (x / easting / e, y / northing / n, z / elevation /
// rl / height); null for a column it cannot find
export function guessXYZ(headers) {
  const norm = (h) => String(h).trim().toLowerCase().replace(/[\s_()-]+/g, "");
  const find = (names) => headers.find((h) => names.includes(norm(h))) ?? null;
  // TASKS.csv #1599 (review #1497, Lawyers) — the surface-sample spellings too (importHelpers SURFACE_XY_ALIASES: e_utm / n_utm,
  // utm_east, x_utm) and elev_m / elev_dem_m; a header starting "elev" when nothing else matched. The soils CSV was refused.
  const z = find(["z", "elev", "elevation", "elevationm", "elevm", "elevdemm", "elevdem", "rl", "height", "alt", "altitude", "zm", "h", "zutm"])
    ?? headers.find((h) => norm(h).startsWith("elev")) ?? null;
  return {
    x: find(["x", "east", "easting", "e", "utme", "eutm", "utmeast", "xutm", "eastingm", "xm", "lon", "longitude"]),
    y: find(["y", "north", "northing", "n", "utmn", "nutm", "utmnorth", "yutm", "northingm", "ym", "lat", "latitude"]),
    z,
  };
}

// TASKS.csv #986 — the same in a worker (a fresh one per build: it runs once per file); here when no worker can start
export function terrainFromPointsAsync(input, opts) {
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL("./terrainFromPoints.worker.js", import.meta.url), { type: "module" }); } catch { try { resolve(terrainFromPoints(input, opts)); } catch (e) { reject(e); } return; }
    w.onmessage = (e) => { w.terminate(); if (e.data.failed) reject(new Error(e.data.failed)); else resolve(e.data.res); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); try { resolve(terrainFromPoints(input, opts)); } catch (err) { reject(err); } };
    w.postMessage({ input, opts });
  });
}
