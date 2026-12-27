// TASKS.csv #5710 — how large a cross-section's text may grow, and the size Layout asks for. The figure's margins are 60 units per unit of text
// size and came out of a fixed 1,100 units, so larger text squeezed the plot (a 253 m section of 659 m of holes printed as a thread, with a
// 20 km scale bar). Text now stops at SECTION_TEXT_MAX for print, and past it the figure grows so the plot keeps SECTION_MIN_PLOT units.
export const SECTION_FIG_W = 1100, SECTION_PAD = 60 /* margin per unit of text size */, SECTION_TEXT_MAX = 4;
export const SECTION_MIN_PLOT = SECTION_FIG_W - 2 * SECTION_PAD * SECTION_TEXT_MAX;
export const sectionFigureBox = (textScale) => {
  const pad = Math.round(SECTION_PAD * Math.max(1, Number(textScale) || 1));
  return { pad, width: Math.max(SECTION_FIG_W, 2 * pad + SECTION_MIN_PLOT) };
};
const LABEL_UNITS = 9, CAPTION_PX = (7 * 96) / 72; // the smallest label, in figure units at text size 1; 7 pt in page px
const PLACED_W = 700; // theme PLACED_W: the width in page px at which textFactor 1 prints 7 pt
export const SECTION_TEXT_FLOOR = (CAPTION_PX * (SECTION_FIG_W / PLACED_W)) / LABEL_UNITS;
export const SECTION_FACTOR_MAX = +(SECTION_TEXT_MAX / SECTION_TEXT_FLOOR).toFixed(3);

// the factor for a picture whose whole width on the page is fixed
export const sectionTextFactor = (el, { placedW = PLACED_W } = {}) => (el && el.w > 0 ? +Math.min(SECTION_FACTOR_MAX, placedW / el.w).toFixed(3) : 1);

// -> the textFactor to ask the section window for, from the picture's final size on the page. A picture at a plot scale widens and narrows with its
// text (its margins), but its PLOT stays the same size on paper: the answer is read from that, so asking again gives the same answer. A strip the
// sheet asked for keeps its whole width, and a picture that says nothing of its plot is read by its width.
export function sectionTextRequest(el) {
  if (!(el?.w > 0)) return 1;
  const strip = Number(el.stripWorldWidthM), world = Number(el.worldWidthAtCaptureM);
  const fixed = strip > 0 && world > 0 && Math.abs(world - strip) <= 0.01 * strip;
  const plot = el.plotW > 0 && el.naturalW > 0 ? (el.w * el.plotW) / el.naturalW : 0; // the plot's width on the page, px
  if (fixed || !plot) return sectionTextFactor(el);
  const r = CAPTION_PX / (LABEL_UNITS * plot); // text size per figure unit of plot
  const text = Math.min(SECTION_TEXT_MAX, (r * SECTION_FIG_W) / (1 + 2 * SECTION_PAD * r)); // text = r x (1100 - 120 x text)
  return +Math.max(1 / SECTION_TEXT_FLOOR, text / SECTION_TEXT_FLOOR).toFixed(3);
}

// TASKS.csv #5855 — the text size a Report is drawn at for a picture placedW page px wide, so its smallest text prints at 7 pt and its boxes are
// sized for it (the export used to raise the text after they were: it ran past every box). Larger text widens the figure, so the size is asked for
// again until it holds. Where a step lands well past it (a larger text can leave out boxes, and the figure is narrow again), a smaller size that
// holds is looked for in between. draw(scale) draws the Report -> { smallest: its smallest text, width: the figure's, both in figure units }
export function reportPrintScale(scale, placedW, draw) {
  const over = (s) => { const { smallest, width } = draw(s); return smallest > 0 ? (smallest * (placedW > 0 ? placedW : PLACED_W)) / (CAPTION_PX * width) : Infinity; };
  let at = scale, low = 0, last = 0;
  for (let n = 0; n < 14; n++) {
    last = over(at);
    if (last >= 1 || at >= SECTION_TEXT_MAX) break;
    low = at;
    at = +Math.min(SECTION_TEXT_MAX, at * last ** -(n ? 1.6 : 1) * 1.005).toFixed(4);
  }
  if (!low || !(last > 1.1) || last === Infinity) return at;
  for (let n = 0; n < 6 && at / low > 1.02; n++) { const mid = +Math.sqrt(low * at).toFixed(4); if (over(mid) >= 1) at = mid; else low = mid; }
  draw(at); // the drawing that is left is the one used
  return at;
}
