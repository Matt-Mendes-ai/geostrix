// TASKS.csv #5705 — the one frame of a new one-click sheet: the drawing fills the page, and one ruled box holds everything about it (the project,
// the figure's name and scale, north arrow, scale bar, key, coordinate system, date and the data credit in full). The box stands at the right of a
// landscape page and along the foot of a portrait one. Every piece is an ordinary page item the user can move. Pages saved before keep their own
// layout: only a page that says `frame: 2` is laid out here.
import { pagePx } from "./pageFormats.js";
import { creditLines } from "./creditLine.js";
import { legendBoxFit, legendRowH, legendLabelW } from "./legendFit.js";

export const FRAME_M = 28, FRAME_GAP = 14, FRAME_SIDE = 250, FRAME_STRIP = 210; // page px
const PAD = 14, LINE = 15, INK = "#1a2028";
const NOTE_ROOM = 8 * 14; // eight lines of the drawing's notes: what a column keeps free under the key
const LOGO_H = 40, LOGO_W = 90;
const LOOK_W = 190; // a section strip's middle column: the bar and the two lines under it need no more, the rest is the rock key's

// -> { page, drawing: { x, y, w, h }, box: { x, y, w, h }, strip }
export function sheetFrameRects(format) {
  const page = pagePx(format), strip = page.h > page.w;
  const inner = { x: FRAME_M, y: FRAME_M, w: page.w - 2 * FRAME_M, h: page.h - 2 * FRAME_M };
  const drawing = strip ? { ...inner, h: inner.h - FRAME_GAP - FRAME_STRIP } : { ...inner, w: inner.w - FRAME_GAP - FRAME_SIDE };
  const box = strip ? { x: inner.x, y: drawing.y + drawing.h + FRAME_GAP, w: inner.w, h: FRAME_STRIP } : { x: drawing.x + drawing.w + FRAME_GAP, y: inner.y, w: FRAME_SIDE, h: inner.h };
  return { page, drawing, box, strip };
}

// the date on a sheet, "24 Dec 2026": English, as the other page items
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const sheetDate = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

// The box's items. figure: the sheet's name ("Drill plan {scale}"); key: the legend's rows; keyHeight: their height unwrapped; north, scale: whether
// the drawing has them. -> [element]
export function sheetBoxElements({ format, credit = "", stamp = 0, figure, key = null, keyHeight = 0, notes = false, north = true, scale = true, logo = null, look = null, lookLines = 2 }) {
  const { box, strip } = sheetFrameRects(format);
  const column = strip ? Math.floor((box.w - 4 * PAD) / 3) : box.w - 2 * PAD; // a strip holds three columns: words, bar and arrow, key
  const x = box.x + PAD, text = (id, y, words, fontSize, more = {}) => ({ id, type: "text", x, y: Math.round(y), w: column, fontSize, text: words, ...more });
  const creditH = creditLines(credit, column) * LINE, creditY = box.y + box.h - PAD - creditH, factsY = creditY - 3 * LINE - 4;
  // #5705 — a logo the user has set (none: no place kept for one): over the title in a column, the box's top right corner in a strip
  const under = logo && !strip ? LOGO_H + 8 : 0, aside = logo && strip ? LOGO_W + 8 : 0;
  const out = [
    { id: `sheetbox_${stamp}`, type: "rect", x: box.x, y: box.y, w: box.w, h: box.h, stroke: INK, strokeWidth: 1.2, fill: "#ffffff", fillOpacity: 0 },
    { id: "title", type: "title", x, y: box.y + PAD + under, w: column, fontSize: 18, text: "{project}" },
    text(`sheetname_${stamp}`, box.y + PAD + under + 50 /* two title lines */, figure, 13),
    text(`sheetfacts_${stamp}`, factsY, "{crs}\n{sheetdate}", 11),
    text("credits", creditY, "{credits}", 11),
  ];
  const mid = strip ? x + column + PAD : x; // the bar and arrow: under the figure's name in a column, the second column of a strip
  let y = strip ? box.y + PAD + 22 : box.y + PAD + 92 + under;
  if (scale) { out.push({ id: "scale", type: "scale", x: Math.round(mid), y: Math.round(y), meters: 100, parts: 4 }); y += 58; }
  if (look) { out.push({ id: `sheetlook_${stamp}`, type: "text", x: Math.round(mid), y: Math.round(y), w: strip ? LOOK_W : column, fontSize: 12, text: look }); y += 14 + 15 * lookLines; } // a section's two lines, where a map has its arrow
  if (north) { out.push({ id: "north", type: "north", x: Math.round(strip && notes ? mid : mid + column / 2 - 27), y: Math.round(y) }); y += 82; }
  if (key?.length) {
    const kx = strip ? (look ? mid + LOOK_W + PAD : x + 2 * (column + PAD)) : x - 6, ky = strip ? box.y + PAD : y, room = (strip ? box.y + box.h - PAD : factsY - 8 - (notes ? NOTE_ROOM : 0)) - ky;
    const kw = strip ? (look ? box.x + box.w - PAD - kx : column) - aside : column + 12;
    const h = Math.round(Math.max(40, Math.min(keyHeight || room, room))), cut = legendBoxFit(key, { boxW: Math.round(kw), boxH: h, rowH: legendRowH, labelW: legendLabelW }).left > 0;
    out.push({ id: `legend_${stamp}`, type: "legend", items: key, frameWidth: 1, frameColor: "#ffffff" /* the box is its frame */, snug: true /* and it keeps to its width, two columns or one */, x: Math.round(kx), y: Math.round(ky), w: Math.round(kw), h, ...(cut ? { legendCols: 2 } : {}) /* #5705: rows that do not fit one column take two */ });
  }
  // the drawing's notes, in small print: under the key in a column; in a strip beside the arrow, under the bar
  if (notes) {
    const legend = out.find((e) => e.type === "legend");
    out.push({ id: `sheetnotes_${stamp}`, type: "text", x: Math.round(strip ? mid + 62 : x), y: Math.round(strip ? box.y + PAD + 80 : legend ? legend.y + legend.h + 8 : y), w: strip ? column - 62 : column, fontSize: 10, text: "{plannotes}" });
  }
  if (logo) out.push({ id: `sheetlogo_${stamp}`, type: "logo", src: logo, fit: true, x: Math.round(strip ? box.x + box.w - PAD - LOGO_W : x), y: box.y + PAD, w: strip ? LOGO_W : column, h: LOGO_H });
  return out;
}
