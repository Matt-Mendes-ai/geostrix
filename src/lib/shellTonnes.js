// TASKS.csv #5756 — the tonnes of "Shell at this range" from its blocks' own densities, where its block model carries one per block (Grade-tonnage's "Keep this density with
// the block model"): the shell had one typed density for all of it, and Grade-tonnage each block's. A block with no density gives no tonnes and is counted apart, as there.
import { blockVolume } from "./blockVolume.js";
import { blocksOnce } from "./repeatedBlocks.js"; // TASKS.csv #5761
import { shellAsMade, shellFigure, shellModel } from "./shellVolume.js";
import { voxelShell } from "./voxelShell.js";

// -> { tonnes, mean (t/m³, by volume), min, max, none (blocks without a density) } | null: not such a shell, no densities, or its model is not as it was
export function shellTonnes(s, models) {
  const m3 = shellFigure(s)?.m3, p = s?.params, model = m3 > 0 ? shellModel(p, models) : null;
  if (!model?.cells?.some((c) => c.density > 0) || !shellAsMade(s, models)) return null;
  const { cells, differ } = blocksOnce(model.cells);
  if (differ) return null; // two rows of one block that differ: no tonnage, as in Grade-tonnage
  const lo = p.rangeLow ?? -Infinity, hi = p.rangeHigh ?? Infinity;
  const of = p.largestBodyOnly ? voxelShell(model, { lo, hi, largestOnly: true }, { blocksOnly: true }) : cells.filter((c) => Number.isFinite(c.value) && c.value >= lo && c.value <= hi);
  if (!of || (p.largestBodyOnly && of.length !== p.cellsKept)) return null;
  let tonnes = 0, vol = 0, none = 0, min = Infinity, max = -Infinity;
  for (const c of of) {
    if (!(c.density > 0)) { none++; continue; }
    const v = blockVolume(c); tonnes += v * c.density; vol += v;
    if (c.density < min) min = c.density; if (c.density > max) max = c.density;
  }
  return vol > 0 ? { tonnes, mean: tonnes / vol, min, max, none } : null;
}
