// TASKS.csv #4262 (with #4227 (5), left over) — labels cut by the 3D slice. The slice is the renderer's global clipping planes (#453), and
// three.js cannot spare one material from global planes, so a label sprite whose quad crossed a slice plane was cut in half. While the slice
// is on, the label groups now sit out the clipped pass and are drawn in a second pass with no planes. The clipping used to hide a label
// whose hole lay outside the slab; the second pass hides it by its anchor (the sprite's own position) instead.
import * as THREE from "three";
import { redeclutter } from "./holeLabels.js";

const _p = new THREE.Vector3();
// the world point m (a matrixWorld) lies inside every plane (three.js keeps the side a plane's normal points to)
export function anchorInSlab(m, planes) {
  _p.setFromMatrixPosition(m);
  for (const pl of planes) if (pl.distanceToPoint(_p) < 0) return false;
  return true;
}

// Each frame, before the declutter: flag the labels whose anchor lies outside the slab (userData.outOfSlab), so the declutter gives their room to
// the labels inside it (found live: a slab's two labels were thinned out in favour of 24 the slice then hid). A group whose flags changed is
// decluttered again. With no slice, a group flagged before is cleared once; an unflagged one costs nothing. Returns the groups that changed.
export function markOutOfSlab(groups, planes) {
  const on = !!planes?.length, changed = [];
  for (const g of groups || []) {
    if (!g || !g.children.length || (!on && !g.userData.slabMarked)) continue;
    if (on) g.updateMatrixWorld(true);
    let ch = false;
    for (const c of g.children) { const out = on && !anchorInSlab(c.matrixWorld, planes); if (!!c.userData.outOfSlab !== out) { c.userData.outOfSlab = out; ch = true; } }
    g.userData.slabMarked = on;
    if (ch) { redeclutter(g); changed.push(g); }
  }
  return changed;
}

// renderer, camera; groups: the label groups (null / hidden / empty ones are skipped); planes: the slice planes ([] when off);
// drawMain(): the main pass (renderer.render(scene, camera), or the capture's wrapped one). Returns what drawMain returned.
export function renderWithLabelsUnclipped(renderer, camera, groups, planes, drawMain) {
  const live = planes?.length ? (groups || []).filter((g) => g && g.visible && g.children.length) : [];
  let out;
  renderer.clippingPlanes = planes || [];
  if (!live.length) { try { out = drawMain(); } finally { renderer.clippingPlanes = []; } return out; }
  for (const g of live) g.visible = false;
  try { out = drawMain(); } finally { renderer.clippingPlanes = []; for (const g of live) g.visible = true; }
  const hidden = [], autoClear = renderer.autoClear;
  try {
    for (const g of live) {
      g.updateMatrixWorld(true);
      for (const c of g.children) if (c.visible && !anchorInSlab(c.matrixWorld, planes)) { c.visible = false; hidden.push(c); }
    }
    renderer.autoClear = false; // drawn over the main pass, depth kept: a label behind the terrain stays behind it
    for (const g of live) renderer.render(g, camera);
  } finally {
    renderer.autoClear = autoClear;
    for (const c of hidden) c.visible = true;
  }
  return out;
}
