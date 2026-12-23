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
import { splitAssay } from "./assayCells.js";

// TASKS.csv #4705 (GS-78) — a depth is a number or nothing: Number("") and Number(null) are 0, so a blank From invented an interval from the collar
const PLAIN = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i;
const depth = (v) => (typeof v === "number" ? v : typeof v === "string" && PLAIN.test(v) ? Number(v) : NaN);
const JOIN_M = 0.0101; // #4706 — a step of up to 1 cm between two intervals is depth rounding, not a gap

// opts: { hole, from, to, lengthM } (column names, length in metres). -> { add(row), finish() -> { rows, stats } }
export function makeCompositor({ hole, from, to, lengthM }) {
  const L = Number(lengthM);
  if (!(L > 0)) throw new Error("composite length must be above 0");
  const holes = new Map(); // id -> Map(k -> bin)
  const colSeen = new Map(); // column -> { num, txt } counts, to decide numeric or text at the end
  let prev = null, rowsIn = 0, skipped = 0;
  const notTogether = new Set(), left = new Set(), skippedIn = new Set();
  const colNo = new Map(); // column -> its number in a run's signature
  const limits = new Map(); // a signed cell as written -> { q, v } (v: what it counts as), or null for any other text
  const limit = (raw) => {
    if (typeof raw !== "string" || !/^\s*[<≤>≥]/.test(raw)) return null;
    const t = raw.trim();
    let l = limits.get(t);
    if (l === undefined) { const s = splitAssay(t); l = s?.q ? { q: s.q, v: s.q === "<" ? s.v / 2 : s.v } : null; if (limits.size < 5000) limits.set(t, l); }
    return l;
  };
  const seen = (c, kind) => { let s = colSeen.get(c); if (!s) colSeen.set(c, (s = { num: 0, txt: 0, "<": 0, ">": 0 })); s[kind]++; };
  function add(row) {
    const id = String(row?.[hole] ?? "").trim(), a = depth(row?.[from]), b = depth(row?.[to]);
    if (!id || !Number.isFinite(a) || !Number.isFinite(b) || !(b > a)) { skipped++; if (id) skippedIn.add(id); return; }
    rowsIn++;
    if (id !== prev) { if (prev != null) left.add(prev); if (left.has(id)) notTogether.add(id); prev = id; }
    let sig = ""; // the columns this row has a reading in: a number, or a '<x' / '>x' (#5415)
    const cols = Object.keys(row).filter((c) => c !== hole && c !== from && c !== to);
    for (const c of cols) {
      const v = row[c], isNum = typeof v === "number" && Number.isFinite(v), l = isNum ? null : limit(v);
      if (isNum || l) { if (!colNo.has(c)) colNo.set(c, colNo.size); sig += `${colNo.get(c)},`; seen(c, isNum ? "num" : l.q); }
      else if (v != null && String(v).trim()) seen(c, "txt");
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
      for (const c of cols) {
        const v = row[c];
        if (v == null || v === "") continue;
        if (typeof v === "number" && Number.isFinite(v)) {
          const s = bin.num.get(c) || [0, 0]; s[0] += v * w; s[1] += w; bin.num.set(c, s);
        } else {
          const t = v instanceof Date ? v.toISOString() : String(v).trim();
          if (!t) continue;
          let m = bin.txt.get(c); if (!m) bin.txt.set(c, (m = new Map())); m.set(t, (m.get(t) || 0) + w);
        }
      }
    }
  }
  function finish() {
    const readings = (s) => s.num + s["<"] + s[">"];
    const numeric = new Set([...colSeen].filter(([, s]) => readings(s) > 0 && readings(s) >= s.txt).map(([c]) => c));
    let textInNumeric = 0, below = 0, over = 0;
    for (const [c, s] of colSeen) if (numeric.has(c)) { textInNumeric += s.txt; below += s["<"]; over += s[">"]; }
    // #5415 — a numeric column's value: its numbers and its '<' / '>' cells (kept as text with their lengths until the column's type is known)
    const mean = (bin, c) => {
      const [s0, w0] = bin.num.get(c) || [0, 0], by = { "<": 0, ">": 0 };
      let s = s0, w = w0;
      for (const [t, len] of bin.txt.get(c) || []) { const l = limit(t); if (l) { s += l.v * len; w += len; by[l.q] += len; } }
      if (!(w > 0)) return null;
      return by["<"] === w ? `<${r12((2 * s) / w)}` : by[">"] === w ? `>${r12(s / w)}` : s / w;
    };
    const r12 = (v) => Number(v.toPrecision(12)); // written as text: 0.1, not 0.10000000000000002
    const r6 = (v) => Math.round(v * 1e6) / 1e6, out = [];
    const names = [...colNo.keys()];
    // runs read apart that belong together: the same numeric columns, touching (rows out of depth order; a number in a column that is text)
    const joined = (runs) => {
      if (runs.length < 2) return runs;
      const key = (r) => r.sig.split(",").filter((i) => i && numeric.has(names[i])).sort().join();
      const out = [];
      for (const r of runs.sort((p, q) => p.from - q.from || p.to - q.to)) {
        const k = key(r), into = out.find((o) => o.key === k && r.from <= o.to + JOIN_M);
        if (!into) { out.push(Object.assign(r, { key: k })); continue; }
        into.to = Math.max(into.to, r.to);
        for (const [c, s] of r.num) { const t = into.num.get(c); if (t) { t[0] += s[0]; t[1] += s[1]; } else into.num.set(c, s); }
        for (const [c, m] of r.txt) { const t = into.txt.get(c); if (!t) into.txt.set(c, m); else for (const [v, w] of m) t.set(v, (t.get(v) || 0) + w); }
      }
      return out;
    };
    for (const [id, bins] of holes) {
      for (const bin of [...bins].sort((p, q) => p[0] - q[0]).flatMap(([, runs]) => joined(runs))) {
        const o = { [hole]: id, [from]: r6(bin.from), [to]: r6(bin.to) };
        for (const c of colSeen.keys()) {
          if (numeric.has(c)) o[c] = mean(bin, c);
          else { const m = bin.txt.get(c); let best = null, bw = -1; if (m) for (const [t, w] of m) if (w > bw) { best = t; bw = w; } o[c] = best; }
        }
        out.push(o);
      }
    }
    return { rows: out, stats: { lengthM: L, rowsIn, composites: out.length, holes: holes.size, skipped, skippedIn: [...skippedIn], notTogether: [...notTogether], textInNumeric, below, over, numeric: [...numeric] } };
  }
  return { add, finish };
}

// guesses for the chooser: the from / to columns of an interval table
export const FROM_COL = /^(from|depth_?from|m_?from|from_?m|from_?depth|geolfrom|sampfrom|mfrom|start|depth_?start|top)$/i;
export const TO_COL = /^(to|depth_?to|m_?to|to_?m|to_?depth|geolto|sampto|mto|end|depth_?end|bottom|base)$/i;
