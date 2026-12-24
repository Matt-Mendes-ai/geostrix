// TASKS.csv #5692 — the units of a project's coordinates as an exported file says them (English). A project in feet has feet across the ground and metres
// for elevations (metreUnits.js), so a format with one unit for all three axes cannot name it: the DXF and OMF exports claimed metres.
import { mapUnit, mapUnitMetres } from "./metreUnits.js";

export const acrossName = (project) => {
  const u = mapUnit(project), k = mapUnitMetres(project);
  return u === "m" ? "metres" : u === "ft" ? (Math.abs(k - 0.3048) < 1e-9 ? "international feet" : "US survey feet") : u === "°" ? "degrees" : u === "yd" ? "yards" : u === "km" ? "kilometres" : "the CRS's own unit";
};
export const oneUnit = (project) => mapUnit(project) === "m"; // metres on all three axes
export const axesText = (project) => (oneUnit(project) ? "metres" : `easting and northing in ${acrossName(project)}, elevations in metres`);
