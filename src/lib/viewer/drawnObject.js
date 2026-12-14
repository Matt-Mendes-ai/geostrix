// TASKS.csv #4774 (Codex audit 17, GS-136) — whether an object a ray met is drawn, one rule for the cursor (pickGround.js drawn, #1125 /
// #2447) and Identify, which checked only the object and its parents and so listed a surface at opacity 0 ahead of the visible one under it.
// Drawn: the object and every parent shown, and a material shown and not fully transparent (a list of materials: any of them). A pick proxy
// (userData.pickProxy: the structure discs, never drawn, there to be clicked) skips the material test.
const CUSTOM_BLENDING = 5; // THREE.CustomBlending (#2447 collar drapes)
const materialDrawn = (m) => !(m.visible === false || (m.opacity < 0.02 && (m.transparent || m.blending === CUSTOM_BLENDING)));

export function objectDrawn(o) {
  if (!o) return false;
  const m = o.material;
  if (m && !o.userData?.pickProxy && !(Array.isArray(m) ? m.length === 0 || m.some(materialDrawn) : materialDrawn(m))) return false;
  for (let n = o; n; n = n.parent) if (n.visible === false) return false;
  return true;
}
