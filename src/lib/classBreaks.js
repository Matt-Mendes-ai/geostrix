// TASKS.csv #4846 (a user's problem report: "i want to edit the legend according to me") — class breaks a geologist types, shared by the
// surface samples' Custom classes (anomalyMap.js) and a raster's typed classes (rasterColour.js). Pure.

// a value rounded to two significant figures (37.4 -> 37, 1,234 -> 1,200, 0.0456 -> 0.046): a starting break a person would type
export function niceBreak(v) {
  if (!Number.isFinite(v) || v === 0) return 0;
  const p = 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1);
  return +(Math.round(v / p) * p).toPrecision(12);
}

// the breaks to start from: the 50th, 75th, 90th, 95th and 98th percentiles of the values, rounded, distinct, inside the data's range
export const START_CUTS = [0.5, 0.75, 0.9, 0.95, 0.98];
export function startBreaks(values) {
  const s = (values || []).filter(Number.isFinite).sort((a, b) => a - b);
  if (s.length < 2) return [];
  const at = (p) => { const x = p * (s.length - 1), i = Math.floor(x), f = x - i; return i + 1 < s.length ? s[i] + f * (s[i + 1] - s[i]) : s[i]; };
  return [...new Set(START_CUTS.map((p) => niceBreak(at(p))))].filter((b) => b > s[0] && b <= s[s.length - 1]).sort((a, b) => a - b);
}

// the class of a value: 0 below the first break, k at or above the k-th (a break value goes to the class above it, as the percentile classes do)
export function classOfValue(v, breaks) {
  let k = 0;
  while (k < breaks.length && v >= breaks[k]) k++;
  return k;
}

const fmtBreak = (v) => v.toLocaleString(undefined, { maximumSignificantDigits: 6 });
// the label of each class: '< 50', '50–100', '≥ 500' (with the unit when given)
export function breakLabels(breaks, unit = "") {
  const u = unit ? ` ${unit}` : "";
  if (!breaks.length) return [`all${u ? ` (${unit})` : ""}`];
  return Array.from({ length: breaks.length + 1 }, (_, i) => (i === 0 ? `< ${fmtBreak(breaks[0])}${u}` : i === breaks.length ? `≥ ${fmtBreak(breaks[i - 1])}${u}` : `${fmtBreak(breaks[i - 1])}–${fmtBreak(breaks[i])}${u}`));
}

// a class colour the user picked, if it is one: '#rrggbb'
export const isHexColour = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
// n class colours: the user's where set, else the default for that place (defaults(n) gives n colours, low to high)
export function classColours(n, picked, defaults) {
  const base = defaults(n);
  return base.map((c, i) => (isHexColour(picked?.[i]) ? picked[i] : c));
}
