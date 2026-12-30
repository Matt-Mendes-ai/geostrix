// TASKS.csv #6083 — a magnetic inversion's cells beside a sensor end at the ground (python-sidecar ground_cut.py): the same bottom face, a lower top. The model says how
// many (`cutCells`), and its cells hold what they are: drawn, cut by a section, sampled and measured as cut. What needs ONE regular grid (a UBC or OMF file, a shell's
// lattice, the join of two models, the plan's levels) reads them whole, here. The inversion's cells are cubes, so a cell's whole height is its width times the
// tallest height-to-width ratio of the model (1, or another number after a move to a grid in feet).
const kept = new WeakMap();
export function wholeCells(model) {
  const cells = model?.cells;
  if (!(model?.cutCells > 0) || !cells?.length) return cells;
  let whole = kept.get(cells);
  if (!whole) {
    let ratio = 0;
    for (const c of cells) { const r = c.dz / c.dx; if (r > ratio) ratio = r; }
    whole = cells.map((c) => { const dz = c.dx * ratio; return c.dz < dz * (1 - 1e-5) ? { ...c, z: c.z + (dz - c.dz) / 2, dz } : c; });
    kept.set(cells, whole);
  }
  return whole;
}
// said in a file that holds whole cells only (English, as every export)
export const wholeCellsNote = (model) => (model?.cutCells > 0 ? `${model.cutCells} cells beside sensors end at the ground in GeoStrix; here they are whole, so they stand above it.` : "");
