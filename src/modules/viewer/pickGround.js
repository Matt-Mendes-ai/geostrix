// TASKS.csv #2574 (review #2486, WA lithium) — Pick on view with no terrain: a click on bare ground was read on the flat fallback plane (the data's
// origin, RL 249 there) in a perspective view, and only the Elev was then put on the collar surface. On a hilltop at RL 330 the collar landed
// 39-45 m from the click. Here the click ray is followed to the collar surface itself (the same surface the Elev comes from): marched from
// the camera to the first place it goes under that surface, then bisected there. A fixed-point walk would bounce on a step in the surface.
import { collarGround } from "../../lib/collarGround.js"; // TASKS.csv #3159: not pitShell.js, which put the pit solver in startup
import { hitLabel } from "../../lib/viewer/hitLabel.js"; // #2447
import { LAYER_META } from "../../lib/layers.js"; // TASKS.csv #3652

const cache = new WeakMap();
const groundOf = (collars) => { if (!cache.has(collars)) cache.set(collars, collarGround(collars)); return cache.get(collars); };
// TASKS.csv #4313 — the collar surface's elevation at (x, y) (project coordinates), or NaN: the ground the flat map view is sized at with no terrain
export const collarSurfaceAt = (collars, x, y) => { const g = collars?.length ? groundOf(collars) : null; return g ? g(x, y) : NaN; };

// ray: a THREE.Ray in scene coordinates (scene y = elevation - origin.z, scene z = -(northing - origin.y)); world: a picked point in project
// coordinates ({ x, y, z, on }); collars: the project's (null = a terrain is loaded); origin: the scene origin -> the point on the collar surface
export function pickOnCollarSurface(ray, world, collars, origin) {
  if (!world || world.on != null || !collars?.length || !ray) return world; // a real object was hit, or there is terrain: as it is
  const g = groundOf(collars);
  if (!g) return world;
  const at = (t) => ({ x: ray.origin.x + ray.direction.x * t + origin.x, y: -(ray.origin.z + ray.direction.z * t) + origin.y, h: ray.origin.y + ray.direction.y * t + origin.z });
  const above = (t) => { const q = at(t), z = g(q.x, q.y); return Number.isFinite(z) ? q.h - z : NaN; };
  // as far as the flat plane hit, and as far again (the surface may lie under the plane)
  const tPlane = Math.hypot(world.x - origin.x - ray.origin.x, world.z - origin.z - ray.origin.y, -(world.y - origin.y) - ray.origin.z);
  const tMax = Math.max(1, tPlane * 2), N = 400;
  let t0 = 0, f0 = above(0);
  for (let i = 1; i <= N; i++) {
    const t1 = (tMax * i) / N, f1 = above(t1);
    if (Number.isFinite(f0) && Number.isFinite(f1) && f0 > 0 && f1 <= 0) {
      let a = t0, b = t1;
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (above(m) > 0) a = m; else b = m; }
      const q = at(b);
      return { x: q.x, y: q.y, z: g(q.x, q.y), on: null, onCollarSurface: true };
    }
    t0 = t1; f0 = f1;
  }
  return world; // the ray never meets it (looking up, or off the collars' reach): as it was
}

