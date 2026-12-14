// Point in polygon tests, split out of geoprocessing.js (TASKS.csv #903) so the 3D View can use them without loading
// d3-delaunay at startup. Pure, no dependencies.

// TASKS.csv #124 — QGIS-specialist audit finding: "No way to select all collars within a polygon...
// A generic spatial 'select by location' against boundaries/rasters ... is missing." Standard
// ray-casting point-in-polygon test (even-odd rule) — doesn't need the loop pre-closed (an edge from
// the last vertex back to the first is implicit in the loop below regardless of whether the source
// data repeats it), same "don't require callers to pre-close a real .ply/.dxf boundary" tolerance
// boundaryAreaHectares above already has.
export function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    const intersects = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

// A boundary can have multiple parts (a non-contiguous claim, or a real multi-polygon .ply/.dxf export). TASKS.csv #1976 — a part
// lying inside another part is a hole (and a part inside a hole an island), as boundaryAreaHectares counts them since #1970: a
// point is inside when the most deeply nested part holding it sits at an even depth. Parts that overlap without nesting both
// stay depth 0, so their overlap is inside. Each part's depth and bounding box are worked out once per shape and kept.
const ringCache = new WeakMap();
function ringsOf(polylines) {
  let rings = ringCache.get(polylines);
  if (rings) return rings;
  rings = [];
  for (const pts of polylines) {
    if (!pts || pts.length < 3) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const p = pts[i];
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      a += (pts[j].x - p.x) * (pts[j].y + p.y);
    }
    rings.push({ pts, x0, y0, x1, y1, area: Math.abs(a / 2), depth: 0 });
  }
  // TASKS.csv #4733 — nested only when the WHOLE ring is inside the other (its box inside the other's, no vertex outside, no edge crossing):
  // the first vertex alone made a part overlapping a larger one a hole whenever it started inside, so the start vertex decided the shape
  const boxIn = (r, o) => r.x0 >= o.x0 && r.x1 <= o.x1 && r.y0 >= o.y0 && r.y1 <= o.y1;
  rings.forEach((r) => { r.depth = rings.filter((o) => o !== r && o.area > r.area && boxIn(r, o) && ringInside(r.pts, o.pts)).length; });
  ringCache.set(polylines, rings);
  return rings;
}
// #4733 — is ring `r` inside ring `o` (touching its edge allowed)? Every vertex inside or on o, at least one strictly inside or an edge's
// midpoint inside, and no edge of r properly crossing an edge of o (a concave o: all of r's corners inside, an edge spanning a notch)
function onSegment(px, py, ax, ay, bx, by) {
  const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax), len2 = (bx - ax) ** 2 + (by - ay) ** 2;
  if (!len2) return px === ax && py === ay; // a repeated closing vertex: a point, not a line
  if (cr * cr > 1e-18 * len2 * len2) return false;
  const d = (px - ax) * (bx - ax) + (py - ay) * (by - ay);
  return d >= 0 && d <= len2;
}
function onRing(px, py, o) { for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (onSegment(px, py, o[j].x, o[j].y, o[i].x, o[i].y)) return true; return false; }
function properCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
export function ringInside(r, o) {
  let strictly = false;
  for (const p of r) {
    if (onRing(p.x, p.y, o)) continue;
    if (!pointInPolygon(p.x, p.y, o)) return false;
    strictly = true;
  }
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], ex0 = Math.min(a.x, b.x), ex1 = Math.max(a.x, b.x), ey0 = Math.min(a.y, b.y), ey1 = Math.max(a.y, b.y);
    for (let k = 0, m = o.length - 1; k < o.length; m = k++) {
      const c = o[m], d = o[k];
      if (Math.max(c.x, d.x) < ex0 || Math.min(c.x, d.x) > ex1 || Math.max(c.y, d.y) < ey0 || Math.min(c.y, d.y) > ey1) continue;
      if (properCross(a, b, c, d)) return false;
    }
    // a ring whose corners all lie on o's edge: its edges' midpoints say whether it runs inside
    if (!strictly) { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (!onRing(mx, my, o)) { if (!pointInPolygon(mx, my, o)) return false; strictly = true; } }
  }
  return strictly;
}
export function pointInBoundary(x, y, polylines) {
  if (!polylines?.length) return false;
  let deepest = -1;
  for (const r of ringsOf(polylines)) if (r.depth > deepest && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && pointInPolygon(x, y, r.pts)) deepest = r.depth;
  return deepest >= 0 && deepest % 2 === 0;
}
