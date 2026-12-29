// TASKS.csv #3563 (Fireweed rehearsal) — a table of the project's drillhole data to sort, filter and read: the assays and each interval / point layer, every stored column (a density's
// method, low_recovery and comment included) with its unit in the heading, all rows (the dialog windows them). Pure: the store's arrays in, a table out.
//   buildTable(source, store) -> { source, label, columns: [{ key, label, numeric, unit?, element? }], n, cell(row, col), below(row, col), column(col) }
//     TASKS.csv #6022 — a cell is read from the source row when it is asked for: an array for each of 111,000 assays, and a look at every qualifier, held the window before
//     the first screen. below: the cell is flagged under detection ('<'). column: all of one column's values, read once and kept while it is sorted or filtered by.
//   parseColumnFilter(text, numeric) -> (value) => boolean | null   ('>= 6', '6..8', '= 3.1', 'REG', '!REG', '"exact"')
//   applyTable(table, { filters, search, sort }) -> Int32Array of row indices
import { LAYER_META } from "./layers.js";
import { rowCount, rowAt, fieldOf } from "./layerColumns.js";
import { t as tr } from "./i18n.js";
import { reportedLimit } from "./detectionLimit.js"; // TASKS.csv #4168
import { qualifierOf } from "./assayFlags.js"; // TASKS.csv #5474
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3698
import { assayAttrNames, assayAttrValue } from "./assayExtraFields.js"; // TASKS.csv #3755

const INTERVAL_KEYS = ["litho", "alt", "vein", "breccia", "weath", "formation", "structzone", "geotech", "recovery", "sg", "litho_gc", "alt_gc", "mnlgy", "magsusc", "structure"];
const HIDDEN = new Set(["_src", "tip", "color", "colour", "values", "attrs", "codes", "all_codes", "modelled", "modelColor", "numeric"]);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// the sources a project can show: the assays and every layer with rows -> [{ key, label, count }]
export function tableSources(store) {
  const out = [];
  if ((store.assays || []).length) out.push({ key: "assays", label: tr("Assays"), count: store.assays.length });
  for (const k of INTERVAL_KEYS) { const n = rowCount(store.layers?.[k]); if (n) out.push({ key: k, label: tr(LAYER_META[k]?.label || k), count: n }); }
  for (const l of store.customLayers || []) { const n = rowCount(l?.rows); if (n && !rowAt(l.rows, 0)?.modelled) out.push({ key: `custom:${l.id}`, label: String(l.name || "Custom layer"), count: n }); }
  return out;
}

const first = (key) => ["hole_id", "from", "to", "depth", "sample_id"].indexOf(key);
// the columns of a set of row objects: hole, depth(s) first, the value, then the rest in their order of appearance (up to `sample` rows looked at)
function columnsOf(rows, valueLabel, unit, sample = 400) {
  const seen = new Map();
  const n = Math.min(rowCount(rows), sample);
  for (let i = 0; i < n; i++) for (const [k, v] of Object.entries(rowAt(rows, i) || {})) if (!HIDDEN.has(k) && !k.startsWith("_") && (v == null || typeof v !== "object") && !seen.has(k)) seen.set(k, isNum(v));
  for (let i = 0; i < n; i++) for (const [k, v] of Object.entries(rowAt(rows, i) || {})) if (seen.has(k) && !isNum(v) && v != null && v !== "") seen.set(k, false);
  const keys = [...seen.keys()].sort((a, b) => { const fa = first(a), fb = first(b); return (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb) || (a === "value" ? -1 : b === "value" ? 1 : 0); });
  return keys.map((k) => ({ key: k, label: k === "value" ? (unit ? `${valueLabel} (${unit})` : valueLabel) : k === "from" || k === "to" || k === "depth" ? `${k} (m)` : k, numeric: !!seen.get(k), ...(k === "value" && unit ? { unit } : {}) }));
}

// TASKS.csv #4168 — what a cell reads as: a flagged ('<') cell prints the limit the lab reported ('<2'), not '<' + the stored HALF limit ('<1'); the number itself stays the stored one for sorting and filtering
export function cellText(table, rowIndex, colIndex, v) {
  if (v == null || v === "") return "";
  if (typeof v === "number" && table?.below?.(rowIndex, colIndex)) return `<${reportedLimit(v, 12)}`;
  return typeof v === "number" ? String(+v.toPrecision(10)) : String(v);
}

