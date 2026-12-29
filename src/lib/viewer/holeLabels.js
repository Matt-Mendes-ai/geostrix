// TASKS.csv #1277 — the collar labels of the 3D view, rebuilt on their own. They used to be built inside the drillhole
// rebuild effect with holeLabelMode in its dependencies, so the Hole labels dropdown rebuilt every drillhole (190-360 ms and
// ~24 MB of garbage on 19 holes, even switching labels off). The rebuild now records one anchor per hole and draws the
// labels from them; a mode change redraws only the labels. anchors: [{ id, x, y, z (scene), zWorld, depth }].
import { qualifierOf } from "../assayFlags.js"; // TASKS.csv #6017
import { screenLabelPx } from "../textSize.js"; // TASKS.csv #3900 — the on-screen label height follows the text size; a capture passes 16

export function holeLabelText(a, mode) {
  if (mode === "hole_id_z") return `${a.id} (${a.zWorld.toFixed(0)}m)`;
  if (mode === "hole_id_depth") return `${a.id} (${+a.depth.toFixed(1)}m)`; // #1259 — a driller's EOH: 438.5, not 439
  return a.id;
}

import { groupPads } from "../padGroups.js"; // #3399
const fillers = new WeakMap(); // #3098 — group -> fillTextSprites, for lazy labels
// group: the hole_labels THREE.Group; makeSprite(text) -> a sprite. Clears what was there (textures included) first.
// TASKS.csv #3399 — a pad of several holes gets a callout (makeSprite.callout) listing each hole, with its colour when the holes are coloured
// by a collar field: colourOf(hole id) -> hex, kept on the group (group.userData.colourOf) by the 3D View so a rebuild's sync draws them too
export function syncHoleLabels(group, anchors, mode, makeSprite, colourOf = group?.userData?.colourOf || null) {
  if (!group) return 0;
  while (group.children.length) { const c = group.children.pop(); c.material?.map?.dispose?.(); c.material?.dispose?.(); c.geometry?.dispose?.(); } idle.delete(group); // #2364 — new sprites: the declutter runs again, not only after a camera move
  if (mode === "none") return 0;
  // TASKS.csv #3772 — on fan drilling a hole is named where it has opened out: 'Hole ID at the toe' (and at both ends), as the Section window offers; the toe is the anchor's tx / ty / tz (the last trace point)
  if (mode === "hole_id_toe" || mode === "hole_id_both") {
    const toes = (anchors || []).filter((a) => Number.isFinite(a.tx)).map((a) => ({ ...a, x: a.tx, y: a.ty, z: a.tz }));
    drawLabels(group, toes, "hole_id", makeSprite, colourOf);
    if (mode === "hole_id_both") drawLabels(group, anchors, "hole_id", makeSprite, colourOf);
    return group.children.length;
  }
  drawLabels(group, anchors, mode, makeSprite, colourOf);
  return group.children.length;
}
// TASKS.csv #4175 (Kendal review) — two holes collared a few metres apart: the declutter dropped the second label at every working zoom (a label is
// ~100 px wide), so the hole drilled from the second collar read as part of the first. Collars within LABEL_PAD_M metres share one callout, as a pad does
// (the Maps plan's pads are 5 m and a screen distance, #3397); a callout lists every id, so none is left out.
export const LABEL_PAD_M = 10;
// the labels of one set of anchors, added to the group
function drawLabels(group, anchors, mode, makeSprite, colourOf) {
  const fans = groupPads(anchors || [], makeSprite.callout ? LABEL_PAD_M : 1); // #4175 — no callout maker: the old 'id +n' of one collar only
  // TASKS.csv #2208 — a fan of holes from one collar (an underground cuddy) gets ONE label, 'WB0817D +6', its ids in the tip
  const callout = makeSprite.callout, pad = (g) => g.length > 1 && callout; // #3399
  const singles = fans.filter((g) => !pad(g)), texts = singles.map((g) => (g.length > 1 ? `${holeLabelText(g[0], mode)} +${g.length - 1}` : holeLabelText(g[0], mode))); // '+n': no callout maker (#2208)
  const lazy = makeSprite.lazy && makeSprite.fill; // #3098 — drawn when the declutter shows them
  const made = lazy ? makeSprite.lazy(texts) : makeSprite.many ? makeSprite.many(texts) : texts.map((t) => makeSprite(t)); // #2795 — one atlas, not a canvas per label
  if (lazy) fillers.set(group, makeSprite.fill); else fillers.delete(group);
  let k = 0;
  fans.forEach((g) => {
    const a = g[0];
    if (pad(g)) { // #3399 — the leader's foot on the collar marker's top, the box up and to the right
      const sprite = callout(g.map((x) => ({ text: holeLabelText(x, mode), colour: colourOf ? colourOf(x.id) : null })));
      sprite.position.set(a.x, a.y + 1, a.z);
      sprite.userData = { tip: g.map((x) => x.id).join("\n"), pad: g.length };
      group.add(sprite);
      return;
    }
    const sprite = made[k++];
    sprite.position.set(a.x, a.y + 6, a.z); // above the collar marker, as before
    sprite.userData = { tip: g.length > 1 ? g.map((x) => x.id).join("\n") : `${a.id}\nLabel` };
    group.add(sprite);
  });
  return group.children.length;
}
// TASKS.csv #2208 / #3098 — collars within `tol` scene units (metres) of one another: moved to lib/padGroups.js (#3399, shared with the Maps
// plan's #3397), the same function
export { groupPads as groupSharedCollars } from "../padGroups.js";

