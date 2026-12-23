// TASKS.csv #5247 (Matt, 2026-12-18) — the one-click Plan map sheet draws the VISIBLE map layers (geology polygons, incrop / contact lines, point layers) and boundaries under the holes, with a
// legend entry each, as Maps > Snapshot to Layout carries them (mapSnapshot.js). Here they are VECTOR (the sheet is an SVG, so the PDF keeps lines and fills sharp), drawn in the frame's own px.
//
// Performance first (a geology map can hold 50,000 polygons and a million vertices; the SVG must not get a node per feature):
//  - one <path> per (layer, class, kind), whatever the feature count: a class's polygons are one nonzero path, outer rings wound one way and holes the other, so overlaps never cancel (#5421);
//  - a feature's box is measured once (cached per layer) and a feature outside the frame costs one comparison, never a vertex;
//  - a vertex less than MIN_STEP_PX from the last one kept is dropped, a ring that collapses under 3 vertices is dropped, a feature narrower than TINY_PX on both sides is not drawn, and one under
//    SMALL_PX on both sides is its box (a 3 px unit is the same dot with 14 vertices or 4);
//  - coordinates are rounded to 0.1 px and written as steps from the last vertex (a few bytes a vertex).
// Pure: no DOM, no React. Frame px: x right, y down, the plan's own mapping (drillPlanGeometry: w / 2 + (x - cx) * ppm, h / 2 - (y - cy) * ppm).
import { layerCategoryValue } from "./mapLayers.js";
import { mapLayerLegendGroups, boundaryLegendGroups } from "./legendGroups.js";
import { pxPerMetre } from "./pagePxScale.js";
import { FIG_VALUES, FIG_PX } from "../help/diagrams/figureStyle.js"; // TASKS.csv #5206 — the Modern Atlas figure standard: context slate, boundary weight

export const MIN_STEP_PX = 0.4, TINY_PX = 0.5, SMALL_PX = 2.5, POINT_PX = 3.2, LINE_PX = FIG_PX.boundary, OUTLINE_PX = FIG_PX.context / 2; // a line is the standard's boundary weight (1.5 px), a polygon's outline half its context weight
const FALLBACK_FILL = "#e2a63c"; // the layer colour the Maps plan falls back to
export const OUTLINE = FIG_VALUES.light.context; // a polygon's outline unless its class has its own: the standard's context slate

// the world rectangle [x0, y0, x1, y1] a drill plan element shows
export function planWorldRect(el) {
  const ppm = pxPerMetre(el?.scale), w = (el?.w || 600) / ppm, h = (el?.h || 400) / ppm, cx = el?.centre?.x ?? 0, cy = el?.centre?.y ?? 0;
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}
const hitBox = (b, r) => b[2] >= r[0] && b[0] <= r[2] && b[3] >= r[1] && b[1] <= r[3];
// a line has a segment whose box meets the rectangle (the whole line's box also meets it when a long line only passes the frame's corner: the legend must not list what the frame does not show)
// closed: the side from the last point back to the first counts too
function lineHits(pts, r, x = (p) => p[0], y = (p) => p[1], closed = false) {
  for (let i = closed ? 0 : 1; i < pts.length; i++) {
    const prev = pts[i ? i - 1 : pts.length - 1], ax = x(prev), ay = y(prev), bx = x(pts[i]), by = y(pts[i]);
    if (Math.max(ax, bx) >= r[0] && Math.min(ax, bx) <= r[2] && Math.max(ay, by) >= r[1] && Math.min(ay, by) <= r[3]) return true;
  }
  return false;
}

// feature boxes, measured once per layer (the layer's features array is replaced when it is edited, so the cache follows)
const boxCache = new WeakMap();
function boxesOf(layer) {
  let b = boxCache.get(layer.features);
  if (b) return b;
  b = (layer.features || []).map((f) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const part of f.parts || []) for (const p of part) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    return [x0, y0, x1, y1];
  });
  boxCache.set(layer.features, b);
  return b;
}
const boundaryBoxCache = new WeakMap();
function boundaryBoxes(b) {
  let c = boundaryBoxCache.get(b);
  if (c) return c;
  c = (b.polylines || []).map((pl) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pl) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    return [x0, y0, x1, y1];
  });
  boundaryBoxCache.set(b, c);
  return c;
}

