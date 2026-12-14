// TASKS.csv #4673 — why Import waits when a ticked column is in a unit that is not read (lib/assayCells.js headerUnit), in both import dialogs
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
export const unitHint = (list) => tr("{list}: pick the unit, or untick.", { list: list.map((e) => e.header).join(", ") });
