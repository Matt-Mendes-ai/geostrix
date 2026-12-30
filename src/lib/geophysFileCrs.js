// TASKS.csv #6060 — the CRS a boundary, a claim or a DC / IP station file names, given to a project whose CRS was never chosen (project.epsg is then only the placeholder), as the
// 3D View, TEM, rasters and KML do (#615, #4160). When the project already holds data and none of it would lie within 50 km of the file (the collars' own limit for "not in one frame",
// projectCrs.js collarSpread, #2181), that data is probably in another CRS: the project's CRS window asks first, the file's CRS chosen in it, with where the project's data would land.
import { unsetProjectCrs, placeIn } from "./adoptCrs.js";
import { crsName, getProj4Def, pointTransform } from "./reproject.js";
import { requestProjectCrs } from "./projectCrsRequest.js";
import { kmText } from "./landingCheck.js";
import { t as tr } from "./i18n.js";

export const FAR_DATA_M = 50000;
const SHOWN = 2000; // points of the project's data handed to the window
const crsLabel = (c) => (crsName(Number(c)) ? `${crsName(Number(c))} (EPSG:${c})` : `EPSG:${c}`);
const ends = (l) => [{ x: parseFloat(l?.x0), y: parseFloat(l?.y0) }, { x: parseFloat(l?.x1), y: parseFloat(l?.y1) }];
// how far the nearest of the project's data lies from the box, in metres; null with none that has a place. The nearest, not the middle: one collar left at 0, 0 changes nothing
// maps: the map layers' boxes, one kept in its own CRS (#5461) already in the file's
function nearestData(data, maps, [x0, y0, x1, y1]) {
  let best = Infinity; const seen = [];
  const take = (a, b, c, d) => { const m = Math.hypot(Math.max(0, x0 - c, a - x1), Math.max(0, y0 - d, b - y1)); if (m < best) best = m; if (seen.length < SHOWN && Number.isFinite(m)) seen.push({ x: (a + c) / 2, y: (b + d) / 2 }); }; // NaN is never less
  const points = (list) => { for (const p of list || []) take(p?.x, p?.y, p?.x, p?.y); };
  points(data.collars); points(data.surfaceSamples); points(data.plannedHoles);
  for (const l of Object.values(data.layers || {})) if (Array.isArray(l)) points(l);
  for (const l of data.dcipLines || []) points(ends(l.line));
  for (const b of [...(data.rasters || []).map((r) => r.bbox), data.terrain?.bbox, ...maps]) if (b) take(...b);
  for (const b of data.boundaries || []) for (const pl of b.polylines || []) points(pl);
  for (const m of data.voxelModels || []) points(m.cells);
  return Number.isFinite(best) ? { m: best, seen, what: data.collars?.length ? "collars" : "points" } : null;
}
const boxOf = (points, T) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points || []) { const [x, y] = T ? T(p.x, p.y) : [p.x, p.y]; if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
  return box.every(Number.isFinite) ? box : null;
};
const into = async (from, to) => { if (Number(from) === to) return null; await Promise.all([getProj4Def(Number(from)), getProj4Def(to)]); return pointTransform(Number(from), to); };
const mapBoxes = (layers, to) => Promise.all((layers || []).filter((l) => l.bbox).map(async (l) => { const [a, b, c, d] = l.bbox; return l.sourceEpsg ? boxOf([{ x: a, y: b }, { x: c, y: b }, { x: a, y: d }, { x: c, y: d }], await into(l.sourceEpsg, to)) : l.bbox; }));
// src: the EPSG code the file names; points: [{ x, y }] read in it; data: () => the store; batch: the files picked together ("Decide later" for one is for all); gone: a pick's startBatch()
// -> the code to set as the project's | null: nothing to give, or not wanted | undefined: another project is shown, do nothing
export async function takeFileCrs({ project, src, points, fileName, data = null, batch = {}, gone = null }) {
  if (!src || batch.later || project?.crsSet !== false || project.localGrid) return null;
  const at = placeIn(src, points), to = unsetProjectCrs(src, at); // to: a metric CRS, for a file in degrees or feet
  if (!to) return null;
  const T = await into(src, to), box = data && boxOf(points, T), far = box ? nearestData(data() || {}, await mapBoxes(data()?.mapLayers, to), box) : null;
  if (far?.m > FAR_DATA_M) {
    const a = await requestProjectCrs(tr("In {crs}, {file} lies {km} km from your data.", { file: fileName, crs: crsLabel(to), km: kmText(far.m) }), far.what === "collars" ? data().collars : far.seen, to, { what: far.what });
    if (a === undefined || gone?.(true)) return undefined;
    if (!a) { batch.later = true; return null; } // later, or a local grid
    if (Number(a) !== to) { await getProj4Def(Number(a)); return Number(a); } // the CRS the project's data is in: the file is converted into it
  }
  unsetProjectCrs(src, at, fileName, true); // says that feet were converted
  return to;
}
export const crsSetText = (epsg) => (epsg ? tr("Project CRS set to {v}.", { v: crsLabel(epsg) }) : "");
