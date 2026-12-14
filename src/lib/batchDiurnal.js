// TASKS.csv #4930 (Codex audit 29, GS-282) — one rover file of a batch import, diurnal-corrected against its day's bases. The batch ran the
// correction whenever bases were loaded: with the Value switched to AppRho after loading magnetic bases (the panel hides, the bases stay), an
// apparent resistivity of 100 became 130 and a reading outside the base recording became null and was dropped. A file is now corrected only
// when the column it is read on (the batch's Value, or the file's own, #3319) is a magnetic one, or one the rules cannot name (diurnalApplies,
// the panel's own test).
//   rows: the file's cleaned rows; vCol: the column it is read on; columns: its columns; dayBases: the bases of its day
//   -> { rows, res: diurnalCorrect's result | null, why: null | "notMag" | "noBase" | "noCover" }
// TASKS.csv #4939 (Codex audit 29, GS-291) — "noCover": a base for the day but no reading in its recording, every value null (the import counted
// such a file as corrected, then dropped every row)
import { diurnalCorrect } from "./diurnal.js";
import { diurnalApplies } from "./geophysSurveyTools.js";

export function correctBatchRows(rows, { vCol, timeCol, columns, dayBases, roverUtcOffsetH = null, hints = null }) {
  if (!diurnalApplies(vCol, hints)) return { rows, res: null, why: "notMag" };
  if (!dayBases?.length || !timeCol || !columns.includes(timeCol)) return { rows, res: null, why: "noBase" };
  const res = diurnalCorrect(rows.map((r) => r[timeCol]), rows.map((r) => r[vCol]), dayBases, { roverUtcOffsetH }); // roverUtcOffsetH: #4929
  return { rows: rows.map((r, k) => ({ ...r, [vCol]: res.corrected[k] })), res, why: res.used ? null : "noCover" };
}
