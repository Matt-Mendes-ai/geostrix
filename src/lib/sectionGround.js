// TASKS.csv #4618 — the ground past a section's ends (groundPastEnds in viewer/geomath.js, sent in the section payload) cut to a printed
// strip's frame. The section window has no terrain of its own, only those samples.

// The samples strictly inside the frame from `lo` to `hi` (metres along the line), plus one exactly at each frame edge, interpolated between
// the two samples either side of it (at most a DEM cell apart, each sampled bilinearly). No sample beyond an edge (the terrain or a fill gap
// ends first) means no edge point: the line ends where the terrain does, never extrapolated. A jump of more than 1.5 sample steps between two
// samples is a gap in the terrain, not something to bridge.
export function groundToFrame(wide, lo, hi) {
  if (!Array.isArray(wide) || wide.length < 2 || !(hi > lo)) return null;
  const gaps = wide.slice(1).map((p, i) => p.d - wide[i].d).filter((g) => g > 1e-9).sort((x, y) => x - y);
  const step = gaps[Math.floor(gaps.length / 2)] || 0;
  const at = (e) => {
    for (let i = 1; i < wide.length; i++) {
      const p = wide[i - 1], q = wide[i];
      if (p.d <= e && q.d >= e) {
        if (q.d - p.d > 1.5 * step + 1e-9) return null; // across a gap
        return { d: e, z: q.d === p.d ? p.z : p.z + ((q.z - p.z) * (e - p.d)) / (q.d - p.d) };
      }
    }
    return null;
  };
  const l = at(lo), r = at(hi);
  return [...(l ? [l] : []), ...wide.filter((p) => p.d > lo && p.d < hi), ...(r ? [r] : [])];
}
