// TASKS.csv #1341 — a conceptual pit shell: the ultimate pit limit of a block model, the set of blocks that makes the most
// undiscounted money when no block is mined without the blocks over it within the slope (#836's framing). That is a maximum
// closure, solved exactly as a minimum cut (Picard 1976), the same answer Lerchs-Grossmann and pseudoflow give.
// It is an early screen ("does this sit shallow enough for a pit at these prices?"), not a mine plan: no discounting, no
// ramps or berms, one density, one slope, rock outside the block model taken as barren. Pure: runs in a worker.
import { ONE_HOLE_SHARE, oneHoleBlock, elementOfModel, PRECIOUS, gradeUnitText } from "./modelSupport.js"; // TASKS.csv #3821 — moved so the planned-hole checks need not load this file
import { densityFileText, ownDensity } from "./blockDensity.js"; // TASKS.csv #5762
export { ONE_HOLE_SHARE, oneHoleBlock, elementOfModel, gradeUnitText };
import { metalOf } from "./gradeTonnage.js";
import { collarSurface } from "./collarHandOff.js"; // #6082
import { collarsLookUnderground, collarGround, idwGround } from "./collarGround.js"; // TASKS.csv #3159 — moved there, re-exported below
import { wallLine, wallRoom, metTop, meetsOutside } from "./pitRoom.js"; // TASKS.csv #6067

const G_PER_OZ = 31.1034768, LB_PER_T = 2204.62262;
// TASKS.csv #1748 (review #1645, Copley) — copper in ppm was priced in $/oz and reported in troy ounces ("Contained metal 234M oz"), and $4
// typed in that box made a 91.5 ppm cut-off and a $1.21B margin. A base metal is sold by the pound or tonne whatever unit its grade is in:
// its ppm / g/t / ppb grade is counted in tonnes of metal (1 ppm = 1e-6 t per t), so it takes $/lb and $/t and reports tonnes.
export const BASE_METALS = new Set(["Cu", "Zn", "Pb", "Ni", "Mo", "Co", "Sn", "W", "Sb", "Bi", "U"]);
// TASKS.csv #2592 (review #2486, WA lithium) — commodities sold as a product, not as the element: tonnes of product per tonne of element. The
// oxide factors are OXIDE_HEADERS' (geochemColumns.js since #3159: the import's, test/pitProducts2592 keeps them equal); LCE is Li2CO3 per 2 Li; SC6 is spodumene
// concentrate at 6 % Li2O (2.1527 / 0.06 t of concentrate per t of Li). A lithium model was priced per lb or t of an unnamed metal, so a
// concentrate price typed there (1,000 $/t) gave 'no pit', and 35,878 $/t (the same price per t of Li, worked out by hand) a 28.3 Mt pit.
export const SOLD_AS = {
  Li: [["SC6", 2.1527 / 0.06, "spodumene concentrate, 6 % Li2O"], ["LCE", 5.3235, "lithium carbonate equivalent"], ["Li2O", 2.1527, null]],
  // the 4th entry (TASKS.csv #2595, review #2486): the product is quoted per POUND of it (tantalite per lb Ta2O5, vanadium per lb V2O5): an $80/lb
  // Ta2O5 price was read as per lb of Ta metal (cut-off 0.034 % Ta for 0.028 %, the revenue 18 % short)
  Ta: [["Ta2O5", 1.221, null, true]], Nb: [["Nb2O5", 1.4305, null]], Sn: [["SnO2", 1.2695, null]], W: [["WO3", 1.2611, null]], V: [["V2O5", 1.7852, null, true]],
};
// TASKS.csv #2986 (review #2876, WA iron) — a bulk commodity sold by the unit: iron ore (and manganese ore) is quoted per dry metric tonne unit,
// 1 % of the element in a dry tonne (100 $/dmt for a 62 % Fe product = 1.61 $/dmtu), never per pound. It is offered as $/dmtu and $/t of the
// element, and its contained metal is said in tonnes only.
export const UNIT_PRICED = new Set(["Fe", "Mn"]);
export function pitMetalOf(unit, element) {
  const m = metalOf(unit);
  if (m && m.unit === "g" && (BASE_METALS.has(String(element || "")) || UNIT_PRICED.has(String(element || "")) /* #2986 */ || isUraniumOxide(element) || SOLD_AS[String(element || "")])) return { factor: m.factor / 1e6, unit: "t" }; // oxide: #2434; SOLD_AS: #2592
  return m;
}
// TASKS.csv #2434 (review #2325, WA uranium) — uranium is quoted and sold per lb of U3O8, and the pit panes read '$/lb' as per lb of U METAL: an
// $80/lb U3O8 price gave a 167 ppm cut-off (141 ppm at the right basis). A U grade offers $/lb U3O8 first (1 t U = 1.1792 t U3O8), then $/lb U
// and $/kg U; a U3O8 / eU3O8 grade is already the oxide (priced per lb or t of U3O8, counted in tonnes, not troy ounces).
export const U3O8_PER_U = 1.1792;
export const isUranium = (el) => String(el || "") === "U";
export const isUraniumOxide = (el) => /^e?U3O8$/i.test(String(el || ""));
// tonnes of metal one priced unit is (a price per that unit / this = $ per tonne of the counted metal)
export const PRICED_MASS_T = { t: 1, lb: 1 / LB_PER_T, lbU3O8: 1 / (LB_PER_T * U3O8_PER_U), kgU: 0.001, dmtu: 0.01 /* #2986: 1 % of a dry tonne */ };
for (const list of Object.values(SOLD_AS)) for (const [p, f, , lb] of list) { PRICED_MASS_T[`t${p}`] = 1 / f; if (lb) PRICED_MASS_T[`lb${p}`] = 1 / (f * LB_PER_T); } // #2592 — a tonne of the product is 1 / f t of element; a pound of it (#2595)
export function priceUnitsFor(metal, element) {
  if (!metal) return null;
  if (metal.unit === "t" && isUranium(element)) return [["lbU3O8", "$/lb U3O8"], ["lb", "$/lb U"], ["kgU", "$/kg U"]];
  if (metal.unit === "t" && isUraniumOxide(element)) return [["lb", "$/lb U3O8"], ["t", "$/t U3O8"]];
  if (metal.unit === "t" && UNIT_PRICED.has(String(element || ""))) return [["dmtu", `$/dmtu ${element}`], ["t", `$/t ${element}`]]; // #2986 — no $/lb
  // #2592 — the products first (as sold), then the element itself, named
  const sold = metal.unit === "t" && SOLD_AS[String(element || "")];
  if (sold) return [...sold.flatMap(([p, , what, lb]) => [...(lb ? [[`lb${p}`, `$/lb ${p}`]] : []) /* #2595 — the quoted unit first */, [`t${p}`, what ? `$/t ${p} (${what})` : `$/t ${p}`]]), ["t", `$/t ${element}`], ["lb", `$/lb ${element}`]];
  return PRICE_UNITS[metal.unit];
}
// contained metal, the same words in every pit pane: troy ounces for gold-style grades; tonnes and pounds for base metals; uranium as tonnes of
// U and pounds of U3O8 (the traded unit), an oxide grade as tonnes and pounds of U3O8. fmt: a number formatter
// TASKS.csv #3801 (4) (Scottie Gold review: every pit, design and stope name began with a 170-character model name, so three pits read 'Au estimate (id...') — a
// long model name is cut at its first bracket ('Au estimate (idw2, 5m, r186m, ... shell ...)' -> 'Au estimate'); the full name stays in the solid's params
export function shortModelName(name) {
  const s = String(name ?? "");
  if (s.length <= 40) return s;
  const i = s.indexOf(" (");
  return i >= 4 && i <= 40 ? s.slice(0, i) : `${s.slice(0, 39)}…`;
}
// TASKS.csv #3799 (Scottie Gold review: the bench and nested-pit CSVs carried no density, recovery or cost) — the settings a pit's tonnes and money were made
// with, as CSV cells: the typed density (and waste density), recovery, price, mining and processing cost, wall slope, a typed cut-off. inputs: a pit's params.inputs
export function pitSettingsCells(inputs, currency = null) { // currency: TASKS.csv #3797 (b) - the project currency the price and costs are in
  const i = inputs || {}, out = {};
  if (currency) out.currency = currency;
  const put = (k, v) => { if (v != null && v !== "" && Number.isFinite(Number(v))) out[k] = Number(v); };
  // #4883: a product price is per dry tonne of product whatever the metal picker held, and its recovery field is the mass yield
  const product = i.priceBasis === "product";
  if (product) out.price_basis = "product";
  const from = i.densityFrom; // #5762 — which density; a pit saved before says none
  put("density_t_m3", i.density ?? (from?.mean > 0 ? +from.mean.toFixed(3) : null)); if (from) out.density_source = densityFileText(from); put("waste_density_t_m3", i.wasteDensity); put(product ? "mass_yield_pct" : "recovery_pct", i.recovery); put("price", i.price); if (product) out.price_unit = "$/dmt"; else if (i.priceUnit) out.price_unit = i.priceUnit;
  if (product) { put("reference_grade", i.refGrade); put("premium_per_unit", i.adjPerUnit); }
  put("mining_cost_per_t_rock", i.miningCost); put("processing_cost_per_t_ore", i.processingCost); put("slope_deg", i.slopeDeg); put("typed_cutoff", i.typedCutoff);
  return out;
}
// TASKS.csv #3795 (Scottie Gold review: Stope outlines gave tonnes and g/t, never the gold) — the contained metal of Σ tonnes x grade (metalU, in the model's
// unit) as CSV cells: troy ounces and kilograms for a metal counted in grams (gold, silver), tonnes and pounds for the rest. m = pitMetalOf(unit, element)
export function metalCells(metalU, m, prefix = "contained") {
  if (!m || !(metalU >= 0)) return {};
  const q = metalU * m.factor;
  return m.unit === "g" ? { [`${prefix}_oz`]: Math.round(q / G_PER_OZ), [`${prefix}_kg`]: Math.round(q / 10) / 100 } : { [`${prefix}_t`]: Math.round(q * 10) / 10, [`${prefix}_lb`]: Math.round(q * LB_PER_T) };
}
export function metalAmountText(tonnesOrGrams, metalUnit, element, fmt) {
  if (metalUnit === "g") return `${fmt(tonnesOrGrams / G_PER_OZ)} oz`;
  const t = tonnesOrGrams;
  if (isUranium(element)) return `${fmt(t)} t U (${fmt(t * U3O8_PER_U * LB_PER_T)} lb U3O8)`;
  if (isUraniumOxide(element)) return `${fmt(t)} t U3O8 (${fmt(t * LB_PER_T)} lb U3O8)`;
  const sold = SOLD_AS[String(element || "")]; // #2592 — the element and what it is sold as
  if (UNIT_PRICED.has(String(element || ""))) return `${fmt(t)} t ${element}`; // #2986 — iron is not sold by the pound
  if (sold) return `${fmt(t)} t ${element} (${sold.map(([p, f, , lb]) => (lb ? `${fmt(t * f)} t / ${fmt(t * f * LB_PER_T)} lb ${p}` : `${fmt(t * f)} t ${p}`)).join(", ")})`; // lb: #2595
  return `${fmt(t)} t (${fmt(t * LB_PER_T)} lb)`;
}
// TASKS.csv #2594 (review #2486, WA lithium) — a grade in Mine Design says what it is: '0.555 % Li (1.19 % Li2O)', not '0.555 %'. The oxide a
// commodity is reported as (SOLD_AS's first true oxide; U as U3O8); none for an element without one or already an oxide.
export function reportedOxide(element) {
  const el = String(element || "");
  if (isUranium(el)) return ["U3O8", U3O8_PER_U];
  const ox = (SOLD_AS[el] || []).find(([p]) => /O\d?$/.test(p));
  return ox ? [ox[0], ox[1]] : null;
}
// TASKS.csv #2111 (review #2013, Woodjam) — a copper model in ppm printed 'Cu 1260 ppm' and 'Mean grade 6740 ppm' where a mining engineer
// reads 0.126 % / 0.674 %: a ppm grade of a metal reported in percent gets its percent beside it, and a precious metal's ppm is written as
// g/t (the same number: 1 ppm = 1 g/t by mass); a ppb one gets its g/t beside it. Uranium stays in ppm (U3O8 ppm is how it is read).
const READ_AS_PERCENT = new Set(["Cu", "Zn", "Pb", "Ni", "Co", "Sn", "Mo", "W", "Li", "Mn", "Fe", "V", "Ti", "Cr"]);
export const readsAsPercent = (unit, element) => /^ppm$/i.test(String(unit || "")) && READ_AS_PERCENT.has(element);
// what follows the grade in brackets: its percent, its oxide, its g/t
function gradeExtras(v, unit, element, fmt) {
  if (!element || !Number.isFinite(v)) return [];
  const ox = reportedOxide(element), pct = readsAsPercent(unit, element), out = [];
  if (pct) out.push(`${fmt(v / 1e4)} % ${element}`);
  if (ox) out.push(pct ? `${fmt((v / 1e4) * ox[1])} % ${ox[0]}` : `${fmt(v * ox[1])} ${gradeUnitText(unit, element)} ${ox[0]}`.replace(/ {2,}/g, " "));
  if (/^ppb$/i.test(String(unit || "")) && PRECIOUS.has(element)) out.push(`${fmt(v / 1000)} g/t ${element}`);
  return out;
}
// TASKS.csv #2666 (follow-up of #2594) — the units a typed cut-off can be in, for a model of this unit and element: its own unit, % for a ppm
// model of a metal read in percent (#2111), and the reported oxide in either (a Li model's cut-off typed as % Li2O: 1 % Li2O = 0.4645 % Li).
// -> [{ key, label, toModel(v) }] (the first is the model's own unit: key "")
export function cutoffUnits(unit, element) {
  const u = gradeUnitText(unit, element), out = [{ key: "", label: `${u} ${element || ""}`.trim(), toModel: (v) => v }];
  const pct = readsAsPercent(unit, element), ox = element ? reportedOxide(element) : null;
  if (pct) out.push({ key: "%", label: `% ${element}`, toModel: (v) => +(v * 1e4).toPrecision(12) });
  if (ox) out.push({ key: "ox", label: `${u} ${ox[0]}`, toModel: (v) => +(v / ox[1]).toPrecision(12) });
  if (ox && pct) out.push({ key: "ox%", label: `% ${ox[0]}`, toModel: (v) => +((v / ox[1]) * 1e4).toPrecision(12) });
  return out;
}
// " (0.256 % Li2O)" (or " (0.126 % Cu)", #2111) after a grade already written with its unit (gradeUnitText) and element, or ""
export function oxideSuffix(v, unit, element, fmt = (x) => String(Number(x.toPrecision(3)))) {
  const x = gradeExtras(v, unit, element, fmt);
  return x.length ? ` (${x.join("; ")})` : "";
}
// "0.555 % Li (1.19 % Li2O)", "6740 ppm Cu (0.674 % Cu)", "0.391 g/t Au" (a ppm model, #2111); fmt(v) -> text (default three significant
// figures). No element: the unit alone, as before.
// TASKS.csv #2995 (review #2876, WA iron) — a unit that already names the element or its oxide ('% SiO2' for a Si model) is not followed by
// the element again: the pane read 'Cut-off grade at these inputs: 118 % SiO2 Si.'
export const unitWithElement = (unit, element) => {
  const u = gradeUnitText(unit, element);
  if (!element) return u;
  const esc = String(element).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z])${esc}(?![a-z])`).test(u) ? u : `${u} ${element}`.trim();
};
export function gradeWithElement(v, unit, element, fmt = (x) => String(Number(x.toPrecision(3)))) {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${fmt(v)} ${unitWithElement(unit, element)}${oxideSuffix(v, unit, element, fmt)}`.replace(/ {2,}/g, " "); // unitWithElement: #2995
}
// the element a block model holds: its estimate's parameters, else a symbol at the start of its name ("Cu estimate (idw2, 20m)")
// TASKS.csv #2436 — a uranium oxide named inside a longer field ("Gamma: eU3O8_cased_ppm", a logged gamma grade) is that oxide, priced per lb U3O8
// the units a price can be entered in, for a metal counted in grams or in tonnes (gradeTonnage.js metalOf)
export const PRICE_UNITS = { g: [["oz", "$/oz"], ["g", "$/g"]], t: [["lb", "$/lb"], ["t", "$/t"]] };

