// TASKS.csv #1740 — how much of an indicator envelope (alteration halo, unit body) is the search radius rather than the logs.
// Copley's ARG halo (9 holes 300-1,350 m apart, auto 486 m search) closed 1.9 km3 and enclosed every prospect, and nothing said
// that most of it lay hundreds of metres from any logged interval. Counted on the grid: the nodes inside the envelope (value >=
// iso) with no sample point within `dist`. Cells are equal, so the node share is the volume share.
// values: the grid, i + nx * (j + ny * k); origin / spacing: grid frame; samples: [{x, y, z}] in the real frame; toReal: grid
// frame -> real frame when the grid is anisotropy-warped. -> { inside, far, share, dist }
export function farFromSamples(values, nx, ny, nz, origin, spacing, iso, samples, dist, { toReal = null } = {}) {
  let inside = 0, far = 0;
  eachInside(values, nx, ny, nz, origin, spacing, iso, samples, dist, toReal, (i, near) => { inside++; if (!near) far++; });
  return { inside, far, share: inside ? far / inside : 0, dist };
}

// TASKS.csv #5590 — how far a closed body or halo reaches from the logs: three quarters of the hole spacing (the study in
// docs/ideas/closed-body-reach.md: left to the search, the middle body came out a third too large). A copy of the grid with every node of
// the envelope farther than `reach` from all of `samples` (the sample points inside the unit) put outside. -> { values, cut }
export const REACH_SPACINGS = 0.75;
export function clipToReach(values, nx, ny, nz, origin, spacing, iso, samples, reach, { toReal = null } = {}) {
  const out = values.slice();
  let cut = 0;
  eachInside(values, nx, ny, nz, origin, spacing, iso, samples, reach, toReal, (i, near) => { if (!near) { out[i] = 0; cut++; } });
  return { values: out, cut };
}

// TASKS.csv #5590 — a unit cut once down most of its holes, thin against the hole spacing and lying near one plane: the study's lenses (0.3 to
// 0.7 of the spacing thick) are what the reach limit leaves too small, and such a unit is better built as a sheet (Veins / dykes). Not a lens:
// runs from the top of the hole (cover), and a unit cut by half or more of the logged holes (a bed). runs: mergedRuns of its intervals; misfitM:
// pileTops planeMisfitM of the runs' midpoints; holes: how many holes carry the log.
export const THIN_SPACINGS = 0.7;
export function thinSheet(runs, spacing, misfitM, holes) {
  const byHole = new Map();
  for (const r of runs) byHole.set(r.hole_id, (byHole.get(r.hole_id) || 0) + 1);
  if (byHole.size < 3 || !(byHole.size < holes / 2) || !(spacing > 0) || !(misfitM <= 0.25 * spacing)) return false;
  const once = [...byHole.values()].filter((n) => n === 1).length, lengths = runs.map((r) => r.to - r.from).sort((a, b) => a - b);
  return once >= (2 / 3) * byHole.size && runs.filter((r) => r.from <= 1).length < runs.length / 2 && lengths[lengths.length >> 1] <= THIN_SPACINGS * spacing;
}

// TASKS.csv #5681 — a thin layer logged only at the tops of the holes (weathering, saprolite): an indicator body of it is mostly outvoted by the
// long runs under it, and a surface at its base is the better tool. runs: the target's runs; rows: the whole log they come from. Three holes or
// more, at least two in three with the run at the start of the log (under any overburden), runs at most a quarter of the hole spacing, and at
// least three times that drilled below
export function topLayer(runs, rows, spacing) {
  const start = new Map(), end = new Map(), own = new Map(), mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const r of rows || []) {
    if (!/^(ob|ovb|ovbd|overburden|casing)\b/i.test(String(r.value ?? ""))) start.set(r.hole_id, Math.min(start.get(r.hole_id) ?? Infinity, Number(r.from)));
    end.set(r.hole_id, Math.max(end.get(r.hole_id) ?? 0, Number(r.to)));
  }
  for (const r of runs) own.set(r.hole_id, [...(own.get(r.hole_id) || []), r]);
  if (own.size < 3 || !(spacing > 0)) return false;
  const tops = [...own].filter(([id, mine]) => mine.length === 1 && Number(mine[0].from) <= (start.get(id) ?? 0) + 1);
  if (tops.length < (2 / 3) * own.size) return false;
  const thick = mid(tops.map(([, [r]]) => r.to - r.from));
  return thick <= 0.25 * spacing && mid(tops.map(([id, [r]]) => end.get(id) - r.to)) >= 3 * thick;
}

// every node with value >= iso: fn(index, is there a sample within dist?)
function eachInside(values, nx, ny, nz, origin, spacing, iso, samples, dist, toReal, fn) {
  const dx = spacing.x ?? spacing.dx, dy = spacing.y ?? spacing.dy, dz = spacing.z ?? spacing.dz;
  const key = (a, b, c) => `${a},${b},${c}`, cellOf = (v) => Math.floor(v / dist);
  const buckets = new Map();
  for (const s of samples || []) {
    const k = key(cellOf(s.x), cellOf(s.y), cellOf(s.z));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(s);
  }
  const d2 = dist * dist, p = { x: 0, y: 0, z: 0 };
  const near = (r) => {
    const cx = cellOf(r.x), cy = cellOf(r.y), cz = cellOf(r.z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const s of buckets.get(key(cx + a, cy + b, cz + c)) || []) if ((s.x - r.x) ** 2 + (s.y - r.y) ** 2 + (s.z - r.z) ** 2 <= d2) return true;
    }
    return false;
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = i + nx * (j + ny * k);
    if (!(values[n] >= iso)) continue;
    p.x = origin.x + i * dx; p.y = origin.y + j * dy; p.z = origin.z + k * dz;
    fn(n, near(toReal ? toReal(p) : p));
  }
}
