// TASKS.csv #3247 — the points the wheel zoom falls back on when the cursor's ray hits nothing (wheelZoom.js anchorOnRay): the drawn holes' own
// trace points, in scene coordinates, thinned to at most `cap` so the per-notch pass stays a few tenths of a millisecond on a 20,000-hole project.
// Hidden holes (the Holes list's unchecked ones) are left out. Kept until the traces or the visibility change (same objects), so a burst of
// notches builds it once.
import * as THREE from "three";
import { ownBox } from "../../lib/viewer/fitAll.js"; // TASKS.csv #3669
import { sceneMinRadius, sceneSizeOf } from "./wheelZoom.js"; // TASKS.csv #3927
export const WHEEL_ANCHOR_CAP = 30000;
// TASKS.csv #3927 follow-up — the + / - keys' closest orbit: the wheel's own rule (wheelZoom.js sceneMinRadius over the shown holes' points and the
// shown models' boxes), so the keys cannot fold the orbit to 5 cm against the ground as the wheel once could. groups: the wheel's own groups.
export function sceneFloor(traces, visible, groups) {
  return sceneMinRadius(sceneSizeOf(wheelAnchors(traces, visible), wheelBoxes(groups)));
}
export function wheelAnchors(traces, visible, cap = WHEEL_ANCHOR_CAP) {
  const shown = (traces || []).filter((t) => t?.pts?.length && visible?.[t.hole_id] !== false);
  let total = 0;
  for (const t of shown) total += t.pts.length;
  const out = new Float32Array(Math.min(total, cap) * 3);
  let n = 0;
  const put = (p) => { out[n++] = p.x; out[n++] = p.y; out[n++] = p.z; };
  if (total <= cap) { for (const t of shown) t.pts.forEach(put); return out; }
  // TASKS.csv #4777 — one sample spread over every shown point, the stride carried from hole to hole. First the outermost points (the scene's
  // size is read from this sample), then each hole's end too while the holes are few enough.
  let x0, x1, y0, y1, z0, z1; x0 = x1 = y0 = y1 = z0 = z1 = shown[0].pts[0];
  for (const t of shown) for (const p of t.pts) {
    if (p.x < x0.x) x0 = p; else if (p.x > x1.x) x1 = p;
    if (p.y < y0.y) y0 = p; else if (p.y > y1.y) y1 = p;
    if (p.z < z0.z) z0 = p; else if (p.z > z1.z) z1 = p;
  }
  [x0, x1, y0, y1, z0, z1].forEach(put);
  const ends = shown.length <= cap / 2 ? shown.length : 0, k = cap - 6 - ends, step = total / k;
  let j = 0, base = 0;
  for (const { pts } of shown) {
    let last = -1;
    while (j < k && j * step < base + pts.length) { last = Math.floor(j++ * step) - base; put(pts[last]); }
    if (ends && last !== pts.length - 1) put(pts[pts.length - 1]);
    base += pts.length;
  }
  return out.subarray(0, n);
}
// the same, remembered while the traces array and the visibility object are the same ones
export function makeWheelAnchors() {
  let kt = null, kv = null, val = null;
  return (traces, visible) => { if (val && kt === traces && kv === visible) return val; kt = traces; kv = visible; return (val = wheelAnchors(traces, visible)); };
}

// TASKS.csv #3669 — the own extent of every SHOWN child of the given groups (the block models' and OMF models' groups), in scene coordinates, as minx, miny, minz,
// maxx, maxy, maxz per box: what a missed wheel zoom falls back on when no hole point is near the cursor (wheelZoom.js boxOnRay). A model's box is cached on its
// mesh by three (InstancedMesh.boundingBox); the groups are walked on a miss only.
const _b = new THREE.Box3();
export function wheelBoxes(groups) {
  const out = [];
  for (const g of groups || []) {
    if (!g || g.visible === false) continue;
    for (const c of g.children) {
      if (c.visible === false || !ownBox(c, _b)) continue;
      out.push(_b.min.x, _b.min.y, _b.min.z, _b.max.x, _b.max.y, _b.max.z);
    }
  }
  return Float32Array.from(out);
}
