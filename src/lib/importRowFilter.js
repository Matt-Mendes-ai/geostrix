// TASKS.csv #2330 (review #2325, WA uranium) — a log table with a Superseded column imported whole: 22,407 lithology rows, 13,624 of them
// superseded re-logs drawn over the current log, 23,227 overlap warnings, no word. The import dialog gets an optional row filter ("only rows
// where <column> is <values>"), pre-filled when a flag column says which rows are out of date: Superseded / Obsolete / Deleted / Replaced
// TRUE (left out), or Current / Valid / Latest / Active FALSE (left out). Pure: no UI.

import { coordColumn } from "./coordSets.js"; // TASKS.csv #2652
const norm = (v) => String(v ?? "").trim();
const TRUE = /^(true|t|yes|y|1|-1)$/i, FALSE = /^(false|f|no|n|0)$/i;
const DROP_WHEN_TRUE = /^(is_?)?(superseded|obsolete|deleted|replaced|void|voided|rejected)$/i;
const KEEP_WHEN_TRUE = /^(is_?)?(current|valid|latest|active|accepted)$/i;
const key = (h) => String(h ?? "").trim().replace(/[?!.:]+$/, "").replace(/[\s-]+/g, "_"); // trailing ? / ! dropped: 'Rejected?' is a reject flag (#3207)
// TASKS.csv #2652 (from #2492) — a coordinate column (MGA_Z, GBMG_RL, Easting) or a measurement (every value a number, more than two of them)
// is not a way to pick rows: 'only rows where MGA_Z is…' was offered on a collar file. A 0 / 1 flag column stays.
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
// TASKS.csv #2900 (11) (review #2876, WA iron) — 'only rows where Met_ASB_pct is…' (0 or blank) and '… Total_Pct is…' (100 or blank) were
// offered: two values counting the blank. A column named as a measurement (…_pct / percent / %, …_ppm / ppb / g/t) is never a filter, nor
// one number beside blanks that is not a 0 / 1 flag.
const MEASURE = /(^|[_\s.])(pct|percent|ppm|ppb|gpt|g_?t)$|%$/i;
const notAFilter = (h, values) => {
  if (coordColumn(h) != null) return true;
  const filled = values.filter((v) => v !== "");
  if (!filled.length || !filled.every((v) => NUMBER.test(v))) return false;
  return values.length > 2 || MEASURE.test(String(h).trim()) || (filled.length === 1 && !/^(0|1|-1)$/.test(filled[0]));
};
// TASKS.csv #2898 (review #2876, WA iron) — a logging run column (RUN 1 on 2,539,078 readings, RUN 11 to 271 on 45,397 repeat passes, a
// calibration hole logged 27 times): all whole numbers, so #2652 left it out, and the repeats were averaged into the bins with run 1. A
// column named for runs / passes / repeats with whole-number values is a row filter (up to RUN_MAX values), pre-set to its main run.
const RUN_COL = /^(run|run_?no|run_?num(ber)?|run_?id|log_?run|pass|pass_?no|repeat|repeat_?no)$/i;
const RUN_MAX = 100;
const isRunColumn = (h, values) => RUN_COL.test(key(h)) && values.length >= 2 && values.every((v) => v === "" || /^\d+$/.test(v));

// the columns a row filter can use: 2..max distinct values over the rows -> [{ col, values: [[value, count]] }] (most common first)
export function rowFilterColumns(headers, rows, max = 12) {
  const out = [];
  for (const h of headers || []) {
    const counts = new Map(), cap = RUN_COL.test(key(h)) ? Math.max(max, RUN_MAX) : max; // #2898 — a run column may have more values
    let over = false;
    for (const r of rows || []) { const v = norm(r?.[h]); if (!counts.has(v)) { if (counts.size >= cap) { over = true; break; } counts.set(v, 0); } counts.set(v, counts.get(v) + 1); }
    const vals = [...counts.keys()], run = !over && isRunColumn(h, vals);
    if (over || counts.size < 2 || (!run && (vals.length > max || notAFilter(h, vals)))) continue;
    out.push({ col: h, values: [...counts].sort((a, b) => b[1] - a[1]), ...(run ? { run: true } : {}) });
  }
  return out;
}
// #2898 — the pre-set filter for a run column: its most common run, when that holds most of the rows -> { col, keep, drop, flag: "run" } | null
export function runRowFilter(columns) {
  for (const c of columns || []) {
    if (!c.run) continue;
    const total = c.values.reduce((n, [, x]) => n + x, 0), [main, n] = c.values[0];
    if (!main || n * 2 <= total) continue;
    return { col: c.col, keep: [main], drop: total - n, flag: "run" };
  }
  return null;
}

