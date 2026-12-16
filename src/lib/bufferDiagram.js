// TASKS.csv #5210 (usability pilot, PR2 Explain the section buffer) — the geometry of the buffer diagram beside Buffer ±: the section line A–A′ laid
// horizontal, the band ± the buffer on each side, and every nearby hole's collar (and plan trace) as inside / hidden / outside. Which holes are inside
// is the section engine's own selection (sectionHoles.js selectSectionTraces), never a collar-distance shortcut, so a hole drilled toward the line
// is inside though its collar is not. Pure; drawn by viewer/ViewerPartsBufferDiagram.jsx as the plan and, obliquely, as the block diagram.
import { selectSectionTraces } from "./sectionHoles.js";

export const EXAMPLE = { // the kit's six vertical holes, shown (and said to be an example) before the line is drawn
  a: { x: 0, y: 0 }, b: { x: 220, y: 0 }, buffer: 25,
  traces: [["D1", 40, -45], ["D2", 55, 18], ["D3", 100, -10], ["D4", 150, 32], ["D5", 160, -20], ["D6", 205, 12]].map(([id, x, y]) => ({ hole_id: id, pts: [{ md: 0 }, { md: 100 }], wx: [x, x], wy: [y, y], wz: [0, -100] })),
};

// a, b: { x, y } the section line; traces: the viewer's traces ({ hole_id, pts, wx, wy, wz }); buffer: metres each side;
// preview: a wider buffer to outline (not applied) or null. -> { length, band, holes: [{ id, u, v, state, trace: [[u, v]...] }], previewBand, counts, scale }
export function bufferDiagram({ a, b, traces, buffer, visibleHoles = {}, preview = null, cap = 200 }) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const toUV = (x, y) => [((x - a.x) * ux + (y - a.y) * uy), (-(x - a.x) * uy + (y - a.y) * ux)]; // v > 0 is left of A to A′
  const sel = selectSectionTraces(traces, a, b, buffer, { visibleHoles });
  const inIds = new Set(sel.inRange.map((r) => r.t.hole_id)), hiddenIds = new Set(sel.hidden);
  const wide = Math.max(buffer, preview || 0);
  const vMax = wide * 2.2, uPad = Math.max(L * 0.08, wide);
  const holes = [];
  for (const t of traces || []) {
    if (!t.wx?.length) continue;
    const [u0, v0] = toUV(t.wx[0], t.wy[0]);
    const pts = t.wx.map((x, i) => toUV(x, t.wy[i]));
    const near = pts.some(([u, v]) => u >= -uPad && u <= L + uPad && Math.abs(v) <= vMax);
    if (!near) continue;
    const state = inIds.has(t.hole_id) ? "in" : hiddenIds.has(t.hole_id) ? "hidden" : visibleHoles[t.hole_id] === false ? "off" : "out";
    if (state === "off") continue; // hidden and not in range: nothing to explain
    holes.push({ id: t.hole_id, u: u0, v: v0, state, trace: pts });
    if (holes.length >= cap) break;
  }
  // counted over every hole, not only those near enough (or under the cap) to draw, so it agrees with the read-out
  const out = (traces || []).filter((t) => t.wx?.length && !inIds.has(t.hole_id) && !hiddenIds.has(t.hole_id) && visibleHoles[t.hole_id] !== false).length;
  const counts = { in: inIds.size, hidden: hiddenIds.size, out };
  return { length: L, north: [uy, ux], band: buffer, previewBand: preview && preview > buffer ? preview : null, extent: { u0: -uPad, u1: L + uPad, v: vMax }, holes, counts };
}

// Which drawn holes get their name: inside holes first, never one that would cover a name already placed, `most` at the most.
export function diagramLabels(points, most = 12) {
  const ids = new Set(), placed = [], w = (id) => String(id).length * 6 + 4, rank = { in: 0, hidden: 1, out: 2 };
  for (const p of [...points].sort((a, b) => rank[a.state] - rank[b.state])) {
    if (ids.size >= most) break;
    if (placed.some((q) => Math.abs(p.x - q.x) < (w(p.id) + w(q.id)) / 2 && Math.abs(p.y - q.y) < 11)) continue;
    placed.push(p); ids.add(p.id);
  }
  return ids;
}