// TASKS.csv #1294 — labels keep their on-screen size while collars close up, so at Fit five of them overprinted into nothing. When the camera has stopped (never
// per frame), the labels that would overlap one already placed are hidden, in hole order; zooming in brings them back. labels: [{ x, y, w, h }] in pixels.
// obstacles (#4227 (5)): boxes already placed (another group's shown labels), { x0, x1, y0, y1 }
export function labelsToShow(labels, gap = 2, obstacles = []) {
  const placed = [...obstacles];
  return labels.map((b) => {
    if (!b) return false;
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2;
    if (placed.some((p) => x0 < p.x1 + gap && p.x0 < x1 + gap && y0 < p.y1 + gap && p.y0 < y1 + gap)) return false;
    placed.push({ x0, x1, y0, y1 });
    return true;
  });
}

// The labels' screen boxes (pixels, centred) through `camera` on a width x height viewport; null behind the camera.
// TASKS.csv #1770 — shared by the live declutter and the Layout capture's overlap count.
export function labelBoxes(group, camera, width, height, labelPx = screenLabelPx()) {
  const e = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
  return group.children.map((sp) => {
    const { x, y, z } = sp.position;
    const cx = e[0] * x + e[4] * y + e[8] * z + e[12], cy = e[1] * x + e[5] * y + e[9] * z + e[13], cz = e[2] * x + e[6] * y + e[10] * z + e[14], cw = e[3] * x + e[7] * y + e[11] * z + e[15];
    const w = p[3] * cx + p[7] * cy + p[11] * cz + p[15] * cw;
    if (!(w > 0)) return null;
    const sx = ((p[0] * cx + p[4] * cy + p[8] * cz + p[12] * cw) / w) * 0.5 * width, sy = ((p[1] * cx + p[5] * cy + p[9] * cz + p[13] * cw) / w) * 0.5 * height;
    const L = sp.material?.userData?.labelLines;
    if (L) { const h = labelPx * L, bw = h * (sp.material.userData.labelAspect || 4); return { x: sx + (0.5 - sp.center.x) * bw, y: sy + (0.5 - sp.center.y) * h, w: bw, h, d: w }; } // #3399 — a callout: its whole box, from its corner; d: the depth, #3588 (7)
    return { x: sx, y: sy, w: labelPx * (sp.material?.userData?.labelAspect || 4), h: labelPx, d: w };
  });
}

