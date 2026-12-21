// TASKS.csv #5206 (the figure standard: a Block Diagram when depth, orientation or projection matters) — the geometry of a schematic oblique view: a box, a plane in it and traces through it.
// Pure, no imports; figureBlock.jsx draws it. Axes: x to the right, y up, z into the page; the depth axis is drawn up and to the right at `angle` degrees, `k` times its length (a cabinet view:
// k 0.5, 30-45 degrees), so the front face keeps its true shape and the figure is a sketch, never a measurement: it carries the word Schematic.
export function oblique({ x = 0, y = 0, k = 0.5, angle = 35 } = {}) {
  const a = (angle * Math.PI) / 180, dx = k * Math.cos(a), dy = k * Math.sin(a);
  return ([px, py, pz = 0]) => [x + px + pz * dx, y - py - pz * dy];
}
// the three faces of a box of width w, height h and depth d at the origin: the front, the top and the right side, each a closed list of [x, y]
export function blockFaces(project, { w, h, d }) {
  const P = (a, b, c) => project([a, b, c]);
  return { front: [P(0, 0, 0), P(w, 0, 0), P(w, h, 0), P(0, h, 0)], top: [P(0, h, 0), P(w, h, 0), P(w, h, d), P(0, h, d)], side: [P(w, 0, 0), P(w, 0, d), P(w, h, d), P(w, h, 0)] };
}
// a vertical plane across the box at depth z (a section plane, a slab face): x0..x1 across, y0..y1 down from the top
export const planeQuad = (project, { x0, x1, y0, y1, z }) => [project([x0, y0, z]), project([x1, y0, z]), project([x1, y1, z]), project([x0, y1, z])];
// a polyline through 3D points (a drillhole trace); `pts` are [x, y, z]
export const polyline = (project, pts) => pts.map((p) => project(p));
export const pointsAttr = (pts) => pts.map(([x, y]) => `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`).join(" ");
// TASKS.csv #5215 B2 — the rock-layer stack as a Block Diagram: a box, two layer tops that dip gently (y = y0 + slope * x, y up from the base), and four drillholes down through it
// at depths z. Every hole crosses every top: that is a measured contact (a filled dot). Between the holes the top is inferred (dashed). Pure geometry, a sketch, never a measurement.
export function layerStack() {
  const w = 120, h = 60, d = 50;
  const surfaces = [{ y0: 44, slope: -0.1 }, { y0: 26, slope: -0.08 }]; // the younger top above the older; both fall to the right
  const holes = [{ x: 18, z: 8 }, { x: 48, z: 34 }, { x: 80, z: 12 }, { x: 104, z: 38 }];
  const contacts = [];
  holes.forEach((hole, hi) => surfaces.forEach((s, si) => contacts.push({ hole: hi, surface: si, pt: [hole.x, s.y0 + s.slope * hole.x, hole.z] })));
  return { w, h, d, surfaces, holes, contacts };
}
// TASKS.csv #5294 — the drill holes in the oblique block of the drop-zone pictures (components/DropDiagram.jsx, the Help's N1 and N3 in help/diagrams/pictures.jsx). A user, on the 3D View's
// "Your data" card: the holes were "all f'd up". They were drawn on the block's front face from its top edge, with a second set of collars (and pins standing up from them) on the top at the other
// end, one of them past the top's back edge. Now a hole is a collar ON the top surface (u across, v back; both 0..100 on the top's square) and a trace that goes down from it INSIDE the box:
// h down, 0..BLOCK_H, and every hole leans back (v) by the same amount per unit of depth, so the dips agree. Coordinates are the picture's own (viewBox 0 0 224 122); the top's mapping is
// the matrix DropDiagram.jsx's Block draws content with. Pure; test/blockHoles5294.test.mjs holds every set to: collar inside the top's edges, every point of the trace inside the block's outline,
// the end inside the depth and the square, one dip, holes apart, and clear of the assay plot's inset.
export const BLOCK_TOP = [[18, 46], [116, 22], [206, 46], [108, 70]];
export const BLOCK_OUTLINE = [[18, 46], [116, 22], [206, 46], [206, 88], [108, 112], [18, 88]];
export const BLOCK_H = 42; // the front and side faces' height
export const topPoint = (u, v) => [18 + 0.9 * u + 0.98 * v, 46 + 0.24 * u - 0.24 * v];
export const HOLE_LEAN = 0.35; // every hole's lean toward the back, per unit of depth
export const drillHole = ({ u, v, len }) => ({ u, v, len, at: (f) => { const [x, y] = topPoint(u, v + HOLE_LEAN * len * f); return [x, y + len * f]; } }); // at(f): f 0 at the collar, 1 at the end of the trace
// the holes each picture draws: drop = the 3D View's, plot = the assay card's (clear of the ternary inset at the right), section = the Layout card's (across its section sheet),
// support = Help N1 (through the body's lens), lands = Help N3 (collars inside the layer's outline)
// (separate exports, so the Help-only sets stay out of the startup chunk that draws the drop boxes)
export const DROP_HOLES = [{ u: 20, v: 34, len: 36 }, { u: 48, v: 28, len: 30 }, { u: 76, v: 36, len: 34 }];
export const PLOT_HOLES = [{ u: 24, v: 34, len: 34 }, { u: 56, v: 30, len: 30 }];
export const SECTION_HOLES = [{ u: 39, v: 31, len: 34 }, { u: 69, v: 44, len: 32 }];
export const SUPPORT_HOLES = [{ u: 29, v: 12, len: 36 }, { u: 52, v: 12, len: 38 }, { u: 70, v: 12, len: 38 }, { u: 88, v: 88, len: 28 }];
export const LANDS_HOLES = [{ u: 51, v: 72, len: 30 }, { u: 73, v: 73, len: 26 }, { u: 80, v: 84, len: 22 }];
export const BLOCK_SETS = { drop: DROP_HOLES, plot: PLOT_HOLES, section: SECTION_HOLES, support: SUPPORT_HOLES, lands: LANDS_HOLES };
// a point inside a polygon, at least `margin` from every edge (the pictures' own units)
export function insidePolygon([px, py], poly, margin = 0) {
  let inside = false, nearest = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, t = Math.max(0, Math.min(1, ((px - xi) * dx + (py - yi) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(px - (xi + t * dx), py - (yi + t * dy)));
  }
  return inside && nearest >= margin;
}
