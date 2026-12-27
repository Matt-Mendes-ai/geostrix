// TASKS.csv #5756 — the tonnes of "Shell at this range" from its blocks' own densities, where its block model carries one per block (Grade-tonnage's "Keep this density with
// the block model"): the shell had one typed density for all of it, and Grade-tonnage each block's. A block with no density gives no tonnes and is counted apart, as there.
import { blockDensities } from "./blockDensity.js"; // TASKS.csv #5762
import { blocksOnce } from "./repeatedBlocks.js"; // TASKS.csv #5761
import { shellAsMade, shellCells, shellFigure, shellModel } from "./shellVolume.js";
import { voxelShell } from "./voxelShell.js";

// -> { tonnes, mean (t/m³, by volume), min, max, none (blocks without a density) } | null: not such a shell, no densities, or its model is not as it was
export function shellTonnes(s, models) {
  const m3 = shellFigure(s)?.m3, p = s?.params, whole = m3 > 0 ? shellModel(p, models) : null, model = whole?.cells ? { ...whole, cells: shellCells(p, whole) } : null;
  if (!model?.cells?.some((c) => c.density > 0) || !shellAsMade(s, models)) return null;
  const { cells, differ } = blocksOnce(model.cells);
  if (differ) return null; // two rows of one block that differ: no tonnage, as in Grade-tonnage
  const lo = p.rangeLow ?? -Infinity, hi = p.rangeHigh ?? Infinity;
  const of = p.largestBodyOnly ? voxelShell(model, { lo, hi, largestOnly: true }, { blocksOnly: true }) : cells.filter((c) => Number.isFinite(c.value) && c.value >= lo && c.value <= hi);
  if (!of || (p.largestBodyOnly && of.length !== p.cellsKept)) return null;
  return blockDensities(of);
}
