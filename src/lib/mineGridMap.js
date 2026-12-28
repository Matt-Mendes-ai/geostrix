// TASKS.csv #5304 — the two small plans of "Work on the mine grid": the ground's outline, the map shapes and the collars as SVG paths, before and after the move.
// Drawn from a sample of a large project (a picture 200 wide shows no more), so the window opens at once whatever it holds.
const W = 200, H = 172, MOST = 20000;
const fin = Number.isFinite;
const some = (list, most) => { const k = Math.max(1, Math.ceil(list.length / most)); return k === 1 ? list : list.filter((_, i) => i % k === 0); };
const boxOf = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// { collars, mapLayers, terrain, rasters }, T: (x, y) -> [x, y] on the grid -> { before, after: { ring, shapes, dots }, at: a place in the data or null }
export function copyMap({ collars = [], mapLayers = [], terrain, rasters = [] }, T) {
  const holes = some(collars.map((c) => [Number(c.x), Number(c.y)]).filter((p) => fin(p[0]) && fin(p[1])), 3000);
  const b = terrain?.bbox || rasters.find((r) => Array.isArray(r.bbox))?.bbox || null;
  const ring = b && [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  const features = mapLayers.flatMap((l) => (l.features || []).filter((f) => f.parts?.some((p) => p.length > 2)));
  const n = features.reduce((s, f) => s + f.parts.reduce((a, p) => a + p.length, 0), 0), k = Math.max(1, Math.ceil(n / MOST));
  const shapes = features.map((f) => f.parts.map((p) => p.filter((q, i) => (i % k === 0 || i === p.length - 1) && fin(q[0]) && fin(q[1]))).filter((p) => p.length > 2)).filter((f) => f.length);
  const draw = (move) => {
    const at = (list) => list.map(([x, y]) => move(x, y)).filter((p) => p && fin(p[0]) && fin(p[1]));
    const r = ring && at(ring), h = at(holes), f = shapes.map((parts) => parts.map(at));
    const box = boxOf(r?.length ? [...r, ...h] : [...h, ...f.flat(2)]);
    const w = box[2] - box[0] || 100, t = box[3] - box[1] || 100, s = Math.min((W - 10) / w, (H - 10) / t), ox = (W - w * s) / 2, oy = (H - t * s) / 2;
    const p = ([x, y]) => `${(ox + (x - box[0]) * s).toFixed(1)} ${(H - oy - (y - box[1]) * s).toFixed(1)}`;
    return { ring: r?.length > 2 ? `M${r.map(p).join("L")}Z` : null, shapes: f.map((parts) => parts.filter((q) => q.length > 2).map((q) => `M${q.map(p).join("L")}Z`).join("")), dots: h.map((q) => `M${p(q)}h0`).join("") };
  };
  return { before: draw((x, y) => [x, y]), after: draw(T), at: holes[0] || (b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]) || shapes[0]?.[0]?.[0] || null };
}
