// TASKS.csv #5232 phase 3 — a planned hole's bend to its target that respects the run's max bend. Lazy (import("./sectionPlan.js")): only the planned-hole panel loads it;
// the trace itself reads `sections` in plannedTrace.js (startup, a few lines).
// From the collar and its attitude (the hole's own, a daughter's being the parent's at the kick-off) the target is in one plane with the hole's direction, so ONE circular arc
// reaches it (dirTrack.bendTo, the closed form). Within the max that arc is the plan, the gentlest bend: sections = [{ len, dls, tf }], then `past` m beyond the target.
// Sharper than the max, the target lies inside the circle the max-rate arc turns on (the tangent circle of a gentler radius is the larger one): the plan is that max-rate arc to
// its closest approach, and `residual` is how far short it falls, R - |target - centre| with R = 30 / dls. Dip in, as on a planned hole: negative down.
import { bendTo } from "./dirTrack.js";

const RAD = Math.PI / 180;
const fin = (v) => v !== null && v !== "" && Number.isFinite(Number(v));

// -> null (no target), or { sections, length, residual (m, 0 = reaches it), dls }
export function planSections(hole) {
  const T0 = hole?.target;
  if (!T0 || !fin(T0.x) || !fin(T0.y) || !fin(T0.z)) return null;
  const T = { x: Number(T0.x), y: Number(T0.y), z: Number(T0.z) }, P = { x: Number(hole.x), y: Number(hole.y), z: Number(hole.z) };
  const az = Number(hole.azimuth) * RAD, dip = -Number(hole.dip) * RAD; // positive down
  const t = { x: Math.sin(az) * Math.cos(dip), y: Math.cos(az) * Math.cos(dip), z: -Math.sin(dip) };
  const past = fin(hole.pastTargetM) ? Math.max(0, Number(hole.pastTargetM)) : 30;
  const limit = Number(hole.maxDls) > 0 ? Number(hole.maxDls) : null;
  const d = { x: T.x - P.x, y: T.y - P.y, z: T.z - P.z };
  const a = d.x * t.x + d.y * t.y + d.z * t.z, dist = Math.hypot(d.x, d.y, d.z);
  const across = { x: d.x - a * t.x, y: d.y - a * t.y, z: d.z - a * t.z }, b = Math.hypot(across.x, across.y, across.z);
  if (!(dist > 1e-9)) return { sections: [], length: undefined, residual: 0, dls: 0 };
  if (b < 1e-9 && a > 0) return { sections: [{ len: a, dls: 0, tf: 0 }], length: a + past, residual: 0, dls: 0 }; // dead ahead
  const need = bendTo(P, t, T);
  if (need.feasible && (!limit || need.dls <= limit)) return { sections: [{ len: need.arcLen, dls: need.dls, tf: need.toolface }], length: need.arcLen + past, residual: 0, dls: need.dls };
  if (!(a > 0) || !limit) return { sections: [], length: undefined, residual: dist, dls: 0 }; // behind the collar: no bend of this kind gets there
  const R = 30 / (limit * RAD), alpha = Math.atan2(a, R - b); // the arc point nearest the target, measured from the start
  const tf = bendTo(P, t, { x: P.x + 10 * t.x + across.x / b, y: P.y + 10 * t.y + across.y / b, z: P.z + 10 * t.z + across.z / b }).toolface; // toward the target's side
  const len = R * alpha;
  return { sections: [{ len, dls: limit, tf }], length: len + past, residual: Math.max(0, R - Math.hypot(a, b - R)), dls: limit };
}
