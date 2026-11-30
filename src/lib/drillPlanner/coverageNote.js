// TASKS.csv #4270 (Kendal review) — a 354 m hole of which 324 m lay beyond every sample was given 'a 69 % chance of an intercept': only the last 30 m were predicted, and the line did not say so
// (beyondM was computed and saved and read by nothing). Said whenever more than a few metres (10 m or 5 %) of the hole are beyond the drilling. p: a hole's stored prediction (or the program's).
import { t as tr } from "../i18n.js";
export function coverageNote(p) {
  const L = Number(p?.lengthM), b = Number(p?.beyondM);
  if (!(L > 0) || !(b >= 10 || b >= 0.05 * L) || p.beyond) return null;
  return tr("Predicts {a} of {total} m; {b} m are beyond the drilling.", { a: Math.round(Math.max(0, L - b)).toLocaleString(), total: Math.round(L).toLocaleString(), b: Math.round(b).toLocaleString() });
}