// TASKS.csv #3207 (#3195, Galore Creek) — a QC sample-type column ('SG Sample Type': Original / Standard …): its standards, blanks and duplicates are
// not the rock (35 SG standards, 32 at a dummy 999-1,000 m or 9,999-10,000 m, came in as rock density). Pre-set to keep the other values. Not for an
// assay import, where the QC samples are kept for QAQC (defaultRowFilter's qc: false). -> { col, keep, drop, flag: "qc" } | null
const QC_TYPE_COL = /(^|_)(sample|samp|qc|qaqc)_?(type|class|category|kind)$|^(qc|qaqc)$/i;
const QC_VALUE = /^(std|stds|standards?|crms?|certified.*|reference.*|blanks?|blk|dups?|duplicates?|(field|pulp|coarse|lab)_?(dup|duplicate|rep|repeat)s?|repeats?|rpt|checks?|qc)$/i;
export function qcRowFilter(columns) {
  for (const c of columns || []) {
    if (!QC_TYPE_COL.test(key(c.col))) continue;
    const isQc = (v) => QC_VALUE.test(key(v));
    const drop = c.values.filter(([v]) => isQc(v)).reduce((n, [, x]) => n + x, 0), keep = c.values.map(([v]) => v).filter((v) => !isQc(v));
    if (!drop || !keep.length) continue;
    return { col: c.col, keep, drop, flag: "qc" };
  }
  return null;
}

// the pre-set filter for a flag column, or null -> { col, keep: [values], drop: n, flag: "superseded" | "current" }
export const flagRowFilter = (columns) => flagRowFilters(columns)[0] || null;
// TASKS.csv #5191 (Codex audit 43, GS-526) — every flag column's preset, in column order: Current and Rejected are independent, and one alone let
// the column order decide whether the rejected or the non-current row came in
export function flagRowFilters(columns) {
  const out = [];
  for (const c of columns || []) {
    const k = key(c.col), dropTrue = DROP_WHEN_TRUE.test(k), keepTrue = KEEP_WHEN_TRUE.test(k);
    if (!dropTrue && !keepTrue) continue;
    const vals = c.values.map(([v]) => v);
    if (!vals.every((v) => TRUE.test(v) || FALSE.test(v) || v === "")) continue; // not a yes / no flag
    const isOut = (v) => (dropTrue ? TRUE.test(v) : FALSE.test(v));
    const keep = vals.filter((v) => !isOut(v)), drop = c.values.filter(([v]) => isOut(v)).reduce((n, [, x]) => n + x, 0);
    if (!drop || !keep.length) continue;
    out.push({ col: c.col, keep, drop, flag: dropTrue ? "superseded" : "current" });
  }
  return out;
}
// #5191 — a preset and the presets chained under it (`also`), in order
export function filterChain(f) {
  const out = [];
  for (let x = f; x?.col; x = x.also) out.push(x);
  return out;
}

// -> { rows, dropped } (no filter, or a column the rows lack: unchanged)
export function applyRowFilter(rows, filter) {
  if (!filter?.col || !Array.isArray(filter.keep)) return { rows, dropped: 0 };
  if (!(rows || []).some((r) => r && filter.col in r)) return { rows, dropped: 0 }; // `in`: the column reader's rows have getters, not own keys
  const keep = new Set(filter.keep.map(norm));
  const kept = (rows || []).filter((r) => keep.has(norm(r?.[filter.col])));
  if (filter.also) { const b = applyRowFilter(kept, filter.also); return { rows: b.rows, dropped: (rows || []).length - b.rows.length }; } // #3207 follow-up
  return { rows: kept, dropped: (rows || []).length - kept.length };
}

