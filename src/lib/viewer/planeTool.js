// TASKS.csv #5298 — Measure's Plane, the parts that touch the 3D view. Loaded with the Plane card (components/MeasureResults.jsx), which puts them in
// lib/viewer/measureSnap.js's measureTool while it is open, so startup carries none of it.
import { objectDrawn } from "./drawnObject.js";
import { metresPerPixel } from "./symbolScale.js";

// a click on a survey point (a point cloud's symbol, lib/viewer/geophysPts.js) lands on the point itself, not on its symbol's surface (up to a symbol's
// radius off: a plane through 3+ such clicks would tilt). hits: the click's ray hits, nearest first -> { x, y, z, cloud } or null (then the usual snap)
export function cloudPointOf(hits) {
  const o = (hits || []).find((h) => objectDrawn(h.object))?.object, r = o?.batch?.userData?.geophysSurvey != null ? o.userData?.row : null;
  return r && [r.x, r.y, r.z].every(Number.isFinite) ? { x: r.x, y: r.y, z: r.z, cloud: r._src ?? null } : null;
}

// the measured points as Plane draws them: no line through them, and each marker a few pixels across and drawn over the cloud's symbols (its points sit
// inside them; the 1.8 m ball Distance uses hid a 2 m face). group: ViewerModule's measure group, just rebuilt; then its camera, camera state and mount refs
export function planeMarkers(group, cameraRef, camState, mountRef) {
  const r = Math.max(0.01, 4 * (metresPerPixel(cameraRef.current, camState.current?.radius, mountRef.current?.clientHeight) || 0)) || 0.2;
  for (const o of [...group.children]) {
    if (o.isMesh) { o.scale.setScalar(r / 1.8); o.material.depthTest = false; o.renderOrder = 10; continue; }
    group.remove(o); o.geometry?.dispose(); o.material?.dispose();
  }
}
