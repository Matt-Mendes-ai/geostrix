// TASKS.csv #5334 — the part of metreUnits.js that only an export or a move out of feet uses: kept apart, so the start does not load it.
import { withheldWhy } from "./paneSteps.js";
export const FEET_DEPTHS = "Depths in feet too? Cancel, then import as Feet."; // for tr(): asked before a move out of feet
export const WITHHELD = "Volumes and tonnes withheld: the project CRS is not in metres"; // in export files: stays English

// TASKS.csv #5720 — why one surface's volume is withheld, for the files that would have carried it (English, as the rest of the file) | null
export function withheldLine(surface) {
  const why = withheldWhy(surface), p = surface?.params || {}, from = p.volumeWithheldFrom, c = p.samplesInside, beyond = p.farFromLogs?.beyondM ?? p.volumeWithheldBeyondM;
  if (!why) return null;
  return `Volume withheld${from ? `, as for "${from}", which it was made from` : ""}: ${why === "far" ? `most of what the search drew is ${beyond > 0 ? `over ${Math.round(beyond)} m from any logged interval` : "far from the logged intervals"}`
    : why === "one" ? "one logged hole gives no hole spacing, so no reach limit was applied"
    : why === "wall" ? "over a fifth of it is closed at its search or reach limit, not where the grades end"
    : c?.of ? `it holds only ${c.inside} of the ${c.of} sample points it was built from` : "it misses most of the sample points it was built from"}`;
}

// for the record of a block estimate or a table made inside a solid: the solid's own volume is withheld, and why | ""
export const withheldSolid = (surface) => (withheldLine(surface) || "").replace(/^Volume withheld/, "the solid's own volume is withheld");

// A surface's or run's stored settings without the volumes, tonnes, metal and ratios worked out of them: for an export from a project that is not in
// metres, and for a project moved out of one (they were counted in the old unit). Nested tables lose the same columns; the rest is untouched.
const FIGURE = /(m3|tonnes|metalu|[a-z]rockt|_t|_oz|_kg|_mlb)$|^(rockT|tonnage|containedMetal|stripRatio|strip_ratio|npv|revenue|cost|yearsToMine|((undiscounted|total|level)?margin))$/i;
const NOT_FIGURE = /(t_?m3|perM3)$/i; // a density, t/m3
export function withoutFigures(v, depth = 0) {
  if (Array.isArray(v)) return depth > 6 ? v : v.map((x) => withoutFigures(x, depth + 1));
  if (!v || typeof v !== "object" || ArrayBuffer.isView(v) || depth > 6) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!(FIGURE.test(k) && !NOT_FIGURE.test(k) && typeof x !== "string")) out[k] = withoutFigures(x, depth + 1);
  return out;
}
