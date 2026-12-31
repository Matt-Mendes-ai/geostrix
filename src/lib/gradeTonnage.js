// TASKS.csv #1052 (review #1016, resource geologist / QP) — the grade-tonnage table of a block model. The only tonnage in
// the app was a shell's volume x one density; an estimated or imported block model showed a cell count and nothing
// else, although an exploration target (NI 43-101 2.3(2): ranges of tonnage and grade, with the cautionary statement)
// is exactly this table at several cutoffs. Pure: no React.
//
// cells: [{ value, dx, dy, dz, coverage? }] — a block merged on import counts only the share it holds (#943, coverage).
// density: t/m3, required (no default, as #264: a tonnage at an assumed density reads as measured).
// unit: the value's unit ("ppm", "g/t", "ppb", "%", ...) — decides the metal column, or none for anything else.

import { isGeomlNotGrade } from "./blockModelExport.js"; // TASKS.csv #5345
import { unitBasis } from "./geochem.js"; // TASKS.csv #2487
import { DEFAULT_DENSITY_RANGE } from "./densityRange.js"; // TASKS.csv #3587
import { oneHoleBlock } from "./modelSupport.js"; // TASKS.csv #6136

import { isFromFile, statedProperty } from "./modelSource.js"; // TASKS.csv #5992
import { blockVolume } from "./blockVolume.js"; export { blockVolume };

// metal contained: grams for ppm / g/t (1 ppm = 1 g/t) and ppb (mg/t), tonnes for %. -> { factor, unit } or null
export function metalOf(unit) {
  // TASKS.csv #2487 — a grade reported as its oxide ("% Li2O"): the metal is counted as the ELEMENT (the pit's products and prices are per
  // tonne of the element, SOLD_AS), and shown as the oxide (metalColumns)
  const b = unitBasis(unit);
  if (b.oxide) { const m = metalOf(b.base); return m ? { ...m, factor: m.factor / b.factor, oxide: b.oxide, oxideFactor: b.factor } : null; }
  const u = String(unit || "").trim().toLowerCase();
  if (u === "ppm" || u === "g/t" || u === "gpt") return { factor: 1, unit: "g" };
  if (u === "ppb") return { factor: 0.001, unit: "g" };
  if (u === "%" || u === "pct" || u === "wt%") return { factor: 0.01, unit: "t" };
  return null;
}