// economics: { unit (of the block values), price, priceUnit, recovery (%), miningCost, processingCost ($/t rock), revenueFactor? }
// -> { revenuePerGrade: $ per tonne of rock per unit of grade, cutoff: the grade that just pays for processing } or null
// TASKS.csv #2986 — typedCutoff: a cut-off typed by the user (a product specification: iron ore is what meets 55 or 58 % Fe), which replaces
// the break-even one: a block at or above it is ore, one below it waste, whatever it would pay. It stays the same at every revenue factor
// (Nested pits). e.cutoffTyped says it is in force; e.breakEven keeps the break-even at these inputs.
// TASKS.csv #2986 part 2 (Matt's decision, 2026-11-12) — priceBasis "product": a commodity sold as a product at a grade (iron ore, any
// element), not as contained metal. price: $ per dry tonne of product at refGrade (both typed); adjPerUnit: an optional premium or discount
// per 1 unit of grade away from the reference (blank 0); recovery is the MASS YIELD (% of the ore that becomes product); typedCutoff is the
// SPECIFICATION grade (required: a block below it is waste); penalties: [{ limit, perUnit }] in the order of the blocks' c.pen values (each
// line's own block model, joined by centre): $ per dmt per 1 unit over the limit. A block at or above the spec earns, per tonne of ore,
// yield x (price + adj x (grade - ref) - the penalties), times the revenue factor. No default price, spec or limit (#264): all typed.
export const productRevenue = (grade, pen, e) => {
  const P = e.product;
  let v = P.price + P.adj * (grade - P.ref);
  (e.penalties || []).forEach((l, k) => { const x = pen?.[k]; if (Number.isFinite(x) && x > l.limit) v -= l.perUnit * (x - l.limit); });
  return P.f * v;
};
export function pitEconomics({ unit, element = null, price, priceUnit, recovery, processingCost, revenueFactor = 1, by = null, alsoPrices = null, typedCutoff = null, priceBasis = "metal", refGrade = null, adjPerUnit = null, penalties = null }) {
  const m = pitMetalOf(unit, element); // #1748
  if (!m) return null;
  if (priceBasis === "product") { // #2986 part 2
    const p = Number(price), ref = Number(refGrade), spec = Number(typedCutoff), y = Number(recovery), adj = Number(adjPerUnit) || 0;
    if (!(p > 0 && ref > 0 && spec > 0 && y > 0 && y <= 100)) return null;
    const f = (y / 100) * revenueFactor;
    const lines = (penalties || []).map((l) => ({ limit: Number(l.limit), perUnit: Number(l.perUnit) })).map((l) => (Number.isFinite(l.limit) && l.limit >= 0 && Number.isFinite(l.perUnit) && l.perUnit >= 0 ? l : { limit: Infinity, perUnit: 0 }));
    // break-even (no penalty): f (p + adj (g - ref)) = processing; with no premium the revenue does not follow the grade, so there is none
    const breakEven = adj > 0 ? ref + (processingCost / f - p) / adj : null;
    return { product: { price: p, ref, adj, f, yieldPct: y }, penalties: lines, cutoff: spec, cutoffTyped: true, breakEven, priceBasis: "product", metalUnit: m.unit, metalFactor: m.factor, revenuePerGrade: (f * p) / ref /* a stand-in (revenue per unit of grade at the reference): not used for the ore decision */ };
  }
  const perBase = m.unit === "g" ? (priceUnit === "oz" ? price / G_PER_OZ : price) : price / (PRICED_MASS_T[priceUnit] || 1); // $ per t of metal; lbU3O8 / kgU: #2434
  const revenuePerGrade = m.factor * (recovery / 100) * perBase * revenueFactor;
  if (!(revenuePerGrade > 0)) return null;
  const e = { revenuePerGrade, cutoff: processingCost / revenuePerGrade, metalUnit: m.unit, metalFactor: m.factor };
  if (Number(typedCutoff) > 0) { e.breakEven = e.cutoff; e.cutoff = Number(typedCutoff); e.cutoffTyped = true; } // #2986
  // TASKS.csv #1917 (from #1615 Lawyers, #1749 Copley) — a BY-PRODUCT metal (Ag beside Au, Au beside Cu) with its own price and
  // recovery: its revenue per tonne per unit of ITS grade; a block's revenue is the sum over the metals (cellRevenue), so the ore
  // decision and the pit follow both. by: { unit, element, price, priceUnit, recovery }; the revenue factor scales both prices.
  if (by) { const b = pitEconomics({ ...by, by: null, typedCutoff: null, processingCost, revenueFactor }); e.by = b; e.byFailed = !b; }
  // TASKS.csv #3311 (review Galore Creek) — a Cu-Au-Ag porphyry: one by-product could be priced, so the third metal (silver, about 5 % of
  // the revenue) was left out of the revenue and the ore decision and reported as a grade only. A 'report these grades too' grade can carry
  // its own price and recovery: alsoPrices[k] (aligned with the also grades; null = reported only) is priced as a by-product is, and a
  // block's revenue sums every priced metal (cellRevenue).
  if (Array.isArray(alsoPrices) && alsoPrices.some(Boolean)) {
    // TASKS.csv #3793 — one element, one price: a 'report too' grade whose element the main metal, the by-product or an earlier grade already pays for is reported only (it was paid twice: Ag, $42.79M -> $44.51M)
    const paid = new Set([element, by?.element].filter(Boolean));
    alsoPrices = alsoPrices.map((a) => { if (!a) return null; if (a.element && paid.has(a.element)) { (e.alsoDuplicate ||= []).push(a.element); return null; } if (a.element) paid.add(a.element); return a; });
    e.alsoPriced = alsoPrices.map((a) => (a ? pitEconomics({ ...a, by: null, alsoPrices: null, typedCutoff: null, processingCost, revenueFactor }) : null));
    const bad = alsoPrices.findIndex((a, k) => a && !e.alsoPriced[k]);
    if (bad >= 0) e.alsoFailed = bad + 1;
  }
  return e;
}

// a block's money per tonne: processed if that pays more than sending it to the dump (both pay for mining)
export const marginPerTonne = (grade, e, miningCost, processingCost) => {
  const rev = e.product ? productRevenue(grade, null, e) : grade * e.revenuePerGrade; // product: #2986 part 2
  if (e.cutoffTyped) return grade >= e.cutoff ? rev - processingCost - miningCost : -miningCost; // #2986 — the typed cut-off decides
  return rev > processingCost ? rev - processingCost - miningCost : -miningCost;
};
// TASKS.csv #1917 — a block's revenue per tonne summed over the metals (c.by: its by-product grade, from joinByProduct), and its margin
export const cellRevenue = (c, e) => (e.product ? productRevenue(c.value, c.pen, e) /* #2986 part 2 */ : c.value * e.revenuePerGrade + (e.by && c.by > 0 ? c.by * e.by.revenuePerGrade : 0) + (e.alsoPriced ? alsoRevenue(c, e.alsoPriced) : 0) /* #3311 */);
// TASKS.csv #3311 — the priced 'report too' grades' revenue per tonne of a block (c.also: joinAlso's grades, NaN where the block has none)
function alsoRevenue(c, priced) {
  let r = 0;
  for (let a = 0; a < priced.length; a++) { const p = priced[a], v = c.also?.[a]; if (p && v > 0) r += v * p.revenuePerGrade; }
  return r;
}
// TASKS.csv #3312 (review Galore Creek) — whether a block is ore, as the shell decides it (cellMargin): a typed cut-off on the main grade when
// one is in force, else revenue over every priced metal against the processing cost. The pit design used the revenue test whenever there was
// a by-product, so a typed 2,000 ppm cut-off was ignored: 433 Mt of 'ore' in a 341 Mt shell.
export const cellIsOre = (c, e, processingCost) => (e?.cutoffTyped ? c.value >= e.cutoff : cellRevenue(c, e) > processingCost);
export const cellMargin = (c, e, miningCost, processingCost) => { const rev = cellRevenue(c, e); if (e.cutoffTyped) return c.value >= e.cutoff ? rev - processingCost - miningCost : -miningCost; /* #2986 — on the main grade */ return rev > processingCost ? rev - processingCost - miningCost : -miningCost; };
// the by-product model's grades joined to the main model's blocks by block centre (to the centimetre): the same grid, so the same
// centres. A block without a match keeps no by-product grade; no match at all means another grid. -> { cells, matched }
export function joinByProduct(cells, byCells) {
  const key = (c) => `${Math.round(c.x * 100)}|${Math.round(c.y * 100)}|${Math.round(c.z * 100)}`;
  const map = new Map();
  for (const b of byCells || []) if (Number.isFinite(b.value)) map.set(key(b), b.value);
  let matched = 0;
  const out = cells.map((c) => { const v = map.get(key(c)); if (v == null) return c; matched++; return { ...c, by: v }; });
  return { cells: out, matched };
}

