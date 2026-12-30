// TASKS.csv #6084 — an inversion fits with every cell of its mesh and returns the inner ones: the cells around them, too wide to draw, are counted in the predicted values
// and are in no file. What they add at each station comes from the engine (outerPredicted; none from one older than this).
const nums = (a) => Array.from(a || []).filter(Number.isFinite);
// -> { mean (of the sizes, so that a rise and a fall do not cancel), min, max, varies (standard deviation) } | null
export function outerPart(values) {
  const v = nums(values), n = v.length;
  if (!n) return null;
  let sum = 0, size = 0, min = Infinity, max = -Infinity;
  for (const x of v) { sum += x; size += Math.abs(x); if (x < min) min = x; if (x > max) max = x; }
  const m = sum / n;
  return { mean: size / n, min, max, varies: Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / n) };
}
// two figures; more when there are more before the point
export const outerFigure = (v) => (Math.abs(v) >= 10 ? String(Math.round(v)) : String(+v.toPrecision(2)));
// the lines of provenance.txt (English, as every export). d: decodeStationData's columns
export function outerCellsText(d, { cells = null, unit, file }) {
  const o = outerPart(d.outer);
  if (!o) return "";
  const r = d.observed.map((v, i) => v - d.predicted[i] + d.outer[i]), w = d.std.map((s) => 1 / (s * s)); // without them
  const level = r.reduce((a, v, i) => a + v * w[i], 0) / w.reduce((a, v) => a + v, 0), times = (c) => { const t = r.reduce((a, v, i) => a + (v - c) ** 2 * w[i], 0) / r.length; return `${t >= 10 ? Math.round(t) : t.toFixed(2)}x the target`; };
  const f = (v) => String(+v.toPrecision(3));
  return `Outer cells: ${cells > 0 ? `${cells} cells` : "the cells"} around the model are counted in the fit and are not in these files. They add ${f(o.min)} to ${f(o.max)} ${unit} (mean size ${f(o.mean)}, standard deviation ${f(o.varies)}). Misfit without them: ${times(0)}; with the level fitted again: ${times(level)}. Station by station: ${file}.`;
}
