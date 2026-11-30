// TASKS.csv #4215 — the one sentence the Grade shell says about a cut-off at or below the lab's detection limit (the pane's hint and the run's notice)
import { t as tr } from "./i18n.js";

// below: { share, dl } (floorShare.js belowDetection); unit: the label to print
export const belowCutoffText = (symbol, below, unit) =>
  tr("{pct}% of {symbol} results are below detection ({dl} {unit}): this cut-off is not a grade.", { pct: Math.round(below.share * 100), symbol, dl: below.dl, unit: unit || "" });
