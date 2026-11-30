// TASKS.csv #4215 — the one sentence the Grade shell says about a cut-off at or below the lab's detection limit (the pane's hint and the run's notice)
import { t as tr } from "./i18n.js";

// below: { share, dl } (floorShare.js belowDetection); unit: the label to print
export const belowCutoffText = (symbol, below, cutoff, unit) =>
  tr("{pct}% of the {symbol} results are below detection (limit {dl} {unit}): a cut-off of {cutoff} {unit} is at or below that limit, so it is not a grade. Choose another element, or type a cut-off above the limit.", { pct: Math.round(below.share * 100), symbol, dl: below.dl, unit: unit || "", cutoff });