// TASKS.csv #1577 (review #1497, Lawyers) — a precious metal's cutoffs are the round grades a geologist quotes (0.3, 0.5, 1, 2, 5 g/t),
// not percentiles (Lawyers' Au estimate opened on 0.005 / 0.023 / 0.094 ppm); its metal is in kilograms and troy ounces, not grams
// (152,623,885 g). A base metal in ppm is in tonnes of metal. A support index or a kriging variance is not a grade: no table.
const PRECIOUS = new Set(["Au", "Ag", "Pt", "Pd"]);
const TROY_OZ_G = 31.1034768;
const ROUND_GPT = [0.1, 0.3, 0.5, 1, 2, 5, 10, 20];
export const NOT_GRADE_SOURCE = /^support-index-|^kriging-variance$/;
export const isGradeTonnageModel = (model) => !NOT_GRADE_SOURCE.test(String(model?.source || "")) && !isGeomlNotGrade(model);
// TASKS.csv #1592 (review #1497, Lawyers) — the block-model card's grade-tonnage icon: an OMF or UBC import whose values are 'Not stated'
// is a geophysics model (Lawyers' MVI amplitude gave '81,156,250,000 m3 at mean grade 0.005'), so it gets a table only once the user
// states its values as something other than a geophysical property ('Other…', e.g. 'Au g/t'). Estimates, geoML and other imports
// (block-model CSVs, usually grades) keep it; geophysical properties, SimPEG, categorical models, indices and variances never had it.
// geophysProperty: the card's list of physical properties (conductivity, susceptibility...).
export function offersGradeTonnage(model, { categorical = false, geophysProperty = () => false } = {}) {
  if (!model || categorical || !isGradeTonnageModel(model)) return false;
  const src = String(model.source || "");
  if (src === "simpeg" || geophysProperty(model.property)) return false;
  // TASKS.csv #2667, #5992 — a model read from a file is a grade only once it is said to be one ('A grade (element, unit)' under Values are, or a typed property): every file
  // format, not OMF, UBC and CSV by name; and that choice counts for each (on an OMF or UBC model it did nothing)
  if (!isFromFile(model) || model.params?.element) return true;
  return src === "gocad" && !model.propertyChosen ? !!metalOf(model.unit) /* its file named the unit */ : !!statedProperty(model);
}
// TASKS.csv #3825 (#3792 (2)) — a precious-metal equivalent ('AuEq (Au + Ag/80)', 'AgEq') in g/t is reported as the metal it is named after: kg and troy oz,
// not tonnes ('AuEq (Au + Ag/80) (t) = 8.74' beside the gold's kg and ounces)
const PRECIOUS_EQ = /^(Au|Ag|Pt|Pd)\s*-?\s*eq(?![a-z])/i;
const isPrecious = (element) => { const e = String(element || "").trim(); return PRECIOUS.has(e) || PRECIOUS_EQ.test(e); };
// the metal columns to show / export: [{ key, label, factor }] applied to metalOf's amount (grams or tonnes); [] without a metal
// TASKS.csv #2548 (review #2486, WA lithium) — 'Metal (t)' was tonnes of Li with no name on it, and Li2O or LCE could not be had: the element
// column names its element, and an element usually reported as an oxide (or, for lithium, as lithium carbonate equivalent) gets those
// columns too. Reporting conventions only, no deposit assumed; factors are oxide / element mass ratios (IUPAC), LCE = Li2CO3 / 2 Li.
const REPORTED_AS = { Li: [["Li2O", 2.1527], ["LCE", 5.323]], U: [["U3O8", 1.1792]], Ta: [["Ta2O5", 1.221]], Nb: [["Nb2O5", 1.4305]], V: [["V2O5", 1.7852]], W: [["WO3", 1.2611]] };
// TASKS.csv #2404 (review #2325, WA uranium) — uranium is quoted in pounds of U3O8: millions of pounds beside the U3O8 tonnes
const LB_PER_T = 2204.62262;
// TASKS.csv #1747 (DECISION 2026-11-12, Matt) — and copper, zinc, lead and nickel, quoted in Mlb as well as tonnes (a reporting convention)
const BASE = new Set(["Cu", "Zn", "Pb", "Ni"]);
const IN_POUNDS = new Set(["U3O8", ...BASE]);
const isBase = (element) => BASE.has(String(element || "").trim());
// a base-metal cut-off in the model's unit -> the same in % (ppm / 10,000), or null when it is not a base metal in ppm
export const cutoffPct = (v, element, unit) => (isBase(element) && /^ppm$/i.test(String(unit || "").trim()) && Number.isFinite(v) ? v / 1e4 : null);
export function metalColumns(metal, element) {
  const cols = metalColumnsT(metal, element);
  const out = [];
  for (const c of cols) {
    out.push(c);
    const ox = c.args?.el || (/^Metal \(t (.+)\)$/.exec(c.label) || [])[1];
    if (ox && IN_POUNDS.has(ox) && c.key.startsWith("metal_t")) out.push({ key: `metal_mlb_${ox}`, label: "{el} (Mlb)", args: { el: ox }, factor: (c.factor * LB_PER_T) / 1e6 });
  }
  return out;
}
function metalColumnsT(metal, element) {
  if (!metal) return [];
  const el = String(element || "").trim(), base = metal.unit === "g" ? 1e-6 : 1;
  const also = (skip) => (REPORTED_AS[el] || []).filter(([ox]) => ox !== skip).map(([ox, f]) => ({ key: `metal_t_${ox}`, label: "{el} (t)", args: { el: ox }, factor: f * base }));
  const elementCol = el ? [{ key: "metal_t", label: "{el} (t)", args: { el }, factor: base }] : [];
  if (metal.oxide) return [{ key: `metal_t_${metal.oxide}`, label: `Metal (t ${metal.oxide})`, factor: metal.oxideFactor * base }, ...elementCol, ...also(metal.oxide)]; // #2487; element and others: #2548
  if (metal.unit === "t") return [el ? elementCol[0] : { key: "metal_t", label: "Metal (t)", factor: 1 }, ...also(null)];
  if (isPrecious(element)) return [{ key: "metal_kg", label: "Metal (kg)", factor: 1e-3 }, { key: "metal_oz", label: "Metal (troy oz)", factor: 1 / TROY_OZ_G }];
  return [el ? elementCol[0] : { key: "metal_t", label: "Metal (t)", factor: 1e-6 }, ...also(null)];
}

