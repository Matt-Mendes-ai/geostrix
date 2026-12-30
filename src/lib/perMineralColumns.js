// TASKS.csv #3205 (Matt's decision 2026-11-13, "follow our recommendations"; design: docs/ideas/mineral-percent-logs.md) — a mineralization log
// in visual per cent per mineral (MN_CPY_pct, MN_BN_pct, MN_PY_pct …, no code column) had no home: the Mineralization layer demands a code, and
// the way in was one custom-layer import per mineral, each saying "N blank code" for the rows with none of that mineral. Now one import makes
// one numeric interval custom layer per ticked mineral column, plus, opt-in, a total of the columns the user ticks as sulphides.
// Pure: detection, the default ticks, and the rows of each layer. Loaded on demand (the dialog box and the commit), not at startup.
import { isElementColumn, oxideOfHeader } from "./geochemColumns.js"; // TASKS.csv #3727

// a per-cent column name: MN_CPY_pct, CPY_PCT, Cpy%, Cpy (%), pct_cpy, CPY_VIS_PCT, Py_percent
const PCT_NAME = /(^|[\s_-])(pct|percent|perc|vis_?pct)$|^(pct|percent)[\s_-]|%\)?$|\(\s*%\s*\)$/i;
const IGNORED = /^(hole|hole_?id|holeid|bhid|from|to|depth|sample|sample_?id)$/i;
// TASKS.csv #3307 (Matt, 2026-11-13: a logging database's assemblage table, py_sum / sph_sum / po_sum / cpy_sum / gal_sum / apy_sum / sfs_sum / au_sum,
// with py_dist / py_morph beside them) — '<mineral>_sum' is a mineral amount too, when the stem is a mineral abbreviation or the column has
// text companions (_dist, _morph …); a bare '_sum' of anything else is not
const SUM_NAME = /^(.+?)[\s_-]*(sum|total|tot|amt|amount)$/i;
const MINERAL_ABBR = new Set(["py", "pyr", "cpy", "cp", "po", "pyrr", "sph", "sp", "sl", "gal", "gn", "ga", "apy", "aspy", "asp", "sfs", "ss", "tt", "tn", "td", "mo", "mol", "moly", "bn", "cc", "cv", "en", "mt", "mag", "hem", "hm", "au", "vg", "ag", "el", "stb", "sb", "cin", "sch", "wf", "cst", "mal", "az", "ccp", "ml", "ilm", "cob", "pent", "pn"]);
const COMPANION = ["style", "habit", "form", "occurrence", "occ", "dist", "distribution", "morph", "morphology", "mode", "texture"];
const stemOf = (col) => String(col).replace(/[\s_-]*(vis_?pct|pct|percent|perc)$/i, "").replace(/[\s_-]*\(?\s*%\s*\)?$/, "").replace(/^(pct|percent)[\s_-]+/i, "").replace(/[\s_-]*(sum|total|tot|amt|amount)$/i, "").trim();
// TASKS.csv #5998 — a per-cent column named for a mineral itself (Py%, MN_CPY_pct), not another amount of the log (Vein %, Minz %)
export const isNamedMineral = (col) => MINERAL_ABBR.has(stemOf(col).replace(/^(mn|min|mnl|sul|sulph)[\s_-]+/i, "").toLowerCase());
// the text columns beside a mineral column: MN_CPY_pct -> MN_CPY_style; py_sum -> py_dist, py_morph (any case)
export function companionColumns(col, headers) {
  const stem = stemOf(col);
  if (!stem || stem === col) return [];
  const want = new Set(COMPANION.map((w) => `${stem}_${w}`.toLowerCase()));
  return (headers || []).filter((h) => want.has(String(h).trim().toLowerCase().replace(/[\s-]+/g, "_")));
}
export function isSumMineralColumn(h, headers = []) {
  const m = SUM_NAME.exec(String(h ?? "").trim());
  if (!m || IGNORED.test(String(h).trim())) return false;
  const stem = m[1].replace(/^(mn|min|mnl|sul|sulph)[\s_-]+/i, "").toLowerCase();
  return MINERAL_ABBR.has(stem) || companionColumns(h, headers).length > 0;
}
export const isPercentColumn = (h) => PCT_NAME.test(String(h ?? "").trim()) && !IGNORED.test(String(h ?? "").trim());
export const isMineralAmountColumn = (h, headers = []) => isPercentColumn(h) || isSumMineralColumn(h, headers); // #3307
// TASKS.csv #3727 (Scottie Gold review: '+ Add CSV layer' on an assay workbook pre-ticked al_pct, ca_pct, fe_pct … ti_pct as 'Minerals in this file'
// and stored the lab results as nine '% visual' layers) — a lab element column is not a mineral: an oxide (SiO2_pct, Fe2O3 (%)), or a column whose
// name before its unit is an element symbol (fe_pct, Fe (%), S%), unless that symbol is also a logging abbreviation (Au, Ag, Mo, Sb, Ga: visible
// gold, molybdenite, galena). In a table that reads as assays those count as elements too, and so does an element with a method code (Fe_ICP_pct).
// A mineralization prefix (MN_CPY_pct) is not an element (Mn).
const LAB_UNIT = /(^|[\s_(-])(ppm|ppb|gpt|g\/t|opt|oz\/t)([\s_)-]|$)/i;
const MINERAL_PREFIX = /^(mn|min|mnl|sul|sulph)[\s_-]+./i;
// -> null (not an element) | { exact: the name is the symbol and its unit, abbr: the symbol is also a mineral abbreviation }
function labElement(h) {
  const s = String(h ?? "").trim();
  if (!s || IGNORED.test(s)) return null;
  if (oxideOfHeader(s)) return { exact: true, abbr: false };
  const sym = isElementColumn(s) || isElementColumn(stemOf(s)); // the stem: S%, Cu%
  if (!sym) return null;
  const stem = stemOf(s).replace(/[\s_(-]*(ppm|ppb|gpt|g\/t|opt|oz\/t)\)?$/i, "").trim();
  if (MINERAL_PREFIX.test(stem)) return null; // MN_CPY_pct: a mineral, with the mineralization prefix
  const exact = stem.toLowerCase() === String(sym).toLowerCase();
  return { exact, abbr: exact && MINERAL_ABBR.has(stem.toLowerCase()) };
}
// a table that reads as lab assays: three or more element columns in ppm / ppb / g/t, or named exactly as an element that is not a logging
// abbreviation (fe_pct, al_pct, s_pct)
export const ASSAY_TABLE_MIN = 3;
export function isAssayTable(headers) {
  let n = 0;
  for (const h of headers || []) { const e = labElement(h); if (e && (LAB_UNIT.test(String(h).trim()) || (e.exact && !e.abbr))) n++; }
  return n >= ASSAY_TABLE_MIN;
}
const labIn = (h, assays) => { const e = labElement(h); return !!e && (assays || (e.exact && !e.abbr)); };
export const isLabElementColumn = (h, headers = []) => labIn(h, isAssayTable(headers));
// the mineral's code for the Mineralization layer: MN_CPY_pct -> CPY, py_sum -> PY
export const mineralCode = (col) => stemOf(col).replace(/^(mn|min|mnl|sul|sulph)[\s_-]+/i, "").toUpperCase() || String(col).toUpperCase();

