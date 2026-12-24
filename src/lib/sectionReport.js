// TASKS.csv #5668 — the Report look of a cross-section: the numbers behind its frame, pads and title block. Pure; components/SectionReport.jsx draws.

const WINDS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassName = (az) => WINDS[Math.round((((Number(az) % 360) + 360) % 360) / 22.5) % 16];

export const sectionAzimuth = (section) => Number(section.azimuth ?? ((Math.atan2(section.bx - section.ax, section.by - section.ay) * 180) / Math.PI + 360) % 360);

// a round step giving about `count` marks across `span`
export function niceStep(span, count = 4) {
  const raw = span / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw > 0 ? raw : 1)), f = raw / mag;
  return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * mag;
}
export function ticksIn(min, max, step) {
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}

// The marks along the top: eastings when the line runs more east-west than north-south, else northings, at round values.
// -> { axis: "E" | "N", marks: [{ value, l }] } with l the distance along the line from its start
export function topMarks(section, minL, maxL, count = 4) {
  const len = Math.hypot(section.bx - section.ax, section.by - section.ay) || 1;
  const ux = (section.bx - section.ax) / len, uy = (section.by - section.ay) / len;
  const axis = Math.abs(ux) >= Math.abs(uy) ? "E" : "N", start = axis === "E" ? section.ax : section.ay, rate = axis === "E" ? ux : uy;
  const a = start + rate * minL, b = start + rate * maxL;
  const marks = ticksIn(Math.min(a, b), Math.max(a, b), niceStep(Math.abs(b - a), count)).map((value) => ({ value, l: (value - start) / rate }));
  return { axis, marks };
}

// Collars drawn closer than `px` share one marker -> [{ x, y, ids }]
export function padGroups(collars, px = 9) {
  const pads = [];
  for (const c of collars) {
    const p = pads.find((q) => Math.hypot(q.x - c.x, q.y - c.y) <= px);
    if (p) p.ids.push(c.id); else pads.push({ x: c.x, y: c.y, ids: [c.id] });
  }
  return pads;
}

// Where the title block covers no drawn point: the bottom right corner, else the bottom left; null: it goes below the frame.
export function titleCorner(points, box, frame, pad = 8) {
  const clear = (x0, y0) => !points.some(([x, y]) => x > x0 - pad && x < x0 + box.w + pad && y > y0 - pad && y < y0 + box.h + pad);
  if (box.w + 2 * pad > frame.w || box.h + 2 * pad > frame.h) return null;
  const y = frame.y + frame.h - box.h - pad;
  for (const x of [frame.x + frame.w - box.w - pad, frame.x + pad]) if (clear(x, y)) return { x, y };
  return null;
}

// Points along a drawn path, a few pixels apart, so a long straight stretch counts where it passes.
export function densify(pts, step = 12) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]);
    const q = pts[i + 1];
    if (!q) continue;
    const n = Math.floor(Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) / step);
    for (let k = 1; k <= n; k++) out.push([pts[i][0] + ((q[0] - pts[i][0]) * k) / (n + 1), pts[i][1] + ((q[1] - pts[i][1]) * k) / (n + 1)]);
  }
  return out;
}
