// TASKS.csv #6001 — figures and names inside a sentence that is read from right to left (Arabic): without an isolate, "≥ 1 g/t" or "458,073 E, 6,562,893 N" is reordered by the words around it.
// Any other language gets the text as it is, so nothing invisible reaches a file (the exports are English).
import { currentLanguage, RTL } from "./i18n.js";

const wrap = (open) => (s) => (s && RTL.has(currentLanguage()) ? `${open}${s}\u2069` : s);
export const ltr = wrap("\u2066"); // a figure with its unit: always left to right
export const pieces = (parts, by) => (RTL.has(currentLanguage()) ? "\u200f" : "") + parts.map(own).join(by); // a list read from the right: the mark gives a cell of its own the direction
export const own = wrap("\u2068"); // a name or a piece of a list: in its own direction
