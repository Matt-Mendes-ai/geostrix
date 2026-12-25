// TASKS.csv #5677 — a mineral log's length as one bar, 100 % wide: each mineral's share in its colour, Other minerals grey, No mineral white. Pure.
import { customCodeColour } from "../customColour.js";
import { rowsRefOf } from "../tableFields.js";
import { someWhere } from "../layerColumns.js";
import { mineralNames, fieldFor, OTHER, NO_MINERAL } from "./names.js";

// the layer's minerals with their colours, those of every other view (customCodeColour, #5775); Other minerals and No mineral last, where some length has them
export function stackFields(layer) {
  const rows = rowsRefOf(layer) || [];
  const last = [OTHER, NO_MINERAL].filter((n) => someWhere(rows, fieldFor(n), (v) => Number(v) > 0)); // the key names only what some length has
  return [...mineralNames(rows), ...last].map((name) => ({ name, color: customCodeColour(layer, "value", name) }));
}
// a row as pieces of the bar, left to right: [{ name, color, pct, x, w }], x and w as fractions of it. A hole added later may have fewer minerals.
export function stackParts(row, fields, unit) {
  const has = fields.map((f) => ({ ...f, pct: Number(row[f.name + unit]) || 0 })).filter((f) => f.pct > 0), sum = has.reduce((s, f) => s + f.pct, 0);
  let x = 0;
  return has.map((f) => { const p = { ...f, x, w: f.pct / sum }; x += p.w; return p; });
}
// what a length says on hover; word: Other minerals and No mineral in the interface language
export const stackText = (row, parts, word = (s) => s) => [`${row.from}–${row.to} m`, ...[...parts].sort((a, b) => b.pct - a.pct).map((p) => `${word(p.name)} ${p.pct} %`)].join("\n");
