// TASKS.csv #5685 — the unit a DXF names for itself ($INSUNITS), against the project's: it was dropped without a word. Nothing is converted: the coordinates are
// taken as the project's, and elevations as metres. Inches and millimetres are what CAD templates write whatever the drawing is in, so they are not said.
import { metresPerUnit, isFootCrs } from "./metreUnits.js";
import { projectUnit } from "./gocadUnits.js";
import { t as tr } from "./i18n.js";

const UNITS = { 2: ["ft", 0.3048], 3: ["mi", 1609.344], 5: ["cm", 0.01], 6: ["m", 1], 7: ["km", 1000], 10: ["yd", 0.9144], 21: ["US survey ft", 1200 / 3937] };
// text: the file's (its start is enough). en: a solid's own note, project text
export function dxfUnitNote(text, en = false, { to, k } = projectUnit()) {
  const head = String(text).slice(0, 1 << 16), own = /^\s*999\s+GeoStrix ([^\r\n]*)/.exec(head)?.[1];
  let unit = UNITS[/\$INSUNITS\s+70\s+(\d+)/.exec(head)?.[1]], metresUp = false;
  const crs = Number(/CRS: EPSG:(\d+)/.exec(own || "")?.[1]);
  if (own && /^cross-section \| units: (US survey|international) feet/.test(own)) unit = UNITS[/US survey/.test(own) ? 21 : 2]; // a 3D section stands in feet on all axes
  else if (own && crs && isFootCrs(crs)) { unit = ["ft", metresPerUnit(crs)]; metresUp = true; } // before #5692 it named metres
  if (!unit) return "";
  const notes = [];
  if (to && (to === "°" || Math.abs(unit[1] / k - 1) > 1e-3)) notes.push(en ? `check the position (the file is in ${unit[0]}, the project in ${to})` : tr("Check the position: the file is in {unit}, the project in {to}.", { unit: unit[0], to }));
  if (unit[1] !== 1 && !metresUp) notes.push(en ? `elevations in ${unit[0]} taken as metres` : tr("Elevations in {unit} taken as metres.", { unit: unit[0] })); // #5752: the file's unit is said
  return notes.join(en ? ", " : " ");
}
