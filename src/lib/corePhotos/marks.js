// TASKS.csv #5296 phase 2 — where a photo is marked on a hole: one mark at the middle of each photo interval, in the 3D view and in a section window. Pure: the 3D mesh, the
// section's SVG and the tooltips are drawn elsewhere (modules/viewer/corePhotoMarks3d.js, components/CorePhotoSectionMarks.jsx). The photos of one interval (dry and wet, or two
// cameras) share one mark; the mark names the first, and the viewer lists the others.
import { pointOnTrace } from "../desurvey.js";
import { holeIvKey } from "../depthKey.js"; // TASKS.csv #5745


// photos -> [{ hole_id, from, to, mid, photos: [item, ...] }], in the order first seen
export function markIntervals(items) {
  const by = new Map();
  for (const i of items || []) {
    if (!(Number.isFinite(i.from) && Number.isFinite(i.to) && i.to >= i.from)) continue;
    const k = holeIvKey(i); let m = by.get(k);
    if (!m) { m = { hole_id: i.hole_id, from: i.from, to: i.to, mid: (i.from + i.to) / 2, photos: [] }; by.set(k, m); }
    m.photos.push(i);
  }
  return [...by.values()];
}

// the 3D view's marks: traces are the view's own ([{ hole_id, pts: [{ md, x, y, z }] }], scene units); a hole that is unchecked, has no trace, or whose photo lies past the end of
// the hole (no position there: intervalXYZ's rule, #4631) gets no mark
export function marks3d(items, traces, visibleHoles = {}) {
  const by = new Map((traces || []).map((t) => [String(t.hole_id), t]));
  const out = [];
  for (const m of markIntervals(items)) {
    const t = by.get(String(m.hole_id));
    if (!t?.pts?.length || visibleHoles[m.hole_id] === false) continue;
    const end = t.pts[t.pts.length - 1].md;
    if (m.mid < t.pts[0].md - 0.01 || m.mid > end + 0.01) continue;
    const p = pointOnTrace(t.pts, m.mid);
    if (p) out.push({ ...m, x: p.x, y: p.y, z: p.z });
  }
  return out;
}

// the mark nearest to a pointer: project(mark) -> [px, py] or null (behind the camera); within maxPx, else null
export function nearestMark(marks, project, px, py, maxPx = 12) {
  let best = null, bd = maxPx * maxPx;
  for (const m of marks) {
    const s = project(m); if (!s) continue;
    const d = (s[0] - px) ** 2 + (s[1] - py) ** 2;
    if (d <= bd) { bd = d; best = m; }
  }
  return best;
}

// a section's marks: holes are the payload's ([{ hole_id, trace: [{ md, x, y, z }], runs: [[m0, m1]] | undefined }]); toPx(x, y, z) -> [px, py] (the drawing's own mapping).
// Only a photo whose middle is inside the corridor is marked; a mark nearer than minPx to the last one kept on the same hole is left out, so a long hole is not a wall of marks.
export function sectionMarks(items, holes, toPx, { minPx = 14 } = {}) {
  const byHole = new Map();
  for (const m of markIntervals(items)) { const l = byHole.get(String(m.hole_id)) || []; l.push(m); byHole.set(String(m.hole_id), l); }
  const out = [];
  for (const h of holes || []) {
    const list = (byHole.get(String(h.hole_id)) || []).sort((a, b) => a.mid - b.mid);
    if (!list.length || !h.trace?.length) continue;
    const end = h.trace[h.trace.length - 1].md;
    let last = null;
    for (const m of list) {
      if (m.mid < h.trace[0].md - 0.01 || m.mid > end + 0.01) continue;
      if (h.runs && !h.runs.some(([a, b]) => m.mid >= a - 1e-6 && m.mid <= b + 1e-6)) continue;
      const p = pointOnTrace(h.trace, m.mid); if (!p) continue;
      const s = toPx(p.x, p.y, p.z); if (!s || !Number.isFinite(s[0]) || !Number.isFinite(s[1])) continue;
      if (last && Math.hypot(s[0] - last[0], s[1] - last[1]) < minPx) continue;
      last = s; out.push({ ...m, px: s[0], py: s[1] });
    }
  }
  return out;
}

// the words of a tooltip: "BX23-001 24–30 m · dry" (a second photo of the interval adds "+1")
const n2 = (n) => String(Math.round(n * 100) / 100);
export const markCaption = (m) => `${m.hole_id} ${n2(m.from)}–${n2(m.to)} m${m.photos?.[0]?.label ? ` · ${m.photos[0].label}` : ""}${m.photos?.length > 1 ? ` +${m.photos.length - 1}` : ""}`;
