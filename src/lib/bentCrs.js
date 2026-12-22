// TASKS.csv #3678 — a bent section's points are in the CRS written on it. `crsCheck` (set on opening a file, lib/projectFields.js): the file had it in
// another CRS than the project's (reprojected by a GeoStrix that does not know bent sections), so its points are moved, or it is marked `crsOff`.
// Without that mark, another CRS is the project's CRS named anew while open: the data did not move, so only the record follows.
import { reprojectXY, getProj4Def } from "./reproject.js";

export async function settleBentCrs(list, epsg) {
  if (!epsg || !(list || []).some((s) => s.crsCheck || s.epsg !== epsg)) return list;
  let changed = false;
  const out = await Promise.all(list.map(async (s) => {
    if (s.crsOff && !s.crsCheck) return s;
    if (!s.crsCheck && s.epsg === epsg) return s;
    changed = true;
    const { crsCheck, crsOff, ...rest } = s;
    if (!crsCheck || rest.epsg === epsg) return { ...rest, epsg };
    await Promise.all([getProj4Def(rest.epsg), getProj4Def(epsg)].map((p) => p.catch(() => null)));
    const vertices = rest.vertices.map((v) => { const p = reprojectXY(v.x, v.y, rest.epsg, epsg); return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null; });
    if (vertices.some((v) => !v)) return { ...rest, crsOff: true };
    const a = vertices[0], b = vertices.at(-1);
    return { ...rest, epsg, vertices, ax: a.x, ay: a.y, bx: b.x, by: b.y };
  }));
  return changed ? out : list;
}
