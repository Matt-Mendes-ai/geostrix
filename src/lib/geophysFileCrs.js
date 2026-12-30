// TASKS.csv #6060 — the CRS a boundary, a claim or a DC / IP station file names, given to a project whose CRS was never chosen (project.epsg is then only the placeholder), as the
// 3D View, TEM, rasters and KML do (#615, #4160). When the project already holds data and none of it would lie within 50 km of the file, that data is probably in another CRS: asked first.
import { unsetProjectCrs, placeIn } from "./adoptCrs.js";
import { crsName, getProj4Def, pointTransform } from "./reproject.js";
import { askConfirm } from "./confirmDialog.js";
import { kmText } from "./landingCheck.js";
import { t as tr } from "./i18n.js";

export const FAR_DATA_M = 50000;
const crsLabel = (c) => (crsName(Number(c)) ? `${crsName(Number(c))} (EPSG:${c})` : `EPSG:${c}`);
const ends = (l) => [{ x: parseFloat(l?.x0), y: parseFloat(l?.y0) }, { x: parseFloat(l?.x1), y: parseFloat(l?.y1) }];
// how far the nearest of the project's data lies from the box, in metres; null with none that has a place. The nearest, not the middle: one collar left at 0, 0 changes nothing
function nearestData(data, [x0, y0, x1, y1]) {
  let best = Infinity;
  const take = (a, b, c, d) => { const m = Math.hypot(Math.max(0, x0 - c, a - x1), Math.max(0, y0 - d, b - y1)); if (m < best) best = m; }; // NaN is never less
  const points = (list) => { for (const p of list || []) take(p?.x, p?.y, p?.x, p?.y); };
  points(data.collars); points(data.surfaceSamples); points(data.plannedHoles);
  for (const l of Object.values(data.layers || {})) if (Array.isArray(l)) points(l);
  for (const l of data.dcipLines || []) points(ends(l.line));
  for (const o of [...(data.rasters || []), data.terrain, ...(data.mapLayers || [])]) if (o?.bbox) take(...o.bbox);
  for (const b of data.boundaries || []) for (const pl of b.polylines || []) points(pl);
  for (const m of data.voxelModels || []) points(m.cells);
  return Number.isFinite(best) ? best : null;
}
// src: the EPSG code the file names; points: [{ x, y }] read in it; data: () => the store; batch: the files picked together ("Not now" for one is for all); gone: a pick's startBatch()
// -> the code to set as the project's | null: nothing to give, or not wanted | undefined: another project is shown, do nothing
export async function takeFileCrs({ project, src, points, fileName, data = null, batch = {}, gone = null }) {
  if (!src || batch.notNow || project?.crsSet !== false || project.localGrid) return null;
  const at = placeIn(src, points), to = unsetProjectCrs(src, at); // to: a metric CRS, for a file in degrees or feet
  if (!to) return null;
  await Promise.all([getProj4Def(Number(src)), getProj4Def(to)]);
  const T = Number(src) === to ? null : pointTransform(Number(src), to), box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points || []) { const [x, y] = T ? T(p.x, p.y) : [p.x, p.y]; if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
  const far = data && box.every(Number.isFinite) ? nearestData(data() || {}, box) : null;
  if (far > FAR_DATA_M) {
    const yes = await askConfirm(tr("In {crs}, {file} lies {km} km from your data.", { file: fileName, crs: crsLabel(to), km: kmText(far) }), { okLabel: tr("Use {v}", { v: `EPSG:${to}` }), cancelLabel: "Not now" });
    if (yes === null || gone?.(true)) return undefined;
    if (!yes) { batch.notNow = true; return null; }
  }
  unsetProjectCrs(src, at, fileName, true); // says that feet were converted
  return to;
}
export const crsSetText = (epsg) => (epsg ? tr("Project CRS set to {v}.", { v: crsLabel(epsg) }) : "");
