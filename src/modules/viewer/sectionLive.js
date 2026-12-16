// TASKS.csv #5209 (figure standard, pilot: Draw a section) — the live line from the section's first click to the pointer, drawn in the 3D view's own
// scene (a plain line group, rebuilt on each move), so the view does not re-render per move. a, b: world { x, y, z }; origin: the scene origin.
import * as THREE from "three";

export const SECTION_HOVER_EVENT = "geostrix-section-hover"; // the pointer's end point, for the Buffer read-out (TASKS.csv #5210)

export function setLiveLine(group, a, b, origin) {
  if (!group) return;
  while (group.children.length) { const o = group.children.pop(); o.geometry?.dispose(); o.material?.dispose(); }
  if (!a || !b) return;
  const pt = (p) => new THREE.Vector3(p.x - origin.x, (p.z ?? a.z ?? 0) - origin.z, -(p.y - origin.y));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pt(a), pt(b)]), new THREE.LineDashedMaterial({ color: 0xe2a63c, dashSize: 6, gapSize: 4, transparent: true, opacity: 0.95, depthTest: false }));
  line.computeLineDistances(); line.renderOrder = 999;
  group.add(line);
}
