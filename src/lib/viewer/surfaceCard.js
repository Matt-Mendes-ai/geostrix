// TASKS.csv #5689 — what a row and a card of 3D Modelling's Model tab show (viewer/SidePanelModel.jsx): the group a surface is listed in, its versions under one row, and which
// figures its card can print. The rules for the volume are those of the full block (viewer/ModelCardParts.jsx, SurfaceVolume), in the same order.
import { SOLID_SURFACE_TYPES } from "./modelHelpers.js";
import { withheldWhy } from "../paneSteps.js";

const DESIGNS = new Set(["pit_shell", "pit_design", "design_solid", "stope", "dump", "development", "clipped_solid", "boolean_solid"]);
export const isSolid = (s) => SOLID_SURFACE_TYPES.has(s.type) || DESIGNS.has(s.type);

// 879,000 m³ stays as it is; 1,240,000 is 1.24 M. Three figures, as everywhere (#3284); the exact number is in the tooltip
export const bigFigure = (v, unit) => { const [n, m] = Math.abs(v) >= 999500 ? [v / 1e6, "M"] : [v, ""]; return `${Number(n.toPrecision(3)).toLocaleString()} ${m}${unit}`; };

// "ok", or why there is no volume: "mesh" (no geometry), "crs", "samples" and "far" (#1683, #4205), "one" (#5720), "radius" (#5540), "open", "inside" (#4755)
// "wait": there is a mesh and its volume is still being worked out (a big solid takes seconds)
export function volumeState(s, vol, metric, mesh = false) {
  if (!vol && !mesh) return "mesh";
  if (!metric) return "crs";
  const why = withheldWhy(s); if (why) return why === "wall" ? "radius" : why;
  if (!vol) return "wait";
  if (vol.watertight) return "ok";
  return vol.openEdgeCount > 0 ? "open" : vol.triangleCount > 0 ? "inside" : "mesh";
}

// one row per surface; the versions of one surface (#93) under the accepted one, or the newest. -> [{ s, others: [the rest, newest first] }], in the list's order
export function versionRows(surfaces, byId) {
  const here = new Set(surfaces.map((s) => s.id)), done = new Set(), out = [];
  for (const s of surfaces) {
    if (done.has(s.id)) continue;
    const line = (byId.get(s.id)?.lineage || [s]).filter((x) => here.has(x.id)), head = line.findLast((x) => x.accepted) || line[line.length - 1] || s;
    for (const x of line) done.add(x.id);
    out.push({ s: surfaces.find((x) => x.id === head.id), others: line.filter((x) => x.id !== head.id).reverse() });
  }
  return out;
}
// Shift + click: every id from the last one clicked to this one, in the order shown
export function rangeOf(order, from, to) {
  const a = order.indexOf(from), b = order.indexOf(to);
  return a < 0 ? [to] : order.slice(Math.min(a, b), Math.max(a, b) + 1);
}
