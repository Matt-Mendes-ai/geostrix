// TASKS.csv #4307 (the Cover half of #4258) — Cover and weathering's other route: the base of the cover as an Explicit surface whose Shape is 'Follow the terrain'
// (lib/explicitSurface.js, #4258), the cover-base contacts (guidedTools.js coverBases) already in it as picks, one per hole, as the Explicit pane's own 'Seed' makes them.
// Pure: the card (guided/guidedTools.js COVER.actions) hands the def to the store and opens the Explicit pane, which builds it.
const PALETTE = ["#e07b39", "#3b8ed0", "#5aa469", "#c94f7c", "#8e6bd3", "#c9a227"]; // the Explicit pane's own palette (ExplicitSurfacePanel.addSurface)

// contacts: [{ hole_id, from (the measured depth where the cover ends), x, y, z }] (real-world E / N / Z) -> the picks: the shallowest contact of each hole
export function coverBasePicks(contacts, stamp = Date.now()) {
  const best = new Map();
  for (const c of contacts || []) {
    if (c?.hole_id == null || ![c.x, c.y, c.z, Number(c.from)].every(Number.isFinite)) continue;
    const had = best.get(c.hole_id);
    if (!had || Number(c.from) < Number(had.from)) best.set(c.hole_id, c);
  }
  return [...best.values()].map((c, i) => ({ id: `pk_${stamp}_${i}`, x: c.x, y: c.y, z: c.z, hole_id: c.hole_id, md: Number(c.from), src: "boundary", seeded: true }));
}

// -> an Explicit def (the shape ExplicitSurfacePanel.addSurface writes) with shape 'ground' (hung under the terrain), the base of `code`'s unit, or null under three picks
export function coverExplicitDef({ code, contacts, defs = [], stamp = Date.now(), rand = () => Math.random().toString(36).slice(2, 6) }) {
  const picks = coverBasePicks(contacts, stamp);
  if (picks.length < 3) return null;
  const base = `Base of ${code}`, taken = new Set((defs || []).map((d) => d.name));
  let name = base; for (let k = 2; taken.has(name); k++) name = `${base} (${k})`; // the surface's name is project data: English
  return { id: `expl_${stamp}_${rand()}`, name, color: PALETTE[(defs || []).length % PALETTE.length], picks, margin: null, resolution: 80, cutAtTerrain: true, shape: "ground",
    surfaceId: `impl_${stamp}_explicit_${rand()}`, builtKey: null, unit: String(code), contact: "lower" };
}
