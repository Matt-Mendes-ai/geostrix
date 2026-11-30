// TASKS.csv #4153 (Kendal review: many element results below detection, several elements almost all, and Data QC said nothing) — one Data QC info naming the
// elements that are (almost) all below detection, with the share of all the results that are. Below detection: flagged by the lab ('<', the import's bdl list) or, unflagged,
// on the file's half-limit floor (qaqc.js fileCensoring, the rule Grade stats and Thresholds use). Pure.
import { t as tr } from "./i18n.js";
import { fileCensoring } from "./qaqc.js";

export const MOSTLY_BELOW = 0.9;

// -> [{ symbol, n, below, share }] for each element with results, in the element list's order
export function belowDetectionShares(assays, assayElements) {
  const els = (assayElements || []).filter((e) => e?.symbol), units = Object.fromEntries(els.map((e) => [e.symbol, e.unit || "ppm"]));
  const out = [];
  for (const { symbol } of els) {
    let n = 0, flagged = 0;
    for (const a of assays || []) {
      const v = a?.values?.[symbol];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      n++;
      if (a.bdl?.includes?.(symbol) || a.qualifiers?.[symbol] === "<") flagged++;
    }
    if (!n) continue;
    const floor = fileCensoring(assays, symbol, units[symbol], units).floor;
    const below = flagged + (floor?.n || 0);
    out.push({ symbol, n, below, share: below / n });
  }
  return out;
}

// -> [{ category, holeId: null, message }] (Data QC's issue shape; severity added by the caller): one line when an element is over MOSTLY_BELOW below detection
export function belowDetectionInfos(assays, assayElements) {
  const shares = belowDetectionShares(assays, assayElements), mostly = shares.filter((s) => s.share > MOSTLY_BELOW).sort((a, b) => b.share - a.share);
  if (!mostly.length) return [];
  const all = shares.reduce((t, s) => t + s.n, 0), below = shares.reduce((t, s) => t + s.below, 0);
  const pct = (x) => Math.floor(100 * x); // floor: 99.6 % is not 'all'
  const list = mostly.slice(0, 8).map((s) => `${s.symbol} ${pct(s.share)}%`).join(", ") + (mostly.length > 8 ? ", …" : "");
  return [{ category: "Assays", holeId: null, message: tr("{p}% of the assay results are below detection; over 90% for {list}.", { p: Math.round((100 * below) / all), list }) }];
}
