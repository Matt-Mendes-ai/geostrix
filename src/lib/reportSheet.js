// TASKS.csv #6001 — the project report's Layout page: a title, one line and Layout's own tables, one under the other above the data credit; a table that does not fit goes on on the next page.
// Pure apart from the text measure (lib/collarTable.js measureTableText), which a test gives.
import { pagePx } from "./pageFormats.js";
import { creditsElement, PAGE_MARGIN, textLines } from "./creditLine.js";
import { wrappedTable } from "./collarTable.js";
import { printPx } from "./theme.js";
import { own } from "./bidiText.js";

const PT = 9, GAP = 20, TITLE_H = 34;
// one table's heights at its width w -> { fs, head, rows: [px] }: head, the title, the column names and the frame
export function tableHeights(t, w, measure) {
  const { fs, widths } = wrappedTable({ ...t, fsPx: printPx(PT), widthPx: w - 14, measure }), pad = Math.round(fs * 0.5), v = 2 * Math.round(fs * 0.25) + 1;
  const lines = (r) => t.wrapCols.reduce((n, j) => Math.max(n, textLines(r[j], widths[j] - 2 * pad, fs, (s) => measure(s, fs, false))), 1);
  return { fs, head: Math.ceil(printPx(PT + 2) * 1.35 + 4 + 14 + 1.2 * fs + v), rows: t.rows.map((r) => Math.ceil(lines(r) * 1.2 * fs + v)) };
}
// tables: reportTables(…); line: the sentence under the title; credit: the data credit as it prints; from: what the tables are a copy of -> [{ elements }], one per page
export function reportPages({ tables, line, format, credit = "", from, stamp = 0, measure }) {
  const page = pagePx(format), w = page.w - 2 * PAGE_MARGIN, foot = (credit ? creditsElement(format, credit).y : page.h - PAGE_MARGIN) - 12, pages = [];
  let els, y;
  const start = () => {
    els = pages.length ? [] : [{ id: "title", type: "title", x: PAGE_MARGIN, y: 30, text: "{project}", w }, { id: `text_${stamp}`, type: "text", x: PAGE_MARGIN, y: 30 + TITLE_H, w, fontSize: 12, text: own(line), made: own(line) /* in Arabic its full stop stood in front of it: the page is laid out from the left */ }];
    y = pages.length ? PAGE_MARGIN : 30 + TITLE_H + textLines(line, w, 12) * 16 + 12;
    pages.push({ elements: els });
  };
  start();
  tables.forEach((t, k) => {
    const h = tableHeights(t, w, measure);
    for (let i = 0, part = 0; i < t.rows.length; part++) {
      let used = h.head, n = i;
      while (n < t.rows.length && y + used + h.rows[n] <= foot) used += h.rows[n++];
      if (n === i && els.length) { start(); continue; } // no room for a single row here
      n = Math.max(n, i + 1);
      els.push({ id: `table_${stamp}_${k}_${part}`, type: "table", source: "static", report: true, from, x: PAGE_MARGIN, y: Math.round(y), w, fontPt: PT, frameWidth: 1, title: t.title, columns: t.columns, align: t.align, wrapCols: t.wrapCols, rows: t.rows.slice(i, n), ...(i > 0 || n < t.rows.length ? { fitRows: t.rows } : {}) });
      y += used + GAP; i = n;
      if (i < t.rows.length) start();
    }
  });
  return pages;
}
