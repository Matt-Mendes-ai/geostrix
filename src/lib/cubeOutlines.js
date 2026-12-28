// TASKS.csv #5927 — where a hyperspectral file's pixels lie in the project, and the project's own map units drawn over its picture, so a mapped
// outcrop can be found on it. Pure.
import { pointTransform } from "./reproject.js";
import { fileToLocal, localToWorld } from "./localGridTie.js";
import { unitPolygons, polygonOnTop } from "./mapLayers.js";

// -> { toProject(x, y), toFile(x, y) } each [x, y] or null; null when the two systems cannot be brought together. A file that says no CRS is taken as the
// project's own, as its import takes it.
export function cubePlace({ fileEpsg, epsg, tie = null }) {
  const from = Number(fileEpsg) || null, ok = (p) => (p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null), same = (x, y) => [x, y];
  if (tie) {
    const te = Number(tie.epsg), out = !from || from === te ? same : pointTransform(te, from);
    if (!out) return null;
    return { toProject: (x, y) => { const p = fileToLocal(tie, x, y, from || te); return p && [p.x, p.y]; }, toFile: (x, y) => { const w = localToWorld(tie, x, y); return ok(out(w.x, w.y)); } };
  }
  const to = Number(epsg) || null;
  if (!from || from === to) return { toProject: same, toFile: same };
  const there = to && pointTransform(from, to), back = to && pointTransform(to, from);
  return there && back ? { toProject: (x, y) => ok(there(x, y)), toFile: (x, y) => ok(back(x, y)) } : null;
}
// the middle of a pixel, in the file's own coordinates
export const pixelXY = ({ bbox: [x0, y0, x1, y1], width, height }, col, row) => [x0 + ((col + 0.5) * (x1 - x0)) / width, y1 - ((row + 0.5) * (y1 - y0)) / height];

// where a row crosses a unit: the middle of its widest stretch inside, or null
function widest(parts, row) {
  const at = [];
  for (const ring of parts) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xa, ya] = ring[j], [xb, yb] = ring[i]; if (ya > row !== yb > row) at.push(xa + ((row - ya) / (yb - ya)) * (xb - xa)); }
  at.sort((a, b) => a - b);
  let best = null;
  for (let i = 0; i + 1 < at.length; i += 2) if (!best || at[i + 1] - at[i] > best.w) best = { w: at[i + 1] - at[i], x: (at[i] + at[i + 1]) / 2 };
  return best && best.x;
}
// the shown units of the shown polygon layers that reach the picture, in its pixels: [{ name, rings: [[[col, row]]], size, label: [col, row], under }]. under: the name
// stands below the outline; inside it when another unit lies there
export function cubeOutlines(layers, info, place) {
  if (!place || !info?.bbox) return [];
  const { bbox: [x0, y0, x1, y1], width: W, height: H } = info, polys = [];
  for (const layer of layers || []) {
    if (layer.geomType !== "polygon" || layer.visible === false) continue;
    for (const u of unitPolygons(layer)) {
      if (u.hidden || !u.box) continue;
      const parts = [], box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const ring of u.parts) {
        const r = [];
        ring.forEach(([x, y], i) => {
          const p = place.toFile(x, y);
          if (!p) return;
          const c = ((p[0] - x0) / (x1 - x0)) * W, k = ((y1 - p[1]) / (y1 - y0)) * H, l = r[r.length - 1];
          if (l && i < ring.length - 1 && Math.abs(c - l[0]) < 0.25 && Math.abs(k - l[1]) < 0.25) return;
          r.push([c, k]);
          if (c < box[0]) box[0] = c; if (k < box[1]) box[1] = k; if (c > box[2]) box[2] = c; if (k > box[3]) box[3] = k;
        });
        if (r.length > 2) parts.push(r);
      }
      if (parts.length && box[2] > 0 && box[0] < W && box[3] > 0 && box[1] < H) polys.push({ ...u, parts, box });
    }
  }
  return polys.map((p) => {
    const mid = (Math.max(0, p.box[0]) + Math.min(W, p.box[2])) / 2, low = p.box[3] + 0.02 * H, row = (Math.max(0, p.box[1]) + Math.min(H, p.box[3])) / 2;
    const under = low < 0.94 * H && !polygonOnTop(polys, mid, low);
    return { name: p.unit?.trim() || "", rings: p.parts, size: (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]), label: under ? [mid, p.box[3]] : [widest(p.parts, row) ?? mid, row], under };
  });
}
