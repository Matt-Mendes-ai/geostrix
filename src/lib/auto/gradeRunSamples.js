// TASKS.csv #5068 (Codex audit 37, GS-414) — the guided Grade model's samples, prepared as the grade shell run prepares its own (modellingRuns.js,
// the numeric run): its cut-off was read from every assay row, so pXRF readings, QA/QC inserts and rows excluded in QAQC > Totals moved the
// proposal though the run leaves them out. prep: the run's settings, from the viewer (guidedApi.gradePrep): { includeQAQC, modelArea, visibleHoles }. Pure.
import { excludeQAQC } from "../qaqc.js";
import { restrictRowsToHoles } from "../modelArea.js";

// the assay rows the run reads: every row when the pane's Include QA/QC is ticked, else without pXRF, inserts and excluded totals
export const gradeRunRows = (assays, prep) => (prep?.includeQAQC ? assays || [] : excludeQAQC(assays || []));
// TASKS.csv #5069 (GS-415) — Model area 'checked holes': the collars and the assays scoped together, as the run scopes them, before any default is read
// (four unchecked holes a kilometre away moved the cut-off and the search). -> { collars, assays }
export function gradeRunScope(collars, assays, prep) {
  const inArea = prep?.modelArea === "checked";
  const keep = (rows) => (inArea ? restrictRowsToHoles(rows, prep.visibleHoles) : rows || []);
  return { collars: keep(collars), assays: gradeRunRows(keep(assays), prep) };
}
