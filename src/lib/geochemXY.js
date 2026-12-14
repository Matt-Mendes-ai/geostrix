// TASKS.csv #1678 (review #1645, Copley) — a SWIR white-mica wavelength, an oxidation index or a mag-susc reading could not be plotted
// against an element: every Geochem diagram is a fixed classification. The X-Y scatter takes any two axes: an assay element, or a
// numeric downhole log / custom-layer field (numericSources.js), read for each sample at its mid-depth from the interval of the same
// hole that covers it (a depth-only reading stands for its own short support, as sourceAssays gives it). Pure.
import { valueIn, convertUnit } from "./geochem.js"; // convertUnit: #3219
import { sourceAssays } from "./numericSources.js";
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3749
import { correlate } from "./correlation.js"; // TASKS.csv #2353
import { median } from "./arrayStats.js"; // TASKS.csv #3577 — the shared median
import { ternaryXY } from "./geochemDiagrams.js"; // TASKS.csv #3051

// TASKS.csv #4920 — the deepest end among a hole's rows up to each one (rows sorted by from). It never decreases, so a long interval above
// short ones stays findable: nothing at or above a row can reach a depth that row's entry does not
const reachOf = (list) => { const out = new Float64Array(list.length); let max = -Infinity; for (let i = 0; i < list.length; i++) { if (list[i].to > max) max = list[i].to; out[i] = max; } return out; };

// intervals [{ hole_id, from, to, values: { [symbol]: v } }] -> (sample) => the value at the sample's mid-depth, or null
export function depthLookup(intervals, symbol) {
  const byHole = new Map();
  for (const r of intervals || []) (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push(r);
  const reach = new Map();
  for (const [hole, list] of byHole) reach.set(hole, reachOf(list.sort((a, b) => a.from - b.from)));
  return (s) => {
    const list = byHole.get(s?.hole_id);
    const from = Number(s?.from), to = Number(s?.to);
    if (!list || !Number.isFinite(from)) return null;
    const mid = Number.isFinite(to) && to > from ? (from + to) / 2 : from;
    let lo = 0, hi = list.length - 1, at = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].from <= mid) { at = m; lo = m + 1; } else hi = m - 1; } // the last interval starting at or above mid
    const max = reach.get(s.hole_id);
    for (let i = at; i >= 0 && max[i] >= mid; i--) { const r = list[i]; if (r.from <= mid && mid <= r.to) { const v = r.values?.[symbol]; return Number.isFinite(v) ? v : null; } }
    return null;
  };
}

