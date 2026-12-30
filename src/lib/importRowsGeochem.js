// TASKS.csv #6033 — which rows the assay and the surface-sample imports bring in (the drillhole import's tables: importRows.js, which needs the 3D View's file readers). Pure.
import { num } from "./layersImport.js";
import { applyRowFilter, defaultRowFilter } from "./importRowFilter.js";
import { isMarkedQcRow } from "./qaqcCore.js";
import { qcFields } from "./assayQcColumns.js";
import { isElementColumn } from "./geochemColumns.js";
import { parentColumn, firstOfDuplicatePairs, surfacePairRow, qcRecordFromFileRow } from "./surfaceQaqc.js";

const text = (r, col) => String(r?.[col] ?? "").trim();
const count = (rows, keep) => { let n = 0; for (const r of rows) if (keep(r)) n++; return n; };

// an assay interval; a row marked as a standard, blank or duplicate needs no hole and no depths (#1661, #4182)
export const assayIn = (r) => isMarkedQcRow(r) || (!!r.hole_id && Number.isFinite(r.from) && Number.isFinite(r.to));

// the assay window; a long file: the rows of the chosen method and the ticked elements
export function assayRowsComing({ allRows, headers, mapping: m = {}, qc, typeAs, format, selectedMethod, elements, rowFilter }) {
  if (!allRows?.length) return 0;
  const filter = rowFilter !== undefined ? rowFilter : defaultRowFilter(headers || Object.keys(allRows[0]), allRows, { qc: false }), rows = applyRowFilter(allRows, filter).rows;
  if (!m.hole_id || !m.from || !m.to) return rows.length;
  const long = format === "long", on = new Set((elements || []).filter((e) => e.checked).map((e) => e.symbol)), known = new Map();
  const ticked = (a) => { if (!known.has(a)) known.set(a, on.has(isElementColumn(String(a ?? "")))); return known.get(a); };
  return count(rows, (r) => (!long || ((!m.method || r[m.method] === selectedMethod) && ticked(r[m.analyte])))
    && assayIn({ ...qcFields(r, qc, typeAs), hole_id: text(r, m.hole_id), from: num(r[m.from]), to: num(r[m.to]) }));
}

// the surface-sample window: the samples with coordinates, and the QC rows kept apart (#842, with or without coordinates) -> { rows, qc }
export function sampleRowsComing({ allRows, headers, mapping: m = {}, typeAs }) {
  const rows = allRows || [], qcCol = m.qcType || m.medium;
  const stay = qcCol ? firstOfDuplicatePairs(rows, surfacePairRow(m, parentColumn(headers || Object.keys(rows[0] || {})), typeAs, num)) : null; // #5850
  let n = 0, qc = 0;
  for (const r of rows) {
    const type = qcCol ? text(r, qcCol) : "";
    if (type && !stay.has(r) && qcRecordFromFileRow({ type, as: typeAs?.[type], attrs: r })) { qc++; n++; }
    else if (!m.x || !m.y || (Number.isFinite(num(r[m.x])) && Number.isFinite(num(r[m.y])))) n++;
  }
  return { rows: n, qc };
}
