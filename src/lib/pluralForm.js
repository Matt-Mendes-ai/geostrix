// TASKS.csv #5779 (group 18) — which of a key's two forms a number takes: true for the plural one ("Generate {n} pages"). Arabic says "66 صفحة" but "7 صفحات": its plural is for 3 to 10
// (and 103 to 110 …), every other number takes the singular word. French has no plural for 0. Pure.
import { currentLanguage } from "./i18n.js";

export function isMany(n, lang = currentLanguage()) {
  if (lang === "ar") { const r = Math.abs(n) % 100; return r >= 3 && r <= 10; }
  return lang === "fr" ? n > 1 : n !== 1;
}