// TASKS.csv #2353 (review #2325, WA uranium) — a log against a sample is the log's length-weighted mean over the sample's own interval (the
// mid-depth 0.5 m bin differed from the interval mean by more than 25 % on 9.8 % of the 2-4 m aircore composites); a sample with no interval
// (a point) reads at its depth, as before. -> (sample) => the mean, or null when no log row overlaps it
export function intervalLookup(intervals, symbol) {
  const byHole = new Map();
  for (const r of intervals || []) if (Number.isFinite(r.values?.[symbol])) (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push(r);
  const reach = new Map();
  for (const [hole, list] of byHole) reach.set(hole, reachOf(list.sort((a, b) => a.from - b.from)));
  const atDepth = depthLookup(intervals, symbol);
  return (s) => {
    const from = Number(s?.from), to = Number(s?.to);
    if (!(Number.isFinite(from) && Number.isFinite(to) && to > from)) return atDepth(s);
    const list = byHole.get(s?.hole_id);
    if (!list) return null;
    let lo = 0, hi = list.length - 1, start = list.length;
    const max = reach.get(s.hole_id);
    while (lo <= hi) { const m = (lo + hi) >> 1; if (max[m] > from) { start = m; hi = m - 1; } else lo = m + 1; } // the first row a row ending below the top can be (#4920)
    let sw = 0, sv = 0;
    for (let i = start; i < list.length && list[i].from < to; i++) {
      const r = list[i], ov = Math.min(r.to, to) - Math.max(r.from, from);
      if (ov > 0) { sw += ov; sv += ov * r.values[symbol]; }
    }
    return sw > 0 ? sv / sw : atDepth(s);
  };
}

// an axis choice -> { label, value(sample, units) }. choice: { kind: "element", symbol, unit } | a numericSourceChoices entry
export function axisOf(choice, ctx) {
  if (!choice) return null;
  if (choice.kind === "element") return { label: choice.unit ? `${choice.symbol} (${gradeUnitLabel(choice.symbol, choice.unit)})` : choice.symbol, /* TASKS.csv #3749 — g/t on the axis title and the key; .unit below stays the plain unit the ratio factor reads */ element: true, unit: choice.unit || "", value: (s, u) => valueIn(s, choice.symbol, choice.unit || undefined, u) }; // element / unit: #2203
  const { assays } = sourceAssays(choice, ctx);
  const at = intervalLookup(assays, choice.symbol); // #2353 — averaged over the sample's interval
  return { label: choice.unit && choice.unit !== "as logged" ? `${choice.label} (${choice.unitLabel || choice.unit})` : choice.label, unit: choice.unit || "", value: (s) => at(s) }; // unit: #2203
}

// The scatter as a diagram GeochemPlot draws: its ranges fitted to the samples' values (a log axis when they are all positive and
// span two decades or more), so a 2,190-2,215 nm wavelength is not drawn against an axis anchored at 0.
// opts.oneToOne (#2353): a 1:1 line across the range both axes share
export function xyDiagram(xAxis, yAxis, samples, units, opts = {}) {
  if (!xAxis || !yAxis) return null;
  const xs = [], ys = [];
  for (const s of samples || []) { const x = xAxis.value(s, units), y = yAxis.value(s, units); if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); } }
  // TASKS.csv #2203 (review #2174) — a grade axis started at a -0.0217 g/t tick and an RQD axis ran past 100 %: a linear axis of values that
  // are never negative stops at 0, a percentage at 100; an element whose positive values span a decade or more is drawn on a log axis
  // TASKS.csv #3585 — scale: 'auto' (the rule above), 'log' or 'linear' per axis. 'log' draws only the positive values (zeros and negatives are not on a log axis
  // and are left off, as the auto log axis already leaves them); 'linear' keeps a decade-wide grade axis linear.
  const fit = (v, axis, scale = "auto") => {
    if (!v.length) return { range: [0, 1], log: false };
    let lo = Infinity, hi = -Infinity; for (const a of v) { if (a < lo) lo = a; if (a > hi) hi = a; }
    let log = lo > 0 && hi / lo >= (axis?.element ? 10 : 100);
    if (scale === "linear") log = false;
    else if (scale === "log") {
      let plo = Infinity, phi = -Infinity; for (const a of v) if (a > 0) { if (a < plo) plo = a; if (a > phi) phi = a; }
      if (plo === Infinity) return { range: [0, 1], log: false };
      return { range: [plo / 1.15, phi * 1.15 > plo / 1.15 ? phi * 1.15 : plo * 2], log: true };
    }
    if (log) return { range: [lo / 1.15, hi * 1.15], log };
    const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.1 || 1;
    const pct = /^%|^pct$|percent/i.test(String(axis?.unit || "").trim()) || /%\)$/.test(String(axis?.label || ""));
    return { range: [lo >= 0 ? Math.max(0, lo - pad) : lo - pad, pct && hi <= 100 ? Math.min(100, hi + pad) : hi + pad], log };
  };
  const fx = fit(xs, xAxis, opts.scaleX), fy = fit(ys, yAxis, opts.scaleY);
  return {
    id: "xy", label: "X–Y scatter (choose the axes)", requires: [],
    caption: "Any two axes: assay elements, or a downhole log / custom-layer field averaged over each sample's interval in the same hole (length-weighted).",
    xLabel: xAxis.label, yLabel: yAxis.label, logX: fx.log, logY: fy.log, xRange: fx.range, yRange: fy.range,
    // #3219 — at equal concentration when the two axes are stored in different units (y = x / k in the stored numbers)
    ...(opts.oneToOne ? (() => { const k = ratioFactor(xAxis, yAxis), lo = Math.max(fx.range[0], fy.range[0] * k), hi = Math.min(fx.range[1], fy.range[1] * k); return hi > lo ? { tieLines: [{ from: [lo, lo / k], to: [hi, hi / k], label: k === 1 ? "1:1" : "1:1 (equal ppm)" }] } : {}; })() : {}),
    project: (s, u) => { const x = xAxis.value(s, u), y = yAxis.value(s, u); return Number.isFinite(x) && Number.isFinite(y) && (!fx.log || x > 0) && (!fy.log || y > 0) ? { x, y } : null; },
  };
}

// TASKS.csv #3051 (#2911's second ask) — a ternary of three corners the user chooses, beside the X-Y scatter: assay elements (each in its own
// stored unit, said in the corner) or a downhole log / custom field, each times a factor (Ti/100, Y×3 as Pearce & Cann scale theirs), a
// sample's three values as shares of their sum. A sample without all three, or with a negative one, is not plotted. axes: axisOf's three
export const TERNARY_LABEL = "Ternary (choose the corners)";
export const TERNARY_CAPTION = "Any three corners: assay elements in their own units, or a downhole log / custom-layer field averaged over each sample's interval, each times its factor; each sample is placed by its three values' shares of their sum.";
export function ternaryDiagram(axes, factors = [1, 1, 1]) {
  if (!axes || axes.length !== 3 || axes.some((a) => !a)) return null;
  const k = [0, 1, 2].map((i) => { const f = Number(factors?.[i]); return Number.isFinite(f) && f > 0 ? f : 1; });
  const name = (a, f) => (f === 1 ? a.label : f < 1 ? `${a.label}/${+(1 / f).toPrecision(3)}` : `${a.label}×${+f.toPrecision(3)}`);
  return {
    id: "ternary", label: TERNARY_LABEL, caption: TERNARY_CAPTION, requires: [], ternary: true, noFields: true,
    corners: axes.map((a, i) => name(a, k[i])),
    project: (s, u) => {
      const v = axes.map((a, i) => { const x = a.value(s, u); return Number.isFinite(x) && x >= 0 ? x * k[i] : NaN; });
      if (v.some((x) => Number.isNaN(x))) return null;
      const t = v[0] + v[1] + v[2];
      return t > 0 ? ternaryXY(v[0] / t, v[1] / t, v[2] / t) : null;
    },
  };
}

