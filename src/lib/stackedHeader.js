// TASKS.csv #4146 (the #4143 Kendal review) — a lab's header of STACKED rows: a method row (ME-ICP41, Au-ICP21), an element row (Au, Ag, Al ...) and a unit
// row (ppm, ppm, %), the unit row doubling as the field names of the columns that are not analytes (Hole_ID, From_m, To_m ...). Read as one header row it
// was 'Column 1 ... Au-ICP21, ME-ICP41, ME-ICP41_1' and no element was found. Here: the element row names the columns, the unit row gives the units, and a
// column holds Cu_ppm / Al_pct as the one-row-header tables the import already reads. Pure functions on arrays of cells.
import { ELEMENT_SYMBOLS, oxideOfHeader } from "./geochemColumns.js";

const SYMBOLS = new Set(ELEMENT_SYMBOLS.map((s) => s.toLowerCase()));
const cell = (v) => String(v ?? "").trim();
// a unit cell: ppm, ppb, ppt, %, pct, wt%, g/t, gpt, oz/t, ug/g, mg/kg
const UNIT = /^(ppm|ppb|ppt|%|pct|wt\s*%|wt_?pct|g\/t|gpt|g\/tonne|oz\/t|opt|ug\/g|mg\/kg|µg\/g)$/i;
const UNIT_TOKEN = (u) => { const s = u.toLowerCase().replace(/\s+/g, ""); return s === "%" || s === "wt%" || s === "wt_pct" ? "pct" : s === "g/t" || s === "g/tonne" ? "gpt" : s === "ug/g" || s === "µg/g" || s === "mg/kg" ? "ppm" : s === "oz/t" ? "opt" : s; };
const isSymbol = (c) => SYMBOLS.has(c.toLowerCase()) && /^[A-Za-z]{1,2}$/.test(c) || (c !== "" && !!oxideOfHeader(c) && /^[A-Za-z0-9]+$/.test(c)); // Au, Cu, SiO2: not 'Cu_ppm' (an ordinary header) or 'SAMPLE'

// rows: arrays of cells (the sheet or table, header first, blank rows already out). -> { headers, dataStart } or null (an ordinary table)
export function stackedHeader(rows, scan = 8) {
  const top = rows.slice(0, scan + 2);
  for (let e = 0; e < Math.min(scan, top.length - 2); e++) {
    const el = top[e].map(cell), un = top[e + 1].map(cell);
    const filled = el.filter((c) => c !== "").length;
    const syms = el.map((c, i) => (isSymbol(c) ? i : -1)).filter((i) => i >= 0);
    if (filled < 5 || syms.length < 4 || syms.length < 0.7 * filled) continue;
    if (syms.filter((i) => UNIT.test(un[i] ?? "")).length < 0.8 * syms.length) continue;
    if (rows.length < e + 3) continue; // no data under the unit row
    const meth = e > 0 ? top[e - 1].map(cell) : [];
    const methodRow = meth.filter((c, i) => c !== "" && syms.includes(i)).length >= 0.5 * syms.length;
    const width = Math.max(...top.slice(0, e + 2).map((r) => r.length));
    const base = Array.from({ length: width }, (_, i) => {
      if (syms.includes(i)) return `${el[i]}_${UNIT_TOKEN(un[i])}`;
      const label = un[i] || el[i] || (methodRow ? meth[i] : "") || "";
      return label.replace(/\s+/g, " ").trim() || `Column ${i + 1}`;
    });
    // the same element and unit from two methods (Cu by ICP41 and by OG46): the method names the second, so the two headers differ
    const seen = new Map();
    const headers = base.map((h, i) => {
      if (!syms.includes(i)) return h;
      const n = (seen.get(h) || 0) + 1; seen.set(h, n);
      if (n === 1) return h;
      const m = methodRow && meth[i] ? `${el[i]}_${meth[i].replace(/[^\w-]+/g, "")}_${UNIT_TOKEN(un[i])}` : h;
      return m === h ? `${h}_${n}` : m;
    });
    return { headers, dataStart: e + 2, analytes: syms.length };
  }
  return null;
}

// a header's identity across sheets: 'Date_Submitted' and 'Date Submitted' are one column
const norm = (h) => String(h).toLowerCase().replace(/[^a-z0-9]+/g, "");
// tables: [{ headers, rows: arrays of cells aligned to headers }] -> the one table holding all of them: columns by normalized name in the order first seen
export function stackTables(tables) {
  const keys = [], names = [], at = new Map();
  for (const t of tables) for (const h of t.headers) { const k = norm(h); if (!at.has(k)) { at.set(k, keys.length); keys.push(k); names.push(h); } }
  const rows = [];
  for (const t of tables) {
    const to = t.headers.map((h) => at.get(norm(h)));
    for (const r of t.rows) { const o = new Array(keys.length).fill(""); for (let i = 0; i < to.length; i++) o[to[i]] = r[i] ?? ""; rows.push(o); }
  }
  return { headers: names, rows };
}

// hole + from + to among the headers: a table of intervals down holes (an assay table), not a QAQC or statistics sheet
const HOLE = new Set(["hole", "holeid", "holeno", "holenumber", "holename", "bhid", "dhid", "ddh", "drillhole", "drillholeid", "borehole", "boreholeid"]);
const FROM = new Set(["from", "fromm", "mfrom", "dfrom", "depthfrom", "fromdepth", "sampfrom", "start", "startdepth"]);
const TO = new Set(["to", "tom", "mto", "dto", "depthto", "todepth", "sampto", "end", "enddepth"]);
export const isIntervalTable = (headers) => { const n = (headers || []).map(norm); return n.some((h) => HOLE.has(h)) && n.some((h) => FROM.has(h)) && n.some((h) => TO.has(h)); };
// the column holding the hole id (-1 when none)
export const holeColumnIndex = (headers) => (headers || []).findIndex((h) => HOLE.has(norm(h)));