// cutoffs from the values themselves: 0 and the 25th / 50th / 75th / 90th / 95th percentiles, rounded to 2 significant digits; for a
// precious metal in g/t, ppm or ppb (#1577) 0 and the round grades up to the highest value, when at least two of them are reached
export function autoCutoffs(cells, { element = null, unit = null } = {}) {
  const v = cells.map((c) => c.value).filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return [];
  const u = String(unit || "").trim().toLowerCase(), scale = u === "ppb" ? 1000 : u === "g/t" || u === "ppm" || u === "gpt" ? 1 : null;
  if (isPrecious(element) && scale) {
    const top = v[v.length - 1], round = ROUND_GPT.map((g) => g * scale).filter((c) => c <= top);
    if (round.length >= 2) return [0, ...round];
  }
  const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))];
  // TASKS.csv #1747 (DECISION 2026-11-12, Matt; reverses #1577's 'base metals keep percentiles') — a base metal in ppm or %: round grades
  // in % (a 1-2-5 series), taken from the data's own range (its 25th percentile up to its highest value; no fixed copper grades, #264), at
  // most the eight highest, in the model's unit; percentiles still when fewer than two are reached
  const pctScale = u === "ppm" ? 1e4 : u === "%" || u === "pct" || u === "wt%" ? 1 : null;
  if (isBase(element) && pctScale) {
    const lo = q(0.25) / pctScale, top = v[v.length - 1] / pctScale, series = [];
    for (let e = -4; e <= 2; e++) for (const m of [1, 2, 5]) { const g = Number((m * 10 ** e).toPrecision(1)); if (g >= lo && g <= top) series.push(g); }
    const pick = series.slice(-8);
    if (pick.length >= 2) return [0, ...pick.map((g) => Number((g * pctScale).toPrecision(6)))];
  }
  const r2 = (x) => (x === 0 ? 0 : Number(x.toPrecision(2)));
  return [...new Set([0, ...[0.25, 0.5, 0.75, 0.9, 0.95].map((p) => r2(q(p)))])].sort((a, b) => a - b);
}

