// TASKS.csv #4177 (Kendal review) — first sight of a project with a terrain: none of the holes could be seen (an opaque terrain and three images over it),
// Fit framed the drilling under the ground, and nothing said so. Once per terrain, when holes run under it and it is still at its import default (opaque, never
// made see-through), the terrain and the images draped on it at their default opacity are drawn half see-through, and the view says so. Pure.
import { terrainGroundAt } from "./geomath.js";

export const SEE_THROUGH = 0.5, RASTER_DEFAULT_OPACITY = 0.85;

// traces: tracesRef.current ({ wx, wy, wz } world arrays); -> the number of holes with a point more than 2 m under the terrain
export function holesUnderTerrain(traces, terrain) {
  if (!terrain || !traces?.length) return 0;
  let n = 0;
  for (const t of traces) {
    const k = t?.wz?.length || 0;
    for (let i = 0; i < k; i += Math.max(1, Math.floor(k / 12))) { const g = terrainGroundAt(terrain, t.wx[i], t.wy[i]); if (Number.isFinite(g) && t.wz[i] < g - 2) { n++; break; } }
  }
  return n;
}
// -> { terrain: patch | null, rasters: [id] } to apply, or null when nothing is to change (already see-through, done before, or no hole under it)
// TASKS.csv #5338 — collars: the project's now; traces.from is the collars they were built from (on a tab switch the terrain arrives first)
export function seeThroughPlan(terrain, rasters, traces, collars) {
  if (collars && traces?.from !== collars) return null;
  if (!terrain || terrain.seeThrough || (terrain.opacity ?? 1) < 1) return null;
  if (!holesUnderTerrain(traces, terrain)) return null;
  const ids = (rasters || []).filter((r) => r.visible !== false && r.drapeMode === "terrain" && (r.opacity ?? RASTER_DEFAULT_OPACITY) === RASTER_DEFAULT_OPACITY).map((r) => r.id);
  return { terrain: { opacity: SEE_THROUGH, seeThrough: true }, rasters: ids };
}