export function buildTable(source, store) {
  let label = "", columns = [], n = 0;
  let read = []; // one reader per column: (row) -> its value
  let below = () => false; // TASKS.csv #3732 — the cell is flagged below detection ('<'); the number stays a number for sorting and filtering
  if (source === "assays") {
    label = tr("Assays");
    const els = (store.assayElements || []).filter((e) => e?.symbol);
    const base = [{ key: "hole_id", label: "hole_id", numeric: false }, { key: "from", label: "from (m)", numeric: true }, { key: "to", label: "to (m)", numeric: true }];
    const raw = store.assays || [];
    const hasId = raw.some((a) => a.sample_id != null && a.sample_id !== "");
    if (hasId) base.push({ key: "sample_id", label: "sample_id", numeric: false });
    const hasType = raw.some((a) => a.sample_type);
    if (hasType) base.push({ key: "sample_type", label: "sample_type", numeric: false });
    const attrNames = assayAttrNames(raw); // TASKS.csv #3755 — the sample fields kept at import (Zone, Target ...), after the sample columns
    attrNames.forEach((k) => base.push({ key: `attr:${k}`, label: k, numeric: false }));
    columns = [...base, ...els.map((e) => ({ key: `el:${e.symbol}`, label: e.unit ? `${e.symbol} (${gradeUnitLabel(e.symbol, e.unit)})` : e.symbol, numeric: true, unit: e.unit || undefined, element: e.symbol }))]; // g/t for a precious metal stored in ppm (#3698)
    n = raw.length;
    read = columns.map((c) => {
      const s = c.element;
      if (s) return (i) => raw[i].values?.[s] ?? raw[i].notRead?.[s] ?? null; // notRead: #4678 — a cell that was no number, as written
      return c.key.startsWith("attr:") ? (i) => assayAttrValue(raw[i], c.label) : (i) => raw[i][c.key];
    });
    below = (i, ci) => { const s = columns[ci]?.element, a = raw[i]; return !!s && (!!a.qualifiers || !!a.bdl) && isNum(a.values?.[s]) && qualifierOf(a, s) === "<"; }; // #5474: the bdl list too
  } else {
    const custom = String(source).startsWith("custom:");
    const layer = custom ? (store.customLayers || []).find((l) => `custom:${l.id}` === source) : null;
    const lay = custom ? layer?.rows : store.layers?.[source];
    const meta = LAYER_META[source];
    label = custom ? String(layer?.name || "Custom layer") : tr(meta?.label || source);
    columns = columnsOf(lay, custom ? label : tr(meta?.label || source), custom ? layer?.unit || "" : meta?.unit || "");
    n = rowCount(lay);
    read = columns.map((c) => { const f = fieldOf(lay, c.key); return (i) => f(i) ?? null; });
  }
  const kept = new Map();
  const column = (ci) => { let v = kept.get(ci); if (!v) kept.set(ci, (v = Array.from({ length: n }, (_, i) => read[ci](i)))); return v; };
  return { source, label, columns, n, cell: (i, ci) => read[ci](i), below, column };
}

// a column filter: numbers take '>= 6', '> 6', '<= 3', '< 3', '= 3.1', '6..8' and a plain number; text takes a substring, '!word' (not containing), '"exact"' (equal); null for an empty box
export function parseColumnFilter(text, numeric) {
  const t = String(text ?? "").trim();
  if (!t) return null;
  if (numeric) {
    let m = /^(>=|<=|>|<|=|==)\s*(-?\d+(?:[.,]\d+)?)$/.exec(t);
    if (m) { const x = Number(m[2].replace(",", ".")); const op = m[1]; return (v) => isNum(v) && (op === ">=" ? v >= x : op === "<=" ? v <= x : op === ">" ? v > x : op === "<" ? v < x : v === x); }
    m = /^(-?\d+(?:[.,]\d+)?)\s*(?:\.\.|–|—|to)\s*(-?\d+(?:[.,]\d+)?)$/i.exec(t);
    if (m) { const a = Number(m[1].replace(",", ".")), b = Number(m[2].replace(",", ".")); const lo = Math.min(a, b), hi = Math.max(a, b); return (v) => isNum(v) && v >= lo && v <= hi; }
    m = /^-?\d+(?:[.,]\d+)?$/.exec(t);
    if (m) { const x = Number(t.replace(",", ".")); return (v) => isNum(v) && v === x; }
    if (/^(blank|empty|none)$/i.test(t)) return (v) => v == null || v === "";
    if (/^(!blank|filled|any)$/i.test(t)) return (v) => isNum(v);
  }
  if (/^"[^"]*"$/.test(t)) { const w = t.slice(1, -1).toLowerCase(); return (v) => String(v ?? "").toLowerCase() === w; }
  if (t.startsWith("!")) { const w = t.slice(1).trim().toLowerCase(); return w ? (v) => !String(v ?? "").toLowerCase().includes(w) : null; }
  if (/^(blank|empty)$/i.test(t)) return (v) => v == null || v === "";
  const w = t.toLowerCase();
  return (v) => String(v ?? "").toLowerCase().includes(w);
}