export function percentNumber(v) {
  const s = String(v ?? "").trim();
  if (!s) return NaN;
  const x = Number(s.replace(/%$/, "").trim());
  return Number.isFinite(x) ? x : NaN;
}

// the style / habit text column beside a mineral column: MN_CPY_pct -> MN_CPY_style (any case), or null
export const styleColumnFor = (col, headers) => companionColumns(col, headers)[0] || null; // the first companion (#3307)

// the per-cent columns of the file (not mapped as the hole / from / to), in file order -> [{ col, n, max, style }]; blank ones have n 0
export function percentColumns(headers, rows, mapping = {}, { sample = 200000 } = {}) {
  const used = new Set([mapping.hole_id, mapping.from, mapping.to, mapping.depth].filter(Boolean));
  const assays = isAssayTable(headers); // #3727 — lab element columns are not minerals
  const list = (headers || []).filter((h) => !used.has(h) && isMineralAmountColumn(h, headers) && !labIn(h, assays)); // _sum: #3307
  const step = Math.max(1, Math.floor((rows || []).length / sample));
  return list.map((col) => {
    let n = 0, max = -Infinity;
    for (let i = 0; i < (rows || []).length; i += step) { const x = percentNumber(rows[i]?.[col]); if (Number.isFinite(x)) { n++; if (x > max) max = x; } }
    const companions = companionColumns(col, headers);
    return { col, n: step > 1 ? n * step : n, max: n ? max : null, style: companions[0] || null, companions };
  });
}

