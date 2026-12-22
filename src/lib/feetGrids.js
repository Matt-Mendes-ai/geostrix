// TASKS.csv #5352 — grids and Euler solutions made in a project in feet before the filters took the cell size in metres: their depths, heights and
// per-metre values are wrong, and stay so in a saved project. Nothing saved with them named the CRS, so a new one records that its lengths are in
// metres (lengthsIn: "m", in the raster's filter record or the survey's), one without the record is judged by the project's CRS, and a reprojection
// writes the record before that CRS is gone. A project reprojected from feet by an earlier version cannot be told apart. Pure.
import { inFeet, isFootCrs } from "./metreUnits.js";

const KINDS = new Set(["upward", "vd1", "as", "tiltdepth", "worms"]); // tilt, RTP, RTE and the matched filter do not depend on the unit
const recordOf = (o) => (o?.filter ? (o.filter.lengthsIn || KINDS.has(o.filter.kind) ? o.filter : null) : o?.method === "euler_depth" ? o : null);

// o: a raster of the project, or a point survey's entry in geophysSurveys
export function madeInFeet(o, project) {
  const rec = recordOf(o);
  return !!rec && (rec.lengthsIn ? rec.lengthsIn === "ft" : inFeet(project));
}
// what a new result says of itself: a filter run on a wrong grid gives a wrong one, whatever its own cell size
export const lengthsOf = (source, project) => (madeInFeet(source, project) ? "ft" : "m");

const stamped = (o, unit) => {
  const rec = recordOf(o);
  if (!rec || rec.lengthsIn) return o;
  return o.filter ? { ...o, filter: { ...o.filter, lengthsIn: unit } } : { ...o, lengthsIn: unit };
};
// the records written as the project leaves the CRS the results were made in; the same object back when there is nothing to write
export function stampLengths(items, fromEpsg) {
  if (!items) return items;
  const unit = isFootCrs(fromEpsg) ? "ft" : "m";
  let changed = false;
  const one = (o) => { const n = stamped(o, unit); if (n !== o) changed = true; return n; };
  const out = Array.isArray(items) ? items.map(one) : Object.fromEntries(Object.entries(items).map(([k, v]) => [k, one(v)]));
  return changed ? out : items;
}
