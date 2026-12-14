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