// TASKS.csv #4879 (Codex audit 25, GS-231) — a PRICED grade that matches no block would earn nothing, unsaid; one only reported may miss
const pricedMiss = (inputs, matched) => (inputs.alsoPrices || []).findIndex((p, k) => p && !matched[k]);
// TASKS.csv #2995 (review #2876, WA iron) — other grades of the same blocks ('Report these grades too': SiO2, Al2O3, P beside the Fe of the
// ore), joined by block centre as the by-product is. also: [{ label, unit, cells: [{ x, y, z, value }] }] -> { cells (each with .also: a
// value or NaN per entry), matched: [count per entry] }
export function joinAlso(cells, also, field = "also") { // field "pen": the penalty lines' grades (#2986 part 2)
  const key = (c) => `${Math.round(c.x * 100)}|${Math.round(c.y * 100)}|${Math.round(c.z * 100)}`;
  const maps = (also || []).map((a) => { const m = new Map(); for (const b of a.cells || []) if (Number.isFinite(b.value)) m.set(key(b), b.value); return m; });
  const matched = maps.map(() => 0);
  const out = cells.map((c) => { const k = key(c), vals = maps.map((m, i) => { const v = m.get(k); if (v == null) return NaN; matched[i]++; return v; }); return { ...c, [field]: vals }; });
  return { cells: out, matched };
}

// TASKS.csv #3159 — collarsLookUnderground, collarBenches, collarGround and idwGround live in collarGround.js (startup code needs
// them without the pit solver); re-exported here for the pit tools, the workers and the tests.
export { collarsLookUnderground, BENCH_PLAN_M, BENCH_RL_M, collarBenches, collarGround, idwGround, undergroundCollars, surfaceCollars, typedUnderground } from "./collarGround.js"; // the last three: #3551
// TASKS.csv #2277 (review #2174, WA lode gold) — how far the ore-grade blocks (value at or above the cut-off grade) lie below the highest
// collar, the nearest the surface the data knows: the pit's own depth is measured from its ground, which on a project drilled from
// underground is a surface through the drill positions. -> null (no collar, no cut-off, no ore block) or { top, min, median, max, n, underground }
// TASKS.csv #3315 (review Galore Creek) — every pit pane said the ore lies '823-1,498 m below the highest collar (1,596 m RL) ... deep for an
// open pit' about ore within 20 m of the local ground: the highest collar was 6.4 km away on a property with 1,140 m of relief. Each ore
// block is now measured from the ground over its own column, the ground the pit itself uses: groundAt (the terrain), else the surface
// interpolated between the collars (collarGround). Only collars that look underground (#2277, where that surface is a false ground: a
// surface through the cuddies) keep the highest collar. -> { top (the highest collar), min, median, max, n, underground, from: "terrain" |
// "collars" | "highest collar" }
export function oreDepthBelowCollars(cells, cutoff, collars, survey = [], groundAt = null) {
  const zs = (collars || []).map((c) => c?.z).filter(Number.isFinite);
  if ((!zs.length && !groundAt) || !Number.isFinite(cutoff)) return null;
  let top = -Infinity;
  for (const z of zs) if (z > top) top = z;
  const underground = zs.length ? collarsLookUnderground(collars, survey).underground : false;
  const local = underground ? null : groundAt || (zs.length ? collarGround(collars, survey) : null); // survey: #3551 / #3582
  const from = underground || !local ? "highest collar" : groundAt ? "terrain" : "collars";
  const d = [];
  for (const c of cells || []) {
    if (!(Number.isFinite(c?.value) && c.value >= cutoff && Number.isFinite(c.z))) continue;
    const g = local ? local(c.x, c.y) : top;
    if (Number.isFinite(g)) d.push(g - c.z);
  }
  if (!d.length) return null;
  d.sort((a, b) => a - b);
  return { top, min: d[0], median: d[Math.floor(d.length / 2)], max: d[d.length - 1], n: d.length, underground, from };
}
// When the depth is worth a verdict: the ore's median 200 m or more below the highest collar (deeper than most open pits' ore), or 100 m
// with the collars underground (drill positions on mine levels: the ore is reached from there). Warning thresholds, not facts about a deposit.
export const DEEP_ORE_M = 200, DEEP_ORE_UNDERGROUND_M = 100;
// TASKS.csv #3798 (Scottie Gold review: a 237 m deep pit at a strip ratio of 17.7 (48.7 at a 3 g/t cut-off) got no remark) — a strip ratio in the tens says the body
// is not an open-pit proposition whatever the depth: a warning threshold (10 tonnes of waste a tonne of ore), not a fact about any deposit
export const HIGH_STRIP_RATIO = 10;
export const highStripRatio = (s) => Number.isFinite(s) && s >= HIGH_STRIP_RATIO;
export const undergroundOreVerdict = (d) => !!d && d.median >= (d.underground ? DEEP_ORE_UNDERGROUND_M : DEEP_ORE_M);

// TASKS.csv #1850 (review #1646, Kodiak) — with no terrain AND no collars the pit took ONE flat ground at the model's highest block
// top: on Kodiak 90-255 m of air over the real top of rock was mined as waste at 2.7 t/m3. The block model carries a topography of
// its own, the top of each column's highest block; interpolated between the columns as the collars are (#1353), it stands in for
// the terrain. cells: [{ x, y, z, dz }] -> groundAt(x, y) or null.
export function modelTopGround(cells) {
  const tops = new Map();
  for (const c of cells || []) {
    if (!Number.isFinite(c?.x) || !Number.isFinite(c?.y) || !Number.isFinite(c?.z) || !(c.dz > 0)) continue;
    const k = `${Math.round(c.x * 100)}|${Math.round(c.y * 100)}`, t = c.z + c.dz / 2, p = tops.get(k);
    if (!p) tops.set(k, { x: c.x, y: c.y, z: t }); else if (t > p.z) p.z = t;
  }
  return idwGround([...tops.values()]); // #2584: column tops, no bench check
}

// ---------- the grid ----------
// How far a slope lets a wall step sideways per bench decides the arcs. Each is (di, dj, levels up), never flatter than the
// slope, and an arc two others already imply is left out (a block's cone is the same with far fewer arcs).
// Measured (scratchpad pitarcs): more levels hold the slope better in every bearing and cost arcs, memory and time, so the
// pattern is the most levels that stay within MAX_ARCS: 200,000 blocks at 57 arcs each was 440 MB, too much for a cheap laptop.
export const MAX_ARCS = 25;
// TASKS.csv #1881 — a slope per WALL SECTOR: the wall on the north side of the pit (the blocks that must come out north of, and
// above, a mined block) may stand steeper or flatter than the south wall. sectorSlopes: { N, NE, E, SE, S, SW, W, NW } in degrees,
// a missing or empty sector taking the overall slope. An arc's sector is the bearing of its offset from the mined block.
export const SECTORS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const sectorOfBearing = (deg) => SECTORS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export function slopeForSector(slopeDeg, sectorSlopes, sector) {
  const v = sectorSlopes ? Number(sectorSlopes[sector]) : NaN;
  return v > 0 && v < 90 ? v : slopeDeg;
}
export const hasSectorSlopes = (sectorSlopes) => !!sectorSlopes && SECTORS.some((k) => { const v = Number(sectorSlopes[k]); return v > 0 && v < 90; });
// the flattest slope a pit's walls can take, for the grid's reach
export const flattestSlope = (slopeDeg, sectorSlopes) => Math.min(slopeDeg, ...SECTORS.map((k) => slopeForSector(slopeDeg, sectorSlopes, k)));
// TASKS.csv #2433 (review #2325, WA uranium) — the walls a pattern grows tend to (levels x) the convex hull of its per-level steps,
// so the hull gives its attained walls exactly and cheaply: the flattest at the hull's farthest corner, the steepest at its nearest
// edge. (wallAngles below walks 32 benches for the figure a run reports; this is for choosing between patterns.)
export function coneWalls(arcs, dx, dy, dz) {
  const p = (arcs || []).map(([a, b, l]) => [(a * dx) / l, (b * dy) / l]).concat([[0, 0]]).sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop(); up.push(q); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  if (h.length < 3) return { flattest: 90, steepest: 90 };
  let rMax = 0, dMin = Infinity;
  for (let i = 0; i < h.length; i++) {
    const [x1, y1] = h[i], [x2, y2] = h[(i + 1) % h.length], ex = x2 - x1, ey = y2 - y1;
    rMax = Math.max(rMax, Math.hypot(x1, y1)); dMin = Math.min(dMin, Math.abs(x1 * ey - y1 * ex) / Math.hypot(ex, ey));
  }
  const deg = (r) => (r > 0 ? (Math.atan2(dz, r) * 180) / Math.PI : 90);
  return { flattest: deg(rMax), steepest: deg(dMin) };
}
// #2433 — the pattern was the most levels within MAX_ARCS, and when the next level was over the cap it fell back to fewer: on 6 m cubes
// a typed 27-29 deg took a one-level pattern of 9 arcs standing 35-43 deg, while 30 deg took 21 arcs standing 32-33 deg, so flattening
// the slope made the pit steeper and richer ($8.06M at 28 deg against $5.37M at 30 deg). A pattern built for a steeper slope is valid
// for a flatter one (its arcs are steeper still), so the choice is now the pattern within MAX_ARCS, built at the typed slope or up to
// 20 deg steeper, whose walls stand closest to the typed slope (flattest wall first, then the steepest, then fewer arcs): 27-29 deg
// now stand 32-33 deg like 30 deg, and the attained wall never steepens as the typed slope flattens. Sector slopes (#1881) keep the
// deepest pattern within the cap. Cached: a run asks for it two or three times.
const arcCache = new Map();
const better = (w, n, best) => !best || w.flattest < best.w.flattest - 1e-6 || (Math.abs(w.flattest - best.w.flattest) <= 1e-6 && (w.steepest < best.w.steepest - 1e-6 || (Math.abs(w.steepest - best.w.steepest) <= 1e-6 && n < best.a.length)));
// TASKS.csv #2985 (review #2876, WA iron) — the pattern spanned 1 to 8 levels only, so on flat cells (25 x 25 x 2 m) no wall steeper than
// atan(8 x 2 / 25) = 32.6 deg reached the next column: a typed 35-45 deg had no sideways arc at all and was cut with vertical walls ('walls
// 90-90°'). The levels now follow the cell shape: 8 as before whenever 8 levels reach the next column at the steepest slope tried (cubes
// and near-cubes, so their patterns are unchanged), else enough for about three columns, at most 48.
// the largest plan cell on which a slope still gets a sideways step at this block height (for the run's message when it did not)
export const planCellForSlope = (dz, slopeDeg) => Math.floor((48 * dz) / Math.tan((Math.min(89, slopeDeg) * Math.PI) / 180));
export function arcLevelsFor(dx, dy, dz, slopeDeg) {
  const oneColumn = Math.ceil((Math.max(dx, dy) * Math.tan((Math.min(89, slopeDeg) * Math.PI) / 180)) / dz - 1e-9);
  return oneColumn <= 8 ? 8 : Math.min(48, 3 * oneColumn);
}
function chooseArcs(dx, dy, dz, slopeDeg, sectorSlopes) {
  if (hasSectorSlopes(sectorSlopes)) {
    let deepest = null;
    const steep = Math.max(slopeDeg, ...SECTORS.map((k) => slopeForSector(slopeDeg, sectorSlopes, k)));
    for (let L = 1, Lmax = arcLevelsFor(dx, dy, dz, steep); L <= Lmax; L++) { const a = precedenceArcs(dx, dy, dz, slopeDeg, L, sectorSlopes); if (a.length > MAX_ARCS) break; deepest = a; }
    return deepest;
  }
  let best = null;
  const Lmax = arcLevelsFor(dx, dy, dz, Math.min(89, slopeDeg + 20)); // #2985
  for (let d = 0; d === 0 || (d <= 20 && slopeDeg + d < 89); d += 0.5) /* d 0 always: #4884 */ for (let L = 1; L <= Lmax; L++) {
    const a = precedenceArcs(dx, dy, dz, slopeDeg + d, L);
    if (a.length > MAX_ARCS) break;
    const w = coneWalls(a, dx, dy, dz);
    if (better(w, a.length, best)) best = { a, w };
  }
  return best ? best.a : null;
}
// TASKS.csv #4884 (Codex audit 25, GS-236) — the first typed slope no pattern of MAX_ARCS arcs can be drawn for on these blocks (tall, narrow
// ones), or null: the solve would have thrown
const slopeWithoutPattern = (g, inp) => [[inp.slopeDeg, inp.sectorSlopes], ...(inp.upperSlope?.slopeDeg > 0 && inp.upperSlope.slopeDeg < 90 ? [[inp.upperSlope.slopeDeg, null]] : [])].find(([s, sectors]) => !precedenceArcs(g.dx, g.dy, g.dz, s, null, sectors))?.[0] ?? null;
export function precedenceArcs(dx, dy, dz, slopeDeg, maxLevels = null, sectorSlopes = null) {
  if (maxLevels == null) {
    const key = JSON.stringify([dx, dy, dz, slopeDeg, sectorSlopes || null]);
    if (!arcCache.has(key)) { if (arcCache.size > 64) arcCache.clear(); arcCache.set(key, chooseArcs(dx, dy, dz, slopeDeg, sectorSlopes)); }
    return arcCache.get(key);
  }
  const runOf = (a, b) => dz / Math.tan((slopeForSector(slopeDeg, sectorSlopes, sectorOfBearing((Math.atan2(a * dx, b * dy) * 180) / Math.PI)) * Math.PI) / 180);
  const runMax = dz / Math.tan((flattestSlope(slopeDeg, sectorSlopes) * Math.PI) / 180);
  const allowed = [];
  for (let l = 1; l <= maxLevels; l++) {
    const r = l * runMax, ax = Math.floor(r / dx), ay = Math.floor(r / dy);
    for (let a = -ax; a <= ax; a++) for (let b = -ay; b <= ay; b++) if (Math.hypot(a * dx, b * dy) <= l * runOf(a, b) + 1e-9) allowed.push([a, b, l]);
  }
  const key = (a, b, l) => `${a},${b},${l}`, set = new Set(allowed.map(([a, b, l]) => key(a, b, l)));
  return allowed.filter(([a, b, l]) => {
    for (const [p, q, m] of allowed) {
      if (m >= l) continue;
      if (set.has(key(a - p, b - q, l - m))) return false; // reachable in two shorter steps
    }
    return true;
  });
}