// the filter an import gets when the user has not set one: the flag column's preset, or none (the dialog's box and the commit both ask this)
// TASKS.csv #3207 follow-up — a QC sample-type column AND a reject / supersede flag (Galore Creek's SG table: 'SG Sample Type' and 'Rejected?'): both
// apply, the flag carried as `also` (the dialog says both; a filter the user picks in the box is one column, as before)
// #5191 — every flag column applies, each chained as `also` under the one before (applyRowFilter follows the chain)
export const defaultRowFilter = (headers, rows, { qc = true } = {}) => {
  const cols = rowFilterColumns(headers, rows);
  const q = qc ? qcRowFilter(cols) : null, chain = [q, ...flagRowFilters(cols).filter((f) => f.col !== q?.col)].filter(Boolean);
  if (!chain.length) return runRowFilter(cols);
  return chain.reduceRight((also, f) => (also ? { ...f, also } : f), null);
}; // run: #2898; qc: #3207

// TASKS.csv #2391 (split from #2330, review #2325) — the intervals of an import that overlap another of the same hole, and the column that
// probably explains them: one of a few values (a flag, version or priority) that the overlapping rows carry far more often than the rest.
// cols: { hole, from, to } (the mapped columns). -> { n, holes, total, col, value, share } (col null when none stands out)
export function overlapSummary(rows, cols, headers) {
  const byHole = new Map();
  (rows || []).forEach((r, i) => {
    const h = norm(r?.[cols.hole]), f = Number(r?.[cols.from]), t = Number(r?.[cols.to]);
    if (!h || !Number.isFinite(f) || !Number.isFinite(t) || !(t > f)) return;
    (byHole.get(h) || byHole.set(h, []).get(h)).push({ i, f, t });
  });
  const over = new Set(), holes = new Set();
  let total = 0;
  for (const [h, list] of byHole) {
    total += list.length;
    list.sort((a, b) => a.f - b.f || a.t - b.t);
    let maxTo = -Infinity, at = -1;
    list.forEach((x, k) => { if (x.f < maxTo - 1e-6) { over.add(x.i); over.add(list[at].i); holes.add(h); } if (x.t > maxTo) { maxTo = x.t; at = k; } });
  }
  let best = null;
  if (over.size) {
    const skip = new Set([cols.hole, cols.from, cols.to]);
    for (const c of rowFilterColumns((headers || []).filter((h) => !skip.has(h)), rows)) {
      // a flag, version or priority column by its name, or one whose values all read as a flag (Y / N, current, superseded, v2 …): never a
      // grade with few values. TASKS.csv #3210 (#3195, Galore Creek) — any column of words used to qualify, and an overburden log's soil
      // property was named as what may mark the out-of-date rows ('33% of them have Dry Strength = M')
      if (c.values.length > 6 || !(FLAGLIKE.test(key(c.col)) || c.values.every(([v]) => v === "" || FLAG_VALUE.test(String(v).trim())))) continue;
      const inOver = new Map();
      for (const i of over) { const v = norm(rows[i]?.[c.col]); inOver.set(v, (inOver.get(v) || 0) + 1); }
      for (const [v, n] of c.values) {
        const all = n / total, sh = (inOver.get(v) || 0) / over.size;
        if (all < 0.5 && sh >= 0.3 && sh > 1.5 * all && (!best || sh / all > best.lift)) best = { col: c.col, value: v, share: sh, lift: sh / all };
      }
    }
  }
  return { n: over.size, holes: holes.size, total, col: best?.col ?? null, value: best?.value ?? null, share: best?.share ?? null };
}
const FLAG_VALUE = /^(y|n|yes|no|true|false|t|f|x|-1|0|1|current|superseded|old|new|latest|final|draft|re-?log(ged)?|original|primary|secondary|active|inactive|valid|invalid|deleted|void|rejected|accepted|v\d+|rev\s*\d+)$/i; // #3210
const FLAGLIKE = /(supersed|obsolete|delet|replac|void|reject|current|valid|latest|active|accept|version|^ver$|priority|prio|status|flag|rank|primary|rerun|order|seq)/i;
// whether an overlap count is worth a notice: more than a few rows and more than 2 % of them
export const overlapWorthSaying = (s) => s.n >= 5 && s.n > 0.02 * s.total;
