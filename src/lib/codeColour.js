// TASKS.csv #4244 (Kendal review) — one rock code, one colour wherever it is drawn: 'Vm' was blue on the rock chips (by rank in the Field classes), orange on the
// same points as a map layer (by first sight) and sky blue as a drawn polygon (by order drawn). A code now takes its colour from the code itself: a stable
// hash picks its place in the one categorical palette, and a code that finds the place taken in THIS set moves on to the next free one (the set is sorted, so the
// answer does not depend on the order the values arrive in). Pure.
// a categorical palette (colour-blind friendlier than a hash), reused across fields: anomalyMap re-exports it
export const CATEGORY_COLORS = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac", "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf", "#393b79", "#637939", "#8c6d31", "#843c39"];

const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const norm = (v) => String(v ?? "").trim();

// values: the codes of one set -> Map(code -> colour)
export function assignCodeColours(values, palette = CATEGORY_COLORS) {
  const codes = [...new Set((values || []).map(norm).filter(Boolean))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const taken = new Set(), out = new Map();
  for (const c of codes) {
    let i = fnv(c) % palette.length, k = 0;
    while (taken.has(i) && k++ < palette.length) i = (i + 1) % palette.length;
    taken.add(i); out.set(c, palette[i]);
  }
  return out;
}
export const codeColour = (value, values = null) => assignCodeColours(values ? [...values, value] : [value]).get(norm(value)) || null;