// TASKS.csv #1770 (review #1645, Copley) — a Layout capture is a drill plan: every hole keeps its label (the live declutter's
// hidden labels are shown for the render and put back after), and the labels that would overlap one already placed at
// the capture's size are counted, so the page can say so instead of a label going missing in silence.
// draw(): the render. -> the number of labels overlapping another at this size.
// TASKS.csv #3588 (7) (Fireweed rehearsal, Macpass) — in an oblique close view the labels of holes 8 km behind (Jason) were drawn among the Tom West
// holes' (a label keeps its screen size, so a far one looks as near as a near one). A label more than 5 times as far from the camera as the
// nearest one is left out of the live view (null: as a label behind the camera). Only the live declutter: a Layout capture keeps every label (withEveryLabel).
// TASKS.csv #3760 (Scottie Gold review: a pad at 848 m, the camera a few hundred metres above it) — the nearest was taken over EVERY label, shown or
// not, on screen or not: a pad 1 km away on the mountain above was 'nearest' and every label actually in view was dropped as far. The nearest is now
// the nearest label whose box falls on the viewport (view: { width, height }, the same pixel frame as the boxes), so a label off screen decides
// nothing; with no view given, or no label on screen, the old rule over all of them.
export const FAR_DEPTH_RATIO = 5;
export const boxOnScreen = (b, view) => !!b && Math.abs(b.x) - b.w / 2 < view.width / 2 && Math.abs(b.y) - b.h / 2 < view.height / 2;
export function dropFarLabels(boxes, ratio = FAR_DEPTH_RATIO, view = null) {
  const nearest = (keep) => { let near = Infinity; for (const b of boxes) if (b && b.d > 0 && b.d < near && keep(b)) near = b.d; return near; };
  let near = view ? nearest((b) => boxOnScreen(b, view)) : Infinity;
  if (!Number.isFinite(near)) near = nearest(() => true);
  if (!Number.isFinite(near)) return boxes;
  return boxes.map((b) => (b && b.d > near * ratio ? null : b));
}
export function withEveryLabel(group, camera, width, height, draw, labelPx = screenLabelPx()) {
  const was = group ? group.children.map((sp) => sp.visible) : null;
  if (group) group.children.forEach((sp) => { sp.visible = true; });
  if (group?.visible) fillers.get(group)?.(group.children); // #3098 — every label is drawn for the capture
  try { draw(); } finally { if (group) group.children.forEach((sp, i) => { sp.visible = was[i]; }); }
  if (!group || !group.visible || !group.children.length) return 0;
  return labelsToShow(labelBoxes(group, camera, width, height, labelPx)).filter((s) => s === false).length;
}

const IDLE_MS = 150;
// TASKS.csv #2364 (review #2325, WA uranium) — the key below is the camera, viewport and label count: rebuilding the same number of sprites
// (a label-mode change) left it unchanged, so 430 labels stayed overprinted until the camera moved. Each rebuild now forgets the group's state.
const idle = new WeakMap();
// TASKS.csv #3098 — the declutter runs again without a camera move (the Holes list hid or showed holes: a lazy label shown again is drawn)
export const redeclutter = (group) => { if (group) idle.delete(group); };
// Call every frame; does its work once, IDLE_MS after the camera or the viewport last changed.
// against (TASKS.csv #4227 (5)): another label group whose shown labels go first (the section ends' labels printed over the hole labels)
export function declutterHoleLabels(group, camera, width, height, labelPx = screenLabelPx(), now = Date.now(), { against = null, force = false } = {}) { // force (#4227): now, not after the camera has been still (a capture's one frame)
  const m = camera.matrixWorldInverse.elements, key = `${m.join()},${camera.zoom},${width},${height},${group.children.length}`;
  let st = idle.get(group);
  if (!st) idle.set(group, (st = { key: null, at: 0, done: false }));
  if (!force) {
    if (key !== st.key) { st.key = key; st.at = now; st.done = false; return; }
    if (st.done || now - st.at < IDLE_MS) return;
  } else st.key = null; // the live view thins again for its own camera

  st.done = true;
  // TASKS.csv #1533 (review #1497, Lawyers) — a label of a hole hidden in the Holes list stays hidden (it was shown again here each
  // idle frame: 95 labels of hidden holes on screen); its first tip line is the hole id, as the visibleHoles effect reads it
  // TASKS.csv #4262 — and with the 3D slice on, a label whose hole lies outside the slab (sliceLabels.js): it took the room of one inside it
  const hidden = (sp) => sp.userData?.holeHidden === true || sp.userData?.outOfSlab === true;
  // dropFarLabels: #3588 (7); #3760 — against the labels on screen, a hidden hole's label (never drawn) deciding nothing
  const boxes = labelBoxes(group, camera, width, height, labelPx).map((b, i) => (hidden(group.children[i]) ? null : b));
  const taken = against?.visible && against.children.length ? labelBoxes(against, camera, width, height, labelPx).filter((b, i) => b && against.children[i].visible).map((b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.h / 2, y1: b.y + b.h / 2 })) : [];
  const show = labelsToShow(dropFarLabels(boxes, FAR_DEPTH_RATIO, { width, height }), 2, taken);
  group.children.forEach((sp, i) => { sp.visible = !hidden(sp) && show[i] !== false; });
  fillers.get(group)?.(group.children.filter((sp) => sp.visible)); // #3098 — the shown ones that have no text yet
}

