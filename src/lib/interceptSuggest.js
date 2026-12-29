// TASKS.csv #5143 / #5144 (audit 40, GS-480 / GS-481) — the cut-off Best intercepts suggests (the P90, the median and Q3, the highest value that a typed cut-off must reach)
// is read from the rows the intercepts are cut on, of the element's OWN source:
//   - the lab assays that are eligible: QC samples and the rows excluded in QAQC > Totals are left out unless the report includes the QC samples (twenty grades of 1-20 and
//     twenty totals at 1,000 suggested a cut-off of 1,000, then found no intercept: the table had dropped the totals, the suggestion had not);
//   - the source of the element it is for: a kept composites layer's rows for 'Cu (2 m composites)', the assay table for 'Cu' (a change of element looked the destination up in
//     the table of the element it was leaving: ten raw 1s suggested 1 for ten kept composites at 50).
// Pure.
// TASKS.csv #6023 — the P90, the median and Q3 (and the highest value) come from ONE list of the element's grades and lengths, made once per rows and element: each percentile
// made and sorted its own, several times an opening. The rows are the key: an edited assay, the QC choice, another source or project is another list of rows. Only the last
// element of a list of rows is kept.
import { excludeQAQC, labAssays } from "./qaqc.js";
import { lengthQuantile } from "./arrayStats.js"; // TASKS.csv #5150 — the one length-weighted quantile, as Thresholds and Grade statistics read it

// the rows of the element's source: comp is compositeSources' result ({ bySymbol })
export const sourceRowsOf = (comp, symbol, assaysTable) => comp?.bySymbol?.get(symbol)?.assays ?? assaysTable;

// the eligible lab rows of a source table (includeQAQC: the report keeps the QC samples)
export const eligibleRows = (rows, includeQAQC = false) => { const lab = labAssays(rows); return includeQAQC ? lab : excludeQAQC(lab); };

// the positive grades of `symbol` with their lengths, a zero-length row counting once
const kept = new WeakMap(); // rows -> { symbol, v, w, max }
function gradesOf(rows, symbol) {
  let g = kept.get(rows);
  if (g?.symbol === symbol) return g;
  g = { symbol, v: [], w: [], max: null };
  for (const a of rows) {
    const v = Number(a.values?.[symbol]);
    if (!Number.isFinite(v) || !(v > 0)) continue;
    const w = Number(a.to) - Number(a.from);
    g.v.push(v); g.w.push(w > 0 ? w : 1);
    if (g.max == null || v > g.max) g.max = v;
  }
  kept.set(rows, g);
  return g;
}

// the length-weighted percentile (q: 0..1) of the positive grades of `symbol`; null when none
export function gradeQuantile(rows, symbol, q) {
  const g = rows ? gradesOf(rows, symbol) : null;
  if (!g?.v.length) return null;
  const p = lengthQuantile(g.v, g.w, q); // sorted once for the same two lists (arrayStats)
  return Number.isFinite(p) && p > 0 ? p : null;
}

// the highest positive grade of `symbol`; null when none
export const gradeMax = (rows, symbol) => (rows ? gradesOf(rows, symbol).max : null);