// TASKS.csv #2447 / #2576 (reviews #2325 / #2486) — Pick on view over a raster: the E / N of the cell under the pointer. A score map was
// skipped (#1453: its sheet's elevation is not the ground) and the ray went on to the ground, 60-122 m from the hot cell clicked. Now a drawn
// raster hit nearer than any other drawn object gives the E / N; the Elev comes from the collar surface (no terrain) as before.
// hits: the ray's hits, nearest first; toWorld(hits) -> ViewerModule's worldPointFromHits (the nearest drawn hit, else the flat plane)
export const drawn = (h) => { // exported for lib/viewer/measureSnap.js (#3643)
  const m = h.object.material;
  if (m && (m.visible === false || (m.opacity < 0.02 && (m.transparent || m.blending === 5)))) return false; // 5: CustomBlending (#2447 collar drapes)
  for (let n = h.object; n; n = n.parent) if (n.visible === false) return false;
  return true;
};
export function pickOnView(ray, hits, toWorld, collars, origin) {
  const isRaster = (h) => !!h.object.userData.flatRaster;
  const solid = hits.filter((h) => !isRaster(h));
  const r = hits.find((h) => isRaster(h) && drawn(h)), s = solid.find(drawn);
  if (r && (!s || r.distance <= s.distance)) {
    const x = r.point.x + origin.x, y = -r.point.z + origin.y;
    const g = collars?.length ? groundOf(collars) : null, gz = g ? g(x, y) : NaN;
    return Number.isFinite(gz) ? { x, y, z: gz, on: null, onRaster: true, onCollarSurface: true } : { x, y, z: r.point.y + origin.z, on: hitLabel(r.object) || "a raster", onRaster: true };
  }
  // TASKS.csv #2978 (7) — a drawn collar marker hit first: the collar itself (the sphere's surface read 450.6 for a collar at 448.0)
  const c = s?.object?.userData?.collarMarker ? s.object.userData.collar : null;
  if (c && [c.x, c.y, c.z].every(Number.isFinite)) return { x: c.x, y: c.y, z: c.z, on: hitLabel(s.object) || "a collar", onCollar: c.hole_id ?? true };
  // TASKS.csv #3652 (Fireweed re-test R1) — with no terrain a click on a drill trace or interval took that point as the planned collar: from 1,500 m out it
  // gave Elev 1371.1, 163 m under the ground and 75 m from the click. A collar is on the ground: the hits on the hole's own drawing (traces, intervals,
  // assays) are skipped, so the click line meets the collar surface; the hole it was on is named in the result (fromHole) for the form's note.
  if (collars?.length) {
    // TASKS.csv #3697 (Fireweed rehearsal round 3: with a block model drawn the planned collar landed on the model, Elev 1,508.9 where the ground is 1,533.8) — a block model,
    // an OMF model or a modelled surface drawn over the ground is skipped as a hole's own drawing is: a collar is on the ground; what was clicked is named (fromModel)
    const ground = solid.filter((h) => !drillObjectOf(h.object) && !modelObjectOf(h.object));
    if (ground.length < solid.length) {
      const first = solid.find(drawn), hole = first ? drillObjectOf(first.object) : null, model = first && !hole ? modelObjectOf(first.object) : null;
      // no hit and no flat plane along the ray (a top view above the reference level): a far point on the ray stands in for the plane, only to bound the march
      let w0 = toWorld(ground);
      if (!w0 && ray?.origin && ray?.direction) { const t0 = Math.max(2000, Math.abs(ray.origin.y) * 4); w0 = { x: ray.origin.x + ray.direction.x * t0 + origin.x, y: -(ray.origin.z + ray.direction.z * t0) + origin.y, z: ray.origin.y + ray.direction.y * t0 + origin.z, on: null, plane: true }; }
      const w = pickOnCollarSurface(ray, w0, collars, origin);
      return w?.onCollarSurface && hole ? { ...w, fromHole: hole } : w?.onCollarSurface && model ? { ...w, fromModel: model } : w;
    }
  }
  return pickOnCollarSurface(ray, toWorld(solid), collars, origin);
}
// TASKS.csv #3697 — the kind of model a drawn object belongs to (the groups of the 3D view's block models, OMF models and modelled surfaces), else null
const MODEL_GROUPS = { voxels: "block model", omf: "model", implicit: "modelled surface" };
export function modelObjectOf(obj) {
  for (let n = obj; n; n = n.parent) if (n.parent?.name === "root" && MODEL_GROUPS[n.name]) return MODEL_GROUPS[n.name];
  return null;
}
// the hole a drawn object belongs to when it is the hole's own drawing (a trace chunk's hit, an interval tube, an assay mark), else null.
// A collar marker is not one (a click on a collar is the collar, #2978 (7)).
// TASKS.csv #4236 — a surface-sample or outcrop-measurement symbol (the scene groups "surface_samples" / "surfaceStructures"): drawn at the row's own
// elevation, so a ground tool clicked on one took that elevation, not the ground under the cursor
export function symbolObjectOf(obj) {
  for (let n = obj; n; n = n.parent) if (n.parent?.name === "root" && (n.name === "surface_samples" || n.name === "surfaceStructures")) return true;
  return false;
}
export function drillObjectOf(obj) {
  if (obj?.userData?.collarMarker) return null;
  for (let n = obj; n; n = n.parent) {
    if (n.userData?.holeId != null) return String(n.userData.holeId);
    if (n.parent?.name === "root" && (LAYER_META[n.name] || n.name === "holes" || n.name === "assay")) return String(obj?.userData?.hole_id ?? "a hole");
  }
  return null;
}
