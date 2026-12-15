// TASKS.csv #2120 / #3314 / #4874 — the Pit area: which blocks a pit prices. One set of filters for the Pit shell, its Edit and Nested pits.
import { ringContains } from "./polygonRings.js";

// only the blocks whose centre lies inside: the by-product, the other grades and the penalty lines (an outside block earns nothing)
export function clipToRing(model, ring) {
  if (!model || !ring) return model;
  return { ...model, cells: model.cells.filter((c) => ringContains(ring, [c.x, c.y])) };
}

// TASKS.csv #3314 (review Galore Creek) — with a Pit area the model's blocks outside it were left out of the run, so the walls cut through
// them as rock 'outside the block model', costed as barren and blamed on undrilled ground (246 Mt of estimated, paying rock; 55 % 'outside
// the model' where 29 % was). They now go in as known waste (grade 0, their own tonnage): the area still limits what is priced, and the
// barren share counts only rock outside the model. Only the blocks the walls can reach: within the area's box padded by the model's height
// over tan(slope) (the area still keeps the grid to one prospect of a model that covers several).
export function ringWithWaste(model, ring, slopeDeg) {
  if (!model || !ring) return model;
  const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]);
  let z0 = Infinity, z1 = -Infinity;
  for (const c of model.cells) { if (c.z - (c.dz || 0) / 2 < z0) z0 = c.z - (c.dz || 0) / 2; if (c.z + (c.dz || 0) / 2 > z1) z1 = c.z + (c.dz || 0) / 2; }
  const sl = Number(slopeDeg) > 0 && Number(slopeDeg) < 90 ? Number(slopeDeg) : 45, pad = Number.isFinite(z1 - z0) ? (z1 - z0) / Math.tan((sl * Math.PI) / 180) : 0;
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity; // no Math.min(...spread) (#371)
  for (let k = 0; k < xs.length; k++) { if (xs[k] < bx0) bx0 = xs[k]; if (xs[k] > bx1) bx1 = xs[k]; if (ys[k] < by0) by0 = ys[k]; if (ys[k] > by1) by1 = ys[k]; }
  bx0 -= pad; bx1 += pad; by0 -= pad; by1 += pad;
  const cells = [];
  for (const c of model.cells) { if (ringContains(ring, [c.x, c.y])) cells.push(c); else if (c.x >= bx0 && c.x <= bx1 && c.y >= by0 && c.y <= by1) cells.push({ ...c, value: 0, areaOut: true }); }
  return { ...model, cells };
}

export const ringOf = (designString) => (designString?.vertices || []).map((p) => [p[0], p[1]]);

// TASKS.csv #4874 (Codex audit 25, GS-226) — the area a saved shell was run in, for running it again. The shell carries its outline
// (inputs.areaRing). An older one carries only the name and the block count: it is found again while a closed design string of that name
// still holds that many blocks. -> null (no area) | { name, ring } | { name, missing: true }
export function savedPitArea(params, designStrings = [], model = null) {
  const ring = params?.inputs?.areaRing, name = params?.pitArea || "";
  if (ring?.length > 2) return { name, ring };
  if (!name) return null;
  for (const s of designStrings) {
    if (s.name !== name || !s.closed || !(s.vertices?.length > 2)) continue;
    const r = ringOf(s);
    if (params.blocksInArea == null || clipToRing(model, r)?.cells.length === params.blocksInArea) return { name, ring: r };
  }
  return { name, missing: true };
}
