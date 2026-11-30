// TASKS.csv #4165 — a planned hole drawn wider than 1 px in the 3D view. WebGL draws a THREE.Line 1 px wide whatever its linewidth, so the width is a band under
// the usual thin dashed line: a screen-space line (Line2 / LineMaterial, a width in pixels, as the section traces in 3D, #1705), solid and translucent. One more
// draw call per hole and a few quads per segment, no tube geometry: light on a cheap GPU with 100+ holes. Not a dashed wide line: seen live on 120 holes, a
// hole is ~35 px long from a project-wide view, so any dash is shorter than a 4-12 px stroke and reads as a ladder of bars across it; the thin dashes on top
// keep the planned look at every zoom. Loaded only when a width above 1 is chosen.
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";

export const BAND_OPACITY = 0.45;
const sizeV = new THREE.Vector2();
// pts: [{ x, y, z }] in scene coordinates; -> a Line2 (dispose its geometry and material as any other line)
export function plannedBand(pts, { color, width }) {
  const geo = new LineGeometry();
  geo.setPositions(pts.flatMap((p) => [p.x, p.y, p.z]));
  const mat = new LineMaterial({ color: new THREE.Color(color).getHex(), linewidth: width, transparent: true, opacity: BAND_OPACITY, depthWrite: false });
  mat.resolution.set(1024, 768); // replaced at each draw
  const band = new Line2(geo, mat);
  band.onBeforeRender = (renderer) => { renderer.getSize(sizeV); if (sizeV.x && sizeV.y) mat.resolution.copy(sizeV); };
  band.renderOrder = -1; // under the thin dashed line
  band.userData = { screenWidthPx: width };
  return band;
}
