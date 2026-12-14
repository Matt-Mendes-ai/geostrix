// TASKS.csv #1067 (review #1016, structural geologist) — a downhole structure pick as GIS attributes: its type, dip, the dip
// direction named for what it is and in which north (stored grid, #547), the true-north one beside it, and the right-
// hand-rule strike. It went out as a bare "azimuth" next to "value". convergence: grid north's bearing from true north
// at the pick (trueNorthBearingInGridDeg), or null.
export function structureGisAttributes(r, convergence) {
  const num = (v) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : null);
  const dd = num(r.azimuth), w = (a) => +((((a % 360) + 360) % 360).toFixed(2));
  const skip = new Set(["hole_id", "depth", "value", "dip", "azimuth", "alpha", "beta"]);
  const out = {
    hole_id: r.hole_id, depth: num(r.depth), type: r.value ?? null, dip: num(r.dip),
    dipdir_grid: dd, dipdir_true: dd != null && Number.isFinite(convergence) ? w(dd - convergence) : null, strike_rhr: dd != null ? w(dd - 90) : null,
    alpha: num(r.alpha), beta: num(r.beta),
  };
  // TASKS.csv #4783 — a source column named like a calculated field (GeoPackage and shapefile names ignore case) is kept as src_<name>
  const extra = Object.entries(r).filter(([k, v]) => !k.startsWith("_") && !skip.has(k) && v !== undefined);
  const reserved = new Set(Object.keys(out).map((k) => k.toLowerCase()));
  const taken = new Set([...reserved, ...extra.map(([k]) => k.toLowerCase())]);
  for (const [k, v] of extra) {
    let name = k;
    if (reserved.has(k.toLowerCase())) {
      name = `src_${k}`;
      for (let i = 2; taken.has(name.toLowerCase()); i++) name = `src_${k}_${i}`;
      taken.add(name.toLowerCase());
    }
    out[name] = v;
  }
  return out;
}
