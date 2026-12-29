// TASKS.csv #5593 — x / y that are degrees in a projected project are never taken as metres without an answer.
import { xyLookLikeDegrees } from "./stationDegrees.js";
import { isGeographicCrs } from "./crsDefs.js";
import { isFootCrs } from "./metreUnits.js";
import { onLocalGrid } from "./projectTarget.js";
import { tieInvertible } from "./tieCheck.js";

export const projectedProject = (p) => !!p?.epsg && p.crsSet !== false && !p.localGrid && !isGeographicCrs(p.epsg);
// -> "ask": nothing says what these degree-like numbers are (a small local grid looks the same); "set": they are read as degrees; null
// #6015 — unset: a project whose CRS was never chosen is asked too (a point survey: the answer gives it one); the collar import asks for the CRS itself
// #5994 — on a local mine grid too, where the tie brings them in; "untied": it has none, so degrees cannot be placed
export function degreesState({ project, rows, mapping, sourceEpsg, metres = false, perRowEpsgCol, unset = false }) {
  const grid = onLocalGrid(project);
  if (metres || !(grid || projectedProject(project) || (unset && project?.crsSet === false)) || !xyLookLikeDegrees(rows, mapping?.x, mapping?.y, { min: 1 })) return null;
  if (perRowEpsgCol && (rows || []).some((r) => String(r[perRowEpsgCol] ?? "").trim())) return null; // the file's own CRS column says it
  if (sourceEpsg && !isGeographicCrs(sourceEpsg)) return null;
  if (grid && !tieInvertible(project.localGrid.tie)) return "untied";
  return sourceEpsg ? "set" : "ask";
}

// the collars over `maxKm` from the median one -> [{ c, km }]
export function farCollars(collars, project, maxKm = 1000) {
  const pts = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
  const mid = (k) => pts.map((c) => c[k]).sort((a, b) => a - b)[pts.length >> 1];
  const kmPer = project?.epsg && isGeographicCrs(project.epsg) ? 111 : project?.epsg && isFootCrs(project.epsg) ? 0.0003048 : 0.001;
  const x = mid("x"), y = mid("y");
  return pts.map((c) => ({ c, km: Math.round(Math.hypot(c.x - x, c.y - y) * kmPer) })).filter((p) => p.km > maxKm);
}
