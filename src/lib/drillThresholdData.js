// TASKS.csv #5141 (Codex audit 40, GS-478) — the drill-assay population of Anomaly thresholds, for the pane and the AI app's suggest_thresholds /
// set_threshold: the rows Grade statistics reads by default (excludeQAQC: lab assays, no QA/QC insert, no row excluded in QAQC > Totals) that
// have from / to depths. Every interval with depths had counted: twenty pXRF readings at 1,000 moved a P90 of 18.5 to 1,000.
import { excludeQAQC } from "./qaqc.js";
import { intervalLength } from "./thresholds.js";
import { resolvedSegments } from "./geochem.js"; // TASKS.csv #5142

// the population a saved drill threshold names (project text: English)
export const DRILL_POPULATION = "lab assays; pXRF, QA/QC inserts and excluded rows left out";
export const drillThresholdEligible = (assays) => excludeQAQC(assays || []).filter((a) => intervalLength(a) != null);

// TASKS.csv #5142 (Codex audit 40, GS-479) — then resolved per element as Grade statistics resolves them (resolvedSegments): a metre logged twice
// counts once (the last metre repeated ten times had put thirty metres of weight on twenty of core), and rows that overlap with different grades
// are split at their ends and averaged in the overlap. One assay-shaped row per segment, its value in `unit`, '<' when every result in it was.
export const drillThresholdSegments = (eligible, symbol, unit, units) =>
  resolvedSegments(eligible, symbol, unit, units).map((s) => ({ hole_id: s.hole_id, from: s.from, to: s.to, values: { [symbol]: s.value }, ...(s.lt ? { qualifiers: { [symbol]: "<" } } : {}) }));