// -> [{ cutoff, blocks, volumeM3, meanGrade, tonnes, metal, interpolatedShare, singleHoleShare }] (tonnes / metal null without a
// density); mean grade is volume-weighted, over the blocks with value >= cutoff. TASKS.csv #1409 (review #1352, Silvertip) — the
// table gave 110 Mt @ 0.73 % Zn from a model 98 % extrapolated, up to 300 m from nine fan holes, and never said so: the volume shares
// in blocks the estimate classed "interpolated" and informed by one hole are in each row (null when the model carries no support).
// interpolatedOnly: count only the blocks classed interpolated.
// TASKS.csv #4231 (Kendal review) — a block between holes but estimated from samples on one side (cell.oneSided, #3275) is not counted
// interpolated: one row read 'Interpolated 100 %' beside 'Beyond the samples 52 %'.
// TASKS.csv #2417 / #2542 — beyondKnown (the model's estimate flagged its blocks, params.beyondFlagged): beyondShare, the share of the
// metal (grade x volume; grade x tonnes with a density per block, #4867) in blocks above or below every sample that informs them
// TASKS.csv #2550 — densityOf(cell): a density per block (by a logged code, lib/densityByCode.js); tonnes, metal and the mean grade (then
// tonnage-weighted) are summed block by block.
// TASKS.csv #3270 (Galore Creek review) — one population per row: with densityOf, a row counts only the blocks that have a density (Blocks,
// Volume, the shares, the tonnage-weighted grade and the tonnes alike), and noDensityBlocks / noDensityVolumeM3 say how many at that cutoff
// were left out. Before, Blocks and Volume counted all 39,423 blocks while tonnes, metal and the grade were those of the 36,896 with a
// density (2.53 t/m3 read off a rock of 2.71). A row in which no block has a density keeps every block, volume-weighted, with no tonnes.
// TASKS.csv #2721 — logKnown (the estimate filled unsampled metres from a picked log): logShare, the share of the metal from that log's
// readings (cell.fromLog, about the inverse-distance share of each block's informing samples), apart from any typed-barren metres
// TASKS.csv #4628 (audit GS-01) — one test for the row, its benches and the set members' means (setLimits.js): the benches tested support only
export const surrounded = (c) => c.support === "interpolated" && c.oneSided !== true; // #4231
// TASKS.csv #6136 (Codex, support 2) — beside the volume with literally one hole (singleHoleShare), the volume one hole gives at least 95 % of the weight (mostlyOneHoleShare), the
// rule of the pit, the stopes, the voxel shells and the planned holes. null when a block counted has no weights: not known, never 0. Absent where a model says nothing of support
const mostly = (c) => (c.nHoles === 1 || Number.isFinite(c.holeShare) ? oneHoleBlock(c) : null);
const mostlyShare = (v, unknown, vol) => (vol > 0 && !unknown ? v / vol : null);
export function gradeTonnageTable(cells, { cutoffs, density = null, unit = null, interpolatedOnly = false, beyondKnown = false, densityOf = null, logKnown = false } = {}) {
  const m = metalOf(unit), rho = Number(density) > 0 ? Number(density) : null;
  const hasSupport = cells.some((c) => typeof c.support === "string"), hasHoles = cells.some((c) => Number.isFinite(c.nHoles));
  const blocks = cells.filter((c) => Number.isFinite(c.value) && c.dx > 0 && c.dy > 0 && c.dz > 0 && (!interpolatedOnly || surrounded(c)))
    .map((c) => ({ v: c.value, vol: blockVolume(c), interp: surrounded(c), one: c.nHoles === 1, most: mostly(c), out: !!c.beyond, lg: c.fromLog || 0 /* #2721 */, rho: densityOf ? densityOf(c) : rho }));
  return [...cutoffs].sort((a, b) => a - b).map((cutoff) => {
    let n = 0, vol = 0, gv = 0, vi = 0, v1 = 0, vm = 0, um = false, gvo = 0, gvl = 0, t = 0, gt = 0;
    for (const b of blocks) if (b.v >= cutoff) { n++; vol += b.vol; gv += b.v * b.vol; if (b.interp) vi += b.vol; if (b.one) v1 += b.vol; if (b.most) vm += b.vol; else if (b.most == null) um = true; if (b.out) gvo += b.v * b.vol; gvl += b.v * b.vol * b.lg; if (b.rho > 0) { t += b.vol * b.rho; gt += b.v * b.vol * b.rho; } }
    const heavy = (v, unknown, of) => (hasSupport || hasHoles ? { mostlyOneHoleShare: mostlyShare(v, unknown, of) } : {}); // #6136
    if (densityOf) {
      if (!(t > 0)) return { cutoff, blocks: n, volumeM3: vol, meanGrade: vol > 0 ? gv / vol : null, tonnes: n ? null : 0, metal: n || !m ? null : 0, noDensityBlocks: 0, noDensityVolumeM3: 0, ...(n ? { volumeOnly: true } : {}), // #3270 — no tonnes at all; #4629 — by volume only (unknown), unless nothing reaches the cut-off (0 t)
        interpolatedShare: hasSupport && vol > 0 ? vi / vol : null, singleHoleShare: hasHoles && vol > 0 ? v1 / vol : null, ...heavy(vm, um, vol),
        ...(beyondKnown ? { beyondShare: gv > 0 ? gvo / gv : null } : {}), ...(logKnown ? { logShare: gv > 0 ? gvl / gv : null } : {}) };
      // #3270 — the blocks with a density only
      // TASKS.csv #4867 (audit 24, GS-220) — the metal shares by grade x TONNES (they were grade x volume: a block four times as dense, holding
      // 80 % of the metal, read 50 %); the support shares stay shares of the volume
      let dn = 0, dvol = 0, dvi = 0, dv1 = 0, dvm = 0, dum = false, dgto = 0, dgtl = 0;
      for (const b of blocks) if (b.v >= cutoff && b.rho > 0) { dn++; dvol += b.vol; if (b.interp) dvi += b.vol; if (b.one) dv1 += b.vol; if (b.most) dvm += b.vol; else if (b.most == null) dum = true; const gtb = b.v * b.vol * b.rho; if (b.out) dgto += gtb; dgtl += gtb * b.lg; }
      return { cutoff, blocks: dn, volumeM3: dvol, meanGrade: gt / t, tonnes: t, metal: m ? gt * m.factor : null, noDensityBlocks: n - dn, noDensityVolumeM3: vol - dvol,
        interpolatedShare: hasSupport && dvol > 0 ? dvi / dvol : null, singleHoleShare: hasHoles && dvol > 0 ? dv1 / dvol : null, ...heavy(dvm, dum, dvol),
        ...(beyondKnown ? { beyondShare: gt > 0 ? dgto / gt : null } : {}), ...(logKnown ? { logShare: gt > 0 ? dgtl / gt : null } : {}) };
    }
    const meanGrade = vol > 0 ? gv / vol : null, tonnes = rho ? vol * rho : null; // #4629 — nothing at the cut-off is 0 t, not unknown
    return { cutoff, blocks: n, volumeM3: vol, meanGrade, tonnes, metal: m && tonnes != null ? tonnes * (meanGrade || 0) * m.factor : null,
      interpolatedShare: hasSupport && vol > 0 ? vi / vol : null, singleHoleShare: hasHoles && vol > 0 ? v1 / vol : null, ...heavy(vm, um, vol),
      ...(beyondKnown ? { beyondShare: gv > 0 ? gvo / gv : null } : {}), ...(logKnown ? { logShare: gv > 0 ? gvl / gv : null } : {}) };
  });
}

