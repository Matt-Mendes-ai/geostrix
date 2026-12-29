// TASKS.csv #5705 — the one frame of a new one-click sheet: the drawing fills the page, and one ruled box holds everything about it (the project,
// the figure's name and scale, north arrow, scale bar, key, coordinate system, date and the data credit in full). The box stands at the right of a
// landscape page and along the foot of a portrait one. Every piece is an ordinary page item the user can move. Pages saved before keep their own
// layout: only a page that says `frame: 2` is laid out here.
import { pagePx } from "./pageFormats.js";
import { creditLines, textLines } from "./creditLine.js";
import { nameWidth } from "./drillPlan.js";
import { legendBoxFit, legendRowH, legendLabelW } from "./legendFit.js";

export const FRAME_M = 28, FRAME_GAP = 14, FRAME_SIDE = 250, FRAME_STRIP = 210; // page px
const PAD = 14, LINE = 15, INK = "#1a2028";
export const FRAME_SIDE_TEXT = FRAME_SIDE - 2 * PAD; // the width of the box's words
const NOTE_ROOM = 8 * 14; // eight lines of the drawing's notes: what a column keeps free under the key
// #6046 — the type of a text with a room of its own (fit: { h, px }): its size, smaller while the words do not fit the height; a size the user chose stays
export function fittedPx(el, words, measure) {
  let px = el.fontSize;
  if (el.fit && px === el.fit.px) while (px > 5 && textLines(words, el.w, px, measure?.(px)) * px * 1.2 > el.fit.h) px -= 0.25;
  return px;
}
const LOGO_H = 40, LOGO_W = 90;
const LOOK_W = 190; // a section strip's middle column: the bar and the two lines under it need no more, the rest is the rock key's

const stripColumn = (width) => Math.floor((width - 4 * PAD) / 3); // a strip holds three columns: words, bar and arrow, key
const nameDrop = (project, width) => (project && nameWidth(project, 18) <= width ? 28 : 50 /* two title lines */); // the figure's name under the title

// -> { page, drawing: { x, y, w, h }, box: { x, y, w, h }, strip }. credit and project: the words a strip must hold; minStrip: a sheet whose strip is
// taller than the plan map's
export function sheetFrameRects(format, { credit = "", project = null, minStrip = FRAME_STRIP } = {}) {
  const page = pagePx(format), strip = page.h > page.w;
  const inner = { x: FRAME_M, y: FRAME_M, w: page.w - 2 * FRAME_M, h: page.h - 2 * FRAME_M };
  // #5802: a long credit ran up out of its column into the figure's name and the title: the strip is then taller, and the drawing that much
  // shorter. 100: the page pieces between the title and the credit. fixedStrip: the layout of v0.2.44, which a sheet saved by it still has
  const column = stripColumn(inner.w), tall = strip && credit && !format?.fixedStrip ? Math.max(minStrip, nameDrop(project, column) + creditLines(credit, column) * LINE + 100) : minStrip;
  const drawing = strip ? { ...inner, h: inner.h - FRAME_GAP - tall } : { ...inner, w: inner.w - FRAME_GAP - FRAME_SIDE };
  const box = strip ? { x: inner.x, y: drawing.y + drawing.h + FRAME_GAP, w: inner.w, h: tall } : { x: drawing.x + drawing.w + FRAME_GAP, y: inner.y, w: FRAME_SIDE, h: inner.h };
  return { page, drawing, box, strip };
}

// the date on a sheet, "24 Dec 2026": English, as the other page items
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const sheetDate = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

