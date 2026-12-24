// TASKS.csv #498 / #522 — what the 3D view's legend shows for a coloured model, built from the model's OWN
// stops so it always matches what the renderer (colorForVoxelValue) draws. The legend used to sample seven
// colours at evenly spaced VALUES whatever the scale: on a log-coloured resistivity model (logStops, #322 /
// #481 / #482) six of the seven fell in the top fifth of the ramp and the whole conductive red-to-white half
// (the DC/IP target) got one swatch, under an unlabelled linear bar; and a classified (discrete) model was
// painted as seven equal steps that could skip a whole class. Pure; tested in test/core.test.mjs.
import { voxelStretch } from "./voxelStretch.js"; // TASKS.csv #1812
import { colorForVoxelValue } from "./layers.js";
import { b64ToF32 } from "./base64.js";

// Stops that are spaced evenly in log10 (and not evenly in value) — how logStops builds them.
export function stopsAreLogSpaced(stops) {
  const v = (stops || []).map((s) => s.value).filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length < 3 || v[0] <= 0) return false;
  const span = v[v.length - 1] / v[0];
  if (!(span > 20)) return false; // under ~1.3 decades a log and a linear key look alike: keep it linear
  const lg = v.map(Math.log10);
  const d = lg.slice(1).map((x, i) => x - lg[i]);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  return mean > 0 && d.every((x) => Math.abs(x - mean) <= 0.05 * mean);
}

// TASKS.csv #3396 — a formatter under which distinct values read differently: `fmt` when it already does, else 3 to 10 significant figures,
// in scientific notation under 0.001 or from 1,000,000 ('1.2e-5', not '0.000012'). Values equal in fact stay equal.
const sci = (x, p) => { const [m, e] = x.toExponential(p - 1).split("e"); return `${+m}e${e.replace("+", "")}`; };
export function distinctBoundFormat(values, fmt = (x) => String(+Number(x).toPrecision(3))) {
  const v = [...new Set((values || []).filter(Number.isFinite))].sort((a, b) => a - b);
  const ok = (g) => v.every((x, i) => i === 0 || g(x) !== g(v[i - 1]));
  if (ok(fmt)) return fmt;
  const grouped = fmt(1000).includes(","); // #5645 / #5646 — the longer numbers keep the separators fmt writes
  for (let p = 3; p <= 10; p++) {
    const g = (x) => (x !== 0 && (Math.abs(x) < 1e-3 || Math.abs(x) >= 1e6) ? sci(x, p) : grouped && Math.abs(x) >= 1000 ? Number(x.toPrecision(p)).toLocaleString("en-US", { maximumFractionDigits: 10 }) : String(+x.toPrecision(p)));
    if (ok(g)) return g;
  }
  return (x) => String(x);
}

// -> { kind: "classes", items: [[label, color]] }   for a discrete (classified) model
//    { kind: "ramp", log, min, max, colors, ticks: [{ at (0-1), label }] }   otherwise
export function legendScale(model, lo, hi, fmt = (x) => String(+Number(x).toPrecision(3)), { linearTicks = false } = {}) { // linearTicks: #4280
  const stops = [...(model?.stops || [])].filter((s) => Number.isFinite(s.value)).sort((a, b) => a.value - b.value);
  if (model?.colorMode === "discrete" && stops.length) {
    // TASKS.csv #3396 — quantile breaks of a field with most cells near zero land on one value: Matt's mag susc model printed
    // '0.000010 – 0.000010' five times. A class whose bounds are equal draws nothing (colorForVoxelValue takes the last stop at or below a
    // value), so it is left out; and the bounds get as many significant figures as it takes for neighbours to read differently.
    const shown = [];
    for (let i = 0; i < stops.length; i++) {
      const from = i === 0 ? -Infinity : stops[i].value, to = i + 1 < stops.length ? stops[i + 1].value : Infinity;
      if (to <= lo || from > hi) continue; // a class entirely outside the shown range
      const a = Math.max(from, lo), b = Math.min(to, hi), last = i + 1 >= stops.length;
      if (!last && !(b > a)) continue; // #3396 — no width: nothing is drawn in it
      shown.push({ a, b, last, color: stops[i].color });
    }
    const f = distinctBoundFormat(shown.flatMap((c) => (c.last ? [c.a] : [c.a, c.b])), fmt);
    return { kind: "classes", items: shown.map((c) => [c.last ? `≥ ${f(c.a)}` : `${f(c.a)} – ${f(c.b)}`, c.color]) };
  }
  // TASKS.csv #1812 — a model with no stops is coloured on its 2-98 % stretch: the bar spans it and the clipped ends read ≤ / ≥
  const st = voxelStretch(model), clipLo = st && lo < st[0] && st[0] < hi, clipHi = st && hi > st[1] && st[1] > lo;
  if (clipLo) lo = st[0];
  if (clipHi) hi = st[1];
  // TASKS.csv #5600 — colours of its own that end below the highest value shown (those cells take the end colour): the bar ends there, ≥
  const top = stops.length > 1 ? stops[stops.length - 1].value : Infinity, over = top > lo && top < hi - 1e-6 * Math.abs(hi);
  if (over) hi = top;
  const log = (model?.log === true || stopsAreLogSpaced(stops)) && lo > 0 && hi > lo;
  const n = 17;
  const at = (t) => (log ? 10 ** (Math.log10(lo) + t * (Math.log10(hi) - Math.log10(lo))) : lo + t * (hi - lo));
  const colors = Array.from({ length: n }, (_, i) => colorForVoxelValue(model, at(i / (n - 1))));
  const ticks = []; // { at, v }: worded below, with the ends
  if (log) {
    for (let e = Math.ceil(Math.log10(lo) - 1e-9); 10 ** e <= hi * (1 + 1e-9); e++) {
      const t = (e - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo));
      if (t > 0.04 && t < 0.96) ticks.push({ at: t, v: 10 ** e });
    }
  }
  // TASKS.csv #4280 (Kendal review) — a linear ramp printed its two ends only ('54,800' and '55,300' under a magnetic map): round values between them,
  // 3 to 5 of them (a step of 1, 2, 2.5 or 5 x 10^n), as a log ramp has its decades; asked for by the raster bars (lib/legendGroups.js), the other ramps as they were
  else if (linearTicks && hi > lo) {
    const raw = (hi - lo) / 5, mg = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mg).find((s) => s >= raw * 0.99);
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) {
      const t = (v - lo) / (hi - lo);
      if (t > 0.06 && t < 0.94) ticks.push({ at: t, v: +v.toPrecision(12) });
    }
  }
  // #736 — the end labels in the ticks' own format (they were "1.00 | 10 100 | 10000" with a second formatter)
  const f = distinctBoundFormat([lo, ...ticks.map((t) => t.v), hi], fmt); // #5645 — 1,500 to 1,504 m read "1,500" at every mark
  return { kind: "ramp", log, min: lo, max: hi, minLabel: `${clipLo ? "≤ " : ""}${f(lo)}`, maxLabel: `${clipHi || over ? "≥ " : ""}${f(hi)}`, colors, ticks: ticks.map((t) => ({ at: t.at, label: f(t.v) })), stretched: !!(clipLo || clipHi || over) };
}

