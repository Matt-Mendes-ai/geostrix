// TASKS.csv #6007 — a card's membership, on its own: lib/evidence.js scores with it, and lib/evidenceSources.js (which many tools load) picks a target's best sample with it
// membership: linear ramp from `low` (0) to `high` (1), or the reverse when decreasing. TASKS.csv #1555 (review #1497,
// Lawyers) — `floor` runs the ramp over [floor, 1 - floor] instead of [0, 1]: with six layers each at 0 below its own 10th
// percentile, one 0 in any layer made the product term (and so AND, product and gamma) exactly 0 on 98 % of the cells, and
// the "top" cells were the few with no zero rather than the gold; a 0.01 floor keeps the ranking and stops the veto.
// `log` runs the ramp on the logarithm of the values (a grade ramp 10th -> 90th percentile is otherwise flat over the
// low grades and saturates on the few highs); a value <= 0 is then below any low point.
export function membership(values, { shape = "increasing", low, high, floor = 0, log = false }) {
  const out = new Float32Array(values.length);
  const f = log ? (v) => (v > 0 ? Math.log(v) : -Infinity) : (v) => v;
  const a = shape === "decreasing" ? f(high) : f(low), b = shape === "decreasing" ? f(low) : f(high), span = b - a;
  const lo = Math.max(0, Math.min(0.49, Number(floor) || 0)), hi = 1 - lo;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) { out[i] = NaN; continue; }
    const x = f(v), m = span === 0 || !Number.isFinite(span) ? (x >= b ? 1 : 0) : (x - a) / span;
    out[i] = lo + (hi - lo) * Math.max(0, Math.min(1, m));
  }
  return out;
}
