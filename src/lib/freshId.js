// TASKS.csv #6143 — an id that nothing in `taken` (an object keyed by id) has yet: the wanted one, else with _2, _3 ... Surfaces are named by the time they were
// made, and several files dropped together are read in the same millisecond
export function freshId(taken, id) {
  if (!Object.hasOwn(taken, id)) return id;
  let n = 2;
  while (Object.hasOwn(taken, `${id}_${n}`)) n++;
  return `${id}_${n}`;
}
// a saved list where two hold one id (solids dropped together before this): the first keeps it, each later one gets its own. No duplicate: the same objects
export function ownIds(list) {
  const taken = Object.fromEntries(list.map((s) => [s?.id, true])), seen = new Set();
  return list.map((s) => {
    if (!s || !seen.has(s.id)) { seen.add(s?.id); return s; }
    const id = freshId(taken, s.id); taken[id] = true;
    return { ...s, id };
  });
}
