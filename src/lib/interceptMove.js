// TASKS.csv #5324 — after a log is imported again, the exclusions, soft picks and named sets (ids of layer, hole, From, code) follow the interval that now
// covers the one they named. An id whose interval has no successor is kept as it was (a later import may bring it back) and counted. Pure; loaded with the import.
import { interceptKey, parseInterceptKey } from "./interceptKey.js";

const idOf = (layerKey, r) => interceptKey(layerKey, r.hole_id, r.from, r.value);
const overlap = (a, b) => Math.min(a.to, b.to) - Math.max(a.from, b.from);

// the new row that stands where `old` stood: it covers at least half of it and is the same code, or is mostly that stretch itself (a thick neighbour that
// absorbed a removed interval is not it). Most cover first, then the same code, then the nearest From
function successor(old, rows) {
  let best = null, score = null;
  for (const r of rows) {
    const o = overlap(old, r);
    if (!(o > 0 && o >= (old.to - old.from) / 2 - 1e-9 && (r.value === old.value || o >= (r.to - r.from) / 2 - 1e-9))) continue;
    const s = [o, r.value === old.value ? 1 : 0, -Math.abs(r.from - old.from)];
    if (!score || s[0] - score[0] > 1e-9 || (Math.abs(s[0] - score[0]) <= 1e-9 && (s[1] - score[1] || s[2] - score[2]) > 0)) { best = r; score = s; }
  }
  return best;
}

// lists: { excluded: [id], soft: [id], sets: [{ ids }] } -> the same with ids moved (each list unchanged itself when nothing in it moves), and lost: how many ids found no interval
export function followIntercepts(lists, layerKey, oldRows, newRows) {
  const all = [...(lists.excluded || []), ...(lists.soft || []), ...(lists.sets || []).flatMap((s) => s.ids || [])];
  const mine = new Set(all.filter((id) => parseInterceptKey(id)?.layerKey === layerKey));
  const moved = new Map();
  let lost = 0;
  if (mine.size) {
    const live = new Set(), byHole = new Map(), was = new Map();
    for (const r of newRows || []) { live.add(idOf(layerKey, r)); (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push(r); }
    for (const r of oldRows || []) { const id = idOf(layerKey, r); if (mine.has(id)) was.set(id, r); }
    for (const id of mine) {
      const old = was.get(id);
      if (live.has(id) || !old) continue; // still there, or it named nothing before this import either
      const next = successor(old, byHole.get(old.hole_id) || []);
      if (next) moved.set(id, idOf(layerKey, next)); else lost++;
    }
  }
  const map = (ids) => (ids?.some((id) => moved.has(id)) ? [...new Set(ids.map((id) => moved.get(id) ?? id))] : ids);
  const sets = lists.sets?.some((s) => map(s.ids) !== s.ids) ? lists.sets.map((s) => ({ ...s, ids: map(s.ids) })) : lists.sets;
  return { excluded: map(lists.excluded), soft: map(lists.soft), sets, lost };
}
