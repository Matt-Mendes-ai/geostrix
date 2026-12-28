// TASKS.csv #5931 — the samples a Geochem diagram draws: one set for "n of m plotted", the '<' count beside it, the rock key and the exported
// figure's sentence (the '<' count ran over every sample of the source: 6,740 beside n = 814). Pure: no React.
import { reeProfile } from "./geochemDiagrams.js";

// TASKS.csv #3231 (#2925 (3), review #2876) — 'n of m samples plotted' counted the points drawn outside a fixed diagram's axes: a projected point
// is plotted when it is inside them (the same test the circles use); a fitted range (dynamicRange) or a ternary holds every point
export const onAxes = (d, p) => !p || d.ternary || d.dynamicRange || !d.xRange || !d.yRange || !(p.x < d.xRange[0] || p.x > d.xRange[1] || p.y < d.yRange[0] || p.y > d.yRange[1]);

// a spider: any element with a value to draw; every other diagram: a point, inside the axes
export const drawnSamples = (rows, diagram, units) => (rows || []).filter(diagram.spider
  ? (a) => reeProfile(a, units, diagram.order, diagram.norm).some((p) => p.value != null)
  : (a) => { const p = diagram.project(a, units); return !!p && onAxes(diagram, p); });

// the samples xyStats' n counts: both values, on a log axis above 0, and X at least xMin when one is typed (the points under it stay drawn)
export const countedSamples = (rows, diagram, units, xMin = null) => (rows || []).filter((a) => { const p = diagram.project(a, units); return !!p && (xMin == null || p.x >= xMin); });

// TASKS.csv #5933 — the rock key beside the scatter counted every sample of the source (HAQCS 4,103 beside 814 points). -> [[code, n or null]], most samples
// first and the uncoded ones last: n = the samples on the plot, so the numbers add up to it; null for a rock the key hides, which keeps its
// place (rows: the drawn samples with no rock hidden) and can be turned on again. codes: every rock of the source, one with no point stays at 0
export function rockKeyCounts(codes, rows, codeOf, filter, last) {
  const by = new Map(codes.map((c) => [c, 0]));
  for (const r of rows || []) { const c = codeOf(r) ?? last; by.set(c, (by.get(c) || 0) + 1); }
  return [...by].sort((a, b) => (a[0] === last) - (b[0] === last) || b[1] - a[1]).map(([c, n]) => [c, filter && !filter.has(c) ? null : n]);
}
