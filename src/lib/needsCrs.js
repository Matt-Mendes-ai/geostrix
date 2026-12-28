// TASKS.csv #5304 — what works only in a CRS, asked for on a mine grid tied to one (web layers, magnetic inversion): the project in that CRS is the place for it.
// Said instead of the Project CRS dialog, whose answer would name this project's grid numbers a CRS. -> the sentence, or null when the project is not on such a grid
import { crsName } from "./reproject.js";
import { tieOf } from "./localGridTie.js";
import { onLocalGrid } from "./projectTarget.js";
import { t as tr } from "./i18n.js";

export function needsCrsText(project) {
  const epsg = onLocalGrid(project) ? tieOf(project)?.epsg : null;
  return epsg ? tr("This works in a CRS, not on a mine grid: use the project in {crs}.", { crs: crsName(epsg) || `EPSG:${epsg}` }) : null;
}
