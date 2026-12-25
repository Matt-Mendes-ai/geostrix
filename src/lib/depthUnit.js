// TASKS.csv #5747, #5748, #5746 — do a table's depths, or the depths in file and column names, say they are in feet? For the readers that take a file of
// their own (spectra, a mineral log, core photos); the import dialogs have unitPlan (headerUnits.js). Pure.
import { headerUnit } from "./headerUnits.js";

const says = (text) => /ft/.test(headerUnit(text) || "");
// at: the depth columns in use (-1: none). first: the first row, which may only name units
export const tableFeet = (headers, first, at) => at.some((i) => i >= 0 && (says(headers[i]) || says(`(${first?.[i] ?? ""})`)));
// "DH-23-001_100-110ft.jpg", "S1_100ft": most names have feet right behind a number
const NUMBER_FT = /\d[\s_-]?(?:ft|feet|foot|['′])(?![a-z])/i;
export const namesFeet = (names) => !!names?.length && names.filter((n) => NUMBER_FT.test(n)).length > names.length / 2;
