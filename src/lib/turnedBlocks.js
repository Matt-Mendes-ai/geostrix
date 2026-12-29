// TASKS.csv #5304 — a block model turned onto a mine grid (turnedDeg on the model, set by projectReproject.js for any turn): its block centres are where the ground
// is, but the blocks stay square to the new grid, so they leave gaps and overlaps (11 % uncovered and 10 % twice at 24 degrees). Grade-tonnage adds blocks up and is
// unchanged; whatever needs the blocks side by side (pits, stopes, grade shells, UBC and slice export, joins, density from a model) says this instead.
import { t as tr } from "./i18n.js";
import { rowsDiffer } from "./rowsDiffer.js";

// TASKS.csv #5993 — a move between two CRSs marks too, from 0.1 degree (Matt; at that turn 0.0003 % of the ground is under no block). gridTurnDeg: every turn since the blocks
// were made, added up with its sign, also under the limit; turnedDeg: its size, on the model only while it counts as turned
export const MARK_DEG = 0.1, ANY_TURN = 1e-4;
export const isTurned = (m) => m?.turnedDeg > 0;
// the total after a further turn of step degrees. A model marked before the sign was kept: read as turned the other way, so the way back clears it
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
export function totalTurn(m, step) {
  const had = m?.gridTurnDeg ?? (isTurned(m) ? (wrap(step) < 0 ? 1 : -1) * m.turnedDeg : 0), sum = wrap(had + step);
  return Math.abs(sum) > ANY_TURN ? +sum.toFixed(4) : 0;
}
// a model's marks for a total turn: { gridTurnDeg, turnedDeg }, each absent (undefined) when there is nothing to keep; limit: ANY_TURN on a mine grid, MARK_DEG in a CRS
export const turnMarks = (total, limit) => ({ gridTurnDeg: total || undefined, turnedDeg: total && Math.abs(total) >= limit ? Math.abs(total) : undefined });
// what to do about it, by what the model is (Matt's words, #5993): an inversion run here, a model read from a file (the card calls one with no source CSV), else one made here
export const turnedText = (m) => (m?.source === "simpeg" ? tr("Invert again: the blocks are turned.")
  : !m?.source || /^(csv|ubc|omf|gocad|res3dinv)$/.test(m.source) ? tr("Import one made in these coordinates: the blocks are turned.")
  : tr("Estimate again: the blocks are turned."));
// why a run cannot use one of these models: turned blocks, or blocks listed twice with other values (rowsDiffer.js); null when it can
export function blocksRefused(...models) {
  const t = models.find(isTurned);
  return t ? tr("{name}: {why}", { name: t.name, why: turnedText(t) }) : rowsDiffer(...models);
}
