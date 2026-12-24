// TASKS.csv #5582 (Codex Predictive review, ML04) — a model takes a '<' result at half the lab's limit and a '>' result at the limit, as plain grades.
// That rule stays; how many results it touched is now said before the run and kept in the model's record. Counted on the results the run reads:
// the same duplicates dropped, negative lab codes and empty intervals left out. Pure: no React, no DOM.
import { groupAssayRowsByHole, valueIn } from "./geochem.js";
import { qualifierOf } from "./assayFlags.js";
import { t as tr } from "./i18n.js";

// setTo: the value the user gave the values on the floor in Grade estimation (#3788), or null
// -> { below, above, of } (+ belowSet, setTo with a setTo): results flagged '<' and '>' for the element, all its results read, and the '<' ones now at setTo
export function limitCounts(assays, symbol, unit, elementUnits, setTo = null) {
  let below = 0, above = 0, of = 0, belowSet = 0;
  for (const rows of groupAssayRowsByHole(assays || []).byHole.values()) for (const r of rows) {
    const v = valueIn(r, symbol, unit, elementUnits);
    if (v == null || !Number.isFinite(v) || v < 0) continue;
    of++;
    const q = qualifierOf(r, symbol);
    if (q === "<") { below++; if (v === setTo) belowSet++; } else if (q === ">") above++;
  }
  return { below, above, of, ...(setTo == null ? {} : { belowSet, setTo: `${setTo} ${unit}` }) };
}

// the line before the run, "" with nothing to say (the results set to a value are said by their own box)
export const limitText = (c) => {
  const half = c.below - (c.belowSet || 0);
  return [
    half ? tr("Below the lab's limit, used at half: {n}.", { n: half.toLocaleString() }) : "",
    c.above ? tr("Above the limit, used at it: {n}.", { n: c.above.toLocaleString() }) : "",
  ].filter(Boolean).join(" ");
};

// for the model's record (English, printed by every export header). Zeros are kept: they say the results were looked at
export const limitParams = (c) => ({
  resultsBelowLimit: c.below, ...(c.below ? { resultsBelowLimitUsedAt: [c.below > (c.belowSet || 0) ? "half the lab's limit" : "", c.belowSet ? `${c.setTo}, as set in the dialog (${c.belowSet} of them)` : ""].filter(Boolean).join("; ") } : {}),
  resultsAboveLimit: c.above, ...(c.above ? { resultsAboveLimitUsedAt: "the lab's limit (their true grade is higher)" } : {}),
});
