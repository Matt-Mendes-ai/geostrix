// TASKS.csv #5216 (usability phase 5, slice 2) — the summary of the last Data QC run, kept for this session so a next-step suggestion can say "Not checked yet" or "3 things to
// look at" WITHOUT running the check (QC reads every table: seconds on a big project, so a suggestion never starts it). It describes the tables as they were: it is returned only
// while those tables are the very same references, so any import, edit or Undo that replaces one clears it, with no event wiring. Session only, never saved.
const KEYS = ["collars", "survey", "layers", "assays", "assayElements"];
let last = null, version = 0;
export const qcVersion = () => version; // the suggestions' memo includes it, so a new result is seen
export function rememberQc(tables = {}, summary = null) {
  last = summary ? { refs: Object.fromEntries(KEYS.map((k) => [k, tables[k]])), summary } : null;
  version++;
}
export const qcSummaryFor = (s = {}) => (last && KEYS.every((k) => last.refs[k] === s[k]) ? last.summary : null);
export const clearQc = () => { last = null; version++; };
