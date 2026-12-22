// TASKS.csv #5340 — in a project that is not in metres (feet, or latitude / longitude) easting and northing are not in the unit depths are, so the holes
// are in the wrong place and nothing built from them is right. The reason, or null where a build may run.
import { figuresOff } from "./metreUnits.js";
import { t as tr } from "./i18n.js";

export const metresReason = () => tr("Needs a CRS in metres.");
export const metresBlock = (project) => (figuresOff(project) ? metresReason() : null); // project: omitted = the open one
