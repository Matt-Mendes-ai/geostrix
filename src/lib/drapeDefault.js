// TASKS.csv #5779 — the part of drapeElevation.js and surfacePlan.js the project store needs at the start: where a flat layer goes with no terrain (#1856 / #1823,
// described in drapeElevation.js). The rest (raster placing and its notes, the plan map) loads on use. Both files re-export what was theirs.
import { maskAirCells } from "./voxelAir.js"; // TASKS.csv #3159: not voxel.js, which put the UBC / block-model parsers in startup
import { median } from "./arrayStats.js";

// The air value of a model saved before air was masked at import (#481 / #1659: Kodiak's chargeability keeps -1 above the ground),
// by the import's own rule, on a copy (the model is not changed), or null
const airCache = new WeakMap();
export function modelAirValue(model) {
  if (!model?.cells) return null;
  if (airCache.has(model)) return airCache.get(model);
  const v = maskAirCells(Float64Array.from(model.cells, (c) => c.value)).value;
  airCache.set(model, v);
  return v;
}

const medianOf = (zs) => { const z = zs.filter(Number.isFinite); return z.length ? median(z) : null; }; // #1114 — the shared median
const meets = (c, b) => !b || (c.x + (c.dx || 0) / 2 >= b[0] && c.x - (c.dx || 0) / 2 <= b[2] && c.y + (c.dy || 0) / 2 >= b[1] && c.y - (c.dy || 0) / 2 <= b[3]);

// The top face of the highest ground (valued, not air) cell of the models, within bbox [xmin, ymin, xmax, ymax] when given, or null
export function modelsTopElevation(voxelModels, bbox = null) {
  let top = -Infinity, name = null;
  for (const m of voxelModels || []) {
    const air = modelAirValue(m);
    for (const c of m.cells || []) {
      if (!Number.isFinite(c.value) || c.value === air || !meets(c, bbox)) continue;
      const t = c.z + (c.dz || 0) / 2;
      if (t > top) { top = t; name = m.name; }
    }
  }
  return Number.isFinite(top) ? { z: top, name } : null;
}

// -> { z, source: "collars" | "model" | "samples" | "none", model? }
export function defaultDrapeElevation({ collars = [], voxelModels = [], surfaceSamples = [], bbox = null } = {}) {
  const c = medianOf((collars || []).map((r) => r.z));
  if (c != null) return { z: c, source: "collars" };
  const m = modelsTopElevation(voxelModels, bbox);
  if (m) return { z: m.z, source: "model", model: m.name };
  const s = medianOf((surfaceSamples || []).map((r) => r.z));
  if (s != null) return { z: s, source: "samples" };
  return { z: 0, source: "none" };
}