// The flattest and steepest wall that pattern really makes, over all bearings, in degrees: it can only stand at or above the
// slope asked for, so a run says what it got.
export function wallAngles(dx, dy, dz, slopeDeg, levels = null, sectorSlopes = null) {
  const arcs = precedenceArcs(dx, dy, dz, slopeDeg, null, sectorSlopes);
  // #2985 — 32 benches, or four of the pattern's longest arcs when they are longer (a wall of 11-level arcs had taken two steps in 32)
  if (!(levels > 0)) levels = Math.max(32, 4 * Math.max(1, ...(arcs || []).map((x) => x[2])));
  const reach = Array.from({ length: levels + 1 }, () => new Map());
  reach[0].set("0,0", [0, 0]);
  for (let l = 0; l < levels; l++) for (const [a, b] of reach[l].values()) for (const [p, q, m] of arcs) if (l + m <= levels) reach[l + m].set(`${a + p},${b + q}`, [a + p, b + q]);
  const bins = new Float64Array(16);
  for (const [a, b] of reach[levels].values()) {
    const h = Math.hypot(a * dx, b * dy);
    if (!h) continue;
    const bin = Math.floor(((Math.atan2(b * dy, a * dx) + Math.PI) / (2 * Math.PI)) * 16) % 16;
    if (h > bins[bin]) bins[bin] = h;
  }
  const h = levels * dz, used = Array.from(bins).filter((v) => v > 0), deg = (r) => (Math.atan2(h, r) * 180) / Math.PI;
  // #1881 — the flattest wall in each compass sector (bins run from -180 deg = west, counter-clockwise in (x, y))
  const bySector = {};
  for (let k = 0; k < 16; k++) { if (!(bins[k] > 0)) continue; const ang = -180 + (k + 0.5) * 22.5, bearing = 90 - ang, s = sectorOfBearing(bearing), d = deg(bins[k]); if (bySector[s] == null || d < bySector[s]) bySector[s] = d; }
  return used.length ? { flattest: deg(Math.max(...used)), steepest: deg(Math.min(...used)), bySector } : { flattest: 90, steepest: 90, bySector };
}

