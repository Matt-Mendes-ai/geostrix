// TASKS.csv #5334 — the part of metreUnits.js that only an export or a move out of feet uses: kept apart, so the start does not load it.
export const FEET_DEPTHS = "Depths in feet too? Cancel, then import as Feet."; // for tr(): asked before a move out of feet
export const WITHHELD = "Volumes and tonnes withheld: the project CRS is not in metres"; // in export files: stays English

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
