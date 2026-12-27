// TASKS.csv #5853 — the − and + of a side panel's number box: about a tenth of the value, on a round number (50 → 45 or 55, 200 → 180 or 220, 24.6 → 24 or 26)
export function niceStep(v) {
  const t = Math.abs(v) / 10; if (!(t > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(t) + 1e-9), m = t / p + 1e-9;
  return +(p * (m >= 5 ? 5 : m >= 2 ? 2 : 1)).toPrecision(6);
}
// dir 1 or -1; an empty or zero box goes up to 1
export function stepped(value, dir, min = 0, max = null) {
  const v = Number(value) || 0, s = niceStep(v), k = v / s, to = dir > 0 ? (Math.floor(k + 1e-9) + 1) * s : (Math.ceil(k - 1e-9) - 1) * s;
  return Math.min(max ?? Infinity, Math.max(Number(min) || 0, +to.toPrecision(10)));
}
