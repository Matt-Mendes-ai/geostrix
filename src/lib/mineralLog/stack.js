// TASKS.csv #5677 — a mineral log's length as one bar, 100 % wide: each mineral's share in its colour, Other minerals grey, No mineral white. Pure.
import { CATEGORICAL_SAFE_COLORS } from "../layers.js";
import { customCodeColour } from "../customColour.js";
import { mineralFields, nameOfField, fieldFor, OTHER, NO_MINERAL } from "./average.js";

// the layer's minerals with their colours: a mineral that leads some length has the colour the 3D View gives it, the others what is left of the palette
export function stackFields(layer) {
  const rows = layer?.rows || [], fields = new Set(), lead = new Set();
  for (const r of rows) { for (const f of mineralFields(r)) fields.add(f); lead.add(r.value); }
  const names = [...fields].map(nameOfField).filter((n) => n !== OTHER && n !== NO_MINERAL);
  const own = new Map(names.filter((n) => lead.has(n)).map((n) => [n, customCodeColour(layer, "value", n)]));
  const free = CATEGORICAL_SAFE_COLORS.filter((c) => ![...own.values()].includes(c));
  names.filter((n) => !lead.has(n)).sort().forEach((n, i) => own.set(n, free.length ? free[i % free.length] : "#8a8f98"));
  const some = ({ name }) => rows.some((r) => Number(r[fieldFor(name)]) > 0); // the key names only what some length has
  return [...names.map((name) => ({ name, color: own.get(name) })), ...[{ name: OTHER, color: "#c4c9d1" }, { name: NO_MINERAL, color: "#ffffff" }].filter(some)];
}
// a row as pieces of the bar, left to right: [{ name, color, pct, x, w }], x and w as fractions of it. A hole added later may have fewer minerals.
export function stackParts(row, fields, unit) {
  const has = fields.map((f) => ({ ...f, pct: Number(row[f.name + unit]) || 0 })).filter((f) => f.pct > 0), sum = has.reduce((s, f) => s + f.pct, 0);
  let x = 0;
  return has.map((f) => { const p = { ...f, x, w: f.pct / sum }; x += p.w; return p; });
}
// what a length says on hover; word: Other minerals and No mineral in the interface language
export const stackText = (row, parts, word = (s) => s) => [`${row.from}–${row.to} m`, ...[...parts].sort((a, b) => b.pct - a.pct).map((p) => `${word(p.name)} ${p.pct} %`)].join("\n");
