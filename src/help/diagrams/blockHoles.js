// TASKS.csv #5294 — the part of the block's drill-hole geometry the STARTUP chunk needs (components/DropDiagram.jsx draws the 3D View's, the assay card's and the section card's drop boxes).
// Kept apart from figureBlock.js on purpose: a module goes into a chunk whole, so importing figureBlock.js from DropDiagram put all of it (oblique, blockFaces, layerStack, the Help-only hole
// sets, 1.1 kB) in the entry chunk. The rest of the geometry, and its explanation, is in figureBlock.js. A hole is [u, v, len]: collar u across and v back on the top's square (0..100), len down.
export const topPoint = (u, v) => [18 + 0.9 * u + 0.98 * v, 46 + 0.24 * u - 0.24 * v];
export const HOLE_LEAN = 0.35; // every hole's lean toward the back, per unit of depth
export const drillHole = ([u, v, len]) => (f) => { const [x, y] = topPoint(u, v + HOLE_LEAN * len * f); return [x, y + len * f]; }; // the point f of the way down (0 the collar, 1 the end)
export const DROP_HOLES = [[20, 34, 36], [48, 28, 30], [76, 36, 34]];
export const PLOT_HOLES = [[24, 34, 34], [56, 30, 30]];
export const SECTION_HOLES = [[39, 31, 34], [69, 44, 32]];
