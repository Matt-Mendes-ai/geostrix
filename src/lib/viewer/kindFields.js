// TASKS.csv #5997 — what an import dialog starts with for a kind of table (its azimuth column, the north, the sign of the dips), worked out from the file:
// on a first open (modules/viewer/importPipelineImpl.js) and again when another kind is chosen (components/ImportMappingModal.jsx), which kept the old
// kind's: a survey first read as structure planes had dips of +60 with "Negative = down", and its magnetic azimuth though a grid one was there.
import { detectAzimuthRef } from "../azimuthRef.js";
import { dipConventionFields } from "../dipSign.js";
import { fullestTypeColumn } from "../downholeTableGuess.js"; // TASKS.csv #2188

export const AZ_TARGETS = new Set(["collars", "survey", "structure"]); // TASKS.csv #1647 — tables with an azimuth
// TASKS.csv #2886 — the dip column whose signs decide the pre-selected convention (collars and surveys)
export const dipColOf = (target, mapping) => (target === "collars" || target === "survey" ? mapping?.dip || null : null);
// TASKS.csv #4153 (Kendal review) — the north this project's earlier import of the same kind recorded (#3588 (6)): the default when the file does not say, so the question is asked once
export const northKept = (project, target) => { const k = project?.azimuthNorth?.[target]; return k?.ref ? { azimuthRef: k.ref, ...(k.date ? { azimuthDate: k.date } : {}) } : {}; };
// TASKS.csv #1647 — the north a file states for its azimuths, pre-set in the dialog
export function northFields(target, headers, rows, project) {
  if (!AZ_TARGETS.has(target)) return {};
  const d = detectAzimuthRef(headers, rows);
  if (d?.tools && !d.ref) return { azimuthToolsCol: d.col }; // #3209
  return d?.ref ? { azimuthRef: d.ref, azimuthRefFrom: d.col, ...(d.also ? { azimuthRefAlso: d.also } : {}) /* #2154 */, ...(d.share ? { azimuthRefShare: d.share } : {}) /* #3734 */ } : northKept(project, target);
}
// TASKS.csv #2015 — a survey sheet's corrected azimuth column (grid when filled, else true north) is the one read
export function azimuthColumn(target, headers, rows, mapping) {
  if (target === "structure" && mapping?.value) return { ...mapping, value: fullestTypeColumn(headers, rows, mapping.value) }; // #2188 — the fullest of several *_StrucType columns
  if (target !== "survey" && target !== "collars") return mapping; // collars: #2154 (Azimuth_MAG beside Azimuth_TRUE)
  const d = detectAzimuthRef(headers, rows);
  return d?.azimuthCol ? { ...mapping, azimuth: d.azimuthCol } : mapping;
}
const NONE = { azimuthRef: undefined, azimuthRefFrom: undefined, azimuthRefAlso: undefined, azimuthRefShare: undefined, azimuthToolsCol: undefined, azimuthDate: undefined, dipGuess: undefined };
// the dialog's fields for the kind just chosen, in place of the old kind's; mapping: azimuthColumn's
export const kindFields = (target, headers, rows, mapping, project) => ({ ...NONE, ...northFields(target, headers, rows, project), ...dipConventionFields(rows, dipColOf(target, mapping)) });
