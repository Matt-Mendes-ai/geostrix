// TASKS.csv #4244 — the codes of the surface samples' text fields (Lith1, Lith2 ...) and the colour each has in the 'Colour by' field classes (anomalyMap: the
// 24 commonest values of a field, colours from lib/codeColour.js), so a unit polygon named 'Vm' is drawn in the colour of the rock chips 'Vm' and the Unit box can offer them.
// -> Map(code -> colour); the first field (in the field order of the sidebar's list) that holds a code gives its colour. Pure.
import { textAttrFieldGroups, FIELD_CLASS_MAX } from "./anomalyMap.js";
import { assignCodeColours } from "./codeColour.js";

const WITHOUT = new Map();
const seen = new WeakMap();
export function sampleCodeColours(samples) {
  if (!Array.isArray(samples) || !samples.length) return WITHOUT;
  if (seen.has(samples)) return seen.get(samples);
  const out = new Map();
  for (const field of textAttrFieldGroups(samples).main) {
    const counts = new Map();
    for (const s of samples) { const t = String(s?.attrs?.[field] ?? "").trim(); if (t) counts.set(t, (counts.get(t) || 0) + 1); }
    const kept = [...counts].sort((a, b) => b[1] - a[1] || (String(a[0]) < String(b[0]) ? -1 : 1)).slice(0, FIELD_CLASS_MAX).map(([v]) => v);
    const colours = assignCodeColours(kept);
    for (const v of kept) if (!out.has(v)) out.set(v, colours.get(v));
  }
  seen.set(samples, out);
  return out;
}
