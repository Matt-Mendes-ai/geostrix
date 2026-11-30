// TASKS.csv #4236 (Kendal review, the #3838 / #3839 / #4171 / #4173 family) — with no terrain, everything a mapper draws on the ground (unit polygons,
// interpretation lines, map layers, the click that places them) took the surface through the COLLAR elevations, while the rock samples are drawn at their OWN
// elevations (813-835 m against collars at 555 m): in a perspective Top view a box clicked round a sample on the 555 m ground sat 87 m off it. The samples
// that carry an elevation are surveyed ground points too, so they join the collars in the ground the map is drawn on (collarGround takes any {x, y, z} rows).
// Not on a project drilled from underground (its map lies flat), and never with a terrain (the terrain is the ground). Pure.
import { collarsLookUnderground } from "./collarGround.js";

export const MAP_GROUND_SAMPLES_MAX = 2000; // an even thinning: the ground between points is an interpolation anyway

const seen = new WeakMap(); // collars -> Map(samples -> rows), so every caller of the same arrays gets the same array (the caches key on it)
// -> the rows to build the no-terrain ground from: the same `collars` array when nothing is added
export function mapGroundRows(collars, samples, terrain = null) {
  if (terrain || !Array.isArray(collars) || !Array.isArray(samples) || !samples.length) return collars;
  let m = seen.get(collars);
  if (m?.has(samples)) return m.get(samples);
  const pts = [];
  for (const s of samples) if (Number.isFinite(s?.x) && Number.isFinite(s?.y) && Number.isFinite(s?.z)) pts.push(s);
  let out = collars;
  if (pts.length && !collarsLookUnderground(collars).underground) {
    const k = Math.max(1, Math.ceil(pts.length / MAP_GROUND_SAMPLES_MAX)), extra = [];
    for (let i = 0; i < pts.length; i += k) extra.push({ x: pts[i].x, y: pts[i].y, z: pts[i].z });
    out = collars.concat(extra);
  }
  if (!m) seen.set(collars, (m = new Map()));
  if (m.size > 4) m.clear();
  m.set(samples, out);
  return out;
}
