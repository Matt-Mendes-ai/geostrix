// What an assay column header and cell say (TASKS.csv #4673, #4678). Pure; loaded with the importers, not at startup.
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

// TASKS.csv #4673 (Codex audit 07, GS-46) — the unit a header states, read before any default from the element: 'Fe_mg/kg' was suggested as %
// (x10,000) and 'Au (µg/kg)' as ppm (x1,000). -> { unit: "ppm" | "ppb" | "%" }, { unknown } for a unit GeoStrix does not read (ounces, kg/t,
// µg/L ...: the dialog asks), or null. A mass over a mass never starts a header, which leads with its element ('Mg_kg').
const PER_MASS = { "g/t": "ppm", "mg/kg": "ppm", "ug/g": "ppm", "ug/kg": "ppb", "ng/g": "ppb", "mg/t": "ppb" };
const MASS = /(?<=[^a-z])(kg|mg|ug|ng|g)(?:\s*(?:\/|_| per )\s*(kg|tonne|ton|dmt|wmt|st|t|g|l)(?![a-z])|[\s.]+(kg|g)-1)/;
export function headerUnit(header) {
  const h = String(header ?? "").toLowerCase().replace(/[µμ]/g, "u").replace(/⁻¹/g, "-1");
  const m = MASS.exec(h);
  if (m) { const per = `${m[1]}/${/^(ton|tonne|dmt|wmt)$/.test(m[2]) ? "t" : m[2] || m[3]}`; return PER_MASS[per] ? { unit: PER_MASS[per] } : { unknown: per }; }
  if (h.includes("ppb")) return { unit: "ppb" };
  if (h.includes("ppm") || h.includes("gpt") || h.includes("g/t")) return { unit: "ppm" }; // #210 — g/t is ppm in a solid
  if (h.includes("pct") || h.includes("%") || /percent|(^|[\s_-]|[a-z])pc$|wt_?pc/.test(h)) return { unit: "%" }; // percent / pc / wt_pc: #2157
  const other = /(?<![a-z])(oz|ozt|opt|ounces?|ppt|lbs?)(?![a-z])/.exec(h) || /(?:au|ag|pt|pd)(oz|ozt|opt)(?![a-z])/.exec(h); // and run together, as AUPPB is
  return other ? { unknown: other[1] } : null;
}
// TASKS.csv #5532 — ounces per ton are offered for a precious metal and converted on import (grams per tonne in one ounce); the header
// 'oz/t' alone still asks, as it does not say which ton. The project stores ppm and keeps the file's unit (fileUnit) for the next import.
export const OUNCE = { "oz/st": 34.2857142857, "oz/tonne": 31.1034768 };
export const ounceOptions = (symbol) => (["Au", "Ag", "Pt", "Pd"].includes(symbol) ? Object.keys(OUNCE) : []); // unit symbols, as "%" is
export const storedUnit = (unit) => (OUNCE[unit] ? "ppm" : unit);
export const ounceStored = (elements) => elements.filter((e) => OUNCE[e.unit]).map((e) => [e.symbol, "ppm"]); // [symbol, unit] pairs
export const keptElement = (e) => (OUNCE[e?.unit] ? { ...e, unit: "ppm", fileUnit: e.unit } : e);
// no unit picked yet for a column in a unit that is not read; and the ticked elements in that state (Import waits for them)
export const needsUnit = (e) => !e.unitChosen && !!headerUnit(e.header)?.unknown;
export const unitsNeeded = (elements) => (elements || []).filter((e) => e.checked && needsUnit(e));
// an element pointed at another column: that column's stated unit unless one was picked; an unread unit drops the pick
export function repointed(e, header) {
  const u = headerUnit(header);
  return { ...e, header, ...(u?.unit && !e.unitChosen ? { unit: u.unit } : {}), ...(u?.unknown ? { unitChosen: false } : {}) };
}

// TASKS.csv #4672 / #4678 (Codex audit 07, GS-45 / GS-51) — the WHOLE cell has to be a number. parseFloat took whatever a cell began with:
// '1.00-1.25' and '1.2e' became grades, '<0,05' became 0, and '<=0.05' / '>=5' were silently blank.
// An optional limit sign (<, <=, ≤ read as below detection; >, >=, ≥ as over range), one number (sign, decimals, exponent), and an optional
// '%' or '*' footnote mark. -> { q: "<" | ">" | null, v } or null
const CELL = /^(?:([<≤])=?|([>≥])=?)?\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(?:%|\*+)?$/i;
export function splitAssay(raw) {
  const m = CELL.exec(String(raw).trim());
  if (!m) return null;
  const v = Number(m[3]);
  return Number.isFinite(v) ? { q: m[1] ? "<" : m[2] ? ">" : null, v } : null;
}

// the import's word on the cells kept as text (row.notRead: symbol -> the cell as written): how many, and the first three by place
const notReadCell = (r, sym, raw) => `${r.hole_id != null ? `${r.hole_id} ${r.from}-${r.to}` : r.sample_id || ""} ${sym} "${raw}"`.trim();
// every cell by place, for the list behind More (#5217)
export const notReadCells = (rows) => rows.flatMap((r) => Object.entries(r.notRead || {}).map(([sym, raw]) => notReadCell(r, sym, raw)));
export function notReadNote(rows) {
  const list = [];
  let n = 0;
  for (const r of rows) for (const [sym, raw] of Object.entries(r.notRead || {})) {
    n++;
    if (list.length < 3) list.push(notReadCell(r, sym, raw));
  }
  if (!n) return null;
  const unreadNotice = tr("{n} cell(s) not read (not a number): {list}.", { n: n.toLocaleString(), list: list.join(", ") + (n > 3 ? ", …" : "") });
  return unreadNotice;
}
