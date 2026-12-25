// TASKS.csv #1564 (review #1497, Lawyers) — the solids a tool can search inside, split into closed ones (with their volume, first, largest
// first) and open meshes (their open-edge count): Undrilled zones offered all 12 imported VLF isosurfaces and refused each after Run,
// and two grade shells named 'Au > 1 ppm shell' (one open, one closed) could not be told apart. The closure check and the volume are
// kept per index array (a model's mesh keeps its index buffer until it is rebuilt), so the list does not re-scan every mesh each render.
import { isMeshClosed } from "./meshQuery.js";
import { meshVolume } from "./unitVolumes.js";
import { shellFigure } from "./shellVolume.js"; // TASKS.csv #5725

const cache = new WeakMap(); // indices -> { n, closed, openEdges, volumeM3 }
function check(s) {
  const idx = s.indices;
  const hit = idx && typeof idx === "object" ? cache.get(idx) : null;
  if (hit && hit.n === s.positions?.length) return hit;
  const c = isMeshClosed(s.positions, idx);
  const r = { n: s.positions?.length, closed: c.closed, openEdges: c.boundaryEdges, volumeM3: c.closed ? Math.abs(meshVolume(s.positions, idx)) : null };
  if (idx && typeof idx === "object") cache.set(idx, r);
  return r;
}
// TASKS.csv #5336 — a surface record's closure for the solid tools, the one answer for Solid tools and Grade-tonnage: the saved flag where a tool
// set "closed", else the mesh is asked, once per mesh (an imported solid carries no flag). A saved record holds its mesh; the 3D View's record does
// not, so meshOf(id) reads it (new arrays at every call: the answer is kept on the record, replaced when its mesh changes).
// -> "closed" | "artificial" (watertight, but part of it is the search-radius wall) | "open"
const shutOf = new WeakMap(); // the record's index array, else the record -> watertight
export function surfaceClosure(s, meshOf) {
  if (!s) return "open";
  if (s.closure === "closed") return "closed";
  const key = s.indices || s;
  let shut = shutOf.get(key);
  if (shut === undefined) {
    const m = s.indices ? { positions: s.vertices, indices: s.indices } : meshOf?.(s.id);
    if (!m?.positions?.length || !m.indices?.length) return "open"; // not kept: the mesh may not be built yet
    shutOf.set(key, (shut = isMeshClosed(m.positions, m.indices).closed));
  }
  return !shut ? "open" : s.closure === "artificial" ? "artificial" : "closed";
}
// the flag for a solid made from others: one made from an artificially closed solid keeps that, part of its boundary is still the wall
export const resultClosure = (closed, ...inputs) => (!closed ? "open" : inputs.some((s) => s?.closure === "artificial") ? "artificial" : "closed");
// solids: [{ id, name, positions, indices }] -> { closed: [{ ...s, volumeM3 }], open: [{ ...s, openEdges }] }
export function solidChoices(solids) {
  const closed = [], open = [];
  for (const s of solids || []) {
    if (!s?.positions?.length || !s?.indices?.length) continue;
    const r = check(s);
    if (r.closed) closed.push({ ...s, volumeM3: shellFigure(s)?.m3 ?? r.volumeM3 }); else open.push({ ...s, openEdges: r.openEdges });
  }
  closed.sort((a, b) => b.volumeM3 - a.volumeM3);
  return { closed, open };
}
