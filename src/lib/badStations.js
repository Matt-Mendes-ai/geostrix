// TASKS.csv #5600 (Fable review 2, geophysics no 3) — single bad readings in a magnetic survey became the inverted model's maximum
// and nothing named them. A station is "far off" when its value lies outside what its nearest stations read: above the second
// highest of the 8 nearest, or below the second lowest (one other bad neighbour is tolerated), by more than
// max(6 x 1.4826 x the survey's median |value - neighbours' median|, a tenth of the survey's 1-99 % range).
// A real anomaly is read by several neighbouring stations, so its peak does not stand off by that much.
const K = 8;

// rows [{ x, y, value }] -> [{ i, off }] (off: value - neighbours' median), largest first
export function farOffStations(rows) {
  const n = rows?.length || 0;
  if (n < K + 4) return [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const r of rows) { if (r.x < x0) x0 = r.x; if (r.x > x1) x1 = r.x; if (r.y < y0) y0 = r.y; if (r.y > y1) y1 = r.y; }
  const w = x1 - x0, h = y1 - y0;
  // about K stations per grid square, also for a single straight line
  const size = Math.max(Math.sqrt((w * h * K) / n), (Math.max(w, h) * K) / n) || 1;
  const nx = Math.floor(w / size) + 1, ny = Math.floor(h / size) + 1;
  const grid = new Map(), cellX = new Int32Array(n), cellY = new Int32Array(n);
  rows.forEach((r, i) => {
    const cx = Math.floor((r.x - x0) / size), cy = Math.floor((r.y - y0) / size), key = cy * nx + cx;
    cellX[i] = cx; cellY[i] = cy;
    const g = grid.get(key);
    if (g) g.push(i); else grid.set(key, [i]);
  });
  const near = new Array(n), med = new Float64Array(n), d2 = new Float64Array(K), idx = new Int32Array(K);
  const maxRing = Math.max(nx, ny);
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    let found = 0;
    const take = (j) => {
      if (j === i) return;
      const dx = rows[j].x - r.x, dy = rows[j].y - r.y, d = dx * dx + dy * dy;
      if (found === K && d >= d2[K - 1]) return;
      let k = found < K ? found++ : K - 1;
      for (; k > 0 && d2[k - 1] > d; k--) { d2[k] = d2[k - 1]; idx[k] = idx[k - 1]; }
      d2[k] = d; idx[k] = j;
    };
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let cy = cellY[i] - ring; cy <= cellY[i] + ring; cy++) {
        if (cy < 0 || cy >= ny) continue;
        const edge = Math.abs(cy - cellY[i]) === ring;
        for (let cx = cellX[i] - ring; cx <= cellX[i] + ring; cx += edge || ring === 0 ? 1 : 2 * ring) {
          if (cx < 0 || cx >= nx) continue;
          grid.get(cy * nx + cx)?.forEach(take);
        }
      }
      if (found === K && d2[K - 1] <= (ring * size) ** 2) break;
    }
    const v = Float64Array.from(idx.subarray(0, found), (j) => rows[j].value).sort();
    near[i] = v;
    med[i] = (v[(found - 1) >> 1] + v[found >> 1]) / 2;
  }
  const at = (sorted, p) => sorted[Math.round(p * (sorted.length - 1))];
  const resid = Float64Array.from(rows, (r, i) => Math.abs(r.value - med[i])).sort();
  const values = Float64Array.from(rows, (r) => r.value).sort();
  const limit = Math.max(6 * 1.4826 * at(resid, 0.5), 0.1 * (at(values, 0.99) - at(values, 0.01)));
  if (!(limit > 0)) return [];
  const out = [];
  rows.forEach((r, i) => {
    const v = near[i];
    if (r.value > v[v.length - 2] + limit || r.value < v[1] - limit) out.push({ i, off: r.value - med[i] });
  });
  return out.sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
}
// the same from the columns a worker request carries (lib/surveyChecks.js packSurvey with values)
export const farOffPacked = ({ xs, ys, vs }) => farOffStations(Array.from(xs, (x, i) => ({ x, y: ys[i], value: vs[i] })));
