// TASKS.csv #6078 / #6079 (Matt, 2026-12-30: "Build as drawn") — where a planned hole is and how sure that is, for the project report's window and page: the coordinate system and units of its
// figures, where its collar's elevation came from, its target, and what the Evidence overlay knew of the place it was aimed at. All read from the hole; nothing is worked out again. Pure.
import { t as tr, fmtNum } from "./i18n.js";
import { crsName } from "./crsDefs.js";
import { mapUnit } from "./metreUnits.js";
import { collarGridName } from "./gridName.js";
import { own, ltr } from "./bidiText.js";

const number = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export const placeOf = (v) => (number(v) == null ? "" : fmtNum(number(v), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
// one line: the coordinate system and the units. project.epsg is a placeholder until a system is chosen (crsSet, #6090): then the local grid by the name the page's {crs} prints (#2306)
export function coordsText(project, collars) {
  const metres = tr("metres");
  if (project?.crsSet === false || !project?.epsg) {
    const grid = String(project?.localGrid?.name || collarGridName(collars) || "").trim();
    return `${tr("Local grid {name} (no coordinate system set)", { name: grid && own(grid) }).replace(/ {2,}/, " ")}, ${metres}`; // no name: no gap
  }
  const u = mapUnit(project), name = crsName(project.epsg), crs = own(name ? `${name} (EPSG:${project.epsg})` : `EPSG:${project.epsg}`);
  return u === "m" ? `${crs}, ${metres}` : `${crs}${u === "ft" ? `, ${tr("feet")}` : ""}; ${tr("elevations in metres")}`;
}
export const aimOf = (h) => (h.target && ["x", "y", "z"].every((k) => number(h.target[k]) != null) ? h.target : null);
// where the collar's elevation came from, from the words the hole keeps (English, lib/collarFill.js collarFillSource and the planned-hole form); a file's own words are shown as they are
export function elevFrom(h) {
  const z = String(h.zSource || "").replace(/ \((?:Elev blank in .*|the pattern's start Elev)\)$/, "");
  if (!z) return tr("Not recorded");
  if (z === "typed" || z === "solved at the typed elevation") return tr("Typed");
  if (z.startsWith("collar ")) return tr("Collar {id}", { id: own(z.slice(7)) });
  if (z.startsWith("the ground interpolated")) {
    const near = /nearest collar (.+?) away/.exec(z)?.[1];
    return tr("Between collars") + (near ? `, ${tr("nearest {d} away", { d: ltr(near) })}` : "");
  }
  if (z.startsWith("the terrain")) return tr("Terrain");
  if (z.startsWith("picked on the view")) return tr("Picked");
  const file = /^imported from (.+)$/.exec(z)?.[1];
  return file ? tr("From {name}", { name: own(file) }) : own(z.replace(/ \(as written in .*\)$/, ""));
}
// what the overlay knew of the place (hole.origin, lib/evidenceDepth.js originOf): said by GeoStrix, never by the geologist -> { warn: [text], facts: [text] }
export function holeNotes(h) {
  const o = h.origin, warn = [], facts = [];
  if (o?.kind !== "overlay") return { warn, facts };
  const others = (o.tied || []).filter((k) => k !== o.number), run = others.length > 1 && others.at(-1) - others[0] === others.length - 1;
  if (others.length) warn.push(tr("Same score as place {list}", { list: run ? `${others[0]}–${others.at(-1)}` : others.join(", ") }));
  const [, back, of] = /^(\d+) of (\d+)$/.exec(o.backed || "") || [];
  if (of > 0) facts.push(tr("evidences: {n}", { n: back === "1" && of === "1" ? "1" : tr("{n} of {m}", { n: back, m: of }) }));
  if (o.scoredShare != null) facts.push(tr("{p} % of the area scored", { p: fmtNum(o.scoredShare * 100, { maximumSignificantDigits: 2 }) }) + (o.drilledM > 0 ? `, ${tr("within {m} m of holes", { m: fmtNum(o.drilledM) })}` : ""));
  if (o.tied === undefined || o.scoredShare == null) facts.push(tr("ties: not recorded"));
  return { warn, facts };
}
