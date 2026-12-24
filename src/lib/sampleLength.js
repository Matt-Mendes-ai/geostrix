// TASKS.csv #1801 (review #1646, Kodiak) — Compositing opened on 2 m while 68 % of the samples were 3 m: every 3 m sample was split into a 2 m
// and a 1 m piece (8,209 composites from 5,974 samples). The opening length is the project's commonest sample length instead.
// assays: rows with from / to; QC inserts and zero-length rows are left out (isQc: row -> true for a standard / blank / duplicate).
// Lengths are counted to the nearest 0.1 m; where one millimetre value is more than half of the commonest of those, it is that value
// (#5533: a 10 ft sample is 3.048 m; offered as 3 m, the composites mixed two samples). -> { length, share (0-1), n } or null with no interval
export function commonestSampleLength(assays, isQc = () => false) {
  const counts = new Map(), fine = new Map(); // fine: within each 0.1 m, the lengths to the millimetre
  let n = 0;
  for (const a of assays || []) {
    const f = Number(a?.from), t = Number(a?.to);
    if (!Number.isFinite(f) || !Number.isFinite(t) || !(t > f) || isQc(a)) continue;
    const len = Math.round((t - f) * 10) / 10, mm = Math.round((t - f) * 1000) / 1000;
    counts.set(len, (counts.get(len) || 0) + 1); n++;
    const inside = fine.get(len) || new Map();
    fine.set(len, inside.set(mm, (inside.get(mm) || 0) + 1));
  }
  if (!n) return null;
  let best = null;
  for (const [len, k] of counts) if (!best || k > best[1] || (k === best[1] && len > best[0])) best = [len, k];
  let exact = best[0];
  for (const [mm, k] of fine.get(best[0])) if (k > best[1] / 2) exact = mm;
  return { length: exact, share: best[1] / n, n };
}

// a length in metres as said to a person: a whole number of feet beside it (#5533)
export function lengthText(m) {
  const ft = Math.round(m / 0.3048);
  return ft > 0 && Math.abs(m / 0.3048 - ft) < 0.001 ? `${m} m (${ft} ft)` : `${m} m`;
}
