// TASKS.csv #51 — vector geoprocessing: Delaunay triangulation / Voronoi tessellation of a 2D point
// set, plus the one classic geostatistics application of it that's directly useful in mineral
// exploration: polygonal (Voronoi-area) declustering. Clustered infill drilling or resampling
// over-represents whatever grade happened to be there, biasing a naive mean; weighting each sample
// by its Voronoi cell's area (a tightly-clustered sample gets a small cell = small weight, an
// isolated sample gets a large cell = large weight) is a standard, well-understood correction
// (Isaaks & Srivastava, "An Introduction to Applied Geostatistics", ch. 19) that needs nothing more
// than the tessellation itself — no separate "zone" polygons to import, which keeps this usable
// immediately on whatever points/collars are already loaded rather than gated behind shapefile
// import (#79/#80, still Planned).
import { Delaunay } from "d3-delaunay";
import { medianSpacing } from "./viewer/surfaceSymbols.js"; // TASKS.csv #1428

// Clips Voronoi cells to `bounds` ({xmin,ymin,xmax,ymax}); pass a padded bbox derived from the point
// set so edge points get a finite (if arbitrary) cell instead of an unbounded one — Voronoi cells on
// the convex hull are open regions, and d3-delaunay's clip requires an explicit bounding box.
export function voronoiTessellation(points, bounds) {
  if (!points.length) return { cells: [], delaunay: null, voronoi: null };
  const delaunay = Delaunay.from(points, (p) => p.x, (p) => p.y);
  const voronoi = delaunay.voronoi([bounds.xmin, bounds.ymin, bounds.xmax, bounds.ymax]);
  const cells = points.map((p, i) => {
    const poly = voronoi.cellPolygon(i);
    return { point: p, index: i, polygon: poly, area: poly ? polygonArea(poly) : 0 };
  });
  return { cells, delaunay, voronoi };
}