// TASKS.csv #4667 — whether the table shows tonnes: a default density, or a density on any block. The rows already count only the blocks that
// have one (#3270), so hiding the column over a partial coverage showed cut-down volumes under a "volumes only" header.
export const tonnesShown = (cells, { density = null, densityOf = null } = {}) => Number(density) > 0 || (!!densityOf && cells.some((c) => densityOf(c) > 0));

// TASKS.csv #1949 (Vulcan review) — the blocks of a model INSIDE a closed solid (a lofted, linked, vein, modelled or imported body):
// by block centre (whole blocks, as the Strings tool reports), or by the SHARE of each block inside, worked out from the solid's faces (blockShare.js, TASKS.csv #6120);
// a mesh that encloses no volume is sampled on a lattice of `samples` points per axis (2 -> the eight sub-block centres), as all were before (exact: false). A kept block carries its share as `coverage` (times any coverage it
// had), which blockVolume already honours, so the grade-tonnage sums need no other change. -> { cells, inside, partial, outside, exact }
// TASKS.csv #4864 (audit 24, GS-217) — and `zCover`, the share inside of each of its LAYERS horizontal layers, bottom to top: the benches split a
// clipped block by where its inside part is (forEachBench), not over its full height (a cube half in at its top put half its volume on the
// bench below the solid).
import { buildMeshQuery, isPointInsideMesh } from "./meshQuery.js";
import { solidInBlocks } from "./blockShare.js";
const LAYERS = 10;
export function blocksInsideSolid(cells, positions, indices, { mode = "centre", samples = 2 } = {}) {
  // TASKS.csv #6122 (Codex, metal 4) — a share says how much of a block is inside, not which part: a second solid cannot be laid over it
  if (mode === "share" && cells?.some((c) => c.zCover)) throw new Error("These blocks are already cut by a solid: give the whole blocks.");
  const within = mode === "share" && cells?.length ? solidInBlocks(positions, indices, cells[0]) : null; // #6120
  if (within) return sharesInside(cells, within);
  const q = buildMeshQuery(positions, indices);
  if (!q) return { cells: [], inside: 0, partial: 0, outside: cells.length };
  const out = [];
  let inside = 0, partial = 0, outside = 0;
  const n = Math.max(1, Math.min(4, Math.round(samples))), offs = Array.from({ length: n }, (_, i) => (i + 0.5) / n - 0.5);
  for (const c of cells || []) {
    if (!(c.dx > 0 && c.dy > 0 && c.dz > 0)) { outside++; continue; }
    if (mode !== "share") {
      if (isPointInsideMesh(q, { x: c.x, y: c.y, z: c.z })) { inside++; out.push(c); } else outside++;
      continue;
    }
    let hit = 0, total = 0;
    const layers = offs.map(() => 0); // #4864 — hits per z layer
    for (const a of offs) for (const b of offs) offs.forEach((d, l) => { total++; if (isPointInsideMesh(q, { x: c.x + a * c.dx, y: c.y + b * c.dy, z: c.z + d * c.dz })) { hit++; layers[l]++; } });
    if (!hit) { outside++; continue; }
    const share = hit / total;
    if (share >= 1) inside++; else partial++;
    out.push(share >= 1 ? c : { ...c, coverage: (Number.isFinite(c.coverage) ? c.coverage : 1) * share, ...(n > 1 ? { zCover: layers.map((h) => h / (n * n)) } : {}) });
  }
  return { cells: out, inside, partial, outside, exact: false };
}
// #6120 — a share within a billionth of all or nothing is that: a face on the block's own side
function sharesInside(cells, within) {
  const out = [], n = { inside: 0, partial: 0, outside: 0 }, part = (v, of) => Math.max(0, Math.min(1, v / of));
  for (const c of cells) {
    const vol = c.dx > 0 && c.dy > 0 && c.dz > 0 ? c.dx * c.dy * c.dz : 0, share = vol ? part(within(c)[0], vol) : 0;
    if (share < 1e-9) { n.outside++; continue; }
    if (share > 1 - 1e-9) { n.inside++; out.push(c); continue; }
    n.partial++;
    const zCover = within(c, LAYERS).map((v) => part(v, vol / LAYERS));
    out.push({ ...c, coverage: (Number.isFinite(c.coverage) ? c.coverage : 1) * share, zCover });
  }
  return { cells: out, ...n, exact: true };
}

