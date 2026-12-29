// TASKS.csv #5994 — a point survey's degree question (lib/degreeCoords.js): "ask", "set", "untied" or null. Columns named longitude and latitude say it themselves,
// but not against a mine grid chosen as the Source CRS, which stays chosen from one file to the next: they were read as metres on it, 11 km off. Asked then.
import { degreesState } from "./degreeCoords.js";
import { isMineSource } from "./mineGrid.js";
import { isGeographicCrs } from "./crsDefs.js";
import { onLocalGrid } from "./projectTarget.js";

// source: the Source CRS ("" | a code | "mine"); header: the file's own CRS; answer: "wgs84" | "metres", this file's
export function surveyDegrees({ project, rows, x, y, source, header, answer }) {
  const named = /lon/i.test(x) && /lat/i.test(y), told = answer === "wgs84";
  const sourceEpsg = named && isMineSource(source) ? (told ? 4326 : "") : source || (told || named ? 4326 : "") || header;
  return degreesState({ project, rows, mapping: { x, y }, sourceEpsg, metres: answer === "metres", unset: true /* #6015 */ });
}
// TASKS.csv #6015 — degrees read into a project with no CRS give it the metric CRS of their place (unsetProjectCrs); where none is offered (past 84 degrees) they are refused,
// never kept as metres. target: the CRS they go into
export const degreesUnplaced = (project, epsg, target) => project?.crsSet === false && !onLocalGrid(project) && !target && !!epsg && isGeographicCrs(epsg);
// the Source CRS this file is read with: "WGS 84" answered over a mine grid is for this file only
export const surveySource = (source, degrees) => (degrees === "set" && isMineSource(source) ? "" : source);
