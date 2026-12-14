// The core orientation calculator's checks before a pick is saved (components/CoreOrientationCalculator.jsx). Pure.
import { t as tr } from "./i18n.js";

// TASKS.csv #4784 — a pick was saved at any number: -5 m and 150 m both reached the Structure layer for a 100 m hole. The depth must be a
// finite number, not negative, and not past the collar's length when it has one (the exact end is in the hole). A hole with no length is
// saved, with a note that the end of hole was not checked. -> { ok, depth, error, note }; a blank or unreadable depth gives ok false and
// no error (the save button's own hint covers it).
export function pickDepthCheck(depth, collar) {
  const s = depth == null ? "" : String(depth).trim(), d = s === "" ? NaN : Number(s);
  if (!Number.isFinite(d)) return { ok: false, depth: null, error: null, note: null };
  if (d < 0) return { ok: false, depth: d, error: tr("Negative depth."), note: null };
  const len = collar && collar.length !== "" && collar.length != null ? Number(collar.length) : NaN;
  if (!(len > 0)) return { ok: true, depth: d, error: null, note: collar ? tr("{hole} has no length: end not checked.", { hole: collar.hole_id }) : null };
  if (d > len + 1e-6) return { ok: false, depth: d, error: tr("Past {hole}'s end ({length} m).", { hole: collar.hole_id, length: len }), note: null };
  return { ok: true, depth: d, error: null, note: null };
}

// TASKS.csv #4785 — outcrop references were named by their rank near the chosen hole ('oc:0' = the nearest), so after a change of hole the
// selection named another reading while the known dip and dip direction stayed those of the first (90°/30° became 210°/65° in the list).
// An outcrop reference is named by its place in the whole list of measurements ('oc:<index>'). nearbyOutcropRefs: the 10 nearest within
// 1 km of the collar that have a dip and a dip direction, nearest first, plus the chosen one (selectedId) when it is not among them,
// with its distance from this collar and far: true. outcropRefOf: the measurement an id names, or null.
const usable = (m) => m && Number.isFinite(Number(m.x)) && Number.isFinite(Number(m.y)) && m.dip !== "" && m.dip != null && m.dipDir !== "" && m.dipDir != null && Number.isFinite(Number(m.dip)) && Number.isFinite(Number(m.dipDir));
export function outcropRefOf(outcrop, id) {
  const k = /^oc:(\d+)$/.exec(String(id || ""));
  const m = k ? (outcrop || [])[Number(k[1])] : null;
  return usable(m) ? m : null;
}
export function nearbyOutcropRefs(outcrop, collar, selectedId = "") {
  if (!collar || !Number.isFinite(Number(collar.x)) || !Number.isFinite(Number(collar.y))) return [];
  const at = (m, i) => ({ ...m, id: `oc:${i}`, dist: Math.hypot(Number(m.x) - collar.x, Number(m.y) - collar.y) });
  const list = (outcrop || []).map((m, i) => (usable(m) ? at(m, i) : null)).filter((m) => m && m.dist <= 1000).sort((a, b) => a.dist - b.dist).slice(0, 10);
  const chosen = outcropRefOf(outcrop, selectedId);
  if (chosen && !list.some((m) => m.id === selectedId)) list.push({ ...at(chosen, Number(selectedId.slice(3))), far: true });
  return list;
}
