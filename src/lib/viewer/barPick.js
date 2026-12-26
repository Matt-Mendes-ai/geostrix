// TASKS.csv #4298 (split from #4196) — a click or a hover on a trace bar. The bars are one instanced mesh placed in the vertex shader (traceBars.js: a
// bar sits BAR_GAP_PX + lane x (BAR_PX + BAR_GAP_PX) pixels out from the trace in the screen plane, f x BAR_PX long), so a raycast cannot find one; this
// repeats the shader's placement in pixels and finds the bar under a point. Pure apart from three's Vector3 (projection); loads with Identify.
import * as THREE from "three";
import { BAR_PX, BAR_GAP_PX } from "./traceBars.js";
import { followTube, drawnTubePx } from "./traceBarsSize.js";
import { inSlice } from "./sliceHits.js";
import { t as tr } from "../i18n.js";
import { wholeX } from "../viewCentreShare.js"; // TASKS.csv #5302

const v = new THREE.Vector3(), M = new THREE.Matrix4();

// pick: a bar mesh's userData.barPick { n, mid, dir, bar } (Float32Arrays, 3 per bar: its middle and unit direction in scene coordinates; length, lane, f);
// camera: the view's camera (matrices current); w, h: the view's size in pixels; px, py: the point in the view, from its top-left corner; tol: pixels of slack;
// planes: the 3D slice (#5812): a bar is not found where its hole is cut away
// -> { i, t, depth } of the nearest bar the point lies on (t: how far along it, 0-1), or null
export function pickBar(pick, camera, w, h, px, py, tol = 3, planes = null) {
  if (!pick?.n || !(w > 0 && h > 0)) return null;
  const { n, mid, dir, bar, base = 0, clear = 0, tube = null } = pick, V = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
  const m = M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, clearK = clear * p[5] * 0.5 * h, flat = p[15] === 1, tall = clear > 0 && Math.abs(Math.hypot(V[4], V[5], V[6]) - 1) > 1e-3;
  // tall: the view has a vertical exaggeration; xx, xy, yy: how it stretches a length lying in the screen plane (#5825)
  const xx = V[0] * V[0] + V[4] * V[4] + V[8] * V[8], xy = V[0] * V[1] + V[4] * V[5] + V[8] * V[9], yy = V[1] * V[1] + V[5] * V[5] + V[9] * V[9];
  const most = tall ? Math.sqrt((xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy)) : 1, W0 = pick.width ?? BAR_PX, G0 = pick.gap ?? BAR_GAP_PX; // the most it can be, and the lanes at their widest: what is farther off is passed over first
  let width = W0, gap = G0, clearPx = 0, best = null;
  // plain numbers only: this runs over every bar at each move of the mouse (#5815)
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    const x = mid[k], y = mid[k + 1], z = mid[k + 2], dx = dir[k], dy = dir[k + 1], dz = dir[k + 2], half = bar[k] / 2;
    // the bar's middle and half its length, before the division by w: its two ends on screen
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cz = m[2] * x + m[6] * y + m[10] * z + m[14], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const ex = (m[0] * dx + m[4] * dy + m[8] * dz) * half, ey = (m[1] * dx + m[5] * dy + m[9] * dz) * half, ez = (m[2] * dx + m[6] * dy + m[10] * dz) * half, ew = (m[3] * dx + m[7] * dy + m[11] * dz) * half;
    const aw = cw - ew, bw = cw + ew, az = (cz - ez) / aw, bz = (cz + ez) / bw;
    if (az > 1 || bz > 1 || az < -1 || bz < -1) continue; // behind the camera or past the far plane
    const ax = ((cx - ex) / aw + 1) / 2 * w, ay = (1 - (cy - ey) / aw) / 2 * h, bx = ((cx + ex) / bw + 1) / 2 * w, by = (1 - (cy + ey) / bw) / 2 * h;
    if (clear > 0) { // #5776 — metres at the bar's middle, in pixels, as the shader has them
      clearPx = drawnTubePx(clearK / (flat ? 1 : Math.max(1e-6, cw)), tube);
      const out = clearPx * most + base + G0 + bar[k + 1] * (W0 + G0) + W0 + tol + 1;
      if ((px < ax - out && px < bx - out) || (px > ax + out && px > bx + out) || (py < ay - out && py < by - out) || (py > ay + out && py > by + out)) continue;
      if (tall) { // #5825 — the tube is stretched too: by how much across the hole as seen (the shader's length(perp * mat3(modelViewMatrix)))
        const tx = V[0] * dx + V[4] * dy + V[8] * dz, ty = V[1] * dx + V[5] * dy + V[9] * dz, l2 = tx * tx + ty * ty;
        clearPx *= Math.sqrt(l2 > 1e-6 ? (xx * ty * ty - 2 * xy * tx * ty + yy * tx * tx) / l2 : xx);
      }
      ({ width, gap } = followTube(clearPx, W0, G0));
    }
    const s0 = clearPx + base + gap + bar[k + 1] * (width + gap), s1 = s0 + Math.max(0, bar[k + 2]) * width, far = s1 + tol + 1;
    if ((px < ax - far && px < bx - far) || (px > ax + far && px > bx + far) || (py < ay - far && py < by - far) || (py > ay + far && py > by + far)) continue;
    // across the trace as the shader has it: the view-space direction turned a quarter, in the screen plane (view y is up, screen y is down)
    const vx = V[0] * dx + V[4] * dy + V[8] * dz, vy = V[1] * dx + V[5] * dy + V[9] * dz, pl = Math.sqrt(vx * vx + vy * vy);
    const sx = pl > 1e-3 ? vy / pl : 1, sy = pl > 1e-3 ? vx / pl : 0; // the shader's perp, in screen pixels
    const abx = bx - ax, aby = by - ay, ab2 = abx * abx + aby * aby, rx = px - ax, ry = py - ay;
    const s = rx * sx + ry * sy; // across, in pixels from the trace
    if (s < s0 - tol || s > s1 + tol) continue;
    // along: the point's place on the projected stretch (the part of the offset that is not across)
    const ox = rx - s * sx, oy = ry - s * sy; // the point moved back onto the trace line
    let t;
    if (ab2 < 1) { if (Math.hypot(ox, oy) > tol) continue; t = 0.5; } // seen end-on
    else {
      t = (ox * abx + oy * aby) / ab2;
      const slack = tol / Math.sqrt(ab2);
      if (t < -slack || t > 1 + slack) continue;
      if (Math.abs(ox * aby - oy * abx) / Math.sqrt(ab2) > tol) continue; // off the line the bar stands on
      t = Math.max(0, Math.min(1, t));
    }
    const depth = (az + bz) / 2;
    if ((!best || depth < best.depth) && (!planes?.length || inSlice(barPoint(pick, i, t), planes))) best = { i, t, depth };
  }
  return best;
}
// the point on the trace beside which bar i stands, t of the way along it
function barPoint(pick, i, t) {
  const k = i * 3, u = pick.bar[k] * (t - 0.5);
  return v.set(pick.mid[k] + pick.dir[k] * u, pick.mid[k + 1] + pick.dir[k + 1] * u, pick.mid[k + 2] + pick.dir[k + 2] * u);
}

