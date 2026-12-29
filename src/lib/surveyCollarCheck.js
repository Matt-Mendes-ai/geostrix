// TASKS.csv #3202 (#3195, Galore Creek) — a survey file's ids with no collar (91 test-pit and hand-pit ids, one station each) were kept without a
// word, counted as holes in the survey-method sentence ('107 of 161 hole(s)'; 16 of the 70 holes is right) and raised by Data QC as 91 errors.
// Pure: the ids of a survey table with no collar among `collars`, and their station count.
// rows: raw rows (holeCol: the hole id column) or stations ({ hole_id }); -> { ids: [..first seen order], stations } or null (none, or no collars)
import { t as tr } from "./i18n.js"; // TASKS.csv #4149
import { placedRows } from "./viewer/autoExtras.js"; // TASKS.csv #6033
export function surveyIdsWithoutCollar(rows, collars, holeCol = "hole_id") {
  if (!(collars || []).length || !(rows || []).length) return null;
  const known = new Set(collars.map((c) => String(c.hole_id)));
  const m = new Map();
  for (const r of rows) { const id = String(r?.[holeCol] ?? "").trim(); if (id && !known.has(id)) m.set(id, (m.get(id) || 0) + 1); }
  return m.size ? { ids: [...m.keys()], stations: [...m.values()].reduce((a, b) => a + b, 0) } : null;
}
export const idList = (ids, max = 5) => ids.slice(0, max).join(", ") + (ids.length > max ? ", …" : "");

// TASKS.csv #4149 (the #4143 Kendal review) — a downhole table (a SWIR log, a custom layer) whose hole ids are 1 to 5 beside collars RCKD-24-001 to 005 was stored on holes that do not
// exist, with no word. The sentence for any such layer (the survey table has its own, #3202), and the id map to offer: each unmatched id is the trailing number of exactly one collar
// (1 -> RCKD-24-001), every one of them, and no two on the same collar. -> { map: { id: collarId }, list: '1 -> RCKD-24-001, ...' } or null
export const noCollarText = (nc, max = 5) => tr("{n} hole id(s) have no collar: {ids}.", { n: nc.ids.length, ids: idList(nc.ids, max) }); // max: Data QC names them all (#5205)
export function collarIdMap(ids, collars) {
  if (!ids?.length || !(collars || []).length) return null;
  const map = {}, used = new Set();
  for (const id of ids) {
    const n = /^\d{1,6}$/.test(id) ? Number(id) : null;
    if (n == null) return null;
    const hits = collars.filter((c) => { const m = /(\d+)\D*$/.exec(String(c.hole_id)); return m && Number(m[1]) === n; });
    if (hits.length !== 1 || used.has(hits[0].hole_id)) return null;
    map[id] = String(hits[0].hole_id); used.add(hits[0].hole_id);
  }
  return { map, list: idList(ids.map((id) => `${id} → ${map[id]}`), 3) };
}
// TASKS.csv #4149 (found live on the SWIR log) — a row whose hole id is the text NULL / NA is a surface sample or a blank, not a hole with no collar: left out of the check
// #6033 — mapping: a table still to be imported; its rows with no number under From / Depth (a second line of headings: "Hole_ID") are left out, so they are no holes either
export const holeRows = (rows, col, mapping) => (placedRows(rows, mapping) || []).filter((r) => !/^(null|na|n\/a|nan|none|-)$/i.test(String(r?.[col] ?? "").trim()));
