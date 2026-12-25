// TASKS.csv #5684 — the AXIS_UNIT line of a GOCAD file: a unit per axis. GeoStrix keeps every elevation in metres, so a file's heights or depths are converted once, by
// the parser that reads them (-3280.84 ft was read as -3280.84 m). Easting and northing are never converted: they are the project's, and a different unit is said.
import { mapUnit, mapUnitMetres } from "./metreUnits.js";
import { t as tr } from "./i18n.js";

const US_FT = 1200 / 3937;
const METRES = { m: 1, meter: 1, meters: 1, metre: 1, metres: 1, ft: 0.3048, feet: 0.3048, foot: 0.3048, ift: 0.3048, ftus: US_FT, usft: US_FT, sft: US_FT, km: 1000, cm: 0.01, mm: 0.001, in: 0.0254, yd: 0.9144 };
// 'AXIS_UNIT "m" "m" "ft"' (or without the quotes) -> ["m", "m", "ft"]
export const axisUnits = (rest) => (String(rest).match(/"[^"]*"|[^\s"]+/g) || []).map((u) => u.replace(/"/g, "").trim());
const metresOf = (u) => METRES[String(u || "").toLowerCase().replace(/[^a-z]/g, "")] ?? null;
// metres in one unit of the heights: 1 where the file names no unit, or one not known here (read as before)
export const heightFactor = (units) => metresOf(units?.[2]) ?? 1;

// the project's unit across the ground, for a worker too: there no project is open, so the page hands it over (TASKS.csv #5692)
export const projectUnit = () => ({ to: mapUnit(), k: mapUnitMetres() });
// what an import says of the units: crsList = [{ axisUnits, own }] (own: a file GeoStrix wrote, whose older feet exports name metres) -> [sentence]
export function gocadUnitNotes(crsList, en = false, { to, k } = projectUnit()) { // en: a solid's own note, project text
  const notes = [];
  for (const c of crsList) {
    const u = c?.axisUnits, xy = metresOf(u?.[0]);
    if (heightFactor(u) !== 1) notes.push(en ? `heights converted from ${u[2]} to metres` : tr("Heights converted from {unit} to metres.", { unit: u[2] }));
    if (xy && !c.own && to && (to === "°" || Math.abs(xy / k - 1) > 1e-3)) notes.push(en ? `check the position (the file is in ${u[0]}, the project in ${to})` : tr("Check the position: the file is in {unit}, the project in {to}.", { unit: u[0], to }));
  }
  return [...new Set(notes)];
}
export const gocadUnitText = (crsList) => gocadUnitNotes(crsList).map((s) => ` ${s}`).join("");
// AXIS_UNIT as GeoStrix writes it: the CRS's own unit across the ground, metres for the elevations
export const unitLine = (metresPer) => { const u = metresPer > 0.3 && metresPer < 0.31 ? "ft" : "m"; return `AXIS_UNIT "${u}" "${u}" "m"`; };
