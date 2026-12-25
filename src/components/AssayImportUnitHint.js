// TASKS.csv #4673 — why Import waits when a ticked column is in a unit that is not read (lib/assayCells.js headerUnit), in both import dialogs
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
export const unitHint = (list) => tr("{list}: pick the unit, or untick.", { list: list.map((e) => e.header).join(", ") });
// TASKS.csv #3692, #5750 — why a table's depths look like the other unit (lib/depthUnitHint.js), above Units in both import dialogs
export const depthHintText = (hint) => (hint.kind === "feet" ? tr("Choose Feet if these depths are in feet: in {n} of {total} holes the deepest is about {ratio} times the collar file's length.", { n: hint.holes, total: hint.total, ratio: hint.ratio.toFixed(2) }) : tr("Choose Metres if these depths are already in metres: in {n} of {total} holes the deepest is about {ratio} times the collar file's length.", { n: hint.holes, total: hint.total, ratio: hint.ratio.toFixed(2) }));