// TASKS.csv #1957 (Vulcan review) — the same sums bench by bench at one cutoff: bench height and datum typed by the user (floors at
// datum + k x benchH); a block spanning two benches splits by its vertical overlap. -> [{ floorRL, blocks, volumeM3, meanGrade,
// tonnes, metal, interpolatedShare }] from the top bench down; a bench with nothing at the cutoff is not listed.
// TASKS.csv #2637 — densityOf(cell), as gradeTonnageTable takes it (a density per block by a logged code or a density model): each bench's
// tonnes and metal summed block by block and its mean grade tonnage-weighted; a block with no density counts in the volume, not the tonnes
// TASKS.csv #3171 — the benches a block spans and the share of its height in each (a block spanning two benches is split by its vertical
// overlap): fn(k, floorRL, share) per bench. Shared by gradeTonnageByBench and the set members' means per bench (setLimits.js), so the two agree.
// #4864 — a block clipped by a solid (zCover, blocksInsideSolid): its height in layers, each weighted by its share inside, so the volume kept
// lands on the benches that hold it; the shares still add to 1 (of the block's kept volume)
export function forEachBench(c, h, datum, fn) {
  const zlo = c.z - c.dz / 2, zhi = c.z + c.dz / 2;
  const zc = Array.isArray(c.zCover) && c.zCover.length > 1 ? c.zCover : null, zMean = zc ? zc.reduce((s, f) => s + f, 0) / zc.length : 0;
  const k0 = Math.floor((zlo - datum) / h + 1e-9), k1 = Math.ceil((zhi - datum) / h - 1e-9) - 1;
  for (let k = k0; k <= Math.max(k0, k1); k++) {
    const lo = datum + k * h, hi = lo + h, overlap = Math.min(zhi, hi) - Math.max(zlo, lo);
    if (!(overlap > 1e-9)) continue;
    if (!(zMean > 0)) { fn(k, lo, Math.min(1, overlap / c.dz)); continue; }
    const t = c.dz / zc.length;
    let s = 0;
    zc.forEach((f, l) => { const a = zlo + l * t, o = Math.min(a + t, hi) - Math.max(a, lo); if (o > 1e-9) s += (o / c.dz) * f; });
    if (s / zMean > 1e-9) fn(k, lo, Math.min(1, s / zMean));
  }
}
export function gradeTonnageByBench(cells, { cutoff, benchH, datum = 0, density = null, unit = null, interpolatedOnly = false, densityOf = null } = {}) {
  const m = metalOf(unit), rho = Number(density) > 0 ? Number(density) : null, h = Number(benchH);
  if (!(h > 0)) return [];
  const hasSupport = cells.some((c) => typeof c.support === "string"), hasHoles = cells.some((c) => Number.isFinite(c.nHoles));
  const holes = (one, most, unknown, vol) => ({ ...(hasHoles ? { singleHoleShare: vol > 0 ? one / vol : null } : {}), ...(hasSupport || hasHoles ? { mostlyOneHoleShare: mostlyShare(most, unknown, vol) } : {}) }); // #6136
  const benches = new Map();
  for (const c of cells || []) {
    if (!Number.isFinite(c.value) || !(c.dx > 0 && c.dy > 0 && c.dz > 0) || c.value < cutoff || (interpolatedOnly && !surrounded(c))) continue;
    const vol = blockVolume(c), most = mostly(c);
    forEachBench(c, h, datum, (k, lo, share) => { // #3171 — the split shared with the members' means per bench
      const v = vol * share;
      let b = benches.get(k); if (!b) benches.set(k, (b = { floorRL: lo, blocks: 0, vol: 0, gv: 0, vi: 0, t: 0, gt: 0, dBlocks: 0, dVol: 0, dVi: 0, v1: 0, vm: 0, um: false, dV1: 0, dVm: 0, dUm: false }));
      b.blocks += share; b.vol += v; b.gv += v * c.value; if (surrounded(c)) b.vi += v; if (c.nHoles === 1) b.v1 += v; if (most) b.vm += v; else if (most == null) b.um = true;
      if (densityOf) { const r = densityOf(c); if (r > 0) { b.t += v * r; b.gt += v * r * c.value; b.dBlocks += share; b.dVol += v; if (surrounded(c)) b.dVi += v; if (c.nHoles === 1) b.dV1 += v; if (most) b.dVm += v; else if (most == null) b.dUm = true; } } // #2637; d*: #3270
    });
  }
  return [...benches.values()].sort((a, b) => b.floorRL - a.floorRL).map((b) => {
    if (densityOf && b.t > 0) { // #2637; #3270 — the blocks with a density only, as the main table
      return { floorRL: b.floorRL, blocks: +b.dBlocks.toFixed(2), volumeM3: b.dVol, meanGrade: b.gt / b.t, tonnes: b.t, metal: m ? b.gt * m.factor : null, interpolatedShare: hasSupport && b.dVol > 0 ? b.dVi / b.dVol : null, ...holes(b.dV1, b.dVm, b.dUm, b.dVol), noDensityBlocks: +(b.blocks - b.dBlocks).toFixed(2), noDensityVolumeM3: b.vol - b.dVol };
    }
    if (densityOf) return { floorRL: b.floorRL, blocks: +b.blocks.toFixed(2), volumeM3: b.vol, meanGrade: b.vol > 0 ? b.gv / b.vol : null, tonnes: null, metal: null, interpolatedShare: hasSupport && b.vol > 0 ? b.vi / b.vol : null, ...holes(b.v1, b.vm, b.um, b.vol), noDensityBlocks: 0, noDensityVolumeM3: 0, volumeOnly: true };
    const meanGrade = b.vol > 0 ? b.gv / b.vol : null, tonnes = rho && b.vol > 0 ? b.vol * rho : null;
    return { floorRL: b.floorRL, blocks: +b.blocks.toFixed(2), volumeM3: b.vol, meanGrade, tonnes, metal: m && tonnes != null && meanGrade != null ? tonnes * meanGrade * m.factor : null, interpolatedShare: hasSupport && b.vol > 0 ? b.vi / b.vol : null, ...holes(b.v1, b.vm, b.um, b.vol) };
  });
}

