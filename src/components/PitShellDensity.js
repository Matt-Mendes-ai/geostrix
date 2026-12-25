// TASKS.csv #5768 — the line under a pit's result, a nested pit's and a pit design's: which density weighed the blocks. The one kept with a block wins over the typed one, and nothing said so
import { createElement } from "react";
import { t as tr } from "../lib/i18n.js";
import { densityUsedText } from "./densityUsedText.js";

// coded: the densities by code (null: none); from: lib/densityByCode.js densitySource, the blocks no code gave a density to
export function pitDensityText(coded, from) {
  const own = from?.kept > 0, range = own ? [from.lo, from.hi].map((v) => String(+v.toPrecision(3))).filter((v, i, a) => a.indexOf(v) === i).join("–") : "";
  const said = !from || (coded && !own) ? "" : !own ? tr("Density: {d} t/m³, typed.", { d: from.typed })
    : from.kept === from.of ? tr("Density: {range} t/m³, kept with the blocks; typed outside them.", { range })
    : tr("Density: {range} t/m³, kept with {n} of {m} blocks; typed for the rest.", { range, n: from.kept.toLocaleString(), m: from.of.toLocaleString() });
  return [coded ? densityUsedText(coded, own) : "", said].filter(Boolean).join(" ");
}

// shown with the result when the blocks' own density stood in for the typed one, else in Details
export function PitDensity({ res, style, inDetails = false }) {
  const text = (res.densityFrom?.kept > 0) !== inDetails ? pitDensityText(res.densityUsed, res.densityFrom) : "";
  return text ? createElement("div", { style, "data-density-from": "" }, text) : null;
}
