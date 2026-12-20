// TASKS.csv #5232 phase 2 — the planned-hole list with each daughter right under its parent (a few lines, so the list can nest at startup without loading lib/daughter.js).
// Parents first, then their daughters, in the original order; a hole whose parents loop is kept, at the end.
export function daughtersOrder(holes) {
  if (!holes.some((h) => h.parentId)) return holes;
  const ids = new Set(holes.map((h) => h.id)), kids = new Map(), roots = [], out = [], seen = new Set();
  for (const h of holes) {
    if (h.parentId && ids.has(h.parentId) && h.parentId !== h.id) kids.set(h.parentId, [...(kids.get(h.parentId) || []), h]); else roots.push(h);
  }
  const visit = (h) => { if (seen.has(h.id)) return; seen.add(h.id); out.push(h); (kids.get(h.id) || []).forEach(visit); };
  roots.forEach(visit);
  holes.forEach(visit);
  return out;
}
