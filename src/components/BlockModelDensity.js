// TASKS.csv #5762, #5768 — which density weighed the blocks, said beside the tonnes in every tool the same way. The rule itself: lib/blockDensity.js
import { t as tr } from "../lib/i18n.js";
import { densitySpan } from "../lib/blockDensity.js";

// from: densityFrom's, densityRule's or weighedModel's (lib/blockDensity.js)
export function blockDensityText(from) {
  if (!from) return "";
  if (from.typed) return from.over ? tr("Your density, not the blocks'.") : tr("Density: {d} t/m³, typed.", { d: from.typed });
  const n = from.none > 0 ? from.none.toLocaleString() : "";
  return tr("Block densities {range}, mean {v}.", { range: densitySpan(from), v: densitySpan({ min: from.mean, max: from.mean }) }) + (n ? " " + (from.fill ? tr("{n} without one at the mean.", { n }) : tr("{n} without one left out.", { n })) : "");
}