// TASKS.csv #3052 (Matt's decisions 2026-11-14; design docs/ideas/composition-logs.md) — a log of components that sum to 100 per interval (the WA
// iron material-type log: 43 Met_<component>_pct columns): three or more per-cent columns with values whose row sums have a median of 98-102 (rows
// with all of them blank not counted). -> { n (components), median, off (rows more than 5 from 100), offHoles (up to 8) } | null
export const COMPOSITION_MIN = 3, COMPOSITION_TOL = 2, COMPOSITION_OFF = 5;
export function compositionOf(cols, rows, mapping = {}, { sample = 200000 } = {}) {
  const use = (cols || []).filter((c) => c.n > 0).map((c) => c.col);
  if (use.length < COMPOSITION_MIN || !(rows || []).length) return null;
  const step = Math.max(1, Math.floor(rows.length / sample)), sums = [];
  let off = 0; const offHoles = new Set();
  for (let i = 0; i < rows.length; i += step) {
    const r = rows[i]; let any = false, t = 0;
    for (const c of use) { const v = percentNumber(r?.[c]); if (Number.isFinite(v)) { any = true; t += v; } }
    if (!any) continue;
    sums.push(t);
    if (Math.abs(t - 100) > COMPOSITION_OFF) { off++; if (offHoles.size < 8 && mapping.hole_id) offHoles.add(String(r?.[mapping.hole_id] ?? "").trim()); }
  }
  if (sums.length < 3) return null;
  sums.sort((a, b) => a - b);
  const median = sums.length % 2 ? sums[sums.length >> 1] : (sums[sums.length / 2 - 1] + sums[sums.length / 2]) / 2;
  if (Math.abs(median - 100) > COMPOSITION_TOL) return null;
  return { n: use.length, median: Math.round(median * 100) / 100, off: step > 1 ? off * step : off, offHoles: [...offHoles] };
}
// the code of a component: its column without the per-cent marker and without the affix every component column shares (Met_HEM_pct -> HEM)
export function componentPrefix(cols) {
  const stems = (cols || []).map((c) => stemOf(c));
  if (stems.length < 2) return "";
  let pre = stems[0];
  for (const st of stems) while (pre && !st.startsWith(pre)) pre = pre.slice(0, -1);
  const cut = Math.max(pre.lastIndexOf("_"), pre.lastIndexOf("-"), pre.lastIndexOf(" ")); // only up to a separator: Met_HEM / Met_HMT keep HEM / HMT
  return cut >= 0 ? pre.slice(0, cut + 1) : "";
}
export const componentCode = (col, prefix = "") => { const st = stemOf(col); return (prefix && st.startsWith(prefix) ? st.slice(prefix.length) : st).toUpperCase() || String(col).toUpperCase(); };
export const MIXED = "MIXED", MIXED_BELOW = 50;

