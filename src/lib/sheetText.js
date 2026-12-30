// TASKS.csv #6046 — the words a one-click sheet prints in its box, in the reader's language. A sheet made before (its plan or section has no
// `letters`) keeps the English it was made with. What the user typed, hole ids, codes and data credits never pass here. test/sheetLanguage6046
// checks that every phrase is in the four dictionaries.
import { t as tr, inEnglish, currentLanguage, NUMBER_LOCALES } from "./i18n.js";

export const sheetText = (text, vars) => tr(text, vars);
export const sheetEnglish = (text, vars) => inEnglish(() => tr(text, vars));
export const sheetTextOf = (el) => (el?.letters === "project" ? sheetText : sheetEnglish);

// the plain word for a metal, where there is one ("Best gold intercepts")
export const METALS = { Au: "gold", Ag: "silver", Cu: "copper", Pb: "lead", Zn: "zinc", Ni: "nickel", Co: "cobalt", Fe: "iron", Mo: "molybdenum", W: "tungsten", Sn: "tin", U: "uranium", Li: "lithium", Pt: "platinum", Pd: "palladium" };
// the hole log's own tracks and how two of them are drawn; the user's layers keep their names
export const LOG_WORDS = ["Litho", "Alt.", "Vein", "Breccia", "Formation", "Mineralization", "Structural zones", "Weathering", "Spectra", "Structure picks",
  "Each a tick at its alpha to the core axis (horizontal = 90°), a short mark at the edge without one", "Likely mineral of each reading"];

export const sheetComma = () => (currentLanguage() === "ar" ? "، " : ", "); // between two facts on one line

// the date on a sheet: "24 Dec 2026", "24 dic 2026"
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function sheetDate(d) {
  const locale = NUMBER_LOCALES[currentLanguage()];
  return locale ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(d) : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
