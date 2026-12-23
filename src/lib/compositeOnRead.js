// TASKS.csv #2345 (split from #2321; Matt's decision on #2177: subset first, composite only on request) — a table over the memory budget
// composited to fixed lengths AS IT IS READ, so its raw rows are never all held. Only when the user ticks it in the column chooser and types
// the length; never by default. Each hole's intervals go into bins [k*L, (k+1)*L) down the hole: a numeric column's composite is the
// length-weighted mean of its numbers, a text column's is the value over most of the bin's length. A bin's from / to are where its
// intervals actually start and stop, so a hole's last composite is a partial one. Rows of one hole that are not together in the file are
// composited all the same (the bins are per hole and depth) and counted.
// TASKS.csv #4706 (Codex audit 11, GS-79) — a bin whose intervals leave a gap, or whose numeric columns are not all sampled over the same length, is
// written as its separate runs: 2 m of assays in a 10 m bin read as 10 m sampled (to the compositor, the estimate and the intercepts).
// TASKS.csv #5415 (Codex review 2, A2-023) — a '<x' or '>x' cell is a reading, not text: a column of mostly '<0.1' was taken as text and its measured
// grades were dropped. They count when a column's type is decided and enter the mean as the assay import reads them (geochem.js parseAssayValue:
// '<x' at half the limit, '>x' at the limit). A composite of '<' cells alone is written '<2 x mean', so the import keeps its flag and the same number.
// TASKS.csv #5423 — what is no reading takes no part: -99 / -999 / -9999 in any numeric column (Au 2, -99, 4 averaged to -31), and in an assay column
// everything the import itself reads as not assayed. An assay column's other negatives and 'BDL' cells are below detection (or a negative upper limit,
// #1648), read by the import's own readAssayCell / readLoiCell. That needs the column's largest value and detection limit, known at the end of the
// file: such a cell keeps its own run and length until then. Other columns keep their negatives (elevations, temperatures, magnetics),
// -99 among them when the column has others.
import { splitAssay } from "./assayCells.js";
import { readAssayCell, readLoiCell, limitOfCounts, isElementColumn, isLoiHeader, isAllNinesCode, isNoDataCode, DESCRIPTIVE_COLUMN, BDL_TEXT, NOT_ASSAYED_TEXT } from "./geochem.js";

// TASKS.csv #4705 (GS-78) — a depth is a number or nothing: Number("") and Number(null) are 0, so a blank From invented an interval from the collar
const PLAIN = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i;
const depth = (v) => (typeof v === "number" ? v : typeof v === "string" && PLAIN.test(v) ? Number(v) : NaN);
const JOIN_M = 0.0101; // #4706 — a step of up to 1 cm between two intervals is depth rounding, not a gap