// Shoelace formula. `polygon` is d3's cellPolygon output: an array of [x,y] pairs, first === last.
export function polygonArea(polygon) {
  let sum = 0;
  for (let i = 0; i < polygon.length - 1; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

// TASKS.csv #126 — mineral claim/tenure area, in hectares. `polylines` is a boundary's own shape ({x,y}[][], one array per
// part), not pre-closed (real .ply files don't always repeat the first vertex). TASKS.csv #1970 — a ring inside an odd number
// of the other rings is a hole and is taken away (it used to be added: a claim with an excluded inner block over-reported by
// the hole). Parts that overlap without nesting are not unioned: each claim card is now one feature of its file, so a
// feature's own rings are what is measured. Bounding boxes skip most containment tests; the result is kept per shape.
const areaCache = new WeakMap();
export function boundaryAreaHectares(polylines) {
  if (!polylines) return 0;
  const hit = areaCache.get(polylines);
  if (hit != null) return hit;
  const rings = [];
  for (const pts of polylines) {
    if (!pts || pts.length < 3) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    const closed = pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y ? pts : [...pts, pts[0]];
    rings.push({ pts, area: polygonArea(closed.map((p) => [p.x, p.y])), x0, y0, x1, y1 });
  }
  let m2 = 0;
  rings.forEach((r, i) => {
    // TASKS.csv #4733 — nested only when the whole ring is inside (pointInPolygon.js ringInside), not its first vertex: a part overlapping a
    // larger one was taken away whenever it started inside
    let depth = 0;
    rings.forEach((o, k) => { if (k !== i && o.area > r.area && r.x0 >= o.x0 && r.x1 <= o.x1 && r.y0 >= o.y0 && r.y1 <= o.y1 && ringInside(r.pts, o.pts)) depth++; });
    m2 += depth % 2 ? -r.area : r.area;
  });
  const ha = Math.max(0, m2) / 10000;
  areaCache.set(polylines, ha);
  return ha;
}

// pointInPolygon / pointInBoundary live in pointInPolygon.js (TASKS.csv #903: the 3D View needs them at startup,
// and this module's d3-delaunay import should not come along); re-exported here for the existing callers.
export { pointInPolygon, pointInBoundary } from "./pointInPolygon.js";
import { ringInside } from "./pointInPolygon.js"; // TASKS.csv #4733
import { positionMeans } from "./voronoiDecluster.js"; // TASKS.csv #5550

// Padded bounding box: geoprocessing.js's own helper rather than reusing a raster/section bbox
// helper, since those pad in pixel/SVG space — this pads in world units, sized relative to point
// spread rather than a fixed constant, so it behaves reasonably from drillhole-collar spacing (tens
// of metres) up to district-scale point sets (kilometres).
// TASKS.csv #1428 (review #1352) — the pad is half the median nearest-neighbour spacing: a 15 % pad gave every edge station of a
// regular grid a cell far larger than the inner ones, so a perfectly regular grid "declustered" to 0.481 against a naive 1.55.
// padFrac: the old fraction of the spread, used only when a spacing cannot be measured (fewer than 2 distinct points).
export function paddedBounds(points, padFrac = 0.15) {
  // Plain loop, not Math.min(...xs)/Math.max(...xs) — spreading a large point set (a real geophysics
  // survey or assay dataset run through this module's Voronoi declustering can have well over 100k
  // points) as individual call arguments can exceed the JS engine's argument-count limit and crash
  // with "Maximum call stack size exceeded" (found and fixed for the same reason in voxel.js during
  // the UBC-mesh-import coarsening work — see that file's cellValueRange comment for the full story).
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const p of points) {
    if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x;
    if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y;
  }
  const w = xmax - xmin || 1, h = ymax - ymin || 1;
  const sp = medianSpacing(points.map((p) => [p.x, p.y]));
  const padX = Number.isFinite(sp) && sp > 0 ? sp / 2 : w * padFrac, padY = Number.isFinite(sp) && sp > 0 ? sp / 2 : h * padFrac;
  return { xmin: xmin - padX, ymin: ymin - padY, xmax: xmax + padX, ymax: ymax + padY };
}

// Polygonal (Voronoi-area) declustering. `points` need {x, y, value}. Returns both the naive mean
// (what you'd get ignoring spatial clustering) and the area-weighted declustered mean, plus per-point
// weights so callers can render/inspect them. Points with a non-finite value are excluded from the
// statistics but still occupy space in the tessellation (their presence still affects neighbors'
// cell shapes, same as it would physically).
export function declusteredStats(points, bounds) {
  const mean = positionMeans(Float64Array.from(points, (p) => p.x), Float64Array.from(points, (p) => p.y), Float64Array.from(points, (p) => (Number.isFinite(p.value) ? p.value : NaN))); // TASKS.csv #5550
  const { cells } = voronoiTessellation(mean.shared ? points.map((p, i) => ({ ...p, value: mean.vs[i] })) : points, bounds || paddedBounds(points));
  const valid = cells.filter((c) => Number.isFinite(c.point.value) && c.area > 0);
  const totalArea = valid.reduce((s, c) => s + c.area, 0);
  const weighted = valid.map((c) => ({ ...c, weight: totalArea > 0 ? c.area / totalArea : 0 }));
  const n = valid.length;
  const naiveMean = n ? valid.reduce((s, c) => s + c.point.value, 0) / n : null;
  const declusteredMean = totalArea > 0 ? weighted.reduce((s, c) => s + c.point.value * c.weight, 0) : null;
  // Weighted variance (reliability weights form): sum(w*(v-mean)^2) / (1 - sum(w^2)), the standard
  // bias-corrected estimator for unequal weights (naive sum(w*(v-mean)^2) understates variance when
  // weights aren't uniform).
  let declusteredStd = null;
  if (declusteredMean !== null && n > 1) {
    const sumW2 = weighted.reduce((s, c) => s + c.weight * c.weight, 0);
    const denom = 1 - sumW2;
    if (denom > 1e-9) {
      const num = weighted.reduce((s, c) => s + c.weight * (c.point.value - declusteredMean) ** 2, 0);
      declusteredStd = Math.sqrt(num / denom);
    }
  }
  return { cells: weighted, n, totalArea, naiveMean, declusteredMean, declusteredStd };
}