// The box's items. figure: the sheet's name ("Drill plan {scale}"); project: its title, one line or two; key: the legend's rows; keyHeight: their
// height unwrapped; north, scale: whether the drawing has them; more: further notes of moreLines lines (over the coordinate system in a column, under
// the look in a strip). The words of an item never depend on the paper: a paper change only moves it. -> [element]
export function sheetBoxElements({ format, credit = "", stamp = 0, figure, project = null, key = null, keyHeight = 0, notes = false, north = true, scale = true, logo = null, look = null, lookLines = 2, more = null, moreLines = 0, minStrip }) {
  const { box, strip } = sheetFrameRects(format, { credit, project, minStrip });
  const column = strip ? stripColumn(box.w) : box.w - 2 * PAD;
  const x = box.x + PAD, text = (id, y, words, fontSize, more = {}) => ({ id, type: "text", x, y: Math.round(y), w: column, fontSize, text: words, ...more });
  const creditH = creditLines(credit, column) * LINE, creditY = box.y + box.h - PAD - creditH, factsY = creditY - 3 * LINE - 4;
  const footY = factsY - (more && !strip ? moreLines * LINE : 0); // where the notes at the foot begin
  // #5705 — a logo the user has set (none: no place kept for one): over the title in a column, the box's top right corner in a strip
  const under = logo && !strip ? LOGO_H + 8 : 0, aside = logo && strip ? LOGO_W + 8 : 0;
  const nameY = box.y + PAD + under + nameDrop(project, column);
  // #5798: in a strip a two-line title leaves no room between the two rules (the lower one stood over the upper): they are then one. Both items
  // stay on the page, so that a change of paper can part them again
  const upper = nameY + 22, lower = footY - 8 - upper < LINE ? upper : footY - 8;
  const rule = (n, y) => ({ id: `sheetrule${n}_${stamp}`, type: "rect", x, y: Math.round(y), w: column, h: 1, stroke: "#8b95a1", strokeWidth: 0, fill: "#8b95a1", fillOpacity: 1 });
  const out = [
    { id: `sheetbox_${stamp}`, type: "rect", x: box.x, y: box.y, w: box.w, h: box.h, stroke: INK, strokeWidth: 1.2, fill: "#ffffff", fillOpacity: 0 },
    { id: "title", type: "title", x, y: box.y + PAD + under, w: column, fontSize: 18, text: "{project}" },
    text(`sheetname_${stamp}`, nameY, figure, 13),
    rule(1, upper),
    rule(2, lower),
    text(`sheetfacts_${stamp}`, factsY, "{crs}\n{sheetdate}", 11),
    text("credits", creditY, "{credits}", 11),
  ];
  const mid = strip ? x + column + PAD : x; // the bar and arrow: under the figure's name in a column, the second column of a strip
  let y = strip ? box.y + PAD + 22 : nameY + 36;
  if (scale) { out.push({ id: "scale", type: "scale", x: Math.round(mid), y: Math.round(y), meters: 100, parts: 4, maxPx: (strip && look ? LOOK_W : column) - 4 /* #5842: past its column the key is drawn over its end */ }); y += 58; }
  if (look) { out.push({ id: `sheetlook_${stamp}`, type: "text", x: Math.round(mid), y: Math.round(y), w: strip ? LOOK_W : column, fontSize: 12, text: look }); } // a section's look, where a map has its arrow
  if (more) out.push({ id: `sheetmore_${stamp}`, type: "text", x: Math.round(strip ? mid : x), y: Math.round(strip ? y + 15 * lookLines : footY), w: strip ? LOOK_W : column, fontSize: strip ? 12 : 11, text: more });
  if (look) y += 14 + 15 * lookLines;
  if (north) { out.push({ id: "north", type: "north", x: Math.round(strip && notes ? mid : mid + column / 2 - 27), y: Math.round(y) }); y += 82; }
  if (key?.length) {
    const kx = strip ? (look ? mid + LOOK_W + PAD : x + 2 * (column + PAD)) : x - 6, ky = strip ? box.y + PAD : y, room = (strip ? box.y + box.h - PAD : footY - 16 /* and the rule over them */ - (notes ? NOTE_ROOM : 0)) - ky;
    const kw = strip ? (look ? box.x + box.w - PAD - kx : column) - aside : column + 12;
    const h = Math.round(Math.max(40, Math.min(keyHeight || room, room))), cut = legendBoxFit(key, { boxW: Math.round(kw), boxH: h, rowH: legendRowH, labelW: legendLabelW }).left > 0;
    out.push({ id: `legend_${stamp}`, type: "legend", items: key, frameWidth: 1, frameColor: "#ffffff" /* the box is its frame */, snug: true /* and it keeps to its width, two columns or one */, x: Math.round(kx), y: Math.round(ky), w: Math.round(kw), h, ...(cut ? { legendCols: 2 } : {}) /* #5705: rows that do not fit one column take two */ });
  }
  // the drawing's notes, in small print: under the key in a column; in a strip beside the arrow, under the bar
  if (notes) {
    const legend = out.find((e) => e.type === "legend"), ny = Math.round(strip ? box.y + PAD + 80 : legend ? legend.y + legend.h + 8 : y);
    const end = strip ? box.y + box.h - PAD : footY - 14; // #6046: a long note ran out of the box
    out.push({ id: `sheetnotes_${stamp}`, type: "text", x: Math.round(strip ? mid + 62 : x), y: ny, w: strip ? column - 62 : column, fontSize: 10, fit: { h: Math.floor(end - ny), px: 10 }, text: "{plannotes}" });
  }
  if (logo) out.push({ id: `sheetlogo_${stamp}`, type: "logo", src: logo, fit: true, x: Math.round(strip ? box.x + box.w - PAD - LOGO_W : x), y: box.y + PAD, w: strip ? LOGO_W : column, h: LOGO_H });
  return out;
}
