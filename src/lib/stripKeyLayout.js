// TASKS.csv #4189 — a key's class boxes placed left to right, wrapping to a new row (at x1) past the right edge; a box is the swatch, a gap and the text at 10 px.
// -> { places: [{ x, row }], rows }
export function keyLayout(texts, x0, right, x1 = x0) {
  const places = []; let x = x0, row = 0;
  let first = true;
  for (const t of texts) { const w = 16 + 4 + String(t).length * 5.6 + 8; if (!first && x + w - 8 > right) { row++; x = x1; } places.push({ x, row }); x += w; first = false; }
  return { places, rows: row + 1 };
}
