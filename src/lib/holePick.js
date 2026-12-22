// TASKS.csv #5386 — picks from a list of collar fields or a range of coordinates, apart from lib/holeFilter.js (the typed filter, which loads at startup).
import { norm, held, termTest, collarsMatching } from "./holeFilter.js";

// TASKS.csv #2960 (review #2876, WA iron) — one 'field=value' pick from a list of collar fields (collarAttrChoices), taken whole: the grade
// card's Holes list kept 'hole type=Reverse circulation (RC)' and collarsMatching split it on the spaces, so 'hole', 'circulation' and '(RC)'
// became hole-id terms and the card read no hole ('No hole of this set has a value of Si' on 6,029 assayed RC holes). Field and value are
// compared as collarsMatching does (case, '_' for a space, every field reading the same: #2488), the value as a whole. A pick with no '='
// is a typed filter (collarsMatching).
// #5386 — a card's pick is a held value, so the holes that hold it as written answer alone; typed (the collar table's box): read as typed
export function collarsWithPick(collars, pick, typed = false) {
  const s = String(pick ?? ""), i = s.indexOf("=");
  if (i <= 0) return collarsMatching(collars, s);
  const k = norm(s.slice(0, i)), v = s.slice(i + 1);
  const of = (ok) => (collars || []).filter((c) => { const a = c?.attrs || {}; return Object.keys(a).some((x) => norm(x) === k && ok(a[x])); });
  const same = typed ? [] : of((got) => held(got) === held(v));
  return same.length ? same : of(termTest(v));
}
// The same pick written as a typed filter term (spaces as '_', as the 3D View's hole list writes it, #2488), for a box that takes typed text.
// values: the field's own, so a value that would read as another is written exact (#5386)
const termText = (s) => String(s).trim().replace(/\s+/g, "_").replace(/,/g, "，"); // #5199 — no comma left to split on
export function pickTerm(key, value, values = []) {
  const v = String(value).trim(), read = norm(termText(v));
  const twin = values.some((o) => held(o) !== held(v) && norm(termText(o)) === read);
  return `${termText(key)}=${twin ? "=" + v.replace(/[\s,%]/g, encodeURIComponent) : termText(v)}`;
}

// TASKS.csv #2536 — the holes whose collars lie in an E / N range (bounds in either order). -> { ids, width, height }
export function holesInRange(collars, { e0, e1, n0, n1 }) {
  const ea = Math.min(e0, e1), eb = Math.max(e0, e1), na = Math.min(n0, n1), nb = Math.max(n0, n1);
  const ids = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && c.x >= ea && c.x <= eb && c.y >= na && c.y <= nb).map((c) => c.hole_id);
  return { ids, width: eb - ea, height: nb - na };
}
