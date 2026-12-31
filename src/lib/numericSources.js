// TASKS.csv #1741 / #1708 (review #1645, Copley) — a numeric downhole log (mag susc, SG, RQD, recovery) or a numeric field of a
// custom layer (a SWIR white-mica wavelength, a QuickLog chalcopyrite %) can be estimated into a block model or shelled like a
// grade. The rows are turned into assay-shaped intervals under one "element" so the estimation, compositing, capping and
// variogram code runs unchanged. Values are used as logged: the import never rescales a susceptibility, so the unit label
// says "SI" and the dialogs say "as logged". Pure.
import { t as tr } from "./i18n.js"; // TASKS.csv #5891
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3749
import { logFilterOf, movingMedian } from "./logFilter.js"; // TASKS.csv #3241 — moved out so the 3D View can import it alone
export { logFilterOf, filterLogRows, withFilteredLogs } from "./logFilter.js";
import { numericLayerFields } from "./evidenceSources.js";
import { isNumericLayer } from "./domainLayers.js";
import { suscUnitHint } from "./drillholeConstraints.js"; // TASKS.csv #2079
import { isTable, rowCount, fieldOf, countWhere } from "./layerColumns.js"; // TASKS.csv #3140
import { rowsRefOf } from "./tableFields.js"; // TASKS.csv #3140 step 2 — a layer's rows or its Table, without building the rows

export const LOG_SOURCES = {
  magsusc: { label: "Mag. susc.", unit: "SI", logScale: true },
  sg: { label: "Specific gravity", unit: "t/m³", logScale: false }, // TASKS.csv #3564 / #3694 — the density layer's one unit everywhere (was g/cc here, t/m³ in the 3D View, Data table, Compositing and Grade-tonnage); 1 t/m³ = 1 g/cc
  geotech: { label: "RQD", unit: "%", logScale: false },
  recovery: { label: "Recovery", unit: "%", logScale: false },
};
export const CUSTOM_UNIT = "as logged";
export const POINT_SUPPORT_M = 1; // a depth-only reading stands for this much core (less when the readings are closer)
const MIN_ROWS = 3;

const num = (v) => { const n = typeof v === "number" ? v : v === "" || v == null ? NaN : Number(v); return Number.isFinite(n) ? n : NaN; };