// Regular grid over the block model plus room for the walls. cells: [{ x, y, z, dx, dy, dz, value }] in world metres.
// groundAt(x, y) -> elevation or null. Blocks smaller than a grid cell keep their own cut-off decision: a cell's money is the
// sum of its parts, so a coarser grid does not average ore into waste. -> { nx, ny, nz, x0, y0, z0, dx, dy, dz, ground, value, oreT, metalT, wasteT, outsideT, topAssumed }
// TASKS.csv #1875 — `fixed`: another grid's geometry ({ nx, ny, nz, x0, y0, z0, dx, dy, dz, ground, topAssumed, coarsened }), so a
// series of revenue factors shares one grid and its shells nest cell for cell (each RF's own box would start at a different corner)
export function buildPitGrid(cells, { size = null, slopeDeg, sectorSlopes = null, density, wasteDensity = null, weathered = null, economics, miningCost, processingCost, groundAt = null, maxCells = 600000, fixed = null, limitM = null, upperSlope = null }) { // limitM: #2665; upperSlope: #4876
  const good = cells.filter((c) => Number.isFinite(c.value) && c.dx > 0 && c.dy > 0 && c.dz > 0);
  if (!good.length) return null;
  // TASKS.csv #2437 (review #2325, WA uranium) — an optional WASTE density: the blocks below cut-off and the rock outside the model take it,
  // ore blocks keep `density`. Tonnes follow the volume, so a cell holds the ore at one density and the rest at the other.
  const wd = wasteDensity > 0 ? wasteDensity : density;
  // TASKS.csv #2597 (review #2486, WA lithium) — an optional WEATHERED zone: weathered.depthAt(x, y) -> metres below the ground of its base (NaN:
  // none there), weathered.density -> every tonne above that base, ore or waste, at that density (the weak, light cover over fresh rock)
  const dW = weathered && weathered.density > 0 && typeof weathered.depthAt === "function" ? weathered.density : null;
  const med = (k) => good.map((c) => c[k]).sort((a, b) => a - b)[good.length >> 1];
  let dx = size || med("dx"), dy = size || med("dy"), dz = med("dz"); // a typed size is the plan cell; the bench stays the block height (#1854)
  const modelCell = med("dx"), modelCellZ = med("dz") /* #2110 */, askedSize = size || null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zLow = Infinity, zHigh = -Infinity, payLow = Infinity;
  good.forEach((c) => {
    x0 = Math.min(x0, c.x - c.dx / 2); x1 = Math.max(x1, c.x + c.dx / 2); y0 = Math.min(y0, c.y - c.dy / 2); y1 = Math.max(y1, c.y + c.dy / 2);
    zLow = Math.min(zLow, c.z - c.dz / 2); zHigh = Math.max(zHigh, c.z + c.dz / 2);
    if (cellMargin(c, economics, miningCost, processingCost) > 0) payLow = Math.min(payLow, c.z - c.dz / 2); // both metals: #1917
  });
  // TASKS.csv #1358 — a pit never goes below its deepest paying block (below it there is only cost), so the grid and the wall reach
  // stop there: on a deep fan-drilled model the reach from the model base forced 25 m blocks up to 39 m for a pit 242 m deep
  if (!Number.isFinite(payLow) && !fixed) return { empty: true }; // #4881: on another shell's grid (fixed) the blocks are still valued, paying or not
  const modelBase = zLow; // #1751 — the model's own base; the grid's base is the deepest paying block (#1358), which is above it
  let nx, ny, nz, ground, topAssumed = 0, coarsened = false, top, missed = [], line = null; // missed, line: #6067
  if (fixed) {
    ({ nx, ny, nz, x0, y0, dx, dy, dz, ground, topAssumed, coarsened, missed = [], line = null } = fixed); zLow = fixed.z0; top = fixed.z0 + nz * dz;
  } else {
    zLow = Math.max(zLow, payLow);
    // the highest ground over the blocks and a first wall reach, then the ground over the wider box
    top = zHigh;
    if (groundAt) for (const c of good) { const g = groundAt(c.x, c.y); if (Number.isFinite(g) && g > top) top = g; }
    // #1881 — the flattest wall decides the room; #4876 (Codex audit 25, GS-228) — and an upper slope flatter than that takes more from its RL up
    // (without it the walls were cut at the grid's edge: less waste, a higher margin)
    const flat = flattestSlope(slopeDeg, sectorSlopes), upper = upperSlope && upperSlope.slopeDeg > 0 && upperSlope.slopeDeg < flat && Number.isFinite(upperSlope.rl) ? upperSlope : null;
    const run = (h, deg) => h / Math.tan((deg * Math.PI) / 180);
    const reachFor = () => { const split = upper ? Math.min(top, Math.max(zLow, upper.rl - dz)) : top; return run(split - zLow, flat) + (upper ? run(top - split, upper.slopeDeg) : 0); };
    // TASKS.csv #1896 — the origin steps back from the blocks' own edge by WHOLE cells, so the grid stays on the block lattice: a
    // block is one cell (or a whole number of them) whatever the slope, the sector slopes or the revenue factor. Stepping back by
    // the raw reach put the origin anywhere within a cell of the lattice, every block then straddled four columns and two levels,
    // and on Lawyers' 53.5 m blocks the margin swung $142M / $185M / $157M for 44 / 45 / 46 degrees.
    const ex0 = x0, ey0 = y0, ex1 = x1, ey1 = y1;
    const dims = (room = null, zMax = top) => { const reach = reachFor(), r = room || { w: reach, e: reach, s: reach, n: reach }; x1 = ex1 + r.e; y1 = ey1 + r.n; x0 = ex0 - Math.ceil(r.w / dx - 1e-9) * dx; y0 = ey0 - Math.ceil(r.s / dy - 1e-9) * dy; return [Math.max(1, Math.ceil((x1 - x0) / dx)), Math.max(1, Math.ceil((y1 - y0) / dy)), Math.max(1, Math.ceil((zMax - zLow) / dz))]; };
    [nx, ny, nz] = dims();
    while (nx * ny * nz > maxCells) { dx *= 1.25; dy *= 1.25; dz *= 1.25; [nx, ny, nz] = dims(); coarsened = true; }
    // TASKS.csv #6067 — more room on the sides where the ground outside this box still stands above a wall. The cells keep their size: when all of
    // that room does not fit the limit, every side gets the same share of what it asks for, and a pit that needed the rest says it is cut off
    const box = { x0: ex0, x1: ex1, y0: ey0, y1: ey1 }, base = reachFor();
    line = wallLine(zLow, flat, upper && { slopeDeg: upper.slopeDeg, splitRL: upper.rl - dz });
    const arcs = precedenceArcs(dx, dy, dz, slopeDeg, null, sectorSlopes) || [], longest = arcs.reduce((m, [a, b]) => Math.max(m, Math.abs(a), Math.abs(b)), 1); // a limit's barred columns (#2665) must be on the grid, as far as one step goes
    const want = wallRoom({ box, base, cell: Math.min(dx, dy), line, groundAt, cap: limitM != null && Number.isFinite(limitM) && limitM >= 0 ? Math.max(base, limitM + (longest + 1) * Math.max(dx, dy)) : Infinity });
    let f = 0, part = null, inside = null;
    if (want.met.length) {
      part = (f) => Object.fromEntries(["w", "e", "s", "n"].map((k) => [k, base + f * (want[k] - base)])); inside = (r, m) => m.x > ex0 - r.w && m.x < ex1 + r.e && m.y > ey0 - r.s && m.y < ey1 + r.n;
      const size = (f) => { const r = part(f); let z = top; for (const m of want.met) if (m.g > z && inside(r, m)) z = m.g; const [a, b, c] = dims(r, z); return a * b * c; };
      f = 1;
      if (size(1) > maxCells) { let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (size(mid) > maxCells) hi = mid; else lo = mid; } f = lo; }
    }
    let zTop;
    for (;;) { // once; again with a little less room if the ground on the columns themselves is higher than the looks were
      if (part) [nx, ny, nz] = dims(f > 0 ? part(f) : null);
      ground = new Float64Array(nx * ny); topAssumed = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const g = groundAt ? groundAt(x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy) : null;
        if (Number.isFinite(g)) ground[j * nx + i] = g; else { ground[j * nx + i] = NaN; topAssumed++; }
      }
      zTop = metTop(ground, (c) => [x0 + ((c % nx) + 0.5) * dx, y0 + (Math.floor(c / nx) + 0.5) * dy], box, line); // #6067: was the highest ground anywhere on the grid
      if (!(f > 0) || nx * ny * Math.max(nz, Math.ceil((zTop - zLow) / dz)) <= maxCells) break;
      f = f > 0.05 ? f * 0.96 : 0;
    }
    if (part && f < 1) { const r = part(f); missed = want.met.filter((m) => !inside(r, m)); }
    if (!Number.isFinite(zTop)) zTop = top;
    for (let k = 0; k < ground.length; k++) if (!Number.isFinite(ground[k])) ground[k] = top; // no terrain there: the top of the model
    if (zTop > top) { nz = Math.max(1, Math.ceil((zTop - zLow) / dz)); while (nx * ny * nz > maxCells) { dz *= 1.25; nz = Math.max(1, Math.ceil((zTop - zLow) / dz)); coarsened = true; } }
  }
  const z0 = zLow, n = nx * ny * nz, value = new Float64Array(n), oreT = new Float32Array(n), metalU = new Float64Array(n), metalU2 = new Float64Array(n) /* the by-product's metal in the ore (#1917) */, rockT = new Float32Array(n), modelT = new Float32Array(n);
  const nAlso = good.length && Array.isArray(good[0].also) ? good[0].also.length : 0; // #2995 — other grades: metal and ore tonnes with a grade, per entry
  const metalA = Array.from({ length: nAlso }, () => new Float64Array(n)), oreA = Array.from({ length: nAlso }, () => new Float64Array(n));
  const oreThin = new Float32Array(n), oreExtrap = new Float32Array(n); // #1354 — ore resting on one hole / classed extrapolated or unsupported
  const oreBeyond = new Float32Array(n); // TASKS.csv #2435 — ore in blocks the estimate flagged above or below every sample informing them (#2417)
  const oreFromLog = new Float32Array(n); // TASKS.csv #2748 — the ore's metal from a picked log's readings (the estimate's cell.fromLog, #2721)
  const oreNearUns = new Float32Array(n); // TASKS.csv #2596 — ore in blocks whose nearest drilling was never sampled (the estimate's flag)
  const rockV = new Float32Array(n), modelV = new Float32Array(n); // #2437 — volumes: the tonnes of a cell follow the density of each part
  const rockW = new Float32Array(n); // #2597 — the weathered tonnes of each cell
  const wBase = new Float64Array(nx * ny).fill(NaN); // #2597 — the elevation of the weathered zone's base per column
  if (dW) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const d = weathered.depthAt(x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy); if (Number.isFinite(d) && d > 0) wBase[j * nx + i] = ground[j * nx + i] - d; }
  const wPart = (col, lo, hi) => { const b = wBase[col]; return Number.isFinite(b) && hi > lo ? Math.max(0, hi - Math.max(lo, b)) / (hi - lo) : 0; }; // the share of [lo, hi] in the weathered zone
  const at = (i, j, k) => k * nx * ny + j * nx + i;
  // every cell starts as barren rock below the ground
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const g = ground[j * nx + i];
    for (let k = 0; k < nz; k++) {
      const f = Math.min(1, Math.max(0, (g - (z0 + k * dz)) / dz));
      if (f <= 0) break;
      const v = f * dx * dy * dz, zb = z0 + k * dz, fw = dW ? wPart(j * nx + i, zb, Math.min(zb + dz, g)) : 0, t = v * (fw * (dW || 0) + (1 - fw) * wd), q = at(i, j, k); // fw: #2597
      rockT[q] = t; rockV[q] = v; rockW[q] = v * fw * (dW || 0); value[q] = -t * miningCost;
    }
  }
  // TASKS.csv #1616 — an estimate not clipped to the ground leaves blocks in the air; the ore-grade ones are counted so the
  // pane can say what the pit never saw (a block only partly above the ground keeps its part below)
  let oreAboveGroundT = 0, oreAboveGroundBlocks = 0;
  const gAt = (x, y) => { const i = Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / dx))), j = Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / dy))); return ground[j * nx + i]; };
  // each block replaces the barren rock it overlaps, per overlapped cell
  good.forEach((c) => {
    if (cellIsOre(c, economics, processingCost) && c.z - c.dz / 2 >= gAt(c.x, c.y) - 1e-6) { oreAboveGroundT += c.dx * c.dy * c.dz * (Number.isFinite(c.coverage) ? c.coverage : 1) * (ownDensity(c, true) ?? density); oreAboveGroundBlocks++; } // #4885: its code's density, as in the pit
    const span = (lo, hi, o, d, N) => [Math.max(0, Math.floor((lo - o) / d)), Math.min(N - 1, Math.ceil((hi - o) / d) - 1)];
    const [i0, i1] = span(c.x - c.dx / 2, c.x + c.dx / 2, x0, dx, nx), [j0, j1] = span(c.y - c.dy / 2, c.y + c.dy / 2, y0, dy, ny), [k0, k1] = span(c.z - c.dz / 2, c.z + c.dz / 2, z0, dz, nz);
    const cover = Number.isFinite(c.coverage) ? c.coverage : 1, margin = cellMargin(c, economics, miningCost, processingCost), ore = cellIsOre(c, economics, processingCost); // #4878: a typed cut-off's ore may lose money (margin below -miningCost): still ore
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = at(i, j, k);
      if (!rockT[q]) continue; // in the air
      const ox = Math.min(c.x + c.dx / 2, x0 + (i + 1) * dx) - Math.max(c.x - c.dx / 2, x0 + i * dx), oy = Math.min(c.y + c.dy / 2, y0 + (j + 1) * dy) - Math.max(c.y - c.dy / 2, y0 + j * dy);
      const zb = z0 + k * dz, g = ground[j * nx + i], oz = Math.min(c.z + c.dz / 2, Math.min(zb + dz, g)) - Math.max(c.z - c.dz / 2, zb);
      if (ox <= 0 || oy <= 0 || oz <= 0) continue;
      const v = Math.min(rockV[q] - modelV[q], ox * oy * oz * cover);
      if (v <= 0) continue;
      const lo = Math.max(c.z - c.dz / 2, zb), fw = dW ? wPart(j * nx + i, lo, lo + oz) : 0; // #2597 — the block's part in the weathered zone
      const own = ownDensity(c, ore); // TASKS.csv #2647 — the block's code's density (lib/densityByCode.js), ore or waste
      const barren = v * (fw * (dW || 0) + (1 - fw) * wd), t = v * (fw * (dW || 0) + (1 - fw) * (own ?? (ore ? density : wd))); // #2437
      modelV[q] += v; modelT[q] += t; rockT[q] += t - barren;
      value[q] += barren * miningCost + t * margin; // it was counted as barren: take that back
      if (ore) { oreT[q] += t; metalU[q] += t * c.value; if (c.by > 0) metalU2[q] += t * c.by; for (let a = 0; a < nAlso; a++) { const v = c.also[a]; if (Number.isFinite(v)) { metalA[a][q] += t * v; oreA[a][q] += t; } } /* #2995 */ if (oneHoleBlock(c)) oreThin[q] += t; /* #1617 */ if (c.support === "extrapolated" || c.support === "unsupported") oreExtrap[q] += t; if (c.beyond === "above" || c.beyond === "below") oreBeyond[q] += t; /* #2435 */ if (c.nearUnsampled) oreNearUns[q] += t; if (c.fromLog > 0) oreFromLog[q] += t * c.value * c.fromLog; /* #2748 */ /* #2596 */ }
    }
  });
  // TASKS.csv #2665 (follow-up of #2593, review #2486 WA lithium) — an optional limit: the pit may not reach further than limitM metres in plan
  // from the block model's columns. The shell spread over 70 ha around a 25 ha model, costing as barren the drilled rock the model never saw;
  // a column beyond the limit cannot be mined at all (a block whose slope would need it stays in the ground). null: no limit, as before.
  let limitedCols = 0;
  if (limitM != null && Number.isFinite(limitM) && limitM >= 0) {
    const inModel = new Uint8Array(nx * ny), allowed = new Uint8Array(nx * ny), slab = nx * ny;
    for (let q = 0; q < modelV.length; q++) if (modelV[q] > 0) inModel[q % slab] = 1;
    const ri = Math.ceil(limitM / dx), rj = Math.ceil(limitM / dy);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!inModel[j * nx + i]) continue;
      for (let b = Math.max(0, j - rj); b <= Math.min(ny - 1, j + rj); b++) for (let a2 = Math.max(0, i - ri); a2 <= Math.min(nx - 1, i + ri); a2++) {
        if (Math.hypot((a2 - i) * dx, (b - j) * dy) <= limitM + 1e-9) allowed[b * nx + a2] = 1;
      }
    }
    for (let c = 0; c < slab; c++) {
      if (allowed[c]) continue;
      let any = false;
      for (let k = 0; k < nz; k++) { const q = k * slab + c; if (rockT[q] > 0) { value[q] = -1e15; any = true; } }
      if (any) limitedCols++;
    }
  }
  return { limitM: limitM != null && Number.isFinite(limitM) ? limitM : null, limitedCols /* #2665 */, nx, ny, nz, x0, y0, z0, dx, dy, dz, ground, value, oreT, metalU, metalU2, metalA, oreA /* #2995 */, rockT, modelT, oreThin, oreExtrap, oreBeyond, oreNearUns /* #2596 */, oreFromLog /* #2748 */, rockW /* #2597 */, weatheredDensity: dW, missed, line /* #6067 */, coarsened, topAssumed, oreAboveGroundT, oreAboveGroundBlocks, askedSize, modelCell, modelCellZ, atModelBase: z0 <= modelBase + 1e-6 };
}