// TASKS.csv #736 — which tick labels fit under a ramp bar of `width` px between its min and max labels. A label is
// kept when its measured box (centred on the tick) keeps `gap` px from the end labels and from the last label kept;
// measure(text) -> px. The old rule guessed 6 px per character, which is right for "0" in Exo 2 but generous for
// "1", and dropped "1000" on a 1-10,000 bar although it cleared "10000".
// TASKS.csv #4010 — the min and max labels side by side under a bar of `width` px, with a gap: false when they would touch
export const endLabelsFit = (minLabel, maxLabel, width, measure, gap = 6) => measure(minLabel) + measure(maxLabel) + gap <= width;
export function rampTickLabels(ticks, minLabel, maxLabel, width, measure, gap = 3) {
  const left = measure(minLabel) + gap, right = width - measure(maxLabel) - gap;
  const kept = [];
  let lastEnd = left;
  for (const t of [...(ticks || [])].sort((a, b) => a.at - b.at)) {
    const half = measure(t.label) / 2, x = t.at * width;
    if (x - half >= lastEnd && x + half <= right) { kept.push(t); lastEnd = x + half + gap; }
  }
  return kept;
}

// TASKS.csv #5594 — which ends of a grid's colour bar leave values out (those take the end colour): the grid's own lowest and highest against the bar's.
// A grid that does not keep them is read: its source's range when block-averaged, else its cells (#5615). With nothing to read, the 2-98 % and log
// stretches are taken as clipped at both ends (#4280). A picture has no values.
const ownRanges = new WeakMap(); // #5615 — a soil grid stores no lowest / highest: its cells are read, once per grid
function gridRange(grid) {
  if (typeof grid !== "object") return [Infinity, -Infinity];
  let range = ownRanges.get(grid);
  if (!range && Array.isArray(grid.sourceRange) && grid.sourceRange.every(Number.isFinite)) range = grid.sourceRange;
  if (!range) {
    const v = typeof grid.values === "string" ? b64ToF32(grid.values) : grid.values || [];
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < v.length; i++) { const x = v[i]; if (Number.isFinite(x)) { if (x < min) min = x; if (x > max) max = x; } }
    ownRanges.set(grid, (range = [min, max]));
  }
  return range;
}
export function clippedEnds(raster, lo, hi) {
  if (!raster?.grid) return { below: false, above: false };
  const stored = [raster.gridMin, raster.gridMax];
  const [min, max] = stored.every(Number.isFinite) ? stored : gridRange(raster.grid);
  if (Number.isFinite(min) && Number.isFinite(max)) { const eps = 1e-6 * Math.max(Math.abs(lo), Math.abs(hi)); return { below: min < lo - eps, above: max > hi + eps }; }
  const clips = /^(p\d|log$)/.test(raster.colourStyle?.stretch || "p2-98");
  return { below: clips, above: clips };
}
