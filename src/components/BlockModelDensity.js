// TASKS.csv #5762, #5768 — which density weighed the blocks, said beside the tonnes in every tool the same way. The rule itself: lib/blockDensity.js
import { t as tr } from "../lib/i18n.js";
import { densitySpan } from "../lib/blockDensity.js";

// from: densityRule's or weighedModel's. "" when one density was typed for blocks that have none of their own: the tool says that one itself
export function blockDensityText(from) {
  if (!from) return "";
  if (from.typed) return from.over ? tr("Your density, not the blocks'.") : "";
  const n = from.none > 0 ? from.none.toLocaleString() : "";
  return tr("Block densities {range}, mean {v}.", { range: densitySpan(from), v: densitySpan({ min: from.mean, max: from.mean }) }) + (n ? " " + (from.fill ? tr("{n} without one at the mean.", { n }) : tr("{n} without one left out.", { n })) : "");
}
