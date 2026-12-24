// TASKS.csv #3012 (WA iron review) — a tonnage from the density estimated onto the same blocks: Estimation can put a density log's values on
// the grade model's lattice ('Match <model>'), but Grade-tonnage took one typed density or one per logged code. Pure.

// the densities a block may take from a model, t/m³ (a value outside is not a density: the block takes the typed default)
// TASKS.csv #3587 — the DEFAULT of the one project density range (lib/densityRange.js); the functions below take the project's own range as an argument, so Data QC and every tonnage tool read one value
import { DEFAULT_DENSITY_RANGE } from "./densityRange.js";
export const DENSITY_RANGE = [DEFAULT_DENSITY_RANGE.min, DEFAULT_DENSITY_RANGE.max];

// TASKS.csv #3172 (split from #3014 part b) — the density choice offered any model on the same blocks, and a grade whose values fall in 1-6
// (Fe in an iron project's waste, Al2O3 at 1.8-10 %, Cu in %) read as a density there. Only a model named or estimated as one is offered:
// the element / value it was estimated from, its source column, or its name says density, specific gravity or SG (BD, DBD: bulk density).
const DENSITY_WORDS = /(^|[^a-z0-9])(density|densities|specific gravity|s\.?g|bd|dbd|bulk dens\w*|dry dens\w*)([^a-z0-9]|$)/i;
export function isDensityModel(m) {
  if (!m) return false;
  const p = m.params || {};
  return [p.element, p.value, p.column, p.valueColumn, m.property, m.name].some((t) => typeof t === "string" && DENSITY_WORDS.test(t));
}

// two lattices ({ dx, dy, dz, ox, oy, oz } from blockModelLattice) the same: equal cells and origins one whole number of cells apart
export function sameLattice(a, b) {
  if (!a || !b) return false;
  const eq = (p, q) => Math.abs(p - q) <= 1e-6 * Math.max(1, Math.abs(p));
  const whole = (d, s) => { const k = d / s; return Math.abs(k - Math.round(k)) < 1e-3; };
  return eq(a.dx, b.dx) && eq(a.dy, b.dy) && eq(a.dz, b.dz) && whole(a.ox - b.ox, a.dx) && whole(a.oy - b.oy, a.dy) && whole(a.oz - b.oz, a.dz);
}

// TASKS.csv #4863 (audit 24, GS-216) — a block's lattice index (i, j, k) as a Map key that two blocks never share. It was packed as
// (i * 2000003 + j) * 2000003 + k, past 2^53 from i = 2300: neighbours shared a key and took each other's density or secondary grade.
// Indices within ±65,536 pack into 17 bits each (51 bits: exact); beyond that the key is the text "i,j,k" (a number and a text never collide).
const P = 65536, W = 131072;
export const latticeKeyer = ({ dx, dy, dz, ox, oy, oz }) => (c) => {
  const i = Math.round((c.x - ox) / dx - 0.5), j = Math.round((c.y - oy) / dy - 0.5), k = Math.round((c.z - oz) / dz - 0.5);
  return i >= -P && i < P && j >= -P && j < P && k >= -P && k < P ? ((i + P) * W + (j + P)) * W + (k + P) : `${i},${j},${k}`;
};

// densityCells: the density model's cells; lattice: the grade model's; fallback: the typed density (or null) ->
// { of(cell) -> t/m³ | fallback, stats() -> { taken (density blocks in range), outOfRange, twice (blocks with two different densities: they count as none) } }
export function densityFromModel(densityCells, lattice, fallback = null, range = DENSITY_RANGE) {
  const key = latticeKeyer(lattice); // #4863
  const by = new Map();
  let taken = 0, outOfRange = 0, twice = null; // twice: TASKS.csv #5549 — the last one read won, so the tonnes hung on the order of the rows
  for (const c of densityCells || []) {
    const v = Number(c.value);
    if (!(v >= range[0] && v <= range[1])) { if (Number.isFinite(v)) outOfRange++; continue; }
    const k = key(c), had = by.get(k);
    if (had === undefined) by.set(k, v); else if (Math.abs(had - v) > 1e-9 * v) (twice ||= new Set()).add(k);
    taken++;
  }
  if (twice) for (const k of twice) by.delete(k);
  const def = Number(fallback) > 0 ? Number(fallback) : null;
  return { of: (c) => { const v = by.get(key(c)); return v !== undefined ? v : def; }, has: (c) => by.has(key(c)), stats: () => ({ taken, outOfRange, ...(twice ? { twice: twice.size } : {}) }) };
}

// TASKS.csv #4865 (audit 24, GS-218) — the densities 'Keep this density with the block model' writes: each block's density from `of` (a density
// model or a logged code), else `fallback` (the typed density), else NONE. A keep replaces the last one: a block the new source does not cover
// loses any density kept before (it kept its old 3 t/m³, which Grade-tonnage left out of the tonnes but the CSV still exported).
// -> { cells, kept (blocks with a density), none (blocks without one) }
export function keptDensities(cells, { of = null, fallback = null } = {}) {
  const def = Number(fallback) > 0 ? Number(fallback) : null;
  let kept = 0, none = 0;
  const out = (cells || []).map((c) => {
    const d = of ? of(c) : null, v = Number.isFinite(d) && d > 0 ? d : def;
    if (v) { kept++; return { ...c, density: v }; }
    none++;
    if (!("density" in c)) return c;
    const rest = { ...c };
    delete rest.density;
    return rest;
  });
  return { cells: out, kept, none };
}
