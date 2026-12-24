// TASKS.csv #5668 — the Report look of a cross-section: the numbers behind its frame, pads and title block. Pure; components/SectionReport.jsx draws.

const WINDS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
import { sectionIntercepts } from "./sectionIntercepts.js";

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

// TASKS.csv #5669 — the intercepts of the figure: Best intercepts' rule (lib/geochem.js computeBestIntercepts, through sectionIntercepts) with what
// Best intercepts is set to ({ sym, cutoff, includeCutoff, dilution, minLength, cutoffs } — none: its opening values, the P90 and 2 m), for one
// element, every intercept, best (grade x length) first, each with the 'including' runs inside it at the second cut-off
export function reportIntercepts(points, rule = null) {
  const drawn = [...new Set((points || []).filter((p) => p?.assay && !p.assay.pxrf).map((p) => p.assay.sym))];
  const sym = drawn.includes(rule?.sym) ? rule.sym : drawn[0];
  if (!sym) return null;
  const mine = points.filter((p) => p.assay?.sym === sym);
  const own = rule?.sym === sym ? rule.cutoff : rule?.cutoffs?.[sym];
  const opts = { dilution: rule?.dilution ?? 2, minLength: rule?.minLength ?? 0, top: Infinity };
  const rows = sectionIntercepts(mine, { ...opts, cutoffs: { [sym]: own } });
  if (!rows.length) return null;
  const inc = rule?.sym === sym ? Number(rule.includeCutoff) : NaN;
  const second = rule?.includeCutoff !== "" && Number.isFinite(inc) && inc > rows[0].cutoff ? inc : null;
  const highs = second == null ? [] : sectionIntercepts(mine, { ...opts, minLength: 0, cutoffs: { [sym]: second } }); // #4185: not the parent's Min length
  const E = 1e-6;
  return {
    sym, unit: rows[0].unit, cutoff: rows[0].cutoff, includeCutoff: second, dilution: opts.dilution,
    rows: rows.map((r) => ({ ...r, including: highs.filter((h) => h.hole_id === r.hole_id && h.from >= r.from - E && h.to <= r.to + E && !(Math.abs(h.from - r.from) < E && Math.abs(h.to - r.to) < E)) })),
  };
}

const overlaps = (a, b, gap = 4) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const inside = ([x, y], r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/**
 * Result boxes beside their intervals. items [{ key, x, y (the interval's middle), w, h, bar: [[x, y]] }] in px; frame the plot; avoid rectangles
 * (the title block, the end names); taken points along the holes (covered as little as can be). A box never covers another box or an intercept, and
 * its leader never crosses another intercept. -> Map key -> { x, y, lead: [x, y] } — an item with no such place is left out
 */
export function placeBoxes(items, { frame, avoid = [], taken = [] }) {
  const out = new Map(), used = [...avoid];
  for (const it of [...items].sort((a, b) => a.y - b.y)) {
    let best = null;
    for (const right of [true, false]) for (const dx of [22, 55, 100, 160]) for (const k of [0, -0.7, 0.7, -1.4, 1.4, -2.2, 2.2]) {
      const box = { x: right ? it.x + dx : it.x - dx - it.w, y: it.y - it.h / 2 + k * it.h, w: it.w, h: it.h };
      if (box.x < frame.x || box.y < frame.y || box.x + box.w > frame.x + frame.w || box.y + box.h > frame.y + frame.h) continue;
      if (used.some((u) => overlaps(u, box))) continue;
      if (items.some((o) => o.bar.some((p) => inside(p, box)))) continue;
      const lead = [right ? box.x : box.x + box.w, Math.max(box.y + 6, Math.min(box.y + box.h - 6, it.y))];
      const line = densify([[it.x, it.y], lead], 5);
      if (items.some((o) => o !== it && o.bar.some(([px, py]) => line.some(([lx, ly]) => Math.hypot(px - lx, py - ly) < 6)))) continue;
      const cost = dx + Math.abs(k) * it.h + 6 * taken.filter((p) => inside(p, box)).length;
      if (!best || cost < best.cost) best = { cost, x: box.x, y: box.y, lead };
    }
    if (!best) continue;
    out.set(it.key, { x: best.x, y: best.y, lead: best.lead });
    used.push({ x: best.x, y: best.y, w: it.w, h: it.h });
  }
  return out;
}
