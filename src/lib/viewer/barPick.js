// TASKS.csv #4298 (split from #4196) — a click or a hover on a trace bar. The bars are one instanced mesh placed in the vertex shader (traceBars.js: a
// bar sits BAR_GAP_PX + lane x (BAR_PX + BAR_GAP_PX) pixels out from the trace in the screen plane, f x BAR_PX long), so a raycast cannot find one; this
// repeats the shader's placement in pixels and finds the bar under a point. Pure apart from three's Vector3 (projection); loads with Identify.
import * as THREE from "three";
import { BAR_PX, BAR_GAP_PX } from "./traceBars.js";
import { followTube } from "./traceBarsSize.js";
import { t as tr } from "../i18n.js";
import { wholeX } from "../viewCentreShare.js"; // TASKS.csv #5302

const v = new THREE.Vector3(), d3 = new THREE.Vector3();

// pick: a bar mesh's userData.barPick { n, mid, dir, bar } (Float32Arrays, 3 per bar: its middle and unit direction in scene coordinates; length, lane, f);
// camera: the view's camera (matrices current); w, h: the view's size in pixels; px, py: the point in the view, from its top-left corner; tol: pixels of slack
// -> { i, t, depth } of the nearest bar the point lies on (t: how far along it, 0-1), or null
export function pickBar(pick, camera, w, h, px, py, tol = 3) {
  if (!pick?.n || !(w > 0 && h > 0)) return null;
  let best = null;
  for (let i = 0; i < pick.n; i++) {
    const len = pick.bar[i * 3], lane = pick.bar[i * 3 + 1], f = pick.bar[i * 3 + 2];
    const mx = pick.mid[i * 3], my = pick.mid[i * 3 + 1], mz = pick.mid[i * 3 + 2], dx = pick.dir[i * 3], dy = pick.dir[i * 3 + 1], dz = pick.dir[i * 3 + 2];
    const end = (s) => { v.set(mx + dx * len * s, my + dy * len * s, mz + dz * len * s).project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, v.z]; };
    const a = end(-0.5), b = end(0.5);
    if (a[2] > 1 || b[2] > 1 || a[2] < -1 || b[2] < -1) continue; // behind the camera or past the far plane
    // across the trace as the shader has it: the view-space direction turned a quarter, in the screen plane (view y is up, screen y is down)
    d3.set(dx, dy, dz).transformDirection(camera.matrixWorldInverse);
    const pl = Math.hypot(d3.x, d3.y), ux = pl > 1e-3 ? d3.y / pl : 1, uy = pl > 1e-3 ? -d3.x / pl : 0; // the shader's perp, in view x / y
    const sx = ux, sy = -uy; // the same in screen pixels
    const abx = b[0] - a[0], aby = b[1] - a[1], ab2 = abx * abx + aby * aby, rx = px - a[0], ry = py - a[1];
    const s = rx * sx + ry * sy; // across, in pixels from the trace
    let { width = BAR_PX, gap = BAR_GAP_PX } = pick;
    const { base = 0, clear = 0 } = pick;
    let clearPx = 0;
    if (clear > 0) { // #5776 — metres at the bar's middle, in pixels, as the shader has them
      d3.set(mx, my, mz).applyMatrix4(camera.matrixWorldInverse);
      const p = camera.projectionMatrix.elements;
      clearPx = (clear * p[5] * 0.5 * h) / (p[15] === 1 ? 1 : Math.max(1e-6, -d3.z));
      ({ width, gap } = followTube(clearPx, width, gap));
    }
    const s0 = clearPx + base + gap + lane * (width + gap), s1 = s0 + Math.max(0, f) * width;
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
    const depth = (a[2] + b[2]) / 2;
    if (!best || depth < best.depth) best = { i, t, depth };
  }
  return best;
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

// the custom layers' bar under a point of the view, as an Identify item (or null): group: the trace_bars group; rect: the view's bounding box; cx, cy: client pixels
export function barItemAt(group, camera, rect, cx, cy, origin, rlOffset, gridRl) {
  if (group?.visible === false) return null;
  let mesh, pick, hit;
  for (const name of ["custom_bars", "custom_strips"]) {
    mesh = group?.children?.find((c) => c.name === name && c.visible !== false);
    pick = mesh?.userData?.barPick;
    hit = pick && pickBar(pick, camera, rect.width, rect.height, wholeX(cx - rect.left), cy - rect.top);
    if (hit) break;
  }
  if (!hit) return null;
  const bar = pick.bars[hit.i], lane = bar.layer ? { layer: bar.layer, field: "value" } : mesh.userData.barLanes?.find((x) => x.lane === bar.lane);
  if (!lane) return null;
  const k = hit.i * 3, len = pick.bar[k], u = hit.t - 0.5;
  const point = new THREE.Vector3(pick.mid[k] + pick.dir[k] * len * u, pick.mid[k + 1] + pick.dir[k + 1] * len * u, pick.mid[k + 2] + pick.dir[k + 2] * len * u);
  return customBarItem(bar, lane, point, origin, rlOffset, gridRl);
}
// the hover tooltip of such an item: 'SWIR flags: SYN-1', then its field, value and depth
export const barTip = (it) => `${it.layer}: ${it.title}
${it.fields.map(([k, val]) => `${k} ${val}`).join(", ")}`;
