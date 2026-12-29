// TASKS.csv #4168 / #4180 / #4190 (the Kendal review, batch 2) — the detection limit, read in ONE place. A '<' result is stored at HALF the limit the lab reported ('<2' is stored 1),
// everywhere in the app (Identify's 'As <2 ppm', the QC export, the SQL workspace); a screen that prints '<' + the stored value shows half the limit ('<1').
// (digits: 4 for a screen; an export passes 12, so a limit of five figures reads back as the same stored half, #5474)
export const reportedLimit = (stored, digits = 4) => +(Number(stored) * 2).toPrecision(digits);
// a result as the lab wrote it: '<2' for a below-detection one (the stored value is half), '>9' for an over-range one (#5040), else the value; fmt formats a number (gradeText, a fixed-digits formatter)
export const resultText = (row, symbol, fmt = String) => {
  const v = row?.values?.[symbol];
  const q = row?.qualifiers?.[symbol];
  if (!Number.isFinite(Number(v))) return fmt(v);
  return q === "<" ? `<${fmt(reportedLimit(v))}` : q === ">" ? `>${fmt(v)}` : fmt(v);
};
// TASKS.csv #6027 — an unmeasured result as the lab reported it, for a file: "<0.5" (twice the stored half) or ">100"; "" for a measured one or none. A surface sample's list of
// below-detection elements, and an older project's, count too (#5474)
import { qualifierOf } from "./assayFlags.js";
export const LIMIT = " limit"; // the end of such a column's name in the project exports: "Cu_% limit"
export function limitText(row, symbol) {
  const v = row?.values?.[symbol], q = qualifierOf(row, symbol); // and its list of over-range ones (#6017)
  return v == null || !Number.isFinite(Number(v)) ? "" : q === "<" ? `<${reportedLimit(v, 12)}` : q === ">" ? `>${+Number(v).toPrecision(12)}` : "";
}
// the lowest limit the file reported for an element: twice the stored value of its '<' results (assay qualifiers or a surface sample's bdl list), null when it flags none.
// `valueOf(row)` reads the stored value (in the unit being worked in).
export function lowestFlaggedLimit(rows, symbol, valueOf) {
  let lo = null;
  for (const s of rows || []) {
    if (!(s?.qualifiers?.[symbol] === "<" || s?.bdl?.includes?.(symbol))) continue;
    const v = valueOf(s);
    if (Number.isFinite(v) && v > 0 && (lo == null || v * 2 < lo)) lo = v * 2;
  }
  return lo;
}
// the HIGHEST limit the file reported for an element (the same reading)
export function highestFlaggedLimit(rows, symbol, valueOf) {
  let hi = null;
  for (const s of rows || []) {
    if (!(s?.qualifiers?.[symbol] === "<" || s?.bdl?.includes?.(symbol))) continue;
    const v = valueOf(s);
    if (Number.isFinite(v) && v > 0 && (hi == null || v * 2 > hi)) hi = v * 2;
  }
  return hi;
}