// TASKS.csv #4629 — a curve's points as unbroken runs: an unknown figure is a gap, not a zero. -> [[[x, y], ...], ...]
export function curveRuns(xs, ys) {
  const runs = [];
  let run = null;
  ys.forEach((y, i) => {
    if (!Number.isFinite(y)) { run = null; return; }
    if (!run) runs.push((run = []));
    run.push([xs[i], y]);
  });
  return runs;
}

// the cautionary statement NI 43-101 2.3(2) asks to accompany an exploration target (in substance), shown beside the table
export const EXPLORATION_TARGET_CAUTION = "Any tonnage and grade from this table are conceptual: they describe an exploration target, not a Mineral Resource. There has been insufficient exploration to define a Mineral Resource, and it is uncertain whether further exploration will result in the target being delineated as one. State them as ranges, with the basis (this model, its method and the density used).";

// TASKS.csv #1017 — the grade-tonnage CSV rows (was inline in GradeTonnageModal.jsx). vname: the value column's name;
// density: t/m3 or null (then no tonnes / metal columns); metal: { unit } when a metal column is wanted
// columns (#1577): metalColumns(...) to write the metal as kg / troy oz / t instead of metalOf's own unit
// pctOf (#1747): a base metal in ppm also gets its cut-off in % (cutoff_pct)
// TASKS.csv #4629 (audit GS-02) — the bench export too (rows with floorRL): a mass not known stays blank, never 0, and a row in which no
// block has a density says so (volume_only_no_density), beside blocks_no_density, the blocks with none (#5553: all of such a row; else those LEFT OUT of it)
// TASKS.csv #5551 — volumes and tonnes in the file: whole numbers from 100,000 up, else six significant digits (a 0.5 m block was 0 m3 and 0 t beside its 0.025 t of copper)
const inFile = (v) => (Math.abs(v) >= 1e5 ? Math.round(v) : Number(v.toPrecision(6)));
export function gradeTonnageRows(rows, { vname, density = null, metal = null, columns = null, pctOf = null }) {
  // TASKS.csv #3270 — the blocks at the cutoff left out for want of a density; #5553 — and all of a row where none has one (it said 0)
  const none = (r) => (density && r.volumeOnly ? [r.blocks, r.volumeM3] : [r.noDensityBlocks || 0, r.noDensityVolumeM3 || 0]), noDens = rows.some((r) => none(r)[0] > 0);
  const volOnly = !!density && rows.some((r) => r.volumeOnly);
  const mcol = (r) => (columns ? Object.fromEntries(columns.map((c) => [c.key, r.metal == null ? "" : Number((r.metal * c.factor).toPrecision(6))])) : { [`metal_${metal.unit}`]: r.metal == null ? "" : Math.round(r.metal) });
  return rows.map((r) => ({ ...(r.floorRL != null ? { bench_floor_rl: Math.round(r.floorRL * 100) / 100 } : {}), cutoff: r.cutoff, ...(pctOf ? { cutoff_pct: Number(pctOf(r.cutoff).toPrecision(6)) } : {}), blocks: r.blocks, volume_m3: inFile(r.volumeM3), [`mean_${vname}`]: r.meanGrade == null ? "" : Number(r.meanGrade.toPrecision(5)),
    ...(density ? { tonnes: r.tonnes == null ? "" : inFile(r.tonnes) } : {}), ...(density && metal ? mcol(r) : {}), ...(noDens ? { blocks_no_density: none(r)[0], volume_no_density_m3: inFile(none(r)[1]) } : {}), ...(volOnly ? { volume_only_no_density: r.volumeOnly ? "yes" : "no" } : {}),
    ...(r.interpolatedShare != null ? { interpolated_pct: Math.round(r.interpolatedShare * 100) } : {}), ...(r.singleHoleShare != null ? { one_hole_pct: Math.round(r.singleHoleShare * 100) } : {}), ...(r.mostlyOneHoleShare !== undefined ? { mostly_one_hole_pct: r.mostlyOneHoleShare != null ? Math.round(r.mostlyOneHoleShare * 100) : r.volumeM3 > 0 ? "not known" : "" } : {}) /* #6136 */, ...(r.beyondShare != null ? { beyond_samples_metal_pct: Math.round(r.beyondShare * 100) } : {}), ...(r.logShare != null ? { from_log_metal_pct: Math.round(r.logShare * 100) } : {}) })); // #1409; #2417; #2721
}

