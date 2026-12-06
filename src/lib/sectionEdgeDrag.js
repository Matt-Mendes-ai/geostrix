// TASKS.csv #4316 (Matt: "add the plot's edges to resize") — drag the section plot's left / right edge to set its Length, the top / bottom edge to set
// Top / Bottom (#4315's boxes, which stay the keyboard path). Pure geometry in the drawing's own units (the SVG viewBox), at zoom Fit:
//   g = { pad, H, L0, L1, Z0, Z1, hScale, vScale }: the plot frame's margin and height, its along-line (L, m) and elevation (Z, m) extents, and the
//   units per metre each way — what SectionSVG drew (sx(l) = pad + (l - L0) * hScale, sz(z) = H - pad - (z - Z0) * vScale).
// A side edge sets the WIDTH the outline shows; the main window recuts the line about its own centre (#4315), so the section stays centred and the
// new width is shared by both ends. Values snap to 10 m (50 m past 1 km).

export const EDGE_KEY = { left: "lengthM", right: "lengthM", top: "zTop", bottom: "zBottom" };
export const EDGE_CURSOR = { left: "ew-resize", right: "ew-resize", top: "ns-resize", bottom: "ns-resize" };

export const snapStep = (span) => (Math.abs(span) > 1000 ? 50 : 10);
const snap = (v, step) => Math.round(v / step) * step;

// the edge of the plot rect { x0, y0, w, h } a point { x, y } is on, within `tol` units (the nearer one at a corner), or null
export function edgeAt(p, plot, tol) {
  if (!p || !plot || !(tol > 0)) return null;
  const { x0, y0, w, h } = plot, x1 = x0 + w, y1 = y0 + h;
  if (p.x < x0 - tol || p.x > x1 + tol || p.y < y0 - tol || p.y > y1 + tol) return null;
  const d = [["left", Math.abs(p.x - x0)], ["right", Math.abs(p.x - x1)], ["top", Math.abs(p.y - y0)], ["bottom", Math.abs(p.y - y1)]].filter(([, v]) => v <= tol).sort((a, b) => a[1] - b[1]);
  return d.length ? d[0][0] : null;
}

// the value a drag to point p sets: Length (m, the drawn width) for a side edge, else the elevation (m) of the top or bottom, snapped and kept
// at least one step from the opposite edge
export function edgeValue(edge, p, g) {
  if (edge === "left" || edge === "right") {
    const l = g.L0 + (p.x - g.pad) / g.hScale, w = edge === "right" ? l - g.L0 : g.L1 - l, step = snapStep(w);
    return Math.max(step, snap(w, step));
  }
  const z = g.Z0 + (g.H - g.pad - p.y) / g.vScale, step = snapStep(g.Z1 - g.Z0), v = snap(z, step);
  return edge === "top" ? Math.max(v, g.Z0 + step) : Math.min(v, g.Z1 - step);
}

// the outline of the new extent while dragging (drawing units): the dragged edge moved, the others where they are
export function outlineRect(edge, v, g) {
  const xL = g.pad, xR = g.pad + (g.L1 - g.L0) * g.hScale, yT = g.H - g.pad - (g.Z1 - g.Z0) * g.vScale, yB = g.H - g.pad;
  if (edge === "right") return { x0: xL, x1: xL + v * g.hScale, y0: yT, y1: yB };
  if (edge === "left") return { x0: xR - v * g.hScale, x1: xR, y0: yT, y1: yB };
  const y = g.H - g.pad - (v - g.Z0) * g.vScale;
  return edge === "top" ? { x0: xL, x1: xR, y0: y, y1: yB } : { x0: xL, x1: xR, y0: yT, y1: y };
}