// TASKS.csv #5421 — as the 3D View (#408): no closedFlags means every polyline is a loop
const loop = (b, i) => b.polylines[i].length > 2 && (Array.isArray(b.closedFlags) ? !!b.closedFlags[i] : true);

// a layer or boundary is drawn only while it is visible (a hidden one is never drawn, whatever the sheet remembers)
export const visibleMapLayers = (mapLayers) => (mapLayers || []).filter((l) => l.visible !== false && l.features?.length);
export const visibleBoundaries = (boundaries) => (boundaries || []).filter((b) => b.visible !== false && (b.polylines || []).some((pl) => pl.length > 1));

// the legend of what the frame draws: the layers with a feature whose box meets the frame (a class is listed when such a feature has it), then the boundaries that do; mapIds / boundaryIds: what the sheet
// remembers it drew, so a layer switched on afterwards is not added behind a legend that does not list it
export function planLayerLegend({ mapLayers, boundaries, rect }) {
  const layers = [], maps = [];
  for (const l of visibleMapLayers(mapLayers)) {
    const bx = boxesOf(l), feats = [], counts = new Map();
    l.features.forEach((f, i) => { if (hitBox(bx[i], rect) && (l.geomType !== "polyline" || (f.parts || []).some((pt) => lineHits(pt, rect)))) { feats.push(f); const v = layerCategoryValue(l, f); counts.set(v, (counts.get(v) || 0) + 1); } });
    if (!feats.length) continue;
    maps.push(l.id);
    const categories = l.styleField && (l.categories || []).length ? l.categories.filter((c) => counts.has(c.value)).map((c) => ({ ...c, count: counts.get(c.value) })) : l.categories;
    layers.push({ ...l, features: feats, categories, allCategories: l.categories });
  }
  const bs = visibleBoundaries(boundaries).filter((b) => boundaryBoxes(b).some((bb, i) => hitBox(bb, rect) && lineHits(b.polylines[i], rect, (p) => p.x, (p) => p.y, loop(b, i))));
  return { groups: [...mapLayerLegendGroups(layers), ...boundaryLegendGroups(bs)], mapIds: maps, boundaryIds: bs.map((b) => b.id) };
}

