// TASKS.csv #5779 — the Grade shell pane's small histogram of the samples the run reads, on a log scale, with the below-detection results counted apart
// (they are stored at half the limit, which would stand as a false peak). Pure; drawn by modules/viewer/panes/GradeHistogram.jsx.
const below = (r, symbol) => !!(r?.bdl?.includes?.(symbol) || r?.qualifiers?.[symbol] === "<");

// rows: assay rows { values: { [symbol]: number } } -> { lo, hi (log10), bins: [count], below, n } | null when no value is above 0
export function gradeHistogram(rows, symbol, count = 42) {
  const v = []; let b = 0, lo = Infinity, hi = -Infinity;
  for (const r of rows || []) {
    const x = r?.values?.[symbol];
    if (!Number.isFinite(x)) continue;
    if (below(r, symbol)) { b++; continue; }
    if (!(x > 0)) continue;
    const l = Math.log10(x); v.push(l); if (l < lo) lo = l; if (l > hi) hi = l;
  }
  if (!v.length) return null;
  if (hi - lo < 0.2) { const mid = (lo + hi) / 2; lo = mid - 0.1; hi = mid + 0.1; } // one value, or nearly
  const bins = new Array(count).fill(0);
  for (const l of v) bins[Math.min(count - 1, Math.floor(((l - lo) / (hi - lo)) * count))]++;
  return { lo, hi, bins, below: b, n: v.length };
}

// the powers of ten to label between lo and hi, at most `most` of them; none inside (a narrow range): the two ends
export function logTicks(lo, hi, most = 6) {
  const a = Math.ceil(lo - 1e-9), z = Math.floor(hi + 1e-9), step = Math.max(1, Math.ceil((z - a + 1) / most)), out = [];
  for (let k = a; k <= z; k += step) out.push(+(10 ** k).toPrecision(1));
  return out.length ? out : [+(10 ** lo).toPrecision(2), +(10 ** hi).toPrecision(2)];
}
