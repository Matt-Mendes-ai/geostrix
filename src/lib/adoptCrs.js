// medianLonLat (TASKS.csv #2833): the middle of points whose x / y are longitude / latitude, for askAdoptCrs's `at`; null when they are not degrees
export function medianLonLat(points) {
  const ok = (points || []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Math.abs(p.x) <= 180 && Math.abs(p.y) <= 90);
  if (!ok.length || ok.length < (points || []).length * 0.9) return null;
  const m = (k) => ok.map((p) => p[k]).sort((a, b) => a - b)[ok.length >> 1];
  return { lon: m("x"), lat: m("y") };
}
// TASKS.csv #607 — the default project CRS is 3156 (NAD83(CSRS) UTM 9N, the Golden Triangle). Data from anywhere
// else, imported into an EMPTY project, used to be reprojected into zone 9 without a word (a UTM 10 property
// landed at ~1,020,000 E). When nothing is loaded yet and the file DECLARES a different CRS GeoStrix can use
// (.prj, GeoPackage, a srid column with one value), the user is asked whether to make it the project CRS.
// Returns the EPSG code to adopt, or null to keep the current one. `confirm` is injectable for tests.
import { crsAreaOf, crsName, isGeographicCrs } from "./reproject.js";
import { isFootCrs } from "./metreUnits.js"; // TASKS.csv #5334
import { EXPORT_RESULT_EVENT } from "./desktop.js";
import { collarCentreLonLat, crsCandidatesAt, utmZoneOf } from "./projectCrs.js";
import { t as tr } from "./i18n.js";
import { askConfirm } from "./confirmDialog.js"; // TASKS.csv #3957
import { projectTargetEpsg, onLocalGrid } from "./projectTarget.js"; // TASKS.csv #4966