// TASKS.csv #1216 — the project's measured specific gravity as one density: the length-weighted mean, with what it rests on. A value outside the project's density range
// (1-6 t/m3 unless it set another, #3587: the range Data QC flags by) is left out and counted (a percent, or a missing-data code). One figure for every block: it says nothing of density
// varying with the rock. -> { mean, n, left, min, max, range } | null with no usable row.
// TASKS.csv #3595 (Fireweed rehearsal, Macpass) — 'the length-weighted mean of 2495 measured SG intervals' where 42 % of Tom West's densities
// are REGRESSED from the grades: the file's method column (kept with each row as an extra field, #1501 / #3525) is counted now, so a density
// says what it rests on. methods: { field, measured, calculated, other } when the rows carry a method column (absent otherwise).
const SG_METHOD_FIELD = /^((sg|density|bd)[\s_-]*)?(method|determination|type)$/i;
const SG_CALCULATED = /^(reg|regr|regress|calc|estim|assum|default|formula|derived|est\b)/i;
const SG_MEASURED = /^(meas|lab|pyc|immers|archim|wax|water|spg|gas|hydro|caliper)/i;
export function sgSummary(rows, range = DEFAULT_DENSITY_RANGE) {
  let sum = 0, len = 0, n = 0, left = 0, min = Infinity, max = -Infinity;
  let field;
  const methods = { measured: 0, calculated: 0, other: 0 };
  for (const r of rows || []) {
    const v = Number(r.value), l = Number(r.to) - Number(r.from);
    if (!(l > 0) || r.value == null || r.value === "" || !Number.isFinite(v)) continue;
    if (v < range.min || v > range.max) { left++; continue; }
    sum += v * l; len += l; n++; min = Math.min(min, v); max = Math.max(max, v);
    if (field === undefined) field = Object.keys(r).find((k) => SG_METHOD_FIELD.test(k.trim())) || null;
    if (field) { const m = String(r[field] ?? "").trim(); if (m) methods[SG_CALCULATED.test(m) ? "calculated" : SG_MEASURED.test(m) ? "measured" : "other"]++; }
  }
  const counted = methods.measured + methods.calculated + methods.other;
  return n ? { mean: +(sum / len).toFixed(3), n, left, min, max, range, ...(field && counted ? { methods: { field, ...methods } } : {}) } : null;
}
