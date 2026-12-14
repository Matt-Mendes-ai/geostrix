// TASKS.csv #4770 (Codex audit 17, GS-132) — the 3D slice is the renderer's clipping planes (#453): what lies outside it is not drawn, but
// three.js raycasting does not clip, so a box cut away above a horizontal slice still won the cursor point, the hover tooltip and Identify's
// first line. The pick keeps a hit only on the drawn side of every plane (three keeps the side a plane's normal points to), within a
// millimetre so a slice's filled face, which lies on the plane, still counts. A label sits out the clipped pass and is hidden by its anchor
// (sliceLabels.js), so a sprite is judged by its anchor too. Planes in scene coordinates, as the hits are.
import * as THREE from "three";

const EPS = 1e-3;
const _a = new THREE.Vector3();

export function inSlice(point, planes) {
  for (const pl of planes || []) if (pl.distanceToPoint(point) < -EPS) return false;
  return true;
}

// hits: three.js intersections; planes: the slice planes ([] or null when the slice is off: the hits as they are)
export function hitsInSlice(hits, planes) {
  if (!planes?.length) return hits;
  return (hits || []).filter((h) => inSlice(h.object?.isSprite ? _a.setFromMatrixPosition(h.object.matrixWorld) : h.point, planes));
}
