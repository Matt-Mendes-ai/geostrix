// TASKS.csv #5534 — an interval on a curved hole is drawn along the hole, not as the chord from its top to its bottom (21.5 m off on a
// review's section). trace: [{ md, x, y, z }] by depth. -> the trace points strictly inside (from, to), or [] when every one lies within
// `tol` of the chord on screen, so a straight hole stays one line. toScreen(point) -> [x, y]; ends: the chord's [x1, y1, x2, y2].
export function bentPoints(trace, from, to, toScreen, [x1, y1, x2, y2], tol = 0.5) {
  let lo = 0, hi = trace.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (trace[m].md > from) hi = m; else lo = m + 1; }
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), out = [];
  let bent = false;
  for (let i = lo; i < trace.length && trace[i].md < to; i++) {
    const p = toScreen(trace[i]);
    out.push(p);
    if (!bent) bent = (L > 1e-6 ? Math.abs((p[0] - x1) * dy - (p[1] - y1) * dx) / L : Math.hypot(p[0] - x1, p[1] - y1)) > tol;
  }
  return bent ? out : [];
}