// TASKS.csv #4096 (Main's guard rails) — a project whose CRS was never set takes a file's declared CRS without a question (#615); a map
// layer in latitude / longitude (a report-area outline in GDA2020 degrees, found live in #4056) made the whole project geographic, and the
// collars after it met a project in degrees. The metric CRS of the layer's place instead: crsCandidatesAt(centre)[0], only when the box
// [x0, y0, x1, y1] is in degrees, at most 6 degrees wide and inside one UTM zone and hemisphere. A box too big for one zone, or none,
// gives null: the caller keeps today's behaviour (the declared CRS, then the degrees banner, #1148), never a wrong zone.
// -> { code, name } or null
export function metricCrsForExtent(declaredEpsg, box) {
  if (!isGeographicCrs(Number(declaredEpsg)) || !Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return null;
  const [x0, y0, x1, y1] = box;
  if ([x0, x1].some((v) => Math.abs(v) > 180) || [y0, y1].some((v) => Math.abs(v) > 90)) return null; // not degrees (#2678)
  if (x1 - x0 > 6 || utmZoneOf(x0) !== utmZoneOf(x1) || (y0 < 0) !== (y1 < 0)) return null; // more than one zone
  const m = crsCandidatesAt((x0 + x1) / 2, (y0 + y1) / 2)[0];
  return m ? { code: m.code, name: m.name } : null;
}

export function shouldOfferCrs({ isEmpty, currentEpsg, declaredEpsg }) {
  const cur = Number(currentEpsg), d = Number(declaredEpsg);
  return !!isEmpty && Number.isInteger(d) && d > 0 && d !== cur && !!crsName(d);
}

// TASKS.csv #1148 — at: { lon, lat } of the data, when it is known. A file in latitude / longitude must not become the project's
// CRS: x and y in degrees against elevations in metres draws terrain as spikes (Matt: public samples in Australia, then SRTM).
// With a place, the metric CRS for it is offered instead, and the data is reprojected into that.
// crsSet (TASKS.csv #2833): the project's CRS was chosen (store project.crsSet); then a file never offers to replace it. Callers that pass
// nothing keep the #607 behaviour. A geographic CRS with no `at` is never offered (#1148's rule, whatever the caller): before, a caller
// without `at` offered EPSG:4269 to an empty project and OK made it the project CRS (GSC review B3).
// TASKS.csv #4160 — the CRS a file gives a project whose CRS was never chosen (crsSet false: project.epsg is only the placeholder, EPSG:3156):
// its declared CRS without a question (#615, as the 3D View's import takes it), or for latitude / longitude the metric CRS of its place (`at`,
// #1148); null when neither, and the import keeps the file's coordinates (projectTargetEpsg, #2287). It used to ask 'This project is empty and
// its CRS is NAD83(CSRS) / UTM zone 9N' of an empty project, and to reproject a non-empty one's data into the placeholder without a word.
export function unsetProjectCrs(declaredEpsg, at = null, fileName = null, say = fileName != null) { // say: #6060 — a file asked about first is spoken of after the answer
  const d = Number(declaredEpsg);
  if (!(Number.isInteger(d) && d > 0) || !crsName(d)) return null;
  const foot = isFootCrs(d); // TASKS.csv #5334 — GeoStrix works in metres: a foot CRS is never taken, the file is converted into the metric CRS of its place
  if (!isGeographicCrs(d) && !foot) return d;
  if (foot && !at) at = areaCentre(d);
  const m = at && Number.isFinite(at.lon) && Number.isFinite(at.lat) ? crsCandidatesAt(at.lon, at.lat)[0] : null;
  if (foot && m && say) sayConverted(fileName, m.name);
  return m?.code ?? null;
}
// #5334 — said here, for every importer (some set the CRS without a word); it stays until dismissed
const sayConverted = (fileName, v) => { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: true, sticky: true, message: tr("{fileName}: feet converted to {v}, metres.", { fileName: fileName || tr("The file"), v }) } })); } catch { /* no window */ } };
// crsUnset (#4160): the project's CRS was never chosen (store project.crsSet === false)
// TASKS.csv #5334 — where points in a CRS are: { lon, lat } of their middle, for `at`; null for a metric CRS (its own code is taken)
export function placeIn(epsg, points) {
  if (isGeographicCrs(Number(epsg))) return medianLonLat(points);
  return isFootCrs(epsg) ? collarCentreLonLat(points, Number(epsg)) : null;
}
const areaCentre = (d) => { const a = crsAreaOf(d); return a ? { lon: a[2] >= a[0] ? (a[0] + a[2]) / 2 : ((a[0] + a[2] + 360) / 2 + 540) % 360 - 180, lat: (a[1] + a[3]) / 2 } : null; };
export async function askAdoptCrs({ isEmpty, currentEpsg, declaredEpsg, fileName, at = null, crsSet = false, crsUnset = false }, confirm = (m) => askConfirm(m)) {
  if (crsUnset && !crsSet) return unsetProjectCrs(declaredEpsg, at, fileName);
  if (crsSet || !shouldOfferCrs({ isEmpty, currentEpsg, declaredEpsg })) return null;
  const cur = Number(currentEpsg), d = Number(declaredEpsg);
  if (isGeographicCrs(d) && !at) return null; // #2833 — degrees never become the project CRS
  const foot = isFootCrs(d);
  if (foot && !at) at = areaCentre(d); // #5334
  // TASKS.csv #5436 — undefined: the question was taken down (another project is shown) and the importer does nothing more. Not null: that is Cancel, which acts.
  const answer = async (text, yes) => { const a = await confirm(text); return a === null ? undefined : a ? yes : null; };
  if (at && (foot || isGeographicCrs(d))) {
    const m = crsCandidatesAt(at.lon, at.lat)[0];
    if (!m || m.code === cur) return null;
    if (foot) return answer(tr("{file} is in feet.\n\nOK: use {name}.\nCancel: keep {cur}.", { file: fileName, name: m.name, cur: crsName(cur) || `EPSG:${cur}` }), m.code);
    return answer(tr("This project is empty and its CRS is {cur} (EPSG:{code}).\n{file} is in latitude and longitude, which cannot be a project CRS.\n\nOK: use {name} (EPSG:{m}) for this area and reproject the data into it.\nCancel: keep EPSG:{code}.", { cur: crsName(cur) || "?", code: cur, file: fileName, name: m.name, m: m.code }), m.code);
  }
  return answer(
    `This project is empty and its CRS is ${crsName(cur) || "?"} (EPSG:${cur}).\n` +
    `${fileName} is in ${crsName(d)} (EPSG:${d}).\n\n` +
    `OK — use EPSG:${d} as the project CRS (the data keeps its own coordinates).\n` +
    `Cancel — keep EPSG:${cur} and reproject the data into it.`, d);
}

