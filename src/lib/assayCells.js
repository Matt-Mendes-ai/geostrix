// What an assay cell says (TASKS.csv #4678). Pure; loaded with the importers, not at startup.
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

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
export function notReadNote(rows) {
  const list = [];
  let n = 0;
  for (const r of rows) for (const [sym, raw] of Object.entries(r.notRead || {})) {
    n++;
    if (list.length < 3) list.push(`${r.hole_id != null ? `${r.hole_id} ${r.from}-${r.to}` : r.sample_id || ""} ${sym} "${raw}"`.trim());
  }
  if (!n) return null;
  const unreadNotice = tr("{n} cell(s) not read (not a number): {list}.", { n: n.toLocaleString(), list: list.join(", ") + (n > 3 ? ", …" : "") });
  return unreadNotice;
}
