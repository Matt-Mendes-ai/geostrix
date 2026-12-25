// TASKS.csv #5762, #5768 (Matt's decision, 2026-12-25) — the one place that decides which density weighs a block. The densities kept with the blocks count by default; one typed in a tool
// wins there. Grade-tonnage used to forget the kept ones and the pit tools used them over the typed one, so one model gave two tonnages. Pure.
import { blockVolume } from "./blockVolume.js";

const own = (c) => c.density > 0;
export const typedDensity = (v) => (Number(v) > 0 && Number.isFinite(Number(v)) ? Number(v) : null);

// the densities the blocks carry -> { tonnes, mean (t/m³, by volume), min, max, none (blocks without one) } | null: no block has one
export function blockDensities(cells) {
  let tonnes = 0, vol = 0, none = 0, min = Infinity, max = -Infinity;
  for (const c of cells || []) {
    if (!own(c)) { none++; continue; }
    const v = blockVolume(c);
    tonnes += v * c.density; vol += v;
    if (c.density < min) min = c.density;
    if (c.density > max) max = c.density;
  }
  return vol > 0 ? { tonnes, mean: tonnes / vol, min, max, none } : null;
}

// THE decision. typed: what the person typed in the tool ("" or null: nothing; a mean shown in grey is not typed); kept: blockDensities of its blocks.
// -> { typed, over (instead of the blocks' own) } | { mean, min, max, none } | null (no density at all); can be saved with a result
export function densityFrom(typed, kept) {
  const t = typedDensity(typed);
  if (t) return { typed: t, ...(kept && !(kept.min === t && kept.max === t) ? { over: true } : {}) };
  return kept ? { mean: kept.mean, min: kept.min, max: kept.max, none: kept.none } : null;
}

// it, block by block. fill: a tool that has to move the rock gives a block without a density the mean, the others leave it out and count it. -> { of(cell) -> t/m³ | null, from } | null
export function densityRule(cells, typed, { fill = false } = {}) {
  const from = densityFrom(typed, blockDensities(cells));
  if (!from) return null;
  if (from.typed) return { of: () => from.typed, from };
  const rest = fill ? from.mean : null;
  return { of: (c) => (own(c) ? c.density : rest), from: fill ? { ...from, fill: true } : from };
}

// the density typed for a model in Grade-tonnage last time (null: none). Until #5762 it was remembered even when it had only filled the gaps of the densities being kept: such a one is
// already in the blocks (params.densityDefault), so it is not taken for typed again. tonnageTyped: written since, the person's own whatever was kept
export function modelTypedDensity(model) {
  const t = typedDensity(model?.tonnageDensity), p = model?.params;
  return t && !model.tonnageTyped && p?.densityKept && Number(p.densityDefault) === t && model.cells?.some(own) ? null : t;
}

// a block's density in a pit: its own (or its code's); oreDensity: the one it has only as ore, a waste density being typed. null: the pit's
export const ownDensity = (c, ore) => (own(c) ? c.density : ore && c.oreDensity > 0 ? c.oreDensity : null);

const without = ({ density: _density, ...c }) => c;
// the same rule for the pits, stopes, panels and solids, which take a model and one density for the rest of the rock. waste: a waste density typed in the pit (it wins for the waste, so
// the blocks' own are kept for ore alone: oreDensity); whole: the model these blocks were cut from (a pit area), whose mean it is; coded: the same blocks once their logged codes gave some a density (lib/densityByCode.js): typed per code, so it stands.
// -> { model, density (t/m³ of the rock that has no density of its own; null: none known), from }
export function weighedModel(model, typed, { waste = null, coded = null, whole = null } = {}) {
  const cells = model?.cells || [], byCode = (i) => !!coded && coded[i] !== cells[i], w = typedDensity(waste), rule = densityRule(whole?.cells || cells, typed, { fill: true });
  const has = cells.some(own), from = rule && { ...rule.from, ...(w ? { waste: w } : {}) };
  if (!model || (!coded && !has)) return { model, density: from?.typed ?? null, from };
  if (from && !from.typed) from.none = cells.reduce((n, c, i) => n + (own(c) || byCode(i) ? 0 : 1), 0);
  const weigh = !has ? (c) => c : from.typed ? (c) => (own(c) ? without(c) : c) : w ? (c) => ({ ...without(c), oreDensity: rule.of(c) }) : (c) => (own(c) ? c : { ...c, density: from.mean });
  return { model: { ...model, cells: cells.map((c, i) => (byCode(i) ? coded[i] : weigh(c))) }, density: from ? from.typed ?? from.mean : null, from };
}

const d3 = (v) => String(+Number(v).toFixed(2));
export const densitySpan = (from, dash = "–") => [d3(from.min), d3(from.max)].filter((v, i, a) => a.indexOf(v) === i).join(dash);
// the source in an export file (English)
export function densityFileText(from) {
  if (!from) return "";
  const waste = from.waste ? `; waste ${from.waste} t/m3, entered by the user` : "";
  if (from.typed) return `${from.typed} t/m3, entered by the user${from.over ? ", not the blocks' own" : ""}${waste}`;
  return `block densities ${densitySpan(from, " to ")}, mean ${d3(from.mean)} t/m3, kept in the block model${from.none ? `; ${from.none} block(s) without one ${from.fill ? "at the mean" : "left out"}` : ""}${waste}`;
}
