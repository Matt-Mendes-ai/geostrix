// TASKS.csv #3596 (Fireweed rehearsal, Macpass) — an estimate of an element was drawn on its own purple-to-yellow log ramp, so its blocks could
// not be read against the drillholes' classes of that element (cream to brown, <= 0.3 / 0.3-1 / 1-3 / 3-10 / > 10 % Zn); and a density model and
// a calculated model added later were drawn on the same blocks over the Zn model, so what showed was whichever drew last.
//   classStops(breaks, min) — the holes' classes ([{ max, color }], the element's assayStyle breaks, in its stored unit) as a block model's
//   stepped legend: { colorMode: "discrete", stops } (a block takes the class whose range holds it; a value equal to a class's top takes the
//   next class, where the holes take the lower one: the classes' limits are typed values, a block rarely equals one).
//   visibleOnLattice(voxelModels, cells, { latticeOf, sameLattice }) — the visible models on the same blocks as `cells` (latticeOf: estimationMeta
//   blockModelLattice; sameLattice: densityFromModel's): the model added is shown, these are hidden.
//   elementClasses(assayStyle, element, { rows, unit, elements }) — #3596 reopened (round 3: Ag and Pb stayed on the ramp, only Zn took the holes'
//   classes): the element's breaks on the holes, else, for an element never shown on them, the classes GeoStrix seeds when it is shown
//   (ViewerModule toggleAssayElement: seedBreaks over the lab assays' class range, in the element's colour) -> { breaks, seeded } | null
import { seedBreaks } from "../colorRamp.js";
import { classesAsShown } from "../gradeRamp.js"; // TASKS.csv #5719
import { assayClassRange } from "../assayClasses.js";
import { assayHue } from "../legendGroups.js"; // TASKS.csv #3879 — the element's own hue
export function elementClasses(assayStyle, element, { rows = [], unit = null, elements = [] } = {}) {
  const own = assayStyle?.[element]?.breaks;
  if (Array.isArray(own) && own.length >= 2) return { breaks: classesAsShown(own), seeded: false };
  const r = assayClassRange(rows, element);
  if (!r) return null;
  const color = assayStyle?.[element]?.color || assayHue(element, (elements || []).map((e) => (typeof e === "string" ? { symbol: e } : e))); // #3879: the elements may be symbols or { symbol, unit }
  const breaks = classesAsShown(seedBreaks({ ...r, unit }, color));
  return breaks.length >= 2 ? { breaks, seeded: true } : null;
}
export function classStops(breaks, min) {
  const b = (breaks || []).filter((x) => x && typeof x.color === "string");
  if (b.length < 2) return null;
  const lo = Number.isFinite(min) ? Math.min(min, Number(b[0].max) || 0) : 0;
  const stops = [{ value: lo, color: b[0].color }];
  for (let i = 1; i < b.length; i++) { const v = Number(b[i - 1].max); if (Number.isFinite(v)) stops.push({ value: v, color: b[i].color }); }
  return stops.length >= 2 ? { colorMode: "discrete", stops } : null;
}
// TASKS.csv #5530 — a new estimate was drawn whole, its outside all in the lowest class: a pale box over the holes and the shell. It opens from its second
// class up (threshold, the Min box of its row; its Reset draws every block); whole when it lies in a solid already, or when under 1 % of the blocks would
// stay. shownFrom: the value it opened at, so the legend says it and the planned-hole checks do not take it for a target range (lib/targetModel.js)
export function openFrom(cells, ramp, { inSolid = false } = {}) {
  const v = !inSolid && ramp?.colorMode === "discrete" ? ramp.stops?.[1]?.value : null;
  if (!Number.isFinite(v) || !cells?.length) return {};
  let n = 0;
  for (const c of cells) if (c.value >= v) n++;
  return n === cells.length || n < 0.01 * cells.length ? {} : { threshold: v, shownFrom: v };
}
export function visibleOnLattice(voxelModels, cells, { latticeOf, sameLattice }) {
  const L = cells?.length ? latticeOf({ cells }) : null;
  if (!L) return [];
  return (voxelModels || []).filter((m) => m.visible !== false && m.cells?.length && sameLattice(L, latticeOf(m)));
}
