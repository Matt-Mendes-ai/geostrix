// TASKS.csv #5531 — a positive code kept as a grade (9999 beside 5.9 g/t made the mean 23 times too high). A value is suspect when it is
// all nines (999 and up) above the 99th percentile of the rest of its column, or more than 100 times that percentile. It is only ever asked
// about (the import's Values step, Data QC): never dropped without an answer.
import { t as tr } from "./i18n.js";
import { parseAssayValue } from "./geochem.js";

const NINES = /^9{3,}(\.9+)?$/;
const isNines = (v) => v >= 999 && NINES.test(String(v));
const BINS = 1500, binOf = (v) => Math.min(BINS - 1, Math.max(0, Math.floor((Math.log10(v) + 12) * 50))); // 50 per decade: a few per cent
const TOP = 40;

// add(value) every value of a column, then judge() -> { is(v), found: [[value, count]], below: the largest value that is not suspect (0: none) }
export function gradeSpread() {
  const bins = new Uint32Array(BINS), nines = new Map(), top = []; // top: the largest other values, rising
  let n = 0;
  return {
    add(v) {
      if (!(v > 0) || v === Infinity) return;
      if (isNines(v)) { nines.set(v, (nines.get(v) || 0) + 1); return; }
      n++; bins[binOf(v)]++;
      if (top.length === TOP) { if (v <= top[0]) return; top.shift(); }
      let i = top.length;
      while (i > 0 && top[i - 1] > v) i--;
      top.splice(i, 0, v);
    },
    judge() {
      let p99 = 0;
      for (let i = 0, seen = 0; n && i < BINS; i++) { seen += bins[i]; if (seen >= Math.ceil(0.99 * n)) { p99 = 10 ** ((i + 1) / 50 - 12); break; } }
      const is = (v) => v > 0 && (isNines(v) ? v > p99 : p99 > 0 && v > 100 * p99);
      const found = new Map();
      let below = 0;
      for (const v of top) { if (is(v)) found.set(v, (found.get(v) || 0) + 1); else below = Math.max(below, v); }
      for (const [v, k] of nines) { if (is(v)) found.set(v, k); else below = Math.max(below, v); }
      return { is, found: [...found].sort((a, b) => b[0] - a[0]), below };
    },
  };
}

// TASKS.csv #5568 — one column judged, as the surface dialog and both imports read it
export function judgeColumn(rows, key) { const s = gradeSpread(); for (const r of rows) s.add(parseAssayValue(r[key])); return s.judge(); }

// one file's cells read with the answer (assay and surface imports). columnOf(header) -> [rows, key]; mode: "missing", "over", else real
export function suspectReader(columnOf, mode) {
  const judged = new Map(), codes = new Map(); // codes: "header value" -> cells
  return {
    answered(cell, header) {
      let j = judged.get(header);
      if (!j) judged.set(header, (j = judgeColumn(...columnOf(header))));
      const out = readSuspect(cell, j, mode || "real");
      if (out !== cell) { const k = `${header} ${cell.value}`; codes.set(k, (codes.get(k) || 0) + 1); }
      return out;
    },
    note() { // what was done with them, for the import's notice
      if (!codes.size) return null;
      const list = [...codes].slice(0, 6).map(([k, n]) => `${k} ×${n}`).join(", ");
      const codeNote = mode === "missing" ? tr("Left blank: {list}.", { list }) : mode === "over" ? tr("Read as over range: {list}.", { list }) : tr("Kept as grades: {list}. Check them.", { list });
      return codeNote;
    },
  };
}

// the scan's columns (assayColumnScan.js) -> [{ name, found }] for those with something to ask; a long file's column by analyte,
// keep(analyte) naming the analytes being imported
export function suspectSummary(stats, headers, keep = () => true) {
  const out = [];
  for (const h of headers) {
    for (const [group, spread] of stats.get(h)?.spreads || []) {
      if (group != null && !keep(group)) continue;
      const { found } = spread.judge();
      if (found.length) out.push({ name: group ?? h, found });
    }
  }
  return out;
}

// a cell as read (geochem.js readAssayCell's shape), with the answer: "missing" (not assayed), "over" (over range: ">" the next largest
// value) or "real". A value the lab itself flagged, and any usual value, comes back as it was.
export function readSuspect(cell, judged, mode) {
  if (cell.value == null || cell.qualifier || !judged.is(cell.value)) return cell;
  if (mode === "missing" || (mode === "over" && !judged.below)) return { value: null, qualifier: null, kind: "neg_missing" };
  if (mode === "over") return { value: judged.below, qualifier: ">", kind: "code_over" };
  return { ...cell, kind: "code_real" };
}
