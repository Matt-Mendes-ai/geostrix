// TASKS.csv #1638 (review #1497, Lawyers) — the Layout collar table as an appendix: a first row, a hole filter, continuation
// pages, and a default length that fits the sheet. It listed rows 1-40 of 446 and said "add a second table", which listed the
// same 40 (no offset); 40 rows at its default place ran to page px 800 on a 794 px A4 landscape sheet.
import { elevationTrust, suspectElevationIds } from "./collarElevationTrust.js"; // TASKS.csv #3023 — #3004's shared rule
import { printPx } from "./theme.js";
import { collarAttrChoices } from "./holeFilter.js"; import { collarsWithPick } from "./holePick.js"; // TASKS.csv #2717; collarsWithPick: #3027
import { dipPrinted } from "./dipText.js"; // TASKS.csv #3878
import { arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — a column's cells: one per result row, no Math.max spread

// sorted: the collars in table order. firstRow is 1-based; filter keeps holes whose id contains it (any case).
export function collarTableSlice(sorted, { firstRow = 1, maxRows = 40, filter = "" } = {}) {
  const f = String(filter || "").trim().toLowerCase();
  // TASKS.csv #3027 (review #2876, WA iron) — 'DrillholeType=DD' or 'hole type=Diamond (DD)' listed 0 holes (ids only): a filter with '=' is a
  // collar-field pick taken whole (holeFilter collarsWithPick, as the Atlas and the grade card read it: case and '_' for a space ignored)
  const list = !f ? sorted || [] : f.includes("=") ? collarsWithPick(sorted || [], String(filter).trim(), true) : (sorted || []).filter((c) => String(c.hole_id ?? "").toLowerCase().includes(f));
  const lim = Math.max(1, Math.round(Number(maxRows) || 40));
  const start = Math.max(0, Math.min(list.length, Math.round(Number(firstRow) || 1) - 1));
  const rows = list.slice(start, start + lim);
  return { rows, total: list.length, start, end: start + rows.length, after: Math.max(0, list.length - start - rows.length) };
}

// TASKS.csv #2718 — the page after `fromIndex` whose collar table starts at `nextRow` with the same hole filter (the continuation a
// 'Continue on new pages' made, or one the user set up), as an index into `pages`, or null. The printed table then says where it goes on.
export function continuationPageIndex(pages, fromIndex, el, nextRow) {
  const f = String(el?.holeFilter || "").trim();
  for (let i = fromIndex + 1; i < (pages || []).length; i++) {
    for (const e of pages[i]?.elements || []) {
      if (e?.type === "table" && e.source === "collars" && Math.round(Number(e.firstRow) || 1) === nextRow && String(e.holeFilter || "").trim() === f) return i;
    }
  }
  return null;
}

// TASKS.csv #2717 (split from #2480) — the collar fields a table can add as columns (hole type, a programme, a tenement: the categorical
// fields, 2-30 values, collarAttrChoices' rule), and the one a new table takes by default: the hole type when the project has one (every
// WAMEX collar table carries it). -> [key] / key or null
export function collarTableFieldChoices(collars) {
  // TASKS.csv #3868 (11) (Scottie Gold review) — the table offered core_size, zone and status but not drilling_start / drilling_finished: it took only the fields with 2-30 distinct values (a pick list's
  // rule); a column of dates has one per hole. A table column is any collar field that holds a value: the categorical ones first (as before), then the rest in the file's order.
  const categorical = collarAttrChoices(collars).map((c) => c.key), seen = new Set(categorical), rest = [];
  for (const c of collars || []) for (const [k, v] of Object.entries(c?.attrs || {})) if (!seen.has(k) && String(v ?? "").trim() !== "") { seen.add(k); rest.push(k); }
  return [...categorical, ...rest];
}
export function defaultCollarTableFields(collars) {
  const k = collarTableFieldChoices(collars).find((key) => /^hole[\s_-]?type$/i.test(String(key).trim()));
  return k ? [k] : [];
}

// One table row's height on the page (LayoutModule's cell: the font, 0.25 em padding top and bottom, a 1 px rule).
const rowPx = (fontPt) => { const fs = printPx(fontPt); return fs * 1.2 + 2 * Math.round(fs * 0.25) + 1; };

// How many collar rows fit between y and the bottom of a page (with the title, the header row, the closing line and a margin).
export function collarRowsThatFit(pageH, y, fontPt = 7) {
  const r = rowPx(fontPt), overhead = 2 * r + printPx(fontPt + 2) * 1.2 + 4 + 12 + 24;
  return Math.max(5, Math.floor((pageH - y - overhead) / r));
}
// TASKS.csv #2135 — the height a table of `rows` collar rows draws at (the fit above without its bottom margin), so it can be placed
export function collarTableHeight(rows, fontPt = 7) {
  const r = rowPx(fontPt);
  return Math.ceil(2 * r + printPx(fontPt + 2) * 1.2 + 4 + 12 + Math.max(1, rows) * r);
}

// #5779 — the hole type as one chip in its fullest wording ('Diamond (DD)' beside a raw 'DD'); the fields go in its tooltip.
// -> { text, title, rest: the other attrs }
export function holeTypeChip(collar) {
  const all = Object.entries(collar?.attrs || {}), isType = ([k]) => /^hole[\s_-]?type$/i.test(String(k).trim());
  const types = all.filter((e) => isType(e) && String(e[1] ?? "").trim()).map(([k, v]) => [String(k).trim(), String(v).trim()]);
  return { text: types.reduce((best, [, v]) => (v.length > best.length ? v : best), ""), title: types.map(([k, v]) => `${k}: ${v}`).join("\n"), rest: Object.fromEntries(all.filter((e) => !isType(e))) };
}

// TASKS.csv #3408 (#2399) — the per-hole values joined onto a hole (a calibration table's probe, K factor, date) as one header line: 'Probe: GR-12 · K_factor: 1.02', at most
// `max` of them, the rest counted. -> { text, all } ('' when the hole has none)
export function collarAttrLine(collar, max = 6) {
  const list = Object.entries(collar?.attrs || {}).map(([k, v]) => [String(k).trim(), String(v ?? "").trim()]).filter(([k, v]) => k && v);
  const shown = list.slice(0, max).map(([k, v]) => `${k}: ${v}`);
  return { text: shown.join(" · ") + (list.length > max ? ` · +${list.length - max}` : ""), all: list.map(([k, v]) => `${k}: ${v}`).join("\n") };
}

// TASKS.csv #2770 (split from #2717) — a long collar list in two table columns side by side, read down then across: the first half of a
// page's rows on the left, the rest on the right (half the pages for a 400-hole appendix). -> [rows] or [left, right]
export function splitTableRows(rows, parts = 1) {
  const list = rows || [];
  if (Math.round(Number(parts) || 1) !== 2 || list.length < 2) return [list];
  const k = Math.ceil(list.length / 2);
  return [list.slice(0, k), list.slice(k)];
}
// the rows down one table column: a split table's maxRows is shared by its two columns
export function tableColumnRows(el) {
  const lim = Math.max(1, Math.round(Number(el?.maxRows) || 40));
  return el?.split === 2 ? Math.ceil(lim / 2) : lim;
}

// The tables that carry on after `el` (same columns, filter and length), one per new page, at the top of the sheet.
export function continuationTables(el, total) {
  const lim = Math.max(1, Math.round(Number(el.maxRows) || 40));
  const out = [];
  for (let first = (Math.round(Number(el.firstRow) || 1)) + lim; first <= total; first += lim) {
    out.push({ ...el, id: `table_${Date.now()}_${out.length}`, firstRow: first, y: 40 });
  }
  return out;
}

// TASKS.csv #1483 / #1771 / #2133 — the collars for the Layout collar table and atlas, with their orientation filled from the shallowest
// survey station where the collar record has none (flagged per value), and a collar azimuth that disagrees with that station by more
// than half a degree carried as azSurvey (moved here from LayoutModule.jsx to be testable).
export function collarsWithSurveyAttitude(collars, survey) {
  const first = new Map();
  for (const s of survey || []) { if (!Number.isFinite(s.depth)) continue; const f = first.get(s.hole_id); if (!f || s.depth < f.depth) first.set(s.hole_id, s); }
  // TASKS.csv #1771 (review #1645, Copley) — each value flagged by its own source: Copley's collars have a dip but no azimuth, and both
  // were starred 'from the survey' (COP-23-0005 printed the collar's -41 under that footnote, the gyro reads -46)
  // TASKS.csv #2133 (review #2013, Woodjam) — a collar azimuth that disagrees with the hole's shallowest survey station by more than half a
  // degree is flagged: Woodjam's collar sheet was true north (TF24-126: 200) imported as grid, the survey converted (198.74), and the
  // table printed 200 under 'Azimuth (grid)'. Which is right is not the table's to decide; it shows the collar's value and says so.
  const azOff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return (collars || []).map((c) => { const s = first.get(c.hole_id); if (!s) return c; const azS = !Number.isFinite(c.azimuth) && Number.isFinite(s.azimuth), dipS = !Number.isFinite(c.dip) && Number.isFinite(s.dip);
    const azDiffers = Number.isFinite(c.azimuth) && Number.isFinite(s.azimuth) && azOff(c.azimuth, s.azimuth) > 0.5 ? s.azimuth : null;
    return azS || dipS || azDiffers != null ? { ...c, azimuth: azS ? s.azimuth : c.azimuth, dip: dipS ? s.dip : c.dip, azFromSurvey: azS, dipFromSurvey: dipS, orientFromSurvey: azS || dipS, ...(azDiffers != null ? { azSurvey: azDiffers } : {}) } : c; });
}

// TASKS.csv #3023 (review #2876, WA iron) — a collar table printed an elevation the import filled in (RHDMET_0145 '438.8', the project median)
// as if it were surveyed. #3004's rule (lib/collarElevationTrust.js) marks it: '438.8‡' for an elevation the import assumed (terrain,
// median or zero), '0.0§' for one in the file that is probably a missing value; one footnote line each, under the table.
const suspectCache = new WeakMap();
export function suspectIdsOf(collars) {
  const list = collars || [];
  let s = suspectCache.get(list);
  if (!s) suspectCache.set(list, (s = suspectElevationIds(list)));
  return s;
}
// -> the cell text: the elevation (1 decimal) with its mark, or "" with none
export function elevationCell(c, suspect) {
  const z = Number(c?.z);
  if (c?.z == null || c.z === "" || !Number.isFinite(z)) return "";
  const t = elevationTrust(c, suspect);
  return z.toFixed(1) + (t === "assumed" ? "‡" : t === "suspect" ? "§" : "");
}
// the footnote lines for the rows shown: [{ mark, kind, ids, how }] (how: the assumed fills by kind, e.g. { median: 2 })
export function elevationNotes(rows, suspect) {
  const assumed = rows.filter((c) => elevationTrust(c, suspect) === "assumed"), sus = rows.filter((c) => elevationTrust(c, suspect) === "suspect");
  const out = [];
  if (assumed.length) { const how = {}; for (const c of assumed) how[c.zAssumed] = (how[c.zAssumed] || 0) + 1; out.push({ mark: "‡", kind: "assumed", ids: assumed.map((c) => c.hole_id), how }); }
  if (sus.length) out.push({ mark: "§", kind: "suspect", ids: sus.map((c) => c.hole_id) });
  return out;
}

// TASKS.csv #3411 (review #3374) — 'Two table columns side by side' offered itself when the two halves could not fit the doubled frame even at
// 5 pt (a long collar field as a column) and then said so under the frame. collarTableCells(rows, extraCols): the text the table prints for each
// collar (the footnote marks counted as one character each: * on a value from the survey), as arrays by column; splitHalvesFit(...): whether the
// halves of a split table fit widthPx at the smallest size (minPt, 5) -> { fits, fs }
export function collarTableCells(collars, extra = []) {
  const f = (v, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v).toFixed(d) : "");
  return (collars || []).map((c) => [String(c.hole_id ?? ""), f(c.x, 0), f(c.y, 0), `${f(c.z, 1)}\u2021`, `${f(c.azimuth, 0)}*`, `${Number.isFinite(c.dip) ? dipPrinted(c.dip, { downPositive: true }) : ""}*` /* TASKS.csv #3878 - one sign, one decimal */, f(c.length, 1), ...(extra || []).map((k) => String(c.attrs?.[k] ?? "").trim())]);
}
export function splitHalvesFit({ columns, rows, fontPt, widthPx, measure, minPt = 5 }) {
  const r = tableTextFit({ columns, parts: splitTableRows(rows, 2), fsPx: printPx(fontPt), widthPx, gap: 14, minPx: printPx(minPt), measure });
  return { fits: r.fits, fs: r.fs };
}

