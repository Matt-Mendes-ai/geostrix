// TASKS.csv #4293 (the Kendal review's root 1: five holes on three pads gave 250 m cells, a 1.5 km collar reach, a 5.5 km2 grid, 'interpolated' support; each caller was
// fixed on its own: #4204, #4213, #4265, #4171) — ONE way to ask 'how far apart is the drilling?', so that every default taken from the spacing reads the same number.
// Drill SITES, not holes: collars within the pad rule's distance (holeSpacing.padRuleM: a tenth of the nearest-collar distance, 3 to 25 m) are one pad, so a fan from
// one pad or a pair of collars a few metres apart counts once. Before this, eight functions measured it with a pad of 2 m, 5 m or none.
// siteYardstick(collars[, padM]) -> { sites, spacingM (the median distance from a site to the next), nearestM, farthestM, padM, sparse } | null (fewer than 2 sites).
// sparse: fewer than SPARSE_SITES sites, where a default taken from the spacing is a few values spread, not a grid.
// reachM(yard, { mult, floorM, ceilM, sparseCeilM }) -> the distance a rule takes from it, metres: mult x spacing between the floor and the ceiling (the lower
// sparseCeilM when sparse); null with no yardstick.
// Not for what is drawn: the dots and symbols of the maps (planDots.collarSpacing, surfaceSymbols.medianSpacing) size themselves from the points on the sheet, and the
// section window's default buffer keeps drillSpacing.drillSiteSpacing's 2 m pad (its 25 m grid case, #2517, relies on it).
import { holeSpacingSummary } from "./holeSpacing.js";
import { pathsInDegrees } from "./desurvey.js";

export const SPARSE_SITES = 5;
const memo = new WeakMap(); // per collars array (the store's arrays are replaced, never mutated): the panes remount on every open

export function siteYardstick(collars, padM = null) {
  if (pathsInDegrees()) return null; // TASKS.csv #5623 — before the memo: the same collars array can be relabelled
  const auto = !(padM > 0) && Array.isArray(collars);
  if (auto && memo.has(collars)) return memo.get(collars);
  const s = holeSpacingSummary(collars, padM);
  const out = s ? { sites: s.sites, spacingM: s.medianM, nearestM: s.nearestM, farthestM: s.farthestM, padM: s.padM, sparse: s.sites < SPARSE_SITES } : null;
  if (auto) memo.set(collars, out);
  return out;
}

// the median spacing alone, metres | null
export const siteSpacingM = (collars, padM = null) => siteYardstick(collars, padM)?.spacingM ?? null;

export function reachM(yard, { mult = 1, floorM = 0, ceilM = Infinity, sparseCeilM = Infinity } = {}) {
  if (!(yard?.spacingM > 0)) return null;
  const ceil = yard.sparse ? Math.min(ceilM, sparseCeilM) : ceilM;
  return Math.max(floorM, Math.min(ceil, mult * yard.spacingM));
}
