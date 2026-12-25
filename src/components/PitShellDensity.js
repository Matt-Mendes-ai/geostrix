// TASKS.csv #5768 — the line under a pit's result, a nested pit's and a pit design's: which density weighed the blocks (the rule: lib/blockDensity.js, #5762)
import { createElement } from "react";
import { t as tr } from "../lib/i18n.js";
import { densityUsedText } from "./densityUsedText.js";
import { blockDensityText } from "./BlockModelDensity.js";

const own = (from) => !!from && (!from.typed || !!from.over); // the blocks have densities of their own
// coded: the densities by code (null: none); from: lib/densityByCode.js modelWithCodeDensity's, for the blocks no code gave a density to
export function pitDensityText(coded, from) {
  const kept = from && !from.typed, waste = kept && from.waste ? tr("Waste: {d} t/m³, typed.", { d: from.waste }) : "";
  return [coded ? densityUsedText(coded, kept) : "", coded && !own(from) ? "" : blockDensityText(from), waste].filter(Boolean).join(" ");
}

// shown with the result when the blocks have their own density, taken or not, else in Details
export function PitDensity({ res, style, inDetails = false }) {
  const text = own(res.densityFrom) !== inDetails ? pitDensityText(res.densityUsed, res.densityFrom) : "";
  return text ? createElement("div", { style, "data-density-from": "" }, text) : null;
}
