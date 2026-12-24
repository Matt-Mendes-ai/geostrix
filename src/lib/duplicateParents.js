// TASKS.csv #4195 (Kendal QAQC sheet, from #4182) — a file that lists its duplicates with no parent column (each one follows its original: E068099, then E068100) gave
// 'No duplicate pairs' in QAQC. Without a parent column, a row typed duplicate takes the sample id of the row just before it in the file when that row is not itself a QC
// insert; the original may be a row the import does not keep (no hole), so the id is looked up in all the assays when pairs are made (qaqc.duplicatePairs, 'parent id').
import { sampleTypeClass } from "./qaqcCore.js";

// rows: the file's rows in order; cols: the QC columns (sample_id, sample_type, parent_id) -> Map(file row -> the parent's sample id), empty when the file has a parent column
export function duplicateParents(rows, cols, typeAs = null) { // typeAs: what the user said an unknown label is
  const out = new Map();
  if (!cols?.sample_id || !cols?.sample_type || cols.parent_id) return out;
  let prev = "";
  for (const r of rows || []) {
    const id = String(r?.[cols.sample_id] ?? "").trim();
    const label = String(r?.[cols.sample_type] ?? "").trim(), kind = sampleTypeClass(typeAs?.[label] || label);
    if (kind === "duplicate") { if (prev && prev !== id) out.set(r, prev); }
    prev = kind === "duplicate" || kind === "blank" || kind === "standard" ? "" : id; // only a sample that is not a QC insert is an original
  }
  return out;
}
