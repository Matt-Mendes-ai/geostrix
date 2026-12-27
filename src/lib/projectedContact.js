// TASKS.csv #5888 — "Project contact to depth": every line of a mapped contact swept down-dip (mapLayers.js projectContactRibbon) into one mesh.
// It was built in ViewerModule with a spread per line, push(...vertices): a 42 km line has 164,000 numbers, more than one call can take.
import { densifyLine, projectContactRibbon, thinLine } from "./mapLayers.js";

export const TRACE_STEP_M = 10; // the trace is resampled every 10 m, so the draped top edge follows the ground between map vertices
export const MAX_RIBBON_POINTS = 6e6; // over 1,900 km of contact at the finest rows; past it the page can run out of memory, which no catch sees

// lines: [[[x, y], ...], ...]; orient(x, y) -> { dip, dipDir }; groundAt(x, y) -> z
// -> { vertices: Float64Array [x, y, z, ...] (world), indices: Uint32Array, clampedDips }, or { tooLong: true } and nothing built
export function projectedContact(lines, orient, groundAt, { depth = 300, minDip = 10, maxPoints = MAX_RIBBON_POINTS } = {}) {
  const rows = Math.max(4, Math.min(30, Math.round(depth / 25))), thin = lines.map((l) => thinLine(l, TRACE_STEP_M)).filter((l) => l.length >= 2);
  let n = 0, segments = 0; // counted before anything is resampled
  for (const l of thin) { n++; for (let i = 1; i < l.length; i++) { const k = Math.max(1, Math.ceil(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / TRACE_STEP_M)); n += k; segments += k; } }
  if (!(n * (rows + 1) <= maxPoints)) return { tooLong: true };
  const vertices = new Float64Array(n * (rows + 1) * 3), indices = new Uint32Array(segments * rows * 6);
  let clampedDips = 0, v = 0, t = 0;
  for (const l of thin) {
    const rb = projectContactRibbon(densifyLine(l, TRACE_STEP_M).map(([x, y]) => [x, y, groundAt(x, y)]), orient, { depth, rows, minDip }), base = v / 3;
    clampedDips += rb.clampedDips;
    vertices.set(rb.vertices, v); v += rb.vertices.length;
    for (let i = 0; i < rb.indices.length; i++) indices[t++] = rb.indices[i] + base;
  }
  return { vertices, indices, clampedDips };
}