// TASKS.csv #1443 (review #1352, Silvertip) — labels that carry their own text: the dip beside each outcrop symbol and a sample's
// id or one element's value beside each surface sample. Same sprites, same per-frame declutter as the hole labels.
// items: [{ x, y, z (scene), text, tip? }]; lift: metres above the anchor.
export function syncTextLabels(group, items, makeSprite, lift = 6) {
  if (!group) return 0;
  while (group.children.length) { const c = group.children.pop(); c.material?.map?.dispose?.(); c.material?.dispose?.(); c.geometry?.dispose?.(); } idle.delete(group); // #2364 — new sprites: the declutter runs again, not only after a camera move
  const shown = (items || []).filter((it) => it.text != null && it.text !== "");
  const texts = shown.map((it) => String(it.text));
  const sprites = makeSprite.many ? makeSprite.many(texts) : texts.map((t) => makeSprite(t)); // #2795
  shown.forEach((it, i) => {
    const sprite = sprites[i];
    sprite.position.set(it.x, it.y + lift, it.z);
    sprite.userData = { tip: it.tip || String(it.text) };
    group.add(sprite);
  });
  return group.children.length;
}
const shortNum = (v) => (Math.abs(v) >= 100 ? String(Math.round(v)) : Math.abs(v) >= 10 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(2) : String(+v.toPrecision(2)));
// mode: "none" | "id" | "el:<symbol>" | "f:<field>" -> the label text, or null when the sample has nothing to say
// TASKS.csv #2641 — units (symbol -> unit): an element stored as its oxide ('% Li2O') is labelled with that unit, so a map label does not read
// as the element; other elements keep the bare number
const oxideUnit = (u) => /\b[A-Z][a-z]?\d*O\d*\b/.test(String(u || "")); // Li2O, Fe2O3, CaO, U3O8 in '% Li2O'
export function sampleLabelText(row, mode, units = null) {
  if (!row || !mode || mode === "none") return null;
  if (mode === "id") { const id = row.sample_id; return id != null && String(id).trim() !== "" ? String(id) : null; }
  // TASKS.csv #2565 — a below-detection sample (stored at half its limit) is labelled '<limit', not with a number that is in no file
  if (mode.startsWith("el:")) {
    const sym = mode.slice(3), v = Number(row.values?.[sym]);
    if (!Number.isFinite(v)) return null;
    const q = qualifierOf(row, sym), t = q === "<" ? `<${shortNum(2 * v)}` : `${q || ""}${shortNum(v)}`; // '>': #6017
    return oxideUnit(units?.[sym]) ? `${t} ${units[sym]}` : t; // #2641
  }
  if (mode.startsWith("f:")) { const t = String(row.attrs?.[mode.slice(2)] ?? "").trim(); return t || null; } // TASKS.csv #4244 — a text field of the samples (Lith1, Lith2 ...)
  return null;
}
export const dipLabelText = (r) => (r && Number.isFinite(Number(r.dip)) ? String(Math.round(Number(r.dip))) : null);
// the label items of the placed surface samples (scene coordinates), at most `cap` of them
export function sampleLabelItems(rows, mode, { ox = 0, oy = 0, oz = 0, units = null } = {}, cap = 2500) { // units: #2641
  const items = [];
  if (!mode || mode === "none") return items;
  for (const row of rows || []) { if (items.length >= cap) break; const text = sampleLabelText(row, mode, units); if (text != null) items.push({ x: row.x - ox, y: row.z - oz, z: -(row.y - oy), text, tip: `${row.sample_id ?? ""}\n${text}` }); }
  return items;
}
