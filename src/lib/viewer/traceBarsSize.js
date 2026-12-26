// the bar lanes' size in pixels, apart so that useTraceBars.js needs none of the bar code at startup
export const BAR_PX = 36, BAR_GAP_PX = 6;
// #5776 — a strip follows its tube on screen: as wide as the tube (3 px to `width`), its gap in the same proportion (2 px to `gap`). The shader
// in traceBars.js has the same rule; barPick.js uses this one. tubePx: the lithology tube's radius on screen, in pixels.
export const drawnTubePx = (px, tube) => (tube ? Math.min(Math.max(px, tube.uTubeMinPx.value), tube.uTubeMaxPx.value) : px); // #5814 — with the tube's pixel floor and cap
export function followTube(tubePx, width, gap) {
  const w = Math.min(width, Math.max(3, 2 * tubePx));
  return { width: w, gap: Math.min(gap, Math.max(2, (gap * w) / width)) };
}