// the box is offered for an interval table (hole, from, to) guessed as Mineralization or Custom layer, with no code column chosen for
// Mineralization, and at least two per-cent columns with values -> the columns, or null
export function perMineralOffer(target, headers, rows, mapping = {}) {
  if (target !== "mnlgy" && target !== "custom" && target !== "litho") return null; // litho: a composition only (#3052)
  if (!mapping.hole_id || !mapping.from || !mapping.to || mapping.depth) return null;
  const cols = percentColumns(headers, rows, mapping);
  const comp = compositionOf(cols, rows, mapping); // #3052
  if (comp) { const out = cols.slice(); out.composition = { ...comp, prefix: componentPrefix(cols.filter((c) => c.n > 0).map((c) => c.col)) }; return out; }
  if (target === "litho") return null;
  // a code column: the Mineralization layer as before. The guess (#2889) can take a mineral's own style column (MN_CPY_style: diss, vein …) as the
  // code: that is a property of one mineral, not a mineralization code, so the box is still offered
  if (target === "mnlgy" && mapping.value && !isMineralAmountColumn(mapping.value, headers) && !cols.some((c) => c.companions.includes(mapping.value))) return null;
  return cols.filter((c) => c.n > 0).length >= 2 ? cols : null;
}

// TASKS.csv #3727 — what the box left out as lab results, for the dialog to say: the per-cent / amount columns that are element assays, and whether
// the table reads as assays -> { cols, assay } | null (nothing left out, or the box does not apply to this target / mapping)
export function labColumnsLeftOut(target, headers, mapping = {}) {
  if (target !== "mnlgy" && target !== "custom" && target !== "litho") return null;
  if (!mapping.hole_id || !mapping.from || !mapping.to || mapping.depth) return null;
  const used = new Set([mapping.hole_id, mapping.from, mapping.to, mapping.depth].filter(Boolean));
  const cols = (headers || []).filter((h) => !used.has(h) && isMineralAmountColumn(h, headers) && isLabElementColumn(h, headers));
  return cols.length ? { cols, assay: isAssayTable(headers) } : null;
}

// what the dialog's choices are: the ticked mineral columns (default: every column with values) and the columns summed as sulphides
// (opt-in: none by default) -> { cols: [...], sum: [...] }
// TASKS.csv #3307 — mode: "single" (Matt's default for Mineralization: one layer, coloured by mineral, Value = Total min) or "layers" (#3205: one
// numeric layer per mineral; the default for a Custom layer); colourBy: "dominant" or one of the ticked columns
// TASKS.csv #3944 (Matt's first-time test, 2026-11-21: "lithology is being categorized with the wrong field ... I have it mapped to unit but still chooses a
// different field") — a composition's components (lith1_pct, lith2_pct, lith3_pct: 100 / 0 / 0 on a log of one lithology per interval) became the codes of
// every interval, over the Value column the user had chosen (all rows "LITH1"). A code column the user chose always wins: the composition is then
// offered, not applied, until the user picks "single" or "layers" in the box (mode "off" is the default). A guessed column (valueGuess, #2889) or a
// component column itself is not a choice.
export function codeColumnChosen(modal, cols) {
  const v = modal?.mapping?.value;
  return !!v && !(modal?.valueGuess && modal.valueGuess.col === v) && !(cols || []).some((c) => c.col === v);
}
export function perMineralChoice(modal, cols) {
  const withValues = (cols || []).filter((c) => c.n > 0).map((c) => c.col);
  const comp = cols?.composition || null; // #3052
  const mode = modal?.mineralMode || (comp ? (codeColumnChosen(modal, cols) ? "off" : "single") : modal?.target !== "custom" ? "single" : "layers"); // off: #3944
  // #3052 — a composition's per-component layers start with none ticked (43 layers otherwise); its one layer takes every component
  const ticked = (modal?.mineralCols ?? (comp && mode === "layers" ? [] : withValues)).filter((c) => withValues.includes(c));
  const sum = comp ? [] : (modal?.mineralSum || []).filter((c) => withValues.includes(c));
  const colourBy = !comp && ticked.includes(modal?.mineralColourBy) ? modal.mineralColourBy : "dominant";
  const t = Number(modal?.mixedBelow), mixedBelow = comp ? (Number.isFinite(t) && t >= 0 && t <= 100 ? t : MIXED_BELOW) : null;
  return { cols: ticked, sum, mode, colourBy, composition: comp, mixedBelow };
}

