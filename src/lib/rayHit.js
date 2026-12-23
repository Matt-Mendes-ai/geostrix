// TASKS.csv #5505 (Codex geology review) — one ray / triangle test for the inside-outside counts (volumetrics.js, meshValidate.js). A ray that
// meets the edge two triangles share was counted twice, so a void read as rock: such a hit is EDGE, and the caller casts another ray.
export const RAYS = [[0.5773, 0.3141, 0.7536], [-0.6931, 0.6208, 0.3655], [0.2113, -0.8872, 0.4101], [0.8417, 0.4729, -0.2607]]; // oblique: no grid-aligned edge or face lies along one
export const MISS = 0, HIT = 1, ON = 2, EDGE = 3;
const NEAR = 1e-7; // of a triangle's own coordinates: a hit this close to an edge or corner is within rounding of it

// the ray from o along d against the triangle a b c; tol: how close to o counts as on the surface
export function rayTriangle(ox, oy, oz, d, ax, ay, az, bx, by, bz, cx, cy, cz, tol) {
  const dx = d[0], dy = d[1], dz = d[2], e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
  if (!(Math.abs(det) > 1e-12 * (e1x * e1x + e1y * e1y + e1z * e1z) * Math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z))) return MISS;
  const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) / det;
  if (u < -NEAR || u > 1 + NEAR) return MISS;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < -NEAR || u + v > 1 + NEAR) return MISS;
  const w = (e2x * qx + e2y * qy + e2z * qz) / det;
  if (Math.abs(w) <= tol) return ON;
  if (w < 0) return MISS;
  return u < NEAR || v < NEAR || u + v > 1 - NEAR ? EDGE : HIT;
}
