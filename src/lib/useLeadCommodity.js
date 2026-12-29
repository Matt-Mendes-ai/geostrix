// TASKS.csv #1523 — the project's lead commodity for a tool's opening element (see leadCommodity): from the drillhole assays when there
// are any, else the surface samples. Cached per table, so a tool opening on Lawyers (83,670 assays, ~160 ms) pays it once per data change.
import { useStore } from "./store.jsx";
import { leadCommodity } from "./preferredElement.js";
import { valueIn } from "./geochem.js";

const cache = new WeakMap(); // the rows array -> Map: the elements' units -> its lead (or null)

export function leadFor(rows, elements) {
  if (!Array.isArray(rows) || !rows.length) return null;
  // TASKS.csv #6024 — another unit for an element (ppm read as %) is another answer, though the rows are the same ones
  const units = Object.fromEntries((elements || []).map((e) => [e.symbol, e.unit])), key = JSON.stringify(units);
  let kept = cache.get(rows);
  if (!kept) cache.set(rows, (kept = new Map()));
  if (kept.has(key)) return kept.get(key);
  const lead = leadCommodity(rows, (s, sym) => valueIn(s, sym, "ppm", units));
  kept.set(key, lead);
  return lead;
}

export function useLeadCommodity() {
  const { assays = [], assayElements = [], surfaceSamples = [], surfaceElements = [] } = useStore() || {};
  return leadFor(assays, assayElements) || leadFor(surfaceSamples, surfaceElements);
}
