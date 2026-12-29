// TASKS.csv #3347 (review #3195, Galore Creek) — a new planned hole was named PLAN-1 on a project numbered GC23-0956 to GC23-0988. The next id of
// the project's commonest numbered series is offered instead: an id read as a prefix and its trailing digits ('GC23-0988' -> 'GC23-', 988,
// width 4); the prefix with the most ids wins (ties: the one with the highest number); the next number is one past the highest id of that
// prefix among the holes and the planned holes, padded to the series' usual width. -> 'GC23-0989', or null when no id ends in digits.
// TASKS.csv #6000 — with a place given, the series is that of the hole nearest to it (FCRC20 was offered beside PDH004 and PDH005): the nearest hole numbered in
// a series of two or more; a lone id is passed over. Series equally near, no such hole, or no place: the rule above.
import { arrMin } from "./arrayStats.js";
const SPLIT = /^(.*?)(\d+)$/;
const SAME_PLACE = 0.01; // metres: two holes of one pad are equally near
// the drilled and the planned holes, as holeSeries reads them
export const namedHoles = (collars, planned) => [...(collars || []).map((c) => ({ id: c.hole_id, x: c.x, y: c.y })), ...(planned || []).map((h) => ({ id: h.name, x: h.x, y: h.y }))];
const metres = (v) => (v == null || v === "" ? NaN : Number(v));
// ids: names, or { id, x, y } (namedHoles); at: { x, y } of the hole to name, or null
export function holeSeries(ids, at = null) {
  const by = new Map(), ax = metres(at?.x), ay = metres(at?.y);
  for (const h of ids || []) {
    const placed = h != null && typeof h === "object", m = SPLIT.exec(String((placed ? h.id : h) ?? "").trim());
    if (!m) continue;
    const e = by.get(m[1]) || { prefix: m[1], n: 0, max: -1, near: Infinity, widths: new Map() };
    const v = Number(m[2]);
    e.n++; if (v > e.max) e.max = v; e.widths.set(m[2].length, (e.widths.get(m[2].length) || 0) + 1);
    const d = placed ? Math.hypot(metres(h.x) - ax, metres(h.y) - ay) : NaN;
    if (d < e.near) e.near = d;
    by.set(m[1], e);
  }
  if (!by.size) return null;
  const all = [...by.values()], nearest = arrMin(all.filter((e) => e.n > 1).map((e) => e.near)); // none: Infinity
  const best = (Number.isFinite(nearest) ? all.filter((e) => e.n > 1 && e.near <= nearest + SAME_PLACE) : all).sort((a, b) => b.n - a.n || b.max - a.max)[0];
  const width = [...best.widths].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  return { prefix: best.prefix, next: best.max + 1, width }; // #3433: the parts, for the planned-holes line / grid
}
export function nextHoleId(ids, at = null) {
  const s = holeSeries(ids, at);
  return s ? `${s.prefix}${String(s.next).padStart(s.width, "0")}` : null;
}
// a drill program's holes ({ x, y }), one after another: each counts for the next; PLAN-n on a project with no numbered hole
export function programNames(holes, collars, planned) {
  const all = namedHoles(collars, planned), used = new Set(all.map((h) => h.id)), n0 = (planned || []).length;
  return holes.map((h, i) => {
    let id = nextHoleId(all, h);
    if (!id) { let k = n0 + i + 1; while (used.has(`PLAN-${k}`)) k++; id = `PLAN-${k}`; }
    all.push({ id, x: h.x, y: h.y }); used.add(id);
    return id;
  });
}