// TASKS.csv #3374 (review #3195) — 'Two table columns side by side' with two collar fields as columns ran its right half 86 mm off an A4
// sheet: each half was given 50 % of the frame and its cells do not wrap. The text is sized so the tables fit the frame's width: the
// widest text of each column (measure(text, px, bold) -> px; the headings bold), its cell padding (half the size a side) and the gap
// between halves. Down to minPx; below that it says it does not fit. -> { fs, shrunk, fits }
// TASKS.csv #3374 — a cell's text width in page px at `px` (canvas measureText at 100 px, scaled; kept per typeface, weight and text)
const tableMeasureCache = new Map();
let tableMeasureCtx = null;
export function measureTableText(font) {
  return (text, px, bold) => {
    const key = `${font}|${bold ? 6 : 4}|${text}`;
    let w = tableMeasureCache.get(key);
    if (w == null) {
      if (!tableMeasureCtx) tableMeasureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
      if (!tableMeasureCtx) return text.length * px * 0.55;
      tableMeasureCtx.font = `${bold ? 600 : 400} 100px ${font}`;
      w = tableMeasureCtx.measureText(text).width;
      if (tableMeasureCache.size > 50000) tableMeasureCache.clear();
      tableMeasureCache.set(key, w);
    }
    return (w * px) / 100;
  };
} // moved from LayoutModule.jsx: #4283
// TASKS.csv #4283 — the page px a column's text needs at fsPx: its widest cell (or heading, bold) and the cell padding, with #3866's slack
export const columnNeedPx = (heading, cells, fsPx, measure) => (Math.max(measure(String(heading ?? ""), fsPx, true), arrMax((cells || []).map((c) => measure(String(c ?? ""), fsPx, false)))) + 2 * Math.round(fsPx * 0.5)) * 1.015;
// TASKS.csv #4302 — wrapHeads: a heading may wrap onto two lines, so it needs its wider half (split at the space nearest its middle), not its whole width
const headNeed = (h, fs, measure, wrap) => {
  const s = String(h ?? "");
  if (!wrap || !s.includes(" ")) return measure(s, fs, true);
  const mid = s.length / 2, at = [...s.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  return Math.max(measure(s.slice(0, at), fs, true), measure(s.slice(at + 1), fs, true));
};
export function tableTextFit({ columns = [], parts = [], fsPx, widthPx, gap = 14, minPx = 0, measure, wrapHeads = false }) {
  const need = (fs) => {
    const padX = Math.round(fs * 0.5);
    let total = gap * Math.max(0, parts.length - 1);
    for (const rows of parts) {
      columns.forEach((h, j) => {
        let m = headNeed(h, fs, measure, wrapHeads);
        for (const r of rows) { const w = measure(String(r?.[j] ?? ""), fs, false); if (w > m) m = w; }
        total += m + 2 * padX;
      });
    }
    return total;
  };
  // TASKS.csv #3866 (Scottie Gold review) — the intercept table's rows and 'Including' column ran 1.4 mm (5 px) past its frame: the widths are measured from proportional digits and the table
  // prints tabular figures (every digit as wide as the widest), so the measure is a little short: 1.5 % of slack on what the text needs
  const SLACK = 1.015, needS = (f) => need(f) * SLACK;
  const n0 = needS(fsPx);
  if (!(widthPx > 0) || n0 <= widthPx) return { fs: fsPx, shrunk: false, fits: true };
  let fs = Math.max(minPx, (fsPx * widthPx) / n0);
  for (let k = 0; k < 4 && fs > minPx; k++) { const n = needS(fs); if (n <= widthPx) break; fs = Math.max(minPx, (fs * widthPx) / n); }
  return { fs, shrunk: true, fits: needS(fs) <= widthPx + 0.5 };
}

// TASKS.csv #6001 (Matt, 2026-12-29: long reasons wrap) — a table whose columns `wrapCols` (indexes) may wrap onto more lines: the other columns take what their text needs, these share the rest, each no more than it needs
// while another still wraps. The text shrinks only when the longest WORD of a wrapping column has no room. Used by the page's planner (lib/reportSheet.js) and by the page, so both see the same lines.
// -> { fs, shrunk, fits, widths: px per column }
export function wrappedTable({ columns = [], rows = [], wrapCols = [], fsPx, widthPx, minPx = printPx(5), measure }) {
  const wraps = new Set(wrapCols), longest = (s) => String(s ?? "").split(/[^\S\u00a0\u202f]+/ /* #6077: as creditLine.js BREAKS */).reduce((a, b) => (b.length > a.length ? b : a), "").slice(0, 24);
  const fit = tableTextFit({ columns: columns.map((h, j) => (wraps.has(j) ? longest(h) : h)), parts: [rows.map((r) => r.map((v, j) => (wraps.has(j) ? longest(v) : v)))], fsPx, widthPx, minPx, measure });
  const need = columns.map((h, j) => columnNeedPx(h, rows.map((r) => r[j]), fit.fs, measure)), least = columns.map((h, j) => columnNeedPx(longest(h), rows.map((r) => longest(r[j])), fit.fs, measure));
  let left = widthPx - need.reduce((n, w, j) => n + (wraps.has(j) ? 0 : w), 0), open = [...wraps];
  const widths = need.map((w, j) => (wraps.has(j) ? 0 : w)), total = open.reduce((n, j) => n + need[j], 0);
  if (total <= left) for (const j of open) widths[j] = (need[j] * left) / total;
  else while (open.length) { // the ones that fit in an equal share keep what they need; the rest share what is left
    const even = left / open.length, small = open.filter((j) => need[j] <= even || least[j] > even);
    if (!small.length) { for (const j of open) widths[j] = even; break; }
    for (const j of small) { widths[j] = need[j] <= even ? need[j] : least[j]; left -= widths[j]; }
    open = open.filter((j) => !small.includes(j));
  }
  return { ...fit, widths };
}

// TASKS.csv #4302 (Kendal review: one Best intercepts table printed 6.52 pt on its first two pages and 7.00 on its third; design note docs/ideas/layout-sheet-fitting.md 1.1) — a table's text
// size is decided ONCE over every row of every piece (each piece sized itself, and the pieces' widest cells differ), and the pieces copy it. Nominal size first; narrower down to the 6 pt floor;
// then the headings may wrap onto two lines; below that it does not fit and says so (the pane: drop a column). rows: every piece's rows, 'carries on' lines left out (a tail row spans the table).
// -> { pt, wrap, fits }
export const TABLE_FLOOR_PT = 6;
// a collar table that carries on over pages (wholeFit, stamped by 'Continue on new pages'): its size from the whole filtered list, not the slice a page shows, so every page prints the same. The cells are the
// worst case (every mark present: collarTableCells), so a page never needs more than this; a split table's halves each take half the frame. Kept per collars array and settings.
const wholeMemo = new WeakMap();
export function collarWholeFit({ sorted, filter = "", columns, extra = [], split = false, frameW, fontPt, measure }) {
  const k = JSON.stringify([filter, columns, extra, split, Math.round(frameW), fontPt]), hit = wholeMemo.get(sorted);
  if (hit && hit.k === k) return hit.v;
  const rows = collarTableCells(collarTableSlice(sorted, { firstRow: 1, maxRows: Math.max(1, sorted.length), filter }).rows, extra);
  const v = tableFitPt({ columns, rows, nominalPt: fontPt, widthPx: split ? (frameW - 14) / 2 : frameW, measure });
  wholeMemo.set(sorted, { k, v });
  return v;
}
export const isTailRow = (r) => Array.isArray(r) && r.length > 1 && r.slice(1).every((c) => c === ""); // 'Continued on the next page' / '… and n more': the first cell only
export function tableFitPt({ columns = [], rows = [], nominalPt = 7, widthPx, measure, floorPt = TABLE_FLOOR_PT }) {
  const fit = (wrapHeads) => tableTextFit({ columns, parts: [rows.filter((r) => !isTailRow(r))], fsPx: printPx(nominalPt), widthPx, gap: 14, minPx: printPx(Math.min(floorPt, nominalPt)), measure, wrapHeads });
  const pt = (px) => Math.round(((px * 72) / 96) * 100) / 100;
  const a = fit(false);
  if (a.fits) return { pt: pt(a.fs), wrap: false, fits: true };
  const b = fit(true);
  return { pt: pt(b.fs), wrap: true, fits: b.fits };
}
