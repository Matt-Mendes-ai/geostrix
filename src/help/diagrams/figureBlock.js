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