// -> [{ key, label, symbol, unit, n, logScale, field, layerKey | layerId }]: the built-in numeric logs, then every numeric field
// of every custom layer (its value column when that is numeric, then the extra numeric columns), by layer name
// TASKS.csv #2915 (review #2876, WA iron) — builtinFields ({ labelOf }) adds the numeric extra fields of the built-in interval logs
// (Lithology's Met_CLA_pct: a clay % on every strand interval was offered nowhere but SQL), keyed log:<layer>:<field>
const BUILTIN_FIELD_LOGS = ["litho", "alt", "vein", "breccia", "weath", "formation", "structzone", "geotech", "mnlgy"];
// TASKS.csv #3116 — a log's valid range and despike ({ range: [lo, hi], despikeM }: project.logValidRange[key] for a built-in log, the layer's
// validRange / despikeM for an imported one) as the choice carries them, and the words its label adds so no tool reads filtered readings
// unsaid: "Mag. susc. (range 0–5,000, despiked 1 m)"
const fmt = (v) => Number(v).toLocaleString("en-US", { maximumSignificantDigits: 6 });
export function logFilterLabel(f, say = (k, v) => k.replace(/\{(\w)\}/g, (m, x) => v[x])) {
  const parts = [], end = (v) => (Number.isFinite(v) ? fmt(v) : "…");
  if (f?.validRange) parts.push(say("range {a}–{b}", { a: end(f.validRange[0]), b: end(f.validRange[1]) }));
  if (f?.despikeM > 0) parts.push(say("despiked {v} m", { v: fmt(f.despikeM) }));
  return parts.length ? ` (${parts.join(", ")})` : "";
}
// TASKS.csv #5891 — a source's name as a list shows it: the built-in logs and the filter words in the window's language. label and symbol stay
// English: they are saved with a model and matched by name
export const sourceLabel = (s) => { const said = logFilterLabel(s), name = said && s.label.endsWith(said) ? s.label.slice(0, -said.length) : s.label; return (LOG_SOURCES[s.layerKey]?.label === name ? tr(name) : name) + (name === s.label ? "" : logFilterLabel(s, tr)); };
export function numericSourceChoices({ layers, customLayers, models = true, builtinFields = null, logValidRange = null } = {}) { // models: #2397 — false leaves out layers evaluated from a model; logValidRange: #3116
  const out = [];
  for (const [k, m] of Object.entries(LOG_SOURCES)) {
    const n = (layers?.[k] || []).filter((r) => Number.isFinite(num(r.value))).length;
    // TASKS.csv #2079 (review #2013, Woodjam) — a mag-susc log of 0.055 to 181 was labelled SI (181 SI is more than pure magnetite): the
    // unit is SI only when the readings can be SI (lib/drillholeConstraints.js suscUnitHint); otherwise 'as logged'
    const own = String(logValidRange?.[k]?.unit ?? "").trim(); // TASKS.csv #3448 — the unit the user stated for this built-in log, before any guess
    const unit = own || (k === "magsusc" && suscUnitHint((layers?.[k] || []).map((r) => r.value))?.likely !== "si" ? CUSTOM_UNIT : m.unit);
    const f = logFilterOf(logValidRange?.[k]); // #3116
    if (n >= MIN_ROWS) out.push({ key: `log:${k}`, label: m.label + logFilterLabel(f), symbol: m.label, unit, n, logScale: m.logScale, field: "value", layerKey: k, ...f });
  }
  const extraFields = []; // #2915 — listed last, so the X-Y default axis and the older lists keep their order
  if (builtinFields) for (const k of BUILTIN_FIELD_LOGS) {
    const rows = layers?.[k] || [];
    if (!rows.length) continue;
    const name = builtinFields.labelOf ? builtinFields.labelOf(k) : k;
    for (const f of numericLayerFields(rows, { min: MIN_ROWS }).filter((x) => !["from", "to", "value", "depth", "hole_id"].includes(x))) {
      const n = rows.filter((r) => Number.isFinite(num(r[f]))).length;
      if (n < MIN_ROWS) continue;
      const label = `${name} › ${f}`;
      extraFields.push({ key: `log:${k}:${f}`, label, symbol: label, unit: CUSTOM_UNIT, n, logScale: false, field: f, layerKey: k });
    }
  }
  // TASKS.csv #2397 / #2421 (review #2325, WA uranium) — Downhole logs opened on "Drilling method › Casing depth (27)" (first by name) against
  // a 49,684-reading gamma log; a binned log's per-bin count ("› n") was offered as a log, and a model evaluated on the holes ("On holes:
  // ...", sourceModel) as an Estimation source (a model of a model); and every custom field read "as logged" though the log import keeps the unit (customLayers[].unit, #2160), so an
  // eU3O8 estimate had no metal. Now: no bin counts; evaluated models last (and none with models: false); the layer's own unit on its value / min / max; imported logs
  // (a unit or a bin size) first, then by reading count.
  const custom = [];
  for (const c of customLayers || []) {
    if (c.sourceModel != null && !models) continue;
    const rows = rowsRefOf(c) || []; // #3140 step 2: a Table layer's Table, its rows not built
    const fields = numericLayerFields(rows, { min: MIN_ROWS }).filter((f) => f !== "from" && f !== "to" && f !== "value" && !(c.binM && f === "n"));
    if (isNumericLayer(rows)) fields.unshift("value");
    for (const f of fields) {
      if (f === "value" && c.valueField && c.fieldUnits?.[c.valueField] && fields.includes(c.valueField)) continue; // TASKS.csv #3700 (5) — a kept composite layer's value is its first element, listed once, as that field
      const n = countWhere(rows, f, (v) => Number.isFinite(num(v))); // TASKS.csv #3140: rows or a Table, the same count
      if (n < MIN_ROWS) continue;
      const label = f === "value" ? String(c.name) : `${c.name} › ${f}`;
      const unit = c.fieldUnits?.[f] ? String(c.fieldUnits[f]) /* #3700 (5) — a kept composite layer's field: its element's unit */ : c.unit && (f === "value" || (c.binM && (f === "min" || f === "max"))) ? String(c.unit) : CUSTOM_UNIT;
      const said = f === "value" ? logFilterLabel(logFilterOf({ range: c.validRange, despikeM: c.despikeM })) : ""; // #3116
      custom.push({ key: `custom:${c.id}:${f}`, label: label + said, symbol: label, unit, ...(c.fieldUnits?.[f] && gradeUnitLabel(f, unit) !== unit ? { unitLabel: gradeUnitLabel(f, unit) } /* TASKS.csv #3749 — the name a list shows: g/t for Au in ppm (labels only) */ : {}), n, logScale: false, field: f, layerId: c.id, ...(c.binM ? { binM: c.binM } : {}) /* #2396 */, _log: c.sourceModel != null ? 2 : c.unit || c.binM ? 0 : 1, _name: String(c.name) });
    }
  }
  custom.sort((a, b) => a._log - b._log || b.n - a.n || a._name.localeCompare(b._name));
  for (const ch of custom) { delete ch._log; delete ch._name; out.push(ch); }
  out.push(...extraFields);
  return out;
}

