// TASKS.csv #5170 (Codex audit 41, GS-505) — several planned holes changed in ONE update: patches [[id, patch], ...] applied by one pass over the list
// (a result per hole, each its own functional update, visited the whole list once for each: a million entries for 1,000 results on 1,000 holes).
// Two patches for one hole are merged in order; an id that is not in the list changes nothing; no match returns the same list.
export function applyHolePatches(list, patches) {
  if (!patches?.length) return list;
  const by = new Map();
  for (const [id, patch] of patches) by.set(id, by.has(id) ? { ...by.get(id), ...patch } : patch);
  let changed = false;
  const out = list.map((h) => { const p = by.get(h.id); if (!p) return h; changed = true; return { ...h, ...p }; });
  return changed ? out : list;
}

// #5169 (GS-504) — the drilled composites of every hole in one pass, by the hole id as text (how the comparison matched them), in their order:
// Map(String(hole_id) -> [{ from, to, value }])
export function compositesByHole(points) {
  const by = new Map();
  for (const p of points || []) {
    const k = String(p.hole_id);
    let a = by.get(k);
    if (!a) by.set(k, a = []);
    a.push({ from: p.from, to: p.to, value: p.value });
  }
  return by;
}
