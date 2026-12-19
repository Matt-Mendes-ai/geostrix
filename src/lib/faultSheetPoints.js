// TASKS.csv #5258 (study #5256) — points on a fault sheet built in the Faults pane, for the stack's solve. The stack solves such a fault again from what it
// was built from, and a sheet built from one oriented pick has one point: the stack left it out ("under two points"); one from two picks came
// back from GemPy bent (10° for a 35° plane on the faulted study). A few of the sheet's own vertices, spread over it inside the units' box,
// make the solve keep the sheet the user built. Pure.

// vertices: flat [x, y, z, ...]; box: { xmin, xmax, ymin, ymax, zmin, zmax } in the same frame, or null for the whole sheet
// -> up to k [x, y, z], each the vertex farthest from those already taken (the first nearest the centre of those inside)
export function sheetPoints(vertices, box, { k = 8 } = {}) {
  const v = vertices || [], inside = [];
  for (let i = 0; i + 2 < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (box && (x < box.xmin || x > box.xmax || y < box.ymin || y > box.ymax || z < box.zmin || z > box.zmax)) continue;
    inside.push([x, y, z]);
  }
  if (!inside.length || k < 1) return [];
  const n = inside.length, c = inside.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
  const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  let first = 0;
  for (let i = 1; i < n; i++) if (d2(inside[i], c) < d2(inside[first], c)) first = i;
  const out = [inside[first]], gap = inside.map((p) => d2(p, inside[first]));
  while (out.length < Math.min(k, n)) {
    let far = -1;
    for (let i = 0; i < n; i++) if (gap[i] > 0 && (far < 0 || gap[i] > gap[far])) far = i;
    if (far < 0) break;
    out.push(inside[far]);
    for (let i = 0; i < n; i++) gap[i] = Math.min(gap[i], d2(inside[i], inside[far]));
  }
  return out;
}

