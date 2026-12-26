// TASKS.csv #2134 (review #2013, Layout) — a long legend flowed into up to 4 columns (#1480 / #1637) whatever the room to its right: an
// 81-row legend at 1:50,000 ran past the sheet's right edge and over the title block. The column count is now held to the room right of
// the legend, and rows that still do not fit are left out with a note saying how many (the sheet is a printed page: nothing past it shows).
// Pure: rowH(item) gives a row's printed height in page px, labelW(item) its label's width.
import { printPt, printPx } from "./theme.js"; // TASKS.csv #2869
import { hasColumnBreaks, startsColumn } from "./legendColumns.js"; // TASKS.csv #3959

// TASKS.csv #2869 (GSC review B21) — the printed row heights and label widths of a Layout legend (moved from LayoutModule's legend element,
// which still uses them), so a new legend can be placed at the size it draws at. #2747's picture colour bar is up to 120 px tall.
export function legendRowH(it) {
  const o = it?.[2];
  return o?.heading ? printPx(printPt.small) + 8 : o?.note ? printPx(printPt.caption) + 4 : o?.ramp ? 44 : o?.image ? 140 : Math.max(17, printPx(printPt.small) + 5);
}
export function legendLabelW(it) {
  const o = it?.[2];
  const len = String(it?.[0] ?? "").length;
  // a ramp's or a colour bar's name is a bold line above it, and a legend does not wrap it: the wider of the two
  if (o?.ramp || o?.image) return Math.max(o.ramp ? 152 : 160, len * printPx(printPt.small) * 0.6);
  return o?.heading ? len * printPx(printPt.small) * 0.6 : o?.note ? Math.min(200, len * printPx(printPt.caption) * 0.55) : len * printPx(printPt.small) * 0.55 + (o?.value ? 8 + String(o.value).length * printPx(printPt.caption) * 0.55 : 0); // #3402 — a mineral's range after its label
}
// The box a one-column legend of `items` draws: 12 px padding a side, a 150 px minimum, the swatch column (28 px) before a row's label, and
// the 'Legend' title. A new legend stored no width, so it was placed as 220 px wide and then grew over what was beside it (the north arrow:
// an IDW grid's 50-character name). -> { w, h }
export function legendBoxSize(items) {
  const list = items || [];
  const content = Math.max(126, ...list.map((it) => (it?.[2]?.heading || it?.[2]?.ramp || it?.[2]?.image || it?.[2]?.note ? 0 : 28) + legendLabelW(it)));
  return { w: Math.ceil(content + 26), h: Math.ceil(16 + printPx(printPt.body) * 1.25 + 6 + list.reduce((a, it) => a + legendRowH(it), 0)) };
}
// TASKS.csv #4303 (sheet-fitting R5; Kendal review #4281) — a group stays in one column: its heading and every row up to the next heading are
// one block when they fit a column (colH). The Cross-section sheet's key put the SWIR group's class '1' alone in a second column, beside the
// copper key. A group taller than a column keeps the blocks of before (the heading with its first row, then row by row). A user's column
// break (#3959) inside a group starts a new block there. -> [{ from, to, h, brk, whole }] (whole: a group kept together, which the legend
// element wraps so the columns never split it)
export function legendBlocks(list, heights, colH = Infinity) {
  const blocks = [];
  for (let i = 0; i < list.length;) {
    const brk = startsColumn(list[i]);
    if (list[i]?.[2]?.heading && i + 1 < list.length) {
      let j = i + 1, h = heights[i];
      while (j < list.length && !list[j]?.[2]?.heading && !(j > i + 1 && startsColumn(list[j]))) { h += heights[j]; j++; }
      if (j - i > 2 && h <= colH) { blocks.push({ from: i, to: j, h, brk, whole: true }); i = j; continue; }
      blocks.push({ from: i, to: i + 2, h: heights[i] + heights[i + 1], brk }); i += 2; continue;
    }
    blocks.push({ from: i, to: i + 1, h: heights[i], brk }); i++;
  }
  return blocks;
}
// the first k blocks poured into n columns of colH: the column reached (c), the height used in it, and the items shown
function pourBlocks(blocks, colH, n, k = blocks.length) {
  let c = 0, used = 0, shown = 0;
  for (let j = 0; j < k; j++) {
    if (used > 0 && (used + blocks[j].h > colH || blocks[j].brk)) { c++; used = 0; } // brk: #3959
    if (c >= n) break;
    used += blocks[j].h; shown = blocks[j].to; // a block taller than a column alone is drawn and clipped by the box
  }
  return { c, used, shown };
}
// the rows shown when they do not all fit: the note row needs its own room, in the last column or a column still empty after the rows
function withNoteRoom(blocks, colH, n, shown, noteH) {
  let k = blocks.findIndex((bl) => bl.to > shown);
  if (k < 0) k = blocks.length;
  for (; k > 0; k--) { const f = pourBlocks(blocks, colH, n, k); if (f.c < n - 1 || f.used + noteH <= colH) break; }
  return k > 0 ? blocks[k - 1].to : 0;
}
// TASKS.csv #3395 (Matt: "we should have options to resize legend not only the width but also the height. And split the legend into columns")
// — a legend with a height (boxH, page px) or a chosen column count (cols 1-4) is a box: its rows fill the columns top to bottom (a group
// heading kept with its first row, a row never split), the columns share its width (boxW), and only what the box still cannot hold is
// left out, counted on the note row. Auto (cols null) takes as many columns as the rows need, as many as fit the width (150 px each). A
// legend with neither keeps legendFit below (#1480 / #2134), so a page made before draws as it did. -> { cols, shown, left, box: true, colW }
export const isLegendBox = (el) => Number(el?.h) > 0 || [1, 2, 3, 4].includes(Number(el?.legendCols)) || hasColumnBreaks(el?.items); // breaks: #3959
export function legendBoxFit(items, { boxW = null, boxH = null, cols = null, pageH = 794, y = 0, margin = 30, rowH, labelW, maxCols = 4, gap = 18, pad = 24, head = 40, noteH = 28 /* #5841: the note's two lines */ } = {}) {
  const list = items || [];
  const heights = list.map(rowH);
  const colH = Math.max(20, (Number(boxH) > 0 ? Number(boxH) : pageH - y - margin) - head);
  // a column never ends on a heading; #3959 brk: the user's 'Start a new column here'; #4303: a group that fits a column is one block
  const blocks = legendBlocks(list, heights, colH);
  const fill = (n, k = blocks.length) => pourBlocks(blocks, colH, n, k);
  const width = Number(boxW) > 0 ? Number(boxW) : null;
  const across = width ? Math.max(1, Math.floor((width - pad + gap) / (150 + gap))) : maxCols;
  let n = [1, 2, 3, 4].includes(Number(cols)) ? Number(cols) : 0;
  if (!n) { n = 1; while (n < Math.min(maxCols, across) && fill(n).shown < list.length) n++; }
  let shown = fill(n).shown;
  if (shown < list.length) shown = withNoteRoom(blocks, colH, n, shown, noteH);
  const labelCol = Math.max(150, ...list.map((it) => 28 + labelW(it)));
  return { cols: n, shown, left: list.length - shown, box: true, colW: width ? (width - pad - gap * (n - 1)) / n : labelCol, blocks };
}
export function legendFit(items, { x = 0, y = 0, pageW = 1123, pageH = 794, margin = 30, rowH, labelW, maxCols = 4, gap = 18, pad = 24, head = 40 } = {}) {
  const list = items || [];
  const heights = list.map(rowH);
  const total = head + heights.reduce((a, b) => a + b, 0);
  const room = pageH - y - margin;
  if (room <= 80) return { cols: 1, shown: list.length, left: 0 };
  const colW = Math.max(150, ...list.map((it) => 28 + labelW(it)));
  const across = Math.max(1, Math.floor((pageW - x - margin - pad + gap) / (colW + gap)));
  const want = Math.min(maxCols, Math.max(1, Math.ceil(total / room)));
  // TASKS.csv #4303 — the rows poured into the columns as blocks (a group that fits a column is one block), as the element draws them: one
  // more column when the groups need it, within the room
  const colH = room - head, blocks = legendBlocks(list, heights, colH);
  let cols = Math.min(want, across);
  while (cols < Math.min(maxCols, across) && pourBlocks(blocks, colH, cols).shown < list.length) cols++;
  let shown = pourBlocks(blocks, colH, cols).shown;
  if (shown === list.length) return { cols, shown, left: 0, blocks };
  shown = withNoteRoom(blocks, colH, cols, shown, 16); // room for the note row (a column never ends on a group heading: blocks)
  return { cols, shown, left: list.length - shown, blocks };
}
// TASKS.csv #4303 — the legend element's rows ([i] or [heading, first row], as it pairs them) gathered by the fit's blocks: a whole group is
// one chunk, drawn in one wrapper the columns do not split. -> [{ whole, rows: [[i] | [i, i + 1]] }]
export function rowChunks(rowsOf, blocks) {
  const whole = new Map((blocks || []).filter((b) => b.whole).map((b) => [b.from, b.to]));
  const out = [];
  for (let k = 0; k < rowsOf.length;) {
    const to = whole.get(rowsOf[k][0]);
    if (to == null) { out.push({ whole: false, rows: [rowsOf[k++]] }); continue; }
    const rows = [];
    while (k < rowsOf.length && rowsOf[k][0] < to) rows.push(rowsOf[k++]);
    out.push({ whole: true, rows });
  }
  return out;
}
