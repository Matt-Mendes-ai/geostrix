import { siteSpacingM } from "./siteYardstick.js"; // TASKS.csv #4293
// TASKS.csv #2779 (split from #2428) — structural trend ratios accept any size (200 : 200 : 1) without a word. A search long enough to
// reach the next drill site in every direction of the trend's plane has its intermediate axis at the drill spacing, so it is
// spacing x min / int thick across the plane. When that is less than a typical sample, a block sees only the samples within that
// distance of its own plane in each hole: one or none.

// The median sample length of interval rows ({ from, to }), from at most `cap` rows spread evenly through the list; null with none
export function medianSampleLength(rows, cap = 4000) {
  const n = (rows || []).length;
  if (!n) return null;
  const step = Math.max(1, Math.floor(n / cap)), out = [];
  for (let i = 0; i < n; i += step) { const r = rows[i], l = Number(r?.to) - Number(r?.from); if (Number.isFinite(l) && l > 0) out.push(l); }
  if (!out.length) return null;
  out.sort((a, b) => a - b);
  return out[out.length >> 1];
}

// -> { spacingM, thickM, sampleM } when the search across the plane is thinner than a typical sample, else null
export function trendThinness(ratios, spacingM, sampleM) {
  const int = Number(ratios?.int), min = Number(ratios?.min);
  if (!(spacingM > 0) || !(sampleM > 0) || !(int > 0) || !(min > 0)) return null;
  const thickM = (spacingM * min) / int;
  return thickM < sampleM ? { spacingM, thickM, sampleM } : null;
}

// TASKS.csv #4293 — the median distance from a drill site to the next, by the one pad rule (lib/siteYardstick.js; this file had a fixed 5 m pad). null with fewer than 2 sites.
export const medianSiteSpacing = (collars, padM = null) => siteSpacingM(collars, padM);

// The project's drill spacing (the median distance from a drill site to the next) and its median sample length, for trendThinness
export function trendContext(collars, assays, intervals) {
  return { spacingM: medianSiteSpacing(collars), sampleM: medianSampleLength((assays || []).length ? assays : intervals) };
}
