// TASKS.csv #5790 — the results of a Report section as a table under it, in place of the call-outs (a fan of holes from one pad has no room for boxes).
import { t as tr } from "./i18n.js";
import { arrMax } from "./arrayStats.js";

export const TABLE_LINES = 48; // lines of a table at most, in two halves of 24; past it the weakest results are counted, not written
const ONE = 12; // up to so many lines stand in one table across the figure

const gradeOf = (r) => r.text.match(/@ (≥?\S+)/)?.[1] ?? String(r.grade);
const cellsOf = (r) => [r.from.toFixed(2), r.to.toFixed(2), r.sampledM < r.length - 0.05 ? tr("{len} ({s} sampled)", { len: r.length.toFixed(2), s: r.sampledM.toFixed(2) }) : r.length.toFixed(2), gradeOf(r)];

/**
 * rows: the results drawn on the section, best first, each with `including` (its richer parts) and `outside` (#5691).
 * -> { lines: [{ hole, cells, incl, first }] hole by hole and down each, left: results not written, outside: some reach past the section }
 */
export function resultLines(rows, max = TABLE_LINES) {
  const kept = [];
  let n = 0;
  for (const r of rows) { const size = 1 + r.including.length; if (n + size > max) break; kept.push(r); n += size; } // never a weaker one in place of a better
  const name = (a, b) => String(a).localeCompare(String(b), "en", { numeric: true });
  kept.sort((a, b) => name(a.hole_id, b.hole_id) || a.from - b.from);
  const lines = kept.flatMap((r, i) => [
    { hole: `${r.hole_id}${r.outside ? " *" : ""}`, cells: cellsOf(r), incl: false, first: !i || kept[i - 1].hole_id !== r.hole_id },
    ...[...r.including].sort((a, b) => a.from - b.from).map((p) => ({ hole: tr("incl. {v}", { v: "" }).trim(), cells: cellsOf(p), incl: true, first: false })),
  ]);
  return { lines, left: rows.length - kept.length, outside: kept.some((r) => r.outside) };
}

// one table, or two halves side by side where it is long and the figure wide enough; a result stays with its richer parts
export function tableHalves(lines, wide) {
  if (lines.length <= ONE || !wide) return [lines];
  let cut = Math.ceil(lines.length / 2);
  while (cut < lines.length && lines[cut].incl) cut++;
  return cut < lines.length ? [lines.slice(0, cut), lines.slice(cut)] : [lines];
}

export const TABLE_GAP = 28; // px between the halves
// the table for `rows` across `width`: its lines, its notes and its height, before anything is drawn. fs: the figure's text sizes; -> null with no result
export function tableForm(rows, { width, fs, max = TABLE_LINES }) {
  const { lines, left, outside } = resultLines(rows, max);
  if (!lines.length) return null;
  const halves = tableHalves(lines, width >= fs(700)), most = arrMax(halves.map((h) => h.length));
  const notes = [outside && `* ${tr("part outside the section")}`, left > 0 && tr("+{n} more, lower grade × length", { n: left })].filter(Boolean).join(" · ");
  return { halves, notes, width, w: (width - (halves.length - 1) * TABLE_GAP) / halves.length, h: Math.round(fs(24) + most * fs(18) + 4 + (notes ? fs(16) : 0)) };
}

// on a sheet the table takes the foot of the drawing: as many lines as leave the section at least 60 % of it -> { h (with the gap over it), max } | null
export function sheetTable(rows, { width, height, fs }) {
  for (const max of [TABLE_LINES, 36, 24, 18, ONE, 8, 4]) {
    const form = tableForm(rows, { width, fs, max });
    if (form && form.h + 14 <= height * 0.4) return { h: form.h + 14, max };
  }
  return null;
}