export function findNumericSource(key, ctx) { // ctx may carry builtinFields (#2915) for a log:<layer>:<field> key
  if (typeof key !== "string" || !(key.startsWith("log:") || key.startsWith("custom:"))) return null;
  return numericSourceChoices(ctx).find((s) => s.key === key) || null;
}

// the median gap between a hole's depth-only readings, over every hole (NaN with no pairs)
export function medianPointSpacing(rows) { // exported for geochemXYColour (#4170): the colour field reads a point log with the support the value does
  const byHole = new Map();
  for (const r of rows) (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push(r.depth);
  const gaps = [];
  for (const ds of byHole.values()) { ds.sort((a, b) => a - b); for (let i = 1; i < ds.length; i++) if (ds[i] > ds[i - 1]) gaps.push(ds[i] - ds[i - 1]); }
  if (!gaps.length) return NaN;
  gaps.sort((a, b) => a - b);
  return gaps[(gaps.length - 1) >> 1]; // the lower median: dense readings get the shorter support
}

// The source's rows as assay-shaped intervals: { hole_id, from, to, values: { [symbol]: v }, source: "log" }. An interval row
// keeps its from / to; a depth-only reading is given `pointSupport` m of core centred on its depth (or the readings' own median
// spacing when that is shorter), so the estimation can length-weight it like any other sample instead of dropping it as zero-length.
export function sourceAssays(choice, { layers, customLayers } = {}, { pointSupport = POINT_SUPPORT_M, leaveOut = null /* #6117: a Set of holes not to read (blast holes in Estimation) */ } = {}) {
  const layer = choice.layerKey ? null : (customLayers || []).find((c) => c.id === choice.layerId);
  const rows = choice.layerKey ? layers?.[choice.layerKey] || [] : rowsRefOf(layer) || []; // #3140 step 2
  const symbol = choice.symbol, field = choice.field || "value";
  // TASKS.csv #2953 (review #2876, WA iron: one bin of -821,754.9 flattened the susceptibility box plot) — the log layer's valid range
  // (customLayers[].validRange [lo, hi], either end blank), set in Downhole logs: readings outside it are left out here, so Downhole logs,
  // Estimation and Grade shell all read the same readings, and counted (outOfRange)
  // TASKS.csv #3116 — a built-in log's range and despike ride on the choice (numericSourceChoices' logValidRange); an imported log's on its layer
  const own = field === "value" ? (layer ? logFilterOf({ range: layer.validRange, despikeM: layer.despikeM }) : logFilterOf({ range: choice.validRange, despikeM: choice.despikeM })) : {};
  const vr = own.validRange || null, despikeM = own.despikeM || 0;
  const outside = vr ? (v) => (Number.isFinite(vr[0]) && v < vr[0]) || (Number.isFinite(vr[1]) && v > vr[1]) : null;
  let outOfRange = 0;
  const pointRows = [];
  const assays = [];
  let skipped = 0;
  const kept = []; // [r, v]: in range, with a hole
  if (isTable(rows)) {
    // TASKS.csv #3140 — a big log held as columns: read by index; a kept reading carries only what the steps below read (its hole and depths),
    // so the layer's rows are never built
    const N = rowCount(rows), gV = fieldOf(rows, field), gH = fieldOf(rows, "hole_id"), gF = fieldOf(rows, "from"), gT = fieldOf(rows, "to"), gD = fieldOf(rows, "depth"), gN = fieldOf(rows, "n");
    for (let i = 0; i < N; i++) {
      const v = num(gV(i)), hole = gH(i);
      if (leaveOut?.has(hole)) continue;
      if (!Number.isFinite(v) || hole == null) { skipped++; continue; }
      if (outside && outside(v)) { outOfRange++; continue; }
      kept.push([{ hole_id: hole, from: gF(i), to: gT(i), depth: gD(i), n: gN(i) }, v]);
    }
  } else for (const r of rows) {
    if (leaveOut?.has(r.hole_id)) continue;
    const v = num(r[field]);
    if (!Number.isFinite(v) || r.hole_id == null) { skipped++; continue; }
    if (outside && outside(v)) { outOfRange++; continue; } // #2953
    kept.push([r, v]);
  }
  const values = despikeM ? movingMedian(kept, despikeM) : null; // #3116
  for (let i = 0; i < kept.length; i++) {
    const r = kept[i][0], v = values ? values[i] : kept[i][1];
    const from = num(r.from), to = num(r.to);
    // w (TASKS.csv #2951): a binned log's bin carries its count of readings (downholeLogChannels: n), so a mean over bins can weigh each by it
    const w = choice.binM && field === "value" && Number.isFinite(num(r.n)) && num(r.n) > 0 ? num(r.n) : undefined;
    if (Number.isFinite(from) && Number.isFinite(to) && to > from) { assays.push({ hole_id: r.hole_id, from, to, values: { [symbol]: v }, source: "log", ...(w ? { w } : {}) }); continue; }
    const d = Number.isFinite(from) && from === to ? from : num(r.depth);
    if (!Number.isFinite(d)) { skipped++; continue; }
    pointRows.push({ hole_id: r.hole_id, depth: d, v });
  }
  let support = pointSupport;
  if (pointRows.length) {
    const sp = medianPointSpacing(pointRows);
    if (Number.isFinite(sp) && sp < support) support = Math.max(0.1, sp);
    for (const p of pointRows) assays.push({ hole_id: p.hole_id, from: p.depth - support / 2, to: p.depth + support / 2, values: { [symbol]: p.v }, source: "log" });
  }
  return { assays, assayElements: [{ symbol, unit: choice.unit }], symbol, unit: choice.unit, pointRows: pointRows.length, pointSupport: pointRows.length ? support : null, skipped, ...(vr ? { outOfRange, validRange: vr } : {}), ...(despikeM ? { despikeM } : {}) };
}


// log10 of the sample values, for an estimate that is a geometric mean per block (susceptibility varies over decades, so an
// arithmetic average of neighbours is dominated by the one magnetite-rich reading). Values at or below zero are floored at
// half the smallest positive value and counted.
export function logPoints(points) {
  let minPos = Infinity;
  for (const p of points) if (p.value > 0 && p.value < minPos) minPos = p.value;
  const floor = Number.isFinite(minPos) ? minPos / 2 : 1e-6;
  let belowFloor = 0;
  const out = points.map((p) => { let v = p.value; if (!(v > floor)) { if (v <= 0 || v < floor) belowFloor++; v = floor; } return { ...p, value: Math.log10(v), rawValue: p.value }; }); // rawValue: a grade limit is in data units (#4853)
  return { points: out, floor, belowFloor, back: backFrom(out, floor) };
}
export const unlogValue = (v) => 10 ** v;
// TASKS.csv #6137 — 10 ** log10(v) is often not v (0.3 comes back as 0.30000000000000004 or a digit under): a block whose log is exactly a sample's
// gets that sample's own value back
function backFrom(points, floor) {
  let own = null; // filled on the first use
  return (v) => { if (!own) { own = new Map(); for (const p of points) own.set(p.value, p.rawValue > floor ? p.rawValue : floor); } return own.get(v) ?? 10 ** v; };
}
// a dense grid's values back to data units, in place (NaN = no data stays NaN)
export function unlogGrid(grid, back = unlogValue) { // back: logPoints' own (#6137)
  const v = grid?.values;
  if (!v) return grid;
  for (let i = 0; i < v.length; i++) if (Number.isFinite(v[i])) v[i] = back(v[i]);
  return grid;
}
