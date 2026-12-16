// TASKS.csv #5210 (figure standard, pilot: Draw a section) — what the Buffer setting means, said beside it: the distance each side, the total width and
// how many holes are in range, counted by the section's own selection (sectionHoles.js). When none are, why: every one in range is hidden, no hole has a
// trace, or the nearest is further away than the buffer; and, only then, the next round buffer that would reach a hole, with its exact count. Pure.
import { selectSectionTraces } from "./sectionHoles.js";

// the buffers offered when none is in range (the field's own limit is 5,000 m)
export const BUFFER_STEPS = [5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 500, 750, 1000, 2000, 5000];

// the plan distance between two segments (0 when they cross)
function segSeg(p, q, a, b) {
  const cross = (o, u, v) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
  const d1 = cross(a, b, p), d2 = cross(a, b, q), d3 = cross(p, q, a), d4 = cross(p, q, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  const toSeg = (pt, u, v) => { const dx = v.x - u.x, dy = v.y - u.y, l2 = dx * dx + dy * dy; let t = l2 ? ((pt.x - u.x) * dx + (pt.y - u.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(pt.x - (u.x + t * dx), pt.y - (u.y + t * dy)); };
  return Math.min(toSeg(p, a, b), toSeg(q, a, b), toSeg(a, p, q), toSeg(b, p, q));
}
// the plan distance from the section line to the nearest shown hole's trace (null when there is none)
export function nearestTraceDistance(traces, a, b, visibleHoles = {}) {
  let best = null;
  for (const t of traces || []) {
    if (visibleHoles[t.hole_id] === false) continue;
    // a large project: a trace whose box is no nearer than the best so far is not measured (runs on every pointer move when nothing is in range)
    if (best != null) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < t.wx.length; i++) { const x = t.wx[i], y = t.wy[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (Math.hypot(Math.max(0, x0 - Math.max(a.x, b.x), Math.min(a.x, b.x) - x1), Math.max(0, y0 - Math.max(a.y, b.y), Math.min(a.y, b.y) - y1)) >= best) continue; }
    const n = t.wx.length;
    if (n === 1) { const d = segSeg({ x: t.wx[0], y: t.wy[0] }, { x: t.wx[0], y: t.wy[0] }, a, b); if (best == null || d < best) best = d; }
    for (let i = 1; i < n; i++) { const d = segSeg({ x: t.wx[i - 1], y: t.wy[i - 1] }, { x: t.wx[i], y: t.wy[i] }, a, b); if (best == null || d < best) best = d; }
  }
  return best;
}
// the next round buffer above `from` that takes at least one shown hole, counted by the selection itself -> { buffer, inRange } | null
export function widerBuffer(traces, a, b, { visibleHoles = {}, from = 0 } = {}) {
  const near = nearestTraceDistance(traces, a, b, visibleHoles);
  if (near == null) return null;
  for (const buffer of BUFFER_STEPS) {
    if (buffer <= from || buffer < near) continue;
    const inRange = selectSectionTraces(traces, a, b, buffer, { visibleHoles }).inRange.length;
    if (inRange > 0) return { buffer, inRange };
  }
  return null;
}
// a, b: the section line ({x, y}) or null before it is set. collarCount: the project's collars (to say how many have no trace).
// -> { each, total, inRange (null with no line), hidden, reason: null | "hidden" | "no-traces" | "distance", noTrace, nearest, wider }
export function sectionReadout({ traces, a, b, buffer, visibleHoles = {}, holeAsked = null, collarCount = 0 }) {
  const each = Number(buffer) > 0 ? Number(buffer) : 0;
  const out = { each, total: 2 * each, inRange: null, hidden: 0, reason: null, noTrace: Math.max(0, collarCount - (traces || []).length), nearest: null, wider: null };
  if (!a || !b) return out;
  const sel = selectSectionTraces(traces, a, b, each, { visibleHoles, holeAsked });
  out.inRange = sel.inRange.length;
  out.hidden = sel.hidden.length;
  if (out.inRange > 0) return out;
  if (out.hidden > 0) out.reason = "hidden";
  else if (!(traces || []).length) out.reason = "no-traces";
  else { out.reason = "distance"; out.nearest = nearestTraceDistance(traces, a, b, visibleHoles); out.wider = widerBuffer(traces, a, b, { visibleHoles, from: each }); }
  return out;
}
