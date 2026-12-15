// the assay points a section window is sent for one element: rows are the holes' results already through the QC / source filters
import { assayPassesCutoff } from "./viewer/assaySize.js";
import { isPxrfRow } from "./qaqcCore.js";

export function sectionAssayPoints(rows, { sym, idx, u, style, color, label }) {
  const points = [], below = [];
  for (const a of rows) {
    const v = a.values[sym], px = isPxrfRow(a); // #2362 — a pXRF reading, when shown, says so
    const assay = { sym, value: v, idx, from: a.from, to: a.to, u, ...(px ? { pxrf: true } : {}), ...(a.qualifiers?.[sym] ? { q: a.qualifiers[sym] } : {}) /* #5021 — "<" or ">" */ };
    // #5020 — under the display minimum it is not drawn, but it is still a measured result: the intercepts take it
    if (!assayPassesCutoff(v, style)) below.push({ hole_id: a.hole_id, assay });
    else points.push({ hole_id: a.hole_id, md: (a.from + a.to) / 2, color: color(v), label: label(a, px), assay }); // #392 — drawn as a grade bar
  }
  return { points, below };
}
