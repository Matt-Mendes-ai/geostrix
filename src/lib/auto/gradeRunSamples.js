// TASKS.csv #5068 (Codex audit 37, GS-414) — the guided Grade model's samples, prepared as the grade shell run prepares its own (modellingRuns.js,
// the numeric run): its cut-off was read from every assay row, so pXRF readings, QA/QC inserts and rows excluded in QAQC > Totals moved the
// proposal though the run leaves them out. prep: the run's settings, from the viewer (guidedApi.gradePrep): { includeQAQC, modelArea, visibleHoles, capValue }. Pure.
import { excludeQAQC } from "../qaqc.js";
import { restrictRowsToHoles } from "../modelArea.js";
import { rawSampleIntervals } from "../geochem.js";

// the assay rows the run reads: every row when the pane's Include QA/QC is ticked, else without pXRF, inserts and excluded totals
export const gradeRunRows = (assays, prep) => (prep?.includeQAQC ? assays || [] : excludeQAQC(assays || []));
// TASKS.csv #5069 (GS-415) — Model area 'checked holes': the collars and the assays scoped together, as the run scopes them, before any default is read
// (four unchecked holes a kilometre away moved the cut-off and the search). -> { collars, assays }
export function gradeRunScope(collars, assays, prep) {
  const inArea = prep?.modelArea === "checked";
  const keep = (rows) => (inArea ? restrictRowsToHoles(rows, prep.visibleHoles) : rows || []);
  return { collars: keep(collars), assays: gradeRunRows(keep(assays), prep) };
}

// TASKS.csv #5071 (GS-417) — one element's samples as the run reads them without composites (geochem.js rawSampleIntervals): rows of no length or
// reversed left out, overlapping rows resolved into one segment at their mean (coincident 1 and 5,000 were two samples to the guide, one of about
// 2,500 to the run), values in the element's stored unit, the pane's high-grade cap applied. -> [{ hole_id, from, to, value, lt? }]
// TASKS.csv #5072 (GS-418) — lt: every result over the segment was '<' (a low grade of unknown value; autoGradeShell never splits on it)
export function gradeRunIntervals(assays, sym, assayElements, prep) {
  const units = Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit]));
  const cap = Number.isFinite(Number(prep?.capValue)) && Number(prep.capValue) > 0 ? Number(prep.capValue) : null;
  return rawSampleIntervals(assays, sym, units[sym] || "ppm", units, { capValue: cap }).intervals.map((iv) => ({ hole_id: iv.hole_id, from: iv.from, to: iv.to, value: iv.avgGrade, ...(iv.lt ? { lt: true } : {}) }));
}
