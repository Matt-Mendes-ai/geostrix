// TASKS.csv #5340 — in a project that is not in metres (feet, or latitude / longitude) easting and northing are not in the unit depths are, so the holes
// are in the wrong place and nothing built from them is right. The reason, or null where a build may run.
import { figuresOff, inFeet } from "./metreUnits.js";
import { t as tr } from "./i18n.js";

export const metresReason = () => tr("Needs a CRS in metres.");
let moves = true; // TASKS.csv #5774 — the banner offers "Move to" only where something loaded says which CRS fits the place; without it, "Choose another" is its one button
export const bannerMoves = (on) => { moves = on; };
export const moveWay = () => tr("Use “{button}” at the top.", { button: moves ? tr("Move to {name}", { name: "" }).trim() : tr("Choose another…").replace("…", "") }); // #5393 — the way out: the banner's button
export const metresBlock = (project) => (figuresOff(project) ? metresReason() : null); // project: omitted = the open one
// TASKS.csv #5393 — the line a figure with holes on it carries out of the app: the banner's own, so it is read the same on paper
export const figureWarning = (project) => (!figuresOff(project) ? null : inFeet(project) ? tr("CRS in feet: hole paths are wrong; volumes and tonnes are withheld.") : metresReason());
// TASKS.csv #5362 — why a section window may not aim. It has no project: the reason comes with its data (null: aim away), and data
// without the field cannot be told, so nothing is solved on it.
export const sectionNoAim = (data) => (!data ? null : data.noAim === undefined ? metresReason() : data.noAim || metresBlock());