// TASKS.csv #5813 — true when what a ray met (its point, or an Identify item's) stands in front of a bar: nearer the camera than the hole the bar is on,
// by more than that hole's own tube and a few pixels. h: the view's height in pixels
const depthOf = (point, camera) => -v.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
export function inFrontOfBar(item, hit, camera, h) {
  if (!item || !hit?.point) return false;
  const p = camera.projectionMatrix.elements, at = depthOf(item.point, camera), perPx = (p[15] === 1 ? 1 : Math.max(1e-6, at)) / (p[5] * 0.5 * h);
  const V = camera.matrixWorldInverse.elements, deep = Math.hypot(V[2], V[6], V[10]); // #5825 — the hole's own tube is deeper too under a vertical exaggeration
  return depthOf(hit.point, camera) < at - 2 * (item.clear || 0) * deep - 6 * perPx;
}

// the Identify card of a bar from a custom layer: its layer, the field (a flag lane's column), the value and where on the hole
// bar: { hole_id, from, to, at, v }; lane: { layer, field, flag, unit }; world: the point on the trace in scene coordinates
export function customBarItem(bar, lane, point, origin, rlOffset, gridRl) {
  const m = (x) => `${Number(x).toLocaleString(undefined, { maximumFractionDigits: 2 })} m`;
  const world = { e: point.x + origin.x, n: origin.y - point.z, z: point.y + origin.z };
  const rl = gridRl ? gridRl(world.z, rlOffset) : null;
  if (rl != null) world.rl = rl;
  const name = lane.layer?.name || lane.layer?.id || "";
  const fields = []; // the title is the hole
  fields.push([lane.field === "value" ? tr("Value") : lane.field, `${lane.flag ? (bar.v >= 1 ? "1" : "0") : bar.layer ? bar.v ?? "—" : +Number(bar.v).toPrecision(4)}${lane.unit ? ` ${lane.unit}` : ""}`]);
  fields.push([tr("Depth"), bar.at != null ? m(bar.at) : `${+bar.from.toFixed(2)}–${m(bar.to)}`]);
  return { point, world, hole: bar.hole_id, layer: name, title: bar.hole_id, fields, at: bar.at != null ? m(bar.at) : `${+bar.from.toFixed(2)}–${+bar.to.toFixed(2)} m` };
}

// the custom layers' bar under a point of the view, as an Identify item (or null): group: the trace_bars group; rect: the view's bounding box; cx, cy: client pixels; planes: the 3D slice
export function barItemAt(group, camera, rect, cx, cy, origin, rlOffset, gridRl, planes = null) {
  if (group?.visible === false) return null;
  let mesh, pick, hit;
  for (const name of ["custom_bars", "custom_strips"]) {
    mesh = group?.children?.find((c) => c.name === name && c.visible !== false);
    pick = mesh?.userData?.barPick;
    hit = pick && pickBar(pick, camera, rect.width, rect.height, wholeX(cx - rect.left), cy - rect.top, 3, planes);
    if (hit) break;
  }
  if (!hit) return null;
  const bar = pick.bars[hit.i], lane = bar.layer ? { layer: bar.layer, field: "value" } : mesh.userData.barLanes?.find((x) => x.lane === bar.lane);
  if (!lane) return null;
  return { ...customBarItem(bar, lane, barPoint(pick, hit.i, hit.t).clone(), origin, rlOffset, gridRl), clear: pick.clear };
}
// the hover tooltip of such an item: 'SWIR flags: SYN-1', then its field, value and depth
export const barTip = (it) => `${it.layer}: ${it.title}
${it.fields.map(([k, val]) => `${k} ${val}`).join(", ")}`;