const MAX_PCT = 100;
// one mineral's rows: an interval with a number for that mineral, 0-100; the style column rides along as a text field
// -> { rows: [{ hole_id, from, to, value, [style]: text }], none: intervals with no value of it, outside: values below 0 or over 100 }
export function mineralRows(allRows, mapping, col, style = null) {
  const rows = []; let none = 0, outside = 0;
  for (const r of allRows || []) {
    const hole_id = String(r?.[mapping.hole_id] ?? "").trim(), from = Number(r?.[mapping.from]), to = Number(r?.[mapping.to]);
    if (!hole_id || !Number.isFinite(from) || !Number.isFinite(to) || String(r?.[mapping.from] ?? "").trim() === "" || String(r?.[mapping.to] ?? "").trim() === "") continue;
    const v = percentNumber(r[col]);
    if (!Number.isFinite(v)) { none++; continue; }
    if (v < 0 || v > MAX_PCT) { outside++; continue; }
    const row = { hole_id, from, to, value: v };
    if (style) { const s = String(r[style] ?? "").trim(); if (s) row[style] = s; }
    rows.push(row);
  }
  return { rows, none, outside };
}

// the total of the ticked sulphide columns per interval: an interval with a number in any of them (a blank one counts as none logged, 0);
// a column's value outside 0-100 leaves the interval out (counted), and a total over 100 too -> { rows, none, outside }
export function sumRows(allRows, mapping, cols) {
  const rows = []; let none = 0, outside = 0;
  for (const r of allRows || []) {
    const hole_id = String(r?.[mapping.hole_id] ?? "").trim(), from = Number(r?.[mapping.from]), to = Number(r?.[mapping.to]);
    if (!hole_id || !Number.isFinite(from) || !Number.isFinite(to) || String(r?.[mapping.from] ?? "").trim() === "" || String(r?.[mapping.to] ?? "").trim() === "") continue;
    let any = false, bad = false, total = 0;
    for (const c of cols) { const v = percentNumber(r[c]); if (!Number.isFinite(v)) continue; any = true; if (v < 0 || v > MAX_PCT) bad = true; total += v; }
    if (!any) { none++; continue; }
    if (bad || total > MAX_PCT) { outside++; continue; }
    rows.push({ hole_id, from, to, value: Math.round(total * 1e6) / 1e6 });
  }
  return { rows, none, outside };
}

export const UNIT = "% visual"; // the legend writes it in brackets: "(% visual)"
// layer names (project text, English): the column is the name, no abbreviation table assumed; the unit, % visual, is the layer's own, which
// the legend and labels add (in the name too it read "MN_CPY_pct (% visual) (% (visual))")
export const mineralLayerName = (base, col) => `${base}: ${col}`;
export const sumLayerName = (base, cols) => `${base}: total of ${cols.join(" + ")}`;

// the layers of a plan (the commit's work, here so it loads on demand): -> { layers: [{ name, rows, notes }], made: [label: count], outside }
export function perMineralLayers(allRows, mapping, plan, fileName, totalLabel = (cols) => `total of ${cols.join(" + ")}`) {
  const base = String(fileName).replace(/\.(csv|txt|xlsx?)$/i, "");
  const layers = [], made = []; let outside = 0;
  const push = (name, rows, notes, label) => { for (const r of rows) r._src = fileName; layers.push({ name, rows, notes }); made.push(`${label}: ${rows.length.toLocaleString()}`); };
  for (const { col, style } of plan.cols) {
    const out = mineralRows(allRows, mapping, col, style);
    outside += out.outside;
    if (out.rows.length) push(mineralLayerName(base, col), out.rows, `Visual estimate logged as a per cent of each interval (column ${col}${style ? `; ${style} kept on each interval` : ""}). ${out.none} interval(s) with no value of it are not in this layer. Source: ${fileName}.`, col);
  }
  if (plan.sum.length) {
    const out = sumRows(allRows, mapping, plan.sum);
    outside += out.outside;
    if (out.rows.length) push(sumLayerName(base, plan.sum), out.rows, `Total per interval of ${plan.sum.join(", ")}, the columns ticked as sulphides at import (a blank column counted as none logged; an interval with none of them is not in this layer). Source: ${fileName}.`, totalLabel(plan.sum));
  }
  return { layers, made, outside };
}

