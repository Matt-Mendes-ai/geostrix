// TASKS.csv #5210 (figure standard, pilot: Draw a section) — which holes a cross-section takes, in one place: the section payload (viewer/sectionPayload.js)
// draws from it and the Buffer read-out (sectionReadout.js) counts with it, so the number beside the setting is the number the section then shows.
// TASKS.csv #4726 — a hole is on the section when a piece of its trace crosses the corridor (corridorRuns clips each piece), not only when a trace point
// falls in it; a box test skips the holes nowhere near. TASKS.csv #3680 — a hole hidden in the Holes list is left out unless it was asked for by name.
import { corridorRuns } from "./sectionCorridor.js";
import { arrMin, arrMax } from "./arrayStats.js";
import { pathRuns } from "./sectionPath.js"; // TASKS.csv #3678

// traces: [{ hole_id, pts: [{ md }], wx, wy, wz }] (the viewer's tracesRef); a, b: { x, y } the section line; corridor: metres each side.
// -> { inRange: [{ t, trace, cr }] (shown holes with a run in the corridor: cr = corridorRuns), hidden: [hole_id] (hidden ones that would have been) }
export function selectSectionTraces(traces, a, b, corridor, { visibleHoles = {}, holeAsked = null, path = null /* TASKS.csv #3678: a bent line */ } = {}) {
  const xs = (path?.points || [a, b]).map((p) => p.x), ys = (path?.points || [a, b]).map((p) => p.y);
  const bx0 = arrMin(xs) - corridor, bx1 = arrMax(xs) + corridor, by0 = arrMin(ys) - corridor, by1 = arrMax(ys) + corridor;
  const nearBox = (t) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < t.wx.length; i++) { const x = t.wx[i], y = t.wy[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 >= bx0 && x0 <= bx1 && y1 >= by0 && y0 <= by1; };
  const inRange = [], hidden = [];
  for (const t of traces || []) {
    if (!nearBox(t)) continue;
    const trace = t.pts.map((p, i) => ({ md: p.md, x: t.wx[i], y: t.wy[i], z: t.wz[i] }));
    const cr = path ? pathRuns(trace, path, corridor) : corridorRuns(trace, a, b, corridor);
    if (!cr.runs.length) continue;
    if (visibleHoles[t.hole_id] !== false || t.hole_id === holeAsked) inRange.push({ t, trace, cr });
    else hidden.push(t.hole_id);
  }
  return { inRange, hidden };
}
