// TASKS.csv #4250 (Kendal review, Geophysics) — the inversion had no area to choose: on the whole airborne survey the pane's own 25 m cell asked for a 26 GB sensitivity matrix, and the only way
// to invert the ground round the drilling at a fine cell was to cut the file outside GeoStrix. The Data step now takes an area: the whole survey (as before), the drillholes plus a margin, or
// typed corners. It limits the stations, so the mesh core, the estimate and the run all follow it. Pure.

// area: { mode: "all" | "holes" | "typed", pad, xmin, ymin, xmax, ymax } (strings, as typed); collars: [{ x, y }]
// -> { xmin, ymin, xmax, ymax } or null (the whole survey), or { error } when the choice cannot be made (no collars, corners not a rectangle)
export function inversionAreaBox(area, collars = []) {
  const a = area || {}, n = (v) => (v === "" || v == null ? NaN : Number(v));
  if (a.mode === "holes") {
    const pts = (collars || []).filter((c) => Number.isFinite(Number(c?.x)) && Number.isFinite(Number(c?.y)));
    if (!pts.length) return { error: "no collars" };
    const pad = Number.isFinite(n(a.pad)) && n(a.pad) >= 0 ? n(a.pad) : 0;
    let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
    for (const c of pts) { const x = Number(c.x), y = Number(c.y); if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
    return { xmin: xmin - pad, ymin: ymin - pad, xmax: xmax + pad, ymax: ymax + pad };
  }
  if (a.mode === "typed") {
    const v = [a.xmin, a.ymin, a.xmax, a.ymax].map(n);
    if (!v.every(Number.isFinite)) return { error: "incomplete" };
    if (!(v[2] > v[0] && v[3] > v[1])) return { error: "not a rectangle" };
    return { xmin: v[0], ymin: v[1], xmax: v[2], ymax: v[3] };
  }
  return null;
}
export const rowsInBox = (rows, box) => (box && !box.error ? rows.filter((r) => r.x >= box.xmin && r.x <= box.xmax && r.y >= box.ymin && r.y <= box.ymax) : rows);
