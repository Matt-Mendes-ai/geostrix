// TASKS.csv #5304 — a block model turned onto a mine grid (turnedDeg on the model, set by projectReproject.js for any turn): its block centres are where the ground
// is, but the blocks stay square to the new grid, so they leave gaps and overlaps (11 % uncovered and 10 % twice at 24 degrees). Grade-tonnage adds blocks up and is
// unchanged; whatever needs the blocks side by side (pits, stopes, grade shells, UBC and slice export, joins, density from a model) says this instead.
import { t as tr } from "./i18n.js";
import { rowsDiffer } from "./rowsDiffer.js";

export const isTurned = (m) => m?.turnedDeg > 0;
export const turnedText = () => tr("Estimate again: the blocks are turned.");
// why a run cannot use one of these models: turned blocks, or blocks listed twice with other values (rowsDiffer.js); null when it can
export function blocksRefused(...models) {
  const t = models.find(isTurned);
  return t ? tr("{name}: {why}", { name: t.name, why: turnedText() }) : rowsDiffer(...models);
}