// TASKS.csv #4966 — one source for an importer's CRS: on a new project the status bar said "CRS: not set" while the FDEM import asked
// "This project is empty and its CRS is NAD83(CSRS) / UTM zone 9N (EPSG:3156)" (the placeholder) and, on Cancel, reprojected into it. The
// project's CRS is quoted and used only when it is set (projectTargetEpsg); an unset one takes the #4160 rules (the declared CRS, or the
// metric CRS of the data's place, without a question), else there is no target and the file keeps its own coordinates.
// -> { adopted (the EPSG code to set as the project's, or null), target (the CRS to reproject into, or null) }
export async function adoptImportCrs({ project, projectIsEmpty, declaredEpsg, fileName, at = null }, confirm = undefined) {
  const base = projectTargetEpsg(project), current = base == null ? null : Number(base);
  if (!declaredEpsg || onLocalGrid(project) /* #5304 — an empty project too */) return { adopted: null, target: current };
  const adopted = await askAdoptCrs({ isEmpty: projectIsEmpty, currentEpsg: current, declaredEpsg, fileName, at, crsSet: project?.crsSet === true, crsUnset: project?.crsSet === false && !project?.localGrid }, confirm);
  if (adopted === undefined) return null; // #5436 taken down: no CRS to import into
  return { adopted: adopted ?? null, target: adopted ?? current };
}

// For importers that settle the source CRS deep inside (raster.js buildRasterImport / parseDEMFiles): returns a
// (sourceEpsg, currentEpsg) => epsg function they call once the file's CRS is known.
// bbox (TASKS.csv #2678): the file's box in its own CRS. A geographic tag on numbers that are not degrees (a mis-tagged GeoTIFF in metres)
// is not offered at all: it would have made the whole project EPSG:4326. A box in degrees is offered the metric CRS of its place (#1148).
// live (TASKS.csv #3963): () => boolean, a plain file import's job (job.isLive): the chooser runs INSIDE the parser's own await, and the project
// may have changed by then; setEpsg and the question belong to the project the import started in, so a chooser that is no longer live asks nothing and
// sets nothing (the import then lands nowhere: its landed() is false)
export function projectEpsgChooser({ isEmpty, setEpsg, fileName, notify, live = null, crsUnset = false }, confirm = undefined) { // crsUnset: #4160
  return async (sourceEpsg, currentEpsg, bbox = null) => {
    if (live && !live()) return currentEpsg;
    let at = null;
    if (isFootCrs(sourceEpsg) && Array.isArray(bbox)) at = placeIn(sourceEpsg, [{ x: (bbox[0] + bbox[2]) / 2, y: (bbox[1] + bbox[3]) / 2 }]); // #5334
    else if (isGeographicCrs(Number(sourceEpsg)) && Array.isArray(bbox) && bbox.length === 4 && bbox.every(Number.isFinite)) {
      const [x0, y0, x1, y1] = bbox;
      if ([x0, x1].some((v) => Math.abs(v) > 180.5) || [y0, y1].some((v) => Math.abs(v) > 90.5)) return currentEpsg; // #2678 — not degrees
      at = { lon: (x0 + x1) / 2, lat: (y0 + y1) / 2 };
    }
    const d = await askAdoptCrs({ isEmpty, currentEpsg, declaredEpsg: sourceEpsg, fileName, at, crsUnset }, ...(confirm ? [confirm] : []));
    // #5436 taken down: d is undefined, and the importer's own project check drops the file
    if (live && !live()) return currentEpsg; // the question is a dialog now: the project may have changed while it was open (#3957 + #3963)
    if (!d) return currentEpsg;
    setEpsg(d);
    notify?.(`Project CRS set to ${crsName(d)} (EPSG:${d}) from ${fileName}.`);
    return d;
  };
}
