// TASKS.csv #5888 — "Project contact to depth": every line of a mapped contact swept down-dip (mapLayers.js projectContactRibbon) into one mesh.
// It was built in ViewerModule with a spread per line, push(...vertices): a 42 km line has 164,000 numbers, more than one call can take.
import { densifyLine, projectContactRibbon, thinLine } from "./mapLayers.js";

export const TRACE_STEP_M = 10; // the trace is resampled every 10 m, so the draped top edge follows the ground between map vertices
export const MAX_RIBBON_POINTS = 6e6; // over 1,900 km of contact at the finest rows; past it the page can run out of memory, which no catch sees

// lines: [[[x, y], ...], ...]; orient(x, y) -> { dip, dipDir }; groundAt(x, y) -> z
// offAt(x, y) -> null on the terrain, "edge" outside it, "gap" over ground it has no data for (TASKS.csv #5894); off: the share of the length there and the heights used
// -> { vertices: Float64Array [x, y, z, ...] (world), indices: Uint32Array, clampedDips, off: { edge, gap: null or { share, lo, hi } } }, or { tooLong: true } and nothing built
export function projectedContact(lines, orient, groundAt, { depth = 300, minDip = 10, maxPoints = MAX_RIBBON_POINTS, offAt = null } = {}) {
  const rows = Math.max(4, Math.min(30, Math.round(depth / 25))), thin = lines.map((l) => thinLine(l, TRACE_STEP_M)).filter((l) => l.length >= 2);
  let n = 0, segments = 0; // counted before anything is resampled
  for (const l of thin) { n++; for (let i = 1; i < l.length; i++) { const k = Math.max(1, Math.ceil(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / TRACE_STEP_M)); n += k; segments += k; } }
  if (!(n * (rows + 1) <= maxPoints)) return { tooLong: true };
  const vertices = new Float64Array(n * (rows + 1) * 3), indices = new Uint32Array(segments * rows * 6);
  const out = { edge: { len: 0, lo: Infinity, hi: -Infinity }, gap: { len: 0, lo: Infinity, hi: -Infinity } };
  let clampedDips = 0, v = 0, t = 0, length = 0;
  for (const l of thin) {
    const trace = densifyLine(l, TRACE_STEP_M).map(([x, y]) => [x, y, groundAt(x, y)]);
    if (offAt) for (let i = 1; i < trace.length; i++) { // each step, by its midpoint
      const [a, b] = [trace[i - 1], trace[i]], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, q = Math.hypot(b[0] - a[0], b[1] - a[1]), o = out[offAt(x, y)];
      length += q; if (o) { const z = groundAt(x, y); o.len += q; o.lo = Math.min(o.lo, z); o.hi = Math.max(o.hi, z); }
    }
    const rb = projectContactRibbon(trace, orient, { depth, rows, minDip }), base = v / 3;
    clampedDips += rb.clampedDips;
    vertices.set(rb.vertices, v); v += rb.vertices.length;
    for (let i = 0; i < rb.indices.length; i++) indices[t++] = rb.indices[i] + base;
  }
  const part = ({ len, lo, hi }) => (len > 0 ? { share: len / length, lo, hi } : null);
  return { vertices, indices, clampedDips, off: { edge: part(out.edge), gap: part(out.gap) } };
}