// Paths are written in TENTHS of a px (integers print and parse fast and short) inside a group scaled by 1 / T (PATH_SCALE); a stroke width is given in tenths too (strokeUnits)
export const T = 10, PATH_SCALE = 1 / T;
const r1 = (v) => Math.round(v * T);
// one ring (or line) as frame tenths [x0, y0, x1, y1, …] with the near vertices dropped; null when fewer than `min` remain
function ringPts(part, X0, Y0, k, min) {
  const pts = [], last = part.length - 1, minStep = MIN_STEP_PX * T;
  let tx = 0, ty = 0;
  for (let i = 0; i <= last; i++) {
    const ux = Math.round((X0 + part[i][0] * k) * T), uy = Math.round((Y0 - part[i][1] * k) * T);
    if (i > 0 && i < last && Math.abs(ux - tx) < minStep && Math.abs(uy - ty) < minStep) continue;
    pts.push(ux, uy);
    tx = ux; ty = uy;
  }
  return pts.length >= min * 2 ? pts : null;
}
// path text: the first vertex absolute and the rest as steps (integers, so no float noise); back: walked from the end
function pathText(pts, close, back = false) {
  const n = pts.length, at = (i) => (back ? n - 2 - i : i);
  let tx = pts[at(0)], ty = pts[at(0) + 1], steps = "";
  const head = `M${tx} ${ty}`;
  for (let i = 2; i < n; i += 2) { const j = at(i); steps += ` ${pts[j] - tx} ${pts[j + 1] - ty}`; tx = pts[j]; ty = pts[j + 1]; }
  return `${head}l${steps.slice(1)}${close ? "z" : ""}`;
}
// TASKS.csv #5421 — which way a ring turns: > 0 as boxPath draws (clockwise on screen)
function turn(pts) {
  let a = 0;
  for (let i = 4; i < pts.length; i += 2) a += (pts[i - 2] - pts[0]) * (pts[i + 1] - pts[1]) - (pts[i] - pts[0]) * (pts[i - 1] - pts[1]);
  return a;
}
const ringBox = (p) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; } return [x0, y0, x1, y1]; };
function inRing(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < p[j] + ((y - p[j + 1]) / (p[i + 1] - p[j + 1])) * (p[i] - p[j])) inside = !inside;
  return inside;
}
// Which rings are holes: a ring inside an odd number of the feature's others. Only a ring whose box holds this one can count, so with many parts
// each box is filed by its size in cells of 2^lx x 2^ly (at most two cells each way), and a ring looks up the one cell of its corner per size in use
// (all pairs took 4.7 s for 20,000 parts). `compared` counts the box pairs looked at (the test).
const FEW_RINGS = 32;
const sizeLevel = (v) => 32 - Math.clz32(v); // the coordinates are whole tenths
// a number per cell; a clash only adds rings to look at (a ring's own cells are neighbours, so it is never listed twice)
const cellKey = (cx, cy) => cx * 67108864 + cy;
function boxFinder(boxes) {
  if (boxes.length <= FEW_RINGS) { const all = [boxes.map((_, i) => i)]; return () => all; }
  const levels = new Map();
  boxes.forEach((b, i) => {
    const lx = sizeLevel(b[2] - b[0]), ly = sizeLevel(b[3] - b[1]), sx = 2 ** lx, sy = 2 ** ly;
    let level = levels.get(lx * 64 + ly);
    if (!level) levels.set(lx * 64 + ly, (level = { lx, ly, sx, sy, cells: new Map() }));
    for (let cx = Math.floor(b[0] / sx); cx <= Math.floor(b[2] / sx); cx++) for (let cy = Math.floor(b[1] / sy); cy <= Math.floor(b[3] / sy); cy++) {
      const key = cellKey(cx, cy), cell = level.cells.get(key);
      if (cell) cell.push(i); else level.cells.set(key, [i]);
    }
  });
  const list = [...levels.values()];
  return (b) => {
    const lx = sizeLevel(b[2] - b[0]), ly = sizeLevel(b[3] - b[1]), found = [];
    for (const l of list) {
      if (l.lx < lx || l.ly < ly) continue; // smaller than this ring: it cannot hold it
      const cell = l.cells.get(cellKey(Math.floor(b[0] / l.sx), Math.floor(b[1] / l.sy)));
      if (cell) found.push(cell);
    }
    return found;
  };
}
export function ringHoles(rings) {
  const holes = new Array(rings.length).fill(false);
  holes.compared = 0;
  if (rings.length < 2) return holes;
  const boxes = rings.map(ringBox), find = boxFinder(boxes);
  for (let i = 0; i < rings.length; i++) {
    const p = rings[i], b = boxes[i], x = (p[0] + p[2]) / 2, y = (p[1] + p[3]) / 2; // the middle of its first side: a ring may touch another at a corner
    let hole = false;
    for (const cell of find(b)) {
      holes.compared += cell.length;
      for (const j of cell) { const o = boxes[j]; if (j !== i && o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3] && inRing(x, y, rings[j])) hole = !hole; }
    }
    holes[i] = hole;
  }
  return holes;
}
// one feature's rings as a nonzero path: holes are wound against the outer rings
function polygonPath(parts, X0, Y0, k) {
  const rings = [];
  for (const part of parts) { const p = ringPts(part, X0, Y0, k, 3); if (p) rings.push(p); }
  const holes = ringHoles(rings);
  let d = "";
  for (let i = 0; i < rings.length; i++) d += pathText(rings[i], true, (turn(rings[i]) < 0) !== holes[i]);
  return d;
}
// a unit too small to show its shape: its box, at least 0.8 px each way
function boxPath(b, X0, Y0, k) {
  const x0 = X0 + b[0] * k, y0 = Y0 - b[3] * k, w = Math.max(0.8, (b[2] - b[0]) * k), h = Math.max(0.8, (b[3] - b[1]) * k);
  return `M${r1(x0)} ${r1(y0)}h${r1(w)}v${r1(h)}h${r1(-w)}z`;
}

