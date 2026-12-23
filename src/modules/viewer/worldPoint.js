// TASKS.csv #3838 (Scottie Gold review) — with no terrain a click on bare ground (Unit polygons, Interpret, Measure, Draw section, the status bar's
// E / N) was read on a flat plane at the scene origin's elevation (RL ~860 there) while the map is drawn draped on the collar surface (808 m at the
// pads): every corner landed at 0.885 of its clicked distance from the view centre, 21 m off at 184 m. The bare-ground click now follows the ray to
// the surface the map layers are drawn on with no terrain (the collar surface, sceneBuilders mapLayerOnCollars; flat on a project drilled from
// underground), as Pick on view has since #2574. Moved out of ViewerModule (its worldPointFromHits).
// TASKS.csv #1125 — the nearest hit that is actually DRAWN. three.js raycasting ignores .visible, so a hidden voxel model, a toggled-off layer, a hidden
// hole or a filtered category was still hit: the object and every ancestor visible, and a material that is shown and not fully transparent.
import { pickOnCollarSurface, drillObjectOf, symbolObjectOf } from "./pickGround.js"; // drillObjectOf: #4173; symbolObjectOf: #4236
import { hitLabel } from "../../lib/viewer/hitLabel.js";
import { collarsLookUnderground } from "../../lib/collarGround.js";

const drawn = (h) => {
  const m = h.object.material;
  if (m && (m.visible === false || (m.transparent && m.opacity < 0.02))) return false;
  for (let n = h.object; n; n = n.parent) if (n.visible === false) return false;
  return true;
};

const zMinOf = new WeakMap();
const lowestCollar = (collars) => {
  if (!zMinOf.has(collars)) { let z = Infinity; for (const c of collars) if (Number.isFinite(c?.z) && c.z < z) z = c.z; zMinOf.set(collars, z); }
  return zMinOf.get(collars);
};

// the collars a bare-ground click is followed to (the map layers' ground with no terrain), or null (a terrain is loaded, fewer than three collars,
// or the project is drilled from underground: its map lies flat)
export function groundCollarsFor(terrain, collars) {
  if (terrain || (collars?.length || 0) < 3) return null;
  return collarsLookUnderground(collars).underground ? null : collars;
}

const LEVEL_RAY = 0.1; // the ray's vertical part: about 6 degrees

// ray: a THREE.Ray in scene coordinates (x = E - ox, y = Z - oz, z = oy - N); hits: the ray's hits, nearest first; origin: the scene origin;
// groundCollars: groundCollarsFor(...). -> { x, y, z (world), on } for a drawn hit; { ..., on: null, onCollarSurface: true } on the collar surface;
// { ..., on: null, plane: true } on the reference level (#2526: not ground); or null (the ray is near level or never meets it)
export function worldPointOnGround(ray, hits, origin, groundCollars = null) {
  const o = origin;
  const near = (hits || []).find(drawn);
  if (near) { const p = near.point, hole = drillObjectOf(near.object); return { x: p.x + o.x, y: -p.z + o.y, z: p.y + o.z, on: hitLabel(near.object), ...(hole ? { onHole: hole } : {}) }; } // on: #1891; onHole: #4173 (the status bar names it)
  const d = ray.direction, r0 = ray.origin;
  let w = null;
  // TASKS.csv #5535 — a ray near level meets the plane far away (a side view gave an easting 273 km from the drilling): no point then
  if (Math.abs(d.y) >= LEVEL_RAY) { const t = -r0.y / d.y; if (t >= 0) w = { x: r0.x + d.x * t + o.x, y: -(r0.z + d.z * t) + o.y, z: o.z, on: null, plane: true }; }
  if (!groundCollars || !(d.y < 0)) return w;
  // the march (pickOnCollarSurface) runs to twice the point it is given: far enough down the ray to pass under the lowest collar
  const zLow = lowestCollar(groundCollars), tLow = Number.isFinite(zLow) ? (r0.y + o.z - zLow) / -d.y : 0;
  const tGive = Math.max(w ? Math.hypot(w.x - o.x - r0.x, -(w.y - o.y) - r0.z, w.z - o.z - r0.y) : 0, tLow * 0.55, 1);
  const w0 = { x: r0.x + d.x * tGive + o.x, y: -(r0.z + d.z * tGive) + o.y, z: r0.y + d.y * tGive + o.z, on: null };
  const g = pickOnCollarSurface(ray, w0, groundCollars, o);
  return g?.onCollarSurface ? g : w;
}

// TASKS.csv #4173 (Kendal review) — a ground tool (Interpret, Draw section) clicked over a hole's trace with no terrain took the point on the trace at depth:
// line corners and section ends tens of metres from the ground under the cursor, drawn well off the click, and nothing said so (#3838 / #3839 hold on bare
// ground and collars). With no terrain (groundCollars set) the hits on a hole's own drawing are skipped, as Pick on view does (#3652), so the ray goes on to
// the ground; a collar marker is kept (a click on a collar is the collar). With a terrain the terrain is hit first, as before. Same result shape.
// TASKS.csv #4236 — and the hits on a sample or outcrop symbol are skipped with a terrain too: the symbol is drawn at the row's own elevation (a click on it took that
// point, not the ground under the cursor), so the ray goes on to the ground
// TASKS.csv #4234 — and the hits on a FLAT raster sheet (userData.flatRaster: not draped on a terrain), as Pick on view has skipped them since #2447: a line drawn over a
// magnetic raster set flat by the user (or saved flat before #4176) took the point on the sheet at its RL, up to 150 m from the ground under the click
export function groundToolPoint(ray, hits, origin, groundCollars = null) {
  return worldPointOnGround(ray, (hits || []).filter((h) => !symbolObjectOf(h.object) && !h.object?.userData?.flatRaster && !(groundCollars && drillObjectOf(h.object))), origin, groundCollars);
}