// ---------- the solve ----------
// Maximum closure as a minimum cut on the blocks that can matter (paying blocks and the cones over them). Dinic in typed arrays,
// iterative: arcs of infinite capacity from a block to the blocks it needs. onProgress(phases) only says it is alive.
// upper: TASKS.csv #2439 (review #2325, WA uranium) — { rl, slopeDeg }: blocks whose centre is at or above that RL take that slope (a flatter wall in
// soft cover over the ore horizon); the precedence is transitive, so the cone from a deep block flattens where it passes the RL
export function solvePit(grid, slopeDeg, { onProgress = null, sectorSlopes = null, upper = null } = {}) {
  const { nx, ny, nz, dx, dy, dz, value, rockT } = grid;
  const arcsLow = precedenceArcs(dx, dy, dz, slopeDeg, null, sectorSlopes); // #1881
  const arcsUp = upper && upper.slopeDeg > 0 && upper.slopeDeg < 90 && Number.isFinite(upper.rl) ? precedenceArcs(dx, dy, dz, upper.slopeDeg, null, null) : null;
  const kSplit = arcsUp ? Math.max(0, Math.ceil((upper.rl - (grid.z0 ?? 0)) / dz - 0.5)) : Infinity; // the first level whose centre is at or above the RL
  const arcsOf = (k) => (k >= kSplit ? arcsUp : arcsLow);
  const n = nx * ny * nz, id = new Int32Array(n).fill(-1), list = [];
  // TASKS.csv #6068 — a slope step is left out of the pattern when two shorter ones imply it, and the cell between them may be air: the rock behind it was
  // then never asked for (a cliff past open ground was left standing over the pit). An empty cell with rock in its own cone passes the slope on, at no
  // cost; any other empty cell stays out, so ground no steeper than the walls takes no more memory. air: 1 = an empty cell to keep
  const air = new Uint8Array(n);
  for (let k = nz - 2; k >= 0; k--) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = k * nx * ny + j * nx + i;
    if (rockT[q] > 0) continue;
    for (const [a, b, l] of arcsOf(k)) {
      const K = k + l, I = i + a, J = j + b;
      if (K >= nz || I < 0 || J < 0 || I >= nx || J >= ny) continue;
      const p = K * nx * ny + J * nx + I;
      if (rockT[p] > 0 || air[p]) { air[q] = 1; break; }
    }
  }
  // from the top down in reverse: a paying block, or anything a kept block needs
  const need = new Uint8Array(n);
  for (let q = 0; q < n; q++) if (value[q] > 0) need[q] = 1;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = k * nx * ny + j * nx + i;
    if (!need[q]) continue;
    for (const [a, b, l] of arcsOf(k)) {
      const K = k + l, I = i + a, J = j + b;
      if (K >= nz || I < 0 || J < 0 || I >= nx || J >= ny) continue;
      const p = K * nx * ny + J * nx + I;
      if (rockT[p] > 0 || air[p]) need[p] = 1;
    }
  }
  for (let q = 0; q < n; q++) if (need[q] && (rockT[q] > 0 || air[q])) { id[q] = list.length; list.push(q); }
  const N = list.length, S = N, T = N + 1, V = N + 2;
  if (!N) return { mined: new Uint8Array(n), nodes: 0, arcs: 0, profit: 0 };
  // count arcs, then fill a compressed adjacency with each arc's reverse beside it
  const INF = 1e300;
  let m = 0;
  for (let u = 0; u < N; u++) {
    const q = list[u], k = Math.floor(q / (nx * ny)), j = Math.floor((q - k * nx * ny) / nx), i = q - k * nx * ny - j * nx;
    if (value[q] !== 0) m++;
    for (const [a, b, l] of arcsOf(k)) { const K = k + l, I = i + a, J = j + b; if (K < nz && I >= 0 && J >= 0 && I < nx && J < ny && id[K * nx * ny + J * nx + I] >= 0) m++; }
  }
  const head = new Int32Array(V).fill(-1), next = new Int32Array(2 * m), to = new Int32Array(2 * m), cap = new Float64Array(2 * m);
  let e = 0;
  const add = (u, v, c) => { to[e] = v; cap[e] = c; next[e] = head[u]; head[u] = e++; to[e] = u; cap[e] = 0; next[e] = head[v]; head[v] = e++; };
  let positive = 0;
  for (let u = 0; u < N; u++) {
    const q = list[u], k = Math.floor(q / (nx * ny)), j = Math.floor((q - k * nx * ny) / nx), i = q - k * nx * ny - j * nx, v = value[q];
    if (v > 0) { add(S, u, v); positive += v; } else if (v < 0) add(u, T, -v);
    for (const [a, b, l] of arcsOf(k)) { const K = k + l, I = i + a, J = j + b; if (K < nz && I >= 0 && J >= 0 && I < nx && J < ny) { const w = id[K * nx * ny + J * nx + I]; if (w >= 0) add(u, w, INF); } }
  }
  const level = new Int32Array(V), cur = new Int32Array(V), queue = new Int32Array(V), pathE = new Int32Array(V);
  let flow = 0, phases = 0;
  const bfs = () => {
    level.fill(-1); level[S] = 0;
    let qh = 0, qt = 0; queue[qt++] = S;
    while (qh < qt) {
      const u = queue[qh++];
      for (let x = head[u]; x !== -1; x = next[x]) if (cap[x] > 1e-9 && level[to[x]] < 0) { level[to[x]] = level[u] + 1; queue[qt++] = to[x]; }
    }
    return level[T] >= 0;
  };
  while (bfs()) {
    phases++;
    if (onProgress && phases % 8 === 0) onProgress(phases);
    cur.set(head);
    // blocking flow: walk forward, push when the sink is reached, retreat from a dead end
    let u = S, depth = 0;
    for (;;) {
      if (u === T) {
        let f = Infinity, b = 0;
        for (let d = 0; d < depth; d++) if (cap[pathE[d]] < f) { f = cap[pathE[d]]; b = d; }
        for (let d = 0; d < depth; d++) { cap[pathE[d]] -= f; cap[pathE[d] ^ 1] += f; }
        flow += f;
        depth = b; u = to[pathE[b] ^ 1]; // back to the tail of the first saturated arc
        continue;
      }
      let x = cur[u];
      while (x !== -1 && !(cap[x] > 1e-9 && level[to[x]] === level[u] + 1)) x = next[x];
      cur[u] = x;
      if (x !== -1) { pathE[depth++] = x; u = to[x]; continue; }
      if (u === S) break;
      level[u] = -1; // dead end
      depth--;
      u = to[pathE[depth] ^ 1];
    }
  }
  // after the last search, level >= 0 marks what the source still reaches: the mined blocks
  const mined = new Uint8Array(n);
  let profit = 0;
  for (let u = 0; u < N; u++) if (level[u] >= 0 && rockT[list[u]] > 0 /* #6068 */) { mined[list[u]] = 1; profit += value[list[u]]; }
  return { mined, nodes: N, arcs: m, phases, profit, positive, flow };
}

// ---------- what comes out ----------
// totals inside the pit; metal in the block values' own grade x tonnes (mean grade = metalU / oreT)
export function pitSummary(grid, mined) {
  let oreT = 0, rockT = 0, metalU = 0, metalU2 = 0, modelT = 0, money = 0, blocks = 0, thin = 0, extrap = 0, beyond = 0, nearUns = 0, fromLog = 0, weath = 0;
  for (let q = 0; q < mined.length; q++) {
    if (!mined[q]) continue;
    blocks++; oreT += grid.oreT[q]; rockT += grid.rockT[q]; metalU += grid.metalU[q]; metalU2 += grid.metalU2?.[q] || 0; modelT += grid.modelT[q]; money += grid.value[q];
    thin += grid.oreThin?.[q] || 0; extrap += grid.oreExtrap?.[q] || 0; beyond += grid.oreBeyond?.[q] || 0; nearUns += grid.oreNearUns?.[q] || 0; /* #2596 */ fromLog += grid.oreFromLog?.[q] || 0; /* #2748 */ weath += grid.rockW?.[q] || 0;
  }
  const wasteT = rockT - oreT;
  // #2995 — each other grade over the ore: its mean over the ore tonnes that have one, and the share of the ore they are
  const also = (grid.metalA || []).map((m, a) => { let mt = 0, ot = 0; for (let q = 0; q < mined.length; q++) if (mined[q]) { mt += m[q]; ot += grid.oreA[a][q]; } return { meanGrade: ot > 0 ? mt / ot : null, oreShare: oreT > 0 ? ot / oreT : 0, metalU: mt /* #3311 */ }; });
  return { blocks, oreT, wasteT, rockT, stripRatio: oreT > 0 ? wasteT / oreT : null, meanGrade: oreT > 0 ? metalU / oreT : null, metalU, metalU2, also, meanGrade2: oreT > 0 ? metalU2 / oreT : null /* #1917 */, money, barrenShare: rockT > 0 ? 1 - modelT / rockT : 0,
    oreSingleHoleShare: oreT > 0 ? thin / oreT : 0, oreExtrapolatedShare: oreT > 0 ? extrap / oreT : 0, oreBeyondSampleShare: oreT > 0 ? beyond / oreT : 0, oreNearUnsampledShare: oreT > 0 ? nearUns / oreT : 0 /* #2596 */, oreFromLogMetalShare: metalU > 0 ? fromLog / metalU : 0 /* #2748 — of the metal, as Grade-tonnage's column */, weatheredT: weath }; // #1354; beyond: #2435; weatheredT: #2597
}

// The pit as a surface over column centres: the floor of each mined column, the ground elsewhere, drawn only where it touches
// the pit. World E, N, Z. -> { positions: Float64Array, indices: Uint32Array, floors, maxDepth, touchesBase, touchesEdge }
export function pitSurface(grid, mined) {
  const { nx, ny, nz, x0, y0, z0, dx, dy, dz, ground } = grid;
  const floor = new Float64Array(nx * ny).fill(NaN);
  let touchesBase = false, touchesEdge = false, maxDepth = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      if (!mined[k * nx * ny + j * nx + i]) continue;
      const c = j * nx + i, zf = z0 + k * dz;
      floor[c] = zf; if (k === 0 && grid.atModelBase !== false) touchesBase = true; // #1751 — the grid's base is the model's, not merely the deepest paying block
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) touchesEdge = true;
      if (ground[c] - zf > maxDepth) maxDepth = ground[c] - zf;
      break;
    }
  }
  // #6067 — or ground past the grid's edge that a wall of this pit reaches, with open ground between
  if (!touchesEdge && grid.missed?.length) { const floors = []; for (let c = 0; c < floor.length; c++) if (Number.isFinite(floor[c])) floors.push({ x: x0 + ((c % nx) + 0.5) * dx, y: y0 + (Math.floor(c / nx) + 0.5) * dy, z: floor[c] }); touchesEdge = meetsOutside(floors, grid.missed, grid.line); }
  const nodeOf = new Int32Array(nx * ny).fill(-1), pos = [], idx = [];
  const node = (c) => {
    if (nodeOf[c] < 0) { const j = Math.floor(c / nx), i = c - j * nx; nodeOf[c] = pos.length / 3; pos.push(x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy, Number.isFinite(floor[c]) ? floor[c] : ground[c]); }
    return nodeOf[c];
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (!(Number.isFinite(floor[a]) || Number.isFinite(floor[b]) || Number.isFinite(floor[c]) || Number.isFinite(floor[d]))) continue;
    idx.push(node(a), node(b), node(d), node(a), node(d), node(c));
  }
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), maxDepth, touchesBase, touchesEdge };
}

