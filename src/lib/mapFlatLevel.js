// TASKS.csv #5779 — where a map layer that never had an elevation starts when it is laid flat: the highest ground under it, rounded up, so it lies over the ground as the
// picture shows. Imported layers are kept with elevation 0: one press on Flat hid them hundreds of metres below the terrain. groundAt(x, y) -> z or null / NaN; rows: [{ x, y, z }]
export function flatLevel({ bbox, elevation }, groundAt, rows = []) {
  if (elevation) return elevation;
  const [x0, y0, x1, y1] = bbox || [], N = 120; let top = -Infinity;
  const see = (z) => { if (z != null && Number.isFinite(Number(z)) && Number(z) > top) top = Number(z); };
  if (groundAt && [x0, y0, x1, y1].every(Number.isFinite)) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) see(groundAt(x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N));
  if (top === -Infinity) { const near = rows.filter((r) => r.x >= x0 && r.x <= x1 && r.y >= y0 && r.y <= y1); (near.length ? near : rows).forEach((r) => see(r.z)); }
  return top === -Infinity ? 0 : Math.ceil(top);
}
