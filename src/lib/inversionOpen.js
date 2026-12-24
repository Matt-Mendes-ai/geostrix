// TASKS.csv #5601 (Fable review 2, geophysics no 4) — an inverted model opened as a closed box with the body hidden inside it. It opens
// with its anomalous part only: the cells past 30 % of the model's 99.5th percentile (or, where the negative side is the stronger one,
// past 30 % of its 0.5th). It is the model's own Min / Max cut-off, so Reset draws every block; shownFrom / shownTo say it was opened
// like this, so the legend prints it and the planned-hole checks do not take it for a target range (lib/targetModel.js).
import { percentile } from "./arrayStats.js";

export const OPEN_SHARE = 0.3;

export function openAnomaly(values) {
  const up = percentile(values, 0.995), down = percentile(values, 0.005);
  const negative = -down > up, cut = OPEN_SHARE * (negative ? down : up);
  if (!(negative ? cut < 0 : cut > 0)) return {};
  let n = 0;
  for (const v of values) if (negative ? v <= cut : v >= cut) n++;
  if (!n || n === values.length) return {};
  return negative ? { rangeMax: cut, shownTo: cut } : { threshold: cut, shownFrom: cut };
}