// TASKS.csv #1608 — the pit AS DRAWN: its separate parts (4-connected mined columns) with ore, waste, strip and depth each, how
// many blocks deep it is, and the wall angles its block steps make (floor to floor between axis-neighbouring columns, by the
// sector the step faces: N / S / E / W), which is what the mesh shows; wallAngles() is the arc pattern's figure over 32 benches, which a
// pit one or two blocks deep never reaches. -> { pits: [{ columns, oreT, wasteT, rockT, money, stripRatio, maxDepth, blocksDeep }]
// (largest ore first), blocksDeep, drawnWalls: { flattest, steepest, bySector (median step) } | null }
export function pitParts(grid, mined) {
  const { nx, ny, nz, dx, dy, dz, ground, z0 } = grid, NC = nx * ny;
  const floor = new Float64Array(NC).fill(NaN);
  for (let c = 0; c < NC; c++) for (let k = 0; k < nz; k++) if (mined[k * NC + c]) { floor[c] = z0 + k * dz; break; }
  const label = new Int32Array(NC).fill(-1), pits = [];
  for (let s = 0; s < NC; s++) {
    if (!Number.isFinite(floor[s]) || label[s] >= 0) continue;
    const id = pits.length, stack = [s], part = { columns: 0, oreT: 0, wasteT: 0, rockT: 0, money: 0, metalU: 0, metalU2: 0, maxDepth: 0 };
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    label[s] = id;
    while (stack.length) {
      const c = stack.pop(); part.columns++;
      { const jj = Math.floor(c / nx), ii = c - jj * nx; if (ii < i0) i0 = ii; if (ii > i1) i1 = ii; if (jj < j0) j0 = jj; if (jj > j1) j1 = jj; }
      const depth = ground[c] - floor[c]; if (depth > part.maxDepth) part.maxDepth = depth;
      for (let k = 0; k < nz; k++) { const q = k * NC + c; if (!mined[q]) continue; part.oreT += grid.oreT[q]; part.rockT += grid.rockT[q]; part.money += grid.value[q]; part.metalU += grid.metalU[q]; part.metalU2 += grid.metalU2?.[q] || 0; }
      const j = Math.floor(c / nx), i = c - j * nx;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const p = jj * nx + ii; if (Number.isFinite(floor[p]) && label[p] < 0) { label[p] = id; stack.push(p); } }
    }
    part.wasteT = part.rockT - part.oreT; part.stripRatio = part.oreT > 0 ? part.wasteT / part.oreT : null; part.blocksDeep = Math.max(1, Math.round(part.maxDepth / dz));
    part.boxM = [(i1 - i0 + 1) * dx, (j1 - j0 + 1) * dy]; // its plan extent (#1926)
    part.meanGrade = part.oreT > 0 ? part.metalU / part.oreT : null; // #1929
    part.meanGrade2 = part.oreT > 0 ? part.metalU2 / part.oreT : null; // #1917
    pits.push(part);
  }
  pits.sort((a, b) => b.oreT - a.oreT);
  const zOf = (c) => (Number.isFinite(floor[c]) ? floor[c] : ground[c]);
  let flattest = Infinity, steepest = -Infinity, steps = 0;
  const bySectorSteps = {};
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i;
    for (const [a, b] of [[1, 0], [0, 1]]) { // axis neighbours: the mesh's faces run along the grid, a diagonal step is no wall
      const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const p = jj * nx + ii;
      if (!Number.isFinite(floor[c]) && !Number.isFinite(floor[p])) continue;
      const dzv = zOf(c) - zOf(p); if (Math.abs(dzv) < 1e-6) continue;
      // at the rim, a floor a few metres under the neighbouring ground is the pit daylighting, not a wall: a rim step counts
      // from half a level up
      if ((!Number.isFinite(floor[c]) || !Number.isFinite(floor[p])) && Math.abs(dzv) < 0.5 * dz) continue;
      const deg = (Math.atan2(Math.abs(dzv), Math.hypot(a * dx, b * dy)) * 180) / Math.PI;
      const sign = dzv < 0 ? 1 : -1; // the wall faces from the deeper column towards the shallower
      const sector = sectorOfBearing((Math.atan2(sign * a * dx, sign * b * dy) * 180) / Math.PI);
      if (deg < flattest) flattest = deg; if (deg > steepest) steepest = deg; steps++;
      (bySectorSteps[sector] || (bySectorSteps[sector] = [])).push(deg);
    }
  }
  const med = (arr) => { const a = arr.slice().sort((p, q) => p - q); return a[a.length >> 1]; };
  const drawnWalls = steps ? { flattest, steepest, bySector: Object.fromEntries(Object.entries(bySectorSteps).map(([k, v]) => [k, med(v)])) } : null;
  return { pits, blocksDeep: pits.reduce((m, p) => Math.max(m, p.blocksDeep), 0), drawnWalls };
}

// TASKS.csv #2597 — the weathered zone of the pit's inputs: { density, thicknessM } (a depth below the ground everywhere) or { density, points:
// [{ x, y, depth }] } (the base logged in each hole, interpolated between the 4 nearest as the collar ground is). -> { depthAt, density } | null
export function weatheredOf(w) {
  if (!w || !(w.density > 0)) return null;
  if (w.thicknessM > 0) return { density: w.density, depthAt: () => w.thicknessM };
  const pts = (w.points || []).filter((p) => [p.x, p.y, p.depth].every(Number.isFinite)).map((p) => ({ x: p.x, y: p.y, z: p.depth }));
  const at = pts.length ? idwGround(pts) : null; // #2584: depths, not collars
  return at ? { density: w.density, depthAt: at } : null;
}
// TASKS.csv #3313 (review Galore Creek) — with no terrain the pit stands on a surface interpolated between the collars (#1353), and on a
// property of far-flung holes much of the pit is far from any of them: 42 % of the columns over 300 m away, the rim climbing towards one hole
// 1 km off, unsaid. The mined columns farther than `reachM` (one hole spacing: the collars' median nearest-neighbour distance, at least
// 300 m) from every collar, with the waste they hold and the ground's range over them. -> { reachM, cols, colsAll, wasteShare, wasteT,
// groundMin, groundMax } or null
export function farFromCollars(grid, mined, collars) {
  const P = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y));
  if (!grid || !mined || !P.length) return null;
  let nn = [];
  if (P.length > 1) for (let i = 0; i < P.length; i++) { let b = Infinity; for (let j = 0; j < P.length; j++) if (j !== i) { const d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y); if (d < b) b = d; } nn.push(b); }
  nn = nn.sort((a, b) => a - b);
  const reachM = Math.max(300, nn.length ? nn[nn.length >> 1] : 0);
  const { nx, ny, nz, x0, y0, dx, dy, ground } = grid, NC = nx * ny;
  let cols = 0, colsAll = 0, wasteT = 0, wasteAll = 0, gMin = Infinity, gMax = -Infinity;
  for (let c = 0; c < NC; c++) {
    let w = 0, any = false;
    for (let k = 0; k < nz; k++) { const q = k * NC + c; if (mined[q]) { any = true; w += grid.rockT[q] - grid.oreT[q]; } }
    if (!any) continue;
    colsAll++; wasteAll += w;
    const x = x0 + ((c % nx) + 0.5) * dx, y = y0 + (Math.floor(c / nx) + 0.5) * dy;
    let near = Infinity;
    for (const p of P) { const d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; if (near <= reachM) break; } }
    if (near <= reachM) continue;
    cols++; wasteT += w;
    const g = ground?.[c];
    if (Number.isFinite(g)) { if (g < gMin) gMin = g; if (g > gMax) gMax = g; }
  }
  if (!colsAll) return null;
  return { reachM, cols, colsAll, wasteT, wasteShare: wasteAll > 0 ? wasteT / wasteAll : 0, groundMin: Number.isFinite(gMin) ? gMin : null, groundMax: Number.isFinite(gMax) ? gMax : null };
}
// the whole run, for the worker and the tests. inputs: { cells, unit, price, priceUnit, recovery, miningCost, processingCost, density, slopeDeg, revenueFactor, size }; ground as for buildPitGrid
export function runPitShell(inputs, { groundAt = null, collars = null, survey = null, onProgress = null } = {}) { // survey: #3582
  const economics = pitEconomics(inputs);
  if (!economics) return { failed: "units" };
  if (economics.byFailed) return { failed: "by-units" }; // #1917
  if (economics.alsoFailed) return { failed: "also-units", which: economics.alsoFailed - 1 }; // #3311 — a priced grade in units no price fits
  // TASKS.csv #1917 — the by-product's grades joined to the blocks; another grid matches no block and is refused
  let cells = inputs.cells, byMatched = null;
  if (inputs.by) { const j = joinByProduct(cells, inputs.byCells); if (!j.matched) return { failed: "by-grid" }; cells = j.cells; byMatched = j.matched / cells.length; }
  // #2986 part 2 — the penalty lines' grades on the blocks (each line's own model, joined by centre)
  let penMatched = null;
  if (inputs.priceBasis === "product" && inputs.penaltyCells?.length) { const j = joinAlso(cells, inputs.penaltyCells, "pen"); const miss = j.matched.indexOf(0); if (miss >= 0) return { failed: "pen-grid", which: miss }; /* #4879: it would charge nothing */ cells = j.cells; penMatched = j.matched.map((n) => (cells.length ? n / cells.length : 0)); }
  // #2995 — other grades of the same blocks (not priced: reported only)
  let alsoInfo = null;
  if (inputs.alsoCells?.length) { const j = joinAlso(cells, inputs.alsoCells); const miss = pricedMiss(inputs, j.matched); if (miss >= 0) return { failed: "also-grid", which: miss }; cells = j.cells; alsoInfo = inputs.alsoCells.map((a, k) => ({ label: a.label, unit: a.unit || "", element: a.element || null, matchedShare: cells.length ? j.matched[k] / cells.length : 0 })); }
  // TASKS.csv #2276 — collars drilled from underground are not the ground: a pit cut from the cuddies (2.38 Moz, $2.94B, 50-320 m below the real
  // surface) is refused, with the counts, instead of being priced
  // TASKS.csv #6082 — and collars whose elevation is not ground (0 m, or assumed at import) never make it: too few real ones, and it is the model's top
  const between = groundAt ? null : collarSurface(collars, survey || undefined); // survey: #3582
  if (between?.why === "underground") return { failed: "underground", underground: between.underground };
  const fromCollars = between?.at || null; // #1353
  const fromModel = !groundAt && !fromCollars ? modelTopGround(cells) : null; // #1850 — the model's own column tops, never one flat plane
  const grid = buildPitGrid(cells, { size: inputs.size, slopeDeg: inputs.slopeDeg, sectorSlopes: inputs.sectorSlopes, density: inputs.density, wasteDensity: inputs.wasteDensity, weathered: weatheredOf(inputs.weathered) /* #2597 */, limitM: inputs.limitM ?? null /* #2665 */, upperSlope: inputs.upperSlope || null /* #4876 */, economics, miningCost: inputs.miningCost, processingCost: inputs.processingCost, groundAt: groundAt || fromCollars || fromModel });
  if (!grid) return { failed: "no-cells" };
  if (grid.empty) return { empty: true, cutoff: economics.cutoff, cell: [] };
  const flat = slopeWithoutPattern(grid, inputs);
  if (flat != null) return { failed: "slope", slopeDeg: flat, cell: [grid.dx, grid.dz] };
  const groundSource = groundAt ? "terrain" : fromCollars ? "collars" : "model top";
  const solve = solvePit(grid, inputs.slopeDeg, { onProgress, sectorSlopes: inputs.sectorSlopes, upper: inputs.upperSlope || null /* #2439 */ }); // #1881
  const summary = pitSummary(grid, solve.mined);
  if (!summary.blocks) return { empty: true, cutoff: economics.cutoff, cell: [grid.dx, grid.dy, grid.dz], groundSource };
  const farGround = groundSource === "collars" ? farFromCollars(grid, solve.mined, between.rows) : null; // #3313; only the collars with a real elevation: #6082
  // #1917 — the by-product's figures: its metal, mean grade over the ore, its share of the revenue, and how many blocks carried it
  // #3311 — the priced 'report too' grades' revenue, so every share is of the revenue over all the priced metals
  const rA = (economics.alsoPriced || []).map((p, k) => (p ? (summary.also[k]?.metalU || 0) * p.revenuePerGrade : 0)), rAll = summary.metalU * economics.revenuePerGrade + (economics.by ? summary.metalU2 * economics.by.revenuePerGrade : 0) + rA.reduce((t, x) => t + x, 0);
  const by = economics.by ? (() => { const r2 = summary.metalU2 * economics.by.revenuePerGrade; return { metalU: summary.metalU2, meanGrade: summary.meanGrade2, metalUnit: economics.by.metalUnit, metalFactor: economics.by.metalFactor, cutoff: economics.by.cutoff, revenueShare: rAll > 0 ? r2 / rAll : 0 /* #3311: of every priced metal (was r1 + r2) */, matchedShare: byMatched }; })() : null;
  const alsoGrades = alsoInfo ? alsoInfo.map((a, k) => { const p = economics.alsoPriced?.[k]; return { ...a, meanGrade: summary.also[k]?.meanGrade ?? null, oreShare: summary.also[k]?.oreShare ?? 0, ...(p ? { priced: { metalU: summary.also[k]?.metalU || 0, metalUnit: p.metalUnit, metalFactor: p.metalFactor, cutoff: p.cutoff, revenueShare: rAll > 0 ? rA[k] / rAll : 0 } } : {}) /* #3311 */ }; }) : null; // #2995
  return { ...summary, farGround /* #3313 */, alsoGrades, penaltyMatched: penMatched /* #2986 part 2 */, productT: economics.product ? summary.oreT * economics.product.yieldPct / 100 : null, ...pitSurface(grid, solve.mined), by, parts: pitParts(grid, solve.mined) /* #1608 */, limitM: grid.limitM, limitedCols: grid.limitedCols /* #2665 */, oreAboveGroundT: grid.oreAboveGroundT, oreAboveGroundBlocks: grid.oreAboveGroundBlocks /* #1616 */, askedSize: grid.askedSize, modelCellM: grid.modelCell, modelCellZM: grid.modelCellZ /* #2110 */ /* #1610 */, cutoff: economics.cutoff, cutoffTyped: !!economics.cutoffTyped, breakEven: economics.breakEven ?? null /* #2986 */, metalUnit: economics.metalUnit, metalFactor: economics.metalFactor, cell: [grid.dx, grid.dy, grid.dz], grid: [grid.nx, grid.ny, grid.nz], walls: wallAngles(grid.dx, grid.dy, grid.dz, inputs.slopeDeg, null, inputs.sectorSlopes) /* levels: #2985 */, upperWalls: inputs.upperSlope?.slopeDeg > 0 && inputs.upperSlope.slopeDeg < 90 ? wallAngles(grid.dx, grid.dy, grid.dz, inputs.upperSlope.slopeDeg) : null /* #2985 */, groundSource, nodes: solve.nodes, arcs: solve.arcs, topAssumed: grid.topAssumed / (grid.nx * grid.ny), coarsened: grid.coarsened };
}