// TASKS.csv #2353 — one line of numbers under an X-Y plot, over the samples with X >= xMin (when given): n, Spearman's r, the median of Y / X
// and the length-weighted ratio sum(Y x length) / sum(X x length) (the metal ratio of a gamma log against its assays). Ratios over X > 0.
// TASKS.csv #3219 (review #3195, Galore Creek) — Y / X of two elements stored in different units (soluble Cu in %, total Cu in ppm) was taken
// on the raw numbers: 'median Y / X 0.0000133' for 0.133. Two element axes in plain concentration units are compared in ppm: -> the factor
// that turns a Y / X on the stored numbers into one in ppm / ppm (1 when the units agree or either axis is not a plain concentration)
const PLAIN = new Set(["%", "ppm", "ppb", "g/t"]);
export function ratioFactor(xAxis, yAxis) {
  const ux = String(xAxis?.unit || ""), uy = String(yAxis?.unit || "");
  if (!xAxis?.element || !yAxis?.element || !PLAIN.has(ux) || !PLAIN.has(uy) || ux === uy) return 1;
  const fx = convertUnit(1, ux, "ppm"), fy = convertUnit(1, uy, "ppm");
  return Number.isFinite(fx) && Number.isFinite(fy) && fx > 0 ? fy / fx : 1;
}
// TASKS.csv #3577 (Fireweed / Macpass rehearsal) — Y / X means something for two concentrations (Zn against Pb), not for a density over a grade ('median Y / X 17.7'):
// a ratio is printed only when both axes are elements in plain concentration units
export const ratioMeaningful = (xAxis, yAxis) => !!(xAxis?.element && yAxis?.element && PLAIN.has(String(xAxis.unit || "")) && PLAIN.has(String(yAxis.unit || "")));
// least squares of y on x: -> { slope, intercept, r2, n } or null with fewer than 3 points or no spread in x
export function fitLine(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
  const mx = sx / n, my = sy / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  if (!(sxx > 0)) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 1, n };
}
// logX / logY (TASKS.csv #4918): the plot's own scales — a sample a log axis cannot draw is not in the line either
export function xyStats(xAxis, yAxis, samples, units, { xMin = null, logX = false, logY = false } = {}) {
  const xs = [], ys = [], ratios = [];
  let sx = 0, sy = 0;
  const k = ratioFactor(xAxis, yAxis); // #3219
  for (const s of samples || []) {
    const x = xAxis?.value(s, units), y = yAxis?.value(s, units);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (xMin != null && !(x >= xMin)) || (logX && !(x > 0)) || (logY && !(y > 0))) continue; // log: #4918
    xs.push(x); ys.push(y);
    if (x > 0) {
      ratios.push((y / x) * k);
      const len = Number(s.to) - Number(s.from), w = Number.isFinite(len) && len > 0 ? len : 1;
      sx += x * w; sy += y * w;
    }
  }
  const ratioOk = ratioMeaningful(xAxis, yAxis);
  return { n: xs.length, ratioOk, medianY: median(ys), meanY: xs.length ? ys.reduce((t, v) => t + v, 0) / xs.length : NaN, fit: fitLine(xs, ys), r: xs.length >= 3 ? correlate(xs, ys, "spearman").r : NaN, medianRatio: median(ratios), /* #4919 */ weightedRatio: sx > 0 ? (sy / sx) * k : NaN, inPpm: k !== 1 };
}

// TASKS.csv #2719 — the elements with no numeric value in these samples (a pXRF-only element when the lab results are shown, or the
// reverse): the X / Y lists mark them. One pass over the samples; stops looking for an element once it has a value. -> Set of symbols
export function elementsWithoutValues(samples, symbols) {
  const left = new Set(symbols || []);
  for (const s of samples || []) {
    if (!left.size) break;
    const v = s?.values;
    if (!v) continue;
    for (const sym of left) if (v[sym] != null && v[sym] !== "" && Number.isFinite(Number(v[sym]))) left.delete(sym);
  }
  return left;
}