// TASKS.csv #3307 — the one Mineralization layer: each interval's code is its dominant mineral (or, coloured by one mineral, that mineral where it
// is logged and 'No <code>' elsewhere), its extra is Total min (the sum of the ticked minerals), and every ticked mineral and its text companions
// ride along as fields. An interval with none of them is not in the layer (counted). -> { rows, mapping, customFields, none, outside }
export const MIN_CODE_COL = "__min_code", MIN_TOTAL_COL = "__min_total";
export function singleMineralRows(allRows, mapping, plan, colourBy = "dominant") {
  const cols = plan.cols.map((c) => c.col);
  const rows = []; let none = 0, outside = 0, noHole = 0;
  const empty = (r) => mapping?.hole_id && [mapping.hole_id, mapping.from].every((c) => String(r?.[c] ?? "").trim() === ""); // TASKS.csv #6080 — a line with no hole ID and no depth is no interval
  for (const r of allRows || []) {
    let total = 0, best = null, bestV = -Infinity, any = false;
    for (const c of cols) {
      const v = percentNumber(r?.[c]);
      if (!Number.isFinite(v)) continue;
      if (v < 0) { outside++; continue; }
      any = true; total += v;
      if (v > bestV) { bestV = v; best = c; }
    }
    if (!any || total <= 0) { if (empty(r)) noHole++; else none++; continue; }
    if (plan.composition) { // #3052 — the dominant component, MIXED where it is under the threshold; the value is its share, not the total (100)
      const code = bestV < plan.mixedBelow ? MIXED : componentCode(best, plan.composition.prefix);
      rows.push({ ...r, [MIN_CODE_COL]: code, [MIN_TOTAL_COL]: String(Math.round(bestV * 1e6) / 1e6) });
      continue;
    }
    const code = colourBy === "dominant" ? mineralCode(best) : percentNumber(r?.[colourBy]) > 0 ? mineralCode(colourBy) : `No ${mineralCode(colourBy)}`;
    rows.push({ ...r, [MIN_CODE_COL]: code, [MIN_TOTAL_COL]: String(Math.round(total * 1e6) / 1e6) });
  }
  const customFields = plan.composition ? [{ column: MIN_TOTAL_COL, name: "Dominant share (%)", type: "number" }] : []; // #3052
  for (const c of plan.cols) {
    customFields.push({ column: c.col, name: c.col, type: "number" });
    for (const t of c.companions || []) customFields.push({ column: t, name: t });
  }
  // #3052 — a composition keeps its share as the field above; only the Mineralization layer has an amount of its own (extra)
  return { rows, mapping: { ...mapping, value: MIN_CODE_COL, ...(!plan.composition || plan.target === "mnlgy" ? { extra: MIN_TOTAL_COL } : {}) }, customFields, none, outside, noHole };
}

// the import's plan from the dialog's data, or null when the box does not apply (or every mineral was unticked: the import is the value column)
export function mineralPlan(target, headers, allRows, mapping, data) {
  const offer = perMineralOffer(target, headers, allRows, mapping);
  if (!offer) return null;
  const { cols, sum, mode, colourBy, composition, mixedBelow } = perMineralChoice({ ...data, target }, offer); // composition, mixedBelow: #3052
  if (mode === "off") return null; // #3944 — the code column the user chose stands
  if (mode === "single" ? !cols.length : !cols.length && sum.length < 2) return null;
  const pick = (col) => { const o = offer.find((c) => c.col === col); return { col, style: o?.style || null, companions: o?.companions || [] }; };
  return { mode, colourBy, cols: cols.map(pick), sum: mode === "layers" && sum.length >= 2 ? sum : [], blank: offer.filter((c) => !c.n).map((c) => c.col), composition, mixedBelow, target };
}