// TASKS.csv #1875 — what a shell is worth at the ENTERED price (#1609 valued a revenue-factor shell at the scaled price): the
// mined cells' metal at the base revenue, less processing on their ore and mining on all their rock, with the shell's own
// ore / waste split (a block the lower price sent to waste stays waste here)
export function pitValueAt(grid, mined, economics, miningCost, processingCost) {
  let money = 0;
  for (let q = 0; q < mined.length; q++) if (mined[q]) money += grid.metalU[q] * economics.revenuePerGrade + (economics.by && grid.metalU2 ? grid.metalU2[q] * economics.by.revenuePerGrade : 0) /* #1917 */ + (economics.alsoPriced && grid.metalA ? economics.alsoPriced.reduce((t, p, a) => t + (p && grid.metalA[a] ? grid.metalA[a][q] * p.revenuePerGrade : 0), 0) : 0) /* #3311 */ - grid.oreT[q] * processingCost - grid.rockT[q] * miningCost;
  return money;
}

// TASKS.csv #1875 — NESTED PITS: the shell at each revenue factor on ONE grid (the largest factor's, so every shell is a subset of
// the next), each valued at the entered price, and a schedule: the shells mined in turn as pushbacks, each from the top bench
// down, at `rate` tonnes of rock a year, every cell's cash discounted at `discountPct` a year from the time it is mined (the
// cumulative rock before it, over the rate). -> { runs: [{ rf, ...summary, moneyBase, years, npv, undiscounted, positions, indices,
// ... }], yearly: [{ year, rockT, oreT, cash }], cell, grid, groundSource, bestNpv, bestMoney } or { failed } / { empty }
export function runPitSeries(inputs, rfs, { groundAt = null, collars = null, survey = null, rate = null, discountPct = null, onProgress = null } = {}) {
  const base = pitEconomics({ ...inputs, revenueFactor: 1 });
  if (!base) return { failed: "units" };
  if (base.byFailed) return { failed: "by-units" }; // #1917
  let cells = inputs.cells;
  if (inputs.by) { const j = joinByProduct(cells, inputs.byCells); if (!j.matched) return { failed: "by-grid" }; cells = j.cells; } // #1917
  if (inputs.priceBasis === "product" && inputs.penaltyCells?.length) { const j = joinAlso(cells, inputs.penaltyCells, "pen"); const miss = j.matched.indexOf(0); if (miss >= 0) return { failed: "pen-grid", which: miss }; cells = j.cells; } // #2986 part 2; #4879
  if (inputs.alsoCells?.length) { const j = joinAlso(cells, inputs.alsoCells); const miss = pricedMiss(inputs, j.matched); if (miss >= 0) return { failed: "also-grid", which: miss }; cells = j.cells; } // #3084 — the shell's other grades: each run's summary carries them (also)
  const list = [...new Set(rfs.filter((r) => Number.isFinite(r) && r > 0))].sort((a, b) => a - b);
  if (!list.length) return { failed: "factors" };
  const between = groundAt ? null : collarSurface(collars, survey || undefined); // #6082
  if (between?.why === "underground") return { failed: "underground", underground: between.underground }; // #2276
  const fromCollars = between?.at || null, ground = groundAt || fromCollars || modelTopGround(cells); // model top: #1850
  const eco = (rf) => pitEconomics({ ...inputs, revenueFactor: rf });
  const topRf = list[list.length - 1];
  const top = buildPitGrid(cells, { size: inputs.size, slopeDeg: inputs.slopeDeg, sectorSlopes: inputs.sectorSlopes, density: inputs.density, wasteDensity: inputs.wasteDensity, weathered: weatheredOf(inputs.weathered) /* #2597 */, limitM: inputs.limitM ?? null /* #2665 */, upperSlope: inputs.upperSlope || null /* #4876 */, economics: eco(topRf), miningCost: inputs.miningCost, processingCost: inputs.processingCost, groundAt: ground });
  if (!top) return { failed: "no-cells" };
  if (top.empty) return { empty: true, cutoff: base.cutoff };
  const flat = slopeWithoutPattern(top, inputs);
  if (flat != null) return { failed: "slope", slopeDeg: flat, cell: [top.dx, top.dz] };
  const fixed = { nx: top.nx, ny: top.ny, nz: top.nz, x0: top.x0, y0: top.y0, z0: top.z0, dx: top.dx, dy: top.dy, dz: top.dz, ground: top.ground, topAssumed: top.topAssumed, coarsened: top.coarsened, missed: top.missed, line: top.line /* #6067 */ };
  // every shell is reported and valued on the ENTERED price's grid: its ore / waste decisions and cash per cell (#1609)
  const baseGrid = topRf === 1 ? top : buildPitGrid(cells, { size: inputs.size, slopeDeg: inputs.slopeDeg, density: inputs.density, wasteDensity: inputs.wasteDensity, weathered: weatheredOf(inputs.weathered) /* #2597 */, limitM: inputs.limitM ?? null /* #2665 */, economics: base, miningCost: inputs.miningCost, processingCost: inputs.processingCost, groundAt: ground, fixed });
  const N = top.nx * top.ny * top.nz, slab = top.nx * top.ny;
  const runs = [], when = new Int32Array(N).fill(-1);
  const shellCells = [], minedOf = []; // per factor: its mined cells, top bench first (#4875)
  const discount = Number.isFinite(discountPct) ? discountPct / 100 : null;
  list.forEach((rf, idx) => {
    const e = eco(rf);
    const grid = rf === topRf ? top : buildPitGrid(cells, { size: inputs.size, slopeDeg: inputs.slopeDeg, density: inputs.density, wasteDensity: inputs.wasteDensity, weathered: weatheredOf(inputs.weathered) /* #2597 */, limitM: inputs.limitM ?? null /* #2665 */, economics: e, miningCost: inputs.miningCost, processingCost: inputs.processingCost, groundAt: ground, fixed });
    if (!grid || grid.empty) { shellCells.push([]); minedOf.push(new Uint8Array(N)); runs.push({ rf, cutoff: e.cutoff, blocks: 0, oreT: 0, wasteT: 0, rockT: 0, metalU: 0, meanGrade: null, money: 0, moneyBase: 0, stripRatio: null, maxDepth: 0, pushbackCells: 0, pushbackRockT: 0, positions: null, indices: null }); return; }
    const solve = solvePit(grid, inputs.slopeDeg, { onProgress: (phases) => onProgress?.({ idx, of: list.length, rf, phases }), sectorSlopes: inputs.sectorSlopes, upper: inputs.upperSlope || null /* #2439 */ }); // #1881
    const summary = pitSummary(baseGrid, solve.mined), moneyBase = summary.money; // tonnes, grade and value at the entered price
    const moneyScaled = pitSummary(grid, solve.mined).money; // what the solver optimized: the scaled price
    // the pushback: this shell's cells not yet mined by a smaller one, top bench down
    const pushback = [], mine = [];
    for (let k = grid.nz - 1; k >= 0; k--) for (let c = 0; c < slab; c++) { const q = k * slab + c; if (!solve.mined[q]) continue; mine.push(q); if (when[q] < 0) { when[q] = idx; pushback.push(q); } }
    shellCells.push(mine); minedOf.push(solve.mined);
    let pbRock = 0;
    pushback.forEach((q) => { pbRock += baseGrid.rockT[q]; });
    const surf = summary.blocks ? pitSurface(grid, solve.mined) : null;
    runs.push({ rf, cutoff: e.cutoff, ...summary, moneyBase, moneyScaled, pushbackRockT: pbRock, pushbackCells: pushback.length, maxDepth: surf?.maxDepth ?? 0, touchesBase: !!surf?.touchesBase, touchesEdge: !!surf?.touchesEdge, positions: surf?.positions ?? null, indices: surf?.indices ?? null });
  });
  // TASKS.csv #4875 (Codex audit 25, GS-227) — shells need not nest: with ore denser than waste a block ore at a higher price weighs more and
  // can stop paying, so a larger factor takes less. Each shell is scheduled from its OWN blocks: as pushbacks through the smaller shells it
  // wholly holds (top bench first in each), and never with blocks it does not take (an empty shell had a smaller one's cash and years)
  let yearly = [];
  if (rate > 0) {
    const taken = new Uint8Array(N);
    runs.forEach((r, j) => {
      taken.fill(0);
      const order = [];
      for (let i = 0; i <= j; i++) if (shellCells[i].every((q) => minedOf[j][q])) for (const q of shellCells[i]) if (!taken[q]) { taken[q] = 1; order.push(q); }
      let cum = 0, npv = 0, undiscounted = 0;
      const years = [];
      // #4882 (Codex audit 25, GS-234) — a cell is mined over a span of time: split at each year's end, its rock, ore and cash in proportion,
      // and each part discounted from the middle of its own span (it was booked whole in the year it finished)
      for (const q of order) {
        const rock = baseGrid.rockT[q], ore = baseGrid.oreT[q], cash = baseGrid.value[q], from = cum / rate;
        cum += rock;
        const to = cum / rate;
        let at = from;
        do {
          const y = Math.floor(at + 1e-9), next = Math.min(to, y + 1), share = to > from ? (next - at) / (to - from) : 1;
          while (years.length <= y) years.push({ year: years.length + 1, rockT: 0, oreT: 0, cash: 0 });
          years[y].rockT += rock * share; years[y].oreT += ore * share; years[y].cash += cash * share;
          npv += discount != null ? (cash * share) / Math.pow(1 + discount, (at + next) / 2) : cash * share; undiscounted += cash * share;
          at = next;
        } while (at < to - 1e-9);
      }
      r.years = cum / rate; r.npv = discount != null ? npv : null; r.undiscounted = undiscounted;
      if (order.length) yearly = years; // the year-by-year rows are the largest factor's pit
    });
  }
  let bestNpv = -1, bestMoney = -1;
  runs.forEach((r, j) => { if (r.blocks && r.npv != null && (bestNpv < 0 || r.npv > runs[bestNpv].npv)) bestNpv = j; if (bestMoney < 0 || r.moneyBase > runs[bestMoney].moneyBase) bestMoney = j; });
  return { runs, yearly, cell: [top.dx, top.dy, top.dz], grid: [top.nx, top.ny, top.nz], groundSource: groundAt ? "terrain" : fromCollars ? "collars" : "model top", coarsened: top.coarsened, topAssumed: top.topAssumed / slab, cutoffBase: base.cutoff, metalUnit: base.metalUnit, metalFactor: base.metalFactor, byMetalUnit: base.by?.metalUnit ?? null, byMetalFactor: base.by?.metalFactor ?? null /* #1917 */, bestNpv, bestMoney, rate, discountPct };
}
