// TASKS.csv #5217 B4 — the next steps of a modelling run's messages that depend on the run's settings: said only where the user can really take them.
// Imported by the lazy run chunks only (modellingRuns.js).
import { notice } from "../../lib/notices.js";
import { t as tr } from "../../lib/i18n.js";

// The share of a halo or unit body far from the logs. With Search (m) at or below the distance named, no node farther than it is estimated (a node
// needs a sample within the search; under a geology trend the search ellipsoid's longest axis is Search (m), so this holds there too). Not said when
// the run would raise such a search (it takes at least 1.5 cells).
export function spacingStep(distM, cellM) {
  const d = Math.floor(distM);
  const note = d > 0 && 1.5 * cellM <= d ? tr("Set Search (m) to {d} or less to leave that part out.", { d }) : "";
  return note;
}

// Grade-shell composites on blocks never estimated. An envelope's search is its own: Search (m) and Min holes do not reach it
export function unestimatedStep({ minHoles, searchM, envelope }) {
  if (envelope) return "";
  if (minHoles > 1) {
    const note = searchM > 0 ? tr("Min holes 1 or a wider search may take more of them in.") : tr("Min holes 1 may take more of them in.");
    return note;
  }
  const note = searchM > 0 ? tr("A wider search may take more of them in.") : "";
  return note;
}

// A shell holding NONE of the composites at its cut-off is an error, which stays on screen: it was a grey note while a partial miss was an error
export function noneInsideNotice(vars) {
  return { ...notice((vars.minHoles > 1 ? "\"{label}\" contains NONE of the {above} composite(s) at/above {cutoff} {unit}: with Min holes {minHoles} the blocks around them had too few holes and were not estimated, so the shell closed where {minHoles} holes converge, away from the samples. Its volume is not the mineralization. Run with Min holes 1 (its blocks are flagged as informed by one hole) or a wider search to see where the grade was drilled."
    : "\"{label}\" contains NONE of the {above} composite(s) at/above {cutoff} {unit}: no block around them was estimated (the search radius), so the shell is not where the grade was drilled."), vars), level: "error" };
}