// filters: { [columnIndex]: text }; search: text found in any column; sort: { col, dir: 1 | -1 } | null -> Int32Array of the row indices to show, in order
export function applyTable(table, { filters = {}, search = "", sort = null } = {}) {
  const preds = [];
  for (const [ci, text] of Object.entries(filters || {})) { const c = table.columns[Number(ci)]; const p = c ? parseColumnFilter(text, c.numeric) : null; if (p) preds.push([table.column(Number(ci)), p]); }
  const q = String(search || "").trim().toLowerCase();
  const { cell, n } = table, wide = table.columns.length;
  const inNumbers = /^[\d.e+-]*$/.test(q); // no number is written with any other character: its cells need not be turned to text (#6022)
  const told = new Map(); // a number seen before: does its text hold the search (grades repeat, and writing a number out is the slow part)
  const holds = (v) => { let h = told.get(v); if (h === undefined) { h = String(v).includes(q); if (told.size < 50000) told.set(v, h); } return h; };
  const kept = new Int32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    let ok = true;
    for (const [vals, p] of preds) if (!p(vals[i])) { ok = false; break; }
    if (ok && q) { ok = false; for (let k = 0; k < wide; k++) { const v = cell(i, k); if (isNum(v) ? inNumbers && holds(v) : v != null && String(v).toLowerCase().includes(q)) { ok = true; break; } } }
    if (ok) kept[m++] = i;
  }
  const out = kept.subarray(0, m);
  return sort && table.columns[sort.col] ? sortRows(out, table.column(sort.col), table.columns[sort.col].numeric, sort.dir === -1 ? -1 : 1) : out.slice();
}

// the rows by one column, blanks last in either direction, ties in the table's own order. TASKS.csv #6022 — each cell is read once and compared as a number: its own, or for a
// text column its text's place among the different texts (a column has far fewer of them than rows)
function sortRows(rows, column, numeric, dir) {
  const m = rows.length, vals = Array.from(rows, (i) => column[i]), isBlank = (v) => v == null || v === "";
  const byText = new Intl.Collator(undefined, { numeric: true }).compare; // what localeCompare with the same options gives
  const pos = Array.from({ length: m }, (_, j) => j);
  const key = new Float64Array(m); // NaN: a blank
  if (!numeric) {
    const place = new Map();
    for (let j = 0; j < m; j++) if (!isBlank(vals[j])) place.set((vals[j] = String(vals[j])), 0);
    let p = 0, last = null;
    for (const s of [...place.keys()].sort(byText)) { if (last !== null && byText(last, s)) p++; place.set(s, p); last = s; }
    for (let j = 0; j < m; j++) key[j] = isBlank(vals[j]) ? NaN : place.get(vals[j]);
  } else if (vals.every((v) => isBlank(v) || isNum(v))) for (let j = 0; j < m; j++) key[j] = isBlank(vals[j]) ? NaN : vals[j];
  else {
    // numbers with a word among them (a cell that could not be read): numbers against numbers, the rest as text
    pos.sort((a, b) => {
      const x = vals[a], y = vals[b], bx = isBlank(x), by = isBlank(y);
      if (bx || by) return bx && by ? a - b : bx ? 1 : -1;
      const c = isNum(x) && isNum(y) ? x - y : byText(String(x), String(y));
      return c ? c * dir : a - b;
    });
    return Int32Array.from(pos, (j) => rows[j]);
  }
  const filled = pos.filter((j) => key[j] === key[j]), blank = pos.filter((j) => key[j] !== key[j]);
  filled.sort((a, b) => (key[a] - key[b]) * dir || a - b);
  return Int32Array.from([...filled, ...blank], (j) => rows[j]);
}

// the depths named in a Data QC message ('... at 348.3–349.3m ...', 'interval 29-30.5 m', 'between 80 m and 90 m') -> { from, to } | null
export function depthsInMessage(text) {
  const s = String(text || "");
  let m = /(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)\s*m\b/.exec(s);
  if (m) return { from: Number(m[1]), to: Number(m[2]) };
  m = /between\s+(\d+(?:\.\d+)?)\s*m\s+and\s+(\d+(?:\.\d+)?)\s*m/i.exec(s);
  return m ? { from: Number(m[1]), to: Number(m[2]) } : null;
}