// the drawing of the sheet's layers: [{ key, kind: "fill" | "line" | "point", d, colour, opacity, edge?, width }] in draw order (layers, then boundaries). d is in tenths of a frame px
// (draw it inside <g transform="scale(0.1)">, PATH_SCALE); width is in px
// ids: { mapIds, boundaryIds } the sheet remembers (a layer hidden since, or gone, is not drawn: nothing hidden is drawn)
export function planLayerDrawing({ mapLayers, boundaries, ids, el }) {
  const w = el?.w || 600, h = el?.h || 400, ppm = pxPerMetre(el?.scale), cx = el?.centre?.x ?? 0, cy = el?.centre?.y ?? 0, rect = planWorldRect(el);
  const X0 = w / 2 - cx * ppm, Y0 = h / 2 + cy * ppm; // px = X0 + x * ppm; py = Y0 - y * ppm
  const out = [], mapIds = new Set(ids?.mapIds || []), boundaryIds = new Set(ids?.boundaryIds || []);
  for (const l of visibleMapLayers(mapLayers)) {
    if (!mapIds.has(l.id) || !(l.bbox ? hitBox(l.bbox, rect) : true)) continue;
    const bx = boxesOf(l), catBy = new Map((l.categories || []).map((c) => [c.value, c])), fallback = { color: l.color || FALLBACK_FILL, outline: null, visible: true };
    const opacity = Number.isFinite(l.opacity) ? l.opacity : l.geomType === "polygon" || !l.geomType ? 0.6 : 1; // the legend's swatch (mapLayerLegendGroups) is at this opacity
    const lw = Number.isFinite(Number(l.lineWidth)) && Number(l.lineWidth) > 0 ? Math.min(12, Math.max(0.5, Number(l.lineWidth))) : LINE_PX;
    const groups = new Map(); // class key -> { cat, fill, line, point }
    const minPx = TINY_PX / ppm, smallM = SMALL_PX / ppm; // metres under which a feature is too small to show / too small to show its shape
    l.features.forEach((f, i) => {
      const b = bx[i];
      if (!hitBox(b, rect)) return;
      const cat = l.styleField ? (catBy.get(layerCategoryValue(l, f)) || fallback) : fallback;
      if (cat.visible === false) return;
      let g = groups.get(cat);
      if (!g) groups.set(cat, (g = { cat, fill: "", line: "", point: "" }));
      if (l.geomType === "polyline") {
        for (const part of f.parts || []) { const p = part.length > 1 ? ringPts(part, X0, Y0, ppm, 2) : null; if (p) g.line += pathText(p, false); }
      } else if (l.geomType === "point") {
        for (const part of f.parts || []) for (const p of part) g.point += `M${r1(X0 + p[0] * ppm)} ${r1(Y0 - p[1] * ppm)}h0`;
      } else {
        if (b[2] - b[0] < minPx && b[3] - b[1] < minPx) return; // under half a pixel both ways: nothing to see
        if (b[2] - b[0] < smallM && b[3] - b[1] < smallM) { g.fill += boxPath(b, X0, Y0, ppm); return; } // a dot of a unit
        g.fill += polygonPath(f.parts || [], X0, Y0, ppm);
      }
    });
    for (const g of groups.values()) {
      const colour = g.cat.color || l.color || FALLBACK_FILL, key = `${l.id}`;
      const edge = l.showOutlines !== false ? g.cat.outline || OUTLINE : null; // the outline is the same path stroked, not a second copy of it
      if (g.fill) out.push({ key, kind: "fill", d: g.fill, colour, opacity, edge, width: OUTLINE_PX });
      if (g.line) out.push({ key, kind: "line", d: g.line, colour, opacity, width: lw });
      if (g.point) out.push({ key, kind: "point", d: g.point, colour, opacity, width: POINT_PX });
    }
  }
  for (const b of visibleBoundaries(boundaries)) {
    if (!boundaryIds.has(b.id)) continue;
    const bb = boundaryBoxes(b);
    let d = "";
    (b.polylines || []).forEach((pl, i) => { if (pl.length > 1 && hitBox(bb[i], rect)) { const s = ringPts(pl.map((p) => [p.x, p.y]), X0, Y0, ppm, 2); if (s) d += pathText(s, loop(b, i)); } });
    if (d) out.push({ key: `b${b.id}`, kind: "line", d, colour: b.color || FALLBACK_FILL, opacity: 1, width: Number.isFinite(Number(b.lineWidth)) && Number(b.lineWidth) > 0 ? Math.min(12, Math.max(0.5, Number(b.lineWidth))) : LINE_PX });
  }
  return out;
}
