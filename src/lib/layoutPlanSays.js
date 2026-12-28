// TASKS.csv #5939 — what Layout's Plan map draws, as its button and the start card say it: the holes checked in StrixViewer, and every planned hole.
// -> { title, note } (translated); note: the count under the card's picture, null when every hole is drawn
import { t as tr } from "./i18n.js";
import { hiddenIn } from "./holeVisibilityShare.js";

export function planMapSays(collars, vis, planned) {
  const m = (collars || []).length, hidden = hiddenIn(collars, vis), n = { n: (m - hidden).toLocaleString(), m: m.toLocaleString() };
  if (!hidden) return { title: tr("A new page with a drill plan of every hole at a round scale, plus key, north arrow, scale bar, title and data credit."), note: null };
  return { note: tr("{n} of {m} holes", n), title: (planned || []).length
    ? tr("A new page with a drill plan of the {n} of {m} holes checked in StrixViewer and every planned hole.", n)
    : tr("A new page with a drill plan of the {n} of {m} holes checked in StrixViewer.", n) };
}
