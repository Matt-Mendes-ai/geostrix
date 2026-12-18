// TASKS.csv #5230 — the width a line layer is stroked at on the Maps plan, in plan pixels (the Layout snapshot draws the same code at its own pixel ratio, so a
// printed line keeps the proportion it has on screen). Kept on the layer as `lineWidth`; a layer without one (every project before this) keeps 1.5.
export const DEFAULT_LINE_PX = 1.5;
export const LINE_WIDTHS = [["thin", 1], ["normal", DEFAULT_LINE_PX], ["thick", 3], ["heavier", 5]];

export function lineWidthPx(layer) {
  const v = Number(layer?.lineWidth);
  return Number.isFinite(v) && v > 0 ? Math.min(12, Math.max(0.5, v)) : DEFAULT_LINE_PX;
}

// the named width nearest a layer's (for a width typed into a saved file that is none of the four)
export function lineWidthChoice(layer) {
  const px = lineWidthPx(layer);
  return LINE_WIDTHS.reduce((best, w) => (Math.abs(w[1] - px) < Math.abs(best[1] - px) ? w : best))[0];
}