// opts: { hole, from, to, lengthM } (column names, length in metres). -> { add(row), finish() -> { rows, stats } }
export function makeCompositor({ hole, from, to, lengthM }) {
  const L = Number(lengthM);
  if (!(L > 0)) throw new Error("composite length must be above 0");
  const holes = new Map(); // id -> Map(k -> bin)
  let prev = null, rowsIn = 0, skipped = 0;
  const notTogether = new Set(), left = new Set(), skippedIn = new Set();
  const signed = new Map(); // a text cell that is a number, with or without a sign -> { q, v } (v: what it counts as), or null for other text
  const limit = (raw) => {
    const t = raw.trim();
    let l = signed.get(t);
    if (l === undefined) { const s = /^[<≤>≥+\-.\d]/.test(t) ? splitAssay(t) : null; l = s && { q: s.q, v: s.q === "<" ? s.v / 2 : s.v }; if (signed.size < 5000) signed.set(t, l); }
    return l;
  };
  // a column: how many cells of each kind it has (what is numeric is decided at the end), and for an assay column what its codes mean:
  // max, its '<x' limits and small negatives by count, and `open`, the codes only the whole column can settle
  const columns = new Map(), byNo = [];
  const column = (c) => {
    let s = columns.get(c);
    if (s) return s;
    const loi = isLoiHeader(c), assay = (loi || !!isElementColumn(c)) && !DESCRIPTIVE_COLUMN.test(String(c).replace(/_/g, " ")) && !/error/i.test(c);
    s = { no: byNo.length, num: 0, txt: 0, "<": 0, ">": 0, noData: 0, assay, loi: assay && loi, max: 0, limits: new Map(), small: new Map(), open: new Map(), settled: new Map() };
    columns.set(c, s); byNo.push(s);
    return s;
  };
  const count = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  // one cell -> how it goes into its bin: "num" (value), "low" (value, below detection), "key" (kept as written, with its length), or null; in `val`.
  // tok: what it adds to the row's signature (the columns it has a reading in)
  let val, tok;
  const classify = (s, v) => {
    val = v; tok = "";
    if (typeof v === "string") {
      const t = v.trim();
      val = t;
      const l = limit(t);
      if (l?.q) { s[l.q]++; tok = s.no; if (s.assay) { if (l.v > s.max) s.max = l.v; if (l.q === "<" && l.v > 0) count(s.limits, 2 * l.v); } return "key"; }
      if (l && s.assay) v = val = l.v; // '4.2*', '5%': a number, as the import reads it
      else if (s.assay && BDL_TEXT.test(t)) { count(s.open, t); tok = `${s.no}:${t}`; return "key"; }
      else if (s.assay && NOT_ASSAYED_TEXT.test(t)) { s.noData++; return "key"; }
      else { s.txt++; return "key"; }
    } else if (typeof v !== "number" || !Number.isFinite(v)) { s.txt++; val = v instanceof Date ? v.toISOString() : String(v); return "key"; }
    if (v < 0 && (s.loi ? readLoiCell(v).value == null : isNoDataCode(v) && isAllNinesCode(v))) {
      if (!s.assay && v > -999) { count(s.open, v); tok = `${s.no}:${v}`; return "key"; } // -99: a code (RQD, recovery) or a reading (magnetics)
      s.noData++; return null;
    }
    if (v < 0 && s.assay && !s.loi) {
      if (v > -1) count(s.small, -v);
      if (v > -99 && v !== -1 && v !== -9 && -v < s.max) { s["<"]++; tok = s.no; val = -v / 2; return "low"; } // below detection whatever follows
      count(s.open, v); tok = `${s.no}:${v}`;
      return "key";
    }
    if (v > s.max) s.max = v; else if (v < 0) s.neg = true;
    s.num++; tok = s.no;
    return "num";
  };
  // a kept cell, once the whole column is known -> { q, v } or null (no reading)
  const settle = (s, key) => {
    let r = s.settled.get(key);
    if (r === undefined) {
      if (s.open.has(key) && !s.assay) r = s.neg ? { q: null, v: key } : null; // -99 is a value where the column has other negatives
      else if (s.open.has(key)) { const c = s.loi ? { value: null } : readAssayCell(key, "bdl", s.max, s.dl); r = c.value == null ? null : { q: c.qualifier, v: c.value }; }
      else r = typeof key === "string" && limit(key)?.q ? limit(key) : null;
      if (s.settled.size < 5000) s.settled.set(key, r);
    }
    return r;
  };
  const cols = [], vals = [], how = []; // one row's cells, reused
  function add(row) {
    const id = String(row?.[hole] ?? "").trim(), a = depth(row?.[from]), b = depth(row?.[to]);
    if (!id || !Number.isFinite(a) || !Number.isFinite(b) || !(b > a)) { skipped++; if (id) skippedIn.add(id); return; }
    rowsIn++;
    if (id !== prev) { if (prev != null) left.add(prev); if (left.has(id)) notTogether.add(id); prev = id; }
    let sig = "", n = 0;
    for (const c of Object.keys(row)) {
      if (c === hole || c === from || c === to) continue;
      const v = row[c];
      if (v == null || v === "" || (typeof v === "string" && !v.trim())) continue;
      const s = column(c), h = classify(s, v);
      if (tok !== "") sig += `${tok},`;
      if (h) { cols[n] = s.no; vals[n] = val; how[n++] = h; }
    }
    let bins = holes.get(id);
    if (!bins) holes.set(id, (bins = new Map()));
    for (let k = Math.floor(a / L + 1e-9); k * L < b - 1e-9; k++) {
      const lo = Math.max(a, k * L), hi = Math.min(b, (k + 1) * L), w = hi - lo;
      if (!(w > 1e-9)) continue;
      let runs = bins.get(k);
      if (!runs) bins.set(k, (runs = []));
      // the run this piece touches and reports the same columns as (the last one, in a file sorted by depth)
      let bin = null;
      for (let i = runs.length - 1; i >= 0 && !bin; i--) { const r = runs[i]; if (r.sig === sig && lo <= r.to + JOIN_M && hi >= r.from - JOIN_M) bin = r; }
      if (!bin) runs.push((bin = { sig, from: lo, to: hi, num: new Map(), txt: new Map() }));
      bin.from = Math.min(bin.from, lo); bin.to = Math.max(bin.to, hi);
      for (let i = 0; i < n; i++) {
        const c = cols[i], v = vals[i];
        if (how[i] === "key") { let m = bin.txt.get(c); if (!m) bin.txt.set(c, (m = new Map())); m.set(v, (m.get(v) || 0) + w); continue; }
        let s = bin.num.get(c);
        if (!s) bin.num.set(c, (s = [0, 0, 0])); // sum, length, length below detection
        s[0] += v * w; s[1] += w; if (how[i] === "low") s[2] += w;
      }
    }
  }
  function finish() {
    let textInNumeric = 0, below = 0, over = 0, noData = 0;
    const numeric = new Set(); // column numbers
    for (const s of byNo) {
      let codes = 0, words = 0;
      for (const [k, m] of s.open) if (typeof k === "number") codes += m; else words += m;
      const measured = s.num + s["<"] + s[">"] + codes, readings = measured && measured + words; // 'BDL' beside words alone is a word
      if (!(readings > 0 && readings >= s.txt)) continue;
      numeric.add(s.no);
      s.dl = limitOfCounts(s.limits, s.small);
      textInNumeric += s.txt; below += s["<"]; over += s[">"]; noData += s.noData;
      for (const [k, m] of s.open) { const r = settle(s, k); if (!r) noData += m; else if (r.q === "<") below += m; else if (r.q) over += m; }
    }
    // #5415 — a numeric column's value: its numbers and its kept cells with their lengths
    const mean = (bin, c) => {
      const [s0, w0, low] = bin.num.get(c) || [0, 0, 0], by = { "<": low, ">": 0 };
      let s = s0, w = w0;
      for (const [t, len] of bin.txt.get(c) || []) { const l = settle(byNo[c], t); if (l) { s += l.v * len; w += len; if (l.q) by[l.q] += len; } }
      if (!(w > 0)) return null;
      return by["<"] === w ? `<${r12((2 * s) / w)}` : by[">"] === w ? `>${r12(s / w)}` : s / w;
    };
    const r12 = (v) => Number(v.toPrecision(12)); // written as text: 0.1, not 0.10000000000000002
    const r6 = (v) => Math.round(v * 1e6) / 1e6, out = [];
    // a signature -> the numeric columns it has a reading in, now that the codes are settled
    const keys = new Map();
    const has = (tk) => { const i = tk.indexOf(":"), c = Number(i < 0 ? tk : tk.slice(0, i)), k = tk.slice(i + 1); return numeric.has(c) && (i < 0 || settle(byNo[c], byNo[c].open.has(k) ? k : Number(k))) ? c : -1; };
    const key = ({ sig }) => { let k = keys.get(sig); if (k === undefined) keys.set(sig, (k = sig.split(",").map((tk) => (tk ? has(tk) : -1)).filter((c) => c >= 0).sort().join())); return k; };
    // runs read apart that belong together: the same numeric columns, touching (rows out of depth order; a number in a column that is text)
    const joined = (runs) => {
      if (runs.length < 2) return runs;
      const out = [];
      for (const r of runs.sort((p, q) => p.from - q.from || p.to - q.to)) {
        const k = key(r), into = out.find((o) => o.key === k && r.from <= o.to + JOIN_M);
        if (!into) { out.push(Object.assign(r, { key: k })); continue; }
        into.to = Math.max(into.to, r.to);
        for (const [c, s] of r.num) { const t = into.num.get(c); if (t) { t[0] += s[0]; t[1] += s[1]; t[2] += s[2]; } else into.num.set(c, s); }
        for (const [c, m] of r.txt) { const t = into.txt.get(c); if (!t) into.txt.set(c, m); else for (const [v, w] of m) t.set(v, (t.get(v) || 0) + w); }
      }
      return out;
    };
    for (const [id, bins] of holes) {
      for (const bin of [...bins].sort((p, q) => p[0] - q[0]).flatMap(([, runs]) => joined(runs))) {
        const o = { [hole]: id, [from]: r6(bin.from), [to]: r6(bin.to) };
        for (const [c, s] of columns) {
          if (numeric.has(s.no)) o[c] = mean(bin, s.no);
          else { const m = bin.txt.get(s.no); let best = null, bw = -1; if (m) for (const [t, w] of m) if (w > bw && typeof t === "string") { best = t; bw = w; } o[c] = best; }
        }
        out.push(o);
      }
    }
    return { rows: out, stats: { lengthM: L, rowsIn, composites: out.length, holes: holes.size, skipped, skippedIn: [...skippedIn], notTogether: [...notTogether], textInNumeric, below, over, noData, numeric: [...columns.keys()].filter((c) => numeric.has(columns.get(c).no)) } };
  }
  return { add, finish };
}

// guesses for the chooser: the from / to columns of an interval table
export const FROM_COL = /^(from|depth_?from|m_?from|from_?m|from_?depth|geolfrom|sampfrom|mfrom|start|depth_?start|top)$/i;
export const TO_COL = /^(to|depth_?to|m_?to|to_?m|to_?depth|geolto|sampto|mto|end|depth_?end|bottom|base)$/i;
