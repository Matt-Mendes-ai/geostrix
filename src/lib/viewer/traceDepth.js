// Depth down a hole at a point: the nearest place on its trace. pts: [{ x, y, z, md }] in scene coordinates. (From identify.js, for the hover too: TASKS.csv #5775.)
export function depthOnTrace(pts, p) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < (pts?.length || 0) - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dy * dy + dz * dz;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / L2)) : 0;
    const d = Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y, a.z + t * dz - p.z);
    if (d < bestD) { bestD = d; best = a.md + t * (b.md - a.md); }
  }
  return best;
}
