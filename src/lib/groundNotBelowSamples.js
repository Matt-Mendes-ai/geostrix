// TASKS.csv #3580 (Matt, 2026-11-15, Macpass: "where min is present the grade shell doesn't model it") — with no terrain, a grade shell or
// an alteration envelope is cut at the collar surface (#2634: the ground interpolated between the four nearest collars, past the bench
// check of #2584). In steep country that surface runs far below the rock the holes went through: 311 of Macpass's 1,595 Ag composites at or
// above 29.8 g/t lay above it (median 61 m, up to 189 m; under ridges between collars, and where the bench check left out a pad's higher
// collars), so the cut took them for air and the shell missed them. A drilled sample is underground by definition, so the collar surface,
// which is only an estimate of the ground, is raised over those samples. A real terrain is not changed.
// TASKS.csv #5520 (results review of v0.2.37) — only where a sample does lie above the collar surface. The lift ran round every sample, a whole
// cell above it: holes sampled from surface had their ground raised 10 m (blocks) to 50 m (shell), and 13-18 % of a flat sheet's tonnes stood
// above the collars. It now goes to that sample's own top and `marginM` more (half a cell: the cell that holds it, or the shell's nearest
// node drops it), never above the collar of its own hole, within about `reachM` in plan of it.
//
// groundAt: (x, y) -> elevation or NaN (no cut there); samples: [{ x, y, z, length, hole_id }] in groundAt's frame (east, north, up);
// collars: [{ hole_id, z }] in the world; originZ: the elevation of the frame's origin.
// -> { at: (x, y) -> elevation or NaN, lifted: how many samples lay above the collar surface }
export function groundNotBelowSamples(groundAt, samples, { reachM, marginM = 0, collars = null, originZ = 0 }) {
  if (!groundAt) return { at: groundAt, lifted: 0 };
  const r = Math.max(0.5, Number(reachM) || 0) / 2, m = Math.max(0, Number(marginM) || 0);
  const collarZ = new Map((collars || []).map((c) => [String(c.hole_id), c.z - originZ])); // ids compared as text (#5054)
  const top = new Map(), key = (i, j) => i * 67108864 + j;
  let lifted = 0, highest = -Infinity;
  for (const p of samples || []) {
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y) || !Number.isFinite(p?.z)) continue;
    const g = groundAt(p.x, p.y);
    if (!(Number.isFinite(g) && p.z > g)) continue;
    lifted++;
    const cz = collarZ.get(String(p.hole_id));
    let t = p.z + (p.length > 0 ? p.length / 2 : 0) + m;
    if (Number.isFinite(cz) && t > cz) t = Math.max(p.z, cz);
    const k = key(Math.floor(p.x / r), Math.floor(p.y / r)), z = top.get(k);
    if (z === undefined || t > z) top.set(k, t);
    if (t > highest) highest = t;
  }
  if (!lifted) return { at: groundAt, lifted: 0 };
  const at = (x, y) => {
    const g = groundAt(x, y);
    if (!(g < highest)) return g;
    const i = Math.floor(x / r), j = Math.floor(y / r);
    let hi = g;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const z = top.get(key(i + a, j + b)); if (z > hi) hi = z; }
    return hi;
  };
  return { at, lifted };
}
