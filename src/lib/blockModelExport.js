// TASKS.csv #411 — block model as CSV for estimation / mine-planning software (Datamine, Vulcan, Surpac
// and Leapfrog all import "centroid + block size + attributes" CSV): XC, YC, ZC, XINC, YINC, ZINC and the
// value, plus the estimation's per-block support fields when present. Coordinates are the project CRS.
import { oxideColumn, unitInName } from "./oxideColumn.js"; // TASKS.csv #6037
import { axesText, oneUnit } from "./axesUnits.js"; // TASKS.csv #5742
import { SUPPORT_CODES, perHoleCap } from "./estimation.js"; // perHoleCap: #1049
import { capAuditText } from "./geochem.js"; // TASKS.csv #674
import { holeOutLine } from "./crossValRows.js"; // TASKS.csv #5987
import { oneHoleLine } from "./oneHole.js"; // TASKS.csv #6055
import { FORMULA_LEAD } from "./tabular.js"; // TASKS.csv #1041
import { budgetPause, nextTask } from "./compactTable.js"; // TASKS.csv #5438
import { figuresOff } from "./metreUnits.js"; import { withoutFigures, WITHHELD } from "./withoutFigures.js"; import { rangeNamed } from "./paramRows.js"; // TASKS.csv #5334

// TASKS.csv #529 — the value column / array name carries the unit when the model recorded one: "Au_ppm", not "Au"
// (ppm or ppb? the file couldn't say). g/t and % become "gpt" / "pct" so the name stays a plain identifier.
// TASKS.csv #5345 — a geoML run adds models that are not grades beside the one that is: the P90 - P10 spread, a unit's probability, its uncertainty. What each holds is in
// params.value (whatever the model is renamed to); one saved before geoML models kept their parameters is known by the name the run gave it.
const geomlHolds = (m) => (m?.source !== "geoml" ? "" : String(m.params?.value || m.name || ""));
export const isGeomlSpread = (m) => /^P90 [-−] P10|P90 − P10/.test(geomlHolds(m));
// TASKS.csv #5683 — a block's value for a file: NaN where it has none. A typed array turns null (and "") into 0, a measured zero
export const blockNumber = (v) => (v == null || v === "" ? NaN : Number(v));
export const isGeomlNotGrade = (m) => isGeomlSpread(m) || (m?.params?.value ? /^(probability|uncertainty) of/ : /^geoML — (P\(|uncertainty \()/).test(geomlHolds(m));
// TASKS.csv #1026 (review #1016) — the Data Support Index and kriging-variance models copy the estimate's params, so
// they went out as "Au_ppm ... in ppm" holding 0-1 indices or ppm-squared variances. Their value is named and unitized
// from their source (which also covers models saved before this): SUPPORT_INDEX (no unit), KV_Au_ppm2 (ppm squared).
const gradeName = (el, u, tag) => (oxideColumn(el, u) ? unitInName(u) : [el, tag].filter(Boolean).join("_")); // #6037 — SiO2_pct, else Cu_pct
export function derivedValue(model) {
  const src = String(model?.source || ""), el = model?.params?.element, u = model?.params?.unit;
  if (/^support-index-/.test(src)) return { property: "SUPPORT_INDEX", unit: null };
  if (src === "kriging-variance") {
    if (model.params?.varianceScale === "log10") return { property: `KV${el ? `_${el}` : ""}_log10`, unit: `log10${u ? ` ${u}` : ""}, squared` }; // #4855
    const tag = u ? String(u).replace(/^g\/t$/i, "gpt").replace(/^%$/, "pct") : "";
    return { property: `KV${el || tag ? `_${gradeName(el, u, tag)}` : ""}${tag ? "2" : ""}`, unit: u ? `${u} squared` : null };
  }
  // #5345 — geoML's spread copies the grade run's params: it went out as the grade's own column (Cu_pct)
  if (isGeomlSpread(model)) return { property: `P90_P10${el || u ? `_${gradeName(el, u, u ? String(u).replace(/^g\/t$/i, "gpt").replace(/^%$/, "pct") : "")}` : ""}`, unit: u || null };
  return null;
}
export function valueUnit(model) { const d = derivedValue(model); return d ? d.unit : model?.params?.unit || null; }
export const NOT_A_RESOURCE_SOURCE = /^(estimate|support-index)-|^geoml$|^kriging-variance$|^calc$/; // #1026 — kriging variance too; calc: a block-calculator model (#3164)
export function valueColumnName(model) {
  const d = !model.property && derivedValue(model);
  if (d) return d.property.replace(/[^\w]+/g, "_");
  const base = String(model.property || model.params?.element || "value");
  const u = model.params?.unit;
  const unit = u ? String(u).replace(/^g\/t$/i, "gpt").replace(/^%$/, "pct") : "";
  return (model.property ? base : gradeName(base, u, unit)).replace(/[^\w]+/g, "_") || "value";
}
// TASKS.csv #1050 (review #1016, resource geologist) — the numeric per-block fields beside the value, for the writers that
// carry arrays rather than CSV columns (VTK CELL_DATA, OMF data). VTK wrote only the value (named "value", with no
// element or unit) and OMF value + support, so COVERAGE (#943: a merged block's real share), KV and the sample counts
// never left the app except in the CSV. Names as the CSV's columns. -> [{ name, get }] for the fields some cell carries
const num = (v) => (Number.isFinite(v) ? v : null);
const CELL_FIELDS = [
  ["N_SAMPLES", (c) => num(c.nSamples)], ["N_HOLES", (c) => num(c.nHoles)], ["HOLE_SHARE", (c) => num(c.holeShare)], // HOLE_SHARE: the dominant hole's share of the weight (#1617)
  ["SUPPORT", (c) => (typeof c.support === "number" ? num(c.support) : null)],
  ["SUPPORT_CODE", (c) => (typeof c.support === "string" && SUPPORT_CODES[c.support] != null ? SUPPORT_CODES[c.support] : null)],
  ["SUPPORT_INDEX", (c) => num(c.supportIndex)], ["ONE_SIDED", (c) => (c.oneSided === true ? 1 : null)] /* #5522 */, ["COVERAGE", (c) => num(c.coverage)], ["KV", (c) => num(c.kv)], ["NEAREST_M", (c) => num(c.nearestSampleM)],
  // TASKS.csv #1044 — a vector (MVI) inversion's magnetization direction per cell: inclination positive down, declination
  // clockwise from GRID north (potential.py _inc_dec); the direction is the point of choosing MVI, and no writer kept it
  ["INC_DEG", (c) => num(c.inc)], ["DEC_GRID_DEG", (c) => num(c.dec)],
  ["DENSITY", (c) => num(c.density)], // TASKS.csv #3297 — the density Grade-tonnage kept with the model, t/m3
];
// TASKS.csv #1093 (review #1016, geophysicist) — a single DC/IP line's cells are the axis-aligned boxes around its
// rotated 2D cells (dcip.js sectionCells: dx = |ux| ds + |uy| T, dy = |uy| ds + |ux| T): on Woodjam's 330-degree lines
// each box is 1.37 cells wide in x and y, overlaps its neighbours and holds 1.87x the true volume. With model.section
// ({ azimuthDeg, u, widthM }) the true along-line length ds is recovered from the box: -> { ds, T, dz, volume } | null.
export function sectionTrueSize(model, c) {
  const s = model?.section;
  if (!s || !Array.isArray(s.u) || !(s.widthM > 0)) return null;
  const ax = Math.abs(s.u[0]), ay = Math.abs(s.u[1]), T = s.widthM;
  const ds = ax >= ay ? (c.dx - ay * T) / ax : (c.dy - ax * T) / ay;
  if (!(ds > 0)) return null;
  return { ds, T, dz: c.dz, volume: ds * T * c.dz };
}
export function sectionHeaderLine(model) {
  const s = model?.section;
  if (!s) return null;
  return `2D section of DC/IP ${/^line(?![a-z])/i.test(s.line || "") ? "" : "line " /* #5772 */}${s.line || ""}: each block is a cell of the 2D inversion, true size (along the line) x ${s.widthM} m (across) x dz, on a line at azimuth ${s.azimuthDeg} deg (grid). XINC / YINC are the axis-aligned box around that rotated cell, so on an oblique line the boxes overlap their neighbours and hold more than the cell's volume: take volumes from VOLUME_M3 (the true cell), and the exact geometry from the DC/IP section CSV (distance, x, y, z, ds, dz).`;
}

// TASKS.csv #5906 — a 3D DC / IP model's blocks below the depth of investigation hold the inversion's extrapolation: 0 for one of those, 1 for the others. Only
// in a model that has some: a file without them ("Hidden") needs no such column. #5979 — INSIDE_LIMIT, was MEASURED: an inverted value is not a measured one
export const hasUnmeasured = (cells) => (cells || []).some((c) => c.unmeasured);
export const insideFlag = (c) => (c.unmeasured ? 0 : 1);
export const INSIDE_TEXT = "1 = inside the sensitivity limit, 0 = below it (the inversion's extrapolation, not data)";
// extra (TASKS.csv #3014 part c): [{ name, get }] value columns of the model's set (model.exportExtra), written first, where some cell has one
export function numericCellFields(cells, extra = []) {
  const own = CELL_FIELDS.filter(([, get]) => (cells || []).some((c) => get(c) != null)).map(([name, get]) => ({ name, get }));
  // TASKS.csv #3179 — DOMAIN is text, which a VTK / OMF numeric array cannot hold: its code (1, 2 … in the order the domains first appear), with the legend in the file's title / description
  const dl = domainLegend(cells), codeOf = new Map(dl.map(([code, name]) => [name, code]));
  const dom = dl.length ? [{ name: "DOMAIN_CODE", get: (c) => (c.domain == null ? null : codeOf.get(String(c.domain)) ?? null) }] : [];
  const seen = hasUnmeasured(cells) ? [{ name: "INSIDE_LIMIT", get: insideFlag }] : []; // #5906
  return [...(extra || []).filter((e) => (cells || []).some((c) => e.get(c) != null)), ...seen, ...own, ...dom];
}
// the domains of a hard-boundary estimate as [[1, 'name'], …], in the order they first appear; [] when no block has one
export function domainLegend(cells) {
  const seen = new Map();
  for (const c of cells || []) if (c.domain != null && !seen.has(String(c.domain))) seen.set(String(c.domain), seen.size + 1);
  return [...seen].map(([name, code]) => [code, name]);
}
export const domainLegendText = (cells) => { const dl = domainLegend(cells); return dl.length ? `DOMAIN_CODE: ${dl.map(([k, n]) => `${k} = ${n}`).join(", ")}.` : ""; };

// TASKS.csv #979 — the centroid and size column names: Datamine's (also read by Vulcan, Surpac and Leapfrog) or
// Micromine's, which the block-model import already recognizes (#659), so a Micromine user does not map six fields
export const BLOCK_COLUMN_NAMES = {
  datamine: ["XC", "YC", "ZC", "XINC", "YINC", "ZINC"],
  micromine: ["EAST", "NORTH", "RL", "_EAST", "_NORTH", "_RL"],
};
// the optional per-block columns, in the CSV's order of preference, and which of them a cell carries
const OPT = ["INSIDE_LIMIT", "N_SAMPLES", "N_HOLES", "SUPPORT", "SUPPORT_CODE", "SUPPORT_INDEX", "ONE_SIDED", "COVERAGE", "VOLUME_M3", "KV", "NEAREST_M", "INC_DEG", "DEC_GRID_DEG", "HOLE_SHARE", "DOMAIN", "DENSITY"]; // DENSITY: #3297; KV / NEAREST_M: #1049; INC / DEC: #1044; HOLE_SHARE: #1617
const optHas = (model, c, flagged) => [flagged, c.nSamples != null, c.nHoles != null, c.support != null, typeof c.support === "string" && SUPPORT_CODES[c.support] != null, Number.isFinite(c.supportIndex), c.oneSided === true, Number.isFinite(c.coverage), !figuresOff() /* #5334 */ && (Number.isFinite(c.coverage) || !!sectionTrueSize(model, c)) /* #1093 */, Number.isFinite(c.kv), Number.isFinite(c.nearestSampleM), Number.isFinite(c.inc), Number.isFinite(c.dec), Number.isFinite(c.holeShare), c.domain != null, Number.isFinite(c.density)]; // DOMAIN: #3014
function* optScan(model) { // the optional columns some cell carries, in the order they first appear; in steps (#5438)
  const cells = model.cells || [], out = [], seen = new Set(), flagged = hasUnmeasured(cells); // flagged: #5906
  for (let i = 0; i < cells.length && seen.size < OPT.length; i++) { optHas(model, cells[i], flagged).forEach((h, k) => { if (h && !seen.has(k)) { seen.add(k); out.push(OPT[k]); } }); if (i % 4096 === 4095) yield; }
  return out;
}
const optPresent = (model) => { const it = optScan(model); let r = it.next(); while (!r.done) r = it.next(); return r.value; };
const RESERVED = new Set([...Object.values(BLOCK_COLUMN_NAMES).flat(), ...OPT, "DOMAIN_CODE"]);
// TASKS.csv #4677 — the names every writer uses. The property's column took its name as it was, so a property called KV, SUPPORT, XC or RL
// (the block dialog takes any name, an imported model keeps its source's column name) wrote two columns of one name: the grade was lost
// under KV / SUPPORT, and the object writer put it in place of the XC coordinate. The export's own fields keep their names; the
// property's column and the set's other columns (exportExtra) take the first free name after case folding (KV_2). names: the
// centroid naming, or null for the writers without coordinate columns (VTK, OMF). fields: true when the caller needs the optional
// columns (the CSV writers): otherwise the cells are scanned only when a clash is possible.
// -> { coords, value, extra: [name], extraFields: exportExtra with those names, opt: [optional column names] | null }
export function blockFieldMap(model, names = "datamine", { fields = !!names, found = null } = {}) { // found: optPresent's answer, when known
  const coords = names ? [...(BLOCK_COLUMN_NAMES[names] || BLOCK_COLUMN_NAMES.datamine)] : [];
  const own = valueColumnName(model), ex = model.exportExtra || [];
  const fold = (v) => String(v).toUpperCase();
  const wanted = [own, ...ex.map((e) => e.name)].map(fold);
  const clash = wanted.some((w) => RESERVED.has(w)) || new Set(wanted).size < wanted.length;
  const opt = fields || clash ? found || optPresent(model) : null;
  const used = new Set([...coords, ...(opt || []), ...(!names && (model.cells || []).some((c) => c.domain != null) ? ["DOMAIN_CODE"] : [])].map(fold));
  const unique = (base) => { let name = base; for (let n = 2; used.has(fold(name)); n++) name = `${base}_${n}`; used.add(fold(name)); return name; };
  const value = unique(own);
  const extraFields = ex.map((e) => { const name = unique(e.name); return name === e.name ? e : { ...e, name }; });
  return { coords, value, extra: extraFields.map((e) => e.name), extraFields, opt };
}
export function blockModelRows(model, names = "datamine") {
  const map = blockFieldMap(model, names), valueName = map.value; // #4677 — unique names
  const [X, Y, Z, DX, DY, DZ] = map.coords, flagged = hasUnmeasured(model.cells); // #5906
  return (model.cells || []).map((c) => {
    const row = { [X]: +c.x.toFixed(3), [Y]: +c.y.toFixed(3), [Z]: +c.z.toFixed(3), [DX]: +Number(c.dx).toFixed(4), [DY]: +Number(c.dy).toFixed(4), [DZ]: +Number(c.dz).toFixed(4), /* #978 — sizes saved as Float32 read back as 3.3329999446868896 */ [valueName]: c.value };
    for (const e of map.extraFields) row[e.name] = e.get(c); // #3014 part c — the set's other elements beside the value (null: no estimate there)
    if (flagged) row.INSIDE_LIMIT = insideFlag(c);
    if (c.nSamples != null) row.N_SAMPLES = c.nSamples;
    if (c.nHoles != null) row.N_HOLES = c.nHoles;
    if (Number.isFinite(c.holeShare)) row.HOLE_SHARE = +c.holeShare.toFixed(3); // #1617
    if (c.support != null) row.SUPPORT = typeof c.support === "number" ? +c.support.toFixed(4) : c.support;
    // #529 — the support class as a number too (software that only reads numeric columns dropped it), and the index
    if (typeof c.support === "string" && SUPPORT_CODES[c.support] != null) row.SUPPORT_CODE = SUPPORT_CODES[c.support];
    if (Number.isFinite(c.supportIndex)) row.SUPPORT_INDEX = +c.supportIndex.toFixed(4);
    if (c.oneSided === true) row.ONE_SIDED = 1; // #5522 — left out of Grade-tonnage's interpolated blocks: the table can be built again from the file
    // TASKS.csv #943 — a block merged on import (over the cell budget) is a full coarse cell; the share of it the source
    // model's blocks filled, and that real volume, so tonnage is not taken from the block size
    if (Number.isFinite(c.coverage)) { row.COVERAGE = +c.coverage.toFixed(4); if (!figuresOff()) row.VOLUME_M3 = +(c.coverage * c.dx * c.dy * c.dz).toFixed(3); }
    else { const t = figuresOff() ? null : sectionTrueSize(model, c); if (t) row.VOLUME_M3 = +t.volume.toFixed(3); } // #1093 — a DC/IP section cell's true volume
    // TASKS.csv #1049 (review #1016, resource geologist) — every kriged block carries its kriging variance and every
    // estimated one its nearest-sample distance; neither reached the CSV
    if (Number.isFinite(c.kv)) row.KV = +c.kv.toPrecision(6);
    if (Number.isFinite(c.nearestSampleM)) row.NEAREST_M = +c.nearestSampleM.toFixed(2);
    if (Number.isFinite(c.inc)) row.INC_DEG = +c.inc.toFixed(1); // #1044
    if (Number.isFinite(c.dec)) row.DEC_GRID_DEG = +c.dec.toFixed(1);
    if (c.domain != null) row.DOMAIN = c.domain; // TASKS.csv #3014 — a hard-boundary estimate: the domain each block took
    if (Number.isFinite(c.density)) row.DENSITY = +c.density.toFixed(3); // #3297
    return row;
  });
}

// TASKS.csv #1041 (review #1016, performance #4) — blockModelRows + Papa.unparse took 33 s and +0.8 GB of heap for 1M
// blocks (49 s / +1.55 GB for 2M) on the UI thread: an object per block, then every value back to a string and regex-
// checked. This writes the same text (same columns in the same first-seen order, the same number formatting, Papa's
// quoting and CRLF line ends, no trailing newline: test/blockModelCsv1041.test.mjs compares the two) straight from the
// cells, in chunks of `chunk` lines; blockModelCsvText awaits between chunks so the window repaints. #5438 — whenever a few ms of work are done, at
// every size (it paused only above 200,000 cells, every 50,000 lines: 1.2-1.6 s in one block at 200,000).
const csvCell = (v) => {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  let s = String(v), q = false;
  if (typeof v === "string" && FORMULA_LEAD.test(s)) { s = "'" + s; q = true; }
  const e = s.replace(/"/g, '""');
  if (q || /[\r\n",\uFEFF]/.test(e) || e[0] === " " || e[e.length - 1] === " ") return `"${e}"`;
  return e;
};
export function* blockModelCsvChunks(model, names = "datamine", chunk = 50000, found = null) {
  const cells = model.cells || [];
  if (!cells.length) return;
  // the columns in the order toExportCsv's union of row keys gives: the base seven, then each optional one where it first appears; the
  // names from the one field map (#4677), so no two columns share a name
  const map = blockFieldMap(model, names, { fields: true, found });
  const extra = map.extraFields; // #3014 part c — the set's other elements, right after the value
  const fields = [...map.coords, map.value, ...map.extra, ...map.opt];
  const col = Object.fromEntries(OPT.map((k) => [k, fields.indexOf(k)]));
  const width = fields.length;
  let lines = [fields.map(csvCell).join(",")];
  const row = new Array(width);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    row.fill("");
    row[0] = String(+c.x.toFixed(3)); row[1] = String(+c.y.toFixed(3)); row[2] = String(+c.z.toFixed(3));
    row[3] = String(+Number(c.dx).toFixed(4)); row[4] = String(+Number(c.dy).toFixed(4)); row[5] = String(+Number(c.dz).toFixed(4));
    row[6] = csvCell(c.value);
    for (let k = 0; k < extra.length; k++) row[7 + k] = csvCell(extra[k].get(c)); // #3014 part c
    if (col.INSIDE_LIMIT >= 0) row[col.INSIDE_LIMIT] = String(insideFlag(c)); // #5906
    if (c.nSamples != null) row[col.N_SAMPLES] = csvCell(c.nSamples);
    if (c.nHoles != null) row[col.N_HOLES] = csvCell(c.nHoles);
    if (Number.isFinite(c.holeShare)) row[col.HOLE_SHARE] = String(+c.holeShare.toFixed(3)); // #1617
    if (c.support != null) row[col.SUPPORT] = typeof c.support === "number" ? String(+c.support.toFixed(4)) : csvCell(c.support);
    if (typeof c.support === "string" && SUPPORT_CODES[c.support] != null) row[col.SUPPORT_CODE] = csvCell(SUPPORT_CODES[c.support]);
    if (Number.isFinite(c.supportIndex)) row[col.SUPPORT_INDEX] = String(+c.supportIndex.toFixed(4));
    if (c.oneSided === true) row[col.ONE_SIDED] = "1"; // #5522
    if (Number.isFinite(c.coverage)) { row[col.COVERAGE] = String(+c.coverage.toFixed(4)); if (!figuresOff()) row[col.VOLUME_M3] = String(+(c.coverage * c.dx * c.dy * c.dz).toFixed(3)); }
    else { const t = figuresOff() ? null : sectionTrueSize(model, c); if (t) row[col.VOLUME_M3] = String(+t.volume.toFixed(3)); } // #1093
    if (Number.isFinite(c.kv)) row[col.KV] = String(+c.kv.toPrecision(6));
    if (Number.isFinite(c.nearestSampleM)) row[col.NEAREST_M] = String(+c.nearestSampleM.toFixed(2));
    if (Number.isFinite(c.inc)) row[col.INC_DEG] = String(+c.inc.toFixed(1));
    if (Number.isFinite(c.dec)) row[col.DEC_GRID_DEG] = String(+c.dec.toFixed(1));
    if (c.domain != null) row[col.DOMAIN] = csvCell(c.domain); // #3014
    if (Number.isFinite(c.density)) row[col.DENSITY] = String(+c.density.toFixed(3)); // #3297 — the density Grade-tonnage kept with the model (t/m3)
    lines.push(row.join(","));
    if (lines.length >= chunk) { yield lines.join("\r\n"); lines = []; }
  }
  if (lines.length) yield lines.join("\r\n");
}
export const blockModelCsvTextSync = (model, names) => [...blockModelCsvChunks(model, names)].join("\r\n");
const TEXT_PART = 1000; // lines, a few ms
export async function blockModelCsvText(model, names = "datamine", onProgress = null, pause = budgetPause(12, nextTask)) {
  const out = [], n = (model.cells || []).length;
  let done = 0, p;
  const scan = optScan(model);
  let r = scan.next();
  while (!r.done) { if ((p = pause())) await p; r = scan.next(); }
  for (const part of blockModelCsvChunks(model, names, TEXT_PART, r.value)) {
    out.push(part);
    done = Math.min(n, done + TEXT_PART);
    if (onProgress) onProgress(done, n);
    if ((p = pause())) await p; // let the window repaint
  }
  return out.join("\r\n");
}

// TASKS.csv #1095 (review #1016, geophysicist) — a model block-averaged on import (#159: OMF / UBC over the cell budget)
// was exported coarse with no word of it: Woodjam's ZTEM 330 x 348 x 63 (7.2 M cells) became 55 x 50 x 32, its peak
// 1.0 S/m read 0.196. voxel.js coarsenRecord is stored on the model (params.coarsenedFrom); coarsenedText is its
// sentence for every export header.
export function coarsenedText(c) {
  if (!c) return null;
  const f = (v) => (v == null ? "?" : Number(v.toPrecision(3)));
  return `Block-averaged on import: ${c.shape.join(" x ")} cells (${c.cellsFrom.toLocaleString()}) merged ${c.factors.join(" x ")} into ${c.cellsTo.toLocaleString()} (${c.rule}), to stay within the 3D cell budget. These are the averaged values: the source file's values ran ${f(c.fineMin)} to ${f(c.fineMax)}, and peaks are lower here. Re-import with a larger cell budget for finer detail.`;
}

// Parameter lines for the file header (provenance stamp, #404): whatever the model recorded.
export function blockModelParamLines(model, names = "datamine") { // names: the CSV's centroid naming, for the value column's name (#4677)
  const p = rangeNamed(figuresOff() ? withoutFigures(model.params || {}) : model.params || {}); // #5334, #5346
  const vname = blockFieldMap(model, names, { fields: false }).value;
  const lines = [`Block model: ${model.name} (${(model.cells || []).length} blocks, source ${model.source || "import"})`];
  if (!oneUnit()) lines.push(`Units: ${axesText()} (block widths across the map are in the easting / northing unit, block heights in metres)`); // #5742
  if (model.section) lines.push(sectionHeaderLine(model)); // #1093
  if (p.coarsenedFrom) lines.push(coarsenedText(p.coarsenedFrom)); // #1095
  if (model.exportExtraNote) lines.push(model.exportExtraNote); // #3014 part c — the set's columns
  if (derivedValue(model)) lines.push(`Values: ${vname}${valueUnit(model) ? ` in ${valueUnit(model)}` : " (no unit)"}`); // #1026
  else if (p.unit) lines.push(`Values: ${vname} in ${p.unit}${p.capValue != null ? `; cap ${p.capValue} ${p.capUnit || p.unit}` : ""}`); // #529
  if ((model.cells || []).some((c) => Number.isFinite(c.coverage))) lines.push("COVERAGE: the share of each block the model fills (a partial block, or blocks merged on import to fit the cell budget)" + (figuresOff() ? `. ${WITHHELD}.` : "; VOLUME_M3 = COVERAGE x the block size. Take volume and tonnage from VOLUME_M3, not from the block size.")); // #943
  if (hasUnmeasured(model.cells)) lines.push(`INSIDE_LIMIT: ${INSIDE_TEXT}`); // #5906
  if (model.supportCutoff > 0 && !model.seenBody && /^(mag|grav)$/.test(model.method)) lines.push(`SUPPORT: an older rule, the cell's sensitivity over the best-seen cell's; GeoStrix hides the cells under ${model.supportCutoff}`); // #5877
  if ((model.cells || []).some((c) => typeof c.support === "string")) lines.push(`SUPPORT_CODE: ${Object.entries(SUPPORT_CODES).map(([k, v]) => `${v} = ${k}`).join(", ")}`);
  if ((model.cells || []).some((c) => c.oneSided === true)) lines.push("ONE_SIDED: 1 = the drill holes within the search are all on one side of the block; a grade-tonnage table of interpolated blocks leaves it out"); // #5522
  Object.entries(p).forEach(([k, v]) => {
    if (v == null || typeof v === "object" || k === "maxSamplesPerHole") return; // the per-hole cap: once, as applied (below)
    lines.push(`${k}: ${v}`);
  });
  // TASKS.csv #674 — the object-valued params were dropped, so a trended estimate's header gave a 150 m sphere and
  // 16 samples with no ellipsoid, no per-hole limit and no cap audit: not reproducible elsewhere.
  // #1049 — the cap the estimator applied (perHoleCap: the smaller of an entered max per hole and max / min holes); the
  // entered value and the implicit one were printed as two disagreeing "maxSamplesPerHole" lines (3, then 8)
  if (p.maxSamples > 0 && (p.minHoles > 1 || p.maxSamplesPerHole > 0)) {
    const cap = perHoleCap(p.maxSamples, p.minHoles || 1, p.maxSamplesPerHole || 0), implicit = p.minHoles > 1 ? Math.max(1, Math.ceil(p.maxSamples / p.minHoles)) : null;
    lines.push(`maxSamplesPerHole: ${cap} applied (${[p.maxSamplesPerHole > 0 ? `entered ${p.maxSamplesPerHole}` : null, implicit != null ? `max samples / min holes = ${implicit}` : null].filter(Boolean).join("; the smaller of: ")})`);
  }
  // #1049 — the variogram ordinary kriging used, and how the blocks were kriged: without them the estimate cannot be redone
  const vg = p.variogram;
  if (vg) lines.push(`variogram: ${vg.model}, nugget ${vg.nugget}, sill ${vg.sill}, range ${vg.range} m, ${vg.fitted ? `fitted to the composites at run time${vg.lagM ? ` (lag ${vg.lagM} m)` : ""}` : "entered"}${vg.frame ? `, ${vg.frame}` : ""}`);
  const kb = p.krigingBlocks;
  if (kb) lines.push(`krigingBlocks: ${Object.entries(kb).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  if ((model.cells || []).some((c) => Number.isFinite(c.kv))) lines.push(`KV: the block's ordinary-kriging variance${p.varianceScale === "log10" ? ` (log10${p.unit ? ` ${p.unit}` : ""}, squared)` : p.unit ? ` (${p.unit} squared)` : ""}, from the data layout under the variogram: not a grade error`);
  if ((model.cells || []).some((c) => Number.isFinite(c.nearestSampleM))) lines.push("NEAREST_M: distance from the block centre to the nearest composite used, metres");
  if ((model.cells || []).some((c) => Number.isFinite(c.inc))) lines.push("INC_DEG / DEC_GRID_DEG: the cell's magnetization direction from the vector inversion: inclination in degrees, positive down; declination in degrees clockwise from GRID north (add the grid convergence's opposite for true north). An estimate, not a palaeomagnetic measurement."); // #1044
  const t = p.searchTrend;
  if (t) lines.push(`searchTrend: "${t.name}" dip ${t.dip} towards ${t.dipAzimuth}, pitch ${t.pitch}, ratios ${t.ratios?.max} : ${t.ratios?.int} : ${t.ratios?.min}${t.ellipsoidM ? `; search ellipsoid ${t.ellipsoidM.join(" x ")} m` : ""}`);
  if (p.searchAlong) lines.push(`searchAlong: "${p.searchAlong.name}" (${p.searchAlong.points} points, as it was then): ${p.searchAlong.alongM} m along it, ${p.searchAlong.acrossM} m across. Thin lodes come out too thick: not for tonnes`); // TASKS.csv #5990 — an object param
  const hf = p.heightsFrom; // TASKS.csv #5543 — an object param
  if (hf) lines.push(`heightsFrom: "${hf.name}": the search measured up and down from it; ${hf.samplesLeftOut} of ${hf.samples} sample(s) without a height left out${hf.samplesUnderAFold ? ` (${hf.samplesUnderAFold} where it folds over itself)` : ""}; ${hf.blocksWithoutHeight} block(s) in reach without a height not estimated${hf.blocksWithoutHeight ? ` (${(100 * hf.blocksWithoutHeight / hf.blocksInReach).toFixed(1)} % of those in reach: the volume is too small by that much)` : ""}`);
  if (p.holeOutCheck) lines.push(holeOutLine(p.holeOutCheck)); // TASKS.csv #5987 — an object param
  if (p.oneHoleCheck) lines.push(oneHoleLine(p.oneHoleCheck)); // TASKS.csv #6055 — an object param
  if (p.capAudit) lines.push(`capAudit: ${capAuditText(p.capAudit, p.unit || "")}`);
  if (p.mlsBlocks) lines.push(`mlsBlocks: ${Object.entries(p.mlsBlocks).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  // TASKS.csv #3164 — a block-calculator model: its formula and what each name in it was (an object param, so not in the loop above)
  const calc = p.calc;
  if (calc?.formula) lines.push(`formula: ${calc.formula}${calc.unit ? ` (in ${calc.unit})` : ""}; ${(calc.inputs || []).map((x) => `${x.var} = "${x.model}"${x.unit ? ` (${x.unit})` : ""}`).join("; ")}`);
  return lines;
}
