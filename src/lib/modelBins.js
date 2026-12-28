// TASKS.csv #5944 — how many blocks have each value: n equal steps from the model's min to its max, equal log steps for a log model, as the range line under it runs.
// A block beyond the colour range counts in the end bar, as the range's end keeps it. Empty when there is nothing to spread.
import { voxelCellCounted } from "./viewer/geomath.js";

export function modelBins(model, n = 30) {
  const { min, max } = model || {}, log = !!model?.logScale && min > 0;
  if (!(max > min) || model.valueLabels) return [];
  const at = log ? Math.log10 : (v) => v, lo = at(min), span = at(max) - lo, out = new Array(n).fill(0);
  for (const c of model.cells || []) {
    if (!Number.isFinite(c.value) || !voxelCellCounted(model, c)) continue;
    const v = Math.min(max, Math.max(min, c.value));
    out[Math.min(n - 1, Math.floor((n * (at(v) - lo)) / span))]++;
  }
  return out;
}
