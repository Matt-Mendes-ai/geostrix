// TASKS.csv #2190 (review #2174, WA gold) — a collar file's STARTDATE / ENDDATE (194 and 197 distinct values on 242 holes) went over
// the 100-distinct-value rule for extra columns (#841 / #1504) and vanished without a word. A date is one value per hole by nature, as
// a coordinate is: such columns are kept with each hole whatever their count, beside the unused coordinate set (#2492).
import { unusedSetColumns } from "./coordSets.js";

// a date word at the start, or after a separator or a drilling word (STARTDATE, ENDDATE, Drill_Dt, sampled_tstamp); not Update / Validated
const DATE_HEADER = /(^|[_\s.-]|start|end|drill(ed)?|complet(ed|ion)?|collar|survey(ed)?|logg?(ed)?|sampl(ed|e)?)(date|dt|tstamp|timestamp|datetime)([_\s.-]|$)|^date/i;
export const isDateHeader = (h) => DATE_HEADER.test(String(h ?? "").trim());

// the collar columns kept whatever their number of distinct values: the coordinate set not used (#2492) and date columns (#2190)
export function collarAlwaysKept(headers, mapping = {}) {
  const mapped = new Set(Object.values(mapping || {}).filter(Boolean));
  const out = unusedSetColumns(headers, mapping);
  for (const h of headers || []) if (h && !mapped.has(h) && isDateHeader(h) && !out.includes(h)) out.push(h);
  return out;
}

// TASKS.csv #5800 — the holes of a collar table: one entered twice is one hole. Kept per table (the status bar asks on every mouse move).
const counted = new WeakMap();
export function holeCount(collars) {
  let n = counted.get(collars);
  if (n === undefined) counted.set(collars, (n = new Set(collars.map((c) => c.hole_id)).size));
  return n;
}

// TASKS.csv #2172 (WA drillhole review) — 2,897 repeated ids in a composite collar file collapsed silently (the last row of each won, in
// the store's merge). With no rank column (#600 handles that case), the FIRST row of each hole id is kept and the others are counted.
// rows: collar rows with hole_id -> { rows, dropped, holes: [ids repeated] }
export function firstPerHole(rows) {
  const seen = new Set(), out = [], repeated = new Set();
  for (const r of rows || []) { if (seen.has(r.hole_id)) { repeated.add(r.hole_id); continue; } seen.add(r.hole_id); out.push(r); }
  return { rows: out, dropped: (rows || []).length - out.length, holes: [...repeated] };
}
