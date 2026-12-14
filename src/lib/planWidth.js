// TASKS.csv #4651 — do a survey's readings cover an area, or lie along one line? Their width across the long axis (0 on a straight
// line), as python-sidecar/app/geophys/pfields.py _plan_width measures it: a surface cannot be draped on less than a cell of it.
export function planWidth(points) {
  const n = points.length;
  if (!n) return 0;
  let mx = 0, my = 0;
  for (const p of points) { mx += p.x / n; my += p.y / n; }
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of points) { const x = p.x - mx, y = p.y - my; sxx += x * x; sxy += x * y; syy += y * y; }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy), c = Math.cos(a), s = Math.sin(a); // the long axis
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { const across = (p.y - my) * c - (p.x - mx) * s; if (across < lo) lo = across; if (across > hi) hi = across; }
  return hi - lo;
}
